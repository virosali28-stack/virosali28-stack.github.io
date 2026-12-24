import { el, icon, safeUrl, loadJSON, setupThemeToggle, setupMenu, setYear } from './common.js?v=20261225a';

function bind(key, value) {
  document.querySelectorAll(`[data-bind="${key}"]`).forEach((n) => { n.textContent = value || ''; });
}

function renderPhoto(p) {
  const src = safeUrl(p.hero_image);
  if (src) document.querySelectorAll('[data-hero-photo]').forEach((img) => { img.src = src; });
}

function renderExpertise(list = []) {
  document.getElementById('expertise').replaceChildren(...list.filter(Boolean).map((t) => el('span', { text: t })));
}

function renderServices(services = []) {
  const icons = ['grad', 'book', 'award', 'files', 'notebook', 'user'];
  document.getElementById('services-list').replaceChildren(...services.filter((s) => s && s.title).map((s, i) =>
    el('li', {}, el('span', { class: 'svc-icon' }, icon(icons[i % icons.length])), el('h3', { text: s.title }), s.text ? el('p', { text: s.text }) : null)));
}

function renderCerts(certs = []) {
  const real = certs.filter((c) => c && String(c.title || '').trim());
  avail.certificates = real.length > 0;
  document.querySelectorAll('[data-certs-link]').forEach((n) => { n.hidden = !real.length; });
  document.getElementById('certs-list').replaceChildren(...real.map((c) => {
    const link = safeUrl(c.link);
    const img = safeUrl(c.image);
    return el('article', { class: 'cert' },
      el('span', { class: 'cert-seal' }, icon('award')),
      el('div', {},
        el('h3', { text: c.title }),
        el('p', { class: 'cert-meta', text: [c.issuer, c.year].filter(Boolean).join('، ') }),
        link ? el('a', { href: link, target: '_blank', rel: 'noopener noreferrer', text: 'التحقق من الشهادة' }) : null),
      img ? el('img', { class: 'cert-img', src: img, alt: 'شهادة ' + c.title, loading: 'lazy' }) : null);
  }));
}

// ===== بطاقات الأقسام =====
const ROADMAP = [
  { title: 'اليوم الأول: البايثون وأساسيات البيانات', meta: 'الخطوتان 1 و2', href: 'roadmap.html#day-1', words: 'بايثون python numpy pandas متغيرات دوال' },
  { title: 'اليوم الثاني: معالجة البيانات وتحليلها وتصورها', meta: 'الخطوات من 3 إلى 5', href: 'roadmap.html#day-2', words: 'تنظيف معالجة تحليل تصور رسم groupby' },
  { title: 'اليوم الثالث: بناء النماذج وتقييمها', meta: 'الخطوات من 6 إلى 8', href: 'roadmap.html#day-3', words: 'تعلم الآلة نموذج شجرة قرار دقة مصفوفة الالتباس تقييم' }
];
const STEPS = ['تعلم لغة البايثون', 'أساسيات البيانات', 'معالجة البيانات', 'تحليل البيانات', 'تصور البيانات', 'مفاهيم التعلم الآلي', 'بناء النماذج', 'تقييم النماذج'];
const GROUPS = [
  { key: 'data', title: 'تحليل البيانات ومعالجتها', icon: 'chart', ids: ['01-data-processing', '02-data-analysis', '03-data-visualization'] },
  { key: 'ml', title: 'التعلم الآلي والنماذج', icon: 'cpu', ids: ['learning-types', '04-machine-learning', '05-model-building', '06-model-evaluation'] },
  { key: 'dl', title: 'التعلم العميق ومعالجة اللغة', icon: 'chat', ids: ['07-deep-learning', '08-nlp'] }
];

function catCard(key, title, iconName, more, items) {
  return el('section', { class: 'cat', 'data-cat': key },
    el('header', { class: 'cat-head' },
      el('h2', {}, el('span', { class: 'cat-ic' }, icon(iconName)), el('span', { text: title })),
      more ? el('a', { class: 'cat-more', href: more, 'aria-label': 'عرض كل ' + title }, icon('external')) : null),
    el('ul', { class: 'cat-list' }, ...items.map((it) => el('li', {},
      el('a', { href: it.href, download: it.download || null },
        el('span', { class: 'cat-t', text: it.title }),
        it.meta ? el('span', { class: 'cat-m', text: it.meta }) : null),
      it.badge ? el('span', { class: 'cat-b' + (it.soft ? ' cat-b--soft' : ''), text: it.badge }) : null))),
    el('span', { class: 'cat-wm', 'aria-hidden': 'true' }, icon(iconName)));
}

function lessonItem(l) {
  return { title: l.title, meta: (l.minutes ? l.minutes + ' دقيقة' : '') || l.en, href: 'learn.html#' + encodeURIComponent(l.id), badge: l.id === 'learning-types' ? 'جديد' : l.level, soft: l.id !== 'learning-types' };
}

const avail = { how: true, about: true, contact: true, certificates: false, library: false };
const details = {};

