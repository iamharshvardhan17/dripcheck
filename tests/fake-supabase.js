/*
 * A pretend Supabase for tests: sign-in, the clothes, wear_log and photo storage the app uses, all
 * in memory on port 4999. Made-up people only: mina@example.com / secret-pass-1 and
 * omar@example.com / secret-pass-2.
 *
 * GET  /state               what is stored, and the last requests
 * GET  /ctl?fail=1          be "down" (0 = up again); also bucket=0, delay=ms, plan=pro, lose=1
 * POST /seed                add rows to clothes
 */
const http = require('http');
const crypto = require('crypto');

const users = new Map(); // email -> { id, password, user }
const files = new Map(); // path -> { type, body }
const codes = new Map(); // one-time code -> what the app promised to know
const t = { clothes: [], wear_log: [], subscriptions: [] };
const ctl = { fail: false, bucket: true, delay: 0, plan: 'free', log: [] };
const keys = { clothes: ['id'], wear_log: ['user_id', 'worn_on', 'cloth_id'], subscriptions: ['user_id'] };
const limits = { free: 10, basic: 50 };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function mk(email, password, name) {
  const id = crypto.randomUUID();
  const user = { id, aud: 'authenticated', role: 'authenticated', email, email_confirmed_at: new Date().toISOString(), app_metadata: { provider: 'email' }, user_metadata: { full_name: name }, identities: [{}], created_at: new Date().toISOString() };
  const u = { id, password, user };
  users.set(email, u);
  return u;
}
mk('mina@example.com', 'secret-pass-1', 'Mina Test');
mk('omar@example.com', 'secret-pass-2', 'Omar Test');
const session = (u) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, exp, role: 'authenticated', email: u.user.email, aud: 'authenticated' })}.sig`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: `r-${u.id}`, user: u.user };
};
const byId = (id) => [...users.values()].find((u) => u.id === id);
const who = (req) => {
  try { return byId(JSON.parse(Buffer.from((req.headers.authorization || '').split('.')[1], 'base64url')).sub); } catch { return null; }
};

http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c)).on('end', () => setTimeout(() => {
    const raw = Buffer.concat(chunks);
    const url = new URL(req.url, 'http://x');
    const p = decodeURIComponent(url.pathname);
    const q = url.searchParams;
    const send = (code, body, type = 'application/json') => {
      res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, authorization, apikey, content-type, prefer, x-client-info, x-upsert, accept-profile, content-profile, cache-control, x-supabase-api-version', 'Access-Control-Allow-Methods': '*, GET, POST, PATCH, PUT, DELETE', 'Access-Control-Expose-Headers': '*' });
      res.end(type === 'application/json' ? (body === undefined ? '' : JSON.stringify(body)) : body);
    };
    if (req.method === 'OPTIONS') return send(200, {});
    if (p === '/ctl') {
      for (const [k, v] of q) ctl[k] = v === '1' ? true : v === '0' ? false : k === 'delay' ? Number(v) : v;
      return send(200, { ...ctl, log: undefined });
    }
    if (p === '/state') return send(200, { ...t, clothes: t.clothes.map((c) => ({ ...c, image_url: String(c.image_url).slice(0, 80) })), files: [...files].map(([k, v]) => [k, v.type, v.body.length]), users: [...users.keys()], log: ctl.log.slice(-60) });
    if (p === '/seed') { t.clothes.push(...JSON.parse(raw)); return send(200, t.clothes.length); }
    if (p === '/save' && process.env.SAVE_TO) { require('fs').writeFileSync(`${process.env.SAVE_TO}/${q.get('name').replace(/[^\w.-]/g, '')}`, raw); return send(200, raw.length); }
    if (p === '/log0') { ctl.log = []; return send(200, 1); }
    ctl.log.push(`${req.method} ${p}${url.search.slice(0, 90)} ${raw.length}`);
    if (ctl.fail) return send(503, { message: 'down' });
    const json = () => { try { return JSON.parse(raw); } catch { return {}; } };
    const admin = (req.headers.authorization || '').includes('fake-service');
    const me = who(req);

    // "Continue with Google": a page with one link back to the app, which carries a one-time code
    if (p === '/auth/v1/authorize') {
      const code = crypto.randomUUID();
      codes.set(code, q.get('code_challenge'));
      const back = new URL(q.get('redirect_to'));
      back.searchParams.set('code', code);
      return send(200, `<!doctype html><meta name="viewport" content="width=device-width"><h1>Pretend Google</h1><p><a href="${back}" style="font-size:24px">Continue as Mina</a>`, 'text/html');
    }
    if (p === '/auth/v1/token') {
      const b = json();
      if (q.get('grant_type') === 'pkce') {
        const right = codes.get(b.auth_code) === crypto.createHash('sha256').update(b.code_verifier || '').digest('base64url');
        codes.delete(b.auth_code);
        return right ? send(200, session(users.get('mina@example.com'))) : send(400, { error_code: 'bad_code_verifier', msg: 'code challenge does not match' });
      }
      if (q.get('grant_type') === 'password') {
        const u = users.get(b.email);
        return u && u.password === b.password ? send(200, session(u)) : send(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      }
      const u = byId((b.refresh_token || '').slice(2));
      return u ? send(200, session(u)) : send(400, { error_code: 'refresh_token_not_found', msg: 'gone' });
    }
    if (p === '/auth/v1/signup') { const b = json(); const u = mk(b.email, b.password, b.data?.full_name); return send(200, { ...u.user, email_confirmed_at: null }); }
    if (p === '/auth/v1/recover') return send(200, {});
    if (p === '/auth/v1/logout') return send(204);
    if (p === '/auth/v1/user') {
      if (!me) return send(401, { msg: 'no' });
      if (req.method === 'PUT') me.password = json().password || me.password;
      return send(200, me.user);
    }
    const au = /^\/auth\/v1\/admin\/users\/(.+)$/.exec(p);
    if (au && admin) {
      const u = byId(au[1]);
      if (!u) return send(404, { msg: 'User not found' });
      if (req.method === 'DELETE') {
        users.delete(u.user.email);
        for (const k in t) t[k] = t[k].filter((r) => r.user_id !== u.id);
      }
      return send(200, u.user);
    }

    if (p === '/rest/v1/rpc/my_plan') return send(200, ctl.plan);
    const tb = /^\/rest\/v1\/(\w+)$/.exec(p)?.[1];
    if (tb && t[tb]) {
      if (!me && !admin) return send(401, { message: 'no user' });
      const match = (r) => (admin || r.user_id === me.id) && [...q].every(([k, v]) => {
        if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) return true;
        const [, op, val] = /^(\w+)\.(.*)$/s.exec(v);
        if (op === 'eq') return String(r[k]) === val;
        if (op === 'in') return val.slice(1, -1).split(',').map((x) => x.replace(/"/g, '')).includes(String(r[k]));
        if (op === 'like') return String(r[k]).startsWith(val.replace('%', ''));
        if (op === 'gte') return String(r[k]) >= val;
        return true;
      });
      if (req.method === 'GET') {
        const rows = t[tb].filter(match).sort((a, b) => String(b.date_added || '').localeCompare(String(a.date_added || '')));
        const from = Number(q.get('offset') || 0);
        const out = rows.slice(from, from + Math.min(1000, Number(q.get('limit') || 1000)));
        return send(200, (req.headers.accept || '').includes('pgrst.object') ? out[0] : out);
      }
      if (req.method === 'POST') {
        const rows = [].concat(json());
        for (const r of rows) {
          const i = t[tb].findIndex((x) => keys[tb].every((k) => x[k] === r[k]));
          if (i >= 0) t[tb][i] = { ...t[tb][i], ...r };
          else {
            if (tb === 'clothes' && t.clothes.filter((c) => c.user_id === me.id).length >= (limits[ctl.plan] || 1e9)) return send(400, { code: 'P0001', message: 'PLAN_LIMIT' });
            t[tb].push(r);
          }
        }
        if (ctl.lose) { ctl.lose = 0; return res.destroy(); }
        return send(201);
      }
      if (req.method === 'PATCH') { const hit = []; t[tb].forEach((r, i) => { if (match(r)) { t[tb][i] = { ...r, ...json() }; hit.push({ id: r.id }); } }); if (ctl.lose) { ctl.lose = 0; return res.destroy(); } return q.has('select') ? send(200, hit) : send(204); }
      if (req.method === 'DELETE') { t[tb] = t[tb].filter((r) => !match(r)); return send(204); }
    }

    if (p.startsWith('/storage/v1/')) {
      const s = p.slice('/storage/v1'.length);
      if (!ctl.bucket) return send(400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
      if (s.startsWith('/object/sign/photos/')) { const f = files.get(s.slice(20)); return f ? send(200, f.body, f.type) : send(404, {}); }
      if (s === '/object/sign/photos') return send(200, json().paths.map((path) => (files.has(path) ? { path, error: null, signedURL: `/object/sign/photos/${path}?token=x${Date.now()}` } : { path, error: 'Either the object does not exist', signedURL: null })));
      if (s === '/object/list/photos') { const pre = json().prefix; return send(200, [...files.keys()].filter((k) => k.startsWith(`${pre}/`)).map((k) => ({ name: k.slice(pre.length + 1), id: k }))); }
      if (s === '/object/photos' && req.method === 'DELETE') { json().prefixes.forEach((k) => files.delete(k)); return send(200, []); }
      const path = s.replace(/^\/object\/(authenticated\/)?photos\//, '');
      if (req.method === 'POST') {
        if (!me || !path.startsWith(`${me.id}/`)) return send(403, { statusCode: '403', message: 'new row violates row-level security policy' });
        const ct = req.headers['content-type'] || '';
        let body = raw; let type = ct;
        if (ct.startsWith('multipart')) {
          const b = Buffer.from(`--${/boundary=(.+)$/.exec(ct)[1]}`);
          let at = 0; const parts = [];
          for (;;) { const n = raw.indexOf(b, at + 1); if (n < 0) break; parts.push(raw.subarray(at, n)); at = n; }
          const part = parts.find((x) => /image\//.test(x.subarray(0, 300).toString('latin1')));
          const h = part.indexOf('\r\n\r\n');
          type = /Content-Type: (\S+)/i.exec(part.subarray(0, h).toString('latin1'))[1];
          body = part.subarray(h + 4, part.length - 2);
        }
        files.set(path, { type, body });
        return send(200, { Key: `photos/${path}`, path, id: path });
      }
      const f = files.get(path);
      return f ? send(200, f.body, f.type) : send(404, { message: 'no file' });
    }
    send(404, { message: `mock: ${req.method} ${p}` });
  }, ctl.delay));
}).listen(4999, '127.0.0.1', () => console.log('pretend Supabase on http://127.0.0.1:4999'));
