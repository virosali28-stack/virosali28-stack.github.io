import { el, icon, toast } from './common.js?v=20261215b';
import { quizEndpoint, quizCall, QTYPES, dayName } from './quizapi.js?v=20261215b';

// تبويب «الاختبارات» في لوحة التحكم: ربط الخادم، وإنشاء الاختبارات وتعديلها، وعرض النتائج
const KEY_STORE = 'quiz-admin-key';
let C = null;      // أدوات لوحة التحكم: S, field, status, saveProfileChanges
let root = null;
let quizzes = [];

const api = () => quizEndpoint(C.S.profile);
const key = () => { try { return localStorage.getItem(KEY_STORE) || ''; } catch (e) { return ''; } };
const call = (action, extra = {}) => quizCall(api(), { action, key: key(), ...extra });
const rid = () => Math.random().toString(36).slice(2, 10);

export function buildQuizzes(panel, ctx) {
  C = ctx; root = panel;
  showHome();
}

/* ================= الصفحة الأولى للتبويب ================= */
function setupCard() {
  const p = C.S.profile;
  const st = el('p', { class: 'status-line', role: 'status', 'aria-live': 'polite' });
  const urlField = C.field('رابط خادم الاختبارات (Web app URL)', p.quiz_api || '', (v) => { p.quiz_api = v.trim(); }, { dir: 'ltr', placeholder: 'https://script.google.com/macros/s/…/exec' });
  const keyField = C.field('كلمة سر الاختبارات (ADMIN_KEY)', key(), (v) => { try { localStorage.setItem(KEY_STORE, v); } catch (e) {} }, { dir: 'ltr', type: 'password', hint: 'تُحفظ في هذا المتصفح فقط، ولا تُرفع إلى الموقع.' });
  const test = el('button', { class: 'btn', type: 'button' }, 'اختبار الاتصال');
  test.addEventListener('click', async () => {
    if (!api()) { C.status(st, 'الرابط غير صحيح. يجب أن يبدأ بـ https://script.google.com/macros/s/ وينتهي بـ /exec', 'error'); return; }
    C.status(st, 'جارٍ الاتصال…');
    try { await call('adminPing'); C.status(st, 'الاتصال يعمل وكلمة السر صحيحة.', 'ok'); }
    catch (e) { C.status(st, e.message, 'error'); }
  });
  const save = el('button', { class: 'btn btn--primary', type: 'button' }, 'حفظ الرابط في الموقع');
  save.addEventListener('click', async () => {
    if (p.quiz_api && !api()) { C.status(st, 'الرابط غير صحيح. انسخه كما يظهر بعد النشر، وينتهي بـ /exec', 'error'); return; }
    save.disabled = true;
    try { await C.saveProfileChanges([], 'ربط خادم الاختبارات', (t) => C.status(st, t)); C.status(st, 'حُفظ الرابط. ستظهر الاختبارات للمتدربين خلال دقيقة أو دقيقتين.', 'ok'); showHome(); }
    catch (e) { C.status(st, e.message, 'error'); }
    finally { save.disabled = false; }
  });
  const copyCode = el('button', { class: 'btn btn--small', type: 'button' }, icon('copy'), 'نسخ كود الخادم');
  copyCode.addEventListener('click', async () => {
    try {
      const code = await (await fetch('tools/quiz-backend.gs', { cache: 'no-store' })).text();
      await navigator.clipboard.writeText(code);
      toast('نُسخ الكود. الصقه في محرر Apps Script.');
    } catch (e) { toast('تعذّر النسخ. افتح الملف tools/quiz-backend.gs من المستودع وانسخه يدويًا.'); }
  });
  const steps = ['أنشئ جدول Google Sheets جديدًا باسم «اختبارات الموقع».',
    'من قائمة «الإضافات» (Extensions) اختر Apps Script.',
    'احذف الكود الموجود، والصق كود الخادم (زر «نسخ كود الخادم»).',
    'في السطر ADMIN_KEY اكتب كلمة سر طويلة من اختيارك بدل النص الموجود، ثم احفظ.',
    'اضغط Deploy ثم New deployment، واختر النوع Web app، واجعل Execute as: Me و Who has access: Anyone، ثم Deploy ووافق على الأذونات.',
    'انسخ رابط Web app والصقه في الحقل أعلاه، واكتب كلمة السر نفسها، ثم «اختبار الاتصال» و«حفظ الرابط في الموقع».'];
  return el('div', { class: 'card' },
    el('h3', { text: 'ربط خادم الاختبارات' }),
    el('p', { class: 'muted', text: 'الاختبارات والنتائج تُحفظ في جدول Google Sheets خاص بك، والإجابات الصحيحة تبقى هناك ولا تظهر في الموقع.' }),
    el('div', { class: 'grid-2' }, urlField, keyField),
    el('div', { class: 'row' }, test, save), st,
    el('details', { class: 'qa-help', open: api() ? null : true },
      el('summary', { text: 'كيف أُنشئ خادم الاختبارات؟ (مرة واحدة فقط، 5 دقائق)' }),
      el('ol', {}, ...steps.map((t) => el('li', { text: t }))), copyCode));
}

