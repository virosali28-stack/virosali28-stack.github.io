/**
 * خادم الاختبارات لموقع علي غازي شكور
 * يعمل على Google Apps Script ويحفظ الاختبارات والنتائج في Google Sheets.
 * الإجابات الصحيحة تبقى هنا فقط، ولا تصل إلى متصفح المتدرب.
 *
 * قبل النشر أول مرة: غيّر كلمة سر لوحة التحكم في السطر التالي إلى كلمة طويلة لا يعرفها أحد.
 * بعد أول تشغيل تُحفظ الكلمة داخل المشروع، فإذا استبدلت الكود مستقبلًا بنسخة جديدة
 * يمكنك ترك هذا السطر كما هو، وتبقى كلمتك القديمة تعمل.
 */
const ADMIN_KEY = 'ضع-هنا-كلمة-سر-طويلة';
const KEY_PLACEHOLDER = 'ضع-هنا-كلمة-سر-طويلة';

function adminKey_() {
  const props = PropertiesService.getScriptProperties();
  if (ADMIN_KEY !== KEY_PLACEHOLDER && ADMIN_KEY.length >= 8) {
    if (props.getProperty('ADMIN_KEY') !== ADMIN_KEY) props.setProperty('ADMIN_KEY', ADMIN_KEY);
    return ADMIN_KEY;
  }
  return props.getProperty('ADMIN_KEY') || '';
}

const QUIZ_SHEET = 'الاختبارات';
const RESULT_SHEET = 'النتائج';
const QUIZ_HEAD = ['المعرّف', 'العنوان', 'اليوم', 'مفتوح', 'آخر تعديل', 'البيانات'];
const RESULT_HEAD = ['الوقت', 'معرّف الاختبار', 'الاختبار', 'اليوم', 'اسم المتدرب', 'الدرجة', 'من', 'النسبة %', 'النتيجة', 'المدة (ثانية)', 'التفاصيل'];

/* ================= نقطة الدخول ================= */
function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = route_(req);
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, service: 'quiz', version: 1 })).setMimeType(ContentService.MimeType.JSON);
}

function route_(req) {
  const a = String(req.action || '');
  if (a === 'list') return { ok: true, quizzes: listPublic_() };
  if (a === 'get') return getPublic_(req.id);
  if (a === 'submit') return submit_(req);
  if (a === 'ratingInfo') return ratingInfo_(req.program);
  if (a === 'ratingSubmit') return ratingSubmit_(req);
  if (a === 'examInfo') return examInfo_();
  if (a === 'examLookup') return examLookup_(req);
  if (a.indexOf('admin') === 0) {
    const k = adminKey_();
    if (!k) throw new Error('غيّر كلمة السر ADMIN_KEY في أعلى الكود ثم انشر نسخة جديدة.');
    if (String(req.key || '') !== k) throw new Error('كلمة سر لوحة الاختبارات غير صحيحة.');
    if (a === 'adminPing') return { ok: true };
    if (a === 'adminList') return { ok: true, quizzes: readQuizzes_() };
    if (a === 'adminSave') return saveQuiz_(req.quiz);
    if (a === 'adminDelete') return deleteQuiz_(req.id);
    if (a === 'adminResults') return { ok: true, results: readResults_(req.id) };
    if (a === 'adminDeleteResults') return deleteResults_(req.id);
    if (a === 'adminSeed') return seed_();
    if (a === 'adminRatings') return { ok: true, ratings: readRatings_(), cfg: ratingCfg_() };
    if (a === 'adminRatingCfg') return saveRatingCfg_(req.cfg);
    if (a === 'adminRatingSet') return setRating_(req.id, !!req.approved);
    if (a === 'adminRatingDelete') return deleteRating_(req.id);
    if (a === 'adminExam') return { ok: true, cfg: examCfg_(), rows: rankExam_(readExam_()) };
    if (a === 'adminExamSave') return saveExam_(req.rows);
    if (a === 'adminExamCfg') return saveExamCfg_(req.cfg);
    if (a === 'adminExamClear') return clearExam_();
  }
  throw new Error('طلب غير معروف.');
}

/* ================= الجداول ================= */
// يعمل الكود سواء أُنشئ من داخل جدول أو مشروعًا مستقلًا من script.google.com:
// في الحالة الثانية ينشئ جدولًا باسم «اختبارات الموقع - البيانات» في Google Drive ويتذكره.
function book_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  const created = SpreadsheetApp.create('اختبارات الموقع - البيانات');
  props.setProperty('SHEET_ID', created.getId());
  return created;
}

