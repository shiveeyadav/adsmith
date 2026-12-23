// AdSmith editor: canvas with layers (select, move, resize, rotate, snap), side panels for templates, backgrounds,
// AI scenes, text, elements, Magic Retouch, brand kit and layers; right panel for the selected layer; export.
(function () {
  let E = null; // current editor state
  const clone = o => JSON.parse(JSON.stringify(o));
  const RAIL = [['templates', '🧩', 'Templates'], ['bg', '🖼️', 'Background'], ['ai', '✨', 'AI scenes'], ['magic', '🪄', 'AI magic'], ['photos', '📦', 'Photos'], ['text', 'T', 'Text'], ['elements', '⭐', 'Elements'], ['retouch', '🧽', 'Retouch'], ['brand', '🎨', 'Brand'], ['layers', '☰', 'Layers']];
  const SHADOWS = [['none', 'None'], ['soft', 'Soft'], ['hard', 'Hard'], ['floating', 'Floating'], ['reflection', 'Reflection']];

  window.leaveEditor = function () { if (!E) return; if (E.dirty) saveNow(); window.removeEventListener('resize', E.onResize); document.removeEventListener('keydown', E.onKey); E = null; };
  window.openEditor = async function (pid) {
    window.leaveEditor();
    let doc, name = 'Untitled design', extra = {};
    if (pid === 'new') { const s = JSON.parse(sessionStorage.getItem('as_new') || 'null'); if (!s) return go('/designs'); doc = s.doc; name = s.name || name; extra = s; }
    else { if (!me) return go('/login?next=' + encodeURIComponent(location.pathname)); try { const p = await api('projects/' + pid); doc = p.doc; name = p.name; } catch (e) { toast(e.message); return go('/designs'); } }
    E = { pid, name, doc, sel: null, hist: [], fut: [], dirty: false, zoom: 1, tab: ({ ai: 'ai', magic: 'magic', retouch: 'retouch', enhance: 'retouch', templates: 'templates', shadow: 'bg', blur: 'bg' })[extra.tool] || (pid === 'new' && extra.product ? 'templates' : 'bg'), orig: extra.orig || null, results: [], uploads: [], mode: null };
    $('#view').innerHTML = `<div class="ed">
      <div class="etop"><a class="ib" href="/designs" data-nav aria-label="Back to my designs" title="My designs">←</a><input class="name" id="ename" value="${esc(name)}" aria-label="Design name" maxlength="80">
        <button class="ib" id="undo" aria-label="Undo" title="Undo (⌘Z)">↶</button><button class="ib" id="redo" aria-label="Redo" title="Redo (⇧⌘Z)">↷</button><span class="sp"></span><span class="saved" id="saved"></span>
        <button class="btn small" id="resize" title="Resize">📐 <span id="dims"></span></button><button class="btn small go" id="export">Export</button></div>
      <div class="ebody"><nav class="rail" id="rail" aria-label="Tools">${RAIL.map(([k, i, n]) => `<button data-tab="${k}" aria-label="${n}"><i>${i}</i>${n}</button>`).join('')}</nav>
        <div class="panel" id="panel"></div>
        <div class="stage" id="stage"><canvas id="cv"></canvas><div class="zoombar"><button class="ib" id="zo" aria-label="Zoom out">−</button><span id="zv">100%</span><button class="ib" id="zi" aria-label="Zoom in">＋</button><button class="ib" id="zf" aria-label="Fit" title="Fit">⤢</button><button class="ib" id="pbtn" aria-label="Edit selected" title="Edit selected" hidden>⚙</button></div></div>
        <aside class="props" id="props" aria-label="Selected item"></aside></div></div>`;
    $('#ename').oninput = () => { E.name = $('#ename').value; dirty(); };
    $('#undo').onclick = undo; $('#redo').onclick = redo; $('#export').onclick = exportDialog; $('#resize').onclick = resizeDialog;
    $('#zi').onclick = () => setZoom(E.zoom * 1.25); $('#zo').onclick = () => setZoom(E.zoom / 1.25); $('#zf').onclick = () => setZoom(1); $('#pbtn').onclick = () => $('#props').classList.toggle('show');
    $$('#rail [data-tab]').forEach(b => b.onclick = () => { if (window.innerWidth <= 820 && E.tab === b.dataset.tab) { $('#panel').classList.toggle('closed'); return; } $('#panel').classList.remove('closed'); E.tab = b.dataset.tab; panel(); });
    E.onResize = () => draw(); window.addEventListener('resize', E.onResize);
    E.onKey = onKey; document.addEventListener('keydown', E.onKey);
    bindStage(); panel(); props(); status();
    if (pid === 'new' && extra.tool) startTool(extra.tool);
    await AS.preload(E.doc); draw();
    if (pid === 'new' && me) saveNow(); // logged-in users get the design saved straight away
  };

  // ---------- history & saving ----------
  function snap() { E.hist.push(JSON.stringify(E.doc)); if (E.hist.length > 80) E.hist.shift(); E.fut = []; }
  function undo() { if (!E.hist.length) return; E.fut.push(JSON.stringify(E.doc)); E.doc = JSON.parse(E.hist.pop()); after(); }
  function redo() { if (!E.fut.length) return; E.hist.push(JSON.stringify(E.doc)); E.doc = JSON.parse(E.fut.pop()); after(); }
  function after() { if (E.sel && !E.doc.layers.find(l => l.id === E.sel)) E.sel = null; AS.preload(E.doc).then(draw); draw(); props(); dirty(); if (['layers', 'bg', 'magic'].includes(E.tab)) panel(); }
  function change(fn, keep) { if (!keep) snap(); fn(); after(); }
  let saveT;
  function dirty() { E.dirty = true; status(); clearTimeout(saveT); saveT = setTimeout(saveNow, 1500); }
  function status() { if (!E) return; $('#undo').disabled = !E.hist.length; $('#redo').disabled = !E.fut.length; $('#dims').textContent = `${E.doc.w}×${E.doc.h}`;
    $('#saved').innerHTML = !me ? '<a href="#" id="sv">Sign up to save</a>' : E.saving ? 'Saving…' : E.dirty ? 'Unsaved changes' : 'All changes saved';
    if ($('#sv')) $('#sv').onclick = e => { e.preventDefault(); sessionStorage.setItem('as_new', JSON.stringify({ doc: E.doc, name: E.name })); needLogin('Create a free account to save this design.'); }; }
  async function saveNow() {
    if (!E || !me || E.saving) return; const S = E; S.saving = true; status();
    try { const thumb = await thumbData(S.doc), body = { doc: S.doc, name: S.name, thumb };
      if (S.pid === 'new') { const p = await api('projects', { body }); S.pid = p.id; if (E === S) history.replaceState(null, '', '/edit/' + p.id); sessionStorage.removeItem('as_new'); }
      else await api('projects/' + S.pid, { method: 'PUT', body });
      S.dirty = false; } catch (e) { toast(e.message); }
    S.saving = false; if (E === S) status();
  }
  async function thumbData(doc) { const s = 360 / Math.max(doc.w, doc.h), c = AS.canvas(doc.w * s, doc.h * s), x = c.getContext('2d'); x.fillStyle = '#f2f1f6'; x.fillRect(0, 0, c.width, c.height); AS.render(x, doc, s, { checker: true, dpr: .5 }); return c.toDataURL('image/jpeg', .8); }

  // ---------- stage: view, drawing, pointer ----------
  function view() { const st = $('#stage'), W = st.clientWidth, H = st.clientHeight, pad = W < 500 ? 24 : 56, fit = Math.min((W - pad * 2) / E.doc.w, (H - pad * 2 - 40) / E.doc.h), s = fit * E.zoom;
    return { W, H, s, ox: (W - E.doc.w * s) / 2 + (E.panX || 0), oy: (H - 40 - E.doc.h * s) / 2 + (E.panY || 0) }; }
  function setZoom(z) { E.zoom = Math.max(.2, Math.min(6, z)); if (Math.abs(E.zoom - 1) < .01) { E.panX = E.panY = 0; } $('#zv').textContent = Math.round(E.zoom * 100) + '%'; draw(); }
  function draw() {
    if (!E) return; const cv = $('#cv'), st = $('#stage'); if (!cv) return; const dpr = Math.min(2, window.devicePixelRatio || 1), v = view();
    cv.width = v.W * dpr; cv.height = v.H * dpr; cv.style.width = v.W + 'px'; cv.style.height = v.H + 'px';
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#f2f1f6'; x.fillRect(0, 0, v.W, v.H);
    x.save(); x.shadowColor = 'rgba(30,20,80,.14)'; x.shadowBlur = 24; x.shadowOffsetY = 6; x.fillStyle = '#fff'; x.fillRect(v.ox, v.oy, E.doc.w * v.s, E.doc.h * v.s); x.restore();
    x.save(); x.translate(v.ox, v.oy); AS.render(x, E.doc, v.s, { checker: true, dpr: 1 }); x.restore();
    if (E.mode === 'retouch' && E.mask) { x.save(); x.globalAlpha = .45; x.drawImage(E.maskView(), v.ox, v.oy, E.doc.w * v.s, E.doc.h * v.s); x.restore(); return; }
    // guides
    if (E.guides) { x.save(); x.strokeStyle = '#e8174f'; x.lineWidth = 1; x.setLineDash([5, 4]); E.guides.forEach(g => { x.beginPath(); if (g.x != null) { x.moveTo(v.ox + g.x * v.s, v.oy); x.lineTo(v.ox + g.x * v.s, v.oy + E.doc.h * v.s); } else { x.moveTo(v.ox, v.oy + g.y * v.s); x.lineTo(v.ox + E.doc.w * v.s, v.oy + g.y * v.s); } x.stroke(); }); x.restore(); }
    const l = selLayer(); if (!l || l.hidden) return;
    x.save(); x.translate(v.ox + l.x * v.s, v.oy + l.y * v.s); x.rotate((l.rot || 0) * Math.PI / 180); const w = l.w * v.s, h = l.h * v.s;
    x.strokeStyle = '#4b2bd9'; x.lineWidth = 1.5; x.strokeRect(-w / 2, -h / 2, w, h);
    handles(l, v).forEach(hd => { x.beginPath(); if (hd.k === 'rot') { x.moveTo(0, -h / 2); x.lineTo(0, hd.y); x.stroke(); x.beginPath(); x.arc(0, hd.y, 7, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.stroke(); x.fillStyle = '#4b2bd9'; x.font = '10px Inter'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('↻', 0, hd.y + .5); }
      else { x.rect(hd.x - 5, hd.y - 5, 10, 10); x.fillStyle = '#fff'; x.fill(); x.stroke(); } });
    x.restore();
  }
  function handles(l, v) { const w = l.w * v.s / 2, h = l.h * v.s / 2, out = [{ k: 'nw', x: -w, y: -h }, { k: 'ne', x: w, y: -h }, { k: 'se', x: w, y: h }, { k: 'sw', x: -w, y: h }, { k: 'rot', x: 0, y: -h - 26 }];
    if (l.type === 'shape') out.push({ k: 'e', x: w, y: 0 }, { k: 'w', x: -w, y: 0 }, { k: 'n', x: 0, y: -h }, { k: 's', x: 0, y: h }); return out; }
  const selLayer = () => E.doc.layers.find(l => l.id === E.sel);
  const toLocal = (l, dx, dy) => { const a = -(l.rot || 0) * Math.PI / 180; return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) }; };
  function hit(px, py, v) { // topmost layer under the pointer (doc coords)
    for (let i = E.doc.layers.length - 1; i >= 0; i--) { const l = E.doc.layers[i]; if (l.hidden || l.locked) continue; const p = toLocal(l, px - l.x, py - l.y); if (Math.abs(p.x) <= l.w / 2 && Math.abs(p.y) <= l.h / 2) return l; } return null; }
  function bindStage() {
    const st = $('#stage'); let drag = null;
    const pt = e => { const r = st.getBoundingClientRect(), v = view(); return { v, sx: e.clientX - r.left, sy: e.clientY - r.top, x: (e.clientX - r.left - v.ox) / v.s, y: (e.clientY - r.top - v.oy) / v.s }; };
    st.addEventListener('pointerdown', e => {
      if (e.target.closest('.zoombar,.ret')) return; const P = pt(e); st.setPointerCapture(e.pointerId);
      if (E.mode === 'retouch') { drag = { kind: 'paint' }; E.paint(P.x, P.y, true); draw(); return; }
      const l = selLayer();
      if (l) { const v = P.v; for (const hd of handles(l, v)) { const p = toLocal(l, (P.x - l.x) * v.s, (P.y - l.y) * v.s); if (Math.abs(p.x - hd.x) < 12 && Math.abs(p.y - hd.y) < 12) { snap(); drag = { kind: hd.k, l, start: P, o: clone(l) }; return; } } }
      const t = hit(P.x, P.y, P.v);
      if (t) { if (E.sel !== t.id) { E.sel = t.id; props(); } snap(); drag = { kind: 'move', l: t, start: P, o: clone(t), moved: false }; }
      else { E.sel = null; props(); drag = { kind: 'pan', start: P, px: E.panX || 0, py: E.panY || 0 }; }
      draw();
    });
    st.addEventListener('pointermove', e => {
      if (!drag) { const P = pt(e); if (E.mode === 'retouch') { st.style.cursor = 'crosshair'; return; } const l = selLayer(); let c = hit(P.x, P.y, P.v) ? 'move' : 'default';
        if (l) handles(l, P.v).forEach(hd => { const p = toLocal(l, (P.x - l.x) * P.v.s, (P.y - l.y) * P.v.s); if (Math.abs(p.x - hd.x) < 12 && Math.abs(p.y - hd.y) < 12) c = hd.k === 'rot' ? 'grab' : 'nwse-resize'; }); st.style.cursor = c; return; }
      const P = pt(e), d = drag, l = d.l;
      if (d.kind === 'paint') { E.paint(P.x, P.y); draw(); return; }
      if (d.kind === 'pan') { if (E.zoom > 1.01) { E.panX = d.px + P.sx - d.start.sx; E.panY = d.py + P.sy - d.start.sy; draw(); } return; }
      if (d.kind === 'move') { let nx = d.o.x + P.x - d.start.x, ny = d.o.y + P.y - d.start.y; const th = 7 / P.v.s; E.guides = [];
        if (Math.abs(nx - E.doc.w / 2) < th) { nx = E.doc.w / 2; E.guides.push({ x: nx }); } if (Math.abs(ny - E.doc.h / 2) < th) { ny = E.doc.h / 2; E.guides.push({ y: ny }); }
        l.x = nx; l.y = ny; d.moved = true; }
      else if (d.kind === 'rot') { let a = Math.atan2(P.y - l.y, P.x - l.x) * 180 / Math.PI + 90; if (!e.shiftKey) { const r = Math.round(a / 45) * 45; if (Math.abs(a - r) < 5) a = r; } l.rot = Math.round(((a % 360) + 540) % 360 - 180); }
      else { const p0 = toLocal(d.o, d.start.x - d.o.x, d.start.y - d.o.y), p1 = toLocal(d.o, P.x - d.o.x, P.y - d.o.y);
        if (d.kind.length === 2) { const k = Math.max(.02, Math.hypot(p1.x, p1.y) / Math.max(1, Math.hypot(p0.x, p0.y)));
          if (l.type === 'text') { l.size = Math.max(6, d.o.size * k); } else { l.w = d.o.w * k; l.h = d.o.h * k; } }
        else if (d.kind === 'e' || d.kind === 'w') l.w = Math.max(4, Math.abs(p1.x) * 2); else l.h = Math.max(4, Math.abs(p1.y) * 2); }
      draw(); props(true);
    });
    const end = () => { if (!drag) return; if (drag.kind === 'paint') { drag = null; return; } if (drag.kind === 'pan' || (drag.kind === 'move' && !drag.moved)) { if (drag.kind === 'move') E.hist.pop(); drag = null; E.guides = null; draw(); return; } drag = null; E.guides = null; draw(); props(); dirty(); };
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    st.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || e.metaKey) setZoom(E.zoom * (e.deltaY < 0 ? 1.1 : .9)); else if (E.zoom > 1.01) { E.panX = (E.panX || 0) - e.deltaX; E.panY = (E.panY || 0) - e.deltaY; draw(); } }, { passive: false });
    st.addEventListener('dblclick', e => { const l = selLayer(); if (l && l.type === 'text') { $('#props').classList.add('show'); const t = $('#ptext'); t && t.focus(); } });
    // drop images onto the canvas
    st.addEventListener('dragover', e => e.preventDefault()); st.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) addPhoto(f, true); });
  }
  function onKey(e) {
    if (!E || $('#modal').hidden === false) return; const typing = /input|textarea|select/i.test(document.activeElement.tagName); const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; } if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (typing) return; const l = selLayer();
    if (mod && e.key.toLowerCase() === 'd' && l) { e.preventDefault(); duplicate(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && l) { e.preventDefault(); remove(); return; }
    if (e.key === 'Escape') { if (E.mode) return endRetouch(); E.sel = null; props(); draw(); return; }
    if (l && e.key.startsWith('Arrow')) { e.preventDefault(); const n = (e.shiftKey ? 10 : 1) * Math.max(1, E.doc.w / 1000); change(() => { if (e.key === 'ArrowLeft') l.x -= n; if (e.key === 'ArrowRight') l.x += n; if (e.key === 'ArrowUp') l.y -= n; if (e.key === 'ArrowDown') l.y += n; }); }
    if (e.key === '+' || e.key === '=') setZoom(E.zoom * 1.25); if (e.key === '-') setZoom(E.zoom / 1.25);
  }

  // ---------- layer actions ----------
  function addLayers(list, at) { const v = { x: E.doc.w / 2, y: E.doc.h / 2, ...(at || {}) }; snap(); let last;
    list.forEach((o, i) => { const l = { id: AS.uid(), rot: 0, opacity: 1, ...o }; const k = E.doc.w / 1080;
      if (l.type === 'text') { l.size = (l.size || 60) * k; } else if (!o.keepSize) { l.w = (l.w || 300) * k; l.h = (l.h || 300) * k; }
      l.x = v.x; l.y = v.y + (i && list[0].type === 'shape' ? 4 * k : 0); delete l.keepSize; E.doc.layers.push(l); last = l; });
    E.sel = last.id; after(); }
  function duplicate() { const l = selLayer(); if (!l) return; snap(); const c = { ...clone(l), id: AS.uid(), x: l.x + E.doc.w * .03, y: l.y + E.doc.h * .03 }; E.doc.layers.splice(E.doc.layers.indexOf(l) + 1, 0, c); E.sel = c.id; after(); }
  function remove() { const l = selLayer(); if (!l) return; snap(); E.doc.layers = E.doc.layers.filter(x => x !== l); E.sel = null; after(); }
  function arrange(d) { const l = selLayer(); if (!l) return; snap(); const a = E.doc.layers, i = a.indexOf(l); a.splice(i, 1); const j = d === 'front' ? a.length : d === 'back' ? 0 : Math.max(0, Math.min(a.length, i + d)); a.splice(j, 0, l); after(); }
  async function addPhoto(file, cut = true) {
    if (!file) return; busy(cut ? 'Removing background…' : 'Uploading…');
    try { let src, w, h; if (cut) { const r = await cutoutFile(file); src = r.product.src; w = r.product.w; h = r.product.h; if (!E.orig) E.orig = r.orig; }
      else { const up = await uploadBlob(file), im = await AS.load(up.url); src = up.url; w = im.naturalWidth; h = im.naturalHeight; }
      E.uploads.unshift({ src, w, h }); const k = Math.min(E.doc.w * .6 / w, E.doc.h * .6 / h); await AS.load(src);
      addLayers([{ type: 'image', role: cut ? 'product' : 'image', src, w: w * k, h: h * k, keepSize: true, shadow: 'none', cutout: cut }]); if (E.tab === 'photos') panel();
    } catch (e) { e.needLogin ? needLogin(e.message) : toast(e.message, 4000); } busy();
  }
  function busy(msg) { const st = $('#stage'); if (!st) return; $('.busy', st)?.remove(); if (msg) st.insertAdjacentHTML('beforeend', `<div class="busy"><div><span class="spinner"></span><span>${esc(msg)}</span></div></div>`); }
  const product = () => E.doc.layers.find(l => l.role === 'product') || E.doc.layers.find(l => l.type === 'image');

  // ---------- left panel ----------
  function panel() {
    $$('#rail [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === E.tab)); const P = $('#panel'), t = E.tab;
    if (t === 'templates') {
      const p = product();
      P.innerHTML = `<h4>Templates</h4>${p ? '<p class="hint">Your product in ready-made looks. Click one to use it.</p>' : '<p class="hint">Add a product photo first (Photos tab) to see it in each template.</p>'}
        ${['Marketplace', 'Social', 'Other'].map(g => `<h4>${g}</h4><div class="tiles">${AS.TEMPLATES.filter(x => x.tag === g).map(x => `<button class="tile" data-t="${x.k}"><canvas class="pv" width="240" height="240" data-pv="${x.k}"></canvas><span>${x.name}</span></button>`).join('')}</div>`).join('')}`;
      const pr = p ? { src: p.src, w: p.w, h: p.h } : null;
      $$('[data-pv]', P).forEach(async c => { const d = AS.TEMPLATES.find(x => x.k === c.dataset.pv).make(pr || { src: null, w: 1, h: 1 }); if (!pr) d.layers = d.layers.filter(l => l.role !== 'product'); await AS.preload(d); const s = Math.min(240 / d.w, 240 / d.h), x = c.getContext('2d');
        x.fillStyle = '#f2f1f6'; x.fillRect(0, 0, 240, 240); x.save(); x.translate((240 - d.w * s) / 2, (240 - d.h * s) / 2); AS.render(x, d, s, { checker: true, dpr: .5 }); x.restore(); });
      $$('[data-t]', P).forEach(b => b.onclick = () => { const tp = AS.TEMPLATES.find(x => x.k === b.dataset.t); change(() => { const keep = E.doc.layers.filter(l => l.role === 'product'); const d = tp.make(pr || { src: null, w: 1, h: 1 }); if (!pr) d.layers = d.layers.filter(l => l.role !== 'product');
        else { const extra = keep.slice(1); extra.forEach(l => { l.x = d.w * (l.x / E.doc.w); l.y = d.h * (l.y / E.doc.h); }); d.layers.splice(d.layers.findIndex(l => l.role === 'product') + 1, 0, ...extra); }
        E.doc = d; E.sel = null; }); AS.preload(E.doc).then(draw); });
    } else if (t === 'bg') {
      const bg = E.doc.bg || {};
      P.innerHTML = `<h4>Background</h4><div class="tiles">
          <button class="tile" data-b="transparent"><span class="pv" style="background:conic-gradient(#ececf2 25%,#fff 0 50%,#ececf2 0 75%,#fff 0) 0 0/18px 18px"></span><span>Transparent</span></button>
          <button class="tile" data-b="white"><span class="pv" style="background:#fff"></span><span>White (Amazon)</span></button>
          ${E.orig ? `<button class="tile" data-b="orig"><span class="pv" style="background-image:url('${E.orig.url}')"></span><span>Original photo</span></button>` : ''}
          <button class="tile" data-b="upload"><span class="pv" style="display:grid;place-items:center;font-size:28px">⬆</span><span>Your own photo</span></button></div>
        <h4>Colors</h4><div class="sw">${AS.COLORS.map(c => `<button style="background:${c}" data-c="${c}" aria-label="${c}" class="${bg.type === 'color' && bg.color === c ? 'on' : ''}"></button>`).join('')}<button class="pick" aria-label="Pick a color"><input type="color" id="bgpick" value="${bg.color || '#ffffff'}"></button></div>
        ${me && me.brand && me.brand.colors && me.brand.colors.length ? `<h4>Brand colors</h4><div class="sw">${me.brand.colors.map(c => `<button style="background:${c}" data-c="${c}" aria-label="${c}"></button>`).join('')}</div>` : ''}
        <h4>Gradients</h4><div class="sw">${AS.GRADIENTS.map((g, i) => `<button style="background:linear-gradient(160deg,${g[0]},${g[1]})" data-g="${i}" aria-label="Gradient ${i + 1}"></button>`).join('')}</div>
        ${bg.type === 'image' ? `<h4>Blur background</h4><input type="range" min="0" max="40" value="${bg.blur || 0}" id="bgblur" aria-label="Blur">` : ''}
        <h4>AI scenes</h4><p class="hint">Want your product on a marble counter or a beach? <a href="#" id="toai">Try AI scenes ✨</a></p>`;
      const setBg = b => change(() => { E.doc.bg = b; });
      $$('[data-b]', P).forEach(b => b.onclick = async () => { const k = b.dataset.b; if (k === 'transparent') setBg({ type: 'transparent' }); if (k === 'white') setBg({ type: 'color', color: '#ffffff' });
        if (k === 'orig') { await AS.load(E.orig.url); change(() => { E.doc.bg = { type: 'image', src: E.orig.url }; E.doc.layers.forEach(l => { if (l.role === 'product') l.shadow = 'none'; }); }); }
        if (k === 'upload') { const f = await pickFile(); if (!f) return; busy('Uploading…'); try { const u = await uploadBlob(f); await AS.load(u.url); setBg({ type: 'image', src: u.url }); } catch (e) { toast(e.message); } busy(); } panel(); });
      $$('[data-c]', P).forEach(b => b.onclick = () => { setBg({ type: 'color', color: b.dataset.c }); panel(); });
      $$('[data-g]', P).forEach(b => b.onclick = () => { setBg({ type: 'gradient', colors: AS.GRADIENTS[+b.dataset.g], angle: 160 }); panel(); });
      $('#bgpick').onchange = e => setBg({ type: 'color', color: e.target.value }); $('#bgpick').oninput = e => { E.doc.bg = { type: 'color', color: e.target.value }; draw(); };
      if ($('#bgblur')) { $('#bgblur').onpointerdown = () => snap(); $('#bgblur').oninput = e => { E.doc.bg.blur = +e.target.value; draw(); dirty(); }; }
      $('#toai').onclick = e => { e.preventDefault(); E.tab = 'ai'; panel(); };
    } else if (t === 'ai') {
      const p = product(), cr = me ? me.credits : 0;
      P.innerHTML = `<h4>AI scenes ✨</h4><p class="hint">Places your product in a real-looking scene with matching light and shadows. ${me ? `You have <b>${cr}</b> AI credits.` : ''}</p>
        ${!p ? '<p class="hint">Add a product photo first.</p>' : `
        <label class="lab" for="aip">Describe the scene</label><textarea id="aip" rows="3" maxlength="300" placeholder="e.g. on a marble bathroom counter with soft morning light">${esc(E.aiPrompt || '')}</textarea>
        <h4>Or pick a style</h4><div class="tiles">${AS.SCENES.map(s => `<button class="tile scene" data-s="${s.k}"><span class="pv" style="background:linear-gradient(160deg,${s.c[0]},${s.c[1]})">${s.name}</span></button>`).join('')}</div>
        <label class="lab">Results</label><div class="seg" id="ain">${[1, 2, 4].map(n => `<button data-n="${n}" class="${(E.aiN || 4) === n ? 'on' : ''}">${n}</button>`).join('')}</div>
        <label class="lab"><input type="checkbox" id="aihq" ${E.aiHq ? 'checked' : ''}> Higher quality (slower)</label>
        <div class="row" style="margin-top:12px"><button class="btn go" id="aigo">Generate <span class="credit">${E.aiN || 4} credits</span></button><button class="btn small" id="airef" title="Use a photo of a scene you like">📷 From a photo</button></div>
        <div class="results" id="aires">${E.results.map((r, i) => `<button style="background-image:url('${r}')" data-r="${i}" aria-label="Use result ${i + 1}"></button>`).join('')}</div>
        ${E.doc.layers.some(l => l.role === 'product' && l.hidden) ? `<label class="lab"><input type="checkbox" id="aitop"> Show my original product on top</label>` : ''}`}`;
      if (!p) return;
      $('#aip').oninput = e => { E.aiPrompt = e.target.value; };
      $$('[data-s]', P).forEach(b => b.onclick = () => { E.aiPrompt = AS.SCENES.find(s => s.k === b.dataset.s).p; $('#aip').value = E.aiPrompt; generate(); });
      $$('#ain [data-n]').forEach(b => b.onclick = () => { E.aiN = +b.dataset.n; panel(); }); $('#aihq').onchange = e => E.aiHq = e.target.checked;
      $('#aigo').onclick = () => generate(); $('#airef').onclick = async () => { if (needLogin('AI scenes need a free account.')) return; const f = await pickFile(); if (!f) return; busy('Uploading…'); try { E.aiRef = (await uploadBlob(f)).id; busy(); generate(true); } catch (e) { busy(); toast(e.message); } };
      $$('[data-r]', P).forEach(b => b.onclick = () => useResult(E.results[+b.dataset.r]));
      if ($('#aitop')) $('#aitop').onchange = e => change(() => E.doc.layers.forEach(l => { if (l.role === 'product') l.hidden = !e.target.checked; }));
    } else if (t === 'photos') {
      P.innerHTML = `<h4>Photos</h4><div class="row"><button class="btn go small" id="pcut">＋ Add product (remove background)</button><button class="btn small" id="pplain">＋ Add photo as is</button></div><p class="hint">Tip: drop images straight onto the canvas.</p>
        ${E.uploads.length ? `<h4>This session</h4><div class="tiles">${E.uploads.map((u, i) => `<button class="tile" data-u="${i}"><span class="pv" style="background:#f2f1f6 url('${u.src}') center/contain no-repeat"></span><span>Add again</span></button>`).join('')}</div>` : ''}
        ${me && me.brand && me.brand.logo ? `<h4>Logo</h4><div class="tiles"><button class="tile" id="plogo"><span class="pv" style="background:#f2f1f6 url('${me.brand.logo}') center/contain no-repeat"></span><span>Add logo</span></button></div>` : ''}`;
      $('#pcut').onclick = async () => addPhoto(await pickFile(), true); $('#pplain').onclick = async () => addPhoto(await pickFile(), false);
      $$('[data-u]', P).forEach(b => b.onclick = () => { const u = E.uploads[+b.dataset.u], k = Math.min(E.doc.w * .6 / u.w, E.doc.h * .6 / u.h); addLayers([{ type: 'image', role: 'product', src: u.src, w: u.w * k, h: u.h * k, keepSize: true, shadow: 'none', cutout: true }]); });
      if ($('#plogo')) $('#plogo').onclick = async () => { const im = await AS.load(me.brand.logo); const k = E.doc.w * .2 / im.naturalWidth; addLayers([{ type: 'image', role: 'logo', src: me.brand.logo, w: im.naturalWidth * k, h: im.naturalHeight * k, keepSize: true }], { x: E.doc.w * .85, y: E.doc.h * .1 }); };
    } else if (t === 'text') {
      const bf = (me && me.brand && me.brand.font) || 'Inter';
      P.innerHTML = `<h4>Text</h4><div class="layers">
        <button data-tx="h" style="font:800 24px '${bf}'">Add a heading</button><button data-tx="s" style="font:600 17px '${bf}'">Add a subheading</button><button data-tx="b" style="font:400 14px '${bf}'">Add body text</button></div>
        <h4>Text styles</h4><div class="layers">
        <button data-ts="sale" style="font:400 26px 'Bebas Neue'">SALE 50% OFF</button><button data-ts="serif" style="font:400 22px 'DM Serif Display'">Handmade with love</button><button data-ts="hand" style="font:600 24px Caveat">just for you</button>
        <button data-ts="pill" style="font:600 14px Poppins"><span style="background:#111;color:#fff;border-radius:99px;padding:3px 10px">Shop now →</span></button><button data-ts="out" style="font:400 24px 'Bebas Neue';color:#fff;-webkit-text-stroke:1px #111">BOLD OUTLINE</button></div>`;
      const add = o => addLayers([{ type: 'text', font: bf, weight: 700, color: '#111111', align: 'center', ...o }]);
      $$('[data-tx]', P).forEach(b => b.onclick = () => add({ h: { text: 'Your heading', size: 96, weight: 800 }, s: { text: 'A short subheading', size: 54, weight: 600 }, b: { text: 'Describe your product in a few words.', size: 36, weight: 400 } }[b.dataset.tx]));
      $$('[data-ts]', P).forEach(b => b.onclick = () => add({ sale: { text: 'SALE 50% OFF', font: 'Bebas Neue', weight: 400, size: 140, color: '#e8174f' }, serif: { text: 'Handmade with love', font: 'DM Serif Display', weight: 400, size: 90 }, hand: { text: 'just for you', font: 'Caveat', weight: 600, size: 110 },
        pill: { text: 'Shop now →', font: 'Poppins', weight: 600, size: 52, color: '#ffffff', bg: '#111111', pad: .55, radius: .9 }, out: { text: 'BOLD OUTLINE', font: 'Bebas Neue', weight: 400, size: 140, color: '#ffffff', stroke: '#111111', strokeW: .06 } }[b.dataset.ts]));
    } else if (t === 'elements') {
      P.innerHTML = `<h4>Badges & shapes</h4><div class="tiles">${AS.ELEMENTS.map((x, i) => `<button class="tile" data-el="${i}"><canvas class="pv" width="200" height="200" data-ep="${i}"></canvas><span>${x.name}</span></button>`).join('')}</div>`;
      $$('[data-ep]', P).forEach(c => { const ls = AS.ELEMENTS[+c.dataset.ep].make().map(o => ({ id: AS.uid(), rot: 0, x: 100, y: 100, ...o })); ls.forEach(l => { if (l.type === 'text') { l.size *= .45; } else { l.w *= .5; l.h *= .5; } AS.measure(l); const k = Math.min(1, 170 / Math.max(l.w, l.h)); if (k < 1) { if (l.type === 'text') l.size *= k; else { l.w *= k; l.h *= k; } } });
        AS.render(c.getContext('2d'), { w: 200, h: 200, bg: { type: 'color', color: '#f2f1f6' }, layers: ls }, 1); });
      $$('[data-el]', P).forEach(b => b.onclick = () => addLayers(AS.ELEMENTS[+b.dataset.el].make()));
    } else if (t === 'magic') {
      const p = product(), QUICK = ['Add steam rising from it', 'Golden hour sunlight', 'Add fresh water drops', 'Put it on a rustic wooden table', 'Add a sprig of fresh mint next to it', 'Make the background look like a cosy kitchen'];
      const SW = ['#e23b3b', '#f08c2e', '#f2c94c', '#3bb273', '#2f80ed', '#6a4cf0', '#e05fa8', '#1d1d1f', '#8b5e3c', '#ffffff'];
      P.innerHTML = `<h4>Edit with AI 🪄</h4><p class="hint">Say what to change in your own words and the AI edits the photo. Your product stays the same.</p>
        <textarea id="mep" rows="3" maxlength="400" placeholder="e.g. add steam rising from the cup"></textarea>
        <div class="chips">${QUICK.map(q => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
        <button class="btn go" id="mego">Apply edit <span class="credit">1 credit</span></button>
        <h4 style="margin-top:22px">Recolor 🎨</h4><p class="hint">${p ? 'Change the colour of your product instantly. Free, and you can reset it.' : 'Add a product photo first.'}</p>
        ${p ? `<div class="sw">${SW.map(c => `<button class="swc" data-c="${c}" style="background:${c}" aria-label="Recolor to ${c}"></button>`).join('')}<label class="swc pick" aria-label="Pick any colour"><input type="color" id="mcol" value="#2f80ed"></label></div>
        <label class="hint" for="mstr">Strength</label><input type="range" id="mstr" min="20" max="100" value="85"><button class="btn ghost small" id="mres" ${p.origSrc ? '' : 'disabled'}>Reset colour</button>` : ''}
        <h4 style="margin-top:22px">Relight 💡</h4><p class="hint">Give the photo new lighting. The product stays the same.</p>
        <div class="chips">${[['studio', 'Studio'], ['window', 'Window light'], ['golden', 'Golden hour'], ['top', 'Overhead'], ['dramatic', 'Dramatic'], ['neon', 'Neon']].map(([k, n]) => `<button class="chip" data-light="${k}">${n}</button>`).join('')}</div><p class="hint"><span class="credit">1 credit</span> each</p>
        <h4 style="margin-top:22px">Virtual model 👗</h4><p class="hint">Shows your product worn or held by a lifelike model, no photo shoot needed. Best for clothes, bags, jewellery, cosmetics and drinks.</p>
        <div class="row2"><select id="mwho" aria-label="Model"><option value="a young woman model">Woman</option><option value="a young man model">Man</option><option value="a smiling middle-aged woman">Woman 40+</option><option value="a stylish older man">Man 50+</option><option value="a hand model, only elegant hands visible">Hands only</option></select>
        <select id="mwhere" aria-label="Setting"><option value="in a bright photo studio with a plain light background">Studio</option><option value="on a sunny city street">City street</option><option value="at a sunny beach">Beach</option><option value="in a cosy modern living room">At home</option><option value="in a cafe with soft daylight">Cafe</option></select></div>
        <button class="btn go" id="mmod">Show on a model <span class="credit">1 credit</span></button>
        <h4 style="margin-top:22px">Product video 🎬</h4><p class="hint">Turns your design into a 5-second video for ads, Reels and TikTok. Takes 2 to 4 minutes.</p>
        <div class="row2"><select id="mmot" aria-label="Motion"><option value="">Slow camera orbit</option><option value="Slow cinematic push-in towards the product, shallow depth of field, soft light. The product stays exactly the same.">Zoom in</option><option value="The product turns slowly on a turntable, studio light sweeping across it. The product stays exactly the same.">Turntable spin</option><option value="The product floats gently up and down with soft light rays and floating particles. The product stays exactly the same.">Floating</option><option value="Gentle steam, light breeze and natural movement in the scene around the product, camera almost still. The product stays exactly the same.">Living scene</option></select>
        <select id="mar" aria-label="Video shape"><option value="1:1">Square 1:1</option><option value="9:16">Story 9:16</option><option value="16:9">Wide 16:9</option></select></div>
        <button class="btn go" id="mvid">Make video <span class="credit">${E.videoCredits || 8} credits</span></button><div id="mvout">${(E.videos || []).map(vidCard).join('')}</div>`;
      $$('[data-q]').forEach(b => b.onclick = () => { $('#mep').value = b.dataset.q; $('#mep').focus(); });
      $('#mego').onclick = () => aiFlat('edit', { prompt: $('#mep').value.trim() }, 'Editing with AI…');
      $$('[data-light]').forEach(b => b.onclick = () => aiFlat('relight', { light: b.dataset.light }, 'Relighting…'));
      $('#mmod').onclick = () => aiFlat('model', { who: $('#mwho').value, where: $('#mwhere').value }, 'Putting it on a model…');
      $('#mvid').onclick = makeVideo;
      if (p) { $$('.swc[data-c]').forEach(b => b.onclick = () => recolor(b.dataset.c)); $('#mcol').onchange = e2 => recolor(e2.target.value); $('#mres').onclick = () => { change(() => { p.src = p.origSrc; delete p.origSrc; }); panel(); }; }
    } else if (t === 'retouch') {
      P.innerHTML = `<h4>Magic Retouch 🧽</h4><p class="hint">Brush over anything you want gone: dust, a price sticker, a cable, a person in the back. The AI fills the spot in.</p>
        <p class="hint">Retouch works on the whole picture, so your design becomes one image afterwards (you can undo).</p>
        <button class="btn go" id="rgo">Start retouching <span class="credit">1 credit</span></button>
        <h4 style="margin-top:22px">Enhance quality ✨</h4><p class="hint">Sharpens a small or blurry photo and doubles its resolution, so it stays crisp in HD exports. Works on the selected photo, or on your product (or the background photo) if nothing is selected.</p>
        <button class="btn go" id="upgo">Enhance ×2 <span class="credit">1 credit</span></button>`;
      $('#rgo').onclick = startRetouch; $('#upgo').onclick = enhance;
    } else if (t === 'brand') {
      const b = me && me.brand;
      P.innerHTML = `<h4>Brand kit</h4>${!b ? `<p class="hint">Save your brand colors, font and logo once and use them in every design.</p><a class="btn small" href="/brand" data-nav>Set up brand kit</a>` : `
        ${b.colors.length ? `<h4>Colors</h4><p class="hint">Click to color the selected text or shape (or the background if nothing is selected).</p><div class="sw">${b.colors.map(c => `<button style="background:${c}" data-bc="${c}" aria-label="${c}"></button>`).join('')}</div>` : ''}
        <h4>Font</h4><button class="btn small" id="bfont" style="font-family:'${b.font}'">Use ${esc(b.font)} for all text</button>
        ${b.logo ? `<h4>Logo</h4><div class="tiles"><button class="tile" id="blogo"><span class="pv" style="background:#f2f1f6 url('${b.logo}') center/contain no-repeat"></span><span>Add logo</span></button></div>` : ''}
        <p class="hint"><a href="/brand" data-nav>Edit brand kit</a></p>`}`;
      $$('[data-bc]', P).forEach(x => x.onclick = () => { const l = selLayer(); change(() => { if (l && l.type === 'text') l.color = x.dataset.bc; else if (l && l.type === 'shape') l.fill = x.dataset.bc; else E.doc.bg = { type: 'color', color: x.dataset.bc }; }); });
      if ($('#bfont')) $('#bfont').onclick = () => change(() => E.doc.layers.forEach(l => { if (l.type === 'text') l.font = b.font; }));
      if ($('#blogo')) $('#blogo').onclick = async () => { const im = await AS.load(b.logo); const k = E.doc.w * .2 / im.naturalWidth; addLayers([{ type: 'image', role: 'logo', src: b.logo, w: im.naturalWidth * k, h: im.naturalHeight * k, keepSize: true }], { x: E.doc.w * .85, y: E.doc.h * .1 }); };
    } else if (t === 'layers') {
      const L = [...E.doc.layers].reverse();
      P.innerHTML = `<h4>Layers</h4><p class="hint">Top of the list is in front.</p><div class="layers">${L.map(l => `<button data-l="${l.id}" class="${l.id === E.sel ? 'on' : ''}">${l.type === 'image' ? `<img src="${l.src}" alt="">` : `<span style="width:28px;text-align:center">${l.type === 'text' ? 'T' : '◼'}</span>`}<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.type === 'text' ? l.text : l.role === 'product' ? 'Product' : l.role === 'logo' ? 'Logo' : l.type === 'shape' ? 'Shape' : 'Photo')}</span><span data-vis="${l.id}" title="Show / hide">${l.hidden ? '🙈' : '👁'}</span></button>`).join('') || '<p class="hint">No layers yet.</p>'}</div>
        <h4>Background</h4><p class="hint">${{ transparent: 'Transparent', color: 'Color', gradient: 'Gradient', image: 'Photo / AI scene' }[(E.doc.bg || {}).type] || 'Transparent'}</p>`;
      $$('[data-l]', P).forEach(b => b.onclick = e => { if (e.target.dataset.vis) { const l = E.doc.layers.find(x => x.id === e.target.dataset.vis); change(() => { l.hidden = !l.hidden; }); panel(); return; } E.sel = b.dataset.l; props(); draw(); panel(); });
    }
  }

  async function startTool(t) { // opened from a tool on the home page: go straight to it
    const p = product();
    if (t === 'export') setTimeout(exportDialog, 300);
    else if (t === 'resize') setTimeout(resizeDialog, 300);
    else if (t === 'shadow' && p) { E.sel = p.id; props(); draw(); $('#props').classList.add('show'); toast('Pick a shadow for your product on the right.'); }
    else if (t === 'blur' && E.orig) { const o = E.orig, im = await AS.load(o.url); const W = E.doc.w, H = E.doc.h, ow = im.naturalWidth, oh = im.naturalHeight, k = Math.max(W / ow, H / oh), ox = (W - ow * k) / 2, oy = (H - oh * k) / 2;
      change(() => { E.doc.bg = { type: 'image', src: o.url, blur: 14 }; if (p && o.at) { const r = p.h / p.w; p.w = o.at.fw * ow * k; p.h = p.w * r; p.x = ox + o.at.cx * ow * k; p.y = oy + o.at.cy * oh * k; p.rot = 0; } if (p) p.shadow = 'none'; }); panel(); toast('Background blurred. Drag the slider to change how much.'); }
    else if (t === 'enhance') { const b = $('#upgo'); if (b) { b.scrollIntoView({ block: 'center' }); b.classList.add('pulse'); } }
  }
  // ---------- AI magic ----------
  const vidCard = v => `<div class="vcard"><video src="${esc(v.url)}" controls playsinline loop muted></video><a class="btn small" href="${esc(v.url)}" download="adsmith-video.mp4">⬇ Download MP4</a></div>`;
  async function aiFlat(tool, body, msg) { // edits the whole picture; layers can come back with undo
    if (needLogin('AI magic needs a free account.')) return; if (tool === 'edit' && (body.prompt || '').length < 3) return toast('Write what to change first.');
    if (me.credits < 1) return creditsModal(1); busy(msg + ' (20–40 s)');
    try { const flat = { ...E.doc, bg: !E.doc.bg || E.doc.bg.type === 'transparent' ? { type: 'color', color: '#ffffff' } : E.doc.bg }; // AI models read see-through areas as black
      const img = await AS.exportBlob(flat, { type: 'image/png' }), up = await uploadBlob(img), j = await api('ai/' + tool, { body: { image: up.id, ...body } }); me.credits = j.credits; who(); await AS.load(j.images[0].url);
      change(() => { E.doc.bg = { type: 'image', src: j.images[0].url }; E.doc.layers = []; }); busy(); panel(); toast('Done! Undo brings your layers back.');
    } catch (err) { busy(); err.needCredits ? creditsModal(1) : toast(err.message, 4000); }
  }
  async function recolor(color) {
    const p = product(); if (!p) return; const base = p.origSrc || p.src, im = await AS.load(base), w = im.naturalWidth, h = im.naturalHeight, c = AS.canvas(w, h), x = c.getContext('2d');
    // keep the product's light and shadow, swap its colour: grey shading x new colour (works on white and dark products too), mixed with the original by Strength
    const str = (+($('#mstr') || {}).value || 85) / 100;
    x.filter = 'grayscale(1) contrast(1.05)'; x.drawImage(im, 0, 0); x.filter = 'none'; x.globalCompositeOperation = 'multiply'; x.fillStyle = color; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1 - str; x.drawImage(im, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0);
    busy('Recoloring…'); try { const up = await uploadBlob(await new Promise(r => c.toBlob(r, 'image/png'))); await AS.load(up.url); change(() => { if (!p.origSrc) p.origSrc = base; p.src = up.url; }); busy(); panel(); } catch (err) { busy(); toast(err.message); }
  }
  // The video model keeps the photo's own shape, so fit the design into the chosen frame first:
