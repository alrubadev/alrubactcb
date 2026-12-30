/* قالب سيرة ذاتية متوافق مع أنظمة ATS — مشترك بين «حسابي» ولوحة التحكم
   عمود واحد، عناوين قياسية، بلا جداول أو صور أو أيقونات، نص حقيقي قابل للقراءة الآلية.
   CVATS.html(cv) ← HTML للمعاينة والطباعة PDF، CVATS.docx(cv) ← ملف Word حقيقي (DOCX)، CVATS.pdf(cv,name) ← نافذة الطباعة/الحفظ PDF */
(function () {
  const L = {
    ar: { sum: 'الملخص المهني', exp: 'الخبرات العملية', edu: 'التعليم', skills: 'المهارات', certs: 'الشهادات والدورات التدريبية', langs: 'اللغات', extra: 'معلومات إضافية', present: 'حتى الآن' },
    en: { sum: 'Professional Summary', exp: 'Work Experience', edu: 'Education', skills: 'Skills', certs: 'Certifications & Training', langs: 'Languages', extra: 'Additional Information', present: 'Present' },
  };
  const S = (v) => String(v == null ? '' : v).trim();
  const A = (v) => (Array.isArray(v) ? v : []);
  const esc = (s) => S(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lines = (v) => (Array.isArray(v) ? v : S(v).split(/\n+/)).map(S).filter(Boolean);
  const span = (a, b, lb) => { a = S(a); b = S(b); return a || b ? `${a}${a || b ? ' – ' : ''}${b || lb.present}`.replace(/^ – /, '') : ''; };
  const contact = (c) => [c.phone, c.email, c.city, ...lines(c.links)].map(S).filter(Boolean);

  /* بنية موحدة للعرض والتصدير: قائمة كتل (عنوان رئيسي/سطر/نقطة) */
  function blocks(c) {
    const lb = L[c.lang === 'en' ? 'en' : 'ar'], B = [];
    B.push({ k: 'name', t: S(c.name) });
    if (S(c.title)) B.push({ k: 'title', t: S(c.title) });
    const ct = contact(c); if (ct.length) B.push({ k: 'contact', t: ct.join(' | ') });
    if (S(c.summary)) { B.push({ k: 'h', t: lb.sum }); lines(c.summary).forEach((t) => B.push({ k: 'p', t })); }
    const ex = A(c.exp).filter((x) => S(x.role) || S(x.org));
    if (ex.length) { B.push({ k: 'h', t: lb.exp }); ex.forEach((x) => { B.push({ k: 'item', t: [S(x.role), S(x.org)].filter(Boolean).join(' — ') + (S(x.place) ? `، ${S(x.place)}` : ''), d: span(x.from, x.to, lb) }); lines(x.pts).forEach((t) => B.push({ k: 'li', t })); }); }
    const ed = A(c.edu).filter((x) => S(x.deg) || S(x.org));
    if (ed.length) { B.push({ k: 'h', t: lb.edu }); ed.forEach((x) => { B.push({ k: 'item', t: [S(x.deg), S(x.org)].filter(Boolean).join(' — ') + (S(x.place) ? `، ${S(x.place)}` : ''), d: span(x.from, x.to, lb) }); lines(x.note).forEach((t) => B.push({ k: 'li', t })); }); }
    const sk = lines(c.skills); if (sk.length) { B.push({ k: 'h', t: lb.skills }); sk.forEach((t) => B.push({ k: 'li', t })); }
    const ce = A(c.certs).filter((x) => S(x.t)); if (ce.length) { B.push({ k: 'h', t: lb.certs }); ce.forEach((x) => B.push({ k: 'li', t: [S(x.t), S(x.org), S(x.date)].filter(Boolean).join(' — ') })); }
    const la = A(c.langs).filter((x) => S(x.l)); if (la.length) { B.push({ k: 'h', t: lb.langs }); la.forEach((x) => B.push({ k: 'li', t: S(x.l) + (S(x.lv) ? `: ${S(x.lv)}` : '') })); }
    const xt = lines(c.extra); if (xt.length) { B.push({ k: 'h', t: lb.extra }); xt.forEach((t) => B.push({ k: 'li', t })); }
    return B;
  }

  function html(c, full) {
    const rtl = c.lang !== 'en', B = blocks(c);
    let body = '', inUl = false;
    for (const b of B) {
      if (b.k !== 'li' && inUl) { body += '</ul>'; inUl = false; }
      if (b.k === 'name') body += `<h1>${esc(b.t)}</h1>`;
      else if (b.k === 'title') body += `<p class="cv-ttl">${esc(b.t)}</p>`;
      else if (b.k === 'contact') body += `<p class="cv-ct">${esc(b.t)}</p>`;
      else if (b.k === 'h') body += `<h2>${esc(b.t)}</h2>`;
      else if (b.k === 'p') body += `<p>${esc(b.t)}</p>`;
      else if (b.k === 'item') body += `<p class="cv-it"><b>${esc(b.t)}</b>${b.d ? `<span class="cv-dt">${esc(b.d)}</span>` : ''}</p>`;
      else if (b.k === 'li') { if (!inUl) { body += '<ul>'; inUl = true; } body += `<li>${esc(b.t)}</li>`; }
    }
    if (inUl) body += '</ul>';
    const css = `.cvats{font-family:Arial,"Segoe UI",Tahoma,sans-serif;color:#111;font-size:11pt;line-height:1.5;direction:${rtl ? 'rtl' : 'ltr'};text-align:${rtl ? 'right' : 'left'};max-width:760px;margin:0 auto;background:#fff;padding:28px 34px}
.cvats h1{font-size:20pt;margin:0 0 2px;font-weight:700}.cvats .cv-ttl{font-size:12pt;margin:0 0 4px;font-weight:700;color:#333}.cvats .cv-ct{margin:0 0 10px;color:#333;font-size:10pt}
.cvats h2{font-size:12pt;font-weight:700;text-transform:uppercase;margin:14px 0 6px;padding-bottom:3px;border-bottom:1px solid #444}
.cvats p{margin:0 0 4px}.cvats .cv-it{margin:8px 0 2px}.cvats .cv-it .cv-dt{float:${rtl ? 'left' : 'right'};font-weight:400;color:#333}
.cvats ul{margin:0 0 4px;padding-${rtl ? 'right' : 'left'}:20px}.cvats li{margin:0 0 2px}
@media print{@page{size:A4;margin:14mm}.cvats{padding:0;max-width:none}}`;
    const inner = `<style>${css}</style><div class="cvats" dir="${rtl ? 'rtl' : 'ltr'}" lang="${rtl ? 'ar' : 'en'}">${body}</div>`;
    return full ? `<!DOCTYPE html><html lang="${rtl ? 'ar' : 'en'}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>${esc(c.fname || c.name || 'CV')}</title></head><body style="margin:0;background:#fff">${inner}</body></html>` : inner;
  }

  function pdf(c, name) {
    const w = window.open('', '_blank');
    if (!w) { alert('اسمح بالنوافذ المنبثقة لتنزيل الملف PDF'); return; }
    w.document.open(); w.document.write(html({ ...c, fname: name || c.name }, true)); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
  }

  /* ====== DOCX: ملف Word حقيقي بأقل بنية لازمة (ZIP بلا ضغط) ====== */
  const X = (s) => S(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  function docXml(c) {
    const rtl = c.lang !== 'en', B = blocks(c);
    const rp = (o = {}) => `<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${o.b ? '<w:b/><w:bCs/>' : ''}${o.caps ? '<w:caps/>' : ''}<w:color w:val="${o.col || '111111'}"/><w:sz w:val="${o.sz || 22}"/><w:szCs w:val="${o.sz || 22}"/>${rtl ? '<w:rtl/>' : ''}</w:rPr>`;
    const run = (t, o) => `<w:r>${rp(o)}<w:t xml:space="preserve">${X(t)}</w:t></w:r>`;
    const pp = (o = {}) => `<w:pPr>${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${o.num ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : ''}${o.bdr ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="444444"/></w:pBdr>' : ''}${o.tab ? `<w:tabs><w:tab w:val="${rtl ? 'left' : 'right'}" w:pos="9638"/></w:tabs>` : ''}<w:spacing w:before="${o.before || 0}" w:after="${o.after == null ? 60 : o.after}"/>${rtl ? '<w:bidi/>' : '<w:jc w:val="left"/>'}</w:pPr>`;
    let body = '';
    for (const b of B) {
      if (b.k === 'name') body += `<w:p>${pp({ style: 'Title', after: 40 })}${run(b.t, { b: 1, sz: 40 })}</w:p>`;
      else if (b.k === 'title') body += `<w:p>${pp({ after: 40 })}${run(b.t, { b: 1, sz: 24, col: '333333' })}</w:p>`;
      else if (b.k === 'contact') body += `<w:p>${pp({ after: 160 })}${run(b.t, { sz: 20, col: '333333' })}</w:p>`;
      else if (b.k === 'h') body += `<w:p>${pp({ style: 'Heading1', bdr: 1, before: 240, after: 100 })}${run(b.t, { b: 1, sz: 24, caps: !rtl })}</w:p>`;
      else if (b.k === 'p') body += `<w:p>${pp()}${run(b.t)}</w:p>`;
      else if (b.k === 'item') body += `<w:p>${pp({ tab: 1, before: 120, after: 40 })}${run(b.t, { b: 1 })}${b.d ? `<w:r>${rp()}<w:tab/></w:r>${run(b.d, { col: '333333' })}` : ''}</w:p>`;
      else if (b.k === 'li') body += `<w:p>${pp({ style: 'ListParagraph', num: 1, after: 30 })}${run(b.t)}</w:p>`;
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>${rtl ? '<w:bidi/>' : ''}</w:sectPr></w:body></w:document>`;
  }
  const STY = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="567" w:hanging="283"/></w:pPr></w:style></w:styles>`;
  const NUM = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="567" w:hanging="283"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
  const CT = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  const DRELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>`;
  const core = (c) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${X(c.name)} — CV</dc:title><dc:creator>${X(c.name)}</dc:creator></cp:coreProperties>`;
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return (u) => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = t[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; })();
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const u16 = (v) => [v & 255, (v >>> 8) & 255], u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    for (const [name, text] of files) {
      const nb = enc.encode(name), db = enc.encode(text), crc = CRC(db);
      const head = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0)];
      parts.push(new Uint8Array(head), nb, db);
      cen.push([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)], nb);
      off += head.length + nb.length + db.length;
    }
    let csz = 0; const cparts = cen.map((x) => { const a = x instanceof Uint8Array ? x : new Uint8Array(x); csz += a.length; return a; });
    const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(csz), ...u32(off), ...u16(0)]);
    return new Blob([...parts, ...cparts, end], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
  function docx(c) { return zip([['[Content_Types].xml', CT], ['_rels/.rels', RELS], ['docProps/core.xml', core(c)], ['word/_rels/document.xml.rels', DRELS], ['word/document.xml', docXml(c)], ['word/styles.xml', STY], ['word/numbering.xml', NUM]]); }
  function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  const fileName = (c, ext) => `${(S(c.name) || 'CV').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, '-')}-CV-ATS.${ext}`;
  function frame(box, c) { if (!box) return; let f = box.querySelector('iframe.cvfr'); if (!f) { box.innerHTML = ''; f = document.createElement('iframe'); f.className = 'cvfr'; f.title = 'CV preview'; f.style.cssText = 'width:100%;border:0;display:block;min-height:420px;background:#fff'; box.appendChild(f); f.addEventListener('load', () => { try { f.style.height = (f.contentDocument.documentElement.scrollHeight + 8) + 'px'; } catch (e) {} }); } f.srcdoc = html(c, true); }
  window.CVATS = { frame, html, pdf: (c) => pdf(c, fileName(c, 'pdf').replace(/\.pdf$/, '')), docx, word: (c) => save(docx(c), fileName(c, 'docx')), blocks, L };
})();
