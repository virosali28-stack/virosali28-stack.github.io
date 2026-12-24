import { el, icon, fillChrome, toast } from './common.js?v=20261225a';
import { renderPreview, PREVIEWABLE } from './preview.js?v=20261225a';
import {
  unlock, fetchBytes, decryptBytes, VAULT_DIR, VaultError,
  kindOf, KIND_LABEL, mimeOf, previewMode, formatSize, formatDate
} from './vault.js?v=20261225a';

const $ = (id) => document.getElementById(id);
const state = { key: null, files: [], cat: '', q: '', kind: '', sort: 'new', blobs: new Map(), current: null, lastFocus: null };

/* ---------- فتح المكتبة ---------- */
async function onUnlock(e) {
  e.preventDefault();
  const pw = $('password').value;
  const err = $('gate-error');
  const btn = $('unlock-btn');
  if (!pw) { err.textContent = 'اكتب كلمة المرور أولًا.'; return; }
  btn.disabled = true;
  btn.textContent = 'جارٍ التحقق…';
  err.textContent = '';
  try {
    const { key, manifest } = await unlock(pw);
    state.key = key;
    state.files = manifest.files.map((f) => ({ ...f, cat: f.cat || 'عام' }));
    $('password').value = '';
    showApp();
  } catch (ex) {
    if (ex instanceof VaultError && ex.code === 'no-vault') err.textContent = 'المكتبة فارغة حاليًا، لم تُضف إليها ملفات بعد.';
    else err.textContent = ex.message || 'تعذّر فتح المكتبة.';
    $('password').select();
  } finally {
    btn.disabled = false;
    btn.textContent = 'فتح المكتبة';
  }
}

function lock() {
  state.key = null;
  state.files = [];
  for (const url of state.blobs.values()) URL.revokeObjectURL(url);
  state.blobs.clear();
  closeViewer();
  $('app').hidden = true;
  $('gate-section').hidden = false;
  $('lock-btn').hidden = true;
  $('password').focus();
}

function showApp() {
  $('gate-section').hidden = true;
  $('app').hidden = false;
  $('lock-btn').hidden = false;
  // أنواع الملفات الموجودة فعلًا
  const kinds = [...new Set(state.files.map((f) => kindOf(f.name)))];
  $('kind').replaceChildren(el('option', { value: '', text: 'كل الأنواع' }),
    ...kinds.map((k) => el('option', { value: k, text: KIND_LABEL[k] })));
  readHash();
  render();
  const fid = new URLSearchParams(location.hash.slice(1)).get('f');
  if (fid) {
    const f = state.files.find((x) => x.id === fid);
    if (f) openViewer(f); else toast('الملف المطلوب لم يعد موجودًا في المكتبة.');
  } else {
    $('q').focus();
  }
}

/* ---------- الروابط المباشرة ---------- */
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  state.cat = p.get('cat') || '';
}
function writeHash(extra) {
  const p = new URLSearchParams();
  if (state.cat) p.set('cat', state.cat);
  if (extra) for (const [k, v] of Object.entries(extra)) p.set(k, v);
  const h = p.toString();
  history.replaceState(null, '', h ? '#' + h : location.pathname);
}
function fileLink(f) { return location.origin + location.pathname + '#f=' + encodeURIComponent(f.id); }

/* ---------- العرض ---------- */
function visibleFiles() {
  const q = state.q.trim().toLowerCase();
  const list = state.files.filter((f) =>
    (!state.cat || f.cat === state.cat) &&
    (!state.kind || kindOf(f.name) === state.kind) &&
    (!q || (f.name + ' ' + (f.desc || '') + ' ' + (f.cat || '')).toLowerCase().includes(q)));
  const by = {
    new: (a, b) => String(b.added).localeCompare(String(a.added)),
    old: (a, b) => String(a.added).localeCompare(String(b.added)),
    name: (a, b) => a.name.localeCompare(b.name, 'ar'),
    size: (a, b) => (b.size || 0) - (a.size || 0)
  }[state.sort];
  return list.sort(by);
}

function renderChips() {
  const counts = new Map();
  for (const f of state.files) counts.set(f.cat || 'عام', (counts.get(f.cat || 'عام') || 0) + 1);
  const mk = (value, label, n) => el('button', {
    type: 'button', class: 'chip', 'aria-pressed': String(state.cat === value),
    onclick: () => { state.cat = value; writeHash(); render(); }
  }, label, el('span', { class: 'count', text: n }));
  $('chips').replaceChildren(mk('', 'الكل', state.files.length),
    ...[...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ar')).map(([c, n]) => mk(c, c, n)));
}

function render() {
  if (state.cat && !state.files.some((f) => f.cat === state.cat)) state.cat = '';
  renderChips();
  const list = visibleFiles();
  $('lib-count').textContent = state.files.length + ' ملف';
  const ul = $('file-list');
  if (!state.files.length) {
    ul.replaceChildren(el('li', { class: 'empty' }, el('strong', { text: 'المكتبة فارغة' }), 'لم تُضف ملفات بعد.'));
    return;
  }
  if (!list.length) {
    ul.replaceChildren(el('li', { class: 'empty' }, el('strong', { text: 'لا توجد نتائج' }), 'جرّب كلمة بحث أخرى أو اختر "الكل".'));
    return;
  }
  ul.replaceChildren(...list.map((f) => {
    const kind = kindOf(f.name);
    return el('li', { class: 'file-row', 'data-kind': kind },
      el('span', { class: 'file-spine', 'aria-hidden': 'true' }),
      el('button', { type: 'button', class: 'file-open', onclick: () => openViewer(f) },
        el('span', { class: 'file-name', text: f.name }),
        f.desc ? el('span', { class: 'file-desc', text: f.desc }) : null,
        el('span', { class: 'file-meta' },
          el('span', { class: 'kind-tag', text: KIND_LABEL[kind] }),
          el('span', { text: f.cat || 'عام' }),
          el('span', { text: formatSize(f.size) }),
          el('span', { text: formatDate(f.added) }))),
      el('span', { class: 'file-actions' },
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'تحميل ' + f.name, title: 'تحميل', onclick: () => download(f) }, icon('download')),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'نسخ رابط ' + f.name, title: 'نسخ الرابط', onclick: () => copyLink(f) }, icon('link'))));
  }));
}

