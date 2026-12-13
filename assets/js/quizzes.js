import { el, icon, safeUrl, fillChrome, toast } from './common.js?v=20261213c';
import { quizEndpoint, quizCall, dayName } from './quizapi.js?v=20261213c';

// صفحة الاختبارات: قائمة الاختبارات، ونافذة الأسئلة، والنتيجة
const $ = (id) => document.getElementById(id);
let API = '';
let run = null; // { quiz, name, answers, i, started, timer, order, done }

/* ================= قائمة الاختبارات ================= */
function metaText(q) {
  const meta = [q.count === 1 ? 'سؤال واحد' : q.count === 2 ? 'سؤالان' : `${q.count} ${q.count < 11 ? 'أسئلة' : 'سؤالًا'}`];
  meta.push(q.duration ? `${q.duration} دقيقة` : 'بلا وقت محدد');
  if (q.passMark) meta.push(`النجاح من ${q.passMark}%`);
  return meta;
}
function quizCard(q) {
  const meta = metaText(q);
  const btn = el('button', { class: 'btn btn--primary', type: 'button' }, 'ابدأ الاختبار', icon('arrow'));
  btn.addEventListener('click', () => askName(q));
  return el('article', { class: 'qz-card' },
    el('span', { class: 'qz-day', text: dayName(q.day) }),
    el('h2', { text: q.title }),
    q.description ? el('p', { class: 'muted', text: q.description }) : null,
    el('ul', { class: 'qz-meta' }, ...meta.map((m) => el('li', { text: m }))),
    btn);
}

async function loadList() {
  const st = $('qz-status');
  if (!API) { st.textContent = 'الاختبارات غير متاحة حاليًا. سيعلن المدرب عنها عند فتحها.'; return; }
  try {
    const { quizzes } = await quizCall(API, { action: 'list' });
    if (!quizzes.length) { st.textContent = 'لا توجد اختبارات مفتوحة الآن. ارجع إلى هذه الصفحة عندما يطلب منك المدرب ذلك.'; return; }
    st.hidden = true;
    $('qz-list').replaceChildren(...quizzes.map(quizCard));
  } catch (e) { st.textContent = e.message; }
}

/* ================= نافذة الاسم ================= */
let pending = null;
function askName(q) {
  pending = q;
  $('name-day').textContent = dayName(q.day);
  $('name-title').textContent = q.title;
  $('name-meta').textContent = metaText(q).join('، ');
  $('name-status').textContent = '';
  try { $('trainee-name').value = localStorage.getItem('quiz-name') || ''; } catch (e) {}
  $('name-dlg').showModal();
  $('trainee-name').focus();
}

async function startQuiz(e) {
  e.preventDefault();
  const name = $('trainee-name').value.replace(/\s+/g, ' ').trim();
  if (name.length < 3 || !name.includes(' ')) { $('name-status').textContent = 'اكتب اسمك الكامل: الاسم الأول واسم الأب على الأقل.'; return; }
  const btn = $('start-btn');
  btn.disabled = true; btn.textContent = 'جارٍ فتح الأسئلة…';
  try {
    const { quiz } = await quizCall(API, { action: 'get', id: pending.id });
    try { localStorage.setItem('quiz-name', name); } catch (er) {}
    const order = quiz.questions.map((_, k) => k);
    if (quiz.shuffle) for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
    run = { quiz, name, answers: {}, i: 0, started: Date.now(), timer: null, order, done: false, touched: new Set() };
    // للترتيب: الترتيب الابتدائي كما أرسله الخادم
    for (const q of quiz.questions) if (q.type === 'order') run.answers[q.id] = q.items.map((it) => it.id);
    $('name-dlg').close();
    openRun();
  } catch (er) {
    $('name-status').textContent = er.message;
  } finally { btn.disabled = false; btn.textContent = 'ابدأ الاختبار'; }
}

/* ================= نافذة الأسئلة ================= */
const current = () => run.quiz.questions[run.order[run.i]];
function answered(q) {
  const a = run.answers[q.id];
  if (q.type === 'multi') return Array.isArray(a) && a.length > 0;
  if (q.type === 'match') return Array.isArray(a) && a.every((x) => x !== null && x !== undefined && x !== '');
  if (q.type === 'order') return run.touched.has(q.id);
  return a !== undefined && a !== null && String(a).trim() !== '';
}

