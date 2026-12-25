import { GOOGLE_KEY, googleClient, supabase } from './supabase';
import { emailAddress, isNativeApp, openOutside, returnAddress, startApp } from './nativeApp';

const STORAGE_KEY_USER = 'capsul_current_user';
export const MIN_PASSWORD = 8;

// Opened from the "reset your password" email. Read now, before the sign-in code clears the address.
let resetting = typeof window !== 'undefined' && /type=recovery/.test(window.location.hash);
// Opened from an email link that was used before or is too old
let expired = typeof window !== 'undefined' && /error_code=otp_expired/.test(window.location.hash);

/**
 * Common disposable / temporary email domains and keywords
 */
const DISPOSABLE_DOMAINS = new Set([
  'tempmail.com',
  'temp-mail.org',
  'tempmail.net',
  '10minutemail.com',
  '10minutemail.net',
  'guerrillamail.com',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamailblock.com',
  'sharklasers.com',
  'grr.la',
  'mailinator.com',
  'mailinator.net',
  'throwawaymail.com',
  'dispostable.com',
  'yopmail.com',
  'yopmail.net',
  'getairmail.com',
  'mohmal.com',
  'trashmail.com',
  'trashmail.net',
  'fakemailgenerator.com',
  'crazymailing.com',
  'nada.ltd',
  'inboxkitten.com',
  'tempail.com',
  'burnermail.io',
  'generator.email',
  'emailondeck.com',
  'mytemp.email',
  'maildrop.cc',
  'tempinbox.com',
  'dropmail.me',
  'fakemail.net',
  'minuteinbox.com',
  'disposablemail.com',
  'mohmal.im',
  'tmailor.com',
  'internxt.com',
  'crazymail.com',
  'getnada.com',
]);

const SUSPICIOUS_PATTERNS = [
  /temp.*mail/i,
  /fake.*mail/i,
  /disposable/i,
  /throwaway/i,
  /trash.*mail/i,
  /10minute/i,
  /guerrilla/i,
  /mailinator/i,
  /burner/i,
];

/**
 * Checks if an email address belongs to a disposable or temporary mail service
 * @param {string} email
 * @returns {{ isTemp: boolean, reason?: string }}
 */
export function isTempEmail(email) {
  if (!email || typeof email !== 'string') {
    return { isTemp: true, reason: 'Please provide a valid email address.' };
  }

  const parts = email.trim().toLowerCase().split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { isTemp: true, reason: 'Invalid email format.' };
  }

  const domain = parts[1];

  if (DISPOSABLE_DOMAINS.has(domain)) {
    return {
      isTemp: true,
      reason: 'Temporary and disposable email addresses are not allowed. Please use a permanent email (e.g. Gmail, Outlook, Yahoo, iCloud).',
    };
  }

  for (const pattern of SUSPICIOUS_PATTERNS) {
    if (pattern.test(domain)) {
      return {
        isTemp: true,
        reason: 'Temporary and disposable email addresses are not allowed. Please use a permanent email address.',
      };
    }
  }

  return { isTemp: false };
}

/**
 * Get current session user
 * @returns {Object|null}
 */
export function getCurrentUser() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_USER);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.error('Failed to get current user:', error);
    return null;
  }
}

/**
 * Dispatches auth change event across the application
 */
export function notifyAuthChange(user) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('capsul_auth_changed', { detail: user }));
  }
}

/**
 * Set current user in storage and notify listeners
 * @param {Object|null} user
 */
export function setCurrentUser(user) {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      window.localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(STORAGE_KEY_USER);
      // Cut-outs made for "Try it on" are copies of this person's photos: don't leave them behind
      import('./tryon').then((m) => m.forgetCuts()).catch(() => {});
    }
    notifyAuthChange(user);
  } catch (error) {
    console.error('Failed to set current user:', error);
  }
}

/**
 * Stops unless this account's sign-in works right now. After a long time offline the database would
 * treat us as a visitor: it finds nothing and changes nothing, but doesn't say so.
 */
export async function needSession(uid) {
  const { data } = await supabase.auth.getSession();
  if (!uid || data?.session?.user?.id !== uid) throw new Error('The sign-in has to be renewed first');
}

