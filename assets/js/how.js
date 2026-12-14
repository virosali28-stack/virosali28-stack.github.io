import { el, icon, safeUrl, loadText, fillChrome, renderMarkdown, colabUrl, splitSections, sectionPager } from './common.js?v=20261214b';

// صفحة «كيف تتعلم الآلة»: المواضيع الرئيسية، وكل موضوع يُفتح وحده
const $ = (id) => document.getElementById(id);
const NB = 'notebooks/learning-types.ipynb';
let parts = [];
let profile = null;

function show() {
  const k = parseInt(decodeURIComponent(location.hash.slice(1)), 10);
  const i = Number.isFinite(k) ? k - 1 : -1;
  const open = i >= 0 && i < parts.length;
  $('how-topics').hidden = open;
  $('how-intro').hidden = open;
  const view = $('part-view');
  view.hidden = !open;
  if (!open) { document.title = 'كيف تتعلم الآلة؟ | ' + (profile?.name || ''); return; }
  const colab = colabUrl(profile?.site, NB);
  const hrefOf = (n) => '#' + (n + 1);
  document.title = parts[i].title + ' | كيف تتعلم الآلة؟';
  view.replaceChildren(
    el('p', { class: 'part-crumb' }, el('a', { href: '#top', text: 'أنواع التعلم' }), el('span', { text: `الموضوع ${i + 1} من ${parts.length}` })),
    el('div', { class: 'prose' }, ...parts[i].nodes),
    el('div', { class: 'lesson-actions rm-nb' },
      el('a', { class: 'btn btn--primary', href: safeUrl(NB), download: 'learning-types.ipynb' }, icon('download'), 'دفتر Jupyter للأمثلة'),
      colab ? el('a', { class: 'btn', href: colab, target: '_blank', rel: 'noopener noreferrer' }, icon('external'), 'فتح في Google Colab') : ''),
    sectionPager(parts, i, hrefOf, '#top', 'كل المواضيع'));
  window.scrollTo({ top: 0 });
  view.focus({ preventScroll: true });
}

async function main() {
  profile = await fillChrome();
  try { parts = splitSections(renderMarkdown(await loadText('assets/lessons/learning-types.md'))); }
  catch (e) { $('part-view').replaceChildren(el('p', { text: 'تعذّر تحميل الشرح. أعد تحميل الصفحة.' })); }
  window.addEventListener('hashchange', show);
  show();
}
main();