/** شغّل هذه الدالة مرة واحدة من المحرر: تمنح الأذونات وتنشئ الجدول وتطبع رابطه */
function setup() {
  const ss = book_();
  sheet_(QUIZ_SHEET, QUIZ_HEAD);
  sheet_(RESULT_SHEET, RESULT_HEAD);
  sheet_(RATING_SHEET, RATING_HEAD);
  adminKey_();
  const first = ss.getSheets()[0];
  if (ss.getSheets().length > 3 && first.getName() !== QUIZ_SHEET && first.getLastRow() === 0) ss.deleteSheet(first);
  Logger.log('تم تجهيز جدول الاختبارات: ' + ss.getUrl());
}

function sheet_(name, head) {
  const ss = book_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(head);
    sh.setFrozenRows(1);
    if (sh.setRightToLeft) sh.setRightToLeft(true);
  }
  return sh;
}
function rows_(sh) {
  const n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, sh.getLastColumn()).getValues();
}
function readQuizzes_() {
  return rows_(sheet_(QUIZ_SHEET, QUIZ_HEAD)).map(function (r) {
    try { return JSON.parse(r[5]); } catch (e) { return null; }
  }).filter(Boolean).sort(function (a, b) { return (Number(a.day) || 0) - (Number(b.day) || 0); });
}
function findQuiz_(id) {
  const q = readQuizzes_().filter(function (x) { return x.id === id; })[0];
  if (!q) throw new Error('الاختبار غير موجود.');
  return q;
}

/* ================= للمتدربين ================= */
function listPublic_() {
  return readQuizzes_().filter(function (q) { return q.open; }).map(function (q) {
    return { id: q.id, title: q.title, day: q.day, description: q.description || '', count: (q.questions || []).length,
      duration: Number(q.duration) || 0, passMark: Number(q.passMark) || 0 };
  });
}

function getPublic_(id) {
  const q = findQuiz_(String(id || ''));
  if (!q.open) throw new Error('هذا الاختبار مغلق حاليًا.');
  const qs = (q.questions || []).map(function (x) {
    const p = { id: x.id, type: x.type, text: x.text, points: Number(x.points) || 1, image: x.image || '' };
    if (x.type === 'mcq' || x.type === 'multi') p.options = x.options || [];
    if (x.type === 'order') p.items = shuffle_((x.items || []).map(function (t, i) { return { id: i, text: t }; }));
    if (x.type === 'match') {
      p.lefts = (x.pairs || []).map(function (pr) { return pr.left; });
      p.rights = shuffle_((x.pairs || []).map(function (pr, i) { return { id: i, text: pr.right }; }));
    }
    if (x.type === 'number' && x.unit) p.unit = x.unit;
    return p;
  });
  return { ok: true, quiz: { id: q.id, title: q.title, day: q.day, description: q.description || '',
    duration: Number(q.duration) || 0, passMark: Number(q.passMark) || 0, shuffle: !!q.shuffle, questions: qs } };
}