async function showHome() {
  const listBox = el('div', { class: 'card' }, el('p', { class: 'muted', text: api() && key() ? 'جارٍ تحميل الاختبارات…' : 'اربط خادم الاختبارات أولًا لتظهر هنا.' }));
  root.replaceChildren(el('h2', { text: 'الاختبارات' }), setupCard(), listBox);
  if (!api() || !key()) return;
  try {
    ({ quizzes } = await call('adminList'));
    drawList(listBox);
  } catch (e) { listBox.replaceChildren(el('p', { class: 'status-line', 'data-state': 'error', text: e.message })); }
}

function drawList(box) {
  const add = el('button', { class: 'btn btn--primary', type: 'button' }, icon('plus'), 'اختبار جديد');
  add.addEventListener('click', () => {
    const nextDay = Math.max(0, ...quizzes.map((q) => Number(q.day) || 0)) + 1;
    edit({ id: 'quiz-' + rid(), title: `اختبار ${dayName(nextDay)}`, day: nextDay, description: '', duration: 15, passMark: 50, open: false, shuffle: false, showAnswers: true, retake: false, questions: [] }, true);
  });
  const all = el('button', { class: 'btn', type: 'button' }, icon('chart'), 'كل النتائج');
  all.addEventListener('click', () => results(null));
  const rows = quizzes.map((q) => {
    const toggle = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(!!q.open), text: q.open ? 'مفتوح للمتدربين' : 'مغلق' });
    toggle.addEventListener('click', async () => {
      toggle.disabled = true;
      try { q.open = !q.open; await call('adminSave', { quiz: q }); toggle.setAttribute('aria-pressed', String(q.open)); toggle.textContent = q.open ? 'مفتوح للمتدربين' : 'مغلق'; toast(q.open ? 'فُتح الاختبار' : 'أُغلق الاختبار'); }
      catch (e) { q.open = !q.open; toast(e.message); }
      finally { toggle.disabled = false; }
    });
    const del = el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'حذف ' + q.title }, icon('trash'));
    del.addEventListener('click', async () => {
      if (!confirm(`حذف «${q.title}»؟ تبقى نتائجه السابقة في جدول النتائج.`)) return;
      try { await call('adminDelete', { id: q.id }); quizzes = quizzes.filter((x) => x !== q); drawList(box); toast('حُذف الاختبار'); } catch (e) { toast(e.message); }
    });
    return el('div', { class: 'qa-row' },
      el('span', { class: 'qz-day', text: dayName(q.day) }),
      el('div', { class: 'qa-row-t' }, el('strong', { text: q.title }), el('small', { text: `${(q.questions || []).length} أسئلة${q.duration ? ` · ${q.duration} دقيقة` : ''} · النجاح ${q.passMark || 0}%` })),
      toggle,
      el('button', { class: 'btn btn--small', type: 'button', onclick: () => edit(structuredClone(q), false) }, icon('edit'), 'تعديل'),
      el('button', { class: 'btn btn--small', type: 'button', onclick: () => results(q) }, icon('chart'), 'النتائج'),
      del);
  });
  const seed = el('button', { class: 'btn', type: 'button' }, icon('plus'), 'إضافة اختبارات الأيام الثلاثة الجاهزة');
  seed.addEventListener('click', async () => {
    seed.disabled = true;
    try { const r = await call('adminSeed'); toast(r.added ? `أُضيف ${r.added} اختبارات مغلقة. راجعها ثم افتحها.` : 'الاختبارات الجاهزة موجودة مسبقًا.'); showHome(); }
    catch (e) { toast(e.message); seed.disabled = false; }
  });
  const hasSeed = ['roadmap-day1', 'roadmap-day2', 'roadmap-day3'].every((id) => quizzes.some((q) => q.id === id));
  box.replaceChildren(el('div', { class: 'list-item-head' }, el('h3', { text: 'اختباراتك' }), el('span', { class: 'row' }, hasSeed ? null : seed, all, add)),
    rows.length ? el('div', { class: 'qa-list' }, ...rows) : el('p', { class: 'muted', text: 'لا توجد اختبارات بعد. اضغط «اختبار جديد».' }));
}

