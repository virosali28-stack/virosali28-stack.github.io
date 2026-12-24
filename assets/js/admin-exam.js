import { el, icon, toast } from './common.js?v=20261225a';
import { quizEndpoint, quizCall } from './quizapi.js?v=20261225a';
import { readTable } from './preview.js?v=20261225a';

// تبويب «نتائج الاختبار النهائي»: رفع ملف Excel، ومراجعته، وحفظه في Google Sheets، ثم إعلان النتائج
let C = null;
let root = null;
const api = () => quizEndpoint(C.S.profile);
const key = () => { try { return localStorage.getItem('quiz-admin-key') || ''; } catch (e) { return ''; } };
const call = (action, extra = {}) => quizCall(api(), { action, key: key(), ...extra });
const TITLE = 'نتائج الاختبار النهائي';

export function buildExam(panel, ctx) { C = ctx; root = panel; draw(); }

async function draw() {
  root.replaceChildren(el('h2', { text: TITLE }), el('p', { class: 'muted', text: 'جارٍ التحميل…' }));
  if (!api() || !key()) {
    root.replaceChildren(el('h2', { text: TITLE }), el('div', { class: 'card' }, el('p', { text: 'النتائج تستخدم خادم الاختبارات نفسه. اربطه أولًا من تبويب «الاختبارات»، ثم ارجع إلى هنا.' })));
    return;
  }
  let data;
  try { data = await call('adminExam'); }
  catch (e) {
    root.replaceChildren(el('h2', { text: TITLE }), el('div', { class: 'card' }, el('p', { class: 'status-line', 'data-state': 'error', text: e.message }),
      /طلب غير معروف/.test(e.message) ? el('p', { text: 'حدّث كود الخادم في Apps Script بالنسخة الجديدة، ثم انشر «إصدارًا جديدًا».' }) : ''));
    return;
  }
  root.replaceChildren(el('h2', { text: TITLE }), uploadCard(data.rows), publishCard(data), listCard(data));
}

/* ================= قراءة الملف ================= */
const digits = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٫', '.').trim();
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const norm = (s) => clean(s).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
function header(h) {
  const t = clean(digits(h));
  const m = t.match(/^(.*?)\s*[(（]\s*(\d+(?:\.\d+)?)\s*[)）]\s*$/);
  return m ? { name: m[1].trim(), max: Number(m[2]) } : { name: t, max: 0 };
}
function code(used) {
  let c;
  do { c = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000); } while (used.has(c));
  used.add(c);
  return c;
}