function submit_(req) {
  const name = String(req.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (name.length < 3) throw new Error('اكتب اسمك الكامل.');
  const q = findQuiz_(String(req.id || ''));
  if (!q.open) throw new Error('هذا الاختبار مغلق حاليًا.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(RESULT_SHEET, RESULT_HEAD);
    if (!q.retake) {
      const key = normName_(name);
      const done = rows_(sh).some(function (r) { return r[1] === q.id && normName_(r[4]) === key; });
      if (done) throw new Error('سبق أن أديت هذا الاختبار بهذا الاسم. راجع المدرب إذا احتجت إعادته.');
    }
    const g = grade_(q, req.answers || {});
    const passMark = Number(q.passMark) || 0;
    const passed = g.percent >= passMark;
    const secs = Math.max(0, Math.round(Number(req.seconds) || 0));
    sh.appendRow([new Date(), q.id, q.title, q.day, name, g.score, g.total, g.percent, passed ? 'ناجح' : 'لم ينجح', secs,
      JSON.stringify(g.items.map(function (it) { return { id: it.id, earned: it.earned, answer: it.given }; }))]);
    const res = { ok: true, name: name, score: g.score, total: g.total, percent: g.percent, passed: passed, passMark: passMark };
    if (q.showAnswers !== false) res.review = g.items.map(function (it) {
      return { id: it.id, earned: it.earned, points: it.points, correct: it.earned >= it.points, answer: it.correctText, explanation: it.explanation };
    });
    return res;
  } finally { lock.releaseLock(); }
}

/* ================= التصحيح ================= */
function normText_(s) {
  return String(s == null ? '' : s).toLowerCase()
    .replace(/[ً-ْـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
    .replace(/[.,،؛;:!?؟"'«»()\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
}
function normName_(s) { return normText_(s).replace(/^ال/, ''); }

function grade_(quiz, answers) {
  let score = 0, total = 0;
  const items = (quiz.questions || []).map(function (x) {
    const pts = Number(x.points) || 1;
    const a = answers[x.id];
    let frac = 0, correctText = '';
    if (x.type === 'mcq') {
      frac = Number(a) === Number(x.answer) ? 1 : 0;
      correctText = (x.options || [])[x.answer] || '';
    } else if (x.type === 'multi') {
      const want = (x.answers || []).map(Number).sort().join(',');
      const got = (Array.isArray(a) ? a : []).map(Number).sort().join(',');
      frac = want === got ? 1 : 0;
      correctText = (x.answers || []).map(function (i) { return (x.options || [])[i]; }).join('، ');
    } else if (x.type === 'tf') {
      const val = (a === true || a === 'true') ? true : (a === false || a === 'false') ? false : null;
      frac = val !== null && val === !!x.answer ? 1 : 0;
      correctText = x.answer ? 'صح' : 'خطأ';
    } else if (x.type === 'short') {
      const acc = (x.accepted || []).map(normText_).filter(Boolean);
      frac = acc.indexOf(normText_(a)) >= 0 ? 1 : 0;
      correctText = (x.accepted || []).join(' أو ');
    } else if (x.type === 'number') {
      const v = parseFloat(String(a == null ? '' : a).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }).replace('٫', '.').replace(',', '.'));
      const tol = Math.abs(Number(x.tolerance) || 0);
      frac = isFinite(v) && Math.abs(v - Number(x.answer)) <= tol + 1e-9 ? 1 : 0;
      correctText = String(x.answer) + (x.unit ? ' ' + x.unit : '');
    } else if (x.type === 'order') {
      const n = (x.items || []).length;
      const got = Array.isArray(a) ? a.map(Number) : [];
      let ok = got.length === n;
      for (let i = 0; ok && i < n; i++) if (got[i] !== i) ok = false;
      frac = ok ? 1 : 0;
      correctText = (x.items || []).join(' ← ');
    } else if (x.type === 'match') {
      const n = (x.pairs || []).length;
      let c = 0;
      for (let i = 0; i < n; i++) if (a && Number(a[i]) === i && a[i] !== null && a[i] !== '') c++;
      frac = n ? c / n : 0;
      correctText = (x.pairs || []).map(function (p) { return p.left + ' ← ' + p.right; }).join('، ');
    }
    const earned = Math.round(pts * frac * 100) / 100;
    score += earned; total += pts;
    return { id: x.id, points: pts, earned: earned, given: a == null ? null : a, correctText: correctText, explanation: x.explanation || '' };
  });
  score = Math.round(score * 100) / 100;
  return { score: score, total: total, percent: total ? Math.round(score / total * 1000) / 10 : 0, items: items };
}

/* ================= للمدرب ================= */
function cleanQuiz_(q) {
  if (!q || typeof q !== 'object') throw new Error('بيانات الاختبار ناقصة.');
  const id = String(q.id || '').replace(/[^\w-]/g, '').slice(0, 40);
  if (!id) throw new Error('معرّف الاختبار ناقص.');
  if (!String(q.title || '').trim()) throw new Error('اكتب عنوان الاختبار.');
  const types = ['mcq', 'multi', 'tf', 'short', 'number', 'order', 'match'];
  (q.questions || []).forEach(function (x, i) {
    if (types.indexOf(x.type) < 0) throw new Error('نوع السؤال ' + (i + 1) + ' غير معروف.');
    if (!String(x.text || '').trim()) throw new Error('نص السؤال ' + (i + 1) + ' فارغ.');
  });
  q.id = id;
  return q;
}
function saveQuiz_(quiz) {
  const q = cleanQuiz_(quiz);
  const json = JSON.stringify(q);
  if (json.length > 48000) throw new Error('الاختبار كبير جدًا. قسّمه إلى اختبارين.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(QUIZ_SHEET, QUIZ_HEAD);
    const rs = rows_(sh);
    const row = [q.id, q.title, Number(q.day) || '', q.open ? 'نعم' : 'لا', new Date(), json];
    for (let i = 0; i < rs.length; i++) {
      if (rs[i][0] === q.id) { sh.getRange(i + 2, 1, 1, row.length).setValues([row]); return { ok: true }; }
    }
    sh.appendRow(row);
    return { ok: true };
  } finally { lock.releaseLock(); }
}
function deleteQuiz_(id) {
  const sh = sheet_(QUIZ_SHEET, QUIZ_HEAD);
  const rs = rows_(sh);
  for (let i = rs.length - 1; i >= 0; i--) if (rs[i][0] === id) sh.deleteRow(i + 2);
  return { ok: true };
}
function readResults_(id) {
  return rows_(sheet_(RESULT_SHEET, RESULT_HEAD)).filter(function (r) { return !id || r[1] === id; }).map(function (r) {
    let details = [];
    try { details = JSON.parse(r[10] || '[]'); } catch (e) {}
    return { time: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), quizId: r[1], quizTitle: r[2], day: r[3], name: r[4],
      score: Number(r[5]), total: Number(r[6]), percent: Number(r[7]), passed: r[8] === 'ناجح', seconds: Number(r[9]) || 0, details: details };
  }).reverse();
}
function deleteResults_(id) {
  if (!id) throw new Error('حدّد الاختبار.');
  const sh = sheet_(RESULT_SHEET, RESULT_HEAD);
  const rs = rows_(sh);
  for (let i = rs.length - 1; i >= 0; i--) if (rs[i][1] === id) sh.deleteRow(i + 2);
  return { ok: true };
}

function shuffle_(arr) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
  return arr;
}

/* ================= اختبارات الأيام الثلاثة الجاهزة ================= */
function mcq_(id, text, options, answer, explanation) { return { id: id, type: 'mcq', text: text, options: options, answer: answer, points: 1, explanation: explanation || '' }; }
function seed_() {
  const quizzes = [
    { id: 'roadmap-day1', title: 'اختبار اليوم الأول: البايثون وأساسيات البيانات', day: 1, description: 'ثمانية أسئلة عن الخطوتين الأولى والثانية من خريطة التعلم.',
      duration: 15, passMark: 60, open: false, shuffle: false, showAnswers: true, retake: false, questions: [
        mcq_('d1q1', 'ما نوع القيمة 3.5 في بايثون؟', ['int', 'float', 'str', 'bool'], 1, 'الأرقام التي فيها كسر عشري نوعها float.'),
        { id: 'd1q2', type: 'tf', text: 'ترقيم عناصر القائمة (list) في بايثون يبدأ من 1.', answer: false, points: 1, explanation: 'يبدأ الترقيم من 0، فأول عنصر هو scores[0].' },
        mcq_('d1q3', 'أي مكتبة نستخدمها لبناء جدول بيانات (DataFrame)؟', ['matplotlib', 'pandas', 'scikit-learn', 'math'], 1, 'نبني الجدول بـ pd.DataFrame من مكتبة pandas.'),
        { id: 'd1q4', type: 'short', text: 'اكتب اسم الدالة في pandas التي تحسب متوسط عمود.', accepted: ['mean', 'mean()', '.mean()'], points: 1, explanation: "مثال: df['الدرجة'].mean()" },
        { id: 'd1q5', type: 'number', text: 'إذا كانت scores = [70, 80, 90]، فما ناتج sum(scores) / len(scores)؟', answer: 80, tolerance: 0, unit: '', points: 1, explanation: 'المجموع 240 وعدد العناصر 3، فالمتوسط 80.' },
        { id: 'd1q6', type: 'multi', text: 'أيّ مما يلي من أنواع البيانات في بايثون؟', options: ['int', 'str', 'list', 'xlsx'], answers: [0, 1, 2], points: 1, explanation: 'xlsx صيغة ملف لإكسل، وليست نوع بيانات في بايثون.' },
        { id: 'd1q7', type: 'match', text: 'صِل كل أمر بما يعطيه.', pairs: [{ left: "df['الدرجة'].mean()", right: 'متوسط الدرجات' }, { left: "df[df['الدرجة'] >= 75]", right: 'المتفوقون فقط' }, { left: "df.sort_values('الدرجة')", right: 'الصفوف مرتبة حسب الدرجة' }], points: 2, explanation: '' },
        { id: 'd1q8', type: 'order', text: 'رتّب خطوات العمل على جدول المتدربين.', items: ['استيراد مكتبة pandas', 'بناء الجدول بـ pd.DataFrame', 'حساب متوسط الدرجة بـ mean', 'عرض المتفوقين بالتصفية'], points: 1, explanation: '' }
      ] },
    { id: 'roadmap-day2', title: 'اختبار اليوم الثاني: معالجة البيانات وتحليلها وتصورها', day: 2, description: 'ثمانية أسئلة عن الخطوات الثالثة والرابعة والخامسة.',
      duration: 15, passMark: 60, open: false, shuffle: false, showAnswers: true, retake: false, questions: [
        mcq_('d2q1', 'أي دالة في pandas تحذف الصفوف المكررة؟', ['dropna()', 'drop_duplicates()', 'fillna()', 'groupby()'], 1, 'dropna تحذف الصفوف التي فيها قيم مفقودة، أما drop_duplicates فتحذف المكرر.'),
        mcq_('d2q2', 'في عمود «ساعات الدراسة» قيم مفقودة قليلة. ما الحل المناسب غالبًا؟', ['حذف العمود كله', 'تعويضها بالوسيط (median)', 'تعويضها بالرقم 0', 'تركها كما هي'], 1, 'الوسيط لا يتأثر كثيرًا بالقيم الشاذة، والرقم 0 يشوّه التحليل.'),
        { id: 'd2q3', type: 'tf', text: 'درجة 250 في اختبار من 100 قيمة غير منطقية يجب معالجتها قبل التحليل.', answer: true, points: 1, explanation: 'القيم خارج المدى المنطقي تفسد المتوسطات والنماذج.' },
        mcq_('d2q4', 'أي دالة تقسم المتدربين إلى مجموعات حسب المسار وتحسب لكل مجموعة؟', ['groupby', 'sort_values', 'merge', 'plot'], 0, ''),
        { id: 'd2q5', type: 'number', text: 'نجح 82 متدربًا من أصل 100. ما نسبة النجاح؟', answer: 82, tolerance: 0, unit: '%', points: 1, explanation: '' },
        { id: 'd2q6', type: 'match', text: 'صِل كل رسم بالسؤال الذي يجيب عنه.', pairs: [{ left: 'مخطط الأعمدة', right: 'المقارنة بين الفئات' }, { left: 'مخطط الانتشار', right: 'العلاقة بين متغيرين' }, { left: 'المدرج التكراري', right: 'توزيع قيم متغير واحد' }], points: 2, explanation: '' },
        { id: 'd2q7', type: 'multi', text: 'أيّ مما يلي من مشكلات البيانات التي نعالجها قبل التحليل؟', options: ['الصفوف المكررة', 'القيم المفقودة', 'القيم خارج المدى المنطقي', 'كثرة الأعمدة المفيدة'], answers: [0, 1, 2], points: 1, explanation: '' },
        { id: 'd2q8', type: 'order', text: 'رتّب مراحل العمل على البيانات.', items: ['تحميل البيانات', 'معالجة البيانات وتنظيفها', 'تحليل البيانات', 'تصور النتائج بالرسوم'], points: 1, explanation: '' }
      ] },
    { id: 'roadmap-day3', title: 'اختبار اليوم الثالث: بناء النماذج وتقييمها', day: 3, description: 'ثمانية أسئلة عن الخطوات السادسة والسابعة والثامنة.',
      duration: 15, passMark: 60, open: false, shuffle: false, showAnswers: true, retake: false, questions: [
        mcq_('d3q1', 'التنبؤ بأن المتدرب «سينجح» أو «لن ينجح» مسألة من نوع:', ['تصنيف', 'انحدار', 'تجميع', 'تعلم معزز'], 0, 'الناتج فئة من فئتين، فهي مسألة تصنيف.'),
        { id: 'd3q2', type: 'tf', text: 'نقيس دقة النموذج الحقيقية على بيانات التدريب نفسها.', answer: false, points: 1, explanation: 'نقيسها على بيانات الاختبار التي لم يرها النموذج أثناء التدريب.' },
        { id: 'd3q3', type: 'number', text: 'لدينا 300 متدرب، وخصصنا 75% منهم للتدريب. كم متدربًا في مجموعة التدريب؟', answer: 225, tolerance: 0, unit: '', points: 1, explanation: '300 × 0.75 = 225، ويبقى 75 للاختبار.' },
        mcq_('d3q4', 'أي دالة تقسم البيانات إلى مجموعة تدريب ومجموعة اختبار؟', ['train_test_split', 'fit', 'predict', 'accuracy_score'], 0, ''),
        { id: 'd3q5', type: 'short', text: 'اكتب اسم الدالة التي ندرّب بها النموذج في scikit-learn.', accepted: ['fit', 'fit()', 'model.fit', 'model.fit()'], points: 1, explanation: 'model.fit(X_train, y_train)' },
        { id: 'd3q6', type: 'match', text: 'صِل كل مقياس بمعناه.', pairs: [{ left: 'الدقة (Accuracy)', right: 'نسبة التنبؤات الصحيحة من الكل' }, { left: 'مصفوفة الالتباس', right: 'عدد التنبؤات الصحيحة والخاطئة لكل فئة' }, { left: 'التحقق المتقاطع', right: 'تقييم النموذج على عدة تقسيمات للبيانات' }], points: 2, explanation: '' },
        { id: 'd3q7', type: 'multi', text: 'أيّ مما يلي خوارزميات تصنيف؟', options: ['شجرة القرار', 'الانحدار اللوجستي', 'الغابة العشوائية', 'المتوسط الحسابي'], answers: [0, 1, 2], points: 1, explanation: 'المتوسط الحسابي مقياس إحصائي، وليس خوارزمية تعلم.' },
        { id: 'd3q8', type: 'order', text: 'رتّب خطوات بناء النموذج وتقييمه.', items: ['تقسيم البيانات إلى تدريب واختبار', 'تدريب النموذج بـ fit', 'التنبؤ بـ predict', 'حساب الدقة على بيانات الاختبار'], points: 1, explanation: '' }
      ] }
  ];
  const have = readQuizzes_().map(function (q) { return q.id; });
  let added = 0;
  quizzes.forEach(function (q) { if (have.indexOf(q.id) < 0) { saveQuiz_(q); added++; } });
  return { ok: true, added: added };
}

/* ================= تقييمات المشاركين للبرنامج التدريبي ================= */
const RATING_SHEET = 'التقييمات';
const RATING_HEAD = ['الوقت', 'المعرّف', 'اسم المشارك', 'البرنامج', 'التقييم العام من 10', 'تقييم المحاور', 'الرأي', 'يوافق على النشر', 'منشور'];
const RATING_DEFAULT = {
  open: true, autoPublish: false,
  programs: ['البرنامج التدريبي في الذكاء الاصطناعي'],
  criteria: ['المحتوى العلمي', 'أسلوب المدرب', 'الأمثلة والتطبيقات العملية', 'التنظيم والوقت', 'الفائدة في العمل']
};

function ratingCfg_() {
  let c = {};
  try { c = JSON.parse(PropertiesService.getScriptProperties().getProperty('RATING_CFG') || '{}'); } catch (e) {}
  return {
    open: c.open !== false, autoPublish: !!c.autoPublish,
    programs: (c.programs && c.programs.length ? c.programs : RATING_DEFAULT.programs).slice(0, 30),
    criteria: (c.criteria && c.criteria.length ? c.criteria : RATING_DEFAULT.criteria).slice(0, 10)
  };
}
function saveRatingCfg_(cfg) {
  const clean = function (arr, max) { return (arr || []).map(function (x) { return String(x || '').trim().slice(0, 120); }).filter(Boolean).slice(0, max); };
  const c = { open: cfg && cfg.open !== false, autoPublish: !!(cfg && cfg.autoPublish), programs: clean(cfg && cfg.programs, 30), criteria: clean(cfg && cfg.criteria, 10) };
  if (!c.programs.length) throw new Error('اكتب اسم برنامج واحد على الأقل.');
  PropertiesService.getScriptProperties().setProperty('RATING_CFG', JSON.stringify(c));
  return { ok: true, cfg: ratingCfg_() };
}

function readRatings_() {
  return rows_(sheet_(RATING_SHEET, RATING_HEAD)).map(function (r) {
    let crit = {};
    try { crit = JSON.parse(r[5] || '{}'); } catch (e) {}
    return { time: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), id: String(r[1]), name: String(r[2]), program: String(r[3]),
      overall: Number(r[4]) || 0, criteria: crit, comment: String(r[6] || ''), consent: r[7] === 'نعم', approved: r[8] === 'نعم' };
  }).reverse();
}

