import { encode, predict } from './predictor.js?v=20261215a';
import { el, icon, safeUrl, loadText, loadJSON, fillChrome, renderMarkdown, colabUrl, splitSections, sectionPager, codeBlock } from './common.js?v=20261215a';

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

// ===== المشروع التطبيقي: تشغيل الخطوات بالتدريج =====
const PROJ = { json: 'assets/project/electricity.json', dir: 'projects/electricity/', store: 'proj-electricity-done' };
let project = null;
const doneSet = () => { try { return new Set(JSON.parse(localStorage.getItem(PROJ.store) || '[]')); } catch (e) { return new Set(); } };
const markDone = (n) => { const d = doneSet(); d.add(n); try { localStorage.setItem(PROJ.store, JSON.stringify([...d])); } catch (e) {} };

function outputNode(o) {
  if (o.t === 'img') return el('figure', { class: 'proj-fig' }, el('img', { src: safeUrl(o.src), alt: 'رسم ناتج عن تشغيل الكود', loading: 'lazy' }));
  return codeBlock(o.v, 'output');
}

function cellNode(cell, k, onRun) {
  const out = el('div', { class: 'proj-out', hidden: true, 'aria-live': 'polite' });
  const run = el('button', { class: 'btn btn--small proj-run', type: 'button' }, el('span', { class: 'proj-play', 'aria-hidden': 'true', text: '▶' }), `تشغيل الخلية ${k + 1}`);
  const exec = (instant) => new Promise((resolve) => {
    if (!out.hidden) { resolve(); return; }
    run.disabled = true;
    run.replaceChildren(el('span', { class: 'spinner spinner--sm', 'aria-hidden': 'true' }), 'جارٍ التشغيل…');
    setTimeout(() => {
      out.replaceChildren(...(cell.outputs.length ? cell.outputs.map(outputNode) : [el('p', { class: 'muted proj-noout', text: 'نُفّذت الخلية بنجاح، ولا تطبع مخرجات.' })]));
      out.hidden = false;
      run.replaceChildren(el('span', { 'aria-hidden': 'true', text: '✓' }), `نُفّذت الخلية ${k + 1}`);
      run.classList.add('is-done');
      onRun();
      resolve();
    }, instant ? 0 : 550 + Math.min(900, cell.code.length));
  });
  run.addEventListener('click', () => exec(false));
  const node = el('div', { class: 'proj-cell' }, el('div', { class: 'proj-cell-head' }, el('span', { class: 'proj-cell-n', text: `In [${k + 1}]` }), run), codeBlock(cell.code, 'python'), out);
  node.exec = exec;
  return node;
}

