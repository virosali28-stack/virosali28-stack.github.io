import { el, icon, setupThemeToggle, toast, renderMarkdown } from './common.js';
import { GitHub } from './github.js';
import {
  deriveKey, encryptBytes, decryptBytes, encryptJson, decryptJson, toB64, fromB64,
  randomId, DEFAULT_ITERATIONS, formatSize, assertCryptoAvailable, kindOf, KIND_LABEL
} from './vault.js';

const $ = (id) => document.getElementById(id);
const MB = 1024 * 1024;
const STORE_KEY = 'site-admin-session';

const S = {
  gh: null,
  profile: null,
  lessons: [],
  md: {},            // نص كل درس حسب المعرّف
  dirty: new Set(),  // أقسام فيها تعديلات غير محفوظة
  pending: new Map() // ملفات مرفوعة لم تُحفظ بعد: path -> { bytes, url }
};

/* ============ أدوات واجهة ============ */
let uid = 0;
function field(label, value, onInput, o = {}) {
  const id = 'f' + (++uid);
  const attrs = { class: 'input' + (o.code ? ' code-input' : ''), id, dir: o.dir || null, placeholder: o.placeholder || null, type: o.type || null, rows: o.rows || null };
  const input = o.textarea ? el('textarea', attrs) : el('input', attrs);
  input.value = value ?? '';
  input.addEventListener('input', () => onInput(input.value));
  return el('div', { class: 'field' }, el('label', { for: id, text: label }), input, o.hint ? el('span', { class: 'hint', text: o.hint }) : null);
}
function markDirty(section) { S.dirty.add(section); }
function status(node, text, state = '') { node.textContent = text; node.dataset.state = state; }
function savebar(label, onSave) {
  const st = el('p', { class: 'status-line', role: 'status', 'aria-live': 'polite' });
  const btn = el('button', { class: 'btn btn--primary', type: 'button', text: label });
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try { await onSave((t) => status(st, t)); status(st, 'تم الحفظ. سيظهر التحديث في الموقع خلال دقيقة أو دقيقتين.', 'ok'); toast('تم الحفظ'); }
    catch (e) { status(st, e.message || 'تعذّر الحفظ.', 'error'); }
    finally { btn.disabled = false; }
  });
  return el('div', { class: 'savebar' }, btn, st);
}
function readFile(file) { return file.arrayBuffer().then((b) => new Uint8Array(b)); }
function pickFile(accept, multiple = false) {
  return new Promise((resolve) => {
    const inp = el('input', { type: 'file', accept, multiple: multiple || null, class: 'visually-hidden' });
    inp.addEventListener('change', () => { resolve([...inp.files]); inp.remove(); });
    document.body.append(inp);
    inp.click();
  });
}

/** تصغير صورة وقصّها بنسبة محددة، والناتج WebP (أو JPEG إذا لم يدعم المتصفح WebP) */
async function processImage(file, { w, h, focusY = 0.25 } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('تعذّر قراءة الصورة.')); i.src = url; });
    let tw = w, th = h;
    if (!th) { const s = Math.min(1, w / img.naturalWidth); tw = Math.round(img.naturalWidth * s); th = Math.round(img.naturalHeight * s); }
    const canvas = el('canvas'); canvas.width = tw; canvas.height = th;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, tw, th);
    const scale = Math.max(tw / img.naturalWidth, th / img.naturalHeight);
    const sw = tw / scale, sh = th / scale;
    const sx = (img.naturalWidth - sw) / 2;
    const sy = Math.max(0, Math.min(img.naturalHeight - sh, (img.naturalHeight - sh) * focusY));
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, tw, th);
    let blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.86));
    if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: blob.type === 'image/webp' ? 'webp' : 'jpg', url: URL.createObjectURL(blob) };
  } finally { URL.revokeObjectURL(url); }
}

