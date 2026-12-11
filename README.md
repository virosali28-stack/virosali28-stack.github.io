# موقع علي غازي شكور – الذكاء الاصطناعي ومعالجة اللغة الطبيعية

موقع شخصي للترويج والتعليم، يُنشر مجانًا على GitHub Pages.

| الصفحة | لمن | المحتوى |
|---|---|---|
| `index.html` | للجميع | الصورة والمؤهل والنبذة والخدمات والشهادات ومسار التعلّم والتواصل |
| `learn.html` | للجميع | ثمانية دروس عربية بالشرح والصور والأمثلة، مع دفاتر Jupyter |
| `library.html` | للمتدربين بكلمة مرور | مكتبة ملفات مشفّرة: بحث وتصنيفات ومعاينة وتحميل |
| `admin.html` | لك وحدك | لوحة تحكم تعدّل منها كل شيء دون كتابة كود |

---

## 1. النشر لأول مرة

1. أنشئ حسابًا على [github.com](https://github.com) إن لم يكن لديك.
2. أنشئ مستودعًا جديدًا (**New repository**) باسم `virosali28-stack.github.io`، واختر **Public**.
3. في صفحة المستودع اضغط **uploading an existing file**، واسحب **كل محتويات** هذا المجلد (وليس المجلد نفسه)، ثم **Commit changes**.
   - تأكد من رفع الملف المخفي `.nojekyll`. إن لم يظهر لك، أنشئه من **Add file ← Create new file** باسم `.nojekyll` واتركه فارغًا.
4. من **Settings ← Pages** اختر **Deploy from a branch**، ثم الفرع `main` والمجلد `/ (root)`، واضغط **Save**.
5. بعد دقيقة أو دقيقتين افتح `https://virosali28-stack.github.io`.

---

## 2. لوحة التحكم: عدّل كل شيء من الموقع

افتح `https://virosali28-stack.github.io/admin.html` (يوجد رابطها أيضًا في تذييل الموقع).

### أول دخول: أنشئ رمز دخول (Token)
1. في GitHub: **Settings ← Developer settings ← Personal access tokens ← Fine-grained tokens ← Generate new token**.
2. **Repository access:** اختر **Only select repositories** ثم مستودع موقعك فقط.
3. **Permissions ← Repository permissions ← Contents:** اختر **Read and write**.
4. أنشئ الرمز وانسخه، ثم الصقه في لوحة التحكم مع اسم المستخدم واسم المستودع.

> الرمز مثل كلمة المرور. لا ترسله لأحد، ولا تختر «تذكّرني» على جهاز مشترك. إن شككت في تسرّبه، احذفه من GitHub وأنشئ غيره.

### ماذا تعدّل من اللوحة؟
| القسم | ما يمكنك فعله |
|---|---|
| المعلومات الشخصية | الاسم، المسمى، المؤهل، الشارة على الصورة، النبذة، مجالات الخبرة، الخدمات، الهاتف وواتساب والبريد، نص المكتبة |
| الصورة الشخصية | رفع صورة جديدة، تُقصّ وتُضغط تلقائيًا، مع ضبط موضع الوجه |
| الشهادات | إضافة وحذف وترتيب الشهادات، مع رابط التحقق وصورة الشهادة |
| الدروس | تعديل النص والعنوان والملخص، إدراج صور، رفع دفتر Jupyter جديد، إضافة دروس جديدة وحذفها وترتيبها، مع معاينة مباشرة |
| ملفات المكتبة | رفع الملفات مشفّرة، وتعديل أسمائها وتصنيفاتها، وحذفها، وتغيير كلمة مرور المتدربين |

كل ضغطة «حفظ» ترسل تعديلًا واحدًا (Commit) إلى المستودع، ويظهر في الموقع خلال دقيقة أو دقيقتين. وأول حفظ في «المعلومات الشخصية» يفعّل أيضًا زر «فتح في Google Colab» في الدروس.

---

## 3. مكتبة المتدربين المشفّرة

- الملفات تُشفَّر **داخل متصفحك** بخوارزمية AES-256-GCM قبل رفعها، والمفتاح مشتق من كلمة المرور (PBKDF2 بـ 600,000 تكرار).
- على GitHub لا توجد إلا ملفات مشفّرة (`vault/*.bin`). حتى أسماء الملفات مشفّرة.
- المتدرب يدخل `library.html` بكلمة المرور، ويفك التشفير في متصفحه.

**تنبيهات:**
1. لا ترفع ملفات المتدربين إلى المستودع بطريقة أخرى غير لوحة التحكم، وإلا ستكون مكشوفة للجميع.
2. لا يمكن استرجاع كلمة المرور إذا ضاعت.
3. لسحب الصلاحية من دفعة سابقة: غيّر كلمة المرور من اللوحة، وأرسل الجديدة للدفعة الحالية فقط.
4. الحد الأقصى للملف الواحد 95 م.ب. ضع الفيديوهات الطويلة على YouTube وأضف روابطها في الدروس.

---

## 4. الدروس ودفاتر Jupyter

| # | الدرس | الدفتر |
|---|---|---|
| 1 | معالجة البيانات | `notebooks/01-data-processing.ipynb` |
| 2 | تحليل البيانات | `notebooks/02-data-analysis.ipynb` |
| 3 | تصور البيانات | `notebooks/03-data-visualization.ipynb` |
| 4 | التعلم الآلي | `notebooks/04-machine-learning.ipynb` |
| 5 | بناء النماذج | `notebooks/05-model-building.ipynb` |
| 6 | تقييم النماذج | `notebooks/06-model-evaluation.ipynb` |
| 7 | التعلم العميق | `notebooks/07-deep-learning.ipynb` |
| 8 | معالجة اللغة الطبيعية | `notebooks/08-nlp.ipynb` |

كل الدفاتر شُغّلت كاملة، ومخرجاتها ورسومها محفوظة داخلها. لتشغيلها على جهازك:

```bash
pip install -r notebooks/requirements.txt jupyter
jupyter notebook notebooks/
```

أو افتحها مباشرة في Google Colab من زر «فتح في Google Colab» في صفحة كل درس.

نص كل درس ملف Markdown في `assets/lessons/`، وبيانات الدروس في `assets/data/lessons.json`، وصورها في `assets/img/lessons/`.

---

## 5. هيكل المشروع

```
index.html, learn.html, library.html, admin.html, 404.html
assets/css/style.css         الهوية البصرية (الكحلي والفيروزي والذهبي)
assets/js/                   البرمجة: home, learn, library, admin, github, vault, common, theme
assets/data/profile.json     معلوماتك (تُعدّل من لوحة التحكم)
assets/data/lessons.json     قائمة الدروس
assets/lessons/*.md          نصوص الدروس
assets/img/                  الصورة الشخصية والشعار وصور الدروس
notebooks/*.ipynb            دفاتر Jupyter
vault/                       ملفات المكتبة المشفّرة فقط
```

للتجربة على جهازك: `python -m http.server 8000` داخل المجلد، ثم افتح `http://localhost:8000`.

---

## 6. ربط دومين خاص (اختياري)

1. اشترِ دومينًا (مثل `ali-ghazi.ai`).
2. في **Settings ← Pages ← Custom domain** اكتب الدومين واحفظ.
3. أضف سجلات DNS كما في [توثيق GitHub](https://docs.github.com/pages/configuring-a-custom-domain-for-your-github-pages-site).
4. فعّل **Enforce HTTPS**.

---

**علي غازي شكور – رئيس مبرمجين أقدم**