function tile(href, iconName, title, sub, key) {
  return el('a', { class: 'tile', href, 'data-cat': key },
    el('span', { class: 'tile-ic' }, icon(iconName)),
    el('span', { class: 'tile-txt' }, el('strong', { text: title }), sub ? el('small', { text: sub }) : null),
    el('span', { class: 'tile-go' }, icon('arrow')));
}

function renderCats(lessons = [], p = {}) {
  const byId = new Map(lessons.map((l) => [l.id, l]));
  const used = new Set();
  const tiles = [];
  const add = (key, title, iconName, more, items, sub) => {
    if (!items.length) return;
    details['cat-' + key] = { title, node: catCard(key, title, iconName, more, items) };
    tiles.push(tile('#cat-' + key, iconName, title, sub || items.length + ' عناوين', key));
  };
  for (const g of GROUPS) {
    const items = g.ids.filter((id) => byId.has(id)).map((id) => { used.add(id); return lessonItem(byId.get(id)); });
    add(g.key, g.title, g.icon, 'learn.html#' + g.ids[0], items, items.length + (items.length > 2 ? ' دروس' : ' درسان'));
  }
  const extra = lessons.filter((l) => !used.has(l.id));
  add('more', 'دروس إضافية', 'book', 'learn.html', extra.map(lessonItem), extra.length + ' دروس');
  tiles.push(tile('roadmap.html', 'map', 'خريطة التعلم في ثلاثة أيام', '8 خطوات بأمثلة سهلة', 'map'));
  const nbs = lessons.filter((l) => safeUrl(l.notebook));
  add('nb', 'دفاتر Jupyter للتحميل', 'notebook', 'learn.html', nbs.map((l) => ({ title: l.title, meta: 'Jupyter', href: safeUrl(l.notebook), download: '', badge: 'تحميل', soft: true })), nbs.length + ' دفاتر جاهزة');
  tiles.push(tile('how.html', 'cpu', 'كيف تتعلم الآلة؟', 'ثلاثة أنواع للتعلم', 'how'));
  tiles.push(tile('#about', 'user', 'نبذة عني وما أقدّمه', 'الخبرة والتدريب والاستشارات', 'about'));
  if (avail.certificates) tiles.push(tile('#certificates', 'award', 'الشهادات المعتمدة', 'شهادات مهنية', 'cert'));
  if (avail.library) tiles.push(tile('#library', 'lock', 'مكتبة المتدربين', 'ملفات محمية بكلمة مرور', 'lib'));
  tiles.push(tile('quizzes.html', 'edit', 'الاختبارات', 'اختبار لكل يوم من أيام الدورة', 'nb'));
  tiles.push(tile('results.html', 'award', 'نتائج الاختبار النهائي', 'نتيجتك وتسلسلك بين المشاركين', 'map'));
  tiles.push(tile('ratings.html', 'star', 'تقييمات المشاركين', 'تقييم البرنامج التدريبي من 10', 'cert'));
  tiles.push(tile('#contact', 'headset', 'تواصل معي', 'الهاتف والبريد', 'svc'));
  document.getElementById('cats').replaceChildren(...tiles);
}

// ===== عرض عنوان واحد بتفاصيله فقط =====
const SECTIONS = ['about', 'certificates', 'library', 'contact'];
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  const det = details[h];
  const sec = SECTIONS.includes(h) && avail[h] ? h : null;
  const open = !!(det || sec);
  document.querySelector('.hx').hidden = open;
  document.querySelector('.banners').hidden = open;
  document.getElementById('cats').hidden = open;
  if (open) document.getElementById('search-results').hidden = true;
  const bar = document.getElementById('detail-bar');
  bar.hidden = !open;
  const box = document.getElementById('detail');
  box.hidden = !det;
  box.replaceChildren(det ? det.node : '');
  for (const id of SECTIONS) document.getElementById(id).hidden = id !== sec;
  document.getElementById('detail-title').textContent = det ? det.title : sec ? document.querySelector(`#${sec} h2`)?.textContent || '' : '';
  document.body.classList.toggle('home-detail', open);
  window.scrollTo({ top: 0 });
}

// ===== البحث في محتوى الموقع =====
const norm = (t) => String(t || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

function setupSearch(lessons) {
  const index = [
    ...lessons.map((l) => ({ title: l.title, sub: l.summary || l.en || '', href: 'learn.html#' + encodeURIComponent(l.id), kind: 'درس', text: [l.title, l.en, l.summary].join(' ') })),
    ...STEPS.map((t, i) => ({ title: `الخطوة ${i + 1}: ${t}`, sub: 'من خريطة التعلم في ثلاثة أيام', href: `roadmap.html#step-${i + 1}`, kind: 'خريطة التعلم', text: t + ' ' + (ROADMAP[i < 2 ? 0 : i < 5 ? 1 : 2].words) })),
    { title: 'مكتبة المتدربين', sub: 'ملفات الدورات المحمية بكلمة مرور', href: 'library.html', kind: 'صفحة', text: 'مكتبة ملفات تحميل كلمة مرور متدربين' }
  ];
  const form = document.getElementById('site-search');
  const box = document.getElementById('search-results');
  const list = document.getElementById('sr-list');
  const title = document.getElementById('sr-title');
  const run = (q) => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) { box.hidden = true; return; }
    const hits = index.filter((it) => { const t = norm(it.text + ' ' + it.title); return words.every((w) => t.includes(w)); });
    title.textContent = hits.length ? `نتائج البحث عن «${q.trim()}»: ${hits.length}` : `لا توجد نتائج عن «${q.trim()}». جرّب كلمة أقصر، مثل: بيانات أو نموذج.`;
    list.replaceChildren(...hits.map((h) => el('li', {}, el('a', { href: h.href },
      el('span', { class: 'sr-kind', text: h.kind }), el('strong', { text: h.title }), el('small', { text: h.sub })))));
    box.hidden = false;
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); run(form.q.value); box.scrollIntoView({ block: 'start' }); });
  form.q.addEventListener('input', () => { if (!form.q.value.trim()) box.hidden = true; });
  document.getElementById('sr-close').addEventListener('click', () => { box.hidden = true; form.q.value = ''; form.q.focus(); });
}