/* ============ الدخول ============ */
function saveSession(cfg, remember) {
  const data = JSON.stringify(cfg);
  try {
    sessionStorage.setItem(STORE_KEY, data);
    if (remember) localStorage.setItem(STORE_KEY, data); else localStorage.removeItem(STORE_KEY);
  } catch (e) {}
}
function loadSession() {
  try { return JSON.parse(sessionStorage.getItem(STORE_KEY) || localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { return null; }
}
function clearSession() { try { sessionStorage.removeItem(STORE_KEY); localStorage.removeItem(STORE_KEY); } catch (e) {} }

async function login(cfg, remember) {
  const st = $('login-status');
  status(st, 'جارٍ الاتصال بالمستودع…');
  $('login-btn').disabled = true;
  try {
    const gh = new GitHub(cfg);
    await gh.checkRepo();
    const [profile, lessons] = await Promise.all([gh.readJSON('assets/data/profile.json'), gh.readJSON('assets/data/lessons.json')]);
    if (!profile) throw new Error('لم يُعثر على ملف assets/data/profile.json في المستودع. ارفع ملفات الموقع أولًا.');
    S.gh = gh; S.profile = profile; S.lessons = lessons || [];
    saveSession(cfg, remember);
    $('login').hidden = true;
    $('app').hidden = false;
    $('logout-btn').hidden = false;
    buildApp();
    status(st, '');
  } catch (e) {
    status(st, e.message || 'تعذّر الدخول.', 'error');
  } finally { $('login-btn').disabled = false; }
}

/* ============ الأقسام ============ */
const TABS = [
  { id: 'profile', label: 'المعلومات الشخصية', icon: 'user', build: buildProfile },
  { id: 'photo', label: 'الصورة الشخصية', icon: 'image', build: buildPhoto },
  { id: 'certs', label: 'الشهادات', icon: 'award', build: buildCerts },
  { id: 'lessons', label: 'الدروس', icon: 'book', build: buildLessons },
  { id: 'files', label: 'ملفات المكتبة', icon: 'lock', build: buildFiles }
];

function buildApp() {
  const tabs = $('tabs'), panels = $('panels');
  tabs.replaceChildren(); panels.replaceChildren();
  for (const t of TABS) {
    const panel = el('section', { class: 'panel', id: 'panel-' + t.id, role: 'tabpanel', 'aria-labelledby': 'tab-' + t.id, hidden: true });
    const btn = el('button', { type: 'button', role: 'tab', id: 'tab-' + t.id, 'aria-controls': panel.id, 'aria-selected': 'false' }, icon(t.icon), t.label);
    btn.addEventListener('click', () => selectTab(t.id));
    tabs.append(btn); panels.append(panel);
  }
  const first = (location.hash.slice(1) && TABS.some((t) => t.id === location.hash.slice(1))) ? location.hash.slice(1) : 'profile';
  selectTab(first);
}
const built = new Set();
function selectTab(id) {
  for (const t of TABS) {
    const on = t.id === id;
    $('tab-' + t.id).setAttribute('aria-selected', String(on));
    $('panel-' + t.id).hidden = !on;
    if (on && !built.has(id)) { built.add(id); t.build($('panel-' + t.id)); }
  }
  history.replaceState(null, '', '#' + id);
}

function saveProfileChanges(extra = [], message = 'تحديث المعلومات الشخصية', progress) {
  // ربط إعدادات المستودع تلقائيًا لروابط Google Colab
  S.profile.site = { github_user: S.gh.owner, repo: S.gh.repo, branch: S.gh.branch };
  return S.gh.commit([{ path: 'assets/data/profile.json', content: JSON.stringify(S.profile, null, 2) + '\n' }, ...extra], message, progress);
}

/* ---------- المعلومات الشخصية ---------- */
function buildProfile(root) {
  const p = S.profile;
  p.contact ||= {}; p.library ||= { show: true, text: '' }; p.services ||= []; p.expertise ||= [];
  const set = (k) => (v) => { p[k] = v; markDirty('profile'); };
  const setC = (k) => (v) => { p.contact[k] = v; markDirty('profile'); };

  const services = el('div', { class: 'list-editor' });
  const drawServices = () => services.replaceChildren(...p.services.map((s, i) => el('div', { class: 'list-item' },
    el('div', { class: 'list-item-head' }, el('strong', { text: 'خدمة ' + (i + 1) }),
      el('span', {}, moveBtns(p.services, i, drawServices, 'profile'),
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'حذف الخدمة', onclick: () => { p.services.splice(i, 1); markDirty('profile'); drawServices(); } }, icon('trash')))),
    field('العنوان', s.title, (v) => { s.title = v; markDirty('profile'); }),
    field('الوصف', s.text, (v) => { s.text = v; markDirty('profile'); }, { textarea: true, rows: 2 }))));
  drawServices();

  const libShow = el('input', { type: 'checkbox', id: 'lib-show' });
  libShow.checked = p.library.show !== false;
  libShow.addEventListener('change', () => { p.library.show = libShow.checked; markDirty('profile'); });

  root.append(
    el('h2', { text: 'المعلومات الشخصية' }),
    el('div', { class: 'card' }, el('h3', { text: 'التعريف' }),
      el('div', { class: 'grid-2' }, field('الاسم', p.name, set('name')), field('المسمى الوظيفي', p.title, set('title'))),
      field('المؤهل العلمي', p.degree, set('degree')),
      field('السطر الذهبي فوق العنوان', p.eyebrow || 'ماجستير الذكاء الاصطناعي، معالجة اللغة الطبيعية', set('eyebrow')),
      field('العنوان الكبير في الواجهة', p.hero_title || 'خبير الذكاء الاصطناعي ومعالجة اللغة.', set('hero_title')),
      field('النص تحت العنوان', p.hero_text || 'رئيس مبرمجين أقدم. أبني حلول الذكاء الاصطناعي للمؤسسات، وأعلّمها بالعربية خطوة بخطوة بأمثلة تعمل مباشرة.', set('hero_text'), { textarea: true, rows: 3 }),
      field('النبذة', p.bio, set('bio'), { textarea: true, rows: 5 }),
      field('مجالات الخبرة', p.expertise.join('\n'), (v) => { p.expertise = v.split('\n').map((x) => x.trim()).filter(Boolean); markDirty('profile'); }, { textarea: true, rows: 6, hint: 'مجال واحد في كل سطر.' })),
    el('div', { class: 'card' }, el('h3', { text: 'ما أقدّمه (الخدمات)' }), services,
      el('div', {}, el('button', { class: 'btn btn--small', type: 'button', onclick: () => { p.services.push({ title: '', text: '' }); markDirty('profile'); drawServices(); } }, icon('plus'), 'إضافة خدمة'))),
    el('div', { class: 'card' }, el('h3', { text: 'التواصل' }),
      el('div', { class: 'grid-2' },
        field('رقم الهاتف', p.contact.phone, setC('phone'), { dir: 'ltr' }),
        field('رقم واتساب (بالصيغة الدولية دون +)', p.contact.whatsapp, setC('whatsapp'), { dir: 'ltr', placeholder: '9647701234567' }),
        field('البريد الإلكتروني', p.contact.email, setC('email'), { dir: 'ltr', type: 'email' }),
        field('رابط لينكدإن', p.contact.linkedin, setC('linkedin'), { dir: 'ltr' }),
        field('رابط GitHub', p.contact.github, setC('github'), { dir: 'ltr' }),
        field('معرّف نموذج Formspree', p.formspree, set('formspree'), { dir: 'ltr', hint: 'اختياري. يُظهر نموذج مراسلة في الموقع.' }))),
    el('div', { class: 'card' }, el('h3', { text: 'مكتبة المتدربين' }),
      el('label', { class: 'row', for: 'lib-show' }, libShow, el('span', { text: 'إظهار قسم المكتبة في الصفحة الرئيسية' })),
      field('نص التعريف بالمكتبة', p.library.text, (v) => { p.library.text = v; markDirty('profile'); }, { textarea: true, rows: 2 })),
    savebar('حفظ المعلومات', async (prog) => { await saveProfileChanges([], 'تحديث المعلومات الشخصية', prog); S.dirty.delete('profile'); })
  );
}

