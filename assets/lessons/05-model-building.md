بناء نموذج احترافي ليس سطر `fit` واحدًا. إنه مسار منظم يبدأ بفهم المشكلة، وينتهي بنموذج محفوظ جاهز للاستخدام. نطبّق في هذا الدرس المسار كاملًا على مشكلة حقيقية في الشركات: **التنبؤ بمغادرة العملاء (Customer Churn)**، أي معرفة العملاء الذين يُرجّح أن يلغوا اشتراكهم، قبل أن يحدث ذلك.

البيانات تجريبية لـ 1,500 عميل لشركة اتصالات، فيها مدة الاشتراك، والرسوم الشهرية، وعدد اتصالات الدعم الفني، ونوع العقد، والمدينة.

## الخطوة 1: تحديد المشكلة والمقياس

- **نوع المشكلة:** تصنيف ثنائي (يغادر أو لا يغادر).
- **المقياس:** المساحة تحت منحنى ROC (ROC-AUC)، لأننا نريد ترتيب العملاء حسب خطر المغادرة، لا مجرد تصنيفهم.

## الخطوة 2: تقسيم البيانات أولًا

```python
X = df.drop(columns='churn')
y = df['churn']
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
```

> **تسرّب البيانات (Data Leakage)** من أخطر الأخطاء: إذا حسبت الوسيط أو المتوسط على البيانات كلها قبل التقسيم، فقد «رأى» النموذج شيئًا من بيانات الاختبار، وستكون النتائج متفائلة أكثر من الواقع.

## الخطوة 3: خط المعالجة (Pipeline)

نجمع كل خطوات التجهيز مع النموذج في كائن واحد. الأعمدة الرقمية: تعويض المفقود بالوسيط ثم التقييس. والأعمدة النصية: ترميز أحادي.

```python
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.linear_model import LogisticRegression

num = ['tenure_months', 'monthly_fee', 'support_calls']
cat = ['contract', 'city']
prep = ColumnTransformer([
    ('num', Pipeline([('impute', SimpleImputer(strategy='median')),
                      ('scale', StandardScaler())]), num),
    ('cat', OneHotEncoder(handle_unknown='ignore'), cat),
])
pipe = Pipeline([('prep', prep), ('model', LogisticRegression(max_iter=1000))])
pipe.fit(X_train, y_train)
```

فوائد خط المعالجة: يمنع التسرب تلقائيًا، ويطبّق الخطوات نفسها بالترتيب نفسه على أي بيانات جديدة، ويُحفظ ويُنشر كقطعة واحدة.

## الخطوة 4: مقارنة الخوارزميات بالتحقق المتقاطع

**التحقق المتقاطع (Cross-Validation)** يقسم بيانات التدريب إلى 5 أجزاء، ويدرّب 5 مرات، وفي كل مرة يختبر على جزء مختلف. النتيجة متوسط وانحراف معياري، وهي أثبت من تقسيم واحد.

```python
from sklearn.model_selection import cross_val_score
for name, est in candidates.items():
    p = Pipeline([('prep', prep), ('model', est)])
    scores = cross_val_score(p, X_train, y_train, cv=5, scoring='roc_auc')
    print(name, scores.mean().round(3), '±', scores.std().round(3))
```

| الخوارزمية | ROC-AUC |
|---|---|
| الانحدار اللوجستي | 0.793 ± 0.014 |
| التعزيز التدريجي | 0.774 ± 0.006 |
| الغابة العشوائية | 0.741 ± 0.015 |
| شجرة القرار | 0.731 ± 0.021 |

![مقارنة أربع خوارزميات بالتحقق المتقاطع](assets/img/lessons/05-model-building-1.webp)

> درس مهم: **النموذج الأبسط فاز هنا.** العلاقة في هذه البيانات شبه خطية، فلم تحتج الخوارزميات المعقدة. ابدأ دائمًا بنموذج بسيط كخط أساس (Baseline).

## الخطوة 5: ضبط المعاملات

لكل خوارزمية **معاملات فائقة (Hyperparameters)** نضبطها نحن، مثل عمق الشجرة. `GridSearchCV` يجرب كل التركيبات بالتحقق المتقاطع ويختار الأفضل:

```python
from sklearn.model_selection import GridSearchCV
grid = GridSearchCV(rf_pipeline, {
    'model__n_estimators': [100, 300],
    'model__max_depth': [4, 8, None],
    'model__min_samples_leaf': [1, 5],
}, cv=5, scoring='roc_auc')
grid.fit(X_train, y_train)
print(grid.best_params_)
```

رفع الضبط أداء الغابة العشوائية من 0.741 إلى 0.787، بعمق 4 و300 شجرة. العمق الأقل منع النموذج من حفظ الضجيج.

## الخطوة 6: الفهم والحفظ

**أهمية الخصائص** تخبرنا بما يعتمد عليه النموذج، وهذه معلومة ثمينة لقسم خدمة العملاء:

![أهمية الخصائص في التنبؤ بمغادرة العملاء](assets/img/lessons/05-model-building-2.webp)

ثم نحفظ النموذج كاملًا مع خطوات التجهيز، ونستخدمه لعميل جديد:

```python
import joblib
joblib.dump(best_model, 'churn_model.joblib')
model = joblib.load('churn_model.joblib')
model.predict_proba(new_customer)[0, 1]   # احتمال المغادرة
```

عميل جديد بعقد شهري، واشتراك عمره 3 أشهر، و4 اتصالات بالدعم: احتمال مغادرته 81%. هذا عميل يستحق اتصالًا اليوم.

## الخلاصة: مسار بناء أي نموذج

1. حدّد المشكلة والمقياس.
2. قسّم البيانات قبل أي معالجة.
3. ابنِ خط معالجة.
4. قارن عدة خوارزميات، وابدأ بالأبسط.
5. اضبط معاملات الأفضل.
6. قيّم مرة واحدة أخيرة على بيانات الاختبار، ثم احفظ.

**تمرين:** أضف `GradientBoostingClassifier` إلى البحث الشبكي مع `learning_rate` بالقيم 0.05 و0.1 و0.2. هل يتفوق على الانحدار اللوجستي؟