function firstName_(n) { return String(n || '').trim().split(/\s+/)[0] || 'مشارك'; }

function ratingInfo_(program) {
  const cfg = ratingCfg_();
  const all = readRatings_().filter(function (r) { return !program || r.program === program; });
  const dist = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  let sum = 0;
  const csum = {}, ccnt = {};
  all.forEach(function (r) {
    if (r.overall >= 1 && r.overall <= 10) { dist[r.overall - 1]++; sum += r.overall; }
    Object.keys(r.criteria).forEach(function (k) { const v = Number(r.criteria[k]); if (v >= 1 && v <= 10) { csum[k] = (csum[k] || 0) + v; ccnt[k] = (ccnt[k] || 0) + 1; } });
  });
  const crit = cfg.criteria.map(function (k) { return { name: k, avg: ccnt[k] ? Math.round(csum[k] / ccnt[k] * 10) / 10 : 0, count: ccnt[k] || 0 }; });
  const reviews = all.filter(function (r) { return r.approved && r.consent && r.comment; }).slice(0, 200).map(function (r) {
    return { name: firstName_(r.name), program: r.program, overall: r.overall, comment: r.comment, time: r.time };
  });
  return { ok: true, open: cfg.open, programs: cfg.programs, criteria: cfg.criteria,
    stats: { count: all.length, avg: all.length ? Math.round(sum / all.length * 10) / 10 : 0, dist: dist, criteria: crit }, reviews: reviews };
}

