/*
 * Drives the real Android app on an emulator the way a person would: opens it, taps through every
 * screen, signs in, adds clothes from the gallery and the camera, presses Back, goes offline.
 * Needs a running emulator, adb, the test build of the app, and tests/fake-supabase.js.
 *
 *   node tests/app/android.mjs <app-debug.apk> <folder for the results>
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [apk, out] = process.argv.slice(2);
const PKG = 'com.capsulspace.app';
const SERVER = 'http://127.0.0.1:4999';
fs.mkdirSync(out, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 1e8, timeout: 90000 });
const sh = (cmd) => adb('shell', cmd);
const back = () => sh('input keyevent KEYCODE_BACK');
const front = () => /ResumedActivity.*?\s([\w.]+)\//.exec(sh('dumpsys activity activities'))?.[1];
const server = (p) => fetch(SERVER + p).then((r) => r.json());

async function until(what, test, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await Promise.resolve().then(test).catch(() => null);
    if (v) return v;
    if (Date.now() > end) throw new Error(`Waited ${ms / 1000}s for: ${what}`);
    await sleep(250);
  }
}

// ---------- pictures and results ----------
let shots = 0;
function shot(name) {
  shots += 1;
  const file = path.join(out, `${String(shots).padStart(2, '0')}-${name}.png`);
  fs.writeFileSync(file, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 }));
}
const results = [];
async function step(name, run) {
  const t = Date.now();
  try {
    const note = await run();
    results.push({ ok: true, name, note: note ?? '', ms: Date.now() - t });
  } catch (e) {
    results.push({ ok: false, name, note: String(e.message || e).slice(0, 400), ms: Date.now() - t });
    try { shot(`problem-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`); } catch { /* no picture then */ }
  }
  const r = results.at(-1);
  console.log(`${r.ok ? 'ok     ' : 'PROBLEM'} ${name}${r.note ? ` | ${typeof r.note === 'string' ? r.note : JSON.stringify(r.note)}` : ''} (${r.ms} ms)`);
}

