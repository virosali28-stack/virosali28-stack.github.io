// أدوات مشتركة بين الصفحات — كل المحتوى يُبنى بعناصر DOM و textContent، دون innerHTML

/** إنشاء عنصر بأمان */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'value') node.value = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

const ICONS = {
  sun: 'M12 4V2m0 20v-2m8-8h2M2 12h2m13.66-5.66 1.41-1.41M4.93 19.07l1.41-1.41m0-11.32L4.93 4.93m14.14 14.14-1.41-1.41M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  download: 'M12 3v12m0 0-5-5m5 5 5-5M4 19h16',
  link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
  close: 'M6 6l12 12M18 6 6 18',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  whatsapp: 'M4 20l1.3-4A8 8 0 1 1 8 18.7zM9 9c0 3 3 6 6 6l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z',
  linkedin: 'M4 4h16v16H4zM8 10v6M8 7v.01M12 16v-6m0 3a2 2 0 0 1 4 0v3',
  github: 'M9 19c-4 1.5-4-2-6-2.5m12 5v-3.5a3 3 0 0 0-1-2.5c3 0 6-1.5 6-6a4.5 4.5 0 0 0-1.3-3.2 4 4 0 0 0-.1-3.2s-1-.3-3.3 1.2a11.5 11.5 0 0 0-6 0C6.9 1.8 5.9 2.1 5.9 2.1a4 4 0 0 0-.1 3.2A4.5 4.5 0 0 0 4.5 8.5c0 4.5 3 6 6 6a3 3 0 0 0-1 2.5V21',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  award: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm-3.5-1.2L7 22l5-3 5 3-1.5-8.2',
  grad: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6',
  book: 'M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM4 21V5m4 2h8',
  notebook: 'M6 3h12v18H6zM9 3v18M12 8h4M12 12h4',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
  files: 'M4 4h10l6 6v10H4zM14 4v6h6',
  key: 'M14 10a4 4 0 1 0-3.5 4l1.5 1.5H14V17h1.5v1.5H18V16l-4.5-4.5A4 4 0 0 0 14 10Z',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  plus: 'M12 5v14M5 12h14',
  up: 'M12 19V5m-6 6 6-6 6 6',
  down: 'M12 5v14m-6-6 6 6 6-6',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  star: 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  home: 'M3 11 12 4l9 7M5 10v10h5v-6h4v6h5V10',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a2 2 0 0 0-3-1Zm6 0a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1',
  chat: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  briefcase: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm9 16-4.5-4.5',
  arrow: 'M19 12H5m6-6-6 6 6 6',
  headset: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H4zM17 15h3v5h-3z',
  cpu: 'M7 7h10v10H7zM10 10h4v4h-4zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4'
};
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', ICONS[name] || '');
  svg.append(p);
  return svg;
}

/** يسمح فقط بروابط http/https أو mailto/tel أو مسارات داخل الموقع */
export function safeUrl(value) {
  if (!value) return null;
  try {
    const u = new URL(String(value), location.href);
    if (['http:', 'https:', 'mailto:', 'tel:'].includes(u.protocol)) return u.href;
  } catch (e) {}
  return null;
}

export async function loadJSON(path) {
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error('تعذّر تحميل ' + path);
  return r.json();
}
export async function loadText(path) {
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error('تعذّر تحميل ' + path);
  return r.text();
}

export function setupThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  const paint = () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    btn.replaceChildren(icon(dark ? 'sun' : 'moon'));
    btn.setAttribute('aria-label', dark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن');
  };
  btn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) {}
    paint();
  });
  paint();
}

let toastTimer;
export function toast(message) {
  let t = document.getElementById('toast');
  if (!t) { t = el('div', { id: 'toast', class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
  t.textContent = message;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3000);
}

export function setYear() {
  document.querySelectorAll('[data-year]').forEach((n) => { n.textContent = String(new Date().getFullYear()); });
}

/** الشريط العلوي: الرابط الحالي، والقائمة على الشاشات الصغيرة، وحالة التمرير */
export function setupMenu() {
  const bar = document.getElementById('topbar');
  const btn = document.getElementById('menu-btn');
  const menu = document.getElementById('menu');
  if (!bar || !btn || !menu) return;
  const page = /learn\.html$/.test(location.pathname) ? 'learn' : /library\.html$/.test(location.pathname) ? 'library' : /roadmap\.html$/.test(location.pathname) ? 'roadmap' : /how\.html$/.test(location.pathname) ? 'how' : /quizzes\.html$/.test(location.pathname) ? 'quizzes' : /ratings\.html$/.test(location.pathname) ? 'ratings' : /results\.html$/.test(location.pathname) ? 'results' : 'home';
  menu.querySelector(`[data-nav="${page}"]`)?.setAttribute('aria-current', 'page');
  const set = (open) => {
    bar.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'إغلاق القائمة' : 'فتح القائمة');
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); const open = !bar.classList.contains('menu-open'); set(open); if (open) menu.querySelector('a')?.focus(); });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
  document.addEventListener('click', (e) => { if (bar.classList.contains('menu-open') && !bar.contains(e.target)) set(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.classList.contains('menu-open')) { set(false); btn.focus(); } });
  const onScroll = () => bar.classList.toggle('scrolled', window.scrollY > 24);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