function ratingSubmit_(req) {
  const cfg = ratingCfg_();
  if (!cfg.open) throw new Error('استمارة التقييم مغلقة حاليًا.');
  const name = String(req.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (name.length < 3) throw new Error('اكتب اسمك الكامل.');
  const program = String(req.program || '').trim();
  if (cfg.programs.indexOf(program) < 0) throw new Error('اختر البرنامج التدريبي من القائمة.');
  const overall = Math.round(Number(req.overall));
  if (!(overall >= 1 && overall <= 10)) throw new Error('اختر تقييمك العام من 1 إلى 10.');
  const crit = {};
  cfg.criteria.forEach(function (k) {
    const v = Math.round(Number(req.criteria && req.criteria[k]));
    if (!(v >= 1 && v <= 10)) throw new Error('قيّم محور «' + k + '» من 1 إلى 10.');
    crit[k] = v;
  });
  const comment = String(req.comment || '').trim().slice(0, 1000);
  const consent = !!req.consent;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(RATING_SHEET, RATING_HEAD);
    const key = normName_(name);
    const dup = rows_(sh).some(function (r) { return r[3] === program && normName_(r[2]) === key; });
    if (dup) throw new Error('سبق أن قيّمت هذا البرنامج بهذا الاسم. شكرًا لك.');
    const id = 'r' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    const publish = consent && !!comment && cfg.autoPublish;
    sh.appendRow([new Date(), id, name, program, overall, JSON.stringify(crit), comment, consent ? 'نعم' : 'لا', publish ? 'نعم' : 'لا']);
    return { ok: true, published: publish };
  } finally { lock.releaseLock(); }
}

