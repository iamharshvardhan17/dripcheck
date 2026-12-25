'use client';

import { useState, useEffect } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { MIN_PASSWORD, loginWithEmail, registerWithEmail, loginWithGoogle, isTempEmail, saveNewPassword, sendPasswordReset } from '@/lib/auth';
import Sheet from './Sheet';

const TEXT = {
  login: { title: 'Welcome back', text: 'Your wardrobe is right where you left it.', button: 'Sign in' },
  signup: { title: 'Create your account', text: 'Free for 10 clothes. Your wardrobe is saved and ready on every device.', button: 'Create account' },
  forgot: { title: 'Forgot your password?', text: 'Enter your email and we’ll send you a link to choose a new one.', button: 'Send link' },
  expired: { title: 'That link no longer works', text: 'Email links work once, for a short time. Enter your email and we’ll send you a new one.', button: 'Send link' },
  newpass: { title: 'Choose a new password', text: 'You’ll use it the next time you sign in.', button: 'Save password' },
};

export default function AuthModal({ isOpen, onClose, onAuthSuccess, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode); // one of the keys in TEXT
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [tempWarning, setTempWarning] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(null); // { title, text } after an email went out or a password was saved

  // Reset state each time the popup opens
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError('');
      setTempWarning('');
      setSent(null);
      setPassword('');
      setLoading(false);
    }
  }, [isOpen, initialMode]);

  // Coming back from Google with the Back button can show the old page: free the buttons again
  useEffect(() => {
    // In the app, Google's page opens in the phone's browser and may be closed without finishing
    const onShow = () => setLoading(false);
    window.addEventListener('pageshow', onShow);
    window.addEventListener('capsul_browser_closed', onShow);
    return () => {
      window.removeEventListener('pageshow', onShow);
      window.removeEventListener('capsul_browser_closed', onShow);
    };
  }, []);

  const switchMode = (m) => {
    setMode(m);
    setError('');
    setSent(null);
  };

  const handleEmailChange = (e) => {
    const val = e.target.value;
    setEmail(val);
    setError('');
    if (val.includes('@') && val.split('@')[1]?.length > 2) {
      setTempWarning(isTempEmail(val).isTemp ? 'Temporary emails are not allowed.' : '');
    } else {
      setTempWarning('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      if (mode === 'forgot' || mode === 'expired') {
        await sendPasswordReset(email);
        setSent({ title: 'Check your email', text: `If ${email.trim()} has an account, a link to choose a new password is on its way. It can land in Spam.` });
      } else if (mode === 'newpass') {
        await saveNewPassword(password);
        setSent({ title: 'Password saved', text: 'You’re signed in.', done: true });
      } else if (mode === 'signup') {
        const user = await registerWithEmail({ name, email, password });
        if (user.needsConfirmation) {
          setSent({ title: 'Check your email', text: `We sent a confirmation link to ${user.email}. Open it, then come back and sign in. It can land in Spam.` });
          return;
        }
        onAuthSuccess?.(user);
        onClose();
      } else {
        const user = await loginWithEmail({ email, password });
        onAuthSuccess?.(user);
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await loginWithGoogle(); // redirects to Google
    } catch (err) {
      setError(err.message || 'Google sign-in failed.');
      setLoading(false);
    }
  };

  const joining = mode === 'login' || mode === 'signup';

  return (
    <Sheet open={isOpen} onClose={onClose} title={sent ? sent.title : TEXT[mode].title}>
      {sent ? (
        <div>
          <p role="status" className="text-gray-700">{sent.text}</p>
          <button type="button" onClick={() => (sent.done ? onClose() : switchMode('login'))} className={`${MAIN} mt-6`}>
            {sent.done ? 'Continue' : 'Go to sign in'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-gray-700">{TEXT[mode].text}</p>

          {error && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

          {joining && (
            <>
              <button type="button" onClick={handleGoogleSignIn} disabled={loading} className="w-full h-[3.25rem] rounded-full border border-gray-300 bg-white flex items-center justify-center gap-3 text-base font-semibold text-gray-900 active:bg-gray-50 disabled:opacity-60">
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                Continue with Google
              </button>
              <p className="flex items-center gap-3 text-sm text-gray-600 before:flex-1 before:h-px before:bg-gray-200 after:flex-1 after:h-px after:bg-gray-200">or with email</p>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <input type="text" required autoComplete="name" placeholder="Your name" aria-label="Your name" value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
            )}
            {mode !== 'newpass' && (
              <input
                type="email"
                required
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                placeholder="Email"
                aria-label="Email"
                aria-describedby={tempWarning ? 'email-warning' : undefined}
                value={email}
                onChange={handleEmailChange}
                className={INPUT}
              />
            )}
            {tempWarning && <p id="email-warning" className="px-1 text-sm text-amber-800">{tempWarning}</p>}
            {mode !== 'forgot' && mode !== 'expired' && (
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'login' ? undefined : MIN_PASSWORD}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'login' ? 'Password' : `Password, ${MIN_PASSWORD} or more characters`}
                  aria-label="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${INPUT} pr-14`}
                />
                <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1 w-11 h-11 rounded-full flex items-center justify-center text-gray-600">
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            )}
            {mode === 'login' && (
              <button type="button" onClick={() => switchMode('forgot')} className="h-11 px-1 text-sm font-semibold text-gray-900 underline underline-offset-4 decoration-gray-300">
                Forgot password?
              </button>
            )}
            <button type="submit" disabled={loading} className={MAIN}>
              {loading ? 'One moment' : TEXT[mode].button}
            </button>
          </form>

          {mode === 'signup' && (
            <p className="text-center text-sm text-gray-600">
              By creating an account you agree to our{' '}
              <a href="/terms" target="_blank" className="underline">Terms</a> and{' '}
              <a href="/privacy" target="_blank" className="underline">Privacy Policy</a>.
            </p>
          )}
          {mode !== 'newpass' && (
            <p className="text-center text-gray-700">
              {mode === 'login' ? 'New here?' : mode === 'signup' ? 'Already have an account?' : 'Remembered it?'}{' '}
              <button type="button" onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')} className="h-11 px-1 font-semibold text-brand-700">
                {mode === 'login' ? 'Create an account' : 'Sign in'}
              </button>
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}

const INPUT = 'w-full h-[3.25rem] px-5 rounded-2xl bg-gray-100 text-base text-gray-900 placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-900';
const MAIN = 'w-full h-[3.25rem] rounded-full text-base font-semibold text-white bg-brand-600 hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60';