function renderContact(c = {}) {
  const items = [];
  if (c.phone) items.push({ href: 'tel:' + String(c.phone).replace(/[^\d+]/g, ''), label: 'الهاتف', value: c.phone, icon: 'phone', ltr: true });
  if (c.whatsapp) items.push({ href: 'https://wa.me/' + String(c.whatsapp).replace(/\D/g, ''), label: 'واتساب', value: 'راسلني مباشرة', icon: 'whatsapp' });
  if (c.email) items.push({ href: 'mailto:' + c.email, label: 'البريد الإلكتروني', value: c.email, icon: 'mail', ltr: true });
  if (c.linkedin) items.push({ href: c.linkedin, label: 'لينكدإن', value: 'الملف المهني', icon: 'linkedin' });
  if (c.github) items.push({ href: c.github, label: 'GitHub', value: 'المشاريع البرمجية', icon: 'github' });
  document.getElementById('contact-list').replaceChildren(...items.filter((it) => safeUrl(it.href)).map((it) =>
    el('a', { class: 'contact-card', href: safeUrl(it.href), target: /^https?:/.test(it.href) ? '_blank' : null, rel: 'noopener noreferrer' },
      el('span', { class: 'ci' }, icon(it.icon)),
      el('span', {}, el('small', { text: it.label }), el('strong', { class: it.ltr ? 'ltr' : null, text: it.value })))));
}

function setupForm(formspreeId) {
  const form = document.getElementById('contact-form');
  const id = String(formspreeId || '').trim();
  if (!/^[A-Za-z0-9]+$/.test(id)) return;
  form.hidden = false;
  const status = document.getElementById('form-status');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) {
      status.dataset.state = 'error';
      status.textContent = 'أكمل الاسم والبريد والرسالة ثم أعد الإرسال.';
      form.querySelector(':invalid')?.focus();
      return;
    }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    status.dataset.state = '';
    status.textContent = 'جارٍ الإرسال…';
    try {
      const r = await fetch('https://formspree.io/f/' + id, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error();
      form.reset();
      status.dataset.state = 'ok';
      status.textContent = 'وصلت رسالتك. سأرد عليك قريبًا.';
    } catch (err) {
      status.dataset.state = 'error';
      status.textContent = 'لم تُرسل الرسالة. تحقق من اتصالك وأعد المحاولة، أو راسلني عبر واتساب.';
    } finally { btn.disabled = false; }
  });
}

async function main() {
  setupThemeToggle();
  setupMenu();
  setYear();
  let p, lessons = [];
  try {
    [p, lessons] = await Promise.all([loadJSON('assets/data/profile.json'), loadJSON('assets/data/lessons.json').catch(() => [])]);
  } catch (e) {
    bind('bio', 'تعذّر تحميل بيانات الصفحة. افتح الموقع عبر رابطه على الإنترنت.');
    return;
  }
  for (const k of ['name', 'title', 'bio', 'degree']) bind(k, p[k]);
  // نصوص الواجهة: تبقى النصوص الافتراضية إذا لم تُحدَّد في لوحة التحكم
  for (const k of ['eyebrow', 'hero_title', 'hero_text']) if (p[k]) bind(k, p[k]);
  const deg = document.getElementById('about-degree');
  deg.hidden = !p.degree;
  if (p.degree) deg.prepend(icon('grad'));
  renderPhoto(p);
  renderExpertise(p.expertise);
  renderServices(p.services);
  renderCerts(p.certificates);
  if (p.library && p.library.show !== false) {
    bind('library-text', p.library.text);
    avail.library = true;
  }
  renderCats(lessons, p);
  setupSearch(lessons);
  if (lessons.length) {
    document.querySelectorAll('[data-lesson-count]').forEach((n) => { n.textContent = lessons.length + ' دروس'; });
    const nbs = lessons.filter((l) => l.notebook).length;
    document.querySelectorAll('[data-notebook-count]').forEach((n) => { n.textContent = nbs + ' دفاتر جاهزة للتشغيل'; });
  }
  renderContact(p.contact);
  setupForm(p.formspree);
}
main().finally(() => { window.addEventListener('hashchange', route); route(); });