/* ================= محرر الاختبار ================= */
function blankQuestion(type) {
  const q = { id: 'q' + rid(), type, text: '', points: 1, explanation: '' };
  if (type === 'mcq') Object.assign(q, { options: ['', '', '', ''], answer: 0 });
  if (type === 'multi') Object.assign(q, { options: ['', '', '', ''], answers: [] });
  if (type === 'tf') q.answer = true;
  if (type === 'short') q.accepted = [];
  if (type === 'number') Object.assign(q, { answer: 0, tolerance: 0, unit: '' });
  if (type === 'order') q.items = ['', '', ''];
  if (type === 'match') q.pairs = [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }];
  return q;
}

function checkbox(label, checked, onChange) {
  const id = 'c' + rid();
  const inp = el('input', { type: 'checkbox', id });
  inp.checked = !!checked;
  inp.addEventListener('change', () => onChange(inp.checked));
  return el('label', { class: 'row qa-check', for: id }, inp, el('span', { text: label }));
}

function numField(label, value, onInput, o = {}) {
  return C.field(label, String(value ?? ''), (v) => onInput(v === '' ? 0 : Number(v)), { type: 'number', dir: 'ltr', ...o });
}

function optionsEditor(q, multi, redraw) {
  const nm = 'opt-' + q.id;
  const rows = q.options.map((o, k) => {
    const mark = el('input', { type: multi ? 'checkbox' : 'radio', name: nm, 'aria-label': `الخيار ${k + 1} صحيح` });
    mark.checked = multi ? q.answers.includes(k) : q.answer === k;
    mark.addEventListener('change', () => {
      if (multi) { const s = new Set(q.answers); mark.checked ? s.add(k) : s.delete(k); q.answers = [...s].sort((a, b) => a - b); }
      else q.answer = k;
    });
    const inp = el('input', { class: 'input', placeholder: `الخيار ${k + 1}`, 'aria-label': `نص الخيار ${k + 1}` });
    inp.value = o;
    inp.addEventListener('input', () => { q.options[k] = inp.value; });
    const del = el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'حذف الخيار', disabled: q.options.length <= 2 || null }, icon('trash'));
    del.addEventListener('click', () => {
      q.options.splice(k, 1);
      if (multi) q.answers = q.answers.filter((a) => a !== k).map((a) => (a > k ? a - 1 : a));
      else if (q.answer >= q.options.length || q.answer === k) q.answer = 0; else if (q.answer > k) q.answer--;
      redraw();
    });
    return el('div', { class: 'qa-opt' }, mark, inp, del);
  });
  const add = el('button', { class: 'btn btn--small', type: 'button' }, icon('plus'), 'إضافة خيار');
  add.addEventListener('click', () => { q.options.push(''); redraw(); });
  return el('div', { class: 'qa-opts' }, el('p', { class: 'hint', text: multi ? 'ضع علامة على كل الخيارات الصحيحة.' : 'اختر الدائرة بجانب الإجابة الصحيحة.' }), ...rows, add);
}

