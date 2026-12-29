// AdSmith — AI product photos for online sellers (a Photoroom-style app).
// Remove backgrounds, place products in AI scenes, add shadows, text and badges, resize for every marketplace, edit in batch.
// Zero dependencies: Node 18+ (built-in fetch). Data in DATA_DIR (db.json + images).
//
//   FAL_KEY            fal.ai key: background removal (BiRefNet), AI backgrounds (Bria Product Shot), Magic Retouch (Bria Eraser), AI Expand (Bria Expand)
//   PUBLIC_URL         this app's public address (fal downloads the images from here), e.g. https://adsmith.shipvolta.com
//   STRIPE_SECRET_KEY  paid plans (Pro / Business) with Stripe Checkout; CURRENCY (default usd)
//   FREE_CREDITS / PRO_CREDITS / BUSINESS_CREDITS   AI credits per month (default 10 / 300 / 1200); PRO_PRICE / BUSINESS_PRICE (default 12 / 34)
//   DEMO_AI=1          tests only: AI steps return the input image instead of calling fal
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path'), zlib = require('zlib');

const PORT = process.env.PORT || 3000, DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data'), PUB = path.join(__dirname, 'public');
const IMG_DIR = path.join(DATA_DIR, 'img'); fs.mkdirSync(IMG_DIR, { recursive: true });
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const FAL_KEY = process.env.FAL_KEY || '', DEMO = process.env.DEMO_AI === '1';
const MM_KEY = process.env.MINIMAX_API_KEY || '', MM_BASE = (process.env.MINIMAX_BASE_URL || 'https://api.minimax.io/v1').replace(/\/$/, ''), MM_MODEL = process.env.MINIMAX_MODEL || 'MiniMax-M3';
const STRIPE = process.env.STRIPE_SECRET_KEY || '', CURRENCY = (process.env.CURRENCY || 'usd').toLowerCase();
const PLANS = {
  free: { name: 'Free', price: 0, credits: +(process.env.FREE_CREDITS || 10), hd: false, batch: 5 },
  pro: { name: 'Pro', price: +(process.env.PRO_PRICE || 12), credits: +(process.env.PRO_CREDITS || 300), hd: true, batch: 250 },
  business: { name: 'Business', price: +(process.env.BUSINESS_PRICE || 34), credits: +(process.env.BUSINESS_CREDITS || 1200), hd: true, batch: 1000 },
};
const GUEST_CUTOUTS = 5; // background removals a day without an account

// ---------- storage ----------
const DB_FILE = path.join(DATA_DIR, 'db.json');
let db = { users: {}, sessions: {}, projects: {}, images: {} };
try { db = { ...db, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; } catch (_) {}
let saveT = null;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db)); fs.renameSync(DB_FILE + '.tmp', DB_FILE); }, 150); };

// write pending changes before a redeploy or restart stops the server
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { try { clearTimeout(saveT); fs.writeFileSync(DB_FILE, JSON.stringify(db)); } catch (_) {} process.exit(0); });
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const checkPw = (pw, h) => { const [salt, x] = String(h).split(':'); if (!salt || !x) return false; const y = crypto.scryptSync(pw, salt, 32).toString('hex'); return crypto.timingSafeEqual(Buffer.from(x, 'hex'), Buffer.from(y, 'hex')); };
const id = (n = 9) => crypto.randomBytes(n).toString('base64url');
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
const today = () => new Date().toISOString().slice(0, 10), month = () => new Date().toISOString().slice(0, 7);