function projectOverview(view) {
  const done = doneSet();
  const F = project.files;
  const nb = PROJ.dir + F.notebook;
  const colab = colabUrl(profile?.site, nb);
  const next = project.steps.find((st) => !done.has(st.n)) || project.steps[0];
  const stageBlocks = project.stages.map((sg) => {
    const steps = project.steps.filter((st) => st.stage === sg.n);
    const fin = steps.filter((st) => done.has(st.n)).length;
    return el('section', { class: 'proj-stage', 'data-stage': String(sg.n) },
      el('header', { class: 'proj-stage-head' },
        el('span', { class: 'proj-stage-n', text: String(sg.n) }),
        el('div', {}, el('h3', { text: `المرحلة ${sg.n}: ${sg.title}` }), el('p', { text: sg.desc })),
        el('span', { class: 'proj-stage-count', text: `${fin}/${steps.length}` })),
      el('ol', { class: 'toc-list' }, ...steps.map((st) => el('li', {},
        el('a', { href: '#project-' + st.n, class: done.has(st.n) ? 'is-done' : null },
          el('span', { class: 'toc-n', text: done.has(st.n) ? '✓' : String(st.n) }), el('span', { class: 'toc-t', text: st.title }), icon('arrow'))))));
  });
  view.replaceChildren(
    el('p', { class: 'part-crumb' }, el('a', { href: '#map', text: 'المخطط' }), el('span', { text: 'المشروع التطبيقي' })),
    el('header', { class: 'proj-head' },
      el('h1', { text: project.title }),
      el('p', { class: 'summary', text: 'مشروع سهل يطبّق خطوات الخريطة كلها على فواتير شركة كهرباء: 400 مشترك و1200 فاتورة في ملف Excel، بخمس مراحل من قراءة البيانات إلى قائمة رسائل التذكير.' })),
    el('div', { class: 'lesson-actions' },
      el('a', { class: 'btn btn--primary', href: '#project-' + next.n }, icon('arrow'), done.size >= project.steps.length ? 'راجع المشروع من البداية' : done.size ? `أكمل من الخطوة ${next.n}` : 'ابدأ من الخطوة 1'),
      el('a', { class: 'btn', href: safeUrl(PROJ.dir + F.data), download: F.data }, icon('download'), 'البيانات (Excel)'),
      el('a', { class: 'btn', href: safeUrl(nb), download: F.notebook }, icon('notebook'), 'دفتر Jupyter'),
      el('a', { class: 'btn', href: safeUrl(PROJ.dir + F.py), download: F.py }, icon('download'), 'برنامج Python'),
      colab ? el('a', { class: 'btn', href: colab, target: '_blank', rel: 'noopener noreferrer' }, icon('external'), 'فتح في Google Colab') : ''),
    el('div', { class: 'notice' }, el('strong', { text: 'عن البيانات: ' }), 'بيانات تدريبية مُحاكاة لشركة توزيع كهرباء مُتخيَّلة في بغداد، وفيها أخطاء مقصودة للتدريب على التنظيف. المخرجات المعروضة في كل خطوة حقيقية، من تشغيل الكود نفسه على هذه البيانات.'),
    el('section', { class: 'sys', 'aria-labelledby': 'sys-title' },
      el('h2', { id: 'sys-title', text: 'كيف يعمل النظام؟ (باختصار)' }),
      el('p', { class: 'muted', text: 'يمرّ النظام بست محطات من البيانات الخام إلى القرار، تمامًا كما يعمل محلل البيانات في شركة حقيقية:' }),
      el('ol', { class: 'sys-flow' },
        el('li', {}, el('span', { class: 'sys-ic', 'aria-hidden': 'true', text: '📄' }), el('strong', { text: 'البيانات' }), el('small', { text: 'ملف Excel فيه ورقتان: المشتركون وفواتيرهم.' })),
        el('li', {}, el('span', { class: 'sys-ic', 'aria-hidden': 'true', text: '🧹' }), el('strong', { text: 'التنظيف' }), el('small', { text: 'نحذف المكرر، ونوحّد الكتابة، ونعالج المفقود، ونربط الورقتين.' })),
        el('li', {}, el('span', { class: 'sys-ic', 'aria-hidden': 'true', text: '🔎' }), el('strong', { text: 'التحليل' }), el('small', { text: 'نسأل: من يتأخر أكثر؟ ونقيس العلاقات بالأرقام.' })),
        el('li', {}, el('span', { class: 'sys-ic', 'aria-hidden': 'true', text: '📊' }), el('strong', { text: 'التصور' }), el('small', { text: 'نرسم النتائج لتُفهم بنظرة.' })),
        el('li', {}, el('span', { class: 'sys-ic', 'aria-hidden': 'true', text: '🧠' }), el('strong', { text: 'التعلم' }), el('small', { text: 'تتعلم 3 خوارزميات من 75% من الفواتير، ونختبرها على 25% لم ترها.' })),
        el('li', {}, el('span', { class: 'sys-ic', 'aria-hidden': 'true', text: '🎯' }), el('strong', { text: 'التنبؤ' }), el('small', { text: 'ندخل بيانات مشترك، فيعطينا النظام احتمال تأخره، ونقرر: نذكّره أم لا.' }))),
      el('p', { class: 'sys-note' }, 'الفكرة الأساسية: النموذج يتعلم من ', el('strong', { text: 'فواتير قديمة نعرف نتيجتها' }), '، ثم يتنبأ بنتيجة ', el('strong', { text: 'فاتورة جديدة لا نعرفها' }), '.')),
    el('a', { class: 'db-cta', href: '#project-dashboard' },
      el('span', { class: 'db-cta-ic', 'aria-hidden': 'true', text: '🎛️' }),
      el('span', {}, el('strong', { text: 'جرّب لوحة التنبؤ' }), el('small', { text: 'أدخل بيانات مشترك، واختر الخوارزمية، وشاهد احتمال تأخره ودقة النموذج فورًا.' })),
      el('span', { class: 'rm-project-go', text: 'افتح اللوحة' })),
    el('h2', { class: 'toc-title', text: `المراحل الخمس (${done.size} من ${project.steps.length} خطوة مكتملة)` }),
    ...stageBlocks);
}