function typeFields(q, redraw) {
  switch (q.type) {
    case 'mcq': return optionsEditor(q, false, redraw);
    case 'multi': return optionsEditor(q, true, redraw);
    case 'tf': {
      const nm = 'tf-' + q.id;
      const mk = (val, label) => { const i = el('input', { type: 'radio', name: nm, id: nm + val }); i.checked = q.answer === val; i.addEventListener('change', () => { q.answer = val; }); return el('label', { class: 'row qa-check', for: nm + val }, i, el('span', { text: label })); };
      return el('div', { class: 'row' }, el('span', { class: 'hint', text: 'الإجابة الصحيحة:' }), mk(true, 'صح'), mk(false, 'خطأ'));
    }
    case 'short': return C.field('الإجابات المقبولة (إجابة في كل سطر)', (q.accepted || []).join('\n'), (v) => { q.accepted = v.split('\n').map((x) => x.trim()).filter(Boolean); }, { textarea: true, rows: 3, hint: 'لا يهم الفرق بين أ وا، ولا بين ة وه، ولا التشكيل والمسافات الزائدة.' });
    case 'number': return el('div', { class: 'grid-3' },
      numField('الإجابة الصحيحة', q.answer, (v) => { q.answer = v; }, { }),
      numField('هامش السماح (±)', q.tolerance, (v) => { q.tolerance = v; }, { hint: '0 يعني الرقم نفسه تمامًا.' }),
      C.field('الوحدة (اختياري)', q.unit, (v) => { q.unit = v; }, { placeholder: 'مثال: %' }));
    case 'order': return C.field('العناصر بترتيبها الصحيح (عنصر في كل سطر)', (q.items || []).join('\n'), (v) => { q.items = v.split('\n').map((x) => x.trim()).filter(Boolean); }, { textarea: true, rows: 4, hint: 'تظهر للمتدرب بترتيب عشوائي، وعليه أن يرتبها.' });
    case 'match': {
      const rows = q.pairs.map((p, k) => {
        const l = el('input', { class: 'input', placeholder: 'العنصر', 'aria-label': `العنصر ${k + 1}` }); l.value = p.left; l.addEventListener('input', () => { p.left = l.value; });
        const r = el('input', { class: 'input', placeholder: 'ما يقابله', 'aria-label': `ما يقابل العنصر ${k + 1}` }); r.value = p.right; r.addEventListener('input', () => { p.right = r.value; });
        const del = el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'حذف الزوج', disabled: q.pairs.length <= 2 || null }, icon('trash'));
        del.addEventListener('click', () => { q.pairs.splice(k, 1); redraw(); });
        return el('div', { class: 'qa-pair' }, l, el('span', { 'aria-hidden': 'true', text: '←' }), r, del);
      });
      const add = el('button', { class: 'btn btn--small', type: 'button' }, icon('plus'), 'إضافة زوج');
      add.addEventListener('click', () => { q.pairs.push({ left: '', right: '' }); redraw(); });
      return el('div', { class: 'qa-opts' }, el('p', { class: 'hint', text: 'اكتب كل عنصر مع ما يقابله. يرى المتدرب العمود الثاني مخلوطًا. الدرجة تُحسب بنسبة الأزواج الصحيحة.' }), ...rows, add);
    }
    default: return null;
  }
}

