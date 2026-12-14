import { el, fillChrome } from './common.js?v=20261214b';
import { quizEndpoint, quizCall } from './quizapi.js?v=20261214b';

// صفحة تقييمات المشاركين: ملخص التقييمات من 10، وآراء المشاركين، واستمارة التقييم
const $ = (id) => document.getElementById(id);
let API = '';
let info = null;
let shown = 0;
const PAGE = 6;

const fmt = (n) => String(Math.round(n * 10) / 10);
const level = (v) => (v >= 9 ? 'ممتاز' : v >= 7 ? 'جيد جدًا' : v >= 5 ? 'جيد' : v >= 3 ? 'مقبول' : 'ضعيف');

/* ================= الملخص ================= */
function drawSummary() {
  const s = info.stats;
  $('rt-avg').textContent = s.count ? fmt(s.avg) : '—';
  $('rt-count').textContent = s.count ? `${level(s.avg)} · ${s.count === 1 ? 'تقييم واحد' : s.count === 2 ? 'تقييمان' : s.count + (s.count <= 10 ? ' تقييمات' : ' تقييمًا')}` : 'لا توجد تقييمات بعد. كن أول من يقيّم.';
  const max = Math.max(1, ...s.dist);
  const rows = [];
  for (let v = 10; v >= 1; v--) {
    const n = s.dist[v - 1];
    const fill = el('span', { class: 'rt-dist-fill' });
    fill.style.width = `${Math.round(n / max * 100)}%`;
    rows.push(el('div', { class: 'rt-dist-row' }, el('span', { class: 'rt-dist-v', text: String(v) }), el('span', { class: 'rt-dist-track' }, fill), el('span', { class: 'rt-dist-n', text: String(n) })));
  }
  $('rt-dist').replaceChildren(el('h3', { text: 'توزيع التقييم العام' }), ...rows);
  $('rt-dist').setAttribute('aria-label', 'توزيع التقييمات: ' + s.dist.map((n, k) => `${k + 1}: ${n}`).join('، '));
  $('rt-crit').replaceChildren(el('h3', { text: 'متوسط كل محور من 10' }), ...s.criteria.map((c) => {
    const fill = el('span', { class: 'rt-crit-fill' });
    fill.style.width = `${c.avg * 10}%`;
    return el('div', { class: 'rt-crit-row' }, el('span', { class: 'rt-crit-name', text: c.name }), el('span', { class: 'rt-crit-track' }, fill), el('strong', { text: c.count ? fmt(c.avg) : '—' }));
  }));
}

function reviewCard(r) {
  const d = new Date(r.time);
  return el('article', { class: 'rt-card' },
    el('header', {}, el('span', { class: 'rt-av', 'aria-hidden': 'true', text: r.name.slice(0, 1) }),
      el('div', {}, el('strong', { text: r.name }), el('small', { text: [info.programs.length > 1 ? r.program : '', isNaN(d) ? '' : d.toLocaleDateString('ar-IQ', { year: 'numeric', month: 'long' })].filter(Boolean).join(' · ') })),
      el('span', { class: 'rt-badge', text: `${r.overall}/10` })),
    el('p', { text: r.comment }));
}

function drawReviews(reset) {
  if (reset) { shown = 0; $('rt-list').replaceChildren(); }
  const next = info.reviews.slice(shown, shown + PAGE);
  shown += next.length;
  if (!info.reviews.length) $('rt-list').replaceChildren(el('p', { class: 'muted', text: 'لم تُنشر آراء مكتوبة بعد.' }));
  else $('rt-list').append(...next.map(reviewCard));
  $('rt-more').hidden = shown >= info.reviews.length;
}

async function load(program = '') {
  info = await quizCall(API, { action: 'ratingInfo', program });
  drawSummary();
  drawReviews(true);
  $('rt-open').hidden = !info.open;
}

/* ================= استمارة التقييم ================= */
function scale(name, labelId, onPick) {
  const box = el('div', { class: 'rt-scale', role: 'radiogroup', 'aria-labelledby': labelId });
  for (let v = 1; v <= 10; v++) {
    const id = `${name}-${v}`;
    const inp = el('input', { type: 'radio', name, id, value: String(v), class: 'visually-hidden' });
    inp.addEventListener('change', () => onPick(v));
    box.append(inp, el('label', { for: id, text: String(v), title: level(v) }));
  }
  return el('div', { class: 'rt-scale-wrap' }, box, el('div', { class: 'rt-scale-ends', 'aria-hidden': 'true' }, el('span', { text: 'ضعيف جدًا' }), el('span', { text: 'ممتاز' })));
}

