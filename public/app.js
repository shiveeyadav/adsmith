// AdSmith app shell: home (instant background remover), auth, My designs, Pricing, Batch mode.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let token = localStorage.getItem('as_tok') || '', me = null, INFO = {};
async function api(path, opts = {}) {
  const r = await fetch('/api/' + path, { method: opts.method || (opts.body !== undefined || opts.raw ? 'POST' : 'GET'), headers: { ...(opts.raw ? { 'Content-Type': opts.raw.type || 'application/octet-stream' } : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: opts.raw || (opts.body !== undefined ? JSON.stringify(opts.body) : undefined) });
  const j = await r.json().catch(() => ({})); if (r.status === 401 && token && path !== 'login') { token = ''; localStorage.removeItem('as_tok'); me = null; who(); }
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong'); Object.assign(e, j, { status: r.status }); throw e; } return j;
}
function toast(m, ms = 2600) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), ms); }
function modal(html, wide) { $('#mcard').innerHTML = html; $('#mcard').style.maxWidth = wide ? '760px' : ''; $('#modal').hidden = false; const f = $('#mcard input,#mcard button'); f && f.focus(); }
function closeModal() { $('#modal').hidden = true; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
function go(p) { history.pushState(null, '', p); route(); }
document.addEventListener('click', e => { const a = e.target.closest('a[data-nav]'); if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); go(a.getAttribute('href')); } });
window.addEventListener('popstate', route);

// ---------- account ----------
function who() {
  const w = $('#who'); if (!w) return;
  w.innerHTML = me ? `<span class="cred" title="AI credits left this month"><b>${me.credits}</b> AI credits</span>${me.plan === 'free' ? '<a class="btn small" href="/plans" data-nav>Upgrade</a>' : ''}<button class="btn small ghost" id="mm">@${esc(me.name)} ▾</button>`
    : `<a class="btn small ghost" href="/login" data-nav>Log in</a><a class="btn small go" href="/login?new=1" data-nav>Start free</a>`;
  if ($('#mm')) $('#mm').onclick = e => { e.stopPropagation(); $('.menu')?.remove(); document.body.insertAdjacentHTML('beforeend', `<div class="menu"><a href="/designs" data-nav>My designs</a><a href="/batch" data-nav>Batch editor</a><a href="/brand" data-nav>Brand kit</a><a href="/plans" data-nav>Plan & billing</a><button id="em">${me.email ? 'Account e-mail' : '⚠ Add your e-mail'}</button><button id="lo">Log out</button></div>`);
    $('#em').onclick = () => { $('.menu')?.remove(); emailModal(); };
    $('#lo').onclick = async () => { try { await api('logout', { body: {} }); } catch (_) {} token = ''; localStorage.removeItem('as_tok'); me = null; who(); go('/'); }; };
}
document.addEventListener('click', e => { if (!e.target.closest('.menu,#mm')) $('.menu')?.remove(); });
async function loadMe() { if (!token) { me = null; return who(); } try { me = await api('me'); } catch (_) { me = null; } who(); }
window.needLogin = function (why = 'Create a free account to continue.') {
  if (me) return false;
  modal(`<h3>${esc(why)}</h3><p class="dim">It's free: your designs are saved and you get ${INFO.plans ? INFO.plans[0].credits : 10} AI credits every month.</p><div class="row"><a class="btn go" href="/login?new=1&next=${encodeURIComponent(location.pathname)}" id="nl1">Create free account</a><a class="btn" href="/login?next=${encodeURIComponent(location.pathname)}" id="nl2">Log in</a></div>`);
  $$('#nl1,#nl2').forEach(a => a.onclick = e => { e.preventDefault(); closeModal(); window.AS_pendingSave = true; go(a.getAttribute('href')); }); return true;
};
function forgotPage() {
  const t = new URLSearchParams(location.search).get('t'), reset = location.pathname === '/reset';
  $('#view').innerHTML = `<div class="auth"><h1>${reset ? 'Choose a new password' : 'Forgot your password?'}</h1><p class="dim">${reset ? 'At least 6 characters.' : 'Type your username or the e-mail on your account. We will e-mail you a link to choose a new password.'}</p>
    <form id="ff">${reset ? '<label class="lab" for="fp">New password</label><input id="fp" type="password" minlength="6" autocomplete="new-password" required>' : '<label class="lab" for="fw">Username or e-mail</label><input id="fw" type="text" autocomplete="username" required>'}
    <div class="row" style="margin-top:16px"><button class="btn go" type="submit">${reset ? 'Save new password' : 'Send me a link'}</button><a href="/login" data-nav class="small">Back to log in</a></div><p class="small" id="fm"></p></form></div>`;
  $('#ff').onsubmit = async e => { e.preventDefault(); const m = $('#fm'); m.style.color = ''; try {
    if (reset) { const j = await api('reset', { body: { t, password: $('#fp').value } }); token = j.token; localStorage.setItem('as_tok', token); me = j.me; who(); toast('New password saved'); go('/designs'); }
    else { await api('forgot', { body: { who: $('#fw').value.trim() } }); m.textContent = 'If that account has an e-mail, a link is on its way. Check your inbox (and spam) in a minute.'; }
  } catch (er) { m.style.color = 'var(--red)'; m.textContent = er.message; } };
}
function emailModal() {
  modal(`<h3>Your account e-mail</h3><p class="dim">We use it only to send you a link if you forget your password.</p><form id="emf"><input id="emv" type="email" required value="${esc(me.email || '')}" placeholder="you@example.com" style="width:100%"><div class="row" style="margin-top:14px"><button class="btn go">Save</button><button type="button" class="btn ghost" id="emc">Cancel</button></div><p class="small" id="eme" style="color:var(--red)"></p></form>`);
  $('#emc').onclick = closeModal; $('#emf').onsubmit = async e => { e.preventDefault(); try { me = await api('me/email', { method: 'PUT', body: { email: $('#emv').value.trim() } }); closeModal(); toast('E-mail saved'); who(); } catch (er) { $('#eme').textContent = er.message; } };
}
function loginPage() {
  const q = new URLSearchParams(location.search), isNew = q.has('new'), next = q.get('next') || '/designs';
  $('#view').innerHTML = `<div class="auth"><h1>${isNew ? 'Create your account' : 'Welcome back'}</h1><p class="dim">${isNew ? 'Free forever plan. No card needed.' : 'Log in to your AdSmith account.'}</p>
    <form id="af"><label class="lab" for="au">${isNew ? 'Username' : 'Username or e-mail'}</label><input id="au" type="text" autocomplete="username" maxlength="${isNew ? 24 : 120}" required>
    ${isNew ? '<label class="lab" for="aem">E-mail <span class="dim small">(only for password resets)</span></label><input id="aem" type="email" autocomplete="email" required>' : ''}
    <label class="lab" for="ap">Password</label><input id="ap" type="password" autocomplete="${isNew ? 'new-password' : 'current-password'}" minlength="6" required>
    <div class="row" style="margin-top:16px"><button class="btn go" type="submit">${isNew ? 'Create account' : 'Log in'}</button><a href="/login${isNew ? '' : '?new=1'}" data-nav class="small">${isNew ? 'I have an account' : 'Create an account'}</a>${isNew ? '' : '<a href="/forgot" data-nav class="small dim">Forgot password?</a>'}</div><p class="small" id="ae" style="color:var(--red)"></p></form></div>`;
  $('#af').onsubmit = async e => { e.preventDefault(); try { const j = await api(isNew ? 'register' : 'login', { body: { name: $('#au').value.trim(), password: $('#ap').value, email: isNew ? $('#aem').value.trim() : undefined } }); token = j.token; localStorage.setItem('as_tok', token); me = j.me; who(); toast(isNew ? 'Welcome to AdSmith!' : 'Welcome back'); go(next); } catch (er) { $('#ae').textContent = er.message; } };
  setTimeout(() => $('#au').focus(), 0);
}

