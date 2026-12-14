import { el, icon, toast } from './common.js?v=20261214a';
import { quizEndpoint, quizCall } from './quizapi.js?v=20261214a';

// تبويب «التقييمات» في لوحة التحكم: إعدادات الاستمارة، ومراجعة الآراء ونشرها، والتصدير
let C = null;
let root = null;
const api = () => quizEndpoint(C.S.profile);
const key = () => { try { return localStorage.getItem('quiz-admin-key') || ''; } catch (e) { return ''; } };
const call = (action, extra = {}) => quizCall(api(), { action, key: key(), ...extra });

export function buildRatings(panel, ctx) {
  C = ctx; root = panel;
  draw();
}

async function draw() {
  root.replaceChildren(el('h2', { text: 'تقييمات المشاركين' }), el('p', { class: 'muted', text: 'جارٍ التحميل…' }));
  if (!api() || !key()) {
    root.replaceChildren(el('h2', { text: 'تقييمات المشاركين' }),
      el('div', { class: 'card' }, el('p', { text: 'التقييمات تستخدم خادم الاختبارات نفسه. اربطه أولًا من تبويب «الاختبارات»، ثم ارجع إلى هنا.' })));
    return;
  }
  let data;
  try { data = await call('adminRatings'); }
  catch (e) {
    const hint = /طلب غير معروف/.test(e.message) ? 'حدّث كود الخادم في Apps Script بالنسخة الجديدة، ثم انشر «إصدارًا جديدًا».' : '';
    root.replaceChildren(el('h2', { text: 'تقييمات المشاركين' }), el('div', { class: 'card' }, el('p', { class: 'status-line', 'data-state': 'error', text: e.message }), hint ? el('p', { text: hint }) : ''));
    return;
  }
  root.replaceChildren(el('h2', { text: 'تقييمات المشاركين' }), settingsCard(data.cfg), listCard(data.ratings, data.cfg));
}

function checkbox(label, checked, onChange) {
  const id = 'rc' + Math.random().toString(36).slice(2, 8);
  const inp = el('input', { type: 'checkbox', id });
  inp.checked = !!checked;
  inp.addEventListener('change', () => onChange(inp.checked));
  return el('label', { class: 'row qa-check', for: id }, inp, el('span', { text: label }));
}

function settingsCard(cfg) {
  const c = { ...cfg };
  const st = el('p', { class: 'status-line', role: 'status', 'aria-live': 'polite' });
  const save = el('button', { class: 'btn btn--primary', type: 'button' }, 'حفظ الإعدادات');
  save.addEventListener('click', async () => {
    save.disabled = true; C.status(st, 'جارٍ الحفظ…');
    try { await call('adminRatingCfg', { cfg: c }); C.status(st, 'حُفظت الإعدادات.', 'ok'); }
    catch (e) { C.status(st, e.message, 'error'); }
    finally { save.disabled = false; }
  });
  return el('details', { class: 'card qa-help' },
    el('summary', { text: 'إعدادات استمارة التقييم' }),
    el('div', { class: 'qa-checks' },
      checkbox('الاستمارة مفتوحة للمشاركين', c.open, (v) => { c.open = v; }),
      checkbox('نشر آراء المشاركين تلقائيًا دون مراجعة', c.autoPublish, (v) => { c.autoPublish = v; })),
    el('div', { class: 'grid-2' },
      C.field('البرامج التدريبية (برنامج في كل سطر)', c.programs.join('\n'), (v) => { c.programs = v.split('\n').map((x) => x.trim()).filter(Boolean); }, { textarea: true, rows: 4 }),
      C.field('محاور التقييم من 10 (محور في كل سطر)', c.criteria.join('\n'), (v) => { c.criteria = v.split('\n').map((x) => x.trim()).filter(Boolean); }, { textarea: true, rows: 5, hint: 'التقييم العام من 10 موجود دائمًا، وهذه محاور إضافية.' })),
    el('div', { class: 'row' }, save), st);
}