function openRun() {
  $('run-title').textContent = run.quiz.title;
  $('run-who').textContent = `${dayName(run.quiz.day)} · ${run.name}`;
  const dlg = $('run-dlg');
  dlg.showModal();
  if (run.quiz.duration) {
    const end = run.started + run.quiz.duration * 60000;
    const tick = () => {
      const left = Math.max(0, end - Date.now());
      const m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
      $('run-timer').textContent = `${m}:${String(s).padStart(2, '0')}`;
      $('run-timer').classList.toggle('qz-timer--low', left < 60000);
      if (left <= 0) { clearInterval(run.timer); submit(true); }
    };
    $('run-timer').hidden = false; tick();
    run.timer = setInterval(tick, 1000);
  } else $('run-timer').hidden = true;
  drawQuestion();
}

function choice(type, name, value, label, checked, onChange) {
  const id = name + '-' + value;
  const inp = el('input', { type, name, id, value: String(value) });
  inp.checked = !!checked;
  inp.addEventListener('change', onChange);
  return el('label', { class: 'qz-opt', for: id }, inp, el('span', { text: label }));
}

function questionBody(q) {
  const A = run.answers;
  const set = (v) => { A[q.id] = v; drawDots(); };
  const nm = 'q' + q.id;
  switch (q.type) {
    case 'mcq':
      return el('div', { class: 'qz-opts', role: 'radiogroup' }, ...q.options.map((o, k) => choice('radio', nm, k, o, A[q.id] === k, () => set(k))));
    case 'multi':
      return el('div', {}, el('p', { class: 'hint', text: 'اختر كل الإجابات الصحيحة.' }),
        el('div', { class: 'qz-opts' }, ...q.options.map((o, k) => choice('checkbox', nm, k, o, (A[q.id] || []).includes(k), (e) => {
          const cur = new Set(A[q.id] || []);
          if (e.target.checked) cur.add(k); else cur.delete(k);
          set([...cur].sort((x, y) => x - y));
        }))));
    case 'tf':
      return el('div', { class: 'qz-opts qz-opts--tf', role: 'radiogroup' },
        choice('radio', nm, 'true', 'صح', A[q.id] === true, () => set(true)),
        choice('radio', nm, 'false', 'خطأ', A[q.id] === false, () => set(false)));
    case 'short':
    case 'number': {
      const inp = el('input', { class: 'input qz-text', id: nm, type: 'text', inputmode: q.type === 'number' ? 'decimal' : null, dir: q.type === 'number' ? 'ltr' : 'auto', autocomplete: 'off', placeholder: q.type === 'number' ? 'اكتب الرقم' : 'اكتب إجابتك' });
      inp.value = A[q.id] ?? '';
      inp.addEventListener('input', () => set(inp.value));
      return el('div', { class: 'qz-textrow' }, el('label', { class: 'visually-hidden', for: nm, text: 'إجابتك' }), inp, q.unit ? el('span', { class: 'qz-unit', text: q.unit }) : null);
    }
    case 'order': {
      const list = el('ol', { class: 'qz-order' });
      const byId = new Map(q.items.map((it) => [it.id, it.text]));
      const draw = () => {
        const ids = A[q.id];
        list.replaceChildren(...ids.map((id, k) => el('li', {},
          el('span', { class: 'qz-order-n', text: String(k + 1) }), el('span', { class: 'qz-order-t', text: byId.get(id) }),
          el('span', { class: 'qz-order-btns' },
            el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'تحريك لأعلى', disabled: k === 0 || null, onclick: () => { [ids[k - 1], ids[k]] = [ids[k], ids[k - 1]]; run.touched.add(q.id); draw(); drawDots(); } }, icon('up')),
            el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'تحريك لأسفل', disabled: k === ids.length - 1 || null, onclick: () => { [ids[k + 1], ids[k]] = [ids[k], ids[k + 1]]; run.touched.add(q.id); draw(); drawDots(); } }, icon('down'))))));
      };
      draw();
      const keep = el('button', { class: 'btn btn--small', type: 'button' }, 'الترتيب صحيح');
      keep.addEventListener('click', () => { run.touched.add(q.id); drawDots(); toast('حُفظ ترتيبك'); });
      return el('div', {}, el('p', { class: 'hint', text: 'استخدم السهمين لترتيب العناصر من الأول إلى الأخير. إذا كان الترتيب صحيحًا كما هو فاضغط «الترتيب صحيح».' }), list, keep);
    }
    case 'match': {
      if (!Array.isArray(A[q.id])) A[q.id] = q.lefts.map(() => '');
      return el('div', { class: 'qz-match' }, el('p', { class: 'hint', text: 'اختر لكل عنصر ما يناسبه.' }),
        ...q.lefts.map((left, k) => {
          const id = `${nm}-m${k}`;
          const sel = el('select', { class: 'input', id },
            el('option', { value: '', text: 'اختر…' }), ...q.rights.map((r) => el('option', { value: String(r.id), text: r.text })));
          sel.value = A[q.id][k] === '' ? '' : String(A[q.id][k]);
          sel.addEventListener('change', () => { A[q.id][k] = sel.value === '' ? '' : Number(sel.value); drawDots(); });
          return el('div', { class: 'qz-match-row' }, el('label', { for: id, text: left }), sel);
        }));
    }
    default: return el('p', { text: 'نوع سؤال غير مدعوم.' });
  }
}