// whole product in the middle, a soft blurred copy of the same photo filling the edges.
async function fitAspect(blob, ar) {
  const [w0, h0] = (ar || '1:1').split(':').map(Number), bmp = await createImageBitmap(blob);
  const H = 1280, W = Math.round(H * w0 / h0), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  if (Math.abs(bmp.width / bmp.height - W / H) < 0.02) return blob;
  const cov = Math.max(W / bmp.width, H / bmp.height); x.filter = 'blur(40px) brightness(0.9)'; x.drawImage(bmp, (W - bmp.width * cov) / 2, (H - bmp.height * cov) / 2, bmp.width * cov, bmp.height * cov); x.filter = 'none';
  const con = Math.min(W / bmp.width, H / bmp.height); x.drawImage(bmp, (W - bmp.width * con) / 2, (H - bmp.height * con) / 2, bmp.width * con, bmp.height * con);
  return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
}
async function makeVideo() {
    if (needLogin('Product videos need a free account.')) return; const need = E.videoCredits || 8; if (me.credits < need) return creditsModal(need);
    const btn = $('#mvid'); btn.disabled = true; btn.innerHTML = '<span class="spn"></span> Making your video… usually 2–4 minutes. You can keep editing.';
    try { const flat = { ...E.doc, bg: !E.doc.bg || E.doc.bg.type === 'transparent' ? { type: 'color', color: '#ffffff' } : E.doc.bg }, img = await fitAspect(await AS.exportBlob(flat, { type: 'image/png' }), $('#mar').value), up = await uploadBlob(img), j = await api('ai/video', { body: { image: up.id, prompt: $('#mmot').value, aspect: $('#mar').value } }); me.credits = j.credits; who();
      for (let i = 0; i < 90; i++) { await new Promise(r => setTimeout(r, 4000)); const s = await api('ai/video/' + j.job);
        if (s.status === 'done') { E.videos = [{ url: s.url }, ...(E.videos || [])]; if ($('#mvout')) $('#mvout').innerHTML = E.videos.map(vidCard).join(''); toast('Your video is ready 🎬'); break; }
        if (s.status === 'failed') { me.credits = s.credits; who(); throw new Error((s.error || 'The video failed.') + ' Your credits were returned.'); } }
    } catch (err) { err.needCredits ? creditsModal(need) : toast(err.message, 5000); }
    if ($('#mvid')) { $('#mvid').disabled = false; $('#mvid').innerHTML = `Make video <span class="credit">${need} credits</span>`; }
  }
  async function enhance() {
    if (needLogin('Enhance needs a free account.')) return; const l = (selLayer() && selLayer().type === 'image' ? selLayer() : product()) || (E.doc.bg && E.doc.bg.type === 'image' ? E.doc.bg : null);
    if (!l) return toast('Add a product photo first.'); const id = (l.src.match(/\/img\/([\w.-]+)/) || [])[1]; if (!id) return toast('This picture can\'t be enhanced.');
    if (me.credits < 1) return creditsModal(1); busy('Enhancing… (about 10 seconds)'); try { const r = await api('ai/upscale', { body: { image: id } }); const src = r.images[0].url; await AS.load(src); me.credits = r.credits; who(); change(() => { l.src = src; }); busy(); toast('Enhanced: twice the resolution.'); } catch (e) { busy(); e.needCredits ? creditsModal(1) : toast(e.message, 4000); }
  }

  // ---------- AI scenes ----------
  async function generate(withRef) {
    if (needLogin('AI scenes need a free account.')) return; const p = product(); if (!p) return toast('Add a product first.');
    const prompt = (E.aiPrompt || '').trim(); if (!prompt && !(withRef && E.aiRef)) return toast('Describe a scene or pick a style.');
    const n = E.aiN || 4; if (me.credits < n) return creditsModal(n);
    busy('Creating your scene… (usually 20–60 s)');
    try { // the product layers alone, at the design's size and position, are what the AI places in the scene
      const blob = await AS.exportBlob({ ...E.doc, bg: { type: 'transparent' }, layers: E.doc.layers.filter(l => l.role === 'product' || (l.type === 'image' && l.cutout)).map(l => ({ ...l, hidden: false, shadow: 'none' })) });
      const up = await uploadBlob(blob); const j = await api('ai/background', { body: { image: up.id, prompt, num: n, hq: !!E.aiHq, ...(withRef && E.aiRef ? { ref: E.aiRef } : {}) } });
      me.credits = j.credits; who(); E.results = j.images.map(i => i.url).concat(E.results).slice(0, 12); await Promise.all(E.results.slice(0, n).map(AS.load));
      useResult(E.results[0]); E.tab = 'ai'; panel(); toast('Pick the scene you like best.');
    } catch (e) { e.needCredits ? creditsModal(n) : toast(e.message, 4000); }
    busy();
  }
  async function useResult(src) { await AS.load(src); change(() => { E.doc.bg = { type: 'image', src }; E.doc.layers.forEach(l => { if (l.role === 'product' || (l.type === 'image' && l.cutout)) l.hidden = true; }); }); if (E.tab === 'ai') panel(); }
  function creditsModal(n) { modal(`<h3>Not enough AI credits</h3><p>This needs ${n} credit${n > 1 ? 's' : ''}. You have ${me ? me.credits : 0} left this month.</p><p class="dim">Pick fewer results, or upgrade for ${(INFO.plans || [])[1] ? INFO.plans[1].credits : 300} credits a month.</p><div class="row"><a class="btn go" href="/plans" data-nav id="cm1">See plans</a><button class="btn" id="cm2">OK</button></div>`); $('#cm2').onclick = closeModal; $('#cm1').onclick = e => { e.preventDefault(); closeModal(); go('/plans'); }; }

  // ---------- Magic Retouch ----------
  function startRetouch() {
    if (needLogin('Magic Retouch needs a free account.')) return; if (me.credits < 1) return creditsModal(1);
    E.sel = null; props(); E.mode = 'retouch'; E.brush = E.brush || 40; const mc = AS.canvas(E.doc.w, E.doc.h), mx = mc.getContext('2d'); E.mask = mc; let last = null; // painted strokes on a transparent canvas
    const vc = AS.canvas(E.doc.w, E.doc.h);
    E.maskView = () => { const y = vc.getContext('2d'); y.globalCompositeOperation = 'source-over'; y.clearRect(0, 0, vc.width, vc.height); y.fillStyle = '#ff2d55'; y.fillRect(0, 0, vc.width, vc.height); y.globalCompositeOperation = 'destination-in'; y.drawImage(mc, 0, 0); y.globalCompositeOperation = 'source-over'; return vc; };
    E.paint = (x, y, first) => { const r = E.brush * E.doc.w / 1000; mx.strokeStyle = '#fff'; mx.fillStyle = '#fff'; mx.lineWidth = r * 2; mx.lineCap = 'round'; if (first || !last) { mx.beginPath(); mx.arc(x, y, r, 0, Math.PI * 2); mx.fill(); } else { mx.beginPath(); mx.moveTo(last.x, last.y); mx.lineTo(x, y); mx.stroke(); } last = { x, y }; E.painted = true; };
    $('#stage').addEventListener('pointerup', () => last = null);
    $('#stage').insertAdjacentHTML('beforeend', `<div class="ret" id="ret"><span>Brush</span><input type="range" min="8" max="160" value="${E.brush}" id="rbr" aria-label="Brush size" style="width:110px"><button class="btn small" id="rclr">Clear</button><button class="btn small go" id="rok">Erase <span class="credit">1</span></button><button class="btn small ghost" id="rx">Cancel</button></div>`);
    $('#rbr').oninput = e => E.brush = +e.target.value; $('#rx').onclick = endRetouch; $('#rclr').onclick = () => { mx.clearRect(0, 0, mc.width, mc.height); E.painted = false; draw(); };
    $('#rok').onclick = async () => { if (!E.painted) return toast('Brush over what you want to remove.');
      busy('Retouching…'); try { const img = await AS.exportBlob(E.doc, { type: 'image/png' }), bw = AS.canvas(mc.width, mc.height), bx = bw.getContext('2d'); bx.fillStyle = '#000'; bx.fillRect(0, 0, bw.width, bw.height); bx.drawImage(mc, 0, 0); const mask = await new Promise(r => bw.toBlob(r, 'image/png'));
        const [a, b] = await Promise.all([uploadBlob(img), uploadBlob(mask)]); const j = await api('ai/erase', { body: { image: a.id, mask: b.id } }); me.credits = j.credits; who(); await AS.load(j.images[0].url);
        endRetouch(); change(() => { E.doc.bg = { type: 'image', src: j.images[0].url }; E.doc.layers = []; }); toast('Done! Undo if you want your layers back.');
      } catch (e) { toast(e.message, 4000); } busy(); };
    draw();
  }
  function endRetouch() { E.mode = null; E.mask = null; E.painted = false; $('#ret')?.remove(); draw(); }

  // ---------- right panel: the selected layer ----------
  function props(live) {
    const P = $('#props'); if (!P || !E) return; const l = selLayer(); $('#pbtn').hidden = !l; if (!l) P.classList.remove('show');
    if (live && l && document.activeElement && P.contains(document.activeElement)) return;
    if (!l) { const bg = E.doc.bg || {}; P.innerHTML = `<h4>Design</h4><p class="hint">${E.doc.w} × ${E.doc.h} px</p><button class="btn small" id="prz">📐 Resize</button>
      <h4>Tips</h4><p class="hint">Click an item to edit it. Drag to move, corners to resize, the round handle to rotate. ⌘Z undoes.</p>${bg.type === 'transparent' ? '<p class="hint">The background is transparent: PNG exports keep it see-through.</p>' : ''}`; $('#prz').onclick = resizeDialog; return; }
    const num = (k, v, lab, step = 1) => `<label>${lab}<input type="number" data-k="${k}" value="${Math.round(v * 10) / 10}" step="${step}"></label>`;
    let h = `<h4>${l.type === 'text' ? 'Text' : l.type === 'shape' ? 'Shape' : l.role === 'product' ? 'Product' : 'Image'}</h4>`;
    if (l.type === 'text') {
      h += `<textarea id="ptext" rows="3">${esc(l.text)}</textarea><div class="fld" style="margin-top:8px"><label>Font<select data-k="font">${AS.FONTS.map(f => `<option ${f === l.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
        <label>Weight<select data-k="weight">${[300, 400, 500, 600, 700, 800, 900].map(w => `<option ${+l.weight === w ? 'selected' : ''}>${w}</option>`).join('')}</select></label>${num('size', l.size, 'Size')}${num('letter', l.letter || 0, 'Spacing', .01)}</div>
        <h4>Color</h4><div class="sw">${['#111111', '#ffffff', '#e8174f', '#ffd400', '#4b2bd9', '#0f9d8a', '#ff5a36', '#8a5a3b', '#1d4ed8', '#d9b56a', '#6b6880'].map(c => `<button style="background:${c}" data-col="${c}" class="${l.color === c ? 'on' : ''}" aria-label="${c}"></button>`).join('')}<button class="pick" aria-label="Pick"><input type="color" data-k="color" value="${l.color || '#111111'}"></button></div>
        <h4>Align</h4><div class="seg">${['left', 'center', 'right'].map(a => `<button data-al="${a}" class="${(l.align || 'center') === a ? 'on' : ''}">${a}</button>`).join('')}</div>
        <h4>Style</h4><div class="row"><label class="small"><input type="checkbox" data-t="upper" ${l.upper ? 'checked' : ''}> CAPS</label><label class="small"><input type="checkbox" data-t="italic" ${l.italic ? 'checked' : ''}> Italic</label><label class="small"><input type="checkbox" data-t="shadowText" ${l.shadowText ? 'checked' : ''}> Shadow</label></div>
        <h4>Label background</h4><div class="sw"><button data-tbg="" aria-label="None" style="background:linear-gradient(135deg,#fff 45%,#e5484d 47%,#e5484d 53%,#fff 55%)" class="${!l.bg ? 'on' : ''}"></button>${['#111111', '#ffffff', '#ffd400', '#d4ff3a', '#e8174f', '#4b2bd9'].map(c => `<button style="background:${c}" data-tbg="${c}" class="${l.bg === c ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div>
        <h4>Outline</h4><div class="sw"><button data-tst="" aria-label="None" style="background:linear-gradient(135deg,#fff 45%,#e5484d 47%,#e5484d 53%,#fff 55%)" class="${!l.stroke ? 'on' : ''}"></button>${['#111111', '#ffffff', '#e8174f', '#ffd400'].map(c => `<button style="background:${c}" data-tst="${c}" class="${l.stroke === c ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div>`;
    }
    if (l.type === 'image') {
      h += `<h4>Shadow</h4><div class="shadows">${SHADOWS.map(([k, n]) => `<button data-sh="${k}" class="${(l.shadow || 'none') === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        ${l.shadow && l.shadow !== 'none' ? `<label class="small">Strength<input type="range" min="5" max="90" data-r="shadowOpacity" value="${Math.round((l.shadowOpacity ?? (l.shadow === 'hard' ? .32 : .42)) * 100)}"></label>` : ''}
        ${!l.cutout ? `<button class="btn small" id="pcut" style="margin-top:10px">✂️ Remove background</button>` : ''}
        ${!l.cutout ? `<label class="small">Corner radius<input type="range" min="0" max="${Math.round(Math.min(l.w, l.h) / 2)}" data-r="radius" value="${l.radius || 0}"></label>` : ''}
        <div class="row" style="margin-top:8px"><button class="btn small" id="pflip">⇋ Flip</button><button class="btn small" id="prep">Replace</button></div>`;
    }
    if (l.type === 'shape') h += `<h4>Fill</h4><div class="sw">${['#111111', '#ffffff', '#e8174f', '#ffd400', '#d4ff3a', '#4b2bd9', '#0f9d8a', '#ff5a36', '#f4ede4', '#1d4ed8', '#8a5a3b'].map(c => `<button style="background:${c}" data-fill="${c}" class="${l.fill === c ? 'on' : ''}" aria-label="${c}"></button>`).join('')}<button class="pick" aria-label="Pick"><input type="color" data-k="fill" value="${l.fill || '#111111'}"></button></div>
      ${l.shape === 'rect' ? `<label class="small">Corner radius<input type="range" min="0" max="${Math.round(Math.min(l.w, l.h) / 2)}" data-r="radius" value="${l.radius || 0}"></label>` : ''}`;
    h += `<h4>Position</h4><div class="fld">${num('x', l.x, 'X')}${num('y', l.y, 'Y')}${l.type !== 'text' ? num('w', l.w, 'Width') + num('h', l.h, 'Height') : ''}</div>
      <div class="row" style="margin-top:8px"><button class="btn small" id="pch" title="Center horizontally">↔ Center</button><button class="btn small" id="pcv" title="Center vertically">↕ Middle</button></div>
      <label class="small">Rotation<input type="range" min="-180" max="180" data-r="rot" value="${l.rot || 0}"></label>
      <label class="small">Opacity<input type="range" min="5" max="100" data-r="opacity" value="${Math.round((l.opacity ?? 1) * 100)}"></label>
      <h4>Arrange</h4><div class="row"><button class="btn small" data-ar="front">To front</button><button class="btn small" data-ar="1">Forward</button><button class="btn small" data-ar="-1">Backward</button><button class="btn small" data-ar="back">To back</button></div>
      <div class="row" style="margin-top:12px"><button class="btn small" id="pdup">⧉ Duplicate</button><button class="btn small" id="pdel" style="color:var(--red)">🗑 Delete</button></div>`;
    P.innerHTML = h;
    const set = (fn) => change(fn);
    $$('[data-k]', P).forEach(i => { const k = i.dataset.k; i.onfocus = () => snap(); i.oninput = () => { const v = i.type === 'number' ? +i.value : i.value; if (i.type === 'number' && !isFinite(v)) return; l[k] = v; draw(); dirty(); }; i.onchange = () => { draw(); props(); }; });
    if ($('#ptext')) { $('#ptext').onfocus = () => snap(); $('#ptext').oninput = e => { l.text = e.target.value || ' '; draw(); dirty(); }; }
    $$('[data-r]', P).forEach(i => { const k = i.dataset.r; i.onpointerdown = () => snap(); i.onkeydown = () => snap(); i.oninput = () => { l[k] = ['opacity', 'shadowOpacity'].includes(k) ? +i.value / 100 : +i.value; draw(); dirty(); }; });
    $$('[data-t]', P).forEach(i => i.onchange = () => set(() => { l[i.dataset.t] = i.checked; }));
    $$('[data-col]', P).forEach(b => b.onclick = () => { set(() => { l.color = b.dataset.col; }); });
    $$('[data-fill]', P).forEach(b => b.onclick = () => { set(() => { l.fill = b.dataset.fill; }); });
    $$('[data-tbg]', P).forEach(b => b.onclick = () => set(() => { l.bg = b.dataset.tbg || null; if (l.bg && l.color === l.bg) l.color = l.bg === '#111111' ? '#ffffff' : '#111111'; }));
    $$('[data-tst]', P).forEach(b => b.onclick = () => set(() => { l.stroke = b.dataset.tst || null; l.strokeW = l.strokeW || .06; }));
    $$('[data-al]', P).forEach(b => b.onclick = () => set(() => { l.align = b.dataset.al; }));
    $$('[data-sh]', P).forEach(b => b.onclick = () => set(() => { l.shadow = b.dataset.sh; delete l.shadowOpacity; }));
    $$('[data-ar]', P).forEach(b => b.onclick = () => arrange(isNaN(+b.dataset.ar) ? b.dataset.ar : +b.dataset.ar));
    $('#pch').onclick = () => set(() => { l.x = E.doc.w / 2; }); $('#pcv').onclick = () => set(() => { l.y = E.doc.h / 2; });
    $('#pdup').onclick = duplicate; $('#pdel').onclick = remove;
    if ($('#pflip')) $('#pflip').onclick = () => set(() => { l.flipX = !l.flipX; });
    if ($('#prep')) $('#prep').onclick = async () => { const f = await pickFile(); if (!f) return; busy(l.cutout ? 'Removing background…' : 'Uploading…'); try { let src, w, h; if (l.cutout) { const r = await cutoutFile(f); src = r.product.src; w = r.product.w; h = r.product.h; } else { const u = await uploadBlob(f), im = await AS.load(u.url); src = u.url; w = im.naturalWidth; h = im.naturalHeight; }
      await AS.load(src); set(() => { const k = Math.min(l.w / w, l.h / h); l.src = src; l.w = w * k; l.h = h * k; }); } catch (e) { toast(e.message); } busy(); };
    if ($('#pcut')) $('#pcut').onclick = async () => { busy('Removing background…'); try { const res = await fetch(l.src), b = await res.blob(), r = await cutoutFile(new File([b], 'photo.' + (b.type.split('/')[1] || 'png'), { type: b.type })); await AS.load(r.product.src);
      set(() => { const k = Math.min(l.w / r.product.w, l.h / r.product.h); l.src = r.product.src; l.w = r.product.w * k; l.h = r.product.h * k; l.cutout = true; l.role = 'product'; l.radius = 0; }); } catch (e) { e.needLogin ? needLogin(e.message) : toast(e.message); } busy(); };
  }

  // ---------- resize & export ----------
  function resizeDialog() {
    sizePicker(async s => {
      const bgImg = E.doc.bg && E.doc.bg.type === 'image', ratio = s.w / s.h, cur = E.doc.w / E.doc.h;
      const doIt = () => change(() => window.resizeDoc(E.doc, s.w, s.h));
      if (bgImg && Math.abs(ratio - cur) > .02) {
        modal(`<h3>Resize to ${esc(s.name)}</h3><p class="dim">Your background is a photo. How should we fill the new shape?</p><div class="row"><button class="btn" id="rz1">Crop to fit</button><button class="btn go" id="rz2">✨ AI Expand <span class="credit">1 credit</span></button></div>`);
        $('#rz1').onclick = () => { closeModal(); doIt(); toast(`Resized to ${s.w}×${s.h}`); };
        $('#rz2').onclick = async () => { closeModal(); if (needLogin('AI Expand needs a free account.')) return; const ar = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9'].map(a => [a, a.split(':')[0] / a.split(':')[1]]).sort((a, b) => Math.abs(a[1] - ratio) - Math.abs(b[1] - ratio))[0][0];
          busy('Expanding with AI…'); try { const blob = await AS.exportBlob(E.doc, { type: 'image/png' }), up = await uploadBlob(blob), j = await api('ai/expand', { body: { image: up.id, aspect: ar } }); me.credits = j.credits; who(); const im = await AS.load(j.images[0].url);
            change(() => { E.doc = { w: s.w, h: s.h, bg: { type: 'image', src: j.images[0].url }, layers: [] }; }); toast(`Expanded to ${s.name}`); } catch (e) { e.needCredits ? creditsModal(1) : toast(e.message, 4000); } busy(); };
      } else { doIt(); toast(`Resized to ${s.w}×${s.h}`); }
    }, 'Resize design');
  }
  function exportDialog() {
    E.sel = null; draw(); const hd = me && me.hd, fmt = E.lastFmt || ((E.doc.bg || {}).type === 'transparent' ? 'image/png' : 'image/jpeg');
    modal(`<h3>Export</h3><div class="seg" id="xf">${[['image/png', 'PNG'], ['image/jpeg', 'JPG'], ['image/webp', 'WebP']].map(([v, n]) => `<button data-f="${v}" class="${fmt === v ? 'on' : ''}">${n}</button>`).join('')}</div>
      <p class="hint">${hd ? `Full size: ${E.doc.w} × ${E.doc.h} px.` : `Free plan: up to 1280 px with a small AdSmith badge. <a href="/plans" data-nav id="xup">Upgrade for full size</a>.`}</p>
      <div class="row" style="margin:14px 0"><button class="btn go" id="xd">⬇ Download</button><button class="btn" id="xc">Copy image</button>${navigator.share ? '<button class="btn" id="xs">Share</button>' : ''}</div>
      <h4 style="margin:16px 0 6px">Export for many channels at once</h4><p class="hint">One ZIP with your design resized for each:</p><div class="chips" id="xm">${AS.SIZES.slice(0, 12).map(s => `<button class="chip" data-m="${s.k}">${s.name}</button>`).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn small" id="xz" disabled>⬇ Download ZIP</button></div>`, true);
    let f = fmt; const sel = new Set();
    $$('#xf [data-f]').forEach(b => b.onclick = () => { f = b.dataset.f; E.lastFmt = f; $$('#xf [data-f]').forEach(x => x.classList.toggle('on', x === b)); });
    if ($('#xup')) $('#xup').onclick = e => { e.preventDefault(); closeModal(); go('/plans'); };
    const make = (doc = E.doc, type = f) => AS.exportBlob(doc, { type, max: hd ? 0 : 1280, watermark: !hd });
    const fname = ext => (E.name || 'design').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) + '.' + ext;
    const ext = t => ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[t]);
    $('#xd').onclick = async () => { const b = await make(); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fname(ext(b.type)); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Downloaded'); };
    $('#xc').onclick = async () => { try { const b = await make(E.doc, 'image/png'); await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); toast('Copied to clipboard'); } catch (_) { toast('Your browser can\'t copy images. Use Download.'); } };
    if ($('#xs')) $('#xs').onclick = async () => { const b = await make(); try { await navigator.share({ files: [new File([b], fname(ext(b.type)), { type: b.type })], title: E.name }); } catch (_) {} };
    $$('#xm [data-m]').forEach(b => b.onclick = () => { b.classList.toggle('on'); b.classList.contains('on') ? sel.add(b.dataset.m) : sel.delete(b.dataset.m); $('#xz').disabled = !sel.size; });
    $('#xz').onclick = async () => { $('#xz').disabled = true; $('#xz').textContent = 'Making ZIP…'; const files = [];
      for (const k of sel) { const s = AS.SIZES.find(x => x.k === k), d = window.resizeDoc(clone(E.doc), s.w, s.h); const b = await make(d); files.push({ name: `${k}-${s.w}x${s.h}.${ext(b.type)}`, blob: b }); }
      const z = await AS.zip(files), a = document.createElement('a'); a.href = URL.createObjectURL(z); a.download = fname('zip'); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('#xz').textContent = '⬇ Download ZIP'; $('#xz').disabled = false; };
  }
})();