// ---------- shared: upload a photo and cut the product out ----------
async function shrink(file, max = 2600) { // big phone photos upload faster at a sensible size
  const url = URL.createObjectURL(file); try { const im = await AS.load(url); if (!im) throw new Error('That file is not an image we can read.');
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)); if (k === 1 && file.size < 8e6 && /png|jpeg|webp/.test(file.type)) return { blob: file, w: im.naturalWidth, h: im.naturalHeight };
    const c = AS.canvas(im.naturalWidth * k, im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const png = file.type === 'image/png';
    return { blob: await new Promise(r => c.toBlob(r, png ? 'image/png' : 'image/jpeg', .93)), w: c.width, h: c.height };
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
window.uploadBlob = async blob => api('upload', { raw: blob });
// returns { orig: {url,w,h}, product: {src,w,h} } — the product cut out and trimmed
window.cutoutFile = async function (file, onStep = () => {}) {
  onStep('Uploading…'); const s = await shrink(file), up = await uploadBlob(s.blob);
  onStep('Removing background…'); const cut = await api('cutout', { body: { image: up.id } });
  onStep('Finishing…'); const t = await AS.trim(cut.url);
  if (t.empty) throw new Error('We could not find a product in that photo. Try another one.');
  let src = cut.url, w = t.w, h = t.h; if (!t.opaque && t.blob) { const tu = await uploadBlob(t.blob); src = tu.url; } else { w = s.w; h = s.h; }
  const at = t.opaque || !t.cw ? null : { cx: (t.x0 + t.w / 2) / t.cw, cy: (t.y0 + t.h / 2) / t.ch, fw: t.w / t.cw }; // where the product sits in the original photo
  return { orig: { url: up.url, w: s.w, h: s.h, at }, product: { src, w, h } };
};
window.pickFile = (multiple = false) => new Promise(res => { const f = $('#file'); f.multiple = multiple; f.value = ''; f.onchange = () => res(multiple ? [...f.files] : f.files[0]); f.click(); });

// ---------- home: the background remover is the hero ----------
function home() {
  $('#view').innerHTML = `
  <section class="hero">
    <div><h1>Product photos that sell, in one click</h1>
      <p class="lead">Remove the background, drop your product into a studio or lifestyle scene, add a shadow and a price tag, and export the right size for Amazon, Etsy or Instagram.</p>
      <div class="drop" id="drop" tabindex="0" role="button" aria-label="Upload a photo"><button class="btn go big" type="button">Upload a photo</button><p>or drop an image here · paste with ⌘V</p><p class="small">PNG, JPG or WebP · up to 15 MB</p></div>
      <div class="samples"><span>Free to try · no sign-up for your first ${INFO.guestCutouts || 5} photos</span></div></div>
    <div class="ba" id="ba" aria-label="Before and after: product on a removed background and in an AI scene">
      <div class="lay before"></div>
      <div class="lay after" id="baAfter" style="background:radial-gradient(120% 80% at 50% 100%,#e9dccb 0 38%,transparent 38.2%),linear-gradient(180deg,#f8efe4,#efe0cd)"></div>
      ${demoBottle()}<div class="knob" id="baKnob"></div><span class="tag l">Background removed</span><span class="tag r">AI scene</span></div>
  </section>
  <section class="strip"><h2>Everything a seller needs for listing photos</h2>
    <div class="tools">
      ${[['✂️', 'Background remover', 'Clean, sharp cutouts of any product, even hair and glass. Download a transparent PNG.', 'export'], ['✨', 'AI backgrounds', 'Studio, marble, kitchen, beach and more, or describe your own scene.', 'ai'], ['🌗', 'Instant shadows', 'Soft, hard, floating and reflection shadows that look real.', 'shadow'],
        ['📐', 'Resize for every channel', 'Amazon, Shopify, Etsy, eBay, Instagram, TikTok, Pinterest in one click.', 'resize'], ['🧽', 'Magic Retouch', 'Brush over dust, tags or people and they disappear.', 'retouch'], ['🔍', 'Enhance quality', 'Sharpen a small or blurry photo and double its resolution with AI.', 'enhance'],
        ['🪄', 'Edit with AI', 'Type what to change ("add steam", "golden hour light") and the AI edits your photo.', 'magic'], ['👗', 'Virtual model', 'Show clothes, bags and jewellery on a lifelike model, no photo shoot.', 'magic'], ['🎬', 'Product video', 'Turn a photo into a 5-second video for ads, Reels and TikTok.', 'magic'], ['🎨', 'Recolor', 'Change your product colour in one tap to show every variant.', 'magic'],
        ['🌫️', 'Blur background', 'Keep your own photo and soften everything behind the product.', 'blur'], ['↔️', 'AI Expand', 'Turn a tight crop into a wide banner. AI fills in the rest.', 'resize'], ['🏷️', 'Templates & badges', 'Sale posts, stories, ads and price tags ready to customise.', 'templates'],
        ['🗂️', 'Batch editor', 'Edit hundreds of photos with the same look and download a ZIP.', '/batch'], ['🎨', 'Brand kit', 'Save your colors, fonts and logo and use them everywhere.', '/brand'], ['✍️', 'Listing writer', 'Titles, bullets, descriptions and tags for Amazon, Etsy, eBay, Shopify and Instagram.', '/listing']]
        .map(([i, t, d, h]) => h.startsWith('/') ? `<a class="tool" href="${h}" data-nav><div class="ic">${i}</div><h3>${t}</h3><p>${d}</p></a>` : `<button class="tool" type="button" data-tool="${h}"><div class="ic">${i}</div><h3>${t}</h3><p>${d}</p><span class="go-up">Upload a photo →</span></button>`).join('')}
    </div></section>
  <section class="strip"><h2>From phone photo to listing in three steps</h2><div class="steps"><div><b>Upload</b><p class="dim">Snap your product on any table, anywhere.</p></div><div><b>Pick a look</b><p class="dim">A template, a color, or an AI scene with a real shadow.</p></div><div><b>Export</b><p class="dim">The right size for every marketplace, or a whole batch as ZIP.</p></div></div></section>
  <section class="strip"><div class="cta"><h2>Make your first product photo now</h2><button class="btn big" id="cta2" style="background:var(--lime);border-color:var(--lime)">Upload a photo</button></div></section>
  <footer><span>© AdSmith</span><a href="/plans" data-nav>Pricing</a><a href="/batch" data-nav>Batch editor</a></footer>`;
  const drop = $('#drop'), start = async f => { if (f) startFromFile(f); };
  drop.onclick = async () => start(await pickFile()); $('#cta2').onclick = async () => start(await pickFile());
  drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drop.click(); } };
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => start(e.dataTransfer.files[0]));
  $$('[data-tool]').forEach(b => b.onclick = async () => { const f = await pickFile(); if (f) startFromFile(f, b.dataset.tool); });
  // before/after slider
  const ba = $('#ba'), set = x => { const r = ba.getBoundingClientRect(), k = Math.max(0, Math.min(1, (x - r.left) / r.width)); $('#baAfter').style.clipPath = `inset(0 0 0 ${k * 100}%)`; $('#baKnob').style.left = k * 100 + '%'; };
  let drag = false; ba.onpointerdown = e => { drag = true; ba.setPointerCapture(e.pointerId); set(e.clientX); }; ba.onpointermove = e => drag && set(e.clientX); ba.onpointerup = () => drag = false;
  let t0 = performance.now(); const auto = now => { if (!document.body.contains(ba) || drag) return; const k = .5 + Math.sin((now - t0) / 1400) * .32, r = ba.getBoundingClientRect(); set(r.left + r.width * k); if (now - t0 < 4200) requestAnimationFrame(auto); }; requestAnimationFrame(auto);
}
function demoBottle() { // a simple product illustration for the before/after demo
  return `<svg viewBox="0 0 400 400" aria-hidden="true"><defs><linearGradient id="gl" x1="0" x2="1"><stop offset="0" stop-color="#3a1fb8"/><stop offset=".45" stop-color="#6a4cf0"/><stop offset="1" stop-color="#2a1590"/></linearGradient><radialGradient id="sh"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
  <ellipse cx="200" cy="318" rx="92" ry="14" fill="url(#sh)"/><rect x="176" y="78" width="48" height="34" rx="6" fill="#d9b56a"/><rect x="186" y="66" width="28" height="18" rx="4" fill="#b8954e"/>
  <path d="M140 140c0-18 14-30 32-30h56c18 0 32 12 32 30v158c0 12-10 20-22 20h-76c-12 0-22-8-22-20z" fill="url(#gl)"/><rect x="156" y="190" width="88" height="70" rx="8" fill="#fff" opacity=".92"/>
  <text x="200" y="222" text-anchor="middle" font-family="Bricolage Grotesque,Inter" font-weight="800" font-size="20" fill="#3a1fb8">NOVA</text><text x="200" y="244" text-anchor="middle" font-family="Inter" font-size="10" fill="#6b6880">eau de parfum</text>
  <path d="M152 140c0-10 8-18 18-18h8v180h-8c-10 0-18-6-18-14z" fill="#fff" opacity=".18"/></svg>`;
}
window.startFromFile = async function (file, tool) {
  if (!file) return; if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast('Use a PNG, JPG or WebP image.');
  modal(`<div class="row"><span class="spinner"></span><b id="stp">Uploading…</b></div><p class="dim small" style="margin:12px 0 0">The AI is cutting your product out. This takes a few seconds.</p>`);
  try { const r = await cutoutFile(file, s => { const e = $('#stp'); if (e) e.textContent = s; });
    closeModal(); const W = Math.max(r.orig.w, 600), H = Math.max(r.orig.h, 600), k = Math.min(W * .8 / r.product.w, H * .8 / r.product.h);
    const doc = { w: W, h: H, bg: { type: 'transparent' }, layers: [{ id: AS.uid(), type: 'image', role: 'product', src: r.product.src, w: r.product.w * k, h: r.product.h * k, x: W / 2, y: H / 2, rot: 0, shadow: 'none', cutout: true }] };
    sessionStorage.setItem('as_new', JSON.stringify({ doc, name: (file.name || 'Product').replace(/\.\w+$/, '').slice(0, 60), product: r.product, orig: r.orig, tool: tool || null }));
    go('/edit/new');
  } catch (e) { closeModal(); if (e.needLogin) needLogin(e.message); else toast(e.message, 4000); }
};
document.addEventListener('paste', e => { if (location.pathname !== '/' && location.pathname !== '/designs') return; const f = [...(e.clipboardData || {}).files || []][0]; if (f) startFromFile(f); });

