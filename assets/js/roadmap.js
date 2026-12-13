import { el, icon, safeUrl, loadText, fillChrome, renderMarkdown, colabUrl, splitSections, sectionPager } from './common.js?v=20261213c';

// صفحة خريطة التعلم: المخطط وحده، وكل خطوة تُفتح وحدها
const DAYS = { 1: [1, 2], 2: [3, 4, 5], 3: [6, 7, 8] };
const DAY_NAME = { 1: 'اليوم الأول', 2: 'اليوم الثاني', 3: 'اليوم الثالث' };
const $ = (id) => document.getElementById(id);
let steps = [];
let profile = null;

const dayOf = (n) => Number(Object.keys(DAYS).find((d) => DAYS[d].includes(n)));

async function load() {
  const all = [];
  for (const d of ['1', '2', '3']) {
    const parts = splitSections(renderMarkdown(await loadText(`assets/roadmap/day${d}.md`)));
    // مقدمة اليوم تُضم إلى أول خطوة فيه
    if (parts[0]?.intro && parts[1]) { parts[1].nodes.splice(1, 0, ...parts[0].nodes); parts.shift(); }
    all.push(...parts);
  }
  return all;
}

function show() {
  let h = decodeURIComponent(location.hash.slice(1));
  const dm = /^day-(\d)$/.exec(h);
  if (dm && DAYS[dm[1]]) h = 'step-' + DAYS[dm[1]][0];
  const m = /^step-(\d)$/.exec(h);
  const i = m ? Number(m[1]) - 1 : -1;
  const view = $('step-view');
  const open = i >= 0 && i < steps.length;
  $('map').hidden = open;
  document.querySelector('.learn-intro').hidden = open;
  view.hidden = !open;
  if (!open) { document.title = 'خريطة تعلّم الذكاء الاصطناعي في ثلاثة أيام | ' + (profile?.name || ''); return; }
  const n = i + 1, d = dayOf(n);
  const nb = `notebooks/roadmap-day${d}.ipynb`;
  const colab = colabUrl(profile?.site, nb);
  const hrefOf = (k) => '#step-' + (k + 1);
  document.title = steps[i].title + ' | خريطة التعلم';
  view.dataset.day = String(d);
  view.replaceChildren(
    el('p', { class: 'part-crumb' }, el('a', { href: '#map', text: 'المخطط' }), el('span', { class: 'rm-day-badge', text: DAY_NAME[d] }), el('span', { text: `الخطوة ${n} من ${steps.length}` })),
    el('div', { class: 'prose' }, ...steps[i].nodes),
    el('div', { class: 'lesson-actions rm-nb' },
      el('a', { class: 'btn btn--primary', href: safeUrl(nb), download: `roadmap-day${d}.ipynb` }, icon('download'), `دفتر ${DAY_NAME[d]}`),
      colab ? el('a', { class: 'btn', href: colab, target: '_blank', rel: 'noopener noreferrer' }, icon('external'), 'فتح في Google Colab') : ''),
    sectionPager(steps, i, hrefOf, '#map', 'العودة إلى المخطط'));
  window.scrollTo({ top: 0 });
  view.focus({ preventScroll: true });
}

async function main() {
  profile = await fillChrome();
  try { steps = await load(); }
  catch (e) { $('step-view').replaceChildren(el('p', { text: 'تعذّر تحميل الشرح. أعد تحميل الصفحة.' })); }
  window.addEventListener('hashchange', show);
  show();
}
main();