function setRating_(id, approved) {
  const sh = sheet_(RATING_SHEET, RATING_HEAD);
  const rs = rows_(sh);
  for (let i = 0; i < rs.length; i++) if (String(rs[i][1]) === String(id)) { sh.getRange(i + 2, 9).setValue(approved ? 'نعم' : 'لا'); return { ok: true }; }
  throw new Error('التقييم غير موجود.');
}
function deleteRating_(id) {
  const sh = sheet_(RATING_SHEET, RATING_HEAD);
  const rs = rows_(sh);
  for (let i = rs.length - 1; i >= 0; i--) if (String(rs[i][1]) === String(id)) sh.deleteRow(i + 2);
  return { ok: true };
}

/* ================= نتائج الاختبار النهائي ================= */
// كل مشارك يرى نتيجته وحده: يطابق الخادم الاسم مع الرقم الوظيفي، ولا يرسل بيانات أي مشارك آخر.
const EXAM_SHEET = 'نتائج الاختبار النهائي';
const EXAM_HEAD = ['اسم المشارك', 'الرقم الوظيفي أو الرمز', 'الدرجة', 'من', 'التفاصيل'];
const EXAM_TRIES = 6;          // عدد المحاولات الخاطئة لكل مشارك
const EXAM_LOCK_SECONDS = 900; // مدة الإيقاف بعدها: 15 دقيقة