// ---------- my designs ----------
async function designs() {
  if (!me) { $('#view').innerHTML = `<div class="page"><h1>My designs</h1><div class="empty">Log in to see your saved designs.<br><br><a class="btn go" href="/login?next=/designs" data-nav>Log in</a></div></div>`; return; }
  $('#view').innerHTML = `<div class="page"><div class="row between"><h1>My designs</h1><div class="row"><button class="btn" id="blank">＋ Blank design</button><button class="btn go" id="upl">Upload a photo</button></div></div><div class="grid" id="dg"><div class="empty">Loading…</div></div></div>`;
  $('#upl').onclick = async () => startFromFile(await pickFile());
  $('#blank').onclick = () => sizePicker((s) => { sessionStorage.setItem('as_new', JSON.stringify({ doc: { w: s.w, h: s.h, bg: { type: 'color', color: '#ffffff' }, layers: [] }, name: s.name })); go('/edit/new'); });
  const { projects } = await api('projects');
  $('#dg').innerHTML = `<button class="dcard newcard" id="nc">＋ New from photo</button>` + projects.map(p => `<a class="dcard" href="/edit/${p.id}" data-nav><span class="th" style="background-image:url('${p.thumb || ''}')"></span><span class="meta"><b>${esc(p.name)}</b><small>${p.w}×${p.h}</small></span><button class="btn small x" data-del="${p.id}" aria-label="Delete ${esc(p.name)}">🗑</button></a>`).join('');
  $('#nc').onclick = async () => startFromFile(await pickFile());
  $$('[data-del]').forEach(b => b.onclick = async e => { e.preventDefault(); e.stopPropagation(); if (!confirm('Delete this design?')) return; await api('projects/' + b.dataset.del, { method: 'DELETE' }); designs(); });
}
window.sizePicker = function (cb, title = 'Pick a size') {
  const groups = [...new Set(AS.SIZES.map(s => s.g))];
  modal(`<h3>${title}</h3>${groups.map(g => `<h4 style="margin:12px 0 6px">${g}</h4><div class="sizes">${AS.SIZES.filter(s => s.g === g).map(s => `<button data-k="${s.k}"><span>${s.name}</span><small>${s.w} × ${s.h}</small></button>`).join('')}</div>`).join('')}
    <h4 style="margin:12px 0 6px">Custom</h4><div class="row"><input id="cw" type="number" min="64" max="6000" value="1080" style="width:110px" aria-label="Width"> × <input id="ch" type="number" min="64" max="6000" value="1080" style="width:110px" aria-label="Height"><button class="btn" id="cs">Use</button></div>`, true);
  $$('.sizes [data-k]').forEach(b => b.onclick = () => { closeModal(); cb(AS.SIZES.find(s => s.k === b.dataset.k)); });
  $('#cs').onclick = () => { const w = Math.round(+$('#cw').value), h = Math.round(+$('#ch').value); if (!(w >= 64 && w <= 6000 && h >= 64 && h <= 6000)) return toast('64–6000 px'); closeModal(); cb({ name: 'Custom', w, h }); };
};