function moveBtns(arr, i, redraw, section) {
  const mv = (d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; markDirty(section); redraw(); };
  return el('span', {},
    el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'تحريك لأعلى', disabled: i === 0 || null, onclick: () => mv(-1) }, icon('up')),
    el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'تحريك لأسفل', disabled: i === arr.length - 1 || null, onclick: () => mv(1) }, icon('down')));
}

/* ---------- الصورة الشخصية ---------- */
/** إزالة الخلفية الفاتحة المتصلة بأطراف الصورة (تناسب صور الاستوديو ذات الخلفية البيضاء) */
async function cutoutImage(file, maxW = 900) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('تعذّر قراءة الصورة.')); i.src = url; });
    const s = Math.min(1, maxW / img.naturalWidth);
    const w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
    const canvas = el('canvas'); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    // منطقة القميص في الوسط أسفل الرقبة محمية حتى لا تُحذف الياقة البيضاء
    const guard = (k) => { const x = k % w, y = (k - x) / w; return y > h * 0.58 && x > w * 0.32 && x < w * 0.68; };
    const bright = (i) => { if (guard(i / 4)) return false; const r = px[i], g = px[i + 1], b = px[i + 2]; const mn = Math.min(r, g, b), mx = Math.max(r, g, b); return mn > 222 && mx - mn < 24; };
    const seen = new Uint8Array(w * h);
    const stack = [];
    const push = (x, y) => { const k = y * w + x; if (!seen[k] && bright(k * 4)) { seen[k] = 1; stack.push(k); } };
    for (let x = 0; x < w; x++) push(x, 0);
    for (let y = 0; y < Math.floor(h * 0.75); y++) { push(0, y); push(w - 1, y); }
    while (stack.length) {
      const k = stack.pop(), x = k % w, y = (k - x) / w;
      if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y);
      if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1);
    }
    let removed = 0;
    for (let k = 0; k < w * h; k++) if (seen[k]) { px[k * 4 + 3] = 0; removed++; }
    // تنعيم الحافة: تخفيف شفافية البكسلات المجاورة للخلفية
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const k = y * w + x;
      if (!seen[k] && (seen[k - 1] || seen[k + 1] || seen[k - w] || seen[k + w])) px[k * 4 + 3] = 150;
    }
    ctx.putImageData(data, 0, 0);
    let blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.88));
    if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: blob.type === 'image/webp' ? 'webp' : 'png', url: URL.createObjectURL(blob), ratio: removed / (w * h) };
  } finally { URL.revokeObjectURL(url); }
}

function buildPhoto(root) {
  let chosen = null, result = null, focusY = 0.15;
  const preview = el('img', { alt: 'معاينة الصورة على خلفية الموقع' });
  preview.src = S.profile.hero_photo || 'assets/img/profile-cutout.webp';
  const box = el('div', { class: 'photo-stage' }, preview);
  const cut = el('input', { type: 'checkbox', id: 'cut-bg' }); cut.checked = true;
  const slider = el('input', { type: 'range', min: 0, max: 100, value: 15, id: 'focus-y', disabled: true });
  const st = el('p', { class: 'status-line' });
  const render = async () => {
    if (!chosen) return;
    status(st, 'جارٍ تجهيز الصورة…');
    result = cut.checked ? await cutoutImage(chosen) : await processImage(chosen, { w: 800, h: 1000, focusY });
    preview.src = result.url;
    box.classList.toggle('framed', !cut.checked);
    slider.disabled = cut.checked;
    if (cut.checked && result.ratio < 0.15) status(st, 'لم تُزل خلفية تُذكر. يبدو أن خلفية الصورة ليست بيضاء؛ ألغِ خيار إزالة الخلفية لتظهر الصورة داخل إطار.', 'error');
    else status(st, 'هذه معاينة على خلفية الموقع. احفظ إذا أعجبتك.');
    markDirty('photo');
  };
  cut.addEventListener('change', render);
  slider.addEventListener('input', () => { focusY = slider.value / 100; render(); });
  const choose = async () => {
    const [f] = await pickFile('image/*');
    if (!f) return;
    if (f.size > 20 * MB) { status(st, 'الصورة كبيرة جدًا. اختر صورة أصغر من 20 م.ب.', 'error'); return; }
    chosen = f; await render();
  };
  root.append(
    el('h2', { text: 'الصورة الشخصية' }),
    el('div', { class: 'card' },
      el('div', { class: 'photo-editor' }, box,
        el('div', { class: 'panel' },
          el('p', { text: 'تظهر صورتك في واجهة الموقع فوق الخلفية الخضراء. أفضل نتيجة: صورة رسمية بخلفية بيضاء، من الرأس إلى منتصف الجسم.' }),
          el('div', {}, el('button', { class: 'btn', type: 'button', onclick: choose }, icon('image'), 'اختيار صورة جديدة')),
          el('label', { class: 'row', for: 'cut-bg' }, cut, el('span', { text: 'إزالة الخلفية البيضاء تلقائيًا' })),
          el('div', { class: 'field' }, el('label', { for: 'focus-y', text: 'موضع القصّ العمودي (عند عدم إزالة الخلفية)' }), slider),
          st))),
    savebar('حفظ الصورة', async (prog) => {
      if (!result) throw new Error('اختر صورة جديدة أولًا.');
      const path = `assets/img/hero-photo-${randomId().slice(0, 8)}.${result.ext}`;   // اسم جديد في كل مرة لتجاوز ذاكرة المتصفح
      S.profile.hero_photo = path;
      S.profile.hero_photo_framed = !cut.checked;
      await saveProfileChanges([{ path, content: result.bytes }], 'تحديث الصورة الشخصية', prog);
      S.dirty.delete('photo');
    })
  );
}

