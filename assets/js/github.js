// اتصال لوحة التحكم بمستودع GitHub مباشرة من المتصفح (GitHub REST API)
// كل حفظ = Commit واحد يضم كل الملفات المتغيرة، فيُحدَّث الموقع مرة واحدة.

const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function toB64(bytes) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}
const enc = new TextEncoder();
const dec = new TextDecoder();

export class GitHub {
  constructor({ owner, repo, branch = 'main', token }) {
    Object.assign(this, { owner: owner.trim(), repo: repo.trim(), branch: (branch || 'main').trim(), token: token.trim() });
  }
  get base() { return `/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}`; }

  async req(method, path, body, accept) {
    let r;
    try {
      r = await fetch(API + path, {
        method,
        headers: {
          Authorization: 'Bearer ' + this.token,
          Accept: accept || 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store'
      });
    } catch (e) {
      throw new GitHubError(0, 'تعذّر الاتصال بـ GitHub. تحقق من الإنترنت.');
    }
    if (r.ok) return r;
    let detail = '';
    try { detail = (await r.json()).message || ''; } catch (e) {}
    const msg = {
      401: 'رمز الدخول (Token) غير صحيح أو انتهت صلاحيته.',
      403: 'الرمز لا يملك صلاحية الكتابة. فعّل صلاحية Contents: Read and write لهذا المستودع.',
      404: 'لم يُعثر على المستودع أو الملف. تحقق من اسم المستخدم واسم المستودع وصلاحيات الرمز.',
      409: 'المستودع فارغ أو تغيّر أثناء الحفظ. أعد المحاولة.',
      422: 'رفض GitHub الطلب: ' + detail
    }[r.status] || `خطأ من GitHub (${r.status}): ${detail}`;
    throw new GitHubError(r.status, msg);
  }

  async checkRepo() {
    const info = await (await this.req('GET', this.base)).json();
    if (info.permissions && !info.permissions.push) throw new GitHubError(403, 'حسابك لا يملك صلاحية الكتابة على هذا المستودع.');
    await this.req('GET', `${this.base}/git/ref/heads/${encodeURIComponent(this.branch)}`)
      .catch((e) => { throw new GitHubError(e.status, `الفرع «${this.branch}» غير موجود. ارفع ملفات الموقع أولًا، أو صحّح اسم الفرع.`); });
    return info;
  }

  /** قراءة ملف من المستودع. تُرجع null إذا لم يوجد */
  async readBytes(path) {
    try {
      const r = await this.req('GET', `${this.base}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(this.branch)}`, null, 'application/vnd.github.raw+json');
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  }
  async readText(path) { const b = await this.readBytes(path); return b ? dec.decode(b) : null; }
  async readJSON(path) { const t = await this.readText(path); return t ? JSON.parse(t) : null; }

  /**
   * حفظ عدة ملفات في Commit واحد.
   * changes: [{ path, content: Uint8Array | string | null }]  — null يعني حذف الملف
   */
  async commit(changes, message, onProgress = () => {}) {
    const ref = await (await this.req('GET', `${this.base}/git/ref/heads/${encodeURIComponent(this.branch)}`)).json();
    const head = ref.object.sha;
    const headCommit = await (await this.req('GET', `${this.base}/git/commits/${head}`)).json();
    const tree = [];
    let i = 0;
    for (const ch of changes) {
      i++;
      if (ch.content === null) {
        tree.push({ path: ch.path, mode: '100644', type: 'blob', sha: null });
        continue;
      }
      onProgress(`رفع الملفات (${i} من ${changes.length})`);
      const bytes = typeof ch.content === 'string' ? enc.encode(ch.content) : ch.content;
      const blob = await (await this.req('POST', `${this.base}/git/blobs`, { content: toB64(bytes), encoding: 'base64' })).json();
      tree.push({ path: ch.path, mode: '100644', type: 'blob', sha: blob.sha });
    }
    onProgress('إنشاء التعديل (Commit)…');
    const newTree = await (await this.req('POST', `${this.base}/git/trees`, { base_tree: headCommit.tree.sha, tree })).json();
    const commit = await (await this.req('POST', `${this.base}/git/commits`, { message, tree: newTree.sha, parents: [head] })).json();
    await this.req('PATCH', `${this.base}/git/refs/heads/${encodeURIComponent(this.branch)}`, { sha: commit.sha });
    return commit.sha;
  }
}