// ---------- brand kit ----------
// ---------- listing writer: the words that go with the photos ----------
async function listingPage() {
  document.title = 'Listing writer | AdSmith'; const SH = [['amazon', 'Amazon'], ['etsy', 'Etsy'], ['ebay', 'eBay'], ['shopify', 'Shopify / my shop'], ['instagram', 'Instagram / TikTok']], d = JSON.parse(sessionStorage.getItem('as_lst') || '{}');
  $('#view').innerHTML = `<div class="page lw"><h1>Listing writer</h1><p class="dim">Tell us about the product. The AI writes a title, bullet points, a description and search tags in the style each marketplace rewards. 1 credit per listing.</p>
    <div class="lwg"><form id="lf" class="card"><label class="lab">Where will you sell it?</label><div class="seg" id="lshop">${SH.map(([k, l]) => `<button type="button" data-sh="${k}" aria-pressed="${(d.shop || 'amazon') === k}">${l}</button>`).join('')}</div>
      <label class="lab" for="lp">What is it?</label><input id="lp" type="text" maxlength="200" required placeholder="Hand-poured soy candle, 200 g, lavender" value="${esc(d.product || '')}">
      <label class="lab" for="lb">Brand <span class="dim">(optional)</span></label><input id="lb" type="text" maxlength="80" value="${esc(d.brand || (me && me.brand && me.brand.name) || '')}">
      <label class="lab" for="ld">Details and features</label><textarea id="ld" rows="5" maxlength="2000" placeholder="Burns 40 hours, cotton wick, vegan, made in Leeds, gift box included">${esc(d.details || '')}</textarea>
      <label class="lab" for="la">Who is it for? <span class="dim">(optional)</span></label><input id="la" type="text" maxlength="200" placeholder="Gifts for her, self-care, home decor" value="${esc(d.audience || '')}">
      <label class="lab" for="lk">Keywords to include <span class="dim">(optional)</span></label><input id="lk" type="text" maxlength="300" placeholder="soy candle, lavender candle, gift" value="${esc(d.keywords || '')}">
      <div class="row"><select id="lt" aria-label="Tone">${['clear and friendly', 'premium and elegant', 'fun and playful', 'technical and precise'].map(t => `<option ${d.tone === t ? 'selected' : ''}>${t}</option>`).join('')}</select><select id="ll" aria-label="Language">${['English', 'Spanish', 'French', 'German', 'Italian', 'Portuguese', 'Hindi'].map(t => `<option ${d.lang === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <button class="btn go" id="lgo" style="width:100%;margin-top:14px">${me ? 'Write my listing · 1 credit' : 'Log in to write'}</button></form><div id="lout"></div></div></div>`;
  let shop = d.shop || 'amazon'; $$('[data-sh]').forEach(b => b.onclick = () => { shop = b.dataset.sh; $$('[data-sh]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  const show = L => { const cp = (t, l = 'Copy') => `<button type="button" class="btn small" data-cp="${esc(t)}">${l}</button>`, all = [L.title, '', ...(L.bullets || []).map(x => '• ' + x), '', L.description, '', (L.tags || []).join(', ')].join('\n');
    $('#lout').innerHTML = `<div class="card lo"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Your ${esc((SH.find(x => x[0] === L.shop) || [, ''])[1])} listing</h3>${cp(all, 'Copy all')}</div>
      <label class="lab">Title <span class="dim">${L.title.length} characters</span></label><div class="lbx"><p>${esc(L.title)}</p>${cp(L.title)}</div>
      ${L.bullets.length ? `<label class="lab">Bullet points</label><div class="lbx"><ul>${L.bullets.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${cp(L.bullets.join('\n'))}</div>` : ''}
      <label class="lab">Description</label><div class="lbx"><div>${esc(L.description).split(/\n\s*\n/).map(x => `<p>${x}</p>`).join('')}</div>${cp(L.description)}</div>
      ${L.tags.length ? `<label class="lab">${L.shop === 'instagram' ? 'Hashtags' : 'Search tags'}</label><div class="lbx"><p class="tags">${L.tags.map(t => `<span>${esc(t)}</span>`).join('')}</p>${cp(L.tags.join(L.shop === 'instagram' ? ' ' : ', '))}</div>` : ''}
      ${L.caption ? `<label class="lab">Social caption</label><div class="lbx"><p style="white-space:pre-line">${esc(L.caption)}</p>${cp(L.caption)}</div>` : ''}</div>`;
    $$('[data-cp]').forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.cp).then(() => toast('Copied'))); };
  if (d.last) show(d.last);
  $('#lf').onsubmit = async e => { e.preventDefault(); if (!me) return go('/login?next=/listing'); if (INFO && INFO.writer === false) return toast('The listing writer is not switched on yet.'); const b = $('#lgo'); b.disabled = true; b.textContent = 'Writing…';
    const body = { shop, product: $('#lp').value, brand: $('#lb').value, details: $('#ld').value, audience: $('#la').value, keywords: $('#lk').value, tone: $('#lt').value, lang: $('#ll').value };
    try { const j = await api('listing', { body }); me = j.me; who(); sessionStorage.setItem('as_lst', JSON.stringify({ ...body, last: j.listing })); show(j.listing); $('#lout').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    catch (er) { toast(er.message); if (er.needPlan) go('/plans'); } b.disabled = false; b.textContent = 'Write my listing · 1 credit'; };
}
async function brandPage() {
  if (!me) return go('/login?next=/brand'); const b = me.brand || { colors: [], font: 'Inter' };
  $('#view').innerHTML = `<div class="page" style="max-width:720px"><h1>Brand kit</h1><p class="dim">Your colors, font and logo appear in the editor so every photo looks like your brand.</p>
    <label class="lab">Brand name</label><input id="bn" type="text" maxlength="40" value="${esc(b.name || '')}">
    <label class="lab">Colors</label><div class="row" id="bc">${(b.colors || []).map(c => `<input type="color" value="${c}">`).join('')}<button class="btn small" id="addc">＋ Add color</button></div>
    <label class="lab">Font</label><select id="bf">${AS.FONTS.map(f => `<option ${f === b.font ? 'selected' : ''} style="font-family:'${f}'">${f}</option>`).join('')}</select>
    <label class="lab">Logo</label><div class="row"><img id="bl" src="${b.logo || ''}" alt="" style="max-height:64px;${b.logo ? '' : 'display:none'}"><button class="btn small" id="upl">Upload logo</button></div>
    <div class="row" style="margin-top:20px"><button class="btn go" id="bs">Save brand kit</button></div></div>`;
  let logo = b.logo;
  $('#addc').onclick = () => { if ($$('#bc input').length >= 8) return; $('#addc').insertAdjacentHTML('beforebegin', '<input type="color" value="#4b2bd9">'); };
  $('#upl').onclick = async () => { const f = await pickFile(); if (!f) return; try { const u = await uploadBlob(f); logo = u.url; $('#bl').src = u.url; $('#bl').style.display = ''; } catch (e) { toast(e.message); } };
  $('#bs').onclick = async () => { try { me = await api('brand', { method: 'PUT', body: { name: $('#bn').value, colors: $$('#bc input').map(i => i.value), font: $('#bf').value, logo } }); toast('Brand kit saved'); } catch (e) { toast(e.message); } };
}

// ---------- pricing ----------
async function plansPage() {
  const q = new URLSearchParams(location.search), paid = q.get('paid');
  if (paid && me) { try { me = await api('billing/confirm', { body: { session: paid } }); who(); toast(`Welcome to ${me.plan === 'business' ? 'Business' : 'Pro'}! Your AI credits are topped up.`, 4000); } catch (e) { toast(e.message); } history.replaceState(null, '', '/plans'); }
  const cur = me ? me.plan : 'free', P = INFO.plans || [], money = n => new Intl.NumberFormat(undefined, { style: 'currency', currency: (INFO.currency || 'usd').toUpperCase(), maximumFractionDigits: 0 }).format(n);
  const perks = { free: ['Unlimited background removal', `${P[0] && P[0].credits} AI credits a month`, 'Templates, shadows, text & resize', 'Exports up to 1280 px, with a small badge', `Batch up to ${P[0] && P[0].batch} photos`],
    pro: [`${P[1] && P[1].credits} AI credits a month`, 'Full-resolution exports, no badge', `Batch up to ${P[1] && P[1].batch} photos at once`, 'AI backgrounds in batch', 'Brand kit', 'Cancel any time'],
    business: [`${P[2] && P[2].credits} AI credits a month`, 'Everything in Pro', `Batch up to ${P[2] && P[2].batch} photos at once`, 'Best price per AI image'] };
  $('#view').innerHTML = `<div class="page"><h1>Pricing</h1><p class="dim">One AI credit = one AI background, retouch or expand. Background removal is always free.</p>
    ${me && me.plan !== 'free' ? `<p>You're on <b>${me.plan === 'pro' ? 'Pro' : 'Business'}</b> until ${new Date(me.planUntil).toLocaleDateString()} (renews automatically). ${me.canManage ? '<button class="btn small" id="manage">Manage billing</button>' : ''}</p>` : ''}
    <div class="plans">${P.map(p => `<div class="plan ${p.id === cur ? 'cur' : ''} ${p.id === 'pro' ? 'pop' : ''}">${p.id === 'pro' ? '<span class="badge">Most popular</span>' : ''}<h2>${p.name}</h2><div class="price">${money(p.price)}<small>${p.price ? ' /month' : ' forever'}</small></div>
      <ul>${perks[p.id].map(x => `<li>${x}</li>`).join('')}</ul>${p.id === cur ? '<button class="btn" disabled>Your plan</button>' : p.id === 'free' ? (me ? '' : '<a class="btn" href="/login?new=1" data-nav>Start free</a>') : `<button class="btn go" data-plan="${p.id}" ${INFO.payments ? '' : 'disabled'}>${INFO.payments ? 'Get ' + p.name : 'Coming soon'}</button>`}</div>`).join('')}</div></div>`;
  $$('[data-plan]').forEach(b => b.onclick = async () => { if (needLogin('Create an account to upgrade.')) return; b.disabled = true; try { const j = await api('billing/checkout', { body: { plan: b.dataset.plan } }); location.href = j.url; } catch (e) { toast(e.message); b.disabled = false; } });
  if ($('#manage')) $('#manage').onclick = async () => { try { const j = await api('billing/portal', { body: {} }); location.href = j.url; } catch (e) { toast(e.message); } };
}

// ---------- batch mode ----------
function batchPage() {
  const lim = me ? me.batch : (INFO.plans && INFO.plans[0].batch) || 5, items = []; let tpl = 'amazon', shadow = 'soft', fmt = 'image/jpeg', scene = '', running = false;
  $('#view').innerHTML = `<div class="page"><h1>Batch editor</h1><p class="dim">Drop all your product photos, pick one look, and get every photo done the same way. Up to ${lim} photos on your plan.</p>
    <div class="batch"><div class="bset"><h4 style="margin-top:0">1. Look</h4><div class="tiles" id="btpl">${AS.TEMPLATES.filter(t => t.tag === 'Marketplace').concat([{ k: 'transparent', name: 'Transparent PNG' }]).map(t => `<button class="tile" data-t="${t.k}"><span class="pv" style="background:${t.k === 'transparent' ? 'conic-gradient(#ececf2 25%,#fff 0 50%,#ececf2 0 75%,#fff 0) 0 0/16px 16px' : t.k === 'etsy' ? 'linear-gradient(#f7efe5,#e6d3bd)' : t.k === 'float' ? 'linear-gradient(150deg,#e0c3fc,#8ec5fc)' : t.k === 'studio' ? 'linear-gradient(#fdfdfd,#e4e4ea)' : '#fff'}"></span><span>${t.name}</span></button>`).join('')}</div>
      <h4>2. Shadow</h4><div class="shadows" id="bsh">${['none', 'soft', 'hard', 'floating', 'reflection'].map(s => `<button data-s="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div>
      <h4>3. AI scene <span class="credit">1 credit / photo</span></h4><select id="bscene"><option value="">No AI scene</option>${AS.SCENES.map(s => `<option value="${s.k}">${s.name}</option>`).join('')}</select>
      <h4>4. Size & format</h4><select id="bsize"><option value="">Template size</option>${AS.SIZES.map(s => `<option value="${s.k}">${s.name} · ${s.w}×${s.h}</option>`).join('')}</select>
      <div class="seg" style="margin-top:8px" id="bfmt"><button data-f="image/jpeg">JPG</button><button data-f="image/png">PNG</button><button data-f="image/webp">WebP</button></div>
      <div class="row" style="margin-top:18px"><button class="btn go" id="brun" disabled>Edit photos</button><button class="btn" id="bzip" disabled>⬇ Download all (ZIP)</button></div><p class="hint" id="bmsg"></p></div>
      <div><div class="drop" id="bdrop" tabindex="0" role="button"><button class="btn go" type="button">Add photos</button><p>or drop up to ${lim} images here</p></div><div class="bgrid" id="bg" style="margin-top:16px"></div></div></div></div>`;
  const paint = () => { $$('#btpl [data-t]').forEach(b => { b.style.outline = b.dataset.t === tpl ? '2px solid var(--vio)' : ''; b.style.outlineOffset = '2px'; }); $$('#bsh [data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === shadow)); $$('#bfmt [data-f]').forEach(b => b.classList.toggle('on', b.dataset.f === fmt));
    $('#brun').disabled = running || !items.some(i => i.state === 'new'); $('#bzip').disabled = running || !items.some(i => i.state === 'done');
    $('#bg').innerHTML = items.map((it, i) => `<div class="bitem"><div class="th" style="background-image:url('${it.out || it.prev}')">${it.state === 'work' ? '<div class="spin"><span class="spinner"></span></div>' : ''}</div><div class="st"><span>${esc(it.name.slice(0, 18))}</span><span>${{ new: 'Ready', work: 'Working…', done: '✓ Done', err: '⚠ ' + esc(it.err || 'Failed') }[it.state]}</span></div>${it.state === 'done' ? `<div class="st"><a href="${it.out}" download="${esc(it.fname)}">Download</a><a href="#" data-open="${i}">Edit</a></div>` : ''}</div>`).join('');
    $$('[data-open]').forEach(a => a.onclick = e => { e.preventDefault(); const it = items[+a.dataset.open]; sessionStorage.setItem('as_new', JSON.stringify({ doc: it.doc, name: it.name })); go('/edit/new'); }); };
  $$('#btpl [data-t]').forEach(b => b.onclick = () => { tpl = b.dataset.t; paint(); }); $$('#bsh [data-s]').forEach(b => b.onclick = () => { shadow = b.dataset.s; paint(); }); $$('#bfmt [data-f]').forEach(b => b.onclick = () => { fmt = b.dataset.f; paint(); });
  $('#bscene').onchange = e => { scene = e.target.value; if (scene && needLogin('AI scenes need an account.')) { e.target.value = ''; scene = ''; } };
  const add = files => { for (const f of files) { if (!/^image\/(png|jpeg|webp)$/.test(f.type)) continue; if (items.length >= lim) { toast(`Your plan does ${lim} photos per batch.` + (me && me.plan !== 'free' ? '' : ' Upgrade for more.')); break; } items.push({ file: f, name: f.name.replace(/\.\w+$/, ''), prev: URL.createObjectURL(f), state: 'new' }); } paint(); };
  const drop = $('#bdrop'); drop.onclick = async () => add(await pickFile(true)); ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); })); ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); })); drop.addEventListener('drop', e => add([...e.dataTransfer.files]));
  async function one(it) {
    it.state = 'work'; paint();
    try { const r = await cutoutFile(it.file), p = r.product;
      let doc; if (tpl === 'transparent') { const k = Math.min(1, 2000 / Math.max(p.w, p.h)), W = Math.round(p.w * k * 1.12), H = Math.round(p.h * k * 1.12); doc = { w: W, h: H, bg: { type: 'transparent' }, layers: [{ id: AS.uid(), type: 'image', role: 'product', src: p.src, w: p.w * k, h: p.h * k, x: W / 2, y: H / 2, rot: 0, shadow, cutout: true }] }; }
      else { doc = AS.TEMPLATES.find(t => t.k === tpl).make(p); doc.layers.forEach(l => { if (l.role === 'product') l.shadow = shadow; }); }
      const sz = AS.SIZES.find(s => s.k === $('#bsize').value); if (sz) window.resizeDoc(doc, sz.w, sz.h);
      if (scene) { const s = AS.SCENES.find(x => x.k === scene); const pb = await AS.exportBlob({ ...doc, bg: { type: 'transparent' } }, { only: l => l.role === 'product' }); const up = await uploadBlob(pb);
        const j = await api('ai/background', { body: { image: up.id, prompt: s.p, num: 1 } }); if (me) { me.credits = j.credits; who(); } doc.bg = { type: 'image', src: j.images[0].url }; doc.layers.forEach(l => { if (l.role === 'product') l.hidden = true; }); }
      const blob = await AS.exportBlob(doc, { type: tpl === 'transparent' && fmt === 'image/jpeg' ? 'image/png' : fmt, max: me && me.hd ? 0 : 1280, watermark: !(me && me.hd) });
      it.blob = blob; it.out = URL.createObjectURL(blob); it.doc = doc; it.fname = it.name + '.' + ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[blob.type] || 'png'); it.state = 'done';
    } catch (e) { it.state = 'err'; it.err = e.message.slice(0, 40); if (e.needLogin) { needLogin(e.message); throw e; } if (e.needCredits) { toast(e.message, 4000); throw e; } }
    paint();
  }
  $('#brun').onclick = async () => { running = true; paint(); const q = items.filter(i => i.state === 'new' || i.state === 'err'); q.forEach(i => i.state = 'new');
    try { let k = 0; const worker = async () => { while (k < q.length) { const it = q[k++]; await one(it); } }; await Promise.all([worker(), worker()]); } catch (_) {}
    running = false; paint(); const n = items.filter(i => i.state === 'done').length; $('#bmsg').textContent = `${n} of ${items.length} photos done.`; };
  $('#bzip').onclick = async () => { const files = items.filter(i => i.state === 'done').map(i => ({ name: i.fname, blob: i.blob })); const z = await AS.zip(files); const a = document.createElement('a'); a.href = URL.createObjectURL(z); a.download = 'adsmith-batch.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  paint();
}
// scale a whole design to a new canvas size (keeps everything centred and in proportion)
window.resizeDoc = function (doc, W, H) { const k = Math.min(W / doc.w, H / doc.h), ox = (W - doc.w * k) / 2, oy = (H - doc.h * k) / 2;
  doc.layers.forEach(l => { l.x = l.x * k + ox; l.y = l.y * k + oy; if (l.type === 'text') l.size *= k; else { l.w *= k; l.h *= k; } }); doc.w = W; doc.h = H; return doc; };

// ---------- router ----------
function route() {
  const p = location.pathname; $('.menu')?.remove(); closeModal();
  document.body.classList.toggle('editing', p.startsWith('/edit')); $$('.mainnav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === p));
  if (!p.startsWith('/edit') && window.leaveEditor) window.leaveEditor();
  const m = p.match(/^\/edit\/([\w-]+)$/);
  if (m) return window.openEditor(m[1]);
  ({ '/': home, '/login': loginPage, '/forgot': forgotPage, '/reset': forgotPage, '/designs': designs, '/plans': plansPage, '/batch': batchPage, '/brand': brandPage, '/listing': listingPage }[p] || home)();
  scrollTo(0, 0);
}
(async () => { try { INFO = await (await fetch('/api/info')).json(); } catch (_) {} if (INFO.paused) document.body.insertAdjacentHTML('afterbegin', '<div style="background:#ffe08a;color:#1c1a14;text-align:center;padding:9px 16px;font-weight:600;font-size:14px">Our AI tools are paused for maintenance for a short while. Editing, resizing and exports still work.</div>'); await loadMe(); route(); })();