/* ---------- الشهادات ---------- */
function buildCerts(root) {
  const p = S.profile;
  p.certificates ||= [];
  const list = el('div', { class: 'list-editor' });
  const draw = () => list.replaceChildren(...p.certificates.map((c, i) => {
    const imgBox = el('div', { class: 'row' });
    const drawImg = () => {
      const pend = c.image && S.pending.get(c.image.split('?')[0]);
      imgBox.replaceChildren(...[
        c.image ? el('img', { src: pend ? pend.url : c.image, alt: '', class: 'cert-img' }) : null,
        el('button', { class: 'btn btn--small', type: 'button', onclick: async () => {
          const [f] = await pickFile('image/*'); if (!f) return;
          const r = await processImage(f, { w: 1400 });
          const path = `assets/img/certs/${randomId()}.${r.ext}`;
          S.pending.set(path, { bytes: r.bytes, url: r.url });
          c.image = path; markDirty('certs'); drawImg();
        } }, icon('image'), c.image ? 'تغيير صورة الشهادة' : 'إضافة صورة الشهادة (اختياري)'),
        c.image ? el('button', { class: 'btn btn--small btn--danger', type: 'button', onclick: () => { c.image = ''; markDirty('certs'); drawImg(); } }, 'إزالة الصورة') : null].filter(Boolean));
    };
    drawImg();
    const upd = (k) => (v) => { c[k] = v; markDirty('certs'); };
    return el('div', { class: 'list-item' },
      el('div', { class: 'list-item-head' }, el('strong', { text: 'شهادة ' + (i + 1) + (c.title ? '' : ' (فارغة، لن تظهر)') }),
        el('span', {}, moveBtns(p.certificates, i, draw, 'certs'),
          el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'حذف الشهادة', onclick: () => { p.certificates.splice(i, 1); markDirty('certs'); draw(); } }, icon('trash')))),
      field('اسم الشهادة', c.title, upd('title'), { placeholder: 'مثال: Deep Learning Specialization' }),
      el('div', { class: 'grid-2' }, field('الجهة المانحة', c.issuer, upd('issuer')), field('السنة', c.year, upd('year'), { dir: 'ltr' })),
      field('رابط التحقق من الشهادة', c.link, upd('link'), { dir: 'ltr', placeholder: 'https://…' }),
      imgBox);
  }));
  draw();
  root.append(
    el('h2', { text: 'الشهادات' }),
    el('p', { class: 'notice', text: 'الشهادة التي تترك اسمها فارغًا لا تظهر في الموقع. ويختفي قسم الشهادات كله إذا لم توجد أي شهادة مكتملة. يُفضّل إضافة رابط التحقق، فهو يرفع ثقة الزائر.' }),
    list,
    el('div', {}, el('button', { class: 'btn btn--small', type: 'button', onclick: () => { p.certificates.push({ title: '', issuer: '', year: '', link: '', image: '' }); markDirty('certs'); draw(); } }, icon('plus'), 'إضافة شهادة')),
    savebar('حفظ الشهادات', async (prog) => {
      const used = new Set(p.certificates.map((c) => (c.image || '').split('?')[0]));
      const extra = [...S.pending].filter(([path]) => path.startsWith('assets/img/certs/') && used.has(path)).map(([path, v]) => ({ path, content: v.bytes }));
      await saveProfileChanges(extra, 'تحديث الشهادات', prog);
      for (const e of extra) S.pending.delete(e.path);
      S.dirty.delete('certs');
    })
  );
}