function drawDots() {
  const dots = document.querySelector('.qz-dots');
  if (!dots) return;
  [...dots.children].forEach((b, k) => {
    const q = run.quiz.questions[run.order[k]];
    b.classList.toggle('is-done', answered(q));
    b.classList.toggle('is-cur', k === run.i);
  });
  const n = run.quiz.questions.length;
  const done = run.quiz.questions.filter(answered).length;
  $('run-bar').style.width = `${Math.round(done / n * 100)}%`;
}

function drawQuestion() {
  const n = run.quiz.questions.length;
  const q = current();
  const img = safeUrl(q.image);
  $('run-body').replaceChildren(
    el('p', { class: 'qz-qn' }, el('span', { text: `السؤال ${run.i + 1} من ${n}` }), el('span', { class: 'qz-pts', text: `${q.points} ${q.points === 1 ? 'درجة' : q.points === 2 ? 'درجتان' : 'درجات'}` })),
    el('h3', { class: 'qz-q', text: q.text }),
    img ? el('img', { class: 'qz-img', src: img, alt: '' }) : '',
    questionBody(q));
  const prev = el('button', { class: 'btn', type: 'button', disabled: run.i === 0 || null }, 'السابق');
  prev.addEventListener('click', () => { run.i--; drawQuestion(); });
  const last = run.i === n - 1;
  const next = el('button', { class: 'btn btn--primary', type: 'button' }, last ? 'إنهاء الاختبار وإرسال الإجابات' : 'التالي');
  next.addEventListener('click', () => { if (last) submit(false); else { run.i++; drawQuestion(); } });
  const dots = el('div', { class: 'qz-dots', role: 'group', 'aria-label': 'الانتقال إلى سؤال' }, ...run.order.map((_, k) => {
    const b = el('button', { type: 'button', text: String(k + 1), 'aria-label': `السؤال ${k + 1}` });
    b.addEventListener('click', () => { run.i = k; drawQuestion(); });
    return b;
  }));
  $('run-foot').replaceChildren(dots, el('div', { class: 'qz-nav' }, prev, next));
  drawDots();
  $('run-body').scrollTop = 0;
  $('run-body').focus({ preventScroll: true });
}