function projectStep(view, i) {
  const st = project.steps[i];
  const total = project.steps.length;
  const outro = el('div', { class: 'prose proj-outro', hidden: true }, el('h3', { text: 'ماذا نستنتج؟' }), ...renderMarkdown(st.outro));
  let ran = 0;
  const cells = st.cells.map((c, k) => cellNode(c, k, () => {
    ran++;
    if (ran === st.cells.length) { outro.hidden = false; markDone(st.n); runAll.parentElement.hidden = true; }
  }));
  const runAll = el('button', { class: 'btn btn--primary', type: 'button' }, el('span', { 'aria-hidden': 'true', text: '▶▶' }), st.cells.length > 1 ? 'تشغيل كل خلايا الخطوة' : 'تشغيل الخطوة');
  runAll.addEventListener('click', async () => { runAll.disabled = true; for (const c of cells) await c.exec(false); });
  const hrefOf = (k) => '#project-' + (k + 1);
  view.replaceChildren(
    el('p', { class: 'part-crumb' }, el('a', { href: '#map', text: 'المخطط' }), el('a', { href: '#project', text: 'المشروع التطبيقي' }), el('span', { class: 'proj-stage-chip', 'data-stage': String(st.stage), text: `المرحلة ${st.stage}: ${project.stages[st.stage - 1].title}` }), el('span', { text: `الخطوة ${st.n} من ${total}` })),
    el('div', { class: 'proj-progress', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(total), 'aria-valuenow': String(st.n), 'aria-label': 'تقدمك في المشروع' }, el('span')),
    el('div', { class: 'prose' }, el('h2', { text: `الخطوة ${st.n}: ${st.title}` }), ...renderMarkdown(st.intro)),
    el('div', { class: 'proj-runbar' }, runAll, el('small', { class: 'muted', text: 'أو شغّل الخلايا واحدة واحدة بالترتيب.' })),
    ...cells, outro,
    sectionPager(project.steps, i, hrefOf, '#project', 'كل خطوات المشروع'));
  view.querySelector('.proj-progress span').style.width = `${Math.round(st.n / total * 100)}%`;
}