/* ---------- الدروس ---------- */
function buildLessons(root) {
  let current = null;
  const select = el('select', { class: 'input', id: 'lesson-select' });
  const editor = el('div', { class: 'panel' });
  const touched = new Set();

  const drawSelect = () => {
    select.replaceChildren(...S.lessons.map((l, i) => el('option', { value: l.id, text: (i + 1) + '. ' + l.title })));
    if (current) select.value = current.id;
  };

  async function open(id) {
    current = S.lessons.find((l) => l.id === id) || S.lessons[0];
    if (!current) { editor.replaceChildren(el('p', { class: 'muted', text: 'لا توجد دروس. أضف درسًا جديدًا.' })); return; }
    editor.replaceChildren(el('p', { class: 'muted', text: 'جارٍ تحميل الدرس…' }));
    if (S.md[current.id] === undefined) S.md[current.id] = (await S.gh.readText(current.content)) || '';
    const l = current;
    const upd = (k) => (v) => { l[k] = v; touched.add(l.id); markDirty('lessons'); if (k === 'title') drawSelect(); };

    const preview = el('div', { class: 'preview prose' });
    const area = el('textarea', { class: 'input code-input', id: 'md-area', 'aria-label': 'محتوى الدرس' });
    area.value = S.md[l.id];
    const drawPreview = () => {
      preview.replaceChildren(...renderMarkdown(area.value));
      preview.querySelectorAll('img').forEach((img) => {
        const rel = img.getAttribute('src').replace(location.href.replace(/[^/]*$/, ''), '');
        const pend = S.pending.get(rel);
        if (pend) img.src = pend.url;
      });
    };
    let t;
    area.addEventListener('input', () => { S.md[l.id] = area.value; touched.add(l.id); markDirty('lessons'); clearTimeout(t); t = setTimeout(drawPreview, 300); });
    drawPreview();

    const insertAtCursor = (text) => {
      const s = area.selectionStart ?? area.value.length;
      area.value = area.value.slice(0, s) + text + area.value.slice(area.selectionEnd ?? s);
      area.dispatchEvent(new Event('input'));
      area.focus();
    };
    const addImage = async () => {
      const [f] = await pickFile('image/*'); if (!f) return;
      const r = await processImage(f, { w: 1600 });
      const path = `assets/img/lessons/${l.id}-${randomId().slice(0, 6)}.${r.ext}`;
      S.pending.set(path, { bytes: r.bytes, url: r.url });
      insertAtCursor(`\n\n![اكتب هنا وصف الصورة](${path})\n\n`);
    };
    const coverImg = el('img', { alt: '', class: 'cover-preview' });
    const setCoverSrc = () => { const pend = S.pending.get(l.cover); coverImg.src = pend ? pend.url : l.cover; };
    setCoverSrc();
    const changeCover = async () => {
      const [f] = await pickFile('image/*'); if (!f) return;
      const r = await processImage(f, { w: 960, h: 600, focusY: 0.5 });
      const path = `assets/img/lessons/${l.id}-cover-${randomId().slice(0, 6)}.${r.ext}`;
      S.pending.set(path, { bytes: r.bytes, url: r.url });
      l.cover = path; touched.add(l.id); markDirty('lessons'); setCoverSrc();
    };
    const nbName = el('span', { class: 'muted', text: l.notebook || 'لا يوجد دفتر' });
    const changeNotebook = async () => {
      const [f] = await pickFile('.ipynb'); if (!f) return;
      try { JSON.parse(new TextDecoder().decode(await readFile(f))); } catch (e) { toast('الملف ليس دفتر Jupyter صالحًا.'); return; }
      const path = l.notebook || `notebooks/${l.id}.ipynb`;
      S.pending.set(path, { bytes: await readFile(f), url: '' });
      l.notebook = path; touched.add(l.id); markDirty('lessons');
      nbName.textContent = f.name + ' (سيُرفع عند الحفظ)';
    };
    const levelSel = el('select', { class: 'input', id: 'lv' }, ['مبتدئ', 'متوسط', 'متقدم'].map((x) => el('option', { value: x, text: x })));
    levelSel.value = l.level || 'مبتدئ';
    levelSel.addEventListener('change', () => upd('level')(levelSel.value));

    editor.replaceChildren(
      el('div', { class: 'card' },
        el('div', { class: 'grid-2' }, field('عنوان الدرس', l.title, upd('title')), field('المصطلح بالإنجليزية', l.en, upd('en'), { dir: 'ltr' })),
        field('ملخص الدرس', l.summary, upd('summary'), { textarea: true, rows: 2 }),
        el('div', { class: 'grid-2' },
          field('المدة بالدقائق', l.minutes, (v) => upd('minutes')(Number(v) || 0), { type: 'number', dir: 'ltr' }),
          el('div', { class: 'field' }, el('label', { for: 'lv', text: 'المستوى' }), levelSel)),
        el('div', { class: 'grid-2' },
          el('div', { class: 'field' }, el('span', { class: 'label', text: 'صورة البطاقة' }), coverImg,
            el('div', {}, el('button', { class: 'btn btn--small', type: 'button', onclick: changeCover }, icon('image'), 'تغيير الصورة'))),
          el('div', { class: 'field' }, el('span', { class: 'label', text: 'دفتر Jupyter' }), nbName,
            el('div', {}, el('button', { class: 'btn btn--small', type: 'button', onclick: changeNotebook }, icon('notebook'), 'رفع دفتر جديد (.ipynb)'))))),
      el('div', { class: 'card' },
        el('div', { class: 'list-item-head' }, el('h3', { text: 'محتوى الدرس' }),
          el('button', { class: 'btn btn--small', type: 'button', onclick: addImage }, icon('image'), 'إدراج صورة')),
        el('details', {}, el('summary', { text: 'دليل التنسيق السريع' }),
          el('div', { class: 'table-wrap' }, el('table', { class: 'tbl' }, el('tbody', {},
            [['## عنوان', 'عنوان قسم'], ['**نص**', 'نص غامق'], ['`code`', 'كود داخل السطر'], ['- عنصر', 'قائمة نقطية'], ['1. عنصر', 'قائمة مرقمة'],
             ['> ملاحظة', 'صندوق تنبيه'], ['```python … ```', 'كتلة كود قابلة للنسخ'], ['![وصف](مسار)', 'صورة مع تعليق'], ['| أ | ب |', 'جدول']]
              .map(([a, b]) => el('tr', {}, el('td', {}, el('code', { text: a })), el('td', { text: b }))))))),
        el('div', { class: 'editor-split' }, area, preview)),
      el('div', { class: 'row' }, el('button', { class: 'btn btn--small btn--danger', type: 'button', onclick: () => {
        if (S.lessons.length <= 1) { toast('لا يمكن حذف الدرس الوحيد.'); return; }
        const i = S.lessons.indexOf(l);
        S.lessons.splice(i, 1);
        S.deletedLessons = [...(S.deletedLessons || []), l];
        markDirty('lessons'); drawSelect(); open(S.lessons[Math.max(0, i - 1)].id);
        toast('سيُحذف الدرس عند الحفظ.');
      } }, icon('trash'), 'حذف هذا الدرس'),
      moveBtns(S.lessons, S.lessons.indexOf(l), () => { drawSelect(); open(l.id); }, 'lessons'))
    );
  }

  select.addEventListener('change', () => open(select.value));
  const addLesson = () => {
    const id = 'lesson-' + randomId().slice(0, 6);
    const l = { id, title: 'درس جديد', en: '', summary: '', minutes: 30, level: 'مبتدئ', cover: 'assets/img/logo.svg', notebook: '', content: `assets/lessons/${id}.md` };
    S.lessons.push(l); S.md[id] = 'اكتب مقدمة الدرس هنا.\n\n## القسم الأول\n\nالشرح…\n'; touched.add(id); markDirty('lessons');
    drawSelect(); select.value = id; open(id);
  };

  drawSelect();
  root.append(
    el('h2', { text: 'الدروس' }),
    el('div', { class: 'row' },
      el('div', { class: 'field' }, el('label', { for: 'lesson-select', text: 'اختر الدرس' }), select),
      el('button', { class: 'btn', type: 'button', onclick: addLesson }, icon('plus'), 'درس جديد')),
    editor,
    savebar('حفظ الدروس', async (prog) => {
      const changes = [{ path: 'assets/data/lessons.json', content: JSON.stringify(S.lessons, null, 2) + '\n' }];
      for (const id of touched) {
        const l = S.lessons.find((x) => x.id === id);
        if (l && S.md[id] !== undefined) changes.push({ path: l.content, content: S.md[id] });
      }
      const allMd = S.lessons.map((l) => S.md[l.id] || '').join('\n');
      const usedPaths = new Set(S.lessons.flatMap((l) => [l.cover, l.notebook]));
      for (const [path, v] of S.pending) {
        if ((path.startsWith('assets/img/lessons/') || path.startsWith('notebooks/')) && (usedPaths.has(path) || allMd.includes(path))) changes.push({ path, content: v.bytes });
      }
      for (const l of S.deletedLessons || []) changes.push({ path: l.content, content: null });
      await S.gh.commit(changes, 'تحديث الدروس', prog);
      for (const c of changes) S.pending.delete(c.path);
      S.deletedLessons = []; touched.clear(); S.dirty.delete('lessons');
    })
  );
  open(S.lessons[0]?.id);
}

