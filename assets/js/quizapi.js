// الاتصال بخادم الاختبارات (Google Apps Script)
// نرسل الطلب نصًا عاديًا حتى لا يحتاج المتصفح إلى طلب تمهيدي (CORS preflight)
export function quizEndpoint(profile) {
  const u = String(profile?.quiz_api || '').trim();
  return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) ? u : '';
}

export async function quizCall(endpoint, body, { timeout = 30000 } = {}) {
  if (!endpoint) throw new Error('لم يُربط الموقع بخادم الاختبارات بعد.');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(endpoint, { method: 'POST', body: JSON.stringify(body), redirect: 'follow', signal: ctrl.signal });
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وحاول مرة أخرى.' : 'تعذّر الاتصال بخادم الاختبارات. تحقق من الإنترنت وحاول مرة أخرى.');
  } finally { clearTimeout(t); }
  let data;
  try { data = await res.json(); } catch (e) { throw new Error('ردّ خادم الاختبارات غير مفهوم. تأكد أن النشر مضبوط على «Anyone».'); }
  if (!data.ok) throw new Error(data.error || 'حدث خطأ في خادم الاختبارات.');
  return data;
}

export const QTYPES = {
  mcq: 'اختيار من متعدد (إجابة واحدة)',
  multi: 'اختيار متعدد (أكثر من إجابة)',
  tf: 'صح أو خطأ',
  short: 'إجابة قصيرة',
  number: 'إجابة رقمية',
  order: 'رتّب العناصر',
  match: 'صِل بين العمودين'
};

export const DAY_NAMES = ['', 'اليوم الأول', 'اليوم الثاني', 'اليوم الثالث', 'اليوم الرابع', 'اليوم الخامس', 'اليوم السادس', 'اليوم السابع', 'اليوم الثامن', 'اليوم التاسع', 'اليوم العاشر'];
export const dayName = (d) => DAY_NAMES[Number(d)] || (Number(d) ? `اليوم ${d}` : 'اختبار عام');