function openForm() {
  const form = { name: '', program: info.programs.length === 1 ? info.programs[0] : '', overall: 0, criteria: {}, comment: '', consent: true };
  const nameIn = el('input', { class: 'input', id: 'rt-name', autocomplete: 'name', maxlength: '80', placeholder: 'مثال: محمد علي حسن' });
  try { nameIn.value = localStorage.getItem('quiz-name') || ''; } catch (e) {}
  const prog = el('select', { class: 'input', id: 'rt-prog' }, el('option', { value: '', text: 'اختر البرنامج…' }), ...info.programs.map((p) => el('option', { value: p, text: p })));
  prog.value = form.program;
  const comment = el('textarea', { class: 'input', id: 'rt-comment', rows: '4', maxlength: '1000', placeholder: 'ما الذي أعجبك؟ وما الذي تقترح تحسينه؟' });
  const consent = el('input', { type: 'checkbox', id: 'rt-consent' });
  consent.checked = true;
  $('rt-form').onsubmit = async (e) => {
    e.preventDefault();
    form.name = nameIn.value.replace(/\s+/g, ' ').trim();
    form.program = prog.value;
    form.comment = comment.value.trim();
    form.consent = consent.checked;
    const st = $('rt-form-status');
    if (form.name.length < 3 || !form.name.includes(' ')) { st.textContent = 'اكتب اسمك الكامل: الاسم الأول واسم الأب على الأقل.'; nameIn.focus(); return; }
    if (!form.program) { st.textContent = 'اختر البرنامج التدريبي.'; prog.focus(); return; }
    if (!form.overall) { st.textContent = 'اختر تقييمك العام من 1 إلى 10.'; return; }
    const missing = info.criteria.find((c) => !form.criteria[c]);
    if (missing) { st.textContent = `قيّم محور «${missing}».`; return; }
    const btn = $('rt-send');
    btn.disabled = true; btn.textContent = 'جارٍ الإرسال…'; st.textContent = '';
    try {
      const r = await quizCall(API, { action: 'ratingSubmit', ...form });
      try { localStorage.setItem('quiz-name', form.name); } catch (er) {}
      $('rt-form-body').replaceChildren(el('div', { class: 'rt-thanks' },
        el('strong', { text: `شكرًا لك يا ${form.name.split(' ')[0]}` }),
        el('p', { text: r.published ? 'وصل تقييمك ونُشر رأيك في الصفحة.' : form.comment && form.consent ? 'وصل تقييمك، ويُنشر رأيك بعد مراجعة المدرب.' : 'وصل تقييمك، وأُضيف إلى متوسط التقييمات.' })));
      btn.hidden = true;
      load($('rt-program').value).catch(() => {});
    } catch (er) { st.textContent = er.message; }
    finally { btn.disabled = false; btn.textContent = 'إرسال التقييم'; }
  };
  $('rt-send').hidden = false;
  $('rt-form-status').textContent = '';
  $('rt-form-body').replaceChildren(
    el('div', { class: 'field' }, el('label', { for: 'rt-name', text: 'اسمك الكامل' }), nameIn, el('p', { class: 'hint', text: 'لا يظهر للزوار إلا اسمك الأول، ومع رأيك المكتوب فقط إذا وافقت على نشره.' })),
    info.programs.length > 1 ? el('div', { class: 'field' }, el('label', { for: 'rt-prog', text: 'البرنامج التدريبي' }), prog) : el('p', { class: 'rt-prog-one' }, 'البرنامج: ', el('strong', { text: info.programs[0] })),
    el('fieldset', { class: 'rt-q rt-q--main' }, el('legend', { id: 'rt-l-overall', text: 'تقييمك العام للبرنامج' }), scale('overall', 'rt-l-overall', (v) => { form.overall = v; })),
    el('fieldset', { class: 'rt-q' }, el('legend', { text: 'قيّم كل محور' }),
      ...info.criteria.map((c, k) => el('div', { class: 'rt-crit-q' }, el('p', { id: `rt-l-c${k}`, text: c }), scale(`c${k}`, `rt-l-c${k}`, (v) => { form.criteria[c] = v; })))),
    el('div', { class: 'field' }, el('label', { for: 'rt-comment', text: 'رأيك في البرنامج (اختياري)' }), comment),
    el('label', { class: 'row qa-check', for: 'rt-consent' }, consent, el('span', { text: 'أوافق على نشر رأيي في هذه الصفحة مع اسمي الأول' })));
  $('rt-dlg').showModal();
  $('rt-form-body').scrollTop = 0;
  nameIn.focus();
}

/* ================= تشغيل الصفحة ================= */
async function main() {
  const profile = await fillChrome();
  API = quizEndpoint(profile);
  const st = $('rt-status');
  if (!API) { st.textContent = 'التقييمات غير متاحة حاليًا.'; return; }
  try {
    await load();
    const sel = $('rt-program');
    if (info.programs.length > 1) {
      sel.replaceChildren(el('option', { value: '', text: 'كل البرامج' }), ...info.programs.map((p) => el('option', { value: p, text: p })));
      $('rt-filter-wrap').hidden = false;
      sel.addEventListener('change', () => load(sel.value).catch((e) => { st.hidden = false; st.textContent = e.message; }));
    }
    st.hidden = true;
    $('rt-content').hidden = false;
  } catch (e) { st.textContent = e.message; return; }
  $('rt-open').addEventListener('click', openForm);
  $('rt-more').addEventListener('click', () => drawReviews(false));
  $('rt-close').addEventListener('click', () => $('rt-dlg').close());
}
main();