/* ---------- ملفات المكتبة المشفّرة ---------- */
function buildFiles(root) {
  const V = { key: null, info: null, isNew: false, existing: [], added: [] };
  const st = el('p', { class: 'status-line', role: 'status' });
  const pw = el('input', { class: 'input', type: 'password', id: 'v-pw', autocomplete: 'current-password' });
  const pw2 = el('input', { class: 'input', type: 'password', id: 'v-pw2', autocomplete: 'new-password' });
  const createBox = el('div', { class: 'panel', hidden: true },
    el('p', { class: 'notice notice--gold', text: 'لا توجد مكتبة بعد. أعد كتابة كلمة المرور لإنشاء مكتبة جديدة. اختر كلمة مرور من 12 حرفًا على الأقل، واحفظها في مكان آمن، فلا يمكن استرجاعها.' }),
    el('div', { class: 'field' }, el('label', { for: 'v-pw2', text: 'أعد كتابة كلمة المرور' }), pw2),
    el('div', {}, el('button', { class: 'btn btn--primary', type: 'button', onclick: create }, 'إنشاء المكتبة')));
  const unlockBox = el('div', { class: 'card' },
    el('h3', { text: 'افتح المكتبة' }),
    el('p', { class: 'muted', text: 'الملفات تُشفّر داخل متصفحك قبل رفعها، فلا يرى أحد محتواها على GitHub. ويدخل المتدرب إلى المكتبة بكلمة المرور نفسها.' }),
    el('div', { class: 'row' }, el('div', { class: 'field' }, el('label', { for: 'v-pw', text: 'كلمة مرور المكتبة' }), pw),
      el('button', { class: 'btn btn--primary', type: 'button', onclick: unlockVault }, 'فتح')),
    createBox, st);
  const content = el('div', { class: 'panel' });
  const npw = el('input', { class: 'input', type: 'password', id: 'v-npw', autocomplete: 'new-password' });
  const npw2 = el('input', { class: 'input', type: 'password', id: 'v-npw2', autocomplete: 'new-password' });
  const work = el('div', { class: 'panel', hidden: true }, content,
    el('details', { class: 'card' }, el('summary', { text: 'تغيير كلمة المرور' }),
      el('p', { class: 'muted', text: 'يُعاد تشفير كل الملفات بكلمة المرور الجديدة، وتتوقف القديمة فورًا بعد الحفظ. استخدمه لسحب الصلاحية من متدربين سابقين.' }),
      el('div', { class: 'grid-2' },
        el('div', { class: 'field' }, el('label', { for: 'v-npw', text: 'كلمة المرور الجديدة' }), npw),
        el('div', { class: 'field' }, el('label', { for: 'v-npw2', text: 'أعد كتابتها' }), npw2))),
    savebar('تشفير وحفظ الملفات', async (prog) => { await saveVault(prog, npw.value, npw2.value); npw.value = ''; npw2.value = ''; }));
  root.append(el('h2', { text: 'ملفات المكتبة' }), unlockBox, work);

  async function unlockVault() {
    try {
      assertCryptoAvailable();
      if (!pw.value) { status(st, 'اكتب كلمة المرور.', 'error'); return; }
      status(st, 'جارٍ فتح المكتبة…');
      const infoText = await S.gh.readText('vault/vault.json');
      if (!infoText) { createBox.hidden = false; status(st, ''); pw2.focus(); return; }
      V.info = JSON.parse(infoText);
      V.key = await deriveKey(pw.value, fromB64(V.info.salt), V.info.iterations || DEFAULT_ITERATIONS);
      const idx = await S.gh.readBytes('vault/index.bin');
      const manifest = idx ? await decryptJson(V.key, idx) : { files: [] };
      V.existing = (manifest.files || []).map((f) => ({ ...f, removed: false }));
      ready();
    } catch (e) { status(st, e.message || 'تعذّر فتح المكتبة.', 'error'); }
  }
  async function create() {
    if (pw.value.length < 12) { status(st, 'كلمة المرور قصيرة. اجعلها 12 حرفًا على الأقل.', 'error'); return; }
    if (pw.value !== pw2.value) { status(st, 'كلمتا المرور غير متطابقتين.', 'error'); return; }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    V.info = { v: 1, kdf: 'PBKDF2-SHA256', cipher: 'AES-256-GCM', iterations: DEFAULT_ITERATIONS, salt: toB64(salt) };
    V.key = await deriveKey(pw.value, salt, DEFAULT_ITERATIONS);
    V.isNew = true; V.existing = [];
    ready();
  }
  function ready() {
    pw.value = ''; pw2.value = '';
    unlockBox.hidden = true; work.hidden = false;
    drawWork();
  }

  const cats = () => [...new Set(['عام', ...V.existing.map((f) => f.cat), ...V.added.map((a) => a.cat)].filter(Boolean))];
  function input(value, onInput, label, list) {
    const i = el('input', { class: 'input', 'aria-label': label, list: list || null });
    i.value = value || '';
    i.addEventListener('input', () => { onInput(i.value.trim()); markDirty('files'); });
    return i;
  }

  function drawWork() {
    const datalist = el('datalist', { id: 'v-cats' }, cats().map((c) => el('option', { value: c })));
    const existingTable = V.existing.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'tbl' },
      el('thead', {}, el('tr', {}, ['الاسم', 'التصنيف', 'الوصف', 'النوع', 'الحجم', ''].map((h) => el('th', { text: h })))),
      el('tbody', {}, V.existing.map((f) => el('tr', { class: f.removed ? 'removed' : null },
        el('td', {}, input(f.name, (v) => { f.name = v || f.name; }, 'اسم الملف')),
        el('td', {}, input(f.cat, (v) => { f.cat = v || 'عام'; }, 'التصنيف', 'v-cats')),
        el('td', {}, input(f.desc, (v) => { f.desc = v; }, 'الوصف')),
        el('td', { text: KIND_LABEL[kindOf(f.name)] }),
        el('td', { text: formatSize(f.size) }),
        el('td', {}, el('button', { class: 'btn btn--small', type: 'button', onclick: () => { f.removed = !f.removed; markDirty('files'); drawWork(); } }, f.removed ? 'تراجع' : 'حذف'))))))) :
      el('p', { class: 'muted', text: 'لا توجد ملفات في المكتبة بعد.' });

    const drop = el('label', { class: 'dropzone', for: 'v-files' }, 'اسحب الملفات وأفلتها هنا، أو اضغط للاختيار',
      el('input', { id: 'v-files', type: 'file', multiple: true, class: 'visually-hidden', onchange: (e) => { addFiles(e.target.files); e.target.value = ''; } }));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('drag'); addFiles(e.dataTransfer.files); });

    const addedTable = V.added.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'tbl' },
      el('thead', {}, el('tr', {}, ['الاسم', 'التصنيف', 'الوصف', 'الحجم', ''].map((h) => el('th', { text: h })))),
      el('tbody', {}, V.added.map((a, i) => el('tr', { class: a.file.size > 95 * MB ? 'too-big' : null },
        el('td', {}, input(a.name, (v) => { a.name = v || a.file.name; }, 'اسم الملف')),
        el('td', {}, input(a.cat, (v) => { a.cat = v || 'عام'; }, 'التصنيف', 'v-cats')),
        el('td', {}, input(a.desc, (v) => { a.desc = v; }, 'الوصف')),
        el('td', { text: formatSize(a.file.size) + (a.file.size > 95 * MB ? ' — كبير جدًا' : '') }),
        el('td', {}, el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'إلغاء', onclick: () => { V.added.splice(i, 1); drawWork(); } }, icon('close')))))))) : null;

    content.replaceChildren(datalist,
      el('div', { class: 'card' }, el('h3', { text: 'الملفات الحالية' }), existingTable),
      el('div', { class: 'card' }, el('h3', { text: 'إضافة ملفات' }), drop,
        el('p', { class: 'hint', text: 'الحد الأقصى للملف الواحد 95 م.ب. الفيديوهات الطويلة ضعها على YouTube وأضف رابطها في وصف درس.' }), addedTable || ''));
  }

  function addFiles(list) {
    for (const file of list) V.added.push({ file, name: file.name, cat: 'عام', desc: '' });
    markDirty('files');
    drawWork();
  }

  async function saveVault(prog, npw, npw2) {
    const changePw = !!(npw || npw2);
    if (changePw && npw.length < 12) throw new Error('كلمة المرور الجديدة قصيرة. اجعلها 12 حرفًا على الأقل.');
    if (changePw && npw !== npw2) throw new Error('كلمتا المرور الجديدتان غير متطابقتين.');
    const toAdd = V.added.filter((a) => a.file.size <= 95 * MB);
    const kept = V.existing.filter((f) => !f.removed);
    const removed = V.existing.filter((f) => f.removed);
    let key = V.key, info = V.info;
    const changes = [];
    if (changePw) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      info = { ...info, iterations: DEFAULT_ITERATIONS, salt: toB64(salt) };
      prog('جارٍ إنشاء المفتاح الجديد…');
      key = await deriveKey(npw, salt, DEFAULT_ITERATIONS);
      for (let i = 0; i < kept.length; i++) {
        prog(`إعادة تشفير الملفات (${i + 1} من ${kept.length}): ${kept[i].name}`);
        const plain = await decryptBytes(V.key, await S.gh.readBytes(`vault/${kept[i].id}.bin`));
        changes.push({ path: `vault/${kept[i].id}.bin`, content: await encryptBytes(key, plain) });
      }
    }
    const manifest = { v: 1, updated: new Date().toISOString(), files: kept.map(({ removed: _r, ...f }) => f) };
    for (let i = 0; i < toAdd.length; i++) {
      const a = toAdd[i];
      prog(`تشفير الملفات الجديدة (${i + 1} من ${toAdd.length}): ${a.name}`);
      const id = randomId();
      changes.push({ path: `vault/${id}.bin`, content: await encryptBytes(key, await readFile(a.file)) });
      manifest.files.push({ id, name: a.name, cat: a.cat || 'عام', desc: a.desc || '', size: a.file.size, type: a.file.type || '', added: new Date().toISOString() });
    }
    changes.push({ path: 'vault/index.bin', content: await encryptJson(key, manifest) });
    if (V.isNew || changePw) changes.push({ path: 'vault/vault.json', content: JSON.stringify(info, null, 2) + '\n' });
    for (const f of removed) changes.push({ path: `vault/${f.id}.bin`, content: null });
    await S.gh.commit(changes, `تحديث مكتبة الملفات: ${toAdd.length} جديد، ${removed.length} محذوف` + (changePw ? '، تغيير كلمة المرور' : ''), prog);
    Object.assign(V, { key, info, isNew: false, existing: manifest.files.map((f) => ({ ...f, removed: false })), added: [] });
    S.dirty.delete('files');
    drawWork();
  }
}