// ===== لوحة التنبؤ: يُدخل المتدرب بيانات مشترك ويرى النتيجة =====
const AR = {
  area: { Adhamiya: 'الأعظمية', Bayaa: 'البياع', Dora: 'الدورة', Kadhimiya: 'الكاظمية', Karrada: 'الكرادة', Mansour: 'المنصور', Shaab: 'الشعب', Zayouna: 'زيونة' },
  payment_method: { Cash: 'نقدًا في المكتب', Online: 'إلكترونيًا', Collector: 'عن طريق الجابي' },
  subscription_type: { Residential: 'منزلي', Commercial: 'تجاري' },
  month: { 5: 'أيار', 6: 'حزيران', 7: 'تموز' },
};
const ALGOS = ['lr', 'tree', 'knn'];
const PRESETS = [
  { label: 'مشترك ملتزم', v: { past_late_count: 0, bill_amount_iqd: 30000, years_subscribed: 15, month: 7, payment_method: 'Online', subscription_type: 'Residential', area: 'Mansour' } },
  { label: 'حالة متوسطة', v: { past_late_count: 2, bill_amount_iqd: 55000, years_subscribed: 8, month: 6, payment_method: 'Collector', subscription_type: 'Residential', area: 'Karrada' } },
  { label: 'متأخر عادةً', v: { past_late_count: 5, bill_amount_iqd: 85000, years_subscribed: 3, month: 7, payment_method: 'Cash', subscription_type: 'Residential', area: 'Dora' } },
];
let mdl = null;
const fmtIQD = (n) => Number(n).toLocaleString('en-US') + ' دينار';

function featureText(col, x) {
  if (col === 'past_late_count') return `التأخير السابق (${x} مرات)`;
  if (col === 'bill_amount_iqd') return `قيمة الفاتورة (${fmtIQD(x)})`;
  if (col === 'years_subscribed') return `سنوات الاشتراك (${x})`;
  if (col === 'month') return `الشهر (${AR.month[x] || x})`;
  if (col === 'payment_method_Online') return x ? 'يدفع إلكترونيًا' : 'لا يدفع إلكترونيًا';
  if (col === 'payment_method_Collector') return x ? 'يدفع عن طريق الجابي' : 'لا يدفع عن طريق الجابي';
  if (col === 'subscription_type_Residential') return x ? 'اشتراك منزلي' : 'اشتراك تجاري';
  if (col.startsWith('area_')) { const a = AR.area[col.slice(5)]; return x ? `منطقة ${a}` : `ليس من منطقة ${a}`; }
  return col;
}

function ruleText(r) {
  const c = r.feature;
  if (['past_late_count', 'bill_amount_iqd', 'years_subscribed', 'month'].includes(c)) {
    const t = c === 'bill_amount_iqd' ? fmtIQD(Math.round(r.threshold)) : (Math.round(r.threshold * 10) / 10);
    const name = { past_late_count: 'التأخير السابق', bill_amount_iqd: 'قيمة الفاتورة', years_subscribed: 'سنوات الاشتراك', month: 'رقم الشهر' }[c];
    return `${name} ${r.left ? 'لا يزيد على' : 'أكبر من'} ${t}`;
  }
  return featureText(c, r.left ? 0 : 1);
}

function slider(id, label, min, max, step, val, fmt, onInput) {
  const out = el('output', { for: id, text: fmt(val) });
  const inp = el('input', { type: 'range', id, min: String(min), max: String(max), step: String(step) });
  inp.value = String(val);
  inp.addEventListener('input', () => { out.textContent = fmt(inp.value); onInput(Number(inp.value)); });
  return { node: el('div', { class: 'db-field' }, el('div', { class: 'db-label' }, el('label', { for: id, text: label }), out), inp), set: (v) => { inp.value = String(v); out.textContent = fmt(v); } };
}

function choice(name, label, options, val, onPick) {
  const box = el('div', { class: 'db-seg', role: 'radiogroup', 'aria-label': label });
  const inputs = options.map(([v, t]) => {
    const id = `db-${name}-${v}`;
    const inp = el('input', { type: 'radio', name: 'db-' + name, id, value: String(v), class: 'visually-hidden' });
    inp.checked = String(v) === String(val);
    inp.addEventListener('change', () => onPick(v));
    box.append(inp, el('label', { for: id, text: t }));
    return inp;
  });
  return { node: el('div', { class: 'db-field' }, el('div', { class: 'db-label' }, el('span', { text: label })), box), set: (v) => inputs.forEach((i) => { i.checked = i.value === String(v); }) };
}

