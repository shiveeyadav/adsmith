// AdSmith design engine: a design is { w, h, bg, layers }. render() draws it on any canvas at any scale,
// so the editor, thumbnails, exports and batch mode all produce the same picture.
(function () {
  const A = window.AS = {};
  const imgs = new Map();
  A.load = src => { if (!src) return Promise.resolve(null); if (imgs.has(src)) return imgs.get(src).p;
    const im = new Image(); im.crossOrigin = 'anonymous'; const e = { im, ok: false };
    e.p = new Promise(res => { im.onload = () => { e.ok = true; res(im); }; im.onerror = () => res(null); }); im.src = src; imgs.set(src, e); return e.p; };
  A.ready = src => { const e = imgs.get(src); return e && e.ok ? e.im : null; };
  A.preload = doc => Promise.all([doc.bg && doc.bg.src, ...doc.layers.filter(l => l.type === 'image').map(l => l.src)].filter(Boolean).map(A.load));
  A.uid = () => Math.random().toString(36).slice(2, 9);

  // ---------- sizes (marketplaces and social) ----------
  A.SIZES = [
    { k: 'amazon', name: 'Amazon', w: 2000, h: 2000, g: 'Marketplaces' }, { k: 'shopify', name: 'Shopify', w: 2048, h: 2048, g: 'Marketplaces' },
    { k: 'etsy', name: 'Etsy', w: 2700, h: 2025, g: 'Marketplaces' }, { k: 'ebay', name: 'eBay', w: 1600, h: 1600, g: 'Marketplaces' },
    { k: 'walmart', name: 'Walmart', w: 2200, h: 2200, g: 'Marketplaces' }, { k: 'depop', name: 'Depop / Vinted', w: 1280, h: 1280, g: 'Marketplaces' },
    { k: 'poshmark', name: 'Poshmark', w: 1600, h: 1600, g: 'Marketplaces' }, { k: 'whatsapp', name: 'WhatsApp catalog', w: 1080, h: 1080, g: 'Marketplaces' },
    { k: 'igpost', name: 'Instagram post', w: 1080, h: 1080, g: 'Social' }, { k: 'igport', name: 'Instagram portrait', w: 1080, h: 1350, g: 'Social' },
    { k: 'story', name: 'Story / Reel / TikTok', w: 1080, h: 1920, g: 'Social' }, { k: 'fbpost', name: 'Facebook post', w: 1200, h: 630, g: 'Social' },
    { k: 'fbad', name: 'Facebook ad', w: 1080, h: 1080, g: 'Social' }, { k: 'pin', name: 'Pinterest pin', w: 1000, h: 1500, g: 'Social' },
    { k: 'yt', name: 'YouTube thumbnail', w: 1280, h: 720, g: 'Social' }, { k: 'x', name: 'X post', w: 1600, h: 900, g: 'Social' },
    { k: 'banner', name: 'Store banner', w: 1920, h: 800, g: 'Other' }, { k: 'a4', name: 'Flyer (A4)', w: 2480, h: 3508, g: 'Other' },
  ];

  // ---------- AI background styles (prompts for Bria Product Shot) ----------
  A.SCENES = [
    { k: 'studio', name: 'Studio', p: 'clean professional photo studio, soft white seamless backdrop, soft diffused lighting', c: ['#f4f4f6', '#dcdce4'] },
    { k: 'marble', name: 'Marble', p: 'on a white marble countertop, bright minimal interior, soft daylight', c: ['#f1eee9', '#cfc8bd'] },
    { k: 'wood', name: 'Wooden table', p: 'on a warm oak wooden table, cozy interior, blurred background, natural window light', c: ['#c99a6b', '#7a5233'] },
    { k: 'kitchen', name: 'Kitchen', p: 'on a modern kitchen counter, plants and utensils softly blurred in the background, morning light', c: ['#e9e2d4', '#9fae8e'] },
    { k: 'bath', name: 'Bathroom', p: 'on a bathroom shelf with towels and eucalyptus, spa mood, soft light', c: ['#e8eef0', '#a9c3c6'] },
    { k: 'podium', name: 'Pastel podium', p: 'on a pastel pink cylinder podium, pastel geometric shapes, studio product photography', c: ['#f8d6df', '#c7b9f2'] },
    { k: 'beach', name: 'Beach', p: 'on light sand at a sunny beach, turquoise sea and sky softly blurred behind', c: ['#f3dfb2', '#59b8d4'] },
    { k: 'nature', name: 'Nature', p: 'on mossy stones in a lush green forest, sunlight through leaves, shallow depth of field', c: ['#6f8f4e', '#2e4a2a'] },
    { k: 'concrete', name: 'Concrete', p: 'on raw grey concrete, minimal urban style, hard shadows, editorial', c: ['#b9b9b5', '#6f6f6b'] },
    { k: 'luxury', name: 'Luxury dark', p: 'on black velvet with gold accents, dramatic low-key lighting, luxury advertising', c: ['#2a2420', '#8a6a2e'] },
    { k: 'lab', name: 'Laboratory', p: 'on a clean white laboratory bench, glassware and microscope softly blurred behind, bright clinical light', c: ['#eef4f7', '#9bb6c6'] },
    { k: 'cafe', name: 'Café', p: 'on a cafe table next to a latte, warm bokeh lights in the background', c: ['#d8b48c', '#5b3a26'] },
    { k: 'flowers', name: 'Flowers', p: 'surrounded by fresh spring flowers and petals, soft pastel light, romantic', c: ['#f6d4e3', '#f1b56f'] },
    { k: 'xmas', name: 'Christmas', p: 'christmas setting with fir branches, warm fairy lights and wrapped gifts, cozy', c: ['#2e5a3a', '#b8323a'] },
    { k: 'water', name: 'Water splash', p: 'with fresh water splashes and droplets, light blue background, refreshing commercial shot', c: ['#cfeafb', '#4aa8e0'] },
    { k: 'desk', name: 'Office desk', p: 'on a tidy modern desk with a laptop and notebook softly blurred, daylight', c: ['#e7e3dc', '#8c8a86'] },
  ];
  A.COLORS = ['#ffffff', '#000000', '#f4f4f6', '#e9e4dc', '#fde8e4', '#ffe9b8', '#e3f4d7', '#d8ecff', '#e8defe', '#ffd400', '#ff5a36', '#e8174f', '#7b2cbf', '#1d4ed8', '#0f9d8a', '#14532d', '#1f2937', '#8a5a3b'];
  A.GRADIENTS = [['#ffffff', '#e8e8ee'], ['#fdfbfb', '#ebedee'], ['#fbc2eb', '#a6c1ee'], ['#ffecd2', '#fcb69f'], ['#a1c4fd', '#c2e9fb'], ['#d4fc79', '#96e6a1'], ['#f6d365', '#fda085'], ['#30cfd0', '#330867'], ['#0f0c29', '#302b63'], ['#232526', '#414345'], ['#ff9a9e', '#fad0c4'], ['#e0c3fc', '#8ec5fc']];
  A.FONTS = ['Inter', 'Poppins', 'Montserrat', 'Playfair Display', 'Bebas Neue', 'DM Serif Display', 'Space Grotesk', 'Caveat'];

  // ---------- helpers ----------
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  A.canvas = cv;
  const sil = new Map();
  function silhouette(im) { // black copy of the product's shape
    if (sil.has(im)) return sil.get(im); const c = cv(im.naturalWidth, im.naturalHeight), x = c.getContext('2d');
    x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); sil.set(im, c); return c;
  }
  const blurCache = new Map();
  function blurred(src, w, h, blur) { // blurred copy at a given size (shadowBlur trick works in every browser)
    const key = (src.__k || (src.__k = A.uid())) + '|' + Math.round(w) + '|' + Math.round(h) + '|' + Math.round(blur);
    if (blurCache.has(key)) return blurCache.get(key); if (blurCache.size > 120) blurCache.clear();
    const pad = Math.ceil(blur * 2.5) + 2, c = cv(w + pad * 2, h + pad * 2), x = c.getContext('2d'), OFF = 20000;
    x.shadowColor = '#000'; x.shadowBlur = blur; x.shadowOffsetX = OFF; x.drawImage(src, pad - OFF, pad, w, h);
    const out = { c, pad }; blurCache.set(key, out); return out;
  }
  function textLines(l) { return String(l.upper ? String(l.text).toUpperCase() : l.text).split('\n'); }
  function fontOf(l, s = 1) { return `${l.italic ? 'italic ' : ''}${l.weight || 700} ${l.size * s}px "${l.font || 'Inter'}", system-ui, sans-serif`; }
  A.measure = function (l) { // text layers get their box from the text
    if (l.type !== 'text') return; const c = A._m || (A._m = cv(4, 4).getContext('2d')); c.font = fontOf(l);
    const lines = textLines(l), ls = (l.letter || 0) * l.size; let w = 0; lines.forEach(t => { w = Math.max(w, c.measureText(t).width + ls * Math.max(0, t.length - 1)); });
    const pad = l.bg ? (l.pad ?? .35) * l.size : 0; l.w = w + pad * 2; l.h = lines.length * l.size * (l.lineH || 1.15) + pad * 2;
  };
  function roundRect(x, X, y, w, h, r) { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(X + r, y); x.arcTo(X + w, y, X + w, y + h, r); x.arcTo(X + w, y + h, X, y + h, r); x.arcTo(X, y + h, X, y, r); x.arcTo(X, y, X + w, y, r); x.closePath(); }

  // ---------- drawing ----------
  function drawBg(x, doc, s, opt) {
    const W = doc.w * s, H = doc.h * s, bg = doc.bg || { type: 'transparent' };
    if (bg.type === 'transparent' || (bg.type === 'image' && !A.ready(bg.src))) {
      if (opt.checker !== false) { const q = Math.max(6, 12 * (opt.dpr || 1)); for (let i = 0; i * q < W; i++) for (let j = 0; j * q < H; j++) { x.fillStyle = (i + j) % 2 ? '#e9e9ee' : '#ffffff'; x.fillRect(i * q, j * q, q, q); } }
      if (bg.type === 'transparent') return;
    }
    if (bg.type === 'color') { x.fillStyle = bg.color || '#fff'; x.fillRect(0, 0, W, H); }
    else if (bg.type === 'gradient') { const a = (bg.angle ?? 160) * Math.PI / 180, cx = W / 2, cy = H / 2, r = Math.hypot(W, H) / 2; const g = x.createLinearGradient(cx - Math.sin(a) * r, cy + Math.cos(a) * r, cx + Math.sin(a) * r, cy - Math.cos(a) * r); g.addColorStop(0, bg.colors[0]); g.addColorStop(1, bg.colors[1]); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    else if (bg.type === 'image') { const im = A.ready(bg.src); if (!im) return; const k = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
      if (bg.blur) { x.save(); x.filter = `blur(${bg.blur * s}px)`; x.drawImage(im, (W - w) / 2 - 2, (H - h) / 2 - 2, w + 4, h + 4); x.restore(); } else x.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); }
  }
  function drawShadow(x, l, im, s) {
    const w = l.w * s, h = l.h * s, a = l.shadowOpacity ?? (l.shadow === 'hard' ? .32 : .42), S = silhouette(im);
    if (l.shadow === 'soft') { // soft contact shadow on the ground under the product
      const gh = Math.max(4, h * .14), b = blurred(S, w * 1.02, gh, Math.max(2, h * .035));
      x.globalAlpha = a; x.drawImage(b.c, -w * .51 - b.pad, h / 2 - gh * .62 - b.pad); x.globalAlpha = a * .7;
      const e = blurred(S, w * .82, Math.max(3, h * .04), Math.max(2, h * .018)); x.drawImage(e.c, -w * .41 - e.pad, h / 2 - h * .03 - e.pad);
    } else if (l.shadow === 'hard') { // cast shadow falling back to the right, like sun light
      const b = blurred(S, w, h, Math.max(1, h * .008)); x.save(); x.translate(0, h / 2); x.transform(1, 0, -.75, .45, 0, 0); x.globalAlpha = a; x.drawImage(b.c, -w / 2 - b.pad, -h - b.pad); x.restore();
    } else if (l.shadow === 'floating') { // product floats above a blurred ellipse
      x.save(); x.globalAlpha = a * .9; const ew = w * .62, eh = Math.max(4, h * .07), c = cv(ew + eh * 4, eh * 5), cx = c.getContext('2d'); cx.shadowColor = '#000'; cx.shadowBlur = eh * 1.2; cx.shadowOffsetX = 20000; cx.beginPath(); cx.ellipse(c.width / 2 - 20000, c.height / 2, ew / 2, eh / 2, 0, 0, Math.PI * 2); cx.fill();
      x.drawImage(c, -c.width / 2, h / 2 + h * .07 - c.height / 2); x.restore();
    } else if (l.shadow === 'reflection') { // mirrored copy fading out under the product
      const c = cv(w, h * .5), cx = c.getContext('2d'); cx.translate(0, h); cx.scale(1, -1); cx.drawImage(im, 0, 0, w, h); cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'destination-in';
      const g = cx.createLinearGradient(0, 0, 0, h * .5); g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = g; cx.fillRect(0, 0, w, h * .5);
      x.drawImage(c, -w / 2, h / 2 + 1);
    }
  }
  function drawLayer(x, l, s) {
    if (l.hidden) return; x.save(); x.translate(l.x * s, l.y * s); if (l.rot) x.rotate(l.rot * Math.PI / 180); x.globalAlpha = l.opacity ?? 1;
    if (l.type === 'image') { const im = A.ready(l.src); const w = l.w * s, h = l.h * s;
      if (!im) { x.fillStyle = 'rgba(120,110,160,.15)'; x.fillRect(-w / 2, -h / 2, w, h); x.restore(); return; }
      if (l.flipX) x.scale(-1, 1);
      if (l.shadow && l.shadow !== 'none') { x.save(); drawShadow(x, l, im, s); x.restore(); x.globalAlpha = l.opacity ?? 1; }
      if (l.radius) { x.save(); roundRect(x, -w / 2, -h / 2, w, h, l.radius * s); x.clip(); x.drawImage(im, -w / 2, -h / 2, w, h); x.restore(); } else x.drawImage(im, -w / 2, -h / 2, w, h);
    } else if (l.type === 'shape') { const w = l.w * s, h = l.h * s; x.fillStyle = l.fill || '#000';
      if (l.shape === 'ellipse') { x.beginPath(); x.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); x.fill(); }
      else if (l.shape === 'burst') { const n = 16, R = Math.min(w, h) / 2; x.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? R * .82 : R, a = i * Math.PI / n; x.lineTo(Math.cos(a) * r * w / Math.min(w, h), Math.sin(a) * r * h / Math.min(w, h)); } x.closePath(); x.fill(); }
      else { roundRect(x, -w / 2, -h / 2, w, h, (l.radius || 0) * s); x.fill(); }
      if (l.stroke) { x.lineWidth = (l.strokeW || 4) * s; x.strokeStyle = l.stroke; x.stroke(); }
    } else if (l.type === 'text') { A.measure(l); const w = l.w * s, h = l.h * s, lines = textLines(l), lh = l.size * (l.lineH || 1.15) * s, pad = l.bg ? (l.pad ?? .35) * l.size * s : 0;
      if (l.bg) { x.fillStyle = l.bg; roundRect(x, -w / 2, -h / 2, w, h, (l.radius ?? .25) * l.size * s); x.fill(); }
      x.font = fontOf(l, s); x.textBaseline = 'middle'; x.fillStyle = l.color || '#111'; const ls = (l.letter || 0) * l.size * s;
      if ('letterSpacing' in x) x.letterSpacing = ls + 'px';
      lines.forEach((t, i) => { const y = -h / 2 + pad + lh * (i + .5) + l.size * s * .04; const tw = x.measureText(t).width;
        const X = l.align === 'left' ? -w / 2 + pad : l.align === 'right' ? w / 2 - pad - tw : -tw / 2;
        if (l.shadowText) { x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = l.size * s * .12; x.shadowOffsetY = l.size * s * .05; x.fillText(t, X, y); x.restore(); }
        if (l.stroke) { x.lineJoin = 'round'; x.lineWidth = (l.strokeW || .08) * l.size * s; x.strokeStyle = l.stroke; x.strokeText(t, X, y); }
        x.fillText(t, X, y); });
    }
    x.restore();
  }
  A.render = function (x, doc, s, opt = {}) {
    x.save(); x.clearRect(0, 0, doc.w * s, doc.h * s); x.beginPath(); x.rect(0, 0, doc.w * s, doc.h * s); x.clip();
    drawBg(x, doc, s, opt); for (const l of doc.layers) if (!opt.only || opt.only(l)) drawLayer(x, l, s);
    if (opt.watermark) { const f = Math.max(14, doc.w * s * .022); x.font = `700 ${f}px Inter, system-ui, sans-serif`; const t = '✦ Made with AdSmith', tw = x.measureText(t).width, p = f * .6;
      x.globalAlpha = .82; x.fillStyle = '#fff'; roundRect(x, doc.w * s - tw - p * 3, doc.h * s - f - p * 3, tw + p * 2, f + p * 1.6, f * .5); x.fill(); x.globalAlpha = 1; x.fillStyle = '#4b2bd9'; x.textBaseline = 'middle'; x.fillText(t, doc.w * s - tw - p * 2, doc.h * s - p * 2.2 - f / 2); }
    x.restore();
  };
  // full-size picture of a design (optionally limited to a longest side), as a Blob
  A.exportBlob = async function (doc, { type = 'image/png', quality = .92, max = 0, watermark = false, only } = {}) {
    await A.preload(doc); if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const s = max ? Math.min(1, max / Math.max(doc.w, doc.h)) : 1, c = cv(doc.w * s, doc.h * s), x = c.getContext('2d');
    if (type === 'image/jpeg' && (!doc.bg || doc.bg.type === 'transparent')) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); A.render(x, { ...doc, bg: { type: 'color', color: '#fff' } }, s, { checker: false, watermark, only }); }
    else A.render(x, doc, s, { checker: false, watermark, only });
    return new Promise(r => c.toBlob(r, type, quality));
  };

  // ---------- cutouts: crop the empty transparent edges so the product's box is tight ----------
  A.trim = async function (src) {
    const im = await A.load(src); if (!im) throw new Error('Could not open the image');
    const w = im.naturalWidth, h = im.naturalHeight, c = cv(w, h), x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y += 1) for (let X = 0; X < w; X += 1) if (d[(y * w + X) * 4 + 3] > 12) { if (X < x0) x0 = X; if (X > x1) x1 = X; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return { blob: null, w, h, empty: true };
    const opaque = x1 - x0 > w * .97 && y1 - y0 > h * .97 && d[3] > 250; // nothing was removed (e.g. demo mode)
    const o = cv(x1 - x0 + 1, y1 - y0 + 1); o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return { blob: await new Promise(r => o.toBlob(r, 'image/png')), w: o.width, h: o.height, opaque, x0, y0, cw: w, ch: h };
  };

  // ---------- templates (each takes the product and returns a full design) ----------
  const T = (o) => o;
  const prod = (p, W, H, fill = .78, cx = .5, cy = .5, shadow = 'soft') => { const k = Math.min(W * fill / p.w, H * fill / p.h); return { id: A.uid(), type: 'image', role: 'product', src: p.src, w: p.w * k, h: p.h * k, x: W * cx, y: H * cy, rot: 0, shadow, cutout: true }; };
  const txt = (text, o) => ({ id: A.uid(), type: 'text', text, font: 'Inter', weight: 800, size: 80, color: '#111', align: 'center', rot: 0, ...o });
  A.TEMPLATES = [
    T({ k: 'amazon', name: 'Amazon white', tag: 'Marketplace', make: p => ({ w: 2000, h: 2000, bg: { type: 'color', color: '#ffffff' }, layers: [prod(p, 2000, 2000, .85, .5, .5, 'soft')] }) }),
    T({ k: 'studio', name: 'Studio grey', tag: 'Marketplace', make: p => ({ w: 2048, h: 2048, bg: { type: 'gradient', colors: ['#fdfdfd', '#e4e4ea'], angle: 180 }, layers: [prod(p, 2048, 2048, .74, .5, .52, 'soft')] }) }),
    T({ k: 'etsy', name: 'Etsy warm', tag: 'Marketplace', make: p => ({ w: 2700, h: 2025, bg: { type: 'gradient', colors: ['#f7efe5', '#e6d3bd'], angle: 170 }, layers: [prod(p, 2700, 2025, .72, .5, .53, 'hard')] }) }),
    T({ k: 'float', name: 'Floating', tag: 'Marketplace', make: p => ({ w: 1600, h: 1600, bg: { type: 'gradient', colors: ['#e0c3fc', '#8ec5fc'], angle: 150 }, layers: [prod(p, 1600, 1600, .62, .5, .46, 'floating')] }) }),
    T({ k: 'sale', name: 'Sale post', tag: 'Social', make: p => ({ w: 1080, h: 1080, bg: { type: 'color', color: '#ffd400' }, layers: [
      { id: A.uid(), type: 'shape', shape: 'ellipse', fill: '#ffffff', x: 540, y: 600, w: 760, h: 760, rot: 0, opacity: .55 }, prod(p, 1080, 1080, .6, .5, .6, 'soft'),
      txt('SALE', { font: 'Bebas Neue', weight: 400, size: 210, color: '#111', x: 540, y: 160, letter: .02 }), { id: A.uid(), type: 'shape', shape: 'burst', fill: '#e8174f', x: 880, y: 330, w: 250, h: 250, rot: 0 },
      txt('-30%', { font: 'Bebas Neue', weight: 400, size: 96, color: '#fff', x: 880, y: 334, rot: -12 })] }) }),
    T({ k: 'new', name: 'New arrival story', tag: 'Social', make: p => ({ w: 1080, h: 1920, bg: { type: 'gradient', colors: ['#fbc2eb', '#a6c1ee'], angle: 200 }, layers: [
      txt('NEW\nARRIVAL', { font: 'Bebas Neue', weight: 400, size: 230, color: '#ffffff', x: 540, y: 330, lineH: .9, shadowText: true }), prod(p, 1080, 1920, .66, .5, .58, 'floating'),
      txt('Shop now →', { font: 'Poppins', weight: 600, size: 54, color: '#111', bg: '#ffffff', x: 540, y: 1700, pad: .55, radius: .9 })] }) }),
    T({ k: 'ad', name: 'Facebook ad', tag: 'Social', make: p => ({ w: 1200, h: 630, bg: { type: 'gradient', colors: ['#0f0c29', '#302b63'], angle: 120 }, layers: [
      prod(p, 1200, 630, .78, .72, .52, 'soft'), txt('Your headline\nhere', { font: 'Poppins', weight: 700, size: 70, color: '#fff', align: 'left', x: 300, y: 250, lineH: 1.05 }),
      txt('Free shipping', { font: 'Poppins', weight: 600, size: 32, color: '#0f0c29', bg: '#d4ff3a', x: 230, y: 450, pad: .5, radius: .8 })] }) }),
    T({ k: 'luxury', name: 'Luxury black', tag: 'Social', make: p => ({ w: 1080, h: 1350, bg: { type: 'gradient', colors: ['#232526', '#000000'], angle: 180 }, layers: [
      prod(p, 1080, 1350, .66, .5, .5, 'reflection'), txt('L U X E', { font: 'Playfair Display', weight: 600, size: 64, color: '#d9b56a', x: 540, y: 120, letter: .2 })] }) }),
    T({ k: 'pin', name: 'Pinterest pin', tag: 'Social', make: p => ({ w: 1000, h: 1500, bg: { type: 'color', color: '#f4ede4' }, layers: [
      { id: A.uid(), type: 'shape', shape: 'rect', fill: '#e8d5c0', x: 500, y: 820, w: 820, h: 980, rot: 0, radius: 400 }, prod(p, 1000, 1500, .62, .5, .58, 'soft'),
      txt('Made for you', { font: 'DM Serif Display', weight: 400, size: 96, color: '#3b2a1e', x: 500, y: 170 })] }) }),
    T({ k: 'banner', name: 'Store banner', tag: 'Other', make: p => ({ w: 1920, h: 800, bg: { type: 'gradient', colors: ['#d4fc79', '#96e6a1'], angle: 100 }, layers: [
      prod(p, 1920, 800, .86, .74, .52, 'hard'), txt('Summer\ncollection', { font: 'DM Serif Display', weight: 400, size: 120, color: '#14301a', align: 'left', x: 460, y: 330, lineH: 1 }),
      txt('SHOP NOW', { font: 'Inter', weight: 800, size: 34, color: '#fff', bg: '#14301a', x: 300, y: 590, pad: .6, radius: .3, letter: .08 })] }) }),
    T({ k: 'yt', name: 'YouTube thumbnail', tag: 'Social', make: p => ({ w: 1280, h: 720, bg: { type: 'color', color: '#ff5a36' }, layers: [
      prod(p, 1280, 720, .9, .7, .52, 'soft'), txt('WORTH\nIT?', { font: 'Bebas Neue', weight: 400, size: 200, color: '#fff', align: 'left', x: 300, y: 360, lineH: .88, stroke: '#111', strokeW: .06 })] }) }),
    T({ k: 'blackfriday', name: 'Black Friday', tag: 'Social', make: p => ({ w: 1080, h: 1080, bg: { type: 'color', color: '#0b0b0b' }, layers: [
      prod(p, 1080, 1080, .58, .5, .58, 'reflection'), txt('BLACK FRIDAY', { font: 'Bebas Neue', weight: 400, size: 150, color: '#ffffff', x: 540, y: 140, letter: .03 }),
      txt('UP TO 50% OFF', { font: 'Inter', weight: 800, size: 46, color: '#0b0b0b', bg: '#d4ff3a', x: 540, y: 950, pad: .5, radius: .2, letter: .05 })] }) }),
  ];
  // badges and shapes for the Elements tab
  A.ELEMENTS = [
    { name: 'Sale badge', make: () => [{ type: 'shape', shape: 'burst', fill: '#e8174f', w: 260, h: 260 }, { type: 'text', text: 'SALE', font: 'Bebas Neue', weight: 400, size: 90, color: '#fff' }] },
    { name: '-20%', make: () => [{ type: 'text', text: '-20%', font: 'Inter', weight: 900, size: 80, color: '#fff', bg: '#e8174f', pad: .4, radius: .3 }] },
    { name: 'NEW', make: () => [{ type: 'text', text: 'NEW', font: 'Inter', weight: 900, size: 64, color: '#111', bg: '#d4ff3a', pad: .45, radius: .9, letter: .08 }] },
    { name: 'Best seller', make: () => [{ type: 'text', text: '★ Best seller', font: 'Poppins', weight: 700, size: 52, color: '#fff', bg: '#111', pad: .5, radius: .9 }] },
    { name: 'Free shipping', make: () => [{ type: 'text', text: 'Free shipping', font: 'Poppins', weight: 600, size: 48, color: '#111', bg: '#ffd400', pad: .5, radius: .3 }] },
    { name: 'Price tag', make: () => [{ type: 'text', text: '$29.99', font: 'Poppins', weight: 800, size: 84, color: '#111', bg: '#ffffff', pad: .4, radius: .35 }] },
    { name: 'Circle', make: () => [{ type: 'shape', shape: 'ellipse', fill: '#ffffff', w: 600, h: 600, opacity: .7 }] },
    { name: 'Rectangle', make: () => [{ type: 'shape', shape: 'rect', fill: '#111111', w: 600, h: 200, radius: 24 }] },
    { name: 'Burst', make: () => [{ type: 'shape', shape: 'burst', fill: '#ffd400', w: 300, h: 300 }] },
    { name: 'Line', make: () => [{ type: 'shape', shape: 'rect', fill: '#111111', w: 500, h: 8 }] },
  ];

  // ---------- ZIP (store) so batch results download as one file ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  A.zip = async function (files) { // [{ name, blob }]
    const enc = new TextEncoder(), parts = [], central = []; let off = 0;
    for (const f of files) {
      const data = new Uint8Array(await f.blob.arrayBuffer()), name = enc.encode(f.name), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(h.buffer, name, data);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(c.buffer, name); off += 30 + name.length + data.length;
    }
    const csize = central.reduce((n, b) => n + (b.byteLength ?? b.length), 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, e.buffer], { type: 'application/zip' });
  };
})();