/* ============ البدء ============ */
function init() {
  setupThemeToggle();
  $('login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    login({ owner: $('gh-owner').value, repo: $('gh-repo').value, branch: $('gh-branch').value, token: $('gh-token').value }, $('gh-remember').checked);
  });
  let warned = false;
  $('logout-btn').addEventListener('click', () => {
    if (S.dirty.size && !warned) { warned = true; toast('لديك تعديلات غير محفوظة. اضغط «خروج» مرة أخرى للخروج دون حفظ.'); return; }
    S.dirty.clear();
    clearSession();
    location.hash = '';
    location.reload();
  });
  window.addEventListener('beforeunload', (e) => { if (S.dirty.size) { e.preventDefault(); e.returnValue = ''; } });
  const saved = loadSession();
  if (saved) {
    $('gh-owner').value = saved.owner || ''; $('gh-repo').value = saved.repo || ''; $('gh-branch').value = saved.branch || 'main';
    let remembered = false;
    try { remembered = !!localStorage.getItem(STORE_KEY); } catch (e) {}
    $('gh-remember').checked = remembered;
    if (saved.token) { $('gh-token').value = saved.token; login(saved, remembered); }
  } else {
    // تخمين اسم المستخدم والمستودع من رابط الموقع (username.github.io)
    const m = /^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname);
    if (m) {
      const first = location.pathname.split('/')[1] || '';
      $('gh-owner').value = m[1];
      $('gh-repo').value = first && !first.includes('.') ? first : location.hostname;
    }
  }
}
init();