// ---------- listing writer: titles, bullets, descriptions, tags and captions for each marketplace (MiniMax text AI) ----------
const SHOPS = { amazon: 'Amazon (title up to 200 characters with brand, product, key feature, size/quantity; 5 bullet points that start with a short benefit in capitals; search terms)', etsy: 'Etsy (title up to 140 characters front-loaded with what buyers search; 13 tags of up to 20 characters each; warm, personal description)', ebay: 'eBay (title up to 80 characters packed with search words; item specifics as bullets)', shopify: 'Shopify or your own shop (SEO title up to 60 characters, a meta description up to 155 characters, a persuasive description)', instagram: 'Instagram or TikTok (a caption with a hook, 3 short lines and 15 hashtags)' };
async function writeListing(b) {
  const shop = SHOPS[b.shop] ? b.shop : 'amazon', r = await fetch(MM_BASE + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + MM_KEY }, signal: AbortSignal.timeout(90000),
    body: JSON.stringify({ model: MM_MODEL, temperature: 0.6, messages: [{ role: 'system', content: `You write product listings that rank in marketplace search and convert. Write for ${SHOPS[shop]}. Reply with JSON only: {"title": "", "bullets": ["5 bullet points"], "description": "2 to 4 short paragraphs separated by a blank line", "tags": ["search keywords or hashtags"], "caption": "a short social media caption"}. Use only facts the seller gave; never invent certifications, materials, sizes or claims. Language: ${clean(b.lang, 30) || 'English'}. Tone: ${clean(b.tone, 30) || 'clear and friendly'}. No emojis except in the caption.` },
      { role: 'user', content: `Product: ${clean(b.product, 200)}\nBrand: ${clean(b.brand, 80)}\nDetails and features: ${clean(b.details, 2000)}\nWho it is for: ${clean(b.audience, 200)}\nKeywords to include: ${clean(b.keywords, 300)}` }] }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('The writer is busy. Try again in a minute.');
  let t = String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  const o = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  return { shop, title: clean(o.title, 250), bullets: (o.bullets || []).map(x => clean(x, 500)).filter(Boolean).slice(0, 7), description: String(o.description || '').slice(0, 4000), tags: (o.tags || []).map(x => clean(x, 40)).filter(Boolean).slice(0, 30), caption: String(o.caption || '').slice(0, 1200) }; }
// ---------- plans and credits ----------
const planOf = u => (u && u.plan && PLANS[u.plan] && (u.planUntil || 0) > Date.now() ? u.plan : 'free');
const creditsLeft = u => { const used = u.mon === month() ? u.used || 0 : 0; return Math.max(0, PLANS[planOf(u)].credits + (u.bonus || 0) - used); };
const spend = (u, n) => { if (u.mon !== month()) { u.mon = month(); u.used = 0; } u.used = (u.used || 0) + n; };
async function stripe(pathname, form) {
  const r = await fetch((process.env.STRIPE_API || 'https://api.stripe.com/v1/') + pathname, { method: form ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + STRIPE, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body: form ? new URLSearchParams(form) : undefined });
  const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'Payment service error'); return j;
}
const periodEnd = sub => 1000 * (sub.current_period_end || (sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].current_period_end) || 0);
async function refreshPlan(u) { // a paid plan that has run out: ask Stripe (at most once an hour) whether it renewed
  if (!STRIPE || !u.sub || planOf(u) !== 'free' || Date.now() - (u.subChecked || 0) < 36e5) return;
  u.subChecked = Date.now();
  try { const sub = await stripe('subscriptions/' + encodeURIComponent(u.sub)); if (['active', 'trialing'].includes(sub.status)) u.planUntil = periodEnd(sub) + 36e5 * 6; else if (sub.status === 'canceled') u.sub = null; save(); } catch (_) {}
}

