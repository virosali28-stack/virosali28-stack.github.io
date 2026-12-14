// معاينة الملفات داخل المتصفح دون رفعها لأي خدمة خارجية:
// Word (.docx) و Excel (.xlsx) و PowerPoint (.pptx) و Jupyter (.ipynb) و Markdown والنصوص والجداول CSV
import { el, highlight, renderMarkdown } from './common.js?v=20261215b';

const dec = new TextDecoder();

/* ---------- قارئ ZIP بسيط (ملفات Office هي أرشيفات ZIP) ---------- */
async function inflateRaw(data) {
  if (typeof DecompressionStream === 'undefined') throw new Error('هذا المتصفح لا يدعم المعاينة. حدّث المتصفح أو حمّل الملف.');
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
export async function unzip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('الملف تالف أو ليس بالصيغة المتوقعة.');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen));
    files.set(name, async () => {
      const lnlen = dv.getUint16(off + 26, true), lxlen = dv.getUint16(off + 28, true);
      const start = off + 30 + lnlen + lxlen;
      const raw = bytes.subarray(start, start + csize);
      return method === 0 ? raw : inflateRaw(raw);
    });
    p += 46 + nlen + xlen + clen;
  }
  return {
    has: (n) => files.has(n),
    names: () => [...files.keys()],
    bytes: async (n) => (files.has(n) ? files.get(n)() : null),
    text: async (n) => (files.has(n) ? dec.decode(await files.get(n)()) : null),
    xml: async (n) => (files.has(n) ? new DOMParser().parseFromString(dec.decode(await files.get(n)()), 'application/xml') : null)
  };
}

const byTag = (node, local) => [...node.getElementsByTagNameNS('*', local)];
const kids = (node, local) => [...node.children].filter((c) => c.localName === local);
const attr = (node, name) => node.getAttribute(name) ?? node.getAttributeNS('*', name.split(':').pop()) ?? [...node.attributes].find((a) => a.localName === name.split(':').pop())?.value;

async function relsOf(zip, partPath) {
  const dir = partPath.slice(0, partPath.lastIndexOf('/') + 1);
  const relPath = dir + '_rels/' + partPath.slice(dir.length) + '.rels';
  const doc = await zip.xml(relPath);
  const map = new Map();
  if (!doc) return map;
  for (const r of byTag(doc, 'Relationship')) {
    let target = r.getAttribute('Target');
    if (r.getAttribute('TargetMode') === 'External') continue;
    // تحويل المسار النسبي إلى مسار داخل الأرشيف
    const parts = (target.startsWith('/') ? target.slice(1) : dir + target).split('/');
    const out = [];
    for (const s of parts) { if (s === '..') out.pop(); else if (s !== '.') out.push(s); }
    map.set(r.getAttribute('Id'), out.join('/'));
  }
  return map;
}
async function mediaUrl(zip, path) {
  const b = await zip.bytes(path);
  if (!b) return null;
  const ext = path.split('.').pop().toLowerCase();
  const type = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' }[ext];
  return type ? URL.createObjectURL(new Blob([b], { type })) : null;
}

/* ---------- Word ---------- */
async function renderDocx(bytes) {
  const zip = await unzip(bytes);
  const doc = await zip.xml('word/document.xml');
  if (!doc) throw new Error('لم يُعثر على محتوى المستند.');
  const rels = await relsOf(zip, 'word/document.xml');
  const body = byTag(doc, 'body')[0];
  const out = el('div', { class: 'doc-page prose' });
  const runs = async (p) => {
    const parts = [];
    for (const r of byTag(p, 'r')) {
      const text = byTag(r, 't').map((t) => t.textContent).join('') + (byTag(r, 'tab').length ? '\t' : '');
      const blip = byTag(r, 'blip')[0];
      if (blip) {
        const id = [...blip.attributes].find((a) => a.localName === 'embed')?.value;
        const url = id && rels.get(id) ? await mediaUrl(zip, rels.get(id)) : null;
        if (url) parts.push(el('img', { src: url, alt: '' }));
      }
      if (!text) continue;
      const rPr = kids(r, 'rPr')[0];
      const bold = rPr && kids(rPr, 'b').length, ital = rPr && kids(rPr, 'i').length;
      let node = document.createTextNode(text);
      if (ital) node = el('em', {}, node);
      if (bold) node = el('strong', {}, node);
      parts.push(node);
    }
    return parts;
  };
  for (const child of body.children) {
    if (child.localName === 'p') {
      const style = byTag(child, 'pStyle')[0]?.getAttributeNS('*', 'val') || [...(byTag(child, 'pStyle')[0]?.attributes || [])].find((a) => a.localName === 'val')?.value || '';
      const list = byTag(child, 'numPr').length > 0;
      const content = await runs(child);
      if (!content.length) continue;
      const m = /Heading\s*(\d)|^Title$/i.exec(style);
      if (m) out.append(el('h' + Math.min(4, Number(m[1] || 1) + 1), { dir: 'auto' }, content));
      else if (list) out.append(el('ul', {}, el('li', { dir: 'auto' }, content)));
      else out.append(el('p', { dir: 'auto' }, content));
    } else if (child.localName === 'tbl') {
      const rows = [];
      for (const tr of kids(child, 'tr')) {
        const cells = [];
        for (const tc of kids(tr, 'tc')) cells.push(el('td', { dir: 'auto' }, ...(await Promise.all(kids(tc, 'p').map(async (p) => el('div', {}, await runs(p)))))));
        rows.push(el('tr', {}, cells));
      }
      out.append(el('div', { class: 'table-wrap' }, el('table', {}, el('tbody', {}, rows))));
    }
  }
  return out;
}

