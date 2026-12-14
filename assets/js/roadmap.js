import { el, icon, safeUrl, loadText, loadJSON, fillChrome, renderMarkdown, colabUrl, splitSections, sectionPager, codeBlock } from './common.js?v=20261214c';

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

async function showProject(h) {
  const view = $('project-view');
  if (!project) {
    view.replaceChildren(el('p', { class: 'muted', text: 'جارٍ تحميل المشروع…' }));
    try { project = await loadJSON(PROJ.json); }
    catch (e) { view.replaceChildren(el('p', { text: 'تعذّر تحميل المشروع. أعد تحميل الصفحة.' })); return; }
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
  const isProj = /^project(-\d+)?$/.test(h);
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
