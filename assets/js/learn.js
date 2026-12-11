import { el, icon, safeUrl, loadJSON, loadText, fillChrome, renderMarkdown, colabUrl } from './common.js';
import { renderNotebook } from './preview.js';

const $ = (id) => document.getElementById(id);
let lessons = [];
let profile = null;

function card(l) {
  return el('li', {}, el('a', { href: '#' + encodeURIComponent(l.id) },
    el('div', { class: 'path-img' }, safeUrl(l.cover) ? el('img', { src: safeUrl(l.cover), alt: '', loading: 'lazy' }) : null),
    el('div', { class: 'path-body' },
      el('span', { class: 'path-step' }, el('span', { class: 'level', 'data-level': l.level, text: l.level }), el('span', { text: l.minutes + ' دقيقة' })),
      el('h3', { text: l.title }),
      l.en ? el('span', { class: 'en', text: l.en }) : null,
      el('p', { text: l.summary }))));
}

function renderNav(current) {
  $('lesson-list').replaceChildren(...lessons.map((l) =>
    el('li', {}, el('a', { href: '#' + encodeURIComponent(l.id), 'aria-current': l.id === current ? 'page' : null, text: l.title }))));
  $('lesson-list').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

async function showLesson(id) {
  const idx = lessons.findIndex((l) => l.id === id);
  renderNav(idx >= 0 ? id : null);
  if (idx < 0) {
    $('overview').hidden = false;
    $('lesson-view').hidden = true;
    $('intro').hidden = false;
    document.title = 'دروس الذكاء الاصطناعي بالعربية | ' + (profile?.name || '');
    return;
  }
  const l = lessons[idx];
  $('overview').hidden = true;
  $('intro').hidden = true;
  $('lesson-view').hidden = false;
  document.title = l.title + ' | ' + (profile?.name || '');
  $('l-en').textContent = l.en || '';
  $('l-title').textContent = l.title;
  $('l-summary').textContent = l.summary || '';
  $('l-meta').replaceChildren(
    el('span', { class: 'level', 'data-level': l.level, text: l.level }),
    el('span', { text: 'الدرس ' + (idx + 1) + ' من ' + lessons.length }),
    el('span', { text: 'نحو ' + l.minutes + ' دقيقة' }));

  const nb = safeUrl(l.notebook);
  const colab = colabUrl(profile?.site, l.notebook);
  $('l-actions').replaceChildren(...[
    nb ? el('a', { class: 'btn btn--primary', href: nb, download: l.notebook.split('/').pop() }, icon('download'), 'تحميل دفتر Jupyter') : null,
    colab ? el('a', { class: 'btn', href: colab, target: '_blank', rel: 'noopener noreferrer' }, icon('external'), 'فتح في Google Colab') : null].filter(Boolean));

  $('l-body').replaceChildren(el('p', { class: 'muted', text: 'جارٍ تحميل الدرس…' }));
  try {
    const md = await loadText(l.content);
    if (lessons[idx] !== l) return;
    const nbBox = el('div', { class: 'nb-box', hidden: true });
    const nbBtn = nb ? el('button', { class: 'btn', type: 'button' }, icon('notebook'), 'معاينة دفتر Jupyter هنا') : null;
    nbBtn?.addEventListener('click', async () => {
      if (!nbBox.hidden) { nbBox.hidden = true; nbBtn.lastChild.textContent = 'معاينة دفتر Jupyter هنا'; return; }
      nbBox.hidden = false; nbBtn.lastChild.textContent = 'إخفاء الدفتر';
      if (!nbBox.childElementCount) {
        nbBox.append(el('p', { class: 'muted', text: 'جارٍ تحميل الدفتر…' }));
        try { nbBox.replaceChildren(renderNotebook(await loadJSON(l.notebook))); }
        catch (e) { nbBox.replaceChildren(el('p', { text: 'تعذّر تحميل الدفتر.' })); }
      }
      nbBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('l-body').replaceChildren(...renderMarkdown(md),
      nbBtn ? el('div', { class: 'nb-section' }, el('h2', { text: 'الدفتر الكامل' }), el('p', { class: 'muted', text: 'كل خلايا الكود مع مخرجاتها الحقيقية ورسومها، كما تظهر في Jupyter.' }), nbBtn, nbBox) : '',
      el('div', { class: 'notice notice--gold' },
        el('strong', { text: 'جرّب بنفسك: ' }),
        'كل أمثلة هذا الدرس موجودة كاملة في دفتر Jupyter مع مخرجاتها. حمّله وافتحه في Jupyter أو VS Code، أو ارفعه إلى Google Colab وشغّل الخلايا بالترتيب.'));
  } catch (e) {
    $('l-body').replaceChildren(el('p', { text: 'تعذّر تحميل محتوى الدرس. أعد تحميل الصفحة.' }));
  }
  const prev = lessons[idx - 1], next = lessons[idx + 1];
  $('l-pager').replaceChildren(...[
    prev ? el('a', { href: '#' + prev.id }, el('small', { text: 'الدرس السابق' }), el('strong', { text: prev.title })) : el('span'),
    next ? el('a', { class: 'next', href: '#' + next.id }, el('small', { text: 'الدرس التالي' }), el('strong', { text: next.title })) : null].filter(Boolean));
}

async function route() {
  const id = decodeURIComponent(location.hash.slice(1));
  await showLesson(id);
  if (id) { window.scrollTo({ top: 0 }); $('lesson').focus({ preventScroll: true }); }
}

async function main() {
  profile = await fillChrome();
  try { lessons = await loadJSON('assets/data/lessons.json'); } catch (e) { lessons = []; }
  $('path').replaceChildren(...lessons.map(card));
  window.addEventListener('hashchange', route);
  route();
}
main();