/* ---------- Excel ---------- */
function colIndex(ref) { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
async function renderXlsx(bytes) {
  const zip = await unzip(bytes);
  const wb = await zip.xml('xl/workbook.xml');
  if (!wb) throw new Error('لم يُعثر على أوراق العمل.');
  const rels = await relsOf(zip, 'xl/workbook.xml');
  const ssDoc = await zip.xml('xl/sharedStrings.xml');
  const shared = ssDoc ? byTag(ssDoc, 'si').map((si) => byTag(si, 't').map((t) => t.textContent).join('')) : [];
  const sheets = byTag(wb, 'sheet').map((s) => ({ name: s.getAttribute('name'), path: rels.get([...s.attributes].find((a) => a.localName === 'id' && a.prefix)?.value) }));
  const wrap = el('div', { class: 'sheet-view' });
  const tabs = el('div', { class: 'chips' });
  const area = el('div');
  const show = async (i) => {
    tabs.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    const doc = await zip.xml(sheets[i].path);
    const rows = [];
    let maxCol = 0;
    for (const row of byTag(doc, 'row').slice(0, 1000)) {
      const cells = [];
      for (const c of kids(row, 'c')) {
        const t = c.getAttribute('t');
        const v = kids(c, 'v')[0]?.textContent ?? byTag(c, 't').map((x) => x.textContent).join('');
        const idx = colIndex(c.getAttribute('r') || 'A1');
        cells[idx] = t === 's' ? shared[Number(v)] : v;
        maxCol = Math.max(maxCol, idx + 1);
      }
      rows.push(cells);
    }
    const letters = Array.from({ length: Math.min(maxCol, 52) }, (_, i) => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26)));
    area.replaceChildren(el('div', { class: 'table-wrap' }, el('table', { class: 'sheet' },
      el('thead', {}, el('tr', {}, el('th', { text: '' }), letters.map((l) => el('th', { text: l })))),
      el('tbody', {}, rows.map((r, ri) => el('tr', {}, el('th', { text: String(ri + 1) }), letters.map((_, ci) => el('td', { dir: 'auto', text: r[ci] ?? '' }))))))));
  };
  sheets.forEach((s, i) => tabs.append(el('button', { type: 'button', class: 'chip', onclick: () => show(i), text: s.name })));
  wrap.append(sheets.length > 1 ? tabs : '', area);
  await show(0);
  return wrap;
}

/* ---------- PowerPoint ---------- */
async function renderPptx(bytes) {
  const zip = await unzip(bytes);
  const pres = await zip.xml('ppt/presentation.xml');
  if (!pres) throw new Error('لم يُعثر على الشرائح.');
  const rels = await relsOf(zip, 'ppt/presentation.xml');
  const ids = byTag(pres, 'sldId').map((s) => [...s.attributes].find((a) => a.localName === 'id' && a.prefix)?.value);
  const wrap = el('div', { class: 'slides-view' });
  let n = 0;
  for (const rid of ids) {
    const path = rels.get(rid);
    const doc = path && await zip.xml(path);
    if (!doc) continue;
    n++;
    const srels = await relsOf(zip, path);
    const slide = el('article', { class: 'slide-card' }, el('span', { class: 'slide-no', text: String(n) }));
    let first = true;
    for (const sp of byTag(doc, 'sp')) {
      const paras = byTag(sp, 'p').map((p) => byTag(p, 't').map((t) => t.textContent).join('')).filter((t) => t.trim());
      if (!paras.length) continue;
      const isTitle = byTag(sp, 'ph').some((ph) => /^(title|ctrTitle)$/i.test(ph.getAttribute('type') || ''));
      if (isTitle || first) { slide.append(el('h3', { dir: 'auto', text: paras.join(' ') })); first = false; }
      else slide.append(el('ul', {}, paras.map((t) => el('li', { dir: 'auto', text: t }))));
    }
    for (const blip of byTag(doc, 'blip')) {
      const id = [...blip.attributes].find((a) => a.localName === 'embed')?.value;
      const url = id && srels.get(id) ? await mediaUrl(zip, srels.get(id)) : null;
      if (url) slide.append(el('img', { src: url, alt: '' }));
    }
    wrap.append(slide);
  }
  if (!n) throw new Error('العرض لا يحتوي شرائح قابلة للعرض.');
  return wrap;
}

