import { el, fillChrome } from './common.js?v=20261225a';
import { quizEndpoint, quizCall } from './quizapi.js?v=20261225a';

// صفحة نتائج الاختبار النهائي: يصل إلى المتصفح سطر المشارك نفسه فقط، ولا يُحفظ شيء في الجهاز
const $ = (id) => document.getElementById(id);
const num = (n) => String(Math.round(Number(n) * 100) / 100);

function detailRow(d) {
  // جزء من مجموع يليه: نعرض درجته فقط
  if (!d.max) return el('li', {}, el('span', { class: 'rs-d-name', text: d.name }), el('strong', { text: num(d.score) }));
  const p = d.max ? Math.min(100, d.score / d.max * 100) : 0;
  const fill = el('span', { class: 'rt-crit-fill' });
  fill.style.width = `${p}%`;
  return el('li', {}, el('span', { class: 'rs-d-name', text: d.name }), el('strong', { text: `${num(d.score)} من ${num(d.max)}` }), el('span', { class: 'rt-crit-track', 'aria-hidden': 'true' }, fill));
}
function questionCell(d) {
  const state = d.score >= d.max ? ['is-ok', 'صحيحة', '✓'] : d.score > 0 ? ['is-part', `${num(d.score)} من ${num(d.max)}`, num(d.score)] : ['is-bad', 'خاطئة', '✗'];
  return el('li', { class: state[0] }, el('span', { text: d.name }), el('strong', { 'aria-hidden': 'true', text: state[2] }), el('span', { class: 'visually-hidden', text: state[1] }));
}

function show({ title, result: r }) {
  // إذا كانت التفاصيل سؤالًا سؤالًا (درجة واحدة لكل بند) نعرضها شبكة، وإلا نعرضها محاور بأشرطة
  const perQuestion = r.details.length > 8 && r.details.every((d) => d.max <= 1);
  const ring = el('div', { class: 'qz-ring' }, el('strong', { text: num(r.score) }), el('small', { text: `من ${num(r.total)}` }));
  ring.style.setProperty('--p', r.percent);
  const print = el('button', { class: 'btn', type: 'button', onclick: () => window.print() }, 'طباعة النتيجة');
  const close = el('button', { class: 'btn', type: 'button' }, 'إخفاء النتيجة');
  close.addEventListener('click', () => {
    $('rs-result').replaceChildren(); $('rs-result').hidden = true;
    $('rs-form').reset(); $('rs-form').hidden = false; $('rs-name').focus();
  });
  $('rs-result').replaceChildren(
    el('div', { class: 'card rs-head' }, ring,
      el('div', { class: 'rs-who' }, el('p', { class: 'muted', text: title }), el('h2', { text: r.name }),
        el('p', { text: 'درجة الحضور والمجموع النهائي من 100 يصدرهما قسم التدريب.' })),
      el('div', { class: 'rs-rank' }, el('span', { text: 'تسلسلك' }), el('strong', { text: num(r.rank) }), el('span', { text: `من أصل ${r.count}` }))),
    r.details.length ? el('div', { class: 'card' }, el('h3', { text: 'النتيجة التفصيلية' }),
      el('ul', { class: perQuestion ? 'rs-grid' : 'rs-details' }, ...r.details.map(perQuestion ? questionCell : detailRow))) : '',
    el('div', { class: 'row rs-actions' }, print, close));
  $('rs-form').hidden = true;
  $('rs-result').hidden = false;
  $('rs-result').focus();
}

async function main() {
  const api = quizEndpoint(await fillChrome());
  const st = $('rs-status');
  if (!api) { st.textContent = 'النتائج غير متاحة حاليًا.'; return; }
  try {
    const info = await quizCall(api, { action: 'examInfo' });
    if (!info.open) { st.textContent = 'لم تُعلن النتائج بعد. ستظهر هنا فور اعتمادها من المدرب.'; return; }
    $('rs-title').textContent = info.title;
  } catch (e) { st.textContent = /طلب غير معروف/.test(e.message) ? 'لم تُعلن النتائج بعد.' : e.message; return; }
  st.hidden = true;
  $('rs-form').hidden = false;
  $('rs-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('rs-error'), btn = $('rs-send');
    const name = $('rs-name').value.replace(/\s+/g, ' ').trim(), number = $('rs-number').value.trim();
    err.textContent = '';
    if (!name.includes(' ')) { err.textContent = 'اكتب اسمك الثلاثي.'; $('rs-name').focus(); return; }
    if (!number) { err.textContent = 'اكتب رقمك الوظيفي.'; $('rs-number').focus(); return; }
    btn.disabled = true; btn.textContent = 'جارٍ البحث…';
    try { show(await quizCall(api, { action: 'examLookup', name, number })); }
    catch (er) { err.textContent = er.message; }
    finally { btn.disabled = false; btn.textContent = 'اعرض نتيجتي'; }
  });
}
main();
