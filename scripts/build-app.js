// Builds the pages for the Android and iPhone app into ./out (see capacitor.config.json).
// The app has no server of its own: server routes stay on the website, so they are set aside
// for this build and always put back, also when the build fails.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const aside = [
  ['src/app/api', 'src/app/_api'], // folders starting with _ are not pages
  ['src/middleware.js', 'src/_middleware.js.off'],
].map(([a, b]) => [path.join(root, a), path.join(root, b)]);

for (const [, to] of aside) if (fs.existsSync(to)) throw new Error(`${to} is left over from an earlier build: move it back first`);
const moved = [];
const putBack = () => {
  for (const [from, to] of moved.reverse()) if (fs.existsSync(to)) fs.renameSync(to, from);
  moved.length = 0;
};
// Stopped with Ctrl+C or a closed window: still put the server routes back
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { putBack(); process.exit(1); });
try {
  for (const [from, to] of aside) {
    fs.renameSync(from, to);
    moved.push([from, to]);
  }
  execSync('npx next build', { cwd: root, stdio: 'inherit', env: { ...process.env, CAPSUL_APP: '1' } });
} finally {
  putBack();
}
// Copies the pages and plugins into the phone projects. The iPhone project can only be synced on a Mac.
execSync(`npx cap sync ${process.platform === 'darwin' ? '' : 'android'}`, { cwd: root, stdio: 'inherit' });