/** يملأ الاسم في الترويسة والتذييل في كل الصفحات */
export async function fillChrome() {
  setupThemeToggle();
  setupMenu();
  setYear();
  try {
    const p = await loadJSON('assets/data/profile.json');
    document.querySelectorAll('[data-bind="name"]').forEach((n) => { n.textContent = p.name || ''; });
    document.querySelectorAll('[data-bind="title"]').forEach((n) => { n.textContent = p.title || ''; });
    const hasCerts = (p.certificates || []).some((x) => x && String(x.title || '').trim());
    document.querySelectorAll('[data-certs-link]').forEach((n) => { n.hidden = !hasCerts; });
    return p;
  } catch (e) { return null; }
}

/* ==================== عارض Markdown آمن ==================== */
const PY_KEYWORDS = new Set(('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield print').split(' '));

/** تلوين بسيط لكود Python */
export function highlight(code) {
  const out = [];
  const re = /(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|f?"(?:\\.|[^"\\\n])*"|f?'(?:\\.|[^'\\\n])*')|(\b\d+(?:\.\d+)?(?:e-?\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)(?=\s*\()|([A-Za-z_][A-Za-z0-9_]*)/g;
  let last = 0, m;
  while ((m = re.exec(code))) {
    if (m.index > last) out.push(document.createTextNode(code.slice(last, m.index)));
    let cls = null;
    if (m[1]) cls = 'tk-c';
    else if (m[2]) cls = 'tk-s';
    else if (m[3]) cls = 'tk-n';
    else if (m[4]) cls = PY_KEYWORDS.has(m[4]) ? 'tk-k' : 'tk-f';
    else if (m[5] && PY_KEYWORDS.has(m[5])) cls = 'tk-k';
    out.push(cls ? el('span', { class: cls, text: m[0] }) : document.createTextNode(m[0]));
    last = re.lastIndex;
  }
  if (last < code.length) out.push(document.createTextNode(code.slice(last)));
  return out;
}

function inline(text) {
  // **غامق**، `كود`، [نص](رابط)
  const out = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(el('strong', {}, inline(m[1])));
    else if (m[2]) out.push(el('code', { text: m[2] }));
    else {
      const href = safeUrl(m[4]);
      out.push(href ? el('a', { href, target: /^https?:/.test(m[4]) ? '_blank' : null, rel: 'noopener noreferrer' }, m[3]) : m[3]);
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function codeBlock(code, lang) {
  const btn = el('button', { type: 'button', text: 'نسخ' });
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(code); btn.textContent = 'تم النسخ'; }
    catch (e) { btn.textContent = 'انسخ يدويًا'; }
    setTimeout(() => { btn.textContent = 'نسخ'; }, 1600);
  });
  const isOut = lang === 'output';
  const pre = el('pre', { dir: isOut ? 'auto' : null }, el('code', {}, lang === 'python' || lang === 'py' || !lang ? highlight(code) : code));
  return el('div', { class: isOut ? 'code code--out' : 'code' }, el('div', { class: 'code-bar' }, el('span', { text: isOut ? 'المخرج' : (lang || 'python') }), isOut ? '' : btn), pre);
}