export function parseExam(table, old = []) {
  const hi = table.findIndex((r) => r.some((c) => /^(الاسم|اسم)/.test(norm(c))));
  if (hi < 0) throw new Error('لم أجد عمود «الاسم الثلاثي» في الورقة الأولى. استخدم النموذج الجاهز.');
  const heads = Array.from(table[hi], header);
  const find = (re) => heads.findIndex((h) => re.test(norm(h.name)));
  const iName = find(/^(الاسم|اسم)/), iNum = find(/^(الرقم|رقم|الرمز)/), iTot = find(/^(الدرجه النهائيه|المجموع$|النتيجه النهائيه|الدرجه الكليه)/);
  const skip = /^(ت|م|#|التسلسل|القسم.*|الهيئه|الملاحظات|ملاحظات|النسبه.*|النتيجه|التقدير|درجه الحضور.*|الحضور.*|المجموع النهائي.*)$/; // الحضور والمجموع من 100 يتولاهما قسم التدريب
  const cols = heads.map((h, i) => ({ ...h, i })).filter((h) => h.name && ![iName, iNum, iTot].includes(h.i) && !skip.test(norm(h.name)));
  // عمود «مجموع … (80)» يجمع الأعمدة التي بلا درجة قصوى، مثل المشاركة والاختبار النهائي
  const sub = cols.find((c) => c.max && /^مجموع/.test(norm(c.name)));
  const noMax = cols.filter((c) => !c.max);
  if (noMax.length && !sub) throw new Error(`اكتب الدرجة القصوى بين قوسين في عنوان كل عمود، مثل «${noMax[0].name} (10)».`);
  if (!cols.length && iTot < 0) throw new Error('لا توجد أعمدة درجات في الملف.');
  const total = iTot >= 0 && heads[iTot].max ? heads[iTot].max : cols.length ? cols.reduce((s, c) => s + c.max, 0) : 100;
  const errors = [], notes = [], rows = [];
  const used = new Set(table.slice(hi + 1).map((r) => digits(r[iNum])));
  let coded = 0;
  table.slice(hi + 1).forEach((r) => {
    const name = clean(r[iName]);
    if (!name || /^مثال/.test(name)) return;
    const val = (i, max, label) => {
      const t = digits(r[i]);
      if (t === '') return null;
      const v = Number(t);
      if (!Number.isFinite(v) || v < 0 || v > max) { errors.push(`${name}: القيمة «${t}» في «${label}» يجب أن تكون من 0 إلى ${max}.`); return 0; }
      return v;
    };
    const parts = cols.filter((c) => c !== sub).map((c) => ({ name: c.name, max: c.max, score: val(c.i, c.max || sub.max, c.name) }));
    const given = iTot >= 0 ? val(iTot, total, heads[iTot].name) : null;
    const empty = parts.filter((p) => p.score === null).length;
    if (given === null && (empty === parts.length)) { notes.push(`${name}: لا توجد درجات، فلن يُضاف إلى النتائج ولا إلى التسلسل.`); return; }
    const noParts = empty === parts.length;
    if (empty && !noParts) notes.push(`${name}: ${empty} خانة فارغة حُسبت صفرًا.`);
    let details = noParts ? [] : parts.map((p) => ({ ...p, score: p.score ?? 0 }));
    if (sub && details.length) {
      const inner = details.filter((p) => !p.max);
      const s = Math.round(inner.reduce((a, p) => a + p.score, 0) * 100) / 100;
      if (s > sub.max) errors.push(`${name}: ${sub.name} ${s} أكبر من ${sub.max}.`);
      details = [...inner, { name: sub.name, max: sub.max, score: s }, ...details.filter((p) => p.max)];
    }
    const sum = Math.round(details.reduce((s, p) => s + (p.max ? p.score : 0), 0) * 100) / 100;
    if (given !== null && details.length && Math.abs(given - sum) > 0.01) notes.push(`${name}: الدرجة النهائية ${given} لا تساوي مجموع التفاصيل ${sum}. ستُعتمد الدرجة النهائية.`);
    let number = iNum >= 0 ? digits(r[iNum]) : '';
    if (!number) { number = old.find((o) => norm(o.name) === norm(name))?.number || code(used); coded++; }
    const score = given ?? sum;
    if (score > total) errors.push(`${name}: الدرجة ${score} أكبر من ${total}.`);
    rows.push({ name, number, score, total, details });
  });
  const seen = new Map();
  rows.forEach((r) => {
    const k = r.number.replace(/^0+/, '').toLowerCase();
    if (seen.has(k)) errors.push(`الرقم ${r.number} مكرر عند «${seen.get(k)}» و«${r.name}».`); else seen.set(k, r.name);
  });
  if (!rows.length && !errors.length) errors.push('لم أجد أي مشارك له درجات في الملف.');
  if (coded) notes.push(`عدد المشاركين بلا رقم وظيفي: ${coded}. أُنشئ لكل منهم رمز من 6 أرقام يظهر في الجدول. أرسل الرمز لصاحبه ليفتح به نتيجته.`);
  return { rows, errors, notes };
}

/* ================= البطاقات ================= */
const table = (rows, ranked) => el('div', { class: 'qa-table-wrap' }, el('table', { class: 'qa-table' },
  el('thead', {}, el('tr', {}, ...[ranked && 'التسلسل', 'الاسم', 'الرقم أو الرمز', 'الدرجة'].filter(Boolean).map((h) => el('th', { scope: 'col', text: h })))),
  el('tbody', {}, ...rows.map((r) => el('tr', {}, ranked ? el('td', { text: String(r.rank) }) : '', el('td', { text: r.name }), el('td', { text: r.number }), el('td', { text: `${r.score} من ${r.total}` }))))));

function uploadCard(old) {
  const st = el('p', { class: 'status-line', role: 'status', 'aria-live': 'polite' });
  const out = el('div', { class: 'rs-preview' });
  const inp = el('input', { class: 'input', type: 'file', id: 'ex-file', accept: '.xlsx,.csv' });
  inp.addEventListener('change', async () => {
    const f = inp.files[0];
    out.replaceChildren();
    if (!f) return;
    C.status(st, 'جارٍ قراءة الملف…');
    let p;
    try { p = parseExam(await readTable(f.name, new Uint8Array(await f.arrayBuffer())), old); }
    catch (e) { C.status(st, e.message, 'error'); return; }
    const list = (items, cls) => el('ul', { class: cls }, ...items.map((t) => el('li', { text: t })));
    if (p.errors.length) { C.status(st, 'صحّح ما يلي في الملف ثم ارفعه مرة أخرى:', 'error'); out.replaceChildren(list(p.errors, 'rs-errors')); return; }
    C.status(st, `عدد المشاركين المقروء: ${p.rows.length}. راجع الجدول ثم احفظه.`, 'ok');
    const save = el('button', { class: 'btn btn--primary', type: 'button' }, 'حفظ النتائج');
    save.addEventListener('click', async () => {
      if (old.length && !confirm(`ستحل هذه النتائج محل النتائج المحفوظة (عددها ${old.length}). هل تتابع؟`)) return;
      save.disabled = true; C.status(st, 'جارٍ الحفظ…');
      try { await call('adminExamSave', { rows: p.rows }); toast('حُفظت النتائج'); draw(); }
      catch (e) { C.status(st, e.message, 'error'); save.disabled = false; }
    });
    out.replaceChildren(p.notes.length ? list(p.notes, 'rs-notes') : '', table(p.rows, false), el('div', { class: 'row' }, save));
  });
  return el('div', { class: 'card' }, el('h3', { text: '1. ارفع ملف النتائج' }),
    el('p', { text: 'نزّل النموذج، واملأ سطرًا لكل مشارك، ثم ارفعه هنا. التسلسل يُحسب تلقائيًا.' }),
    el('div', { class: 'row' },
      el('a', { class: 'btn btn--small', href: 'tools/exam-results-template.xlsx', download: 'نموذج نتائج المشاركين.xlsx' }, icon('download'), 'نموذج النتائج')),
    el('div', { class: 'field' }, el('label', { for: 'ex-file', text: 'ملف النتائج (xlsx أو csv)' }), inp,
      el('span', { class: 'hint', text: 'تُحفظ النتائج في Google Sheets الخاص بك. لا ترفع ملف النتائج إلى GitHub، لأن ملفاته يراها الجميع.' })), st, out);
}

function publishCard(data) {
  const c = { ...data.cfg };
  const st = el('p', { class: 'status-line', role: 'status', 'aria-live': 'polite' });
  const send = async (btn, open, msg) => {
    btn.disabled = true; C.status(st, 'جارٍ الحفظ…');
    try { const r = await call('adminExamCfg', { cfg: { ...c, open } }); data.cfg = r.cfg; toast(msg); draw(); }
    catch (e) { C.status(st, e.message, 'error'); btn.disabled = false; }
  };
  const save = el('button', { class: 'btn', type: 'button' }, 'حفظ الإعدادات');
  save.addEventListener('click', () => send(save, data.cfg.open, 'حُفظت الإعدادات'));
  const pub = el('button', { class: 'btn btn--primary', type: 'button', disabled: (!data.cfg.open && !data.rows.length) || null }, data.cfg.open ? 'إيقاف عرض النتائج' : 'إعلان النتائج');
  pub.addEventListener('click', () => send(pub, !data.cfg.open, data.cfg.open ? 'أُوقف عرض النتائج' : 'أُعلنت النتائج'));
  return el('div', { class: 'card' }, el('h3', { text: '2. أعلن النتائج' }),
    el('p', {}, 'الحالة: ', el('span', { class: `qa-badge ${data.cfg.open ? 'is-pass' : 'is-fail'}`, text: data.cfg.open ? 'معلنة للمشاركين' : 'غير معلنة' })),
    C.field('عنوان الاختبار', c.title, (v) => { c.title = v; }),
    el('div', { class: 'row' }, pub, save), st);
}

function listCard({ rows }) {
  const n = rows.length;
  const clear = el('button', { class: 'btn btn--small qa-danger', type: 'button' }, 'حذف كل النتائج');
  clear.addEventListener('click', async () => {
    if (!confirm('حذف كل النتائج المحفوظة وإيقاف عرضها؟')) return;
    try { await call('adminExamClear'); toast('حُذفت النتائج'); draw(); } catch (e) { toast(e.message); }
  });
  return el('div', { class: 'card' }, el('div', { class: 'list-item-head' }, el('h3', { text: 'النتائج المحفوظة' }), n ? clear : ''),
    n ? el('div', { class: 'qa-stats' },
      el('div', {}, el('strong', { text: String(n) }), el('span', { text: 'مشارك' })),
      el('div', {}, el('strong', { text: String(Math.max(...rows.map((r) => r.score))) }), el('span', { text: 'أعلى درجة' })),
      el('div', {}, el('strong', { text: String(Math.round(rows.reduce((s, r) => s + r.score, 0) / n * 10) / 10) }), el('span', { text: 'متوسط الدرجات' }))) : '',
    n ? table(rows, true) : el('p', { class: 'muted', text: 'لم تُحفظ نتائج بعد.' }),
    el('p', { class: 'hint', text: 'هذا الجدول لك وحدك. المشارك يرى نتيجته فقط، والمتساوون في الدرجة يأخذون التسلسل نفسه.' }));
}