// ---------- the page inside the app, through the browser tools protocol ----------
class Page {
  static async open() {
    const p = new Page();
    p.errors = [];
    await until('the page inside the app', async () => {
      const pid = sh(`pidof ${PKG}`).trim().split(' ')[0];
      adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
      const list = await (await fetch('http://127.0.0.1:9222/json')).json();
      p.address = list.find((x) => x.type === 'page' && x.url.startsWith('https://localhost'))?.webSocketDebuggerUrl;
      return p.address;
    }, 40000);
    p.ws = new WebSocket(p.address);
    p.waiting = new Map();
    p.n = 0;
    p.ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) {
        p.waiting.get(m.id)?.(m);
        p.waiting.delete(m.id);
      } else if (m.method === 'Runtime.exceptionThrown') p.errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 300) || m.params.exceptionDetails.text);
    };
    await new Promise((ok, no) => { p.ws.onopen = ok; p.ws.onerror = no; });
    await p.send('Runtime.enable');
    return p;
  }
  send(method, params = {}) {
    this.n += 1;
    const id = this.n;
    return new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error(`${method} took too long`)), 60000);
      this.waiting.set(id, (m) => {
        clearTimeout(t);
        if (m.error) no(new Error(m.error.message));
        else ok(m.result);
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async js(code) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  }
  /** The middle of a visible button, link or field, found by its text or label. The top panel goes first. */
  find(label) {
    return this.js(`
      const want = ${JSON.stringify(label)};
      const root = [...document.querySelectorAll('[role=dialog]')].pop() || document;
      const all = [...root.querySelectorAll('button, a, input, select, [role=tab]')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
      const text = (e) => (e.getAttribute('aria-label') || e.placeholder || e.innerText || '').trim();
      const el = all.find((e) => text(e) === want) || all.find((e) => e.innerText?.trim() === want) || all.find((e) => text(e).startsWith(want));
      if (!el) return null;
      const r0 = el.getBoundingClientRect();
      if (r0.top < 60 || r0.bottom > innerHeight - 80 || r0.left < 0 || r0.right > innerWidth) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 120));
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    `);
  }
  async touch(x, y) {
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await sleep(60);
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  async tap(label, ms) {
    const { x, y } = await until(`"${label}" on the screen`, () => this.find(label), ms);
    await this.touch(x, y);
    await sleep(500);
  }
  async type(label, text) {
    await this.tap(label);
    await this.send('Input.insertText', { text });
  }
  async swipe(x, y, dx, dy = 0) {
    await this.send('Input.synthesizeScrollGesture', { x, y, xDistance: dx, yDistance: dy, speed: 900, gestureSourceType: 'touch' });
    await sleep(700);
  }
  shows(text, ms) {
    return until(`the text "${text}"`, () => this.js(`return document.body.innerText.includes(${JSON.stringify(text)})`), ms);
  }
  path() {
    return this.js("return location.pathname.replace(/\\/$/, '') + location.search");
  }
  panels() {
    return this.js("return document.querySelectorAll('[role=dialog]:not(.animate-sheet-out)').length");
  }
}

// ---------- the phone's own screens (permission question, camera, photo picker) ----------
function nodes() {
  sh('uiautomator dump /sdcard/ui.xml >/dev/null 2>&1');
  return [...sh('cat /sdcard/ui.xml').matchAll(/<node [^>]*>/g)].map(([n]) => {
    const get = (k) => new RegExp(`${k}="([^"]*)"`).exec(n)?.[1] || '';
    const [x1, y1, x2, y2] = (get('bounds').match(/\d+/g) || [0, 0, 0, 0]).map(Number);
    return { text: get('text'), desc: get('content-desc'), id: get('resource-id'), cls: get('class'), x: (x1 + x2) / 2, y: (y1 + y2) / 2, w: x2 - x1, h: y2 - y1 };
  });
}
async function tapPhone(what, match, ms = 15000) {
  const n = await until(what, () => nodes().find(match), ms);
  sh(`input tap ${Math.round(n.x)} ${Math.round(n.y)}`);
  await sleep(900);
  return n;
}
const says = (re) => (n) => re.test(n.text) || re.test(n.desc);

async function launch() {
  const time = /TotalTime: (\d+)/.exec(sh(`am start -W -n ${PKG}/.MainActivity`))?.[1];
  const page = await Page.open();
  return { page, time };
}

// ==================== the test ====================
adb('reverse', 'tcp:4999', 'tcp:4999');
adb('install', '-r', '-g', apk);
sh(`pm revoke ${PKG} android.permission.CAMERA`); // so the question is really asked
sh('settings put global window_animation_scale 0; settings put global transition_animation_scale 0; settings put global animator_duration_scale 0');
sh('wm dismiss-keyguard');
adb('logcat', '-c');
const phone = `Android ${sh('getprop ro.build.version.release').trim()}, ${sh('wm size').trim()}, ${/versionName=(\S+)/.exec(sh('dumpsys package com.google.android.webview'))?.[1] || '?'}`;
console.log(phone);

let app;
await step('Opens on Home', async () => {
  const { page, time } = await launch();
  app = page;
  await app.shows('Wear this today', 30000);
  await sleep(1500);
  shot('home');
  return `cold start ${time} ms`;
});

await step('Nothing hides under the status bar or the gesture bar', async () => {
  const r = await app.js(`
    const header = document.querySelector('header'); const tabs = document.querySelector('nav[aria-label=Tabs]');
    const title = header.querySelector('a, p').getBoundingClientRect();
    return { titleTop: Math.round(title.top), headerPadding: getComputedStyle(header).paddingTop, tabsBottom: Math.round(innerHeight - tabs.getBoundingClientRect().bottom), tabsPadding: getComputedStyle(tabs).paddingBottom, height: innerHeight, dpr: devicePixelRatio, wide: document.documentElement.scrollWidth - innerWidth };
  `);
  const bar = Number(/statusBars[^\n]*?frame=\[\d+,\d+\]\[\d+,(\d+)\]/.exec(sh('dumpsys window'))?.[1] || 0) / r.dpr;
  const full = Number(/(\d+)x(\d+)/.exec(sh('wm size'))[2]) / r.dpr;
  const embedded = full - r.height > 20; // older phones: the page starts below the bar by itself
  if (!embedded && r.titleTop < bar - 1) throw new Error(`The title starts at ${r.titleTop}px, the status bar ends at ${Math.round(bar)}px`);
  if (r.wide > 0) throw new Error(`The page is ${r.wide}px too wide`);
  return { ...r, statusBar: Math.round(bar), embedded };
});

for (const [tab, text, name] of [['Wardrobe', 'Denim Button Shirt', 'wardrobe'], ['Outfits', 'Find My Outfit', 'outfits'], ['History', 'days logged', 'history']]) {
  await step(`Tab: ${tab}`, async () => {
    await app.tap(tab);
    await app.shows(text);
    await sleep(900);
    shot(name);
  });
}

await step('A piece opens, and Back closes it', async () => {
  await app.tap('Wardrobe');
  await app.tap('Denim Button Shirt');
  await app.shows('Last time');
  await sleep(500);
  shot('piece');
  back();
  await until('the panel to close', async () => (await app.panels()) === 0);
  if ((await app.path()) !== '/wardrobe') throw new Error(`Back went to ${await app.path()}`);
});

await step('Back goes from a tab to Home, then out of the app', async () => {
  back();
  await until('Home', async () => (await app.path()) === '/dashboard');
  back();
  await until('the phone’s home screen', () => front() !== PKG);
  sh(`am start -n ${PKG}/.MainActivity`);
  await until('the app again', () => front() === PKG);
  await app.shows('Wear this today');
});

await step('Mix and match by swiping', async () => {
  await app.tap('Outfits');
  await app.tap('Mix and match');
  await app.shows('Shuffle');
  const top = () => app.js("return document.querySelector('[role=group][aria-label^=\"Top: \"]').getAttribute('aria-label')");
  const before = await top();
  const at = await app.js("const r = document.querySelector('[role=group][aria-label^=\"Top: \"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }");
  await app.swipe(at.x + 60, at.y, -170);
  const after = await until('another top', async () => { const now = await top(); return now !== before && now; });
  await app.tap('Add a bag');
  await app.tap('Teal Satchel');
  await app.tap('Done');
  await sleep(700);
  shot('mix');
  return `${before} -> ${after}`;
});

await step('Try it on', async () => {
  await app.tap('Try it on');
  await app.tap('Woman');
  const t = Date.now();
  await until('the dressed mannequin', () => app.js("return Boolean(document.querySelector('[role=dialog] canvas'))"), 60000);
  await sleep(500);
  shot('try-on');
  back();
  await until('the panel to close', async () => (await app.panels()) === 0);
  return `${Date.now() - t} ms`;
});

await step('Ideas for a wedding', async () => {
  await app.tap('Ideas');
  await app.tap('Wedding / Traditional');
  await app.shows('Kurta', 8000).catch(() => app.shows('Saree'));
  await sleep(700);
  shot('ideas-wedding');
});

await step('Adding asks a visitor to sign up, not before', async () => {
  await app.tap('Add clothes');
  await app.shows('Take photo');
  await sleep(500);
  shot('add');
  await app.tap('Choose from gallery');
  await app.shows('Create your account');
  await sleep(500);
  shot('sign-up');
  back();
  await until('the panel to close', async () => (await app.panels()) === 0);
});

await step('Continue with Google, and back into the app', async () => {
  sh("echo 'chrome --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome");
  await app.tap('Home');
  await app.tap('Sign in');
  await app.tap('Continue with Google');
  await until('the phone’s browser', () => front() !== PKG, 20000);
  await sleep(4000);
  shot('google-page');
  for (const word of [/use without an account|accept & continue|no thanks|got it/i, /use without an account|no thanks|got it/i]) {
    const n = nodes().find(says(word));
    if (n) { sh(`input tap ${Math.round(n.x)} ${Math.round(n.y)}`); await sleep(2500); }
  }
  await tapPhone('"Continue as Mina"', says(/Continue as Mina/), 20000);
  await until('the app', () => front() === PKG, 15000);
  await app.shows('Mina', 15000);
  await sleep(800);
  shot('new-person');
  await until('no open panel', async () => (await app.panels()) === 0);
  const kept = await app.js("return Object.keys(localStorage).filter((k) => k.startsWith('capsul-google'))");
  if (kept.length) throw new Error(`Left behind: ${kept}`);
});

await step('Signing in with email works too', async () => {
  if (!(await app.js("return Boolean(localStorage.capsul_current_user)"))) {
    await app.tap('Sign in');
  } else {
    await app.tap('Account');
    await app.shows('Sign out');
    await sleep(500);
    shot('account');
    await app.tap('Sign out');
    await app.tap('Sign in');
  }
  await app.type('Email', 'mina@example.com');
  await app.type('Password', 'secret-pass-1');
  await sleep(900);
  shot('keyboard');
  const seen = await app.js("const r = document.activeElement.getBoundingClientRect(); return { bottom: Math.round(r.bottom), view: Math.round(visualViewport.height + visualViewport.offsetTop) }");
  if (seen.bottom > seen.view) throw new Error(`The keyboard covers the field: ${JSON.stringify(seen)}`);
  await app.js("document.activeElement.blur()");
  await app.js("document.querySelector('[role=dialog] form button[type=submit]').click()");
  await until('to be signed in', () => app.js('return Boolean(localStorage.capsul_current_user)'));
  await app.tap('Home');
  await app.shows('Start with what you wore this week');
  return seen;
});

await step('Several photos from the gallery, backgrounds removed', async () => {
  const photos = fs.readdirSync('tests/app/photos').filter((f) => /\.jpg$/.test(f)).slice(0, 2);
  sh('mkdir -p /sdcard/Pictures');
  for (const f of photos) {
    adb('push', `tests/app/photos/${f}`, `/sdcard/Pictures/${f}`);
    sh(`am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/${f} >/dev/null; content call --method scan_file --uri content://media --arg /sdcard/Pictures/${f} >/dev/null 2>&1 || true`);
  }
  await sleep(2500);
  await app.tap('Add clothes');
  await app.tap('Choose from gallery');
  await until('the phone’s photo picker', () => front() !== PKG || nodes().some(says(/photo|recent|album/i)), 20000);
  await sleep(3000);
  shot('picker');
  const pictures = await until('photos in the picker', () => {
    const found = nodes().filter((n) => (/photo taken|image|jpg/i.test(n.desc) || /icon_thumbnail/.test(n.id)) && n.w > 150 && n.h > 150);
    return found.length >= 2 && found;
  }, 20000);
  for (const n of pictures.slice(0, 2)) { sh(`input tap ${Math.round(n.x)} ${Math.round(n.y)}`); await sleep(800); }
  shot('picker-chosen');
  await tapPhone('the picker’s Add button', says(/^(add|done|select)( \(?\d+\)?)?$/i));
  await app.shows('New piece, 1 of 2', 20000);
  const t = Date.now();
  await until('the background to go', () => app.js("return !document.body.innerText.includes('Taking the background away') && !document.querySelector('[aria-busy=true]')"), 90000);
  const first = Date.now() - t;
  await sleep(500);
  shot('clean-photo');
  const name1 = await app.js("return document.getElementById('cloth-name').placeholder");
  await app.tap('Save and next');
  await app.shows('New piece, 2 of 2');
  await until('the background to go', () => app.js("return !document.body.innerText.includes('Taking the background away') && !document.querySelector('[aria-busy=true]')"), 90000);
  const name2 = await app.js("return document.getElementById('cloth-name').placeholder");
  await app.tap('Save');
  await app.shows('2 pieces added');
  const s = await until('both on the server', async () => { const x = await server('/state'); return x.clothes.length === 2 && x.files.length === 2 && x; }, 20000);
  return { first: `${first} ms`, names: [name1, name2], files: s.files.map((f) => `${f[1]} ${Math.round(f[2] / 1024)} KB`) };
});

await step('The camera asks first, then the photo is added', async () => {
  await app.tap('Add clothes');
  await app.tap('Take photo');
  await sleep(2000);
  shot('camera-question');
  await tapPhone('"While using the app"', says(/while using the app|only this time|^allow$/i), 15000);
  await until('the camera', () => front() !== PKG && !/permissioncontroller/.test(front() || ''), 20000);
  await sleep(4000);
  const skip = nodes().find(says(/^(next|skip|deny|don.t allow|got it)$/i));
  if (skip) { sh(`input tap ${Math.round(skip.x)} ${Math.round(skip.y)}`); await sleep(1500); }
  shot('camera');
  await tapPhone('the shutter', (n) => /shutter/i.test(n.id) || /shutter|take photo|capture/i.test(n.desc));
  await sleep(3500);
  await tapPhone('the tick', (n) => /done_button|btn_done|confirm/i.test(n.id) || /^(done|ok|confirm)$/i.test(n.desc) || /^(ok|done)$/i.test(n.text));
  await until('the app', () => front() === PKG, 20000);
  await app.shows('New piece', 20000);
  await until('the photo to be ready', () => app.js("return !document.querySelector('[aria-busy=true]')"), 90000);
  await sleep(500);
  shot('camera-photo');
  await app.tap('Save');
  await until('three on the server', async () => (await server('/state')).clothes.length === 3, 30000);
});

await step('Without internet: opens, shows the clothes, keeps changes for later', async () => {
  adb('reverse', '--remove', 'tcp:4999');
  sh(`am force-stop ${PKG}`);
  app = (await launch()).page;
  await app.tap('Wardrobe', 30000);
  await until('the clothes', () => app.js("return document.querySelectorAll('main li button').length === 3"), 15000);
  await app.js("document.querySelector('main li button').click()");
  await app.tap('Add to favorites');
  await sleep(1200);
  shot('offline');
  if ((await server('/state')).clothes.some((c) => c.favorite)) throw new Error('It was not offline');
  back();
  adb('reverse', 'tcp:4999', 'tcp:4999');
  await app.js("window.dispatchEvent(new Event('online'))");
  await until('the change on the server', async () => (await server('/state')).clothes.some((c) => c.favorite), 60000);
});

await step('The page starts again by itself where it was', async () => {
  await app.tap('Wardrobe');
  await app.js('setTimeout(() => location.reload(), 50)');
  await sleep(2500);
  app = await Page.open();
  await until('Wardrobe again', async () => (await app.path()) === '/wardrobe' && app.js("return document.querySelectorAll('main li button').length === 3"), 20000);
});

await step('Shortcut on the app icon: Add clothes', async () => {
  sh(`am force-stop ${PKG}`);
  sh(`am start -a android.intent.action.VIEW -d 'com.capsulspace.app://open/wardrobe?add=1' ${PKG}`);
  app = await Page.open();
  await app.shows('Take photo', 30000);
  back();
  sh(`am start -a android.intent.action.VIEW -d 'com.capsulspace.app://open/outfit?mode=build' ${PKG}`);
  await until('Mix and match', async () => (await app.path()).startsWith('/outfit?mode=build'));
  sh(`am start -a android.intent.action.VIEW -d 'com.capsulspace.app://open/api/secret' ${PKG}`);
  await sleep(1500);
  if (!(await app.path()).startsWith('/outfit')) throw new Error('An unknown link was opened');
});

await step('Dark phones: the app stays light and readable', async () => {
  sh('cmd uimode night yes');
  await sleep(1500);
  await app.tap('Home');
  await sleep(1200);
  shot('dark-phone');
  sh('cmd uimode night no');
});

await step('Large text on the phone', async () => {
  sh('settings put system font_scale 1.3');
  sh(`am force-stop ${PKG}`);
  app = (await launch()).page;
  await app.shows('Wear', 30000).catch(() => {});
  await sleep(2000);
  shot('large-text-home');
  await app.tap('Wardrobe');
  await sleep(1000);
  shot('large-text-wardrobe');
  const wide = await app.js('return document.documentElement.scrollWidth - innerWidth');
  sh('settings put system font_scale 1.0');
  if (wide > 0) throw new Error(`The page is ${wide}px too wide`);
});

await step('No crash and no error on any screen', async () => {
  const crash = adb('logcat', '-d', '-b', 'crash');
  const log = adb('logcat', '-d', '-s', 'Capacitor/Console:E', 'chromium:E', 'AndroidRuntime:E');
  fs.writeFileSync(path.join(out, 'log.txt'), `${crash}\n${log}`);
  if (crash.includes(PKG)) throw new Error('The app crashed, see log.txt');
  if (app.errors.length) throw new Error(app.errors.join(' | '));
});

const bad = results.filter((r) => !r.ok);
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ phone, results }, null, 2));
console.log(`\n${results.length - bad.length} of ${results.length} fine`);
process.exit(bad.length ? 1 : 0);