function examCfg_() {
  let c = {};
  try { c = JSON.parse(PropertiesService.getScriptProperties().getProperty('EXAM_CFG') || '{}'); } catch (e) {}
  const pass = Number(c.passMark);
  return { open: !!c.open, title: c.title || 'الاختبار النهائي', passMark: c.passMark != null && pass >= 0 && pass <= 100 ? pass : 60 };
}
function saveExamCfg_(cfg) {
  const pass = Number(cfg && cfg.passMark);
  if (!(pass >= 0 && pass <= 100)) throw new Error('درجة النجاح نسبة من 0 إلى 100.');
  const c = { open: !!cfg.open, title: String(cfg.title || '').trim().slice(0, 150), passMark: pass };
  if (c.open && !readExam_().length) throw new Error('ارفع النتائج واحفظها أولًا، ثم أعلنها.');
  PropertiesService.getScriptProperties().setProperty('EXAM_CFG', JSON.stringify(c));
  return { ok: true, cfg: examCfg_() };
}
function readExam_() {
  return rows_(sheet_(EXAM_SHEET, EXAM_HEAD)).map(function (r) {
    let d = [];
    try { d = JSON.parse(r[4] || '[]'); } catch (e) {}
    return { name: String(r[0]), number: String(r[1]), score: Number(r[2]) || 0, total: Number(r[3]) || 0, details: d };
  });
}
function examPercent_(r) { return r.total ? Math.round(r.score / r.total * 1000) / 10 : 0; }
// المتساوون في النسبة يأخذون التسلسل نفسه: 1، 2، 2، 4
function rankExam_(list) {
  const all = list.map(examPercent_);
  return list.map(function (r, i) {
    r.percent = all[i];
    r.rank = 1 + all.filter(function (p) { return p > all[i]; }).length;
    return r;
  }).sort(function (a, b) { return a.rank - b.rank; });
}
function normNumber_(v) {
  return String(v == null ? '' : v).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
    .replace(/[^0-9a-zA-Z\u0621-\u064A]/g, '').toLowerCase().replace(/^0+/, '');
}
function nameParts_(s) {
  return normText_(s).replace(/(^| )(عبد|ابو) /g, '$1$2').split(' ').filter(Boolean).map(function (w) { return w.length > 4 ? w.replace(/^ال/, '') : w; });
}
// يكفي الاسم الأول واسم الأب، بشرط أن يبدأ بالاسم الأول نفسه وأن تكون كل الكلمات من اسمه المسجّل
function nameMatches_(typed, saved) {
  const t = nameParts_(typed), s = nameParts_(saved);
  if (!t.length || t[0] !== s[0]) return false;
  if (t.length < Math.min(2, s.length)) return false;
  const a = t.length <= s.length ? t : s, b = t.length <= s.length ? s : t;
  return a.every(function (w) { return b.indexOf(w) >= 0; });
}
function saveExam_(list) {
  if (!Array.isArray(list) || !list.length) throw new Error('لا توجد نتائج للحفظ.');
  if (list.length > 1000) throw new Error('عدد المشاركين أكبر من 1000.');
  const seen = {};
  const out = list.map(function (r, i) {
    const name = String(r.name || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    const number = String(r.number || '').trim().slice(0, 40);
    const score = Number(r.score), total = Number(r.total);
    if (!name) throw new Error('اسم المشارك فارغ في السطر ' + (i + 1) + '.');
    const k = normNumber_(number);
    if (!k) throw new Error('الرقم الوظيفي ناقص عند «' + name + '».');
    if (seen[k]) throw new Error('الرقم ' + number + ' مكرر عند «' + name + '» و«' + seen[k] + '».');
    seen[k] = name;
    if (!(total > 0) || !(score >= 0) || score > total) throw new Error('درجة «' + name + '» غير صحيحة.');
    const d = (r.details || []).slice(0, 80).map(function (x) { return { name: String(x.name || '').slice(0, 120), score: Number(x.score) || 0, max: Number(x.max) || 0 }; });
    return [name, number, score, total, JSON.stringify(d)];
  });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(EXAM_SHEET, EXAM_HEAD);
    const n = sh.getLastRow();
    if (n > 1) sh.getRange(2, 1, n - 1, EXAM_HEAD.length).clearContent();
    sh.getRange(2, 2, out.length, 1).setNumberFormat('@');
    sh.getRange(2, 1, out.length, EXAM_HEAD.length).setValues(out);
  } finally { lock.releaseLock(); }
  return { ok: true, count: out.length };
}
function clearExam_() {
  const sh = sheet_(EXAM_SHEET, EXAM_HEAD);
  const n = sh.getLastRow();
  if (n > 1) sh.getRange(2, 1, n - 1, EXAM_HEAD.length).clearContent();
  const c = examCfg_(); c.open = false;
  PropertiesService.getScriptProperties().setProperty('EXAM_CFG', JSON.stringify(c));
  return { ok: true };
}
function examInfo_() {
  const c = examCfg_();
  return { ok: true, open: c.open, title: c.open ? c.title : '' };
}
function examLookup_(req) {
  const cfg = examCfg_();
  if (!cfg.open) throw new Error('لم تُعلن النتائج بعد.');
  const name = String(req.name || '').slice(0, 100), number = normNumber_(String(req.number || '').slice(0, 40));
  if (nameParts_(name).length < 2) throw new Error('اكتب اسمك واسم أبيك على الأقل.');
  if (!number) throw new Error('اكتب رقمك الوظيفي.');
  const all = rankExam_(readExam_());
  const same = all.filter(function (r) { return nameMatches_(name, r.name); });
  // العدّاد مرتبط بصاحب الاسم المسجّل، فلا يفيد تغيير طريقة كتابة الاسم لتخمين رقمه
  const cache = CacheService.getScriptCache();
  const keys = (same.length ? same.map(function (r) { return 'exam-n-' + normNumber_(r.number); }) : ['exam-x-' + nameParts_(name).join('_')])
    .map(function (k) { return k.slice(0, 200); });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const fails = Math.max.apply(null, keys.map(function (k) { return Number(cache.get(k)) || 0; }));
    if (fails >= EXAM_TRIES) throw new Error('محاولات كثيرة غير صحيحة. انتظر 15 دقيقة ثم حاول مرة أخرى، أو راجع المدرب.');
    const me = same.filter(function (r) { return normNumber_(r.number) === number; })[0];
    if (!me) {
      keys.forEach(function (k) { cache.put(k, String((Number(cache.get(k)) || 0) + 1), EXAM_LOCK_SECONDS); });
      throw new Error('لم نجد نتيجة بهذا الاسم والرقم معًا. تأكد من كتابتهما كما في ورقة الاختبار.');
    }
    return { ok: true, title: cfg.title, passMark: cfg.passMark, result: { name: me.name, score: me.score, total: me.total, percent: me.percent,
      passed: me.percent >= cfg.passMark, rank: me.rank, count: all.length, details: me.details } };
  } finally { lock.releaseLock(); }
}
