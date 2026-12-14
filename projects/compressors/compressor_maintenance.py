# -*- coding: utf-8 -*-
"""الصيانة التنبؤية لضواغط الغاز — هل سيتعطل الضاغط خلال 7 أيام؟
إعداد: علي غازي شكور – رئيس مبرمجين أقدم
البيانات تدريبية مُحاكاة. شغّل الملف بجانب compressor_data.xlsx"""


# ======================================================================
# الخطوة 1: فهم المشكلة وتجهيز الأدوات
# ======================================================================
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt

# إعدادات عرض الجداول
pd.set_option('display.width', 140)
pd.set_option('display.max_columns', 14)

print('pandas', pd.__version__, '| numpy', np.__version__)


# ======================================================================
# الخطوة 2: قراءة ملف Excel بأوراقه الثلاث
# ======================================================================
from pathlib import Path

# يقرأ الملف من المجلد نفسه، أو من الموقع مباشرة إذا شغّلت الدفتر في Google Colab
DATA_URL = 'https://virosali28-stack.github.io/projects/compressors/compressor_data.xlsx'
path = 'compressor_data.xlsx' if Path('compressor_data.xlsx').exists() else DATA_URL

sheets = pd.read_excel(path, sheet_name=None)
for name, table in sheets.items():
    print(f'{name:16} {table.shape[0]:5} صف × {table.shape[1]} عمود')

compressors = sheets['compressors']
daily = sheets['daily_readings']
events = sheets['events']

print(compressors.head().to_string())

print(daily.head().to_string())

print(events.head().to_string())


# ======================================================================
# الخطوة 3: الاستكشاف الأولي: ماذا في البيانات من مشكلات؟
# ======================================================================
daily.info()

print('القيم المفقودة في كل عمود:')
print(daily.isna().sum().to_string())
print('\nعدد الصفوف المكررة:', daily.duplicated().sum())

print('صيغ رقم الضاغط الموجودة فعلًا:')
print(sorted(daily['compressor_id'].unique()))
print('\nأنواع الأحداث:')
print(events['event_type'].unique().tolist())
print('\nأمثلة لتواريخ الأحداث:')
print(events['event_date'].head(8).tolist())

print(daily.describe().round(2).T[['count', 'mean', 'min', 'max']].to_string())


# ======================================================================
# الخطوة 4: تنظيف النصوص وأنواع البيانات
# ======================================================================
daily['compressor_id'] = (daily['compressor_id'].str.strip().str.upper()
                          .str.replace(r'^C[\s-]?(\d{2})$', r'C-\1', regex=True))
print(sorted(daily['compressor_id'].unique()))

vib_text = daily['vibration_mm_s'].astype(str).str.replace(',', '.', regex=False)
daily['vibration_mm_s'] = pd.to_numeric(vib_text, errors='coerce')
print('نوع عمود الاهتزاز الآن:', daily['vibration_mm_s'].dtype)

# الأحداث: توحيد كتابة النوع، وقراءة التواريخ بصيغها الثلاث
events['event_type'] = events['event_type'].str.strip().str.capitalize()

def parse_date(text):
    for fmt in ('%Y-%m-%d', '%d/%m/%Y', '%Y/%m/%d'):
        try:
            return pd.to_datetime(text, format=fmt)
        except ValueError:
            pass
    return pd.NaT

events['event_date'] = events['event_date'].astype(str).map(parse_date)
print(events['event_type'].value_counts().to_string())
print('تواريخ لم تُقرأ:', events['event_date'].isna().sum())


# ======================================================================
# الخطوة 5: معالجة القيم المستحيلة والصفوف المكررة
# ======================================================================
valid = {
    'discharge_temp_c': (0, 250),
    'vibration_mm_s':   (0, 50),
    'oil_pressure_bar': (0, 10),
    'oil_temp_c':       (0, 150),
    'motor_current_a':  (0, 1000),
}
for col, (lo, hi) in valid.items():
    bad = ~daily[col].between(lo, hi) & daily[col].notna()
    daily[col] = daily[col].mask(bad)
    print(f'{col:18} قيم مستحيلة حُوّلت إلى مفقودة: {bad.sum()}')