/** Convert a Supabase user object into the app's session user shape */
export function toSessionUser(sbUser) {
  if (!sbUser) return null;
  const meta = sbUser.user_metadata || {};
  const provider = sbUser.app_metadata?.provider === 'google' ? 'google' : 'email';
  const name = meta.full_name || meta.name || (sbUser.email || 'User').split('@')[0];
  return {
    id: sbUser.id,
    name,
    email: sbUser.email,
    provider,
    avatar: provider === 'google' ? meta.avatar_url || meta.picture || '' : '', // others get their initial
  };
}

/** Friendly message for network / backend problems */
function friendlyError(error, fallback) {
  const msg = (error && error.message) || '';
  if (/failed to fetch|networkerror|fetch failed|load failed/i.test(msg)) {
    return 'Cannot reach the server. Check your internet connection and try again.';
  }
  return msg || fallback;
}

/** Starts the phone app's own parts. Safe to call more than once; does nothing on the website. */
export const startNativeApp = (onScreen) => startApp(openedFromLink, onScreen).catch(() => {});

/** Google's page sent the person back to the app: turn the one-time code into a sign-in. */
async function openedFromLink(url) {
  const code = new URL(url).searchParams.get('code');
  if (!code) return; // closed or refused on Google's side
  const { data, error } = await googleClient().auth.exchangeCodeForSession(code);
  if (error || !data?.session) {
    openAuthModal('login');
    return;
  }
  const { access_token, refresh_token } = data.session;
  const { data: mine } = await supabase.auth.setSession({ access_token, refresh_token });
  window.localStorage.removeItem(GOOGLE_KEY); // the app's own sign-in has it now
  if (mine?.session?.user) setCurrentUser(toSessionUser(mine.session.user));
}

/**
 * Keep the app session in sync with the real Supabase session.
 * This is what completes a Google sign-in after the redirect back to the app.
 * Call once on app start. Returns an unsubscribe function.
 */
export function initAuthListener() {
  if (typeof window === 'undefined') return () => {};
  const keep = (sbUser) => {
    const u = toSessionUser(sbUser);
    if (JSON.stringify(u) !== JSON.stringify(getCurrentUser())) setCurrentUser(u);
  };
  supabase.auth
    .getSession()
    .then(({ data, error }) => {
      if (data?.session?.user) {
        keep(data.session.user);
        if (resetting) {
          resetting = false;
          openAuthModal('newpass');
        }
      } else if (!error) { // an error only means a weak signal
        if (getCurrentUser()) setCurrentUser(null);
        if (expired) openAuthModal('expired');
      }
      if (expired) {
        expired = false;
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      }
    })
    .catch(() => {});
  const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
    if (session?.user) keep(session.user);
    else if (event === 'SIGNED_OUT' && getCurrentUser()) setCurrentUser(null);
  });
  // Signed in or out in another tab
  const onStorage = (e) => {
    if (e.key === STORAGE_KEY_USER || e.key === null) notifyAuthChange(getCurrentUser());
  };
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('storage', onStorage);
    sub?.subscription?.unsubscribe();
  };
}

/**
 * Returns true when signed in. Otherwise opens the sign up popup and returns false.
 * Use it to guard actions that need an account, e.g. adding your own clothes.
 */
export function requireAuth(mode = 'signup') {
  if (getCurrentUser()?.id) return true;
  openAuthModal(mode);
  return false;
}

/** Open the sign in / sign up popup from anywhere in the app */
export function openAuthModal(mode = 'login') {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('capsul_open_auth', { detail: { mode } }));
  }
}

/**
 * Register a new user with real Supabase Auth (and temp email blocker)
 */
export async function registerWithEmail({ name, email, password }) {
  const sanitizedName = (name || '').trim();
  const sanitizedEmail = (email || '').trim().toLowerCase();
  const cleanPassword = password || '';

  if (!sanitizedName) throw new Error('Please enter your full name.');
  if (!sanitizedEmail) throw new Error('Please enter your email address.');

  const tempCheck = isTempEmail(sanitizedEmail);
  if (tempCheck.isTemp) {
    throw new Error(tempCheck.reason || 'Disposable email addresses are not permitted.');
  }
  if (cleanPassword.length < MIN_PASSWORD) {
    throw new Error(`Password must be at least ${MIN_PASSWORD} characters long.`);
  }

  let result;
  try {
    result = await supabase.auth.signUp({
      email: sanitizedEmail,
      password: cleanPassword,
      options: {
        emailRedirectTo: typeof window !== 'undefined' ? emailAddress('/dashboard') : undefined,
        data: { full_name: sanitizedName },
      },
    });
  } catch (e) {
    throw new Error(friendlyError(e, 'Registration failed. Please try again.'));
  }
  const { data, error } = result;
  if (error) throw new Error(friendlyError(error, 'Registration failed.'));

  const sbUser = data.user;
  if (!sbUser) throw new Error('Registration failed. Please try again.');
  if (sbUser.identities && sbUser.identities.length === 0) {
    throw new Error('An account with this email already exists. Please switch to Sign In.');
  }

  const sessionUser = toSessionUser(sbUser);
  // No session means the project requires email confirmation first
  if (!data.session) {
    return { ...sessionUser, needsConfirmation: true };
  }
  setCurrentUser(sessionUser);
  return sessionUser;
}

