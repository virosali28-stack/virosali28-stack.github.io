import { el, icon, safeUrl, loadJSON, setupThemeToggle, setupMenu, setYear } from './common.js';

function bind(key, value) {
  document.querySelectorAll(`[data-bind="${key}"]`).forEach((n) => { n.textContent = value || ''; });
}

function renderPhoto(p) {
  const img = document.getElementById('hero-photo');
  const src = safeUrl(p.hero_image);
  if (src) img.src = src;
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
  document.getElementById('certificates').hidden = !real.length;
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

function renderPath(lessons = []) {
  document.getElementById('path').replaceChildren(...lessons.map((l) =>
    el('li', {}, el('a', { href: 'learn.html#' + encodeURIComponent(l.id) },
      el('div', { class: 'path-img' }, safeUrl(l.cover) ? el('img', { src: safeUrl(l.cover), alt: '', loading: 'lazy', decoding: 'async' }) : null),
      el('div', { class: 'path-body' },
        el('span', { class: 'path-step' }, el('span', { class: 'level', 'data-level': l.level, text: l.level }), el('span', { text: (l.minutes || '') + ' دقيقة' })),
        el('h3', { text: l.title }),
        l.en ? el('span', { class: 'en', text: l.en }) : null,
        el('p', { text: l.summary || '' }))))));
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
  renderPath(lessons);
  if (lessons.length) {
    document.querySelectorAll('[data-lesson-count]').forEach((n) => { n.textContent = lessons.length + ' دروس'; });
    const nbs = lessons.filter((l) => l.notebook).length;
    document.querySelectorAll('[data-notebook-count]').forEach((n) => { n.textContent = nbs + ' دفاتر Jupyter'; });
  }
  renderContact(p.contact);
  setupForm(p.formspree);
  if (p.library && p.library.show !== false) {
    bind('library-text', p.library.text);
    document.getElementById('library').hidden = false;
  }
  try { if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView(); } catch (e) {}
}
main();