before = len(daily)
daily = daily.drop_duplicates()
print('صفوف مكررة حُذفت:', before - len(daily))
print('تكرار (التاريخ + الضاغط) بعد الحذف:', daily.duplicated(['date', 'compressor_id']).sum())
print('عدد الصفوف الآن:', len(daily))


# ======================================================================
# الخطوة 6: معالجة القيم المفقودة
# ======================================================================
sensors = ['ambient_temp_c', 'discharge_temp_c', 'vibration_mm_s',
           'oil_temp_c', 'oil_pressure_bar', 'motor_current_a']
print('المفقود قبل المعالجة:')
print(daily[sensors].isna().sum().to_string())

# مقارنة الطرق على عمود الاهتزاز
example = daily.sort_values(['compressor_id', 'date'])['vibration_mm_s']
print('المتوسط العام للاهتزاز:', round(example.mean(), 2))
print('الوسيط العام:', round(example.median(), 2))
print('الوسيط لكل ضاغط:')
print(daily.groupby('compressor_id')['vibration_mm_s'].median().round(2).to_string())

daily = daily.sort_values(['compressor_id', 'date']).reset_index(drop=True)
g = daily.groupby('compressor_id')
for col in sensors:
    daily[col] = g[col].ffill(limit=3)
    daily[col] = daily[col].fillna(g[col].transform('median'))

print('المفقود بعد المعالجة:', int(daily[sensors].isna().sum().sum()))


# ======================================================================
# الخطوة 7: الربط بين الجداول (merge)
# ======================================================================
df = daily.merge(compressors, on='compressor_id', how='left', validate='many_to_one')
df['age_years'] = df['date'].dt.year - df['install_year']
print(df[['date', 'compressor_id', 'unit', 'model', 'compressor_type', 'age_years']].head().to_string())

# آخر صيانة (مخططة أو بعد عطل) قبل كل قراءة
service = events[['compressor_id', 'event_date']].rename(columns={'event_date': 'last_service'})
df = pd.merge_asof(df.sort_values('date'), service.sort_values('last_service'),
                   left_on='date', right_on='last_service', by='compressor_id',
                   direction='backward', allow_exact_matches=False)
df['last_service'] = df['last_service'].fillna(df['last_overhaul_date'])
df['days_since_service'] = (df['date'] - df['last_service']).dt.days
df = df.sort_values(['compressor_id', 'date']).reset_index(drop=True)
print(df[['date', 'compressor_id', 'last_service', 'days_since_service']].iloc[25:31].to_string())


# ======================================================================
# الخطوة 8: بناء عمود الهدف: هل سيتعطل خلال 7 أيام؟
# ======================================================================
fails = events.loc[events['event_type'] == 'Failure', ['compressor_id', 'event_date']]
pairs = df[['compressor_id', 'date']].reset_index().merge(fails, on='compressor_id')
gap = (pairs['event_date'] - pairs['date']).dt.days
hit = pairs.loc[gap.between(1, 7), 'index'].unique()

df['fail_7d'] = 0
df.loc[hit, 'fail_7d'] = 1
print('عدد الأعطال المسجلة:', len(fails))
print(df['fail_7d'].value_counts().rename({0: 'لا عطل قريب (0)', 1: 'عطل خلال 7 أيام (1)'}).to_string())

# أيام التوقف الكامل لا تصلح للتنبؤ: الضاغط متوقف أصلًا
stopped = df['run_hours'] == 0
print('أيام توقف كامل:', stopped.sum())
df = df[~stopped].copy()
print('نسبة الحالات الإيجابية بعد الاستبعاد:', round(df['fail_7d'].mean() * 100, 1), '%')