function validate(quiz) {
  if (!quiz.title.trim()) return 'اكتب عنوان الاختبار.';
  if (!quiz.questions.length) return 'أضف سؤالًا واحدًا على الأقل.';
  for (const [k, q] of quiz.questions.entries()) {
    const n = `السؤال ${k + 1}: `;
    if (!q.text.trim()) return n + 'اكتب نص السؤال.';
    if (q.type === 'mcq' || q.type === 'multi') {
      q.options = q.options.map((o) => o.trim());
      if (q.options.filter(Boolean).length < 2 || q.options.some((o) => !o)) return n + 'اكتب كل الخيارات أو احذف الفارغ منها.';
      if (q.type === 'multi' && !q.answers.length) return n + 'حدّد خيارًا صحيحًا واحدًا على الأقل.';
    }
    if (q.type === 'short' && !q.accepted.length) return n + 'اكتب إجابة مقبولة واحدة على الأقل.';
    if (q.type === 'number' && !Number.isFinite(q.answer)) return n + 'اكتب الإجابة الرقمية.';
    if (q.type === 'order' && q.items.length < 2) return n + 'اكتب عنصرين على الأقل.';
    if (q.type === 'match' && q.pairs.some((p) => !p.left.trim() || !p.right.trim())) return n + 'أكمل كل الأزواج أو احذف الفارغ منها.';
    if (!(q.points > 0)) q.points = 1;
  }
  return '';
}

