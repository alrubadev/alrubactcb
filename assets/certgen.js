/* مولّد شهادات مركز الربى: يدمج بيانات الشهادة في القالب (صورة الإطار) ويخرج صورة أو PDF.
   يُستخدم في الموقع (صفحة التحقق) وفي لوحة التحكم (المعاينة وضبط القوالب).
   لكل قالب ثلاثة تخطيطات بحسب لغة الشهادة: ar عربي، en إنجليزي، bi عربي + إنجليزي. */
(function () {
  const V = 'v=12';
  const FL = {
    title: 'عنوان الشهادة', titleEn: 'العنوان (إنجليزي)', intro: 'عبارة «يشهد مركز الربى…»', introEn: 'العبارة (إنجليزي)',
    lead: 'عبارة «قد أكمل البرنامج»', leadEn: 'عبارة الإكمال (إنجليزي)', period: 'الفترة', periodEn: 'الفترة (إنجليزي)',
    name: 'الاسم', nameEn: 'الاسم (إنجليزي)', program: 'البرنامج', programEn: 'البرنامج (إنجليزي)',
    desc: 'نبذة البرنامج', descEn: 'النبذة (إنجليزي)', info: 'المدة', infoEn: 'المدة (إنجليزي)', date: 'التاريخ',
    trainer: 'اسم المدرب', trainerEn: 'المدرب (إنجليزي)', tl: 'صفة المدرب (المدرب)', tlEn: 'صفة المدرب (إنجليزي)',
    mgrN: 'اسم مدير المركز', mgrNEn: 'اسم المدير (إنجليزي)', mgrT: 'صفة المدير', mgrTEn: 'صفة المدير (إنجليزي)',
    code: 'رقم الشهادة', qr: 'رمز QR', sgT: 'توقيع المدرب', sgM: 'توقيع مدير المركز',
  };
  const IMGK = ['qr', 'sgT', 'sgM'];
  const K1 = ['title', 'intro', 'name', 'lead', 'program', 'desc', 'period', 'info', 'date', 'trainer', 'tl', 'mgrN', 'mgrT', 'sgT', 'sgM', 'code', 'qr'];
  const KEYS = {
    ar: K1, en: K1,
    bi: ['title', 'titleEn', 'intro', 'introEn', 'name', 'nameEn', 'lead', 'leadEn', 'program', 'programEn', 'desc', 'descEn', 'period', 'periodEn', 'info', 'infoEn', 'date', 'trainer', 'trainerEn', 'tl', 'tlEn', 'mgrN', 'mgrNEn', 'mgrT', 'mgrTEn', 'sgT', 'sgM', 'code', 'qr'],
  };
  // أنواع شهادات المتدربين: لكل نوع رمز في رقم الشهادة وعنوان افتراضي
  const TYPES = {
    cr: { p: 'CR', n: 'برنامج تدريبي (كورس)', ar: 'شهادة', en: 'Certificate', ld: 'قد أكمل بنجاح البرنامج التدريبي', lde: 'has successfully completed the training program' },
    ws: { p: 'WS', n: 'حضور ورشة عمل', ar: 'شهادة حضور ورشة عمل', en: 'Certificate of Workshop Attendance', ld: 'قد حضر ورشة العمل', lde: 'has attended the workshop' },
    tr: { p: 'TR', n: 'تقديم برنامج تدريبي', ar: 'شهادة تقديم برنامج تدريبي', en: 'Certificate of Training Delivery', it: ['يتقدّم مركز الرُبى للتدريب وبناء القدرات بالشكر والتقدير إلى', 'Al-Ruba Center for Training & Capacity Building gratefully acknowledges'], ld: 'تقديراً لتقديمه البرنامج التدريبي', lde: 'for delivering the training program' },
    ta: { p: 'TR', n: 'شكر وتقدير', ar: 'شهادة شكر وتقدير', en: 'Certificate of Appreciation', it: ['يتقدّم مركز الرُبى للتدريب وبناء القدرات بالشكر والتقدير إلى', 'Al-Ruba Center for Training & Capacity Building extends its sincere appreciation to'], ld: 'تقديراً لجهوده المتميزة في تقديم البرنامج التدريبي', lde: 'in recognition of the outstanding delivery of the training program' },
    cf: { p: 'CF', n: 'حضور مؤتمر', ar: 'شهادة حضور مؤتمر', en: 'Certificate of Conference Attendance', ld: 'قد حضر المؤتمر', lde: 'has attended the conference' },
  };
  const INTRO = ['يشهد مركز الرُبى للتدريب وبناء القدرات بأن', 'This is to certify that'];
  const typeOf = (c) => { const m = (c && c.meta) || {}; if (TYPES[m.ct]) return m.ct; const x = /^ARC-(WS|CF|TR)-/.exec((c && c.code) || ''); return x ? x[1].toLowerCase() : 'cr'; };
  // الخطوط المتاحة لنصوص الشهادة (ملفاتها في /assets/fonts)
  const FONTS = [
    ['readex', 'Readex Pro — حديث', 'readex-pro', 'al', '500'],
    ['plex', 'IBM Plex Arabic — رسمي', 'ibm-plex-sans-arabic', 'al'],
    ['cairo', 'Cairo — القاهرة', 'cairo', 'al'],
    ['tajawal', 'Tajawal — تجوال', 'tajawal', 'al'],
    ['amiri', 'Amiri — نسخ كلاسيكي', 'amiri', 'al'],
    ['ruqaa', 'Aref Ruqaa — رقعة', 'aref-ruqaa', 'al'],
    ['kufi', 'Reem Kufi — كوفي', 'reem-kufi', 'al'],
    ['messiri', 'El Messiri — المسيري', 'el-messiri', 'al'],
    ['playfair', 'Playfair Display — إنجليزي', 'playfair-display', 'l'],
    ['playfairI', 'Playfair Italic — إنجليزي مائل', 'playfair-display', 'l', '400', 'italic'],
    ['cormorantI', 'Cormorant Italic — إنجليزي كلاسيكي', 'cormorant-garamond', 'l', '400', 'italic'],
    ['vibes', 'Great Vibes — إنجليزي مخطوط', 'great-vibes', 'l', '400', 'normal', 1],
  ];
  const T0 = { c: '#16362d', a: 'center', w: 60, b: 500, on: 1, p: '', s: 1.3, x: 50, y: 50 };
  // القيم العامة (لقالب المدربين القديم ولأي حقل لم يُحدَّد له مكان)
  const F0 = {
    name: { y: 48.6, s: 3.9, w: 62, b: 700 },
    program: { y: 65.2, s: 2.7, c: '#8a6d08', w: 70, b: 700 },
    desc: { y: 63, s: 1.25, c: '#3d4a37', w: 66, on: 0, l: 2 },
    info: { y: 71.9, s: 1.4, c: '#3d4a37', w: 74 },
    date: { x: 28.5, y: 80.4, c: '#3d4a37', w: 22, p: 'تاريخ الإصدار: ' },
    trainer: { x: 16, y: 85.5, w: 20, b: 700, on: 0 },
    code: { x: 28.5, y: 84.6, w: 22, b: 700, p: 'رقم التحقق: ' },
    qr: { x: 12.4, y: 81.6, s: 9.2 },
    sgT: { x: 16, y: 78, s: 14, h: 8, on: 0 },
    sgM: { x: 81, y: 78, s: 14, h: 8, on: 0 },
    nameEn: { on: 0 }, programEn: { on: 0 }, descEn: { on: 0 }, infoEn: { on: 0 }, trainerEn: { on: 0 }, tlEn: { on: 0 },
    title: { on: 0, y: 40, s: 4, b: 700, g: 1 }, titleEn: { on: 0 }, tl: { on: 0 },
    intro: { on: 0, c: '#3d4a37' }, introEn: { on: 0, c: '#3d4a37' }, lead: { on: 0, c: '#3d4a37' }, leadEn: { on: 0, c: '#3d4a37' }, period: { on: 0, c: '#3d4a37' }, periodEn: { on: 0, c: '#3d4a37' },
    mgrN: { on: 0 }, mgrNEn: { on: 0 }, mgrT: { on: 0 }, mgrTEn: { on: 0 },
  };
  // قالب المتدربين: إطار المركز (Certificate) بمربع QR أعلى اليمين وخانة المدرب أسفل اليسار
  const QR = { x: 88.374, y: 16.183, s: 8.33, pad: 4.5 };
  const CODE = { x: 88.374, y: 24.3, s: 1.2, w: 8.75, fit: 1, b: 700, p: '' };
  const SG = { sgT: { on: 1, x: 16.15, y: 80.4, s: 15, h: 8.5 }, sgM: { on: 1, x: 80.9, y: 80.4, s: 15, h: 8.5 } };
  const TL = { on: 1, x: 16.15, y: 90.6, s: 1.3, w: 28, b: 500, c: '#16362d' };
  const MG = { mgrN: { on: 1, x: 80.9, y: 87.0, s: 1.45, w: 26, b: 400, c: '#b9802a' }, mgrT: { on: 1, x: 80.9, y: 90.6, s: 1.3, w: 28, b: 500, c: '#16362d' } };
  const DQ = { x: 88.374, y: 26.7, s: 0.95, w: 8.75, p: '' };
  const OFF = { info: { on: 0 }, infoEn: { on: 0 } };
  const CR = {
    ar: {
      title: { on: 1, y: 37.4, s: 4.6, w: 60 },
      intro: { on: 1, y: 44.4, s: 1.4, w: 70 },
      name: { y: 49.8, s: 3.0, w: 64 },
      lead: { on: 1, y: 55.0, s: 1.3, w: 70 },
      program: { y: 58.9, s: 1.95, w: 70 },
      desc: { y: 63.2, s: 1.1, w: 66, on: 1, l: 2 },
      period: { on: 1, y: 69.8, s: 1.15, w: 70 }, ...OFF, date: DQ,
      trainer: { on: 1, x: 16.15, y: 87.0, s: 1.45, w: 26, b: 400, c: '#b9802a' }, tl: TL, ...MG, ...SG, qr: QR, code: CODE,
    },
    en: {
      title: { on: 1, y: 37.8, s: 5.6, w: 60 },
      intro: { on: 1, y: 44.4, s: 1.4, w: 70 },
      name: { y: 49.8, s: 3.0, w: 64 },
      lead: { on: 1, y: 55.0, s: 1.3, w: 70 },
      program: { y: 58.9, s: 1.95, w: 70 },
      desc: { y: 63.2, s: 1.1, w: 66, on: 1, l: 2 },
      period: { on: 1, y: 69.8, s: 1.15, w: 70 }, ...OFF, date: DQ,
      trainer: { on: 1, x: 16.15, y: 87.0, s: 1.45, w: 26, b: 400, c: '#b9802a' }, tl: TL, ...MG, ...SG, qr: QR, code: CODE,
    },
    bi: {
      title: { on: 1, y: 35.0, s: 3.0, w: 60 }, titleEn: { on: 1, y: 39.6, s: 3.0, w: 60, b: 700, g: 1 },
      intro: { on: 1, x: 51, y: 44.0, s: 1.05, w: 38, a: 'left' }, introEn: { on: 1, x: 49, y: 44.0, s: 1.05, w: 36, a: 'right' },
      name: { y: 47.9, s: 2.5, w: 62 }, nameEn: { on: 1, y: 51.6, s: 1.6, w: 62, b: 700, c: '#3d4a37' },
      lead: { on: 1, x: 51, y: 55.1, s: 1.0, w: 38, a: 'left' }, leadEn: { on: 1, x: 49, y: 55.1, s: 1.0, w: 36, a: 'right' },
      program: { y: 58.5, s: 1.6, w: 70 }, programEn: { on: 1, y: 61.4, s: 1.2, w: 70, c: '#8a6d08' },
      desc: { y: 64.5, s: 0.95, w: 72, on: 1, l: 1 }, descEn: { on: 1, y: 66.7, s: 0.92, w: 72, c: '#3d4a37' },
      period: { on: 1, x: 51, y: 70.3, s: 0.95, w: 36, a: 'left' }, periodEn: { on: 1, x: 49, y: 70.3, s: 0.95, w: 36, a: 'right' }, ...OFF, date: DQ,
      trainer: { on: 1, x: 16.15, y: 84.0, s: 1.2, w: 26, b: 400, c: '#b9802a' }, trainerEn: { on: 1, x: 16.15, y: 86.6, s: 1.2, w: 26, b: 400, c: '#b9802a' },
      tl: { ...TL, y: 89.3, s: 1.0 }, tlEn: { ...TL, y: 91.7, s: 1.0 },
      mgrN: { ...MG.mgrN, y: 84.0, s: 1.2, w: 26 }, mgrNEn: { on: 1, x: 80.9, y: 86.6, s: 1.2, w: 26, b: 400, c: '#b9802a' },
      mgrT: { ...MG.mgrT, y: 89.3, s: 1.0 }, mgrTEn: { on: 1, x: 80.9, y: 91.7, s: 1.0, w: 28, b: 500, c: '#16362d' },
      sgT: { on: 1, x: 16.15, y: 77.0, s: 15, h: 8 }, sgM: { on: 1, x: 80.9, y: 77.0, s: 15, h: 8 }, qr: QR, code: CODE,
    },
  };
  // شهادات المدربين: نفس إطار المركز وتخطيطاته، بلا خانة المدرب في الأسفل (المدرب هو صاحب الشهادة)
  const NOTR = { trainer: { on: 0 }, trainerEn: { on: 0 }, tl: { on: 0 }, tlEn: { on: 0 }, sgT: { on: 0 } };
  const TRL = { ar: { ...CR.ar, ...NOTR }, en: { ...CR.en, ...NOTR }, bi: { ...CR.bi, ...NOTR } };
  // ختم المركز: يُرسم أسفل منتصف الشهادة (الإطار الجديد بلا ختم مطبوع). يمكن تغييره من لوحة التحكم (CERTTPL.stamp) أو إخفاؤه (CERTTPL.stampOff)
  const STAMP = `/assets/cert/stamp.png?${V}`;
  const ST = { x: 50, y: 83.2, s: 12.6 };
  const DEF = { cr: { img: `/assets/cert/frame-cr.jpg?${V}`, L: CR }, tr: { img: `/assets/cert/frame-cr.jpg?${V}`, L: TRL } };
  const isTr = (c) => /^ARC-TR-/i.test((c && c.code) || '') || (c && c.meta && c.meta.k === 'tr');
  const modeOf = (c) => { const l = c && c.meta && c.meta.lang; return l === 'en' || l === 'bi' ? l : 'ar'; };
  const UK = { ar: 'f', en: 'fen', bi: 'fbi' };

  // القالب الفعلي لنوع الشهادة (cr متدربين، tr مدربين) ولغتها، بعد دمج المحفوظ مع الافتراضي
  function tpl(T, kind, mode) {
    T = T && typeof T === 'object' ? T : {};
    mode = KEYS[mode] ? mode : 'ar';
    const k = kind === 'tr' && T.trSame ? 'cr' : kind;
    const u = T[k] && typeof T[k] === 'object' ? T[k] : {};
    const d = DEF[k], dl = d.L[mode] || {}, ul = u[UK[mode]] || {};
    const f = {};
    for (const n of KEYS[mode]) f[n] = Object.assign({}, IMGK.includes(n) ? { on: 1 } : T0, F0[n], dl[n], ul[n]);
    return { img: u.img || d.img, f, keys: KEYS[mode], mode };
  }

  const fontP = {};
  // يحمّل الخط الأساسي وأي خطوط إضافية مطلوبة فقط
  function fonts(ids) {
    const want = ['base'].concat(ids || []);
    return Promise.all(want.map((id) => {
      if (fontP[id]) return fontP[id];
      const L = [];
      const AR = 'U+0600-06FF,U+0750-077F,U+FB50-FDFF,U+FE70-FEFF,U+200C-200F', LA = 'U+0000-024F,U+2000-206F,U+20AC,U+2122';
      if (id === 'base') {
        // الخط الأساسي للشهادات: Ubuntu Arabic (العادي للنص الرقيق، والعريض للنص العريض)
        L.push(new FontFace('CertUbuntu', `url(/assets/fonts/ubuntu-arabic-regular.woff2?${V})`, { weight: '100 599' }));
        L.push(new FontFace('CertUbuntu', `url(/assets/fonts/ubuntu-arabic-bold.woff2?${V})`, { weight: '600 900' }));
        for (const w of [500, 700]) {
          L.push(new FontFace('CertReadex', `url(/assets/fonts/readex-pro-arabic-${w}-normal.woff2?${V})`, { weight: String(w), unicodeRange: AR }));
          L.push(new FontFace('CertReadex', `url(/assets/fonts/readex-pro-latin-${w}-normal.woff2?${V})`, { weight: String(w), unicodeRange: LA }));
        }
      } else {
        const F = FONTS.find((x) => x[0] === id); if (!F) return Promise.resolve();
        const [, , file, sub, rw = '400', st = 'normal', only] = F;
        for (const [w, range] of [[rw, '100 599'], ['700', '600 900']]) {
          if (only && w === '700') continue;
          for (const sb of sub === 'al' ? ['arabic', 'latin'] : ['latin']) L.push(new FontFace('CF_' + id, `url(/assets/fonts/${file}-${sb}-${w}-${st}.woff2?${V})`, { weight: only ? '100 900' : range, unicodeRange: sb === 'arabic' ? AR : LA }));
        }
      }
      return (fontP[id] = Promise.all(L.map((f) => f.load().then((x) => { document.fonts.add(x); }).catch(() => {}))));
    }));
  }
  let qrP = null;
  function qrLib() {
    if (window.qrcode) return Promise.resolve();
    if (!qrP) qrP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = `/assets/qrcode.js?${V}`; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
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

  function values(c, mode, T) {
    const m = c.meta || {}, ty = TYPES[typeOf(c)], sg = (T && T.sig) || {};
    const d = (x) => fmtDate(x);
    const per = (lang) => {
      const e = lang === 'en', pf = m.pf || m.from, pt = m.pt || m.to, du = e ? (m.ie || '') : (c.duration || '');
      let t = pf && pt && pf !== pt ? (e ? `during the period from ${d(pf)} to ${d(pt)}` : `خلال الفترة من ${d(pf)} إلى ${d(pt)}`) : pf ? (e ? `on ${d(pf)}` : `بتاريخ ${d(pf)}`) : '';
      if (du && !(m.k === 'tr' && !m.pf && /\d{2}\/\d{2}\/\d{4}/.test(du))) t = t ? `${t} · ${du}` : (m.k === 'tr' ? du : e ? `Duration: ${du}` : `المدة: ${du}`);
      else if (du) t = du;
      return t;
    };
    const IT = ty.it || INTRO;
    const ar = { title: m.ti || ty.ar, intro: m.it || IT[0], lead: m.ld || ty.ld, period: per('ar'), name: c.name || '', program: c.program || '', desc: m.desc || (m.org ? `لصالح: ${m.org}` : ''), info: c.duration || '', trainer: m.tn || '',
      mgrN: m.mn || sg.mn || 'د. سياف مصطفى', mgrT: m.mt || sg.mt || 'المدير العام والمؤسس' };
    const en = { title: m.tie || ty.en, intro: m.ite || IT[1], lead: m.lde || ty.lde, period: per('en'), name: m.ne || '', program: m.pe || '', desc: m.de || (m.oge ? `For: ${m.oge}` : ''), info: m.ie || '', trainer: m.tne || '',
      mgrN: m.mne || sg.mne || 'Dr. Sayaf Mustafa', mgrT: m.mte || sg.mte || 'General Manager & Founder' };
    const v = { date: fmtDate(c.issued), code: c.code || '', sgT: m.sgT || '', sgM: m.sgM || '', tl: mode === 'en' ? (m.tle || 'Trainer') : (m.tl || 'المدرب'), tlEn: m.tle || 'Trainer' };
    for (const k in ar) {
      if (mode === 'en') v[k] = en[k] || ar[k];
      else v[k] = ar[k] || (mode === 'ar' ? en[k] : '');
      v[k + 'En'] = en[k];
    }
    return v;
  }
  // خط وحجم يختارهما المستخدم لكل شهادة: العنوان، والاسم، والنص
  const GRP = (k) => (/^title/.test(k) ? 't' : /^name/.test(k) ? 'n' : /^(program|desc|info|date|trainer|intro|lead|period)/.test(k) ? 'b' : '');

  // يرسم الشهادة على لوحة بعرض ثابت (3508 بكسل للتنزيل) حتى لو كانت صورة الإطار أصغر
  async function render(c, T, opts) {
    opts = opts || {};
    const kind = opts.kind || (isTr(c) ? 'tr' : 'cr');
    const mode = opts.mode || modeOf(c);
    const t = opts.tpl || tpl(T, kind, mode);
    const m = c.meta || {};
    const ov = (k) => { const gr = GRP(k); return gr ? { ff: m['f' + gr] || '', z: +m['z' + gr] || 100 } : { ff: '', z: 100 }; };
    const need = new Set(); for (const k of t.keys) { const f = t.f[k]; if (f && f.on && !IMGK.includes(k)) { const o = ov(k); if ((o.ff || f.ff) && !['readex', 'ubuntu'].includes(o.ff || f.ff)) need.add(o.ff || f.ff); } }
    const [im] = await Promise.all([loadImg(t.img), fonts([...need]), qrLib().catch(() => {})]);
    const W = opts.max || 3508, H = Math.round(W * im.naturalHeight / im.naturalWidth);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, W, H);
    const Vv = values(c, mode, T);
    for (const k of ['sgT', 'sgM']) {
      const f = t.f[k]; const src = Vv[k];
      if (!f || !f.on || !src) continue;
      try {
        const si = await loadImg(src);
        const bw = (+f.s || 14) * W / 100, bh = (+f.h || 8) * H / 100;
        const sc = Math.min(bw / si.naturalWidth, bh / si.naturalHeight);
        const w = si.naturalWidth * sc, h = si.naturalHeight * sc;
        g.drawImage(si, (+f.x) * W / 100 - w / 2, (+f.y) * H / 100 - h / 2, w, h);
      } catch (e) { /* توقيع لم يُحمَّل: تكمل الشهادة بدونه */ }
    }
    if (!(T && T.stampOff)) {
      try {
        const si = await loadImg((T && T.stamp) || STAMP);
        const p = Object.assign({}, ST, (T && T.st) || {});
        const w = (+p.s) * W / 100, h = w * si.naturalHeight / si.naturalWidth;
        g.save(); g.globalAlpha = 0.92; g.drawImage(si, (+p.x) * W / 100 - w / 2, (+p.y) * H / 100 - h / 2, w, h); g.restore();
      } catch (e) { /* الختم لم يُحمَّل: تكمل الشهادة بدونه */ }
    }
    for (const k of t.keys) {
      if (IMGK.includes(k)) continue;
      const f = t.f[k]; if (!f || !f.on) continue;
      const val = Vv[k];
      const txt = String(((val && f.p) ? f.p : '') + (val || '')).replace(/\s+/g, ' ').trim();
      if (!val || !txt) continue;
      const o = ov(k), ff = o.ff || f.ff || '';
      let px = Math.max(6, (+f.s || 2) * (o.z / 100) * W / 100);
      const maxW = (+f.w || 80) * W / 100, nl = Math.max(1, Math.min(6, +f.l || 1));
      g.textBaseline = 'middle';
      g.direction = /[؀-ۿ]/.test(txt) ? 'rtl' : 'ltr';
      const font = () => `${f.b || 500} ${px}px ${ff === 'readex' ? 'CertReadex, ' : ff && ff !== 'ubuntu' ? `"CF_${ff}", ` : ''}CertUbuntu, CertReadex, sans-serif`;
      // يقسّم النص إلى أسطر (بحد أقصى l سطراً) ويصغّر الخط إن لم يتسع
      const wrap = () => { if (nl === 1) return [txt]; const L = []; let cur = ''; for (const w of txt.split(' ')) { const tryL = cur ? cur + ' ' + w : w; if (cur && g.measureText(tryL).width > maxW) { L.push(cur); cur = w; } else cur = tryL; } if (cur) L.push(cur); return L; };
      g.font = font();
      let lines = wrap();
      while ((lines.length > nl || lines.some((l) => g.measureText(l).width > maxW)) && px > 8) { px *= 0.95; g.font = font(); lines = wrap(); }
      // fit: يُكبَّر النص أو يُصغَّر ليساوي عرضه «أقصى عرض» تماماً (مثل رقم الشهادة بعرض مربع الرمز)
      if (f.fit && nl === 1) { px = px * maxW / Math.max(1, g.measureText(txt).width); g.font = font(); }
      g.textAlign = f.a === 'right' ? 'right' : f.a === 'left' ? 'left' : 'center';
      g.fillStyle = f.c || '#16362d';
      if (f.g) { // تدرج ألوان الشعار (أخضر ← ذهبي ← برتقالي) مثل كلمة Certificate الأصلية
        const tw = Math.max(...lines.map((l) => g.measureText(l).width)), cx = (+f.x) * W / 100;
        const x0 = g.textAlign === 'center' ? cx - tw / 2 : g.textAlign === 'right' ? cx - tw : cx;
        const rtl = g.direction === 'rtl', gr = g.createLinearGradient(rtl ? x0 + tw : x0, 0, rtl ? x0 : x0 + tw, 0); gr.addColorStop(0, '#16362d'); gr.addColorStop(0.5, '#8a7a23'); gr.addColorStop(1, '#f2a93b');
        g.fillStyle = gr;
      }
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

  // تفريغ خلفية صورة التوقيع: يجعل الورق الأبيض شفافاً ويقصّ الفراغ حول التوقيع (PNG)
  async function cleanSignature(file) {
    const bmp = await createImageBitmap(file);
    const sc = Math.min(1, 1400 / bmp.width);
    const w = Math.max(1, Math.round(bmp.width * sc)), h = Math.max(1, Math.round(bmp.height * sc));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.drawImage(bmp, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h), p = d.data;
    const lum = (i) => 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    // لون الخلفية = متوسط إطار الصورة الخارجي
    let bg = 0, n = 0;
    for (let x = 0; x < w; x += 2) for (const y of [0, h - 1]) { bg += lum((y * w + x) * 4); n++; }
    for (let y = 0; y < h; y += 2) for (const x of [0, w - 1]) { bg += lum((y * w + x) * 4); n++; }
    bg = Math.max(150, bg / n);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, dk = bg - lum(i);
      const a = dk < 28 ? 0 : dk > 95 ? 255 : Math.round((dk - 28) / 67 * 255);
      p[i + 3] = Math.min(p[i + 3], a);
      if (p[i + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) throw new Error('empty');
    g.putImageData(d, 0, 0);
    const pad = 6; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return new Promise((r) => out.toBlob(r, 'image/png'));
  }

  window.CertGen = { FL, KEYS, IMGK, DEF, STAMP, TYPES, INTRO, FONTS, typeOf, fonts, tpl, render, pdf, download, isTr, modeOf, fmtDate, cleanSignature, V };
})();