// ---------- images ----------
const sniff = b => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'png' : b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' ? 'webp' : null;
function pngSize(b) { return b.slice(1, 4).toString() === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; }
function storeImage(buf, owner, kind) {
  const ext = sniff(buf); if (!ext) throw new Error('Use a PNG, JPG or WebP image.');
  const iid = id(10) + '.' + ext; fs.writeFileSync(path.join(IMG_DIR, iid), buf);
  db.images[iid] = { owner: owner || null, kind, at: Date.now(), size: buf.length }; save(); return iid;
}
const imgUrl = (req, iid) => (PUBLIC_URL || `${(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${req.headers['x-forwarded-host'] || req.headers.host}`) + '/img/' + iid;
const imgId = v => { const m = String(v || '').match(/([\w-]{10,20}\.(?:png|jpg|webp))$/); return m && db.images[m[1]] && fs.existsSync(path.join(IMG_DIR, m[1])) ? m[1] : null; };
async function fetchImage(url) { const r = await fetch(url, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('Could not download the result'); return Buffer.from(await r.arrayBuffer()); }
let AI_DOWN = 0; const aiPaused = () => Date.now() - AI_DOWN < 3 * 3600e3; // fal out of balance: say so clearly and stop selling plans for a while
function falFail(model, r, j) { console.error(model, r.status, JSON.stringify(j).slice(0, 300)); if (r.status === 402 || r.status === 403 || /balance|locked/i.test(JSON.stringify(j))) { AI_DOWN = Date.now(); return new Error('Our AI tools are paused for maintenance for a short while. Nothing was taken from your credits. Please try again later.'); } return new Error('The AI is busy right now. Try again in a moment.'); }
async function fal(model, input) {
  const r = await fetch('https://fal.run/' + model, { method: 'POST', headers: { Authorization: 'Key ' + FAL_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal: AbortSignal.timeout(180000) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw falFail(model, r, j); AI_DOWN = 0; return j;
}
// e-mail through Resend (optional): password reset links
const RESEND = process.env.RESEND_API_KEY || '', MAIL_FROM = process.env.MAIL_FROM || 'AdSmith <onboarding@resend.dev>';
async function mail(to, subject, html) { if (!RESEND || !to) return false; try { const r = await fetch(process.env.RESEND_API || 'https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + RESEND, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, html }), signal: AbortSignal.timeout(10000) }); return r.ok; } catch (e) { return false; } }
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const aiReady = () => DEMO || !!FAL_KEY;
// long AI jobs (product videos) go through fal's queue: submit now, poll until ready
async function falQueue(model, input) {
  const r = await fetch('https://queue.fal.run/' + model, { method: 'POST', headers: { Authorization: 'Key ' + FAL_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal: AbortSignal.timeout(60000) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.status_url) throw falFail(model, r, j); AI_DOWN = 0;
  for (let i = 0; i < 120; i++) { await new Promise(x => setTimeout(x, 5000));
    const st = await (await fetch(j.status_url, { headers: { Authorization: 'Key ' + FAL_KEY } })).json().catch(() => ({}));
    if (st.status === 'COMPLETED') { const out = await (await fetch(j.response_url, { headers: { Authorization: 'Key ' + FAL_KEY } })).json(); if (out.detail) throw new Error('The video could not be made. Try another photo.'); return out; }
    if (st.status && !['IN_QUEUE', 'IN_PROGRESS'].includes(st.status)) throw new Error('The video could not be made. Try again.'); }
  throw new Error('The video took too long. Try again.');
}
const VID_DIR = path.join(DATA_DIR, 'vid'); fs.mkdirSync(VID_DIR, { recursive: true });
const VIDEO_CREDITS = +(process.env.VIDEO_CREDITS || 8);

// ---------- http helpers ----------
const MIME = { '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.ico': 'image/x-icon' };
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const userOf = req => { const t = (req.headers.authorization || '').replace(/^Bearer /, ''); const n = db.sessions[t]; return n && db.users[n] ? db.users[n] : null; };
async function body(req, lim = 3e5) { let n = 0; const ch = []; for await (const c of req) { n += c.length; if (n > lim) throw Object.assign(new Error('too big'), { code: 413 }); ch.push(c); } return Buffer.concat(ch); }
const rate = new Map(); const limited = (key, max, ms) => { const a = (rate.get(key) || []).filter(t => Date.now() - t < ms); if (a.length >= max) return true; a.push(Date.now()); rate.set(key, a); return false; };
const meOut = u => { const p = planOf(u); return { name: u.name, email: u.email || '', plan: p, planUntil: p === 'free' ? null : u.planUntil, credits: creditsLeft(u), monthly: PLANS[p].credits, hd: PLANS[p].hd, batch: PLANS[p].batch, brand: u.brand || null, canManage: !!(STRIPE && u.customer) }; };
const base = req => PUBLIC_URL || `${(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${req.headers['x-forwarded-host'] || req.headers.host}`;
const guestUse = new Map(); // ip -> {day, n}

const ASSET_V = Date.now().toString(36);
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname;
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    if (p.startsWith('/api/')) {
      const me = userOf(req), ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim();
      const isUpload = p === '/api/upload';
      const raw = ['POST', 'PUT', 'DELETE'].includes(req.method) ? await body(req, isUpload ? 16e6 : p.startsWith('/api/projects') ? 4e6 : 3e5) : Buffer.alloc(0);
      let b = {}; if (!isUpload && raw.length) { try { b = JSON.parse(raw.toString()); } catch (_) { return send(res, 400, { error: 'Bad request' }); } }
      const M = (m, re) => req.method === m && (typeof re === 'string' ? p === re : p.match(re)); let m;

      if (M('GET', '/api/info')) return send(res, 200, { writer: !!MM_KEY, paused: aiPaused(), ai: aiReady(), payments: !!STRIPE, currency: CURRENCY, guestCutouts: GUEST_CUTOUTS, plans: Object.entries(PLANS).map(([k, v]) => ({ id: k, ...v })) });
      // forgot password: e-mail a one-hour link (same answer whether or not the account exists)
      if (M('POST', '/api/forgot')) {
        if (limited('forgot:' + ip, 5, 36e5)) return send(res, 429, { error: 'Too many tries. Wait a while and try again.' });
        if (!RESEND) return send(res, 400, { error: 'Password reset by e-mail is not switched on yet. Contact support.' });
        const w = clean(b.who, 120).toLowerCase(), u = db.users[w] || Object.values(db.users).find(x => x.email && x.email === w);
        if (u && u.email) { const t = id(24); db.resets = db.resets || {}; for (const [k, v] of Object.entries(db.resets)) if (Date.now() - v.at > 36e5 || v.user === u.name) delete db.resets[k]; db.resets[t] = { user: u.name, at: Date.now() }; save();
          const link = (PUBLIC_URL || `${(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${req.headers.host}`) + '/reset?t=' + t;
          mail(u.email, 'Reset your AdSmith password', `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#14122b"><h2 style="margin:0 0 12px">Reset your password</h2><p>Someone (hopefully you) asked to reset the password for the AdSmith account <b>${u.name}</b>. The link works for 1 hour.</p><p style="margin:24px 0"><a href="${link}" style="background:#4b2fe0;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700">Choose a new password</a></p><p style="color:#667;font-size:13px">If you did not ask for this, ignore this e-mail. Your password stays the same.</p></div>`); }
        return send(res, 200, { ok: true });
      }
      if (M('POST', '/api/reset')) {
        const r = (db.resets || {})[String(b.t || '')]; if (!r || Date.now() - r.at > 36e5 || !db.users[r.user]) return send(res, 400, { error: 'This link has expired. Ask for a new one.' });
        const pw = String(b.password || ''); if (pw.length < 6) return send(res, 400, { error: 'Password: at least 6 characters.' });
        const u = db.users[r.user]; u.pw = hash(pw); delete db.resets[String(b.t)]; for (const [k, v] of Object.entries(db.sessions)) if (v === u.name) delete db.sessions[k];
        const t = id(24); db.sessions[t] = u.name; save(); return send(res, 200, { token: t, me: meOut(u) });
      }
      if (M('POST', '/api/register') || M('POST', '/api/login')) {
        if (limited('auth:' + ip, 20, 6e5)) return send(res, 429, { error: 'Too many tries. Wait a few minutes.' });
        let name = clean(b.name, 120).toLowerCase(); const pw = String(b.password || ''), email = clean(b.email, 120).toLowerCase();
        if (p === '/api/login' && name.includes('@')) { const u = Object.values(db.users).find(x => x.email === name); name = u ? u.name : ''; } // log in with username or e-mail
        if (p === '/api/register' && !/^[a-z0-9_]{3,24}$/.test(name)) return send(res, 400, { error: 'Username: 3–24 letters, numbers or _' });
        if (pw.length < 6) return send(res, 400, { error: 'Password: at least 6 characters.' });
        if (p === '/api/register') { if (db.users[name]) return send(res, 409, { error: 'That username is taken.' }); if (!EMAIL_RE.test(email)) return send(res, 400, { error: 'Add your e-mail, so you can reset your password if you forget it.' });
          if (Object.values(db.users).some(x => x.email === email)) return send(res, 409, { error: 'That e-mail already has an account. Log in instead.' });
          db.users[name] = { name, email, pw: hash(pw), created: Date.now(), mon: month(), used: 0 }; }
        else if (!db.users[name] || !checkPw(pw, db.users[name].pw)) return send(res, 401, { error: 'Wrong username or password. Forgot it? Use "Forgot password" below.' });
        const t = id(24); db.sessions[t] = name; save(); return send(res, 200, { token: t, me: meOut(db.users[name]) });
      }

      // upload: raw image bytes (guests too, so the home page works before signing up)
      if (M('POST', '/api/upload')) {
        if (limited('up:' + (me ? me.name : ip), me ? 400 : 40, 36e5)) return send(res, 429, { error: 'Too many uploads. Try again in a while.' });
        try { const iid = storeImage(raw, me && me.name, 'upload'); return send(res, 200, { id: iid, url: '/img/' + iid }); } catch (e) { return send(res, 400, { error: e.message }); }
      }
      // background removal (BiRefNet): free for everyone, guests get a few a day
      if (M('POST', '/api/cutout')) {
        const src = imgId(b.image); if (!src) return send(res, 400, { error: 'Upload an image first.' });
        if (!aiReady()) return send(res, 503, { error: 'Background removal is not set up yet.' });
        if (db.images[src].cutout && fs.existsSync(path.join(IMG_DIR, db.images[src].cutout))) return send(res, 200, { id: db.images[src].cutout, url: '/img/' + db.images[src].cutout });
        if (!me) { const g = guestUse.get(ip) || { day: today(), n: 0 }; if (g.day !== today()) { g.day = today(); g.n = 0; } if (g.n >= GUEST_CUTOUTS) return send(res, 403, { error: 'Create a free account to keep removing backgrounds.', needLogin: true }); g.n++; guestUse.set(ip, g); }
        else if (limited('cut:' + me.name, 300, 36e5)) return send(res, 429, { error: 'Lots of images! Try again in a few minutes.' });
        try {
          let out;
          if (DEMO) out = fs.readFileSync(path.join(IMG_DIR, src));
          else { const j = await fal('fal-ai/birefnet/v2', { image_url: imgUrl(req, src), model: 'General Use (Heavy)', operating_resolution: '2048x2048', output_format: 'png', refine_foreground: true }); out = await fetchImage(j.image.url); }
          const cid = storeImage(out, me && me.name, 'cutout'); db.images[src].cutout = cid; save();
          return send(res, 200, { id: cid, url: '/img/' + cid });
        } catch (e) { return send(res, 502, { error: e.message }); }
      }

      if (p.startsWith('/api/') && !me) return send(res, 401, { error: 'Please log in.' });
      if (M('PUT', '/api/me/email')) { const e = clean(b.email, 120).toLowerCase(); if (!EMAIL_RE.test(e)) return send(res, 400, { error: 'Enter a valid e-mail.' });
        if (Object.values(db.users).some(x => x.email === e && x.name !== me.name)) return send(res, 409, { error: 'That e-mail is used by another account.' }); me.email = e; save(); return send(res, 200, meOut(me)); }
      if (M('GET', '/api/me')) { await refreshPlan(me); return send(res, 200, meOut(me)); }
      if (M('POST', '/api/logout')) { for (const [k, v] of Object.entries(db.sessions)) if (v === me.name && k === (req.headers.authorization || '').replace(/^Bearer /, '')) delete db.sessions[k]; save(); return send(res, 200, { ok: true }); }

      // ----- AI tools (use credits) -----
      if (M('POST', '/api/ai/video')) {
        if (!aiReady()) return send(res, 503, { error: 'AI tools are not set up yet.' });
        if (creditsLeft(me) < VIDEO_CREDITS) return send(res, 402, { error: `A product video needs ${VIDEO_CREDITS} AI credits and you have ${creditsLeft(me)} left this month.`, needCredits: true });
        if (limited('vid:' + me.name, 6, 36e5)) return send(res, 429, { error: 'You made several videos in the last hour: try again later.' });
        const src = imgId(b.image); if (!src) return send(res, 400, { error: 'Image not found.' });
        const motion = clean(b.prompt, 300) || 'Slow, smooth camera orbit around the product, soft studio light, subtle reflections, premium commercial look. The product stays exactly the same.';
        const ar = ['1:1', '9:16', '16:9'].includes(b.aspect) ? b.aspect : '1:1';
        const job = { id: id(10), owner: me.name, status: 'working', created: Date.now() }; db.jobs = db.jobs || {}; db.jobs[job.id] = job; spend(me, VIDEO_CREDITS); save();
        (async () => { try {
          let buf; if (DEMO) { await new Promise(x => setTimeout(x, 1500)); buf = Buffer.from('demo'); }
          else { const out = await falQueue('fal-ai/kling-video/v2.1/standard/image-to-video', { image_url: imgUrl(req, src), prompt: motion, duration: '5', aspect_ratio: ar, negative_prompt: 'blur, distort, low quality, changing the product, text' }); const r = await fetch(out.video.url, { signal: AbortSignal.timeout(120000) }); buf = Buffer.from(await r.arrayBuffer()); }
          const f = id(9) + '.mp4'; fs.writeFileSync(path.join(VID_DIR, f), buf); Object.assign(job, { status: 'done', url: '/vid/' + f });
        } catch (e) { Object.assign(job, { status: 'failed', error: e.message }); const u = db.users[me.name]; if (u) spend(u, -VIDEO_CREDITS); } save(); })();
        return send(res, 200, { job: job.id, credits: creditsLeft(me) });
      }
      if ((m = M('GET', /^\/api\/ai\/video\/([\w-]+)$/))) { const j = (db.jobs || {})[m[1]]; if (!j || j.owner !== me.name) return send(res, 404, { error: 'Not found' }); return send(res, 200, { status: j.status, url: j.url || null, error: j.error || null, credits: creditsLeft(me) }); }
      if ((m = M('POST', /^\/api\/ai\/(background|erase|expand|upscale|edit|model|relight)$/))) {
        if (!aiReady()) return send(res, 503, { error: 'AI tools are not set up yet.' });
        const tool = m[1], n = tool === 'background' ? Math.max(1, Math.min(4, +b.num || 4)) : 1;
        if (creditsLeft(me) < n) return send(res, 402, { error: `This needs ${n} AI credit${n > 1 ? 's' : ''} and you have ${creditsLeft(me)} left this month.`, needCredits: true });
        if (limited('ai:' + me.name, 40, 6e5)) return send(res, 429, { error: 'Lots of AI requests: wait a few minutes.' });
        const src = imgId(b.image); if (!src) return send(res, 400, { error: 'Image not found.' });
        try {
          let urls = [];
          if (tool === 'background') {
            const scene = clean(b.prompt, 300).replace(/[^\w\s,.'-]/g, ' ');
            const ref = imgId(b.ref);
            if (!scene && !ref) return send(res, 400, { error: 'Describe the scene or pick a style.' });
            if (DEMO) urls = Array.from({ length: n }, () => null);
            else { const j = await fal('fal-ai/bria/product-shot', { image_url: imgUrl(req, src), ...(ref ? { ref_image_url: imgUrl(req, ref) } : { scene_description: scene }), placement_type: 'original', original_quality: true, num_results: n, fast: !b.hq, optimize_description: true }); urls = (j.images || []).map(x => x.url).slice(0, n); }
          } else if (tool === 'erase') {
            const mask = imgId(b.mask); if (!mask) return send(res, 400, { error: 'Paint over what to remove.' });
            if (DEMO) urls = [null]; else { const j = await fal('fal-ai/bria/eraser', { image_url: imgUrl(req, src), mask_url: imgUrl(req, mask), mask_type: 'manual' }); urls = [j.image.url]; }
          } else if (tool === 'relight') { // Photoroom-style relight: new lighting, same product
            const L = { studio: 'soft, even studio lighting from a large softbox, gentle shadows, clean and bright', golden: 'warm golden-hour sunlight from the side, long soft shadows, warm glow', dramatic: 'dramatic low-key lighting from one side, deep shadows and a crisp highlight, moody', neon: 'colourful neon lighting in pink and blue, reflections on the surfaces, night mood', window: 'natural window daylight from the left, soft and airy', top: 'bright overhead light, short shadow directly under the product, crisp' }[b.light] || '';
            if (!L) return send(res, 400, { error: 'Pick a lighting style.' });
            if (DEMO) urls = [null]; else { const j = await fal('fal-ai/flux-pro/kontext', { image_url: imgUrl(req, src), prompt: `Relight this photo with ${L}. Keep the product, its shape, colours, label and text exactly the same and keep the composition. Only change the lighting and the shadows.`, num_images: 1, output_format: 'png', safety_tolerance: '2' }); urls = (j.images || []).map(x => x.url).slice(0, 1); }
          } else if (tool === 'edit' || tool === 'model') {
            const ask = clean(b.prompt, 400);
            if (tool === 'edit' && ask.length < 3) return send(res, 400, { error: 'Write what to change, for example "add steam rising from the cup".' });
            const prompt = tool === 'edit' ? ask : `Show this exact product worn or held by ${clean(b.who, 80) || 'a professional fashion model'} ${clean(b.where, 80) || 'in a bright photo studio'}. Photorealistic e-commerce photo. Keep the product's shape, colours, print and logo exactly the same.${ask ? ' ' + ask : ''}`;
            if (DEMO) urls = [null]; else { const j = await fal('fal-ai/flux-pro/kontext', { image_url: imgUrl(req, src), prompt, num_images: 1, output_format: 'png', safety_tolerance: '2' }); urls = (j.images || []).map(x => x.url).slice(0, 1); }
          } else if (tool === 'upscale') {
            if (DEMO) urls = [null]; else { const j = await fal('fal-ai/esrgan', { image_url: imgUrl(req, src), scale: 2, model: 'RealESRGAN_x4plus', output_format: 'png' }); urls = [j.image.url]; }
          } else {
            const ar = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9'].includes(b.aspect) ? b.aspect : '1:1';
            if (DEMO) urls = [null]; else { const j = await fal('fal-ai/bria/expand', { image_url: imgUrl(req, src), aspect_ratio: ar }); urls = [j.image.url]; }
          }
          if (!urls.length) throw new Error('No image came back. Try again.');
          const out = [];
          for (const u of urls) { const buf = u ? await fetchImage(u) : fs.readFileSync(path.join(IMG_DIR, src)); const iid = storeImage(buf, me.name, 'ai-' + tool); out.push({ id: iid, url: '/img/' + iid }); }
          spend(me, out.length); save();
          return send(res, 200, { images: out, credits: creditsLeft(me) });
        } catch (e) { return send(res, 502, { error: e.message }); }
      }

      // ----- designs -----
      const projPub = x => ({ id: x.id, name: x.name, w: x.w, h: x.h, thumb: x.thumb ? '/img/' + x.thumb : null, updated: x.updated, created: x.created });
      if (M('GET', '/api/projects')) return send(res, 200, { projects: Object.values(db.projects).filter(x => x.owner === me.name).sort((a, c) => c.updated - a.updated).map(projPub) });
      if ((m = M('GET', /^\/api\/projects\/([\w-]+)$/))) { const x = db.projects[m[1]]; if (!x || x.owner !== me.name) return send(res, 404, { error: 'Design not found' }); return send(res, 200, { ...projPub(x), doc: x.doc }); }
      if (M('POST', '/api/projects') || (m = M('PUT', /^\/api\/projects\/([\w-]+)$/))) {
        let x = m ? db.projects[m[1]] : null; if (m && (!x || x.owner !== me.name)) return send(res, 404, { error: 'Design not found' });
        if (!x && Object.values(db.projects).filter(q => q.owner === me.name).length >= 2000) return send(res, 400, { error: 'You have a lot of designs. Delete some first.' });
        const doc = b.doc; if (!doc || typeof doc !== 'object' || !Array.isArray(doc.layers) || doc.layers.length > 60) return send(res, 400, { error: 'Bad design' });
        const w = Math.round(+doc.w), h = Math.round(+doc.h); if (!(w >= 64 && w <= 6000 && h >= 64 && h <= 6000)) return send(res, 400, { error: 'Size must be 64–6000 px.' });
        if (!x) { x = { id: id(8), owner: me.name, created: Date.now() }; db.projects[x.id] = x; }
        x.doc = doc; x.w = w; x.h = h; x.name = clean(b.name, 80) || x.name || 'Untitled design'; x.updated = Date.now();
        if (b.thumb && /^data:image\/(png|jpeg|webp);base64,/.test(b.thumb) && b.thumb.length < 6e5) { try { if (x.thumb) { fs.rmSync(path.join(IMG_DIR, x.thumb), { force: true }); delete db.images[x.thumb]; } x.thumb = storeImage(Buffer.from(b.thumb.split(',')[1], 'base64'), me.name, 'thumb'); } catch (_) {} }
        save(); return send(res, 200, projPub(x));
      }
      if ((m = M('DELETE', /^\/api\/projects\/([\w-]+)$/))) { const x = db.projects[m[1]]; if (!x || x.owner !== me.name) return send(res, 404, { error: 'Design not found' }); if (x.thumb) { fs.rmSync(path.join(IMG_DIR, x.thumb), { force: true }); delete db.images[x.thumb]; } delete db.projects[m[1]]; save(); return send(res, 200, { ok: true }); }

      // ----- brand kit -----
      if (M('POST', '/api/listing')) { if (!me) return send(res, 401, { error: 'Log in to write listings.' }); if (!MM_KEY) return send(res, 400, { error: 'The listing writer is not switched on yet.' });
        if (!clean(b.product, 200)) return send(res, 400, { error: 'Say what the product is.' }); if (creditsLeft(me) < 1) return send(res, 402, { error: 'You have used this month\'s credits. Upgrade for more.', needPlan: true });
        if (limited('listing:' + me.name, 40, 36e5)) return send(res, 429, { error: 'Too many listings for now. Try again in a while.' });
        try { const L = await writeListing(b); if (!L.title) throw new Error('The writer did not answer properly. Try again (no credit was used).'); spend(me, 1); me.listings = [{ at: Date.now(), product: clean(b.product, 200), ...L }, ...(me.listings || [])].slice(0, 30); save(); return send(res, 200, { listing: L, me: meOut(me) }); }
        catch (e) { return send(res, 502, { error: /JSON|Unexpected/.test(e.message) ? 'The writer did not answer properly. Try again (no credit was used).' : e.message }); } }
      if (M('GET', '/api/listings')) { if (!me) return send(res, 401, { error: 'Log in first.' }); return send(res, 200, { listings: me.listings || [] }); }
      if (M('PUT', '/api/brand')) {
        const colors = (Array.isArray(b.colors) ? b.colors : []).filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8);
        const logo = b.logo ? imgId(b.logo) : null, font = ['Inter', 'Poppins', 'Montserrat', 'Playfair Display', 'Bebas Neue', 'DM Serif Display', 'Space Grotesk', 'Caveat'].includes(b.font) ? b.font : 'Inter';
        me.brand = { colors, logo: logo ? '/img/' + logo : null, font, name: clean(b.name, 40) }; save(); return send(res, 200, meOut(me));
      }

      // ----- billing (Stripe Checkout subscriptions, like the other apps) -----
      if (M('POST', '/api/billing/checkout')) {
        const plan = b.plan === 'business' ? 'business' : b.plan === 'pro' ? 'pro' : null; if (!plan) return send(res, 400, { error: 'Pick a plan.' });
        if (!STRIPE) return send(res, 400, { error: 'Paid plans are not switched on yet.' });
        if (aiPaused()) return send(res, 503, { error: 'Our AI tools are paused for maintenance for a short while, so upgrades are paused too. Please come back later. You have not been charged.' });
        if (planOf(me) === plan) return send(res, 400, { error: `You are already on ${PLANS[plan].name}.` });
        if (me.sub && planOf(me) !== 'free') return send(res, 400, { error: 'Change or cancel your current plan from Manage billing first.' });
        try { const j = await stripe('checkout/sessions', { mode: 'subscription', success_url: base(req) + '/plans?paid={CHECKOUT_SESSION_ID}', cancel_url: base(req) + '/plans', client_reference_id: me.name, 'metadata[user]': me.name, 'metadata[plan]': plan,
            ...(me.customer ? { customer: me.customer } : {}), 'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': CURRENCY, 'line_items[0][price_data][unit_amount]': String(Math.round(PLANS[plan].price * 100)),
            'line_items[0][price_data][recurring][interval]': 'month', 'line_items[0][price_data][product_data][name]': `AdSmith ${PLANS[plan].name}` });
          return send(res, 200, { url: j.url }); } catch (e) { return send(res, 502, { error: e.message }); }
      }
      if (M('POST', '/api/billing/confirm')) {
        if (!STRIPE) return send(res, 400, { error: 'Paid plans are off.' }); const sid = clean(b.session, 200); if (!/^cs_\w+$/.test(sid)) return send(res, 400, { error: 'Bad payment id.' });
        try { const j = await stripe('checkout/sessions/' + encodeURIComponent(sid) + '?expand[]=subscription');
          if (j.status !== 'complete' || (j.metadata || {}).user !== me.name || !j.subscription) return send(res, 400, { error: 'Payment not completed.' });
          const sub = typeof j.subscription === 'string' ? await stripe('subscriptions/' + j.subscription) : j.subscription;
          me.plan = j.metadata.plan === 'business' ? 'business' : 'pro'; me.sub = sub.id; me.customer = j.customer; me.planUntil = periodEnd(sub) + 36e5 * 6; me.subChecked = Date.now();
          me.mon = month(); me.used = 0; save(); return send(res, 200, meOut(me));
        } catch (e) { return send(res, 502, { error: e.message }); }
      }
      if (M('POST', '/api/billing/portal')) {
        if (!STRIPE || !me.customer) return send(res, 400, { error: 'No paid plan to manage.' });
        const open = () => stripe('billing_portal/sessions', { customer: me.customer, return_url: base(req) + '/plans', ...(db.portalConfig ? { configuration: db.portalConfig } : {}) });
        try { let j; try { j = await open(); } catch (e) { if (db.portalConfig || !/configuration/i.test(e.message)) throw e;
            const c = await stripe('billing_portal/configurations', { 'business_profile[headline]': 'Manage your AdSmith plan', 'features[payment_method_update][enabled]': 'true', 'features[invoice_history][enabled]': 'true',
              'features[subscription_cancel][enabled]': 'true', 'features[subscription_cancel][mode]': 'at_period_end', 'features[customer_update][enabled]': 'true', 'features[customer_update][allowed_updates][0]': 'email' });
            db.portalConfig = c.id; save(); j = await open(); }
          return send(res, 200, { url: j.url }); } catch (e) { return send(res, 502, { error: e.message }); }
      }
      return send(res, 404, { error: 'Not found' });
    }

    // images (public: fal needs to download them)
    if (p.startsWith('/vid/')) {
      const f0 = p.slice(5); if (!/^[\w-]{12}\.mp4$/.test(f0)) { res.writeHead(404); return res.end(); }
      const f = path.join(VID_DIR, f0); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      const size = fs.statSync(f).size, range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
      if (range) { const a = +range[1] || 0, z = range[2] ? +range[2] : size - 1; res.writeHead(206, { 'Content-Type': 'video/mp4', 'Content-Range': `bytes ${a}-${z}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': z - a + 1 }); return fs.createReadStream(f, { start: a, end: z }).pipe(res); }
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000' }); return fs.createReadStream(f).pipe(res);
    }
    if ((p.startsWith('/img/'))) {
      const iid = p.slice(5); if (!/^[\w-]{10,20}\.(png|jpg|webp)$/.test(iid)) { res.writeHead(404); return res.end(); }
      const f = path.join(IMG_DIR, iid); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': MIME['.' + iid.split('.').pop()], 'Cache-Control': 'public, max-age=31536000, immutable', 'Access-Control-Allow-Origin': '*' }); return fs.createReadStream(f).pipe(res);
    }
    if (p === '/manifest.webmanifest') { res.writeHead(200, { 'Content-Type': 'application/manifest+json' }); return res.end(JSON.stringify({ name: 'AdSmith', short_name: 'AdSmith', start_url: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#4b2bd9', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] })); }
    let f = path.normalize(path.join(PUB, p));
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(PUB, 'index.html');
    const ext = path.extname(f); let buf = fs.readFileSync(f);
    if (ext === '.html') buf = Buffer.from(buf.toString().replace(/(src|href)="(\/[\w./-]+\.(?:js|css))"/g, `$1="$2?v=${ASSET_V}"`));
    const head = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600' };
    if (/\.(js|css|html|svg|json)$/.test(ext) && /gzip/.test(req.headers['accept-encoding'] || '')) { res.writeHead(200, { ...head, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }); return res.end(zlib.gzipSync(buf)); }
    res.writeHead(200, head); res.end(buf);
  } catch (e) { if (e.code === 413) return send(res, 413, { error: 'That file is too big (max 15 MB).' }); console.error(e); if (!res.headersSent) send(res, 500, { error: 'Server error' }); }
});
server.listen(PORT, () => console.log(`AdSmith on :${PORT} — AI: ${DEMO ? 'demo' : FAL_KEY ? 'fal' : 'NOT SET (add FAL_KEY)'}`));
