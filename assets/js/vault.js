// التشفير وفك التشفير داخل المتصفح (Web Crypto: PBKDF2-SHA256 + AES-256-GCM)
// الملفات الأصلية لا تُرفع إلى GitHub أبدًا؛ يُرفع فقط ناتجها المشفّر في مجلد vault/

export const VAULT_DIR = 'vault/';
export const DEFAULT_ITERATIONS = 600000;
const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
export function fromB64(str) {
  const s = atob(str);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
export function randomId() {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export function assertCryptoAvailable() {
  if (!window.isSecureContext || !crypto || !crypto.subtle) {
    throw new VaultError('insecure', 'يجب فتح الصفحة عبر https (رابط GitHub Pages) أو عبر خادم محلي حتى يعمل التشفير.');
  }
}

export class VaultError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export async function deriveKey(password, salt, iterations = DEFAULT_ITERATIONS) {
  assertCryptoAvailable();
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}

/** الناتج = IV (12 بايت) + النص المشفّر مع وسم التحقق */
export async function encryptBytes(key, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv, 0);
  out.set(ct, 12);
  return out;
}
export async function decryptBytes(key, data) {
  const u = data instanceof Uint8Array ? data : new Uint8Array(data);
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12)));
  } catch (e) {
    throw new VaultError('bad-key', 'كلمة المرور غير صحيحة، أو أن الملف تالف.');
  }
}
export const encryptJson = (key, obj) => encryptBytes(key, enc.encode(JSON.stringify(obj)));
export async function decryptJson(key, data) { return JSON.parse(dec.decode(await decryptBytes(key, data))); }

/** تنزيل ملف مع تتبع التقدّم */
export async function fetchBytes(url, onProgress) {
  let r;
  try {
    r = await fetch(url, { cache: 'no-store' });
  } catch (e) {
    throw new VaultError('network', 'تعذّر الاتصال. تحقق من الإنترنت، وتأكد أنك تفتح الموقع عبر رابطه وليس كملف من جهازك.');
  }
  if (r.status === 404) throw new VaultError('missing', 'الملف غير موجود على الموقع.');
  if (!r.ok) throw new VaultError('http', 'استجاب الخادم بخطأ (' + r.status + ').');
  if (!onProgress || !r.body) return new Uint8Array(await r.arrayBuffer());
  const total = Number(r.headers.get('content-length')) || 0;
  const reader = r.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress(got, total);
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

/** قراءة إعدادات المكتبة (الملح وعدد التكرارات). تُرجع null إذا لم تُنشأ مكتبة بعد */
export async function loadVaultInfo() {
  try {
    const bytes = await fetchBytes(VAULT_DIR + 'vault.json');
    const info = JSON.parse(dec.decode(bytes));
    if (info.v !== 1 || !info.salt) throw new Error();
    return info;
  } catch (e) {
    if (e instanceof VaultError && e.code === 'missing') return null;
    if (e instanceof VaultError) throw e;
    throw new VaultError('corrupt', 'ملف vault.json تالف أو غير صالح.');
  }
}

/** فتح المكتبة بكلمة المرور: يُرجع المفتاح وقائمة الملفات */
export async function unlock(password) {
  assertCryptoAvailable();
  const info = await loadVaultInfo();
  if (!info) throw new VaultError('no-vault', 'لم تُنشأ مكتبة بعد.');
  const key = await deriveKey(password, fromB64(info.salt), info.iterations || DEFAULT_ITERATIONS);
  const data = await fetchBytes(VAULT_DIR + 'index.bin');
  const manifest = await decryptJson(key, data);
  if (!Array.isArray(manifest.files)) manifest.files = [];
  return { key, info, manifest };
}

/* ---------- أنواع الملفات ---------- */
const EXT = {
  pdf: 'pdf',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image', avif: 'image',
  mp4: 'video', webm: 'video', mov: 'video', m4v: 'video',
  mp3: 'audio', wav: 'audio', m4a: 'audio', ogg: 'audio',
  doc: 'doc', docx: 'doc', odt: 'doc', rtf: 'doc',
  xls: 'sheet', xlsx: 'sheet', csv: 'sheet', ods: 'sheet',
  ppt: 'slides', pptx: 'slides', odp: 'slides', key: 'slides',
  txt: 'text', md: 'text', json: 'text',
  zip: 'archive', rar: 'archive', '7z': 'archive',
  ipynb: 'notebook', py: 'text'
};
export const KIND_LABEL = {
  pdf: 'PDF', image: 'صورة', video: 'فيديو', audio: 'صوت', doc: 'مستند', sheet: 'جدول',
  slides: 'عرض تقديمي', text: 'نص', archive: 'مضغوط', notebook: 'دفتر Jupyter', other: 'ملف'
};
const MIME = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm',
  mov: 'video/quicktime', m4v: 'video/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4',
  ogg: 'audio/ogg', txt: 'text/plain', md: 'text/plain', json: 'application/json', csv: 'text/csv'
};
export function extOf(name) { const m = /\.([^.]+)$/.exec(name || ''); return m ? m[1].toLowerCase() : ''; }
export function kindOf(name) { return EXT[extOf(name)] || 'other'; }
export function mimeOf(name, fallback) { return MIME[extOf(name)] || fallback || 'application/octet-stream'; }
/** أنواع يمكن معاينتها بأمان داخل الصفحة (SVG يُعرض كصورة فقط فلا تُنفَّذ أي نصوص برمجية فيه) */
export function previewMode(name) {
  const k = kindOf(name);
  if (k === 'pdf' || k === 'image' || k === 'video' || k === 'audio') return k;
  if (k === 'text' || extOf(name) === 'csv') return 'text';
  return null;
}

export function formatSize(bytes) {
  if (!Number.isFinite(bytes)) return '';
  const units = ['بايت', 'ك.ب', 'م.ب', 'ج.ب'];
  let i = 0, n = bytes;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return (i === 0 ? n : n.toFixed(n < 10 ? 1 : 0)) + ' ' + units[i];
}
const dateFmt = new Intl.DateTimeFormat('ar-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });
export function formatDate(iso) { try { return dateFmt.format(new Date(iso)); } catch (e) { return ''; } }