function edit(quiz, isNew) {
  const st = el('p', { class: 'status-line', role: 'status', 'aria-live': 'polite' });
  const qBox = el('div', { class: 'qa-questions' });
  const drawQs = () => {
    qBox.replaceChildren(...quiz.questions.map((q, k) => {
      const redraw = drawQs;
      const typeSel = el('select', { class: 'input', 'aria-label': 'نوع السؤال' }, ...Object.entries(QTYPES).map(([v, t]) => el('option', { value: v, text: t })));
      typeSel.value = q.type;
      typeSel.addEventListener('change', () => { const nq = blankQuestion(typeSel.value); nq.text = q.text; nq.points = q.points; nq.explanation = q.explanation; nq.id = q.id; quiz.questions[k] = nq; redraw(); });
      const mv = (d) => { const j = k + d; [quiz.questions[k], quiz.questions[j]] = [quiz.questions[j], quiz.questions[k]]; redraw(); };
      return el('div', { class: 'list-item qa-q' },
        el('div', { class: 'list-item-head' }, el('strong', { text: `السؤال ${k + 1}` }),
          el('span', { class: 'row' }, typeSel,
            el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'تحريك لأعلى', disabled: k === 0 || null, onclick: () => mv(-1) }, icon('up')),
            el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'تحريك لأسفل', disabled: k === quiz.questions.length - 1 || null, onclick: () => mv(1) }, icon('down')),
            el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'حذف السؤال', onclick: () => { if (confirm('حذف هذا السؤال؟')) { quiz.questions.splice(k, 1); redraw(); } } }, icon('trash')))),
        C.field('نص السؤال', q.text, (v) => { q.text = v; }, { textarea: true, rows: 2 }),
        typeFields(q, redraw),
        el('div', { class: 'grid-2' },
          numField('الدرجة', q.points, (v) => { q.points = v; }, { }),
          C.field('شرح يظهر بعد التصحيح (اختياري)', q.explanation, (v) => { q.explanation = v; })));
    }));
  };
  drawQs();
  const addType = el('select', { class: 'input', 'aria-label': 'نوع السؤال الجديد' }, ...Object.entries(QTYPES).map(([v, t]) => el('option', { value: v, text: t })));
  const addBtn = el('button', { class: 'btn', type: 'button' }, icon('plus'), 'إضافة سؤال');
  addBtn.addEventListener('click', () => { quiz.questions.push(blankQuestion(addType.value)); drawQs(); qBox.lastElementChild?.querySelector('textarea')?.focus(); });

  const daySel = el('select', { class: 'input', id: 'qa-day' }, el('option', { value: '0', text: 'اختبار عام' }), ...Array.from({ length: 10 }, (_, k) => el('option', { value: String(k + 1), text: dayName(k + 1) })));
  daySel.value = String(Number(quiz.day) || 0);
  daySel.addEventListener('change', () => { quiz.day = Number(daySel.value); });

  const save = el('button', { class: 'btn btn--primary', type: 'button' }, 'حفظ الاختبار');
  save.addEventListener('click', async () => {
    const err = validate(quiz);
    if (err) { C.status(st, err, 'error'); return; }
    save.disabled = true; C.status(st, 'جارٍ الحفظ…');
    try {
      await call('adminSave', { quiz });
      C.status(st, quiz.open ? 'حُفظ الاختبار، وهو ظاهر الآن للمتدربين.' : 'حُفظ الاختبار. افتحه للمتدربين عندما تريد من قائمة الاختبارات.', 'ok');
      toast('حُفظ الاختبار');
      isNew = false;
    } catch (e) { C.status(st, e.message, 'error'); }
    finally { save.disabled = false; }
  });
  const back = el('button', { class: 'btn', type: 'button' }, 'العودة إلى قائمة الاختبارات');
  back.addEventListener('click', () => showHome());

  root.replaceChildren(
    el('div', { class: 'list-item-head' }, el('h2', { text: isNew ? 'اختبار جديد' : 'تعديل الاختبار' }), back),
    el('div', { class: 'card' }, el('h3', { text: 'إعدادات الاختبار' }),
      el('div', { class: 'grid-2' }, C.field('عنوان الاختبار', quiz.title, (v) => { quiz.title = v; }),
        el('div', { class: 'field' }, el('label', { for: 'qa-day', text: 'اليوم' }), daySel)),
      C.field('وصف قصير للمتدرب (اختياري)', quiz.description, (v) => { quiz.description = v; }),
      el('div', { class: 'grid-2' },
        numField('المدة بالدقائق', quiz.duration, (v) => { quiz.duration = v; }, { hint: '0 يعني بلا وقت. عند انتهاء الوقت تُرسَل الإجابات تلقائيًا.' }),
        numField('درجة النجاح %', quiz.passMark, (v) => { quiz.passMark = v; })),
      el('div', { class: 'qa-checks' },
        checkbox('مفتوح للمتدربين', quiz.open, (v) => { quiz.open = v; }),
        checkbox('ترتيب الأسئلة عشوائيًا لكل متدرب', quiz.shuffle, (v) => { quiz.shuffle = v; }),
        checkbox('إظهار الإجابات الصحيحة للمتدرب بعد الإنهاء', quiz.showAnswers !== false, (v) => { quiz.showAnswers = v; }),
        checkbox('السماح بإعادة الاختبار بالاسم نفسه', quiz.retake, (v) => { quiz.retake = v; }))),
    el('div', { class: 'card' }, el('h3', { text: 'الأسئلة' }), qBox,
      el('div', { class: 'row' }, addType, addBtn)),
    el('div', { class: 'savebar' }, save, st));
}

/* ================= النتائج ================= */
function fmtTime(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleString('ar-IQ', { dateStyle: 'short', timeStyle: 'short' });
}
function fmtDur(s) { const m = Math.floor(s / 60); return m ? `${m} د ${s % 60} ث` : `${s} ث`; }