# ======================================================================
# الخطوة 9: هندسة الميزات وأوامر numpy
# ======================================================================
g = df.groupby('compressor_id')
df['vib_mean_3d'] = g['vibration_mm_s'].transform(lambda s: s.rolling(3, min_periods=1).mean())
df['vib_change_3d'] = g['vibration_mm_s'].diff(3).fillna(0)
df['oil_press_mean_3d'] = g['oil_pressure_bar'].transform(lambda s: s.rolling(3, min_periods=1).mean())
df['dtemp_change_3d'] = g['discharge_temp_c'].diff(3).fillna(0)
df['pressure_ratio'] = (df['discharge_pressure_bar'] / df['suction_pressure_bar']).round(2)
df['vib_alarm'] = np.where(df['vibration_mm_s'] > 7.1, 1, 0)

print(df[['date', 'compressor_id', 'vibration_mm_s', 'vib_mean_3d', 'vib_change_3d', 'vib_alarm', 'fail_7d']].iloc[40:48].to_string())

# أوامر numpy الأساسية على مصفوفة الاهتزاز
vib = df['vibration_mm_s'].to_numpy()
print('عدد القيم:', vib.size)
print('المتوسط والانحراف المعياري:', np.round(vib.mean(), 2), np.round(vib.std(), 2))
print('المئين 50 و90 و99:', np.round(np.percentile(vib, [50, 90, 99]), 2))
print('عدد الإنذارات:', np.sum(vib > 7.1))
print('معامل الارتباط بين الاهتزاز والهدف:', np.round(np.corrcoef(vib, df['fail_7d'])[0, 1], 3))


# ======================================================================
# الخطوة 10: التحليل بـ pandas: أين تتركز الأعطال؟
# ======================================================================
f = events[events['event_type'] == 'Failure'].merge(compressors, on='compressor_id')
summary = (f.groupby('compressor_id')
             .agg(failures=('event_id', 'count'), downtime_h=('downtime_hours', 'sum'))
             .join(compressors.set_index('compressor_id')[['model', 'install_year']])
             .sort_values('failures', ascending=False))
print(summary.to_string())

print('الأعطال حسب النوع:')
print(f.groupby('failure_mode').agg(count=('event_id', 'count'), mean_downtime_h=('downtime_hours', 'mean')).round(1).to_string())

df['month'] = df['date'].dt.month
pivot = df.pivot_table(index='month', columns='unit', values='vibration_mm_s', aggfunc='mean').round(2)
print('متوسط الاهتزاز شهريًا لكل وحدة:')
print(pivot.to_string())

age_rate = df.groupby(pd.cut(df['age_years'], [0, 6, 11, 20], labels=['حديث (≤6)', 'متوسط (7-11)', 'قديم (12+)']), observed=True)['fail_7d'].mean().mul(100).round(1)
print('نسبة الأيام التي تسبق عطلًا حسب عمر الضاغط (%):')
print(age_rate.to_string())


# ======================================================================
# الخطوة 11: الرسوم البيانية (1): كيف يبدو العطل قبل وقوعه؟
# ======================================================================
cid = summary.index[0]                      # أكثر ضاغط أعطالًا
one = df[df['compressor_id'] == cid]
fail_days = fails.loc[fails['compressor_id'] == cid, 'event_date']

fig, ax = plt.subplots(figsize=(10, 4))
ax.plot(one['date'], one['vibration_mm_s'], lw=1.4, label='Vibration (mm/s)')
ax.plot(one['date'], one['vib_mean_3d'], lw=2.2, label='3-day mean')
for d in fail_days:
    ax.axvline(d, color='#C0392B', ls='--', lw=1.2)
ax.axhline(7.1, color='#C9A227', lw=1, label='Alarm 7.1')
ax.set_title(f'Compressor {cid}: vibration before failures (red lines)')
ax.set_ylabel('mm/s'); ax.legend(loc='upper left')
plt.show()

fig, axes = plt.subplots(1, 2, figsize=(11, 4))
axes[0].hist(df.loc[df.fail_7d == 0, 'vibration_mm_s'], bins=40, alpha=.7, label='No failure in 7 days')
axes[0].hist(df.loc[df.fail_7d == 1, 'vibration_mm_s'], bins=40, alpha=.7, label='Failure within 7 days')
axes[0].set_title('Vibration distribution'); axes[0].set_xlabel('mm/s'); axes[0].legend()

