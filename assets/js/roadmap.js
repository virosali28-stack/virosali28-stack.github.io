import { el, icon, safeUrl, loadText, fillChrome, renderMarkdown, colabUrl } from './common.js';

// صفحة خريطة التعلم: تحميل شرح الأيام الثلاثة وأزرار دفاترها
async function main() {
  const profile = await fillChrome();
  await Promise.all(['1', '2', '3'].map(async (d) => {
    const nb = `notebooks/roadmap-day${d}.ipynb`;
    const colab = colabUrl(profile?.site, nb);
    document.getElementById(`day-${d}-actions`).replaceChildren(...[
      el('a', { class: 'btn btn--primary', href: safeUrl(nb), download: `roadmap-day${d}.ipynb` }, icon('download'), 'تحميل دفتر اليوم'),
      colab ? el('a', { class: 'btn', href: colab, target: '_blank', rel: 'noopener noreferrer' }, icon('external'), 'فتح في Google Colab') : null
    ].filter(Boolean));
    const body = document.getElementById(`day-${d}-body`);
    try { body.replaceChildren(...renderMarkdown(await loadText(`assets/roadmap/day${d}.md`))); }
    catch (e) { body.replaceChildren(el('p', { text: 'تعذّر تحميل الشرح. أعد تحميل الصفحة.' })); }
  }));
  // بعد تحميل المحتوى ننتقل إلى الخطوة المطلوبة في الرابط
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
}
main();