function csv(rows, quiz) {
  const qs = quiz ? quiz.questions : [];
  const head = ['الوقت', 'الاختبار', 'اسم المتدرب', 'الدرجة', 'من', 'النسبة %', 'النتيجة', 'المدة (ثانية)', ...qs.map((_, k) => `س${k + 1}`)];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = rows.map((r) => [fmtTime(r.time), r.quizTitle, r.name, r.score, r.total, r.percent, r.passed ? 'ناجح' : 'لم ينجح', r.seconds,
    ...qs.map((q) => (r.details.find((d) => d.id === q.id) || {}).earned ?? '')].map(esc).join(','));
  const blob = new Blob(['﻿' + [head.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = el('a', { href: URL.createObjectURL(blob), download: `نتائج ${quiz ? quiz.title : 'الاختبارات'}.csv` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function results(quiz) {
  const box = el('div', { class: 'card' }, el('p', { class: 'muted', text: 'جارٍ تحميل النتائج…' }));
  const back = el('button', { class: 'btn', type: 'button' }, 'العودة إلى قائمة الاختبارات');
  back.addEventListener('click', () => showHome());
  root.replaceChildren(el('div', { class: 'list-item-head' }, el('h2', { text: quiz ? 'نتائج ' + quiz.title : 'كل النتائج' }), back), box);
  const load = async () => {
    let rows;
    try { ({ results: rows } = await call('adminResults', { id: quiz ? quiz.id : '' })); }
    catch (e) { box.replaceChildren(el('p', { class: 'status-line', 'data-state': 'error', text: e.message })); return; }
    const n = rows.length;
    const avg = n ? Math.round(rows.reduce((s, r) => s + r.percent, 0) / n) : 0;
    const pass = n ? Math.round(rows.filter((r) => r.passed).length / n * 100) : 0;
    const refresh = el('button', { class: 'btn btn--small', type: 'button', onclick: load }, 'تحديث');
    const dl = el('button', { class: 'btn btn--small', type: 'button', disabled: !n || null, onclick: () => csv(rows, quiz) }, icon('download'), 'تحميل Excel (CSV)');
    const clear = quiz ? el('button', { class: 'btn btn--small qa-danger', type: 'button', disabled: !n || null }, icon('trash'), 'حذف نتائج هذا الاختبار') : null;
    clear?.addEventListener('click', async () => {
      if (!confirm(`حذف كل نتائج «${quiz.title}» (${n})؟ لا يمكن التراجع.`)) return;
      try { await call('adminDeleteResults', { id: quiz.id }); toast('حُذفت النتائج'); load(); } catch (e) { toast(e.message); }
    });
    box.replaceChildren(
      el('div', { class: 'qa-stats' },
        el('div', {}, el('strong', { text: String(n) }), el('span', { text: 'متدرب أنهى الاختبار' })),
        el('div', {}, el('strong', { text: avg + '%' }), el('span', { text: 'متوسط النسبة' })),
        el('div', {}, el('strong', { text: pass + '%' }), el('span', { text: 'نسبة الناجحين' }))),
      el('div', { class: 'row' }, refresh, dl, clear),
      n ? el('div', { class: 'qa-table-wrap' }, el('table', { class: 'qa-table' },
        el('thead', {}, el('tr', {}, ...['اسم المتدرب', quiz ? null : 'الاختبار', 'الدرجة', 'النسبة', 'النتيجة', 'المدة', 'الوقت'].filter(Boolean).map((h) => el('th', { scope: 'col', text: h })))),
        el('tbody', {}, ...rows.map((r) => el('tr', {},
          el('td', { text: r.name }), quiz ? null : el('td', { text: r.quizTitle }),
          el('td', { text: `${r.score} / ${r.total}` }), el('td', { text: r.percent + '%' }),
          el('td', {}, el('span', { class: 'qa-badge ' + (r.passed ? 'is-pass' : 'is-fail'), text: r.passed ? 'ناجح' : 'لم ينجح' })),
          el('td', { text: fmtDur(r.seconds) }), el('td', { text: fmtTime(r.time) })))))) : el('p', { class: 'muted', text: 'لم يُنهِ أحد هذا الاختبار بعد.' }),
      el('p', { class: 'hint', text: 'النتائج محفوظة أيضًا في ورقة «النتائج» داخل جدول Google Sheets الخاص بك.' }));
  };
  load();
}
