'use client';

/*
 * Things that only happen inside the Android and iPhone app (Capacitor).
 * On the website these are never used, so the website works exactly as before.
 */

/** True inside the Android or iPhone app. */
export const isNativeApp = () => typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());

const CANCELLED = ['OS-PLUG-CAMR-0006', 'OS-PLUG-CAMR-0013', 'OS-PLUG-CAMR-0020'];
const REFUSED = ['OS-PLUG-CAMR-0003', 'OS-PLUG-CAMR-0005'];

/**
 * Opens the phone's camera ('camera') or its photos ('gallery') and returns the pictures as Files.
 * An empty list means the person closed it. Throws { denied: true } when permission is refused.
 * Choosing from the gallery uses the phone's own photo picker, which only hands over the chosen
 * photos, so it needs no permission.
 */
export async function nativePhotos(from, limit = 1) {
  const { Camera } = await import('@capacitor/camera');
  const size = { quality: 85, targetWidth: 1600, targetHeight: 1600, correctOrientation: true };
  try {
    let found;
    if (from === 'camera') {
      let { camera } = await Camera.checkPermissions();
      if (camera !== 'granted') ({ camera } = await Camera.requestPermissions({ permissions: ['camera'] }));
      if (camera !== 'granted') throw Object.assign(new Error('refused'), { code: REFUSED[0] });
      found = [await Camera.takePhoto({ ...size, saveToGallery: false })];
    } else {
      found = (await Camera.chooseFromGallery({ ...size, allowMultipleSelection: limit > 1, limit })).results;
    }
    return await Promise.all(
      found.slice(0, limit).map(async ({ webPath }, i) => {
        const blob = await (await fetch(webPath)).blob();
        return new File([blob], `photo-${i + 1}.jpg`, { type: blob.type || 'image/jpeg' });
      })
    );
  } catch (err) {
    if (CANCELLED.includes(err?.code)) return [];
    throw Object.assign(err instanceof Error ? err : new Error(String(err?.message || err)), { denied: REFUSED.includes(err?.code) });
  }
}

/** Gives the person a file: a download on the website, the phone's share menu in the app. */
export async function giveFile(name, blob) {
  if (!isNativeApp()) {
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return;
  }
  const [{ Directory, Encoding, Filesystem }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const { uri } = await Filesystem.writeFile({ path: name, data: await blob.text(), directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title: name, files: [uri] }).catch(() => {}); // closing the share menu isn't a problem
}

/** A short, light vibration in the app, so taps that save something feel like they did. */
export function buzz() {
  if (!isNativeApp()) return;
  import('@capacitor/haptics').then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light })).catch(() => {});
}

/* ---------- links back into the app ---------- */

// Sign-in pages and email links come back to the app through this address.
// It must be in Supabase -> Authentication -> URL Configuration -> Redirect URLs.
export const APP_ID = 'com.capsulspace.app';
export const APP_RETURN = `${APP_ID}://auth`;
// Opens a screen, like com.capsulspace.app://open/wardrobe?add=1 (the shortcuts on the app icon)
const APP_OPEN = `${APP_ID}://open`;
export const SCREENS = ['/dashboard', '/wardrobe', '/outfit', '/history', '/account'];
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://capsulspace.vercel.app';

/** Where a sign-in or email link should come back to: the app on a phone, this site on the web. */
export function returnAddress(path = '/dashboard') {
  return isNativeApp() ? `${APP_RETURN}${path}` : `${window.location.origin}${path}`;
}

/** Where links in emails go: always the website, so they also work when opened on a computer. */
export function emailAddress(path = '/dashboard') {
  return isNativeApp() ? `${SITE_URL}${path}` : `${window.location.origin}${path}`;
}

/** Our server. In the app, pages come from the phone itself, so server calls go to the website. */
export function serverUrl(path) {
  return isNativeApp() ? SITE_URL + path : path;
}

/** Opens a page of another site (Google sign-in, a payment page) in the phone's browser. */
export async function openOutside(url) {
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url, presentationStyle: 'popover' });
}

/**
 * Starts the app's own listeners: links that open the app, and the Android Back button.
 * `onLink` gets the address Google's sign-in page came back with, `onScreen` a screen to show. Call once.
 */
let started = false;
export async function startApp(onLink, onScreen) {
  if (!isNativeApp() || started) return;
  started = true;
  const [{ App }, { Browser }] = await Promise.all([import('@capacitor/app'), import('@capacitor/browser')]);

  const opened = (address) => {
    if (address?.startsWith(APP_RETURN)) {
      Browser.close().catch(() => {}); // the sign-in page, if it is still open
      onLink(address);
    } else if (address?.startsWith(APP_OPEN)) {
      const { pathname, search } = new URL(address);
      if (SCREENS.includes(pathname)) onScreen(pathname + search);
    }
  };
  App.addListener('appUrlOpen', ({ url }) => opened(url));
  // Android keeps handing out the link the app was opened with, so each one is used once only
  const first = await App.getLaunchUrl().catch(() => null);
  let seen = null;
  try {
    seen = window.localStorage.getItem('capsul_launch_link');
    if (first?.url) window.localStorage.setItem('capsul_launch_link', first.url);
  } catch {
    // Not remembered
  }
  if (first?.url !== seen || first?.url?.startsWith(APP_OPEN)) opened(first?.url);

  // The sign-in page was closed without finishing
  Browser.addListener('browserFinished', () => window.dispatchEvent(new CustomEvent('capsul_browser_closed')));

  // Pages of other sites, and our pages that open in a new tab, open in the phone's browser
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a) return;
    const url = new URL(a.getAttribute('href'), window.location.href);
    const ours = url.origin === window.location.origin;
    if (ours && a.target !== '_blank') return;
    e.preventDefault();
    openOutside(ours ? SITE_URL + url.pathname + url.search + url.hash : url.href).catch(() => {});
  });

  // Back closes the top panel first. Then it goes from a tab to Home, and from Home out of the app
  App.addListener('backButton', ({ canGoBack }) => {
    const here = window.location.pathname.replace(/\/+$/, '');
    if (document.querySelector('[role="dialog"]')) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    } else if (['', '/dashboard'].includes(here)) {
      App.minimizeApp().catch(() => App.exitApp());
    } else if (canGoBack && !SCREENS.slice(0, 4).includes(here)) {
      window.history.back();
    } else {
      onScreen('/dashboard');
    }
  });
}

/** Takes the opening picture away, once there is a screen to show. */
export async function hideSplash() {
  const { SplashScreen } = await import('@capacitor/splash-screen');
  await SplashScreen.hide().catch(() => {});
}