axes[1].boxplot([df.loc[df.fail_7d == 0, 'oil_pressure_bar'], df.loc[df.fail_7d == 1, 'oil_pressure_bar']])
axes[1].set_xticks([1, 2], ['Normal', 'Before failure'])
axes[1].set_title('Oil pressure (bar)')
plt.tight_layout(); plt.show()


# ======================================================================
# الخطوة 12: الرسوم البيانية (2): الأعطال والصيف
# ======================================================================
monthly_fail = fails.groupby(fails['event_date'].dt.to_period('M')).size()
monthly_temp = daily.groupby(daily['date'].dt.to_period('M'))['ambient_temp_c'].mean()
months = [str(p) for p in monthly_temp.index]

fig, ax1 = plt.subplots(figsize=(9, 4))
ax1.bar(months, monthly_fail.reindex(monthly_temp.index, fill_value=0).values, color='#2F6DB5', label='Failures')
ax1.set_ylabel('Failures')
ax2 = ax1.twinx()
ax2.plot(months, monthly_temp.values, color='#C0392B', marker='o', lw=2, label='Ambient temp')
ax2.set_ylabel('Ambient °C'); ax2.grid(False)
ax1.set_title('Monthly failures vs ambient temperature')
plt.show()

dt = f.groupby('failure_mode')['downtime_hours'].sum().sort_values()
fig, ax = plt.subplots(figsize=(8, 3.6))
ax.barh(dt.index, dt.values, color=['#94A3B8', '#2F6DB5', '#14B8A6', '#C0392B'])
ax.set_title('Total downtime hours by failure mode'); ax.set_xlabel('Hours')
plt.show()


# ======================================================================
# الخطوة 13: الارتباط بين المتغيرات (Correlation)
# ======================================================================
features = ['vibration_mm_s', 'vib_mean_3d', 'vib_change_3d', 'discharge_temp_c', 'dtemp_change_3d',
            'oil_temp_c', 'oil_pressure_bar', 'oil_press_mean_3d', 'motor_current_a', 'pressure_ratio',
            'ambient_temp_c', 'age_years', 'days_since_service']
corr = df[features + ['fail_7d']].corr().round(2)

fig, ax = plt.subplots(figsize=(10, 8))
im = ax.imshow(corr, cmap='RdBu_r', vmin=-1, vmax=1)
ax.set_xticks(range(len(corr)), corr.columns, rotation=60, ha='right')
ax.set_yticks(range(len(corr)), corr.columns)
for i in range(len(corr)):
    for j in range(len(corr)):
        ax.text(j, i, f'{corr.iloc[i, j]:.1f}', ha='center', va='center', fontsize=7)
ax.grid(False); fig.colorbar(im, shrink=.8)
ax.set_title('Correlation matrix')
plt.show()

print('الارتباط بالهدف fail_7d (من الأقوى):')
print(corr['fail_7d'].drop('fail_7d').sort_values(key=abs, ascending=False).to_string())


# ======================================================================
# الخطوة 14: تجهيز البيانات للنماذج: تقسيم زمني
# ======================================================================
split_date = pd.Timestamp('2025-07-01')
train = df[df['date'] < split_date]
test = df[df['date'] >= split_date]

X_train, y_train = train[features], train['fail_7d']
X_test, y_test = test[features], test['fail_7d']

print('التدريب:', X_train.shape, '| نسبة الأعطال', round(y_train.mean() * 100, 1), '%')
print('الاختبار:', X_test.shape, '| نسبة الأعطال', round(y_test.mean() * 100, 1), '%')


# ======================================================================
# الخطوة 15: تدريب ثلاث خوارزميات بسيطة
# ======================================================================
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.neighbors import KNeighborsClassifier
from sklearn.metrics import accuracy_score

models = {
    'Logistic Regression': make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, class_weight='balanced')),
    'Decision Tree': DecisionTreeClassifier(max_depth=4, min_samples_leaf=20, class_weight='balanced', random_state=0),
    'KNN (k=7)': make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=7)),
}
preds = {}
for name, model in models.items():
    model.fit(X_train, y_train)
    preds[name] = model.predict(X_test)
    print(f'{name:20} الدقة (Accuracy) = {accuracy_score(y_test, preds[name]) * 100:.1f}%')