/**
 * Login with real Supabase Auth
 */
export async function loginWithEmail({ email, password }) {
  const sanitizedEmail = (email || '').trim().toLowerCase();
  const cleanPassword = password || '';

  if (!sanitizedEmail || !cleanPassword) {
    throw new Error('Please enter both email and password.');
  }

  let result;
  try {
    result = await supabase.auth.signInWithPassword({
      email: sanitizedEmail,
      password: cleanPassword,
    });
  } catch (e) {
    throw new Error(friendlyError(e, 'Sign in failed. Please try again.'));
  }
  const { data, error } = result;
  if (error) {
    if (/email not confirmed/i.test(error.message)) {
      throw new Error('Please confirm your email first. Check your inbox for the link.');
    }
    if (/invalid login credentials/i.test(error.message)) {
      throw new Error('That email and password don’t match. Try again, or use “Forgot password?”.');
    }
    throw new Error(friendlyError(error, 'Sign in failed. Please try again.'));
  }

  const sessionUser = toSessionUser(data.user);
  setCurrentUser(sessionUser);
  return sessionUser;
}

/** Emails a link for choosing a new password. The link opens the app, which asks for it. */
export async function sendPasswordReset(email) {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) throw new Error('Please enter your email address.');
  let error;
  try {
    ({ error } = await supabase.auth.resetPasswordForEmail(clean, { redirectTo: emailAddress('/dashboard') }));
  } catch (e) {
    error = e;
  }
  if (error) throw new Error(friendlyError(error, 'The email could not be sent. Please try again.'));
}

/** Saves a new password for the person who is signed in */
export async function saveNewPassword(password) {
  if ((password || '').length < MIN_PASSWORD) throw new Error(`Password must be at least ${MIN_PASSWORD} characters long.`);
  let error;
  try {
    ({ error } = await supabase.auth.updateUser({ password }));
  } catch (e) {
    error = e;
  }
  if (error) throw new Error(friendlyError(error, 'The password could not be saved. Please try again.'));
}

/**
 * Login with Google OAuth via Supabase.
 * Redirects to Google; the session is completed by initAuthListener() on return.
 */
export async function loginWithGoogle() {
  const app = isNativeApp();
  let result;
  try {
    result = await (app ? googleClient() : supabase).auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: returnAddress('/dashboard'),
        skipBrowserRedirect: app, // Google doesn't allow signing in inside an app's own page
        queryParams: { prompt: 'select_account' },
      },
    });
  } catch (e) {
    throw new Error(friendlyError(e, 'Google sign-in failed.'));
  }

  const { data, error } = result;
  if (error) {
    if (/not enabled|unsupported provider/i.test(error.message)) {
      throw new Error('Google sign-in is not enabled for this app yet.');
    }
    throw new Error(friendlyError(error, 'Google sign-in failed.'));
  }
  if (data?.url && app) await openOutside(data.url); // comes back through openedFromLink
  else if (data?.url && typeof window !== 'undefined') window.location.href = data.url;
  return null; // page is redirecting
}

/**
 * Logout user from Supabase and clear local session
 */
export async function logoutUser() {
  try {
    // While we still know whose copies they are
    const [store, wear] = await Promise.all([import('./store'), import('./wearLog')]);
    store.forgetLocalClothes();
    wear.forgetLocalWear();
  } catch {
    // Offline: the copies stay under this account's name and nobody else sees them in the app
  }
  try {
    if (isNativeApp()) import('./storeBilling').then((m) => m.forgetStoreUser()).catch(() => {});
    await supabase.auth.signOut({ scope: 'local' }); // this device only, and works offline
  } catch (err) {
    console.warn('Supabase signOut error:', err);
  }
  setCurrentUser(null);
}