async function projectDashboard(view) {
  if (!mdl) {
    view.replaceChildren(el('p', { class: 'muted', text: 'جارٍ تحميل النماذج…' }));
    try { mdl = await loadJSON('assets/project/electricity-model.json'); }
    catch (e) { view.replaceChildren(el('p', { text: 'تعذّر تحميل النماذج. أعد تحميل الصفحة.' })); return; }
  }
  const state = { ...PRESETS[1].v };
  let algo = 'lr';
  const R = mdl.ranges;

  const result = el('div', { class: 'db-result', 'aria-live': 'polite' });
  const why = el('div', { class: 'db-why' });
  const compare = el('div', { class: 'db-compare' });
  const perf = el('div', { class: 'db-perf' });
  const algoBox = el('div', { class: 'db-algos', role: 'radiogroup', 'aria-label': 'اختر الخوارزمية' });

  const fields = {
    past_late_count: slider('db-late', 'عدد مرات التأخير السابقة', R.past_late_count[0], R.past_late_count[1], 1, state.past_late_count, (v) => `${v} مرات`, (v) => { state.past_late_count = v; update(); }),
    bill_amount_iqd: slider('db-bill', 'قيمة الفاتورة', 10000, 400000, 1000, state.bill_amount_iqd, fmtIQD, (v) => { state.bill_amount_iqd = v; update(); }),
    years_subscribed: slider('db-years', 'سنوات الاشتراك', R.years_subscribed[0], R.years_subscribed[1], 1, state.years_subscribed, (v) => `${v} سنة`, (v) => { state.years_subscribed = v; update(); }),
    month: choice('month', 'شهر الفاتورة', R.month.map((m) => [m, AR.month[m]]), state.month, (v) => { state.month = Number(v); update(); }),
    payment_method: choice('pay', 'طريقة الدفع', mdl.categories.payment_method.map((p) => [p, AR.payment_method[p]]), state.payment_method, (v) => { state.payment_method = v; update(); }),
    subscription_type: choice('type', 'نوع الاشتراك', mdl.categories.subscription_type.map((t) => [t, AR.subscription_type[t]]), state.subscription_type, (v) => { state.subscription_type = v; update(); }),
  };
  const areaSel = el('select', { class: 'input', id: 'db-area' }, ...mdl.categories.area.map((a) => el('option', { value: a, text: AR.area[a] })));
  areaSel.value = state.area;
  areaSel.addEventListener('change', () => { state.area = areaSel.value; update(); });
  const presets = el('div', { class: 'db-presets' }, el('span', { class: 'muted', text: 'أمثلة جاهزة:' }), ...PRESETS.map((p) => {
    const b = el('button', { class: 'btn btn--small', type: 'button', text: p.label });
    b.addEventListener('click', () => {
      Object.assign(state, p.v);
      for (const k of Object.keys(fields)) fields[k].set(state[k]);
      areaSel.value = state.area; update();
    });
    return b;
  }));

  ALGOS.forEach((a) => {
    const m = mdl.models[a];
    const id = 'db-algo-' + a;
    const inp = el('input', { type: 'radio', name: 'db-algo', id, value: a, class: 'visually-hidden' });
    inp.checked = a === algo;
    inp.addEventListener('change', () => { algo = a; update(); });
    algoBox.append(inp, el('label', { for: id }, el('strong', { text: m.name }), el('span', { text: `الدقة ${m.metrics.accuracy}%` })));
  });

  function update() {
    const x = encode(state, mdl.columns);
    const r = predict(algo, x, mdl);
    const pct = Math.round(r.prob * 100);
    const late = r.prob >= 0.5;
    const ring = el('div', { class: 'db-ring' + (late ? ' is-late' : '') }, el('strong', { text: pct + '%' }), el('small', { text: 'احتمال التأخير' }));
    ring.style.setProperty('--p', String(pct));
    result.replaceChildren(ring, el('div', { class: 'db-verdict' },
      el('p', { class: 'db-verdict-main' + (late ? ' is-late' : ''), text: late ? 'النتيجة: سيتأخر في الدفع غالبًا' : 'النتيجة: سيدفع في موعده غالبًا' }),
      el('p', { class: 'muted', text: `حسب ${mdl.models[algo].name}، ودقته على بيانات الاختبار ${mdl.models[algo].metrics.accuracy}%.` }),
      el('p', { class: 'db-action', text: r.prob >= 0.4 ? '📩 الإجراء المقترح: أرسل له رسالة تذكير قبل موعد الدفع (الاحتمال 40% فأكثر).' : '✓ الإجراء المقترح: لا حاجة إلى تذكير.' })));

    let reasons;
    if (algo === 'lr') {
      const top = [...r.parts].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 4);
      reasons = el('ul', {}, ...top.map((p) => el('li', { class: p.value > 0 ? 'up' : 'down' }, el('span', { text: featureText(p.name, x[mdl.columns.indexOf(p.name)]) }), el('small', { text: p.value > 0 ? 'يرفع احتمال التأخير' : 'يخفض احتمال التأخير' }))));
      why.replaceChildren(el('h3', { text: 'لماذا؟ أكثر العوامل تأثيرًا' }), reasons);
    } else if (algo === 'tree') {
      why.replaceChildren(el('h3', { text: 'لماذا؟ الأسئلة التي طرحتها الشجرة' }), el('ol', {}, ...r.path.map((p) => el('li', { text: ruleText(p) }))),
        el('p', { class: 'muted', text: `في نهاية هذا الفرع تأخر ${pct}% من مشتركي التدريب.` }));
    } else {
      why.replaceChildren(el('h3', { text: 'لماذا؟ أشبه المشتركين به' }), el('p', { text: `بحثنا عن أقرب ${r.k} مشتركين يشبهونه في بيانات التدريب: تأخر منهم ${r.late}، ودفع ${r.k - r.late} في موعدهم.` }),
        el('div', { class: 'db-dots', 'aria-hidden': 'true' }, ...Array.from({ length: r.k }, (_, i) => el('span', { class: i < r.late ? 'late' : '' }))));
    }

    compare.replaceChildren(el('h3', { text: 'رأي الخوارزميات الثلاث في المشترك نفسه' }),
      el('table', { class: 'db-table' }, el('thead', {}, el('tr', {}, ...['الخوارزمية', 'الدقة', 'احتمال التأخير', 'النتيجة'].map((h) => el('th', { scope: 'col', text: h })))),
        el('tbody', {}, ...ALGOS.map((a) => {
          const p = predict(a, x, mdl).prob;
          return el('tr', { class: a === algo ? 'is-cur' : null }, el('td', { text: mdl.models[a].name }), el('td', { text: mdl.models[a].metrics.accuracy + '%' }),
            el('td', { text: Math.round(p * 100) + '%' }), el('td', {}, el('span', { class: 'qa-badge ' + (p >= .5 ? 'is-fail' : 'is-pass'), text: p >= .5 ? 'يتأخر' : 'في موعده' })));
        }))));

    const mt = mdl.models[algo].metrics, cm = mt.cm;
    perf.replaceChildren(el('h3', { text: `أداء ${mdl.models[algo].name} على ${mt.test_size} فاتورة لم يرها` }),
      el('div', { class: 'qa-stats' },
        el('div', {}, el('strong', { text: mt.accuracy + '%' }), el('span', { text: 'الدقة' })),
        el('div', {}, el('strong', { text: mt.recall + '%' }), el('span', { text: 'اكتشاف المتأخرين' })),
        el('div', {}, el('strong', { text: mt.precision + '%' }), el('span', { text: 'صدق الإنذار' }))),
      el('table', { class: 'db-cm' }, el('caption', { text: 'مصفوفة الالتباس' }),
        el('thead', {}, el('tr', {}, el('td'), el('th', { scope: 'col', text: 'تنبأ: في موعده' }), el('th', { scope: 'col', text: 'تنبأ: يتأخر' }))),
        el('tbody', {},
          el('tr', {}, el('th', { scope: 'row', text: 'الحقيقة: في موعده' }), el('td', { class: 'ok', text: String(cm.tn) }), el('td', { class: 'bad', text: String(cm.fp) })),
          el('tr', {}, el('th', { scope: 'row', text: 'الحقيقة: تأخر' }), el('td', { class: 'bad', text: String(cm.fn) }), el('td', { class: 'ok', text: String(cm.tp) })))));
  }

  view.replaceChildren(
    el('p', { class: 'part-crumb' }, el('a', { href: '#map', text: 'المخطط' }), el('a', { href: '#project', text: 'المشروع التطبيقي' }), el('span', { text: 'لوحة التنبؤ' })),
    el('header', { class: 'proj-head' }, el('h1', { text: 'لوحة التنبؤ: هل سيتأخر المشترك؟' }),
      el('p', { class: 'summary', text: 'غيّر بيانات المشترك واختر الخوارزمية، فتظهر النتيجة فورًا. النماذج هي نفسها التي دربناها في المرحلة الخامسة، وتعمل هنا داخل المتصفح.' })),
    presets,
    el('div', { class: 'db-grid' },
      el('section', { class: 'db-card db-inputs', 'aria-label': 'بيانات المشترك' }, el('h2', { text: '1. بيانات المشترك' }),
        fields.past_late_count.node, fields.bill_amount_iqd.node, fields.years_subscribed.node, fields.month.node, fields.payment_method.node, fields.subscription_type.node,
        el('div', { class: 'db-field' }, el('div', { class: 'db-label' }, el('label', { for: 'db-area', text: 'المنطقة' })), areaSel)),
      el('section', { class: 'db-card db-out', 'aria-label': 'النتيجة' }, el('h2', { text: '2. اختر الخوارزمية' }), algoBox,
        el('h2', { text: '3. النتيجة' }), result, why)),
    el('div', { class: 'db-grid db-grid--even' }, el('section', { class: 'db-card' }, compare), el('section', { class: 'db-card' }, perf)),
    el('p', { class: 'hint', text: 'ملاحظة: البيانات تدريبية مُحاكاة، والنتيجة توضيح لطريقة عمل النماذج لا حكم على أشخاص حقيقيين.' }));
  update();
}