function csv(rows, cfg) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['الوقت', 'اسم المشارك', 'البرنامج', 'التقييم العام من 10', ...cfg.criteria, 'الرأي', 'يوافق على النشر', 'منشور'];
  const lines = rows.map((r) => [new Date(r.time).toLocaleString('ar-IQ'), r.name, r.program, r.overall, ...cfg.criteria.map((k) => r.criteria[k] ?? ''), r.comment, r.consent ? 'نعم' : 'لا', r.approved ? 'نعم' : 'لا'].map(esc).join(','));
  const blob = new Blob(['﻿' + [head.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = el('a', { href: URL.createObjectURL(blob), download: 'تقييمات المشاركين.csv' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function listCard(all, cfg) {
  const box = el('div', { class: 'card' });
  let filter = '';
  const sel = el('select', { class: 'input', 'aria-label': 'تصفية حسب البرنامج' }, el('option', { value: '', text: 'كل البرامج' }), ...cfg.programs.map((p) => el('option', { value: p, text: p })));
  sel.addEventListener('change', () => { filter = sel.value; render(); });
  const render = () => {
    const rows = all.filter((r) => !filter || r.program === filter);
    const n = rows.length;
    const avg = n ? Math.round(rows.reduce((s, r) => s + r.overall, 0) / n * 10) / 10 : 0;
    const pending = rows.filter((r) => r.consent && r.comment && !r.approved).length;
    const dl = el('button', { class: 'btn btn--small', type: 'button', disabled: !n || null, onclick: () => csv(rows, cfg) }, icon('download'), 'تحميل Excel (CSV)');
    const refresh = el('button', { class: 'btn btn--small', type: 'button', onclick: draw }, 'تحديث');
    box.replaceChildren(
      el('div', { class: 'list-item-head' }, el('h3', { text: 'التقييمات المستلمة' }), el('span', { class: 'row' }, cfg.programs.length > 1 ? sel : '', refresh, dl)),
      el('div', { class: 'qa-stats' },
        el('div', {}, el('strong', { text: String(n) }), el('span', { text: 'تقييم مستلم' })),
        el('div', {}, el('strong', { text: n ? `${avg}/10` : '—' }), el('span', { text: 'متوسط التقييم العام' })),
        el('div', {}, el('strong', { text: String(pending) }), el('span', { text: 'رأي ينتظر موافقتك على النشر' }))),
      n ? el('div', { class: 'rt-admin-list' }, ...rows.map((r) => row(r, cfg))) : el('p', { class: 'muted', text: 'لم يصل أي تقييم بعد.' }),
      el('p', { class: 'hint', text: 'المتوسط في صفحة التقييمات يُحسب من كل التقييمات. النشر يخص الآراء المكتوبة فقط، ولا يظهر إلا رأي من وافق على النشر.' }));
  };
  const row = (r, cfgx) => {
    const pub = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(r.approved), text: r.approved ? 'منشور' : 'غير منشور', disabled: !(r.consent && r.comment) || null });
    pub.addEventListener('click', async () => {
      pub.disabled = true;
      try { await call('adminRatingSet', { id: r.id, approved: !r.approved }); r.approved = !r.approved; toast(r.approved ? 'نُشر الرأي' : 'أُخفي الرأي'); render(); }
      catch (e) { toast(e.message); pub.disabled = false; }
    });
    const del = el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'حذف تقييم ' + r.name }, icon('trash'));
    del.addEventListener('click', async () => {
      if (!confirm(`حذف تقييم «${r.name}»؟ سيُحذف من المتوسط أيضًا.`)) return;
      try { await call('adminRatingDelete', { id: r.id }); all.splice(all.indexOf(r), 1); toast('حُذف التقييم'); render(); } catch (e) { toast(e.message); }
    });
    return el('div', { class: 'qa-row rt-admin-row' },
      el('span', { class: 'rt-badge', text: `${r.overall}/10` }),
      el('div', { class: 'qa-row-t' },
        el('strong', { text: r.name }),
        el('small', { text: [cfg.programs.length > 1 ? r.program : '', new Date(r.time).toLocaleString('ar-IQ', { dateStyle: 'medium', timeStyle: 'short' })].filter(Boolean).join(' · ') }),
        el('small', { class: 'rt-admin-crit', text: cfgx.criteria.map((k) => `${k}: ${r.criteria[k] ?? '—'}`).join(' · ') }),
        r.comment ? el('p', { class: 'rt-admin-comment', text: r.comment }) : '',
        !r.consent && r.comment ? el('small', { class: 'muted', text: 'لم يوافق على نشر رأيه.' }) : ''),
      pub, del);
  };
  render();
  return box;
}