async function submit(auto) {
  if (run.done) return;
  const missing = run.quiz.questions.filter((q) => !answered(q)).length;
  if (!auto && missing && !confirm(`لم تُجب عن ${missing} من الأسئلة. هل تريد الإرسال الآن؟`)) return;
  run.done = true;
  clearInterval(run.timer);
  $('run-foot').replaceChildren();
  $('run-body').replaceChildren(el('div', { class: 'qz-sending' }, el('span', { class: 'spinner', 'aria-hidden': 'true' }), el('p', { text: auto ? 'انتهى الوقت. جارٍ إرسال إجاباتك وتصحيحها…' : 'جارٍ إرسال إجاباتك وتصحيحها…' })));
  const body = { action: 'submit', id: run.quiz.id, name: run.name, answers: run.answers, seconds: Math.round((Date.now() - run.started) / 1000) };
  let res = null, err = null;
  for (let k = 0; k < 3 && !res; k++) {
    try { res = await quizCall(API, body); } catch (e) { err = e; if (/سبق|مغلق|اسمك/.test(e.message)) break; await new Promise((r) => setTimeout(r, 1500 * (k + 1))); }
  }
  if (!res) {
    run.done = false;
    const retry = el('button', { class: 'btn btn--primary', type: 'button' }, 'إعادة الإرسال');
    retry.addEventListener('click', () => submit(true));
    $('run-body').replaceChildren(el('div', { class: 'notice notice--gold' }, el('strong', { text: 'لم تُرسَل الإجابات. ' }), err?.message || '', ' إجاباتك محفوظة في هذه النافذة، فلا تغلقها.'), retry);
    return;
  }
  showResult(res);
}

function showResult(r) {
  const pct = Math.round(r.percent);
  const ring = el('div', { class: 'qz-ring' + (r.passed ? ' is-pass' : ' is-fail'), role: 'img', 'aria-label': `النسبة ${pct}%` },
    el('strong', { text: pct + '%' }), el('small', { text: `${r.score} من ${r.total}` }));
  ring.style.setProperty('--p', String(pct));
  const items = [];
  if (r.review) {
    const byId = new Map(run.quiz.questions.map((q) => [q.id, q]));
    run.order.forEach((k, idx) => {
      const q = run.quiz.questions[k];
      const rv = r.review.find((x) => x.id === q.id);
      if (!rv || !byId.has(q.id)) return;
      const state = rv.correct ? 'ok' : rv.earned > 0 ? 'part' : 'bad';
      items.push(el('details', { class: 'qz-rev qz-rev--' + state },
        el('summary', {}, el('span', { class: 'qz-rev-n', text: String(idx + 1) }), el('span', { class: 'qz-rev-q', text: q.text }),
          el('span', { class: 'qz-rev-s', text: state === 'ok' ? 'صحيحة' : state === 'part' ? `جزئية ${rv.earned}/${rv.points}` : 'خاطئة' })),
        el('p', {}, el('strong', { text: 'الإجابة الصحيحة: ' }), rv.answer || '—'),
        rv.explanation ? el('p', { class: 'muted', text: rv.explanation }) : null));
    });
  }
  const close = el('button', { class: 'btn btn--primary', type: 'button' }, 'إغلاق');
  close.addEventListener('click', () => { $('run-dlg').close(); });
  $('run-title').textContent = 'نتيجتك في ' + run.quiz.title;
  $('run-timer').hidden = true;
  $('run-bar').style.width = '100%';
  $('run-body').replaceChildren(
    el('div', { class: 'qz-result' }, ring,
      el('div', {}, el('h3', { text: r.passed ? `أحسنت يا ${r.name.split(' ')[0]}، نجحت في الاختبار` : `شكرًا يا ${r.name.split(' ')[0]}، لم تصل إلى درجة النجاح هذه المرة` }),
        el('p', { class: 'muted', text: r.passMark ? `درجة النجاح ${r.passMark}%. سُجّلت نتيجتك عند المدرب.` : 'سُجّلت نتيجتك عند المدرب.' }))),
    items.length ? el('h4', { class: 'qz-rev-title', text: 'مراجعة إجاباتك' }) : '', ...items);
  $('run-foot').replaceChildren(el('div', { class: 'qz-nav' }, close));
}

/* ================= تشغيل الصفحة ================= */
async function main() {
  const profile = await fillChrome();
  API = quizEndpoint(profile);
  $('name-form').addEventListener('submit', startQuiz);
  $('name-cancel').addEventListener('click', () => $('name-dlg').close());
  $('run-close').addEventListener('click', () => {
    if (run && !run.done && !confirm('إذا أغلقت النافذة ستضيع إجاباتك. هل تريد الإغلاق؟')) return;
    clearInterval(run?.timer);
    $('run-dlg').close();
  });
  $('run-dlg').addEventListener('cancel', (e) => { if (run && !run.done) e.preventDefault(); });
  window.addEventListener('beforeunload', (e) => { if (run && !run.done && $('run-dlg').open) { e.preventDefault(); e.returnValue = ''; } });
  loadList();
}
main();