# ======================================================================
# الخطوة 16: تقييم النماذج بمصفوفة الالتباس
# ======================================================================
from sklearn.metrics import confusion_matrix, ConfusionMatrixDisplay, recall_score, precision_score

fig, axes = plt.subplots(1, 3, figsize=(14, 4.2))
for ax, (name, p) in zip(axes, preds.items()):
    cm = confusion_matrix(y_test, p)
    ConfusionMatrixDisplay(cm, display_labels=['No failure', 'Failure']).plot(ax=ax, cmap='Blues', colorbar=False)
    ax.set_title(name); ax.grid(False)
plt.tight_layout(); plt.show()

rows = []
for name, p in preds.items():
    tn, fp, fn, tp = confusion_matrix(y_test, p).ravel()
    rows.append({'model': name, 'accuracy_%': round(accuracy_score(y_test, p) * 100, 1),
                 'recall_%': round(recall_score(y_test, p) * 100, 1),
                 'precision_%': round(precision_score(y_test, p) * 100, 1),
                 'TP': tp, 'FN (missed)': fn, 'FP (false alarm)': fp, 'TN': tn})
results = pd.DataFrame(rows).set_index('model')
print(results.to_string())


# ======================================================================
# الخطوة 17: مقارنة النماذج وقراءة قواعد شجرة القرار
# ======================================================================
ax = results[['accuracy_%', 'recall_%', 'precision_%']].plot(kind='bar', figsize=(9, 4), rot=0,
                                                              color=['#94A3B8', '#C0392B', '#2F6DB5'])
ax.set_ylim(0, 100); ax.set_ylabel('%'); ax.set_title('Model comparison on July (unseen month)')
for c in ax.containers:
    ax.bar_label(c, fmt='%.0f', fontsize=8)
plt.show()

from sklearn.tree import export_text
print(export_text(models['Decision Tree'], feature_names=features, decimals=2))

importance = pd.Series(models['Decision Tree'].feature_importances_, index=features).sort_values(ascending=False)
print('أهم الميزات عند شجرة القرار:')
print(importance[importance > 0].round(3).to_string())


# ======================================================================
# الخطوة 18: النظام في العمل: قائمة أولويات الصيانة
# ======================================================================
best = models['Logistic Regression']
latest = df.sort_values('date').groupby('compressor_id').tail(1).copy()
latest['risk_%'] = (best.predict_proba(latest[features])[:, 1] * 100).round(1)
latest['action'] = np.select([latest['risk_%'] >= 70, latest['risk_%'] >= 40],
                             ['صيانة عاجلة خلال 48 ساعة', 'فحص ومراقبة يومية'], 'تشغيل عادي')
board = latest.sort_values('risk_%', ascending=False)[['compressor_id', 'unit', 'vibration_mm_s', 'vib_mean_3d', 'oil_pressure_bar', 'risk_%', 'action']]
print('قائمة أولويات الصيانة بتاريخ', latest['date'].max().date())
print(board.to_string(index=False))

# تجربة: قراءة جديدة يدخلها المهندس يدويًا
def predict_risk(reading: dict) -> float:
    row = pd.DataFrame([reading])[features]
    return round(best.predict_proba(row)[0, 1] * 100, 1)

new = dict(vibration_mm_s=3.9, vib_mean_3d=3.6, vib_change_3d=0.9, discharge_temp_c=132, dtemp_change_3d=3,
           oil_temp_c=58, oil_pressure_bar=3.05, oil_press_mean_3d=3.1, motor_current_a=380, pressure_ratio=2.75,
           ambient_temp_c=41, age_years=12, days_since_service=40)
print('احتمال العطل خلال 7 أيام لهذه القراءة:', predict_risk(new), '%')


# ======================================================================
# الخطوة 19: الخلاصة والتوصيات
# ======================================================================
print('ملخص الأداء على شهر تموز:')
print(results[['accuracy_%', 'recall_%', 'precision_%']].to_string())
print('\nأخطر 3 ضواغط اليوم:', ', '.join(board['compressor_id'].head(3)))