async function showProject(h) {
  const view = $('project-view');
  if (!project) {
    view.replaceChildren(el('p', { class: 'muted', text: 'جارٍ تحميل المشروع…' }));
    try { project = await loadJSON(PROJ.json); }
    catch (e) { view.replaceChildren(el('p', { text: 'تعذّر تحميل المشروع. أعد تحميل الصفحة.' })); return; }
  }
  if (h === 'project-dashboard') {
    await projectDashboard(view);
    document.title = 'لوحة التنبؤ | المشروع التطبيقي';
    window.scrollTo({ top: 0 });
    return;
  }
  const m = /^project-(\d+)$/.exec(h);
  const i = m ? Number(m[1]) - 1 : -1;
  if (i >= 0 && i < project.steps.length) {
    projectStep(view, i);
    document.title = `${project.steps[i].title} | المشروع التطبيقي`;
  } else {
    projectOverview(view);
    document.title = 'المشروع التطبيقي: ' + project.title;
  }
  window.scrollTo({ top: 0 });
  view.focus({ preventScroll: true });
}

function show() {
  let h = decodeURIComponent(location.hash.slice(1));
  const isProj = /^project(-\d+|-dashboard)?$/.test(h);
  $('project-view').hidden = !isProj;
  if (isProj) {
    $('map').hidden = true;
    document.querySelector('.learn-intro').hidden = true;
    $('step-view').hidden = true;
    showProject(h);
    return;
  }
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