/* ---------- فك تشفير ملف ---------- */
async function getBlobUrl(f, onProgress) {
  if (state.blobs.has(f.id)) return state.blobs.get(f.id);
  const data = await fetchBytes(VAULT_DIR + f.id + '.bin', onProgress);
  const plain = await decryptBytes(state.key, data);
  const url = URL.createObjectURL(new Blob([plain], { type: mimeOf(f.name, f.type) }));
  state.blobs.set(f.id, url);
  return url;
}

function progressView() {
  const bar = el('span');
  const label = el('p', { text: 'جارٍ تنزيل الملف وفك تشفيره…' });
  const node = el('div', { class: 'progress', role: 'status' }, label, el('div', { class: 'progress-bar' }, bar));
  return {
    node,
    update(got, total) {
      if (total) { bar.style.width = Math.round((got / total) * 100) + '%'; label.textContent = 'جارٍ التنزيل… ' + formatSize(got) + ' من ' + formatSize(total); }
      else label.textContent = 'جارٍ التنزيل… ' + formatSize(got);
    }
  };
}

async function download(f) {
  try {
    toast('جارٍ تجهيز الملف…');
    const url = await getBlobUrl(f);
    const a = el('a', { href: url, download: f.name });
    document.body.append(a);
    a.click();
    a.remove();
  } catch (ex) {
    toast(ex.message || 'تعذّر تحميل الملف.');
  }
}

async function copyLink(f) {
  const link = fileLink(f);
  try {
    await navigator.clipboard.writeText(link);
    toast('تم نسخ رابط الملف. من يفتحه سيحتاج كلمة المرور.');
  } catch (e) {
    history.replaceState(null, '', '#f=' + encodeURIComponent(f.id));
    toast('انسخ الرابط من شريط العنوان.');
  }
}

/* ---------- العارض ---------- */
async function openViewer(f) {
  state.current = f;
  state.lastFocus = document.activeElement;
  const kind = kindOf(f.name);
  $('viewer-title').textContent = f.name;
  $('viewer-meta').replaceChildren(
    el('span', { class: 'kind-tag', 'data-kind': kind, text: KIND_LABEL[kind] }),
    el('span', { text: f.cat || 'عام' }), el('span', { text: formatSize(f.size) }), el('span', { text: formatDate(f.added) }));
  $('viewer').hidden = false;
  $('scrim').hidden = false;
  writeHash({ f: f.id });
  $('viewer-close').focus();

  const body = $('viewer-body');
  body.classList.remove('viewer-body--doc');
  const ext = (/\.([^.]+)$/.exec(f.name) || [])[1]?.toLowerCase() || '';
  const mode = previewMode(f.name);
  const rich = PREVIEWABLE.includes(ext) && !['pdf', 'image', 'video', 'audio'].includes(mode);
  if (!mode && !rich) {
    body.replaceChildren(el('div', { class: 'empty' },
      el('strong', { text: 'لا تتوفر معاينة لهذا النوع' }),
      f.desc || 'حمّل الملف لفتحه على جهازك.'));
    return;
  }
  const prog = progressView();
  body.replaceChildren(prog.node);
  try {
    const url = await getBlobUrl(f, prog.update);
    if (state.current !== f) return;
    let node;
    if (rich) {
      const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
      node = await renderPreview(f.name, bytes);
      body.classList.add('viewer-body--doc');
    }
    else if (mode === 'pdf') node = el('iframe', { src: url, title: f.name });
    else if (mode === 'image') node = el('img', { src: url, alt: f.name });
    else if (mode === 'video') node = el('video', { src: url, controls: true, playsinline: true });
    else if (mode === 'audio') node = el('audio', { src: url, controls: true });
    if (state.current !== f) return;
    body.replaceChildren(node || el('div', { class: 'empty' }, el('strong', { text: 'لا تتوفر معاينة لهذا الملف' })));
  } catch (ex) {
    if (state.current !== f) return;
    body.replaceChildren(el('div', { class: 'empty' }, el('strong', { text: 'تعذّرت معاينة الملف' }), (ex.message || '') + ' يمكنك تحميله وفتحه على جهازك.'));
  }
}

function closeViewer() {
  if ($('viewer').hidden) return;
  $('viewer').hidden = true;
  $('scrim').hidden = true;
  $('viewer-body').replaceChildren();
  state.current = null;
  writeHash();
  state.lastFocus?.focus?.();
}

/* ---------- البدء ---------- */
function init() {
  fillChrome();
  $('viewer-close').append(icon('close'));
  $('gate-form').addEventListener('submit', onUnlock);
  $('lock-btn').addEventListener('click', lock);
  $('q').addEventListener('input', (e) => { state.q = e.target.value; render(); });
  $('kind').addEventListener('change', (e) => { state.kind = e.target.value; render(); });
  $('sort').addEventListener('change', (e) => { state.sort = e.target.value; render(); });
  $('scrim').addEventListener('click', closeViewer);
  $('viewer-close').addEventListener('click', closeViewer);
  $('viewer-download').addEventListener('click', () => state.current && download(state.current));
  $('viewer-copy').addEventListener('click', () => state.current && copyLink(state.current));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeViewer(); });
  $('password').focus();
}
init();