let headingCount = 0;
/** يحوّل Markdown إلى عناصر DOM. يدعم: العناوين، الفقرات، القوائم، الكود، الصور، الاقتباس، الجداول */
export function renderMarkdown(md) {
  const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  const nodes = [];
  let i = 0;
  const isBlockStart = (l) => /^(#{1,4}\s|```|>\s?|!\[|\s*[-*]\s|\s*\d+\.\s|\|)/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = /^```(\w*)\s*$/.exec(line))) {
      const buf = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) buf.push(lines[i++]);
      i++;
      nodes.push(codeBlock(buf.join('\n'), m[1]));
    } else if ((m = /^(#{1,4})\s+(.*)$/.exec(line))) {
      const level = Math.min(4, Math.max(2, m[1].length)); // عنوان الصفحة h1، فتبدأ عناوين الدرس من h2
      const idm = /\s*\{#([\w-]+)\}\s*$/.exec(m[2]);
      const text = idm ? m[2].slice(0, idm.index) : m[2];
      nodes.push(el('h' + level, { id: idm ? idm[1] : 's' + (++headingCount) }, inline(text)));
      i++;
    } else if ((m = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.exec(line))) {
      const src = safeUrl(m[2]);
      if (src) nodes.push(el('figure', {}, el('img', { src, alt: m[1], loading: 'lazy', decoding: 'async' }), m[1] ? el('figcaption', { text: m[1] }) : null));
      i++;
    } else if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      nodes.push(el('blockquote', {}, el('p', {}, inline(buf.join(' ')))));
    } else if (/^\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(rows[0]);
      const body = rows.slice(/^\|\s*:?-{2,}/.test(rows[1] || '') ? 2 : 1).map(cells);
      nodes.push(el('div', { class: 'table-wrap' }, el('table', {},
        el('thead', {}, el('tr', {}, head.map((h) => el('th', {}, inline(h))))),
        el('tbody', {}, body.map((r) => el('tr', {}, r.map((c) => el('td', {}, inline(c)))))))));
    } else if (/^\s*[-*]\s/.test(line) || /^\s*\d+\.\s/.test(line)) {
      const ordered = /^\s*\d+\.\s/.test(line);
      const items = [];
      while (i < lines.length && (ordered ? /^\s*\d+\.\s/ : /^\s*[-*]\s/).test(lines[i])) {
        items.push(lines[i++].replace(/^\s*(?:[-*]|\d+\.)\s+/, ''));
      }
      nodes.push(el(ordered ? 'ol' : 'ul', {}, items.map((t) => el('li', {}, inline(t)))));
    } else {
      const buf = [];
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) buf.push(lines[i++]);
      if (!buf.length) buf.push(lines[i++]);
      nodes.push(el('p', {}, inline(buf.join(' '))));
    }
  }
  return nodes;
}

/** رابط فتح الدفتر في Google Colab، إذا عُرف مستودع GitHub */
export function colabUrl(site, notebookPath) {
  if (!site || !site.github_user || !site.repo || !notebookPath) return null;
  const clean = (s) => encodeURIComponent(String(s).trim());
  return `https://colab.research.google.com/github/${clean(site.github_user)}/${clean(site.repo)}/blob/${clean(site.branch || 'main')}/${notebookPath.split('/').map(encodeURIComponent).join('/')}`;
}

// ===== تقسيم المحتوى الطويل إلى أجزاء قصيرة حسب العناوين الرئيسية (h2) =====
export function splitSections(nodes, introTitle = 'مقدمة') {
  const parts = [];
  let cur = null;
  for (const n of nodes) {
    if (n && n.tagName === 'H2') {
      cur = { title: n.textContent.trim(), id: n.id || '', nodes: [n] };
      parts.push(cur);
    } else if (n) {
      if (!cur) { cur = { title: introTitle, id: '', intro: true, nodes: [] }; parts.push(cur); }
      cur.nodes.push(n);
    }
  }
  return parts.filter((p) => !p.intro || p.nodes.some((x) => (x.textContent || '').trim() || x.querySelector?.('img')));
}

// قائمة عناوين الأجزاء: كل عنوان بطاقة قصيرة تفتح جزءه وحده
export function sectionToc(parts, hrefOf, label = 'المحتويات') {
  return el('nav', { class: 'toc', 'aria-label': label },
    el('ol', { class: 'toc-list' }, ...parts.map((p, i) => el('li', {},
      el('a', { href: hrefOf(i) }, el('span', { class: 'toc-n', text: String(i + 1) }), el('span', { class: 'toc-t', text: p.title.replace(/^الخطوة \d+:\s*/, '') }), icon('arrow'))))));
}

// أزرار الجزء السابق والتالي والعودة إلى المحتويات
export function sectionPager(parts, i, hrefOf, backHref, backText = 'كل العناوين') {
  const prev = parts[i - 1], next = parts[i + 1];
  return el('nav', { class: 'part-pager', 'aria-label': 'التنقل بين الأجزاء' },
    prev ? el('a', { class: 'pp-prev', href: hrefOf(i - 1) }, el('small', { text: 'السابق' }), el('strong', { text: prev.title })) : el('span'),
    el('a', { class: 'pp-back', href: backHref, text: backText }),
    next ? el('a', { class: 'pp-next', href: hrefOf(i + 1) }, el('small', { text: 'التالي' }), el('strong', { text: next.title })) : el('span'));
}