/* ---------- Jupyter ---------- */
export function renderNotebook(nb) {
  const out = el('div', { class: 'nb-view' });
  for (const cell of nb.cells || []) {
    const src = Array.isArray(cell.source) ? cell.source.join('') : String(cell.source || '');
    if (cell.cell_type === 'markdown') { out.append(el('div', { class: 'nb-md prose' }, renderMarkdown(src))); continue; }
    if (cell.cell_type !== 'code') continue;
    const block = el('div', { class: 'nb-cell' },
      el('div', { class: 'nb-in' }, el('span', { class: 'nb-count', text: `[${cell.execution_count ?? ' '}]` }), el('pre', {}, el('code', {}, highlight(src)))));
    for (const o of cell.outputs || []) {
      const data = o.data || {};
      const txt = (v) => (Array.isArray(v) ? v.join('') : String(v || ''));
      if (o.output_type === 'stream') block.append(el('pre', { class: 'nb-out', dir: 'auto', text: txt(o.text) }));
      else if (data['image/png']) block.append(el('img', { class: 'nb-img', src: 'data:image/png;base64,' + txt(data['image/png']).replace(/\s/g, ''), alt: 'مخرج رسم بياني', loading: 'lazy' }));
      else if (data['image/jpeg']) block.append(el('img', { class: 'nb-img', src: 'data:image/jpeg;base64,' + txt(data['image/jpeg']).replace(/\s/g, ''), alt: '', loading: 'lazy' }));
      else if (data['text/plain']) block.append(el('pre', { class: 'nb-out', dir: 'auto', text: txt(data['text/plain']) }));
      else if (o.output_type === 'error') block.append(el('pre', { class: 'nb-out nb-err', text: `${o.ename}: ${o.evalue}` }));
    }
    out.append(block);
  }
  return out;
}

/* ---------- CSV ---------- */
function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; if (rows.length > 1000) break; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

/** نقطة الدخول: تُرجع عنصر معاينة أو null إذا كان النوع غير مدعوم */
export async function renderPreview(name, bytes) {
  const ext = (/\.([^.]+)$/.exec(name || '') || [])[1]?.toLowerCase() || '';
  const text = () => dec.decode(bytes.subarray(0, 600000));
  switch (ext) {
    case 'docx': return renderDocx(bytes);
    case 'xlsx': return renderXlsx(bytes);
    case 'pptx': return renderPptx(bytes);
    case 'ipynb': return renderNotebook(JSON.parse(text()));
    case 'md': return el('div', { class: 'doc-page prose' }, renderMarkdown(text()));
    case 'py': return el('div', { class: 'code' }, el('pre', {}, el('code', {}, highlight(text()))));
    case 'csv': {
      const rows = parseCsv(text());
      return el('div', { class: 'table-wrap' }, el('table', { class: 'sheet' },
        el('thead', {}, el('tr', {}, (rows[0] || []).map((h) => el('th', { dir: 'auto', text: h })))),
        el('tbody', {}, rows.slice(1).map((r) => el('tr', {}, r.map((c) => el('td', { dir: 'auto', text: c })))))));
    }
    case 'txt': case 'json': return el('pre', { class: 'doc-page', dir: 'auto', text: text() });
    default: return null;
  }
}
export const PREVIEWABLE = ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'mp4', 'webm', 'mov', 'm4v', 'mp3', 'wav', 'm4a', 'ogg',
  'docx', 'xlsx', 'pptx', 'ipynb', 'md', 'py', 'csv', 'txt', 'json'];

/** يقرأ أول ورقة من ملف Excel أو ملف CSV ويُرجع الصفوف مصفوفة نصوص (لإدخال البيانات في لوحة التنبؤ) */
export async function readTable(name, bytes) {
  const ext = name.toLowerCase().split('.').pop();
  if (ext === 'csv') return parseCsv(dec.decode(bytes).replace(/^﻿/, '')).filter((r) => r.some((c) => String(c).trim()));
  if (ext !== 'xlsx') throw new Error('الملف يجب أن يكون Excel بصيغة xlsx أو CSV.');
  const zip = await unzip(bytes);
  const wb = await zip.xml('xl/workbook.xml');
  if (!wb) throw new Error('لم يُعثر على أوراق العمل في الملف.');
  const rels = await relsOf(zip, 'xl/workbook.xml');
  const ssDoc = await zip.xml('xl/sharedStrings.xml');
  const shared = ssDoc ? byTag(ssDoc, 'si').map((si) => byTag(si, 't').map((t) => t.textContent).join('')) : [];
  const first = byTag(wb, 'sheet')[0];
  const doc = await zip.xml(rels.get([...first.attributes].find((a) => a.localName === 'id' && a.prefix)?.value));
  const rows = [];
  for (const row of byTag(doc, 'row').slice(0, 2001)) {
    const cells = [];
    for (const c of kids(row, 'c')) {
      const t = c.getAttribute('t');
      const v = kids(c, 'v')[0]?.textContent ?? byTag(c, 't').map((x) => x.textContent).join('');
      cells[colIndex(c.getAttribute('r') || 'A1')] = t === 's' ? shared[Number(v)] : v;
    }
    if (cells.some((c) => c !== undefined && String(c).trim())) rows.push(Array.from(cells, (c) => c ?? ''));
  }
  return rows;
}
