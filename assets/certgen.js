/* مولّد شهادات مركز الربى: يدمج بيانات الشهادة في القالب (صورة الإطار) ويخرج صورة أو PDF.
   يُستخدم في الموقع (صفحة التحقق) وفي لوحة التحكم (المعاينة وضبط القوالب). */
(function () {
  const FL = { name: 'الاسم', program: 'البرنامج', desc: 'نبذة البرنامج', info: 'المدة / التفاصيل', date: 'التاريخ', trainer: 'اسم المدرب', code: 'رقم الشهادة', qr: 'رمز QR' };
  const F0 = {
    name: { x: 50, y: 48.6, s: 3.9, c: '#16362d', a: 'center', w: 62, b: 700, on: 1, p: '' },
    program: { x: 50, y: 65.2, s: 2.7, c: '#8a6d08', a: 'center', w: 70, b: 700, on: 1, p: '' },
    desc: { x: 50, y: 63, s: 1.25, c: '#3d4a37', a: 'center', w: 66, b: 500, on: 0, p: '', l: 2 },
    trainer: { x: 16, y: 85.5, s: 1.3, c: '#16362d', a: 'center', w: 20, b: 700, on: 0, p: '' },
    info: { x: 50, y: 71.9, s: 1.4, c: '#3d4a37', a: 'center', w: 74, b: 500, on: 1, p: '' },
    date: { x: 28.5, y: 80.4, s: 1.3, c: '#3d4a37', a: 'center', w: 22, b: 500, on: 1, p: 'تاريخ الإصدار: ' },
    code: { x: 28.5, y: 84.6, s: 1.3, c: '#16362d', a: 'center', w: 22, b: 700, on: 1, p: 'رقم التحقق: ' },
    qr: { x: 12.4, y: 81.6, s: 9.2, on: 1 },
  };
  // قالب المتدربين الافتراضي: إطار المركز (Certificate) بمربع QR أعلى اليمين وخانة المدرب أسفل اليسار
  const FCR = {
    name: { x: 50, y: 51.4, s: 3.3, w: 64 },
    program: { x: 50, y: 57.9, s: 1.95, w: 70 },
    desc: { x: 50, y: 63.2, s: 1.22, w: 64, on: 1, l: 2 },
    info: { x: 51.5, y: 70.4, s: 1.12, w: 34, a: 'left', p: 'المدة: ' },
    date: { x: 48.5, y: 70.4, s: 1.12, w: 24, a: 'right', b: 500, c: '#3d4a37', p: 'التاريخ: ' },
    trainer: { on: 1, x: 16.1, y: 85.4, s: 1.3, w: 19 },
    qr: { x: 88.374, y: 16.183, s: 8.33, pad: 4.5 },
    code: { x: 88.374, y: 24.3, s: 1.2, w: 8.75, fit: 1, a: 'center', b: 700, c: '#16362d', p: '' },
  };
  const DEF = { cr: { img: '/assets/cert/frame-cr.jpg?v=4', f: FCR }, tr: { img: '/assets/cert/frame-tr.jpg?v=4', f: {} } };
  const isTr = (c) => /^ARC-TR-/i.test((c && c.code) || '') || (c && c.meta && c.meta.k === 'tr');

  // القالب الفعلي لنوع الشهادة (cr متدربين، tr مدربين) بعد دمج الإعدادات المحفوظة مع الافتراضية
  function tpl(T, kind) {
    T = T && typeof T === 'object' ? T : {};
    const k = kind === 'tr' && T.trSame ? 'cr' : kind;
    const u = T[k] && typeof T[k] === 'object' ? T[k] : {};
    const d = DEF[k];
    const f = {};
    for (const n in F0) f[n] = Object.assign({}, F0[n], (d.f || {})[n], (u.f || {})[n]);
    return { img: u.img || d.img, f };
  }

  let fontP = null;
  function fonts() {
    if (fontP) return fontP;
    const base = '/assets/fonts/readex-pro-';
    const L = [];
    for (const w of [500, 700]) {
      L.push(new FontFace('CertReadex', `url(${base}arabic-${w}-normal.woff2?v=4)`, { weight: String(w), unicodeRange: 'U+0600-06FF,U+0750-077F,U+FB50-FDFF,U+FE70-FEFF,U+200C-200F' }));
      L.push(new FontFace('CertReadex', `url(${base}latin-${w}-normal.woff2?v=4)`, { weight: String(w), unicodeRange: 'U+0000-024F,U+2000-206F' }));
    }
    fontP = Promise.all(L.map((f) => f.load().then((x) => { document.fonts.add(x); }).catch(() => {})));
    return fontP;
  }
  let qrP = null;
  function qrLib() {
    if (window.qrcode) return Promise.resolve();
    if (!qrP) qrP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/assets/qrcode.js?v=4'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    return qrP;
  }
  function loadImg(src) {
    return new Promise((ok, no) => {
      const im = new Image();
      if (!/^(\/|data:|blob:)/.test(src) && new URL(src, location.href).origin !== location.origin) im.crossOrigin = 'anonymous';
      im.onload = () => ok(im); im.onerror = () => no(new Error('frame:' + src));
      im.src = src;
    });
  }
  const fmtDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : (d || ''); };
  const certUrl = (code) => `${location.origin}/c/${encodeURIComponent(code)}`;

  function values(c) {
    const m = c.meta || {};
    return { name: c.name || '', program: c.program || '', desc: m.desc || '', trainer: m.tn || '', info: c.duration || '', date: fmtDate(c.issued), code: c.code || '' };
  }

  // يرسم الشهادة على لوحة بحجم صورة القالب. opts.boxes لعرض مستطيلات الحقول (في لوحة التحكم)
  async function render(c, T, opts) {
    opts = opts || {};
    const kind = opts.kind || (isTr(c) ? 'tr' : 'cr');
    const t = opts.tpl || tpl(T, kind);
    const [im] = await Promise.all([loadImg(t.img), fonts(), qrLib().catch(() => {})]);
    // تُرسم الشهادة دائماً بعرض ثابت (3508 بكسل للتنزيل) حتى لو كانت صورة الإطار أصغر، فتبقى النصوص حادة
    const W = opts.max || 3508, H = Math.round(W * im.naturalHeight / im.naturalWidth);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, W, H);
    const V = values(c);
    for (const k of ['name', 'program', 'desc', 'info', 'date', 'trainer', 'code']) {
      const f = t.f[k]; if (!f || !f.on) continue;
      const txt = String(((V[k] && f.p) ? f.p : '') + (V[k] || '')).replace(/\s+/g, ' ').trim();
      if (!V[k] || !txt) continue;
      let px = Math.max(6, (+f.s || 2) * W / 100);
      const maxW = (+f.w || 80) * W / 100, nl = Math.max(1, Math.min(6, +f.l || 1));
      g.textBaseline = 'middle';
      g.direction = /[؀-ۿ]/.test(txt) ? 'rtl' : 'ltr';
      const font = () => `${f.b || 500} ${px}px CertReadex, "Readex Pro", "IBM Plex Sans Arabic", sans-serif`;
      // يقسّم النص إلى أسطر (بحد أقصى l سطراً) ويصغّر الخط إن لم يتسع
      const wrap = () => { if (nl === 1) return [txt]; const L = []; let cur = ''; for (const w of txt.split(' ')) { const tryL = cur ? cur + ' ' + w : w; if (cur && g.measureText(tryL).width > maxW) { L.push(cur); cur = w; } else cur = tryL; } if (cur) L.push(cur); return L; };
      g.font = font();
      let lines = wrap();
      while ((lines.length > nl || lines.some((l) => g.measureText(l).width > maxW)) && px > 8) { px *= 0.95; g.font = font(); lines = wrap(); }
      // fit: يُكبَّر النص أو يُصغَّر ليساوي عرضه «أقصى عرض» تماماً (مثل رقم الشهادة بعرض مربع الرمز)
      if (f.fit && nl === 1) { px = px * maxW / Math.max(1, g.measureText(txt).width); g.font = font(); }
      g.textAlign = f.a === 'right' ? 'right' : f.a === 'left' ? 'left' : 'center';
      g.fillStyle = f.c || '#16362d';
      lines.forEach((l, i) => g.fillText(l, (+f.x) * W / 100, (+f.y) * H / 100 + i * px * 1.6));
    }
    const q = t.f.qr;
    if (q && q.on && c.code && window.qrcode) {
      const qr = window.qrcode(0, 'M'); qr.addData(certUrl(c.code)); qr.make();
      const n = qr.getModuleCount(), size = (+q.s || 9) * W / 100, pad = size * (q.pad !== undefined ? +q.pad : 6) / 100, cell = (size - 2 * pad) / n;
      const x0 = (+q.x) * W / 100 - size / 2, y0 = (+q.y) * H / 100 - size / 2;
      g.fillStyle = '#fff'; g.fillRect(x0, y0, size, size);
      g.fillStyle = q.c || '#16362d';
      for (let r = 0; r < n; r++) for (let cc = 0; cc < n; cc++) if (qr.isDark(r, cc)) g.fillRect(x0 + pad + cc * cell, y0 + pad + r * cell, Math.ceil(cell), Math.ceil(cell));
    }
    return cv;
  }

  // PDF من صفحة واحدة تحمل صورة الشهادة (بلا مكتبات)
  function pdf(cv) {
    const bin = atob(cv.toDataURL('image/jpeg', 0.93).split(',')[1]);
    const img = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) img[i] = bin.charCodeAt(i);
    const land = cv.width >= cv.height;
    const W = land ? 841.89 : 595.28, H = +(W * cv.height / cv.width).toFixed(2);
    const parts = [], offs = []; let len = 0;
    const add = (x) => { const u = typeof x === 'string' ? new TextEncoder().encode(x) : x; parts.push(u); len += u.length; };
    const obj = (n, s) => { offs[n] = len; add(`${n} 0 obj\n${s}\nendobj\n`); };
    add('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
    offs[4] = len;
    add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`);
    add(img); add('\nendstream\nendobj\n');
    const cs = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(5, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
    const x = len;
    add(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  function save(blob, name) {
    const u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }
  async function download(c, T, type) {
    const cv = await render(c, T);
    const name = `Certificate-${c.code}`;
    if (type === 'png') save(await new Promise((r) => cv.toBlob(r, 'image/png')), name + '.png');
    else save(pdf(cv), name + '.pdf');
  }
  window.CertGen = { FL, F0, DEF, tpl, render, pdf, download, isTr, fmtDate };
})();
