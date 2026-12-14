# -*- coding: utf-8 -*-
"""هل سيدفع المشترك فاتورة الكهرباء في موعدها؟ — مشروع بخمس مراحل
إعداد: علي غازي شكور – رئيس مبرمجين أقدم
البيانات تدريبية مُحاكاة. شغّل الملف بجانب electricity_bills.xlsx"""

########################################################################
# المرحلة 1: فهم البيانات
########################################################################

# ---- الخطوة 1: تجهيز الأدوات وقراءة ملف Excel ----
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
from pathlib import Path

# يقرأ الملف من المجلد نفسه، أو من الموقع إذا شغّلت الدفتر في Google Colab
URL = 'https://virosali28-stack.github.io/projects/electricity/electricity_bills.xlsx'
path = 'electricity_bills.xlsx' if Path('electricity_bills.xlsx').exists() else URL

subs = pd.read_excel(path, sheet_name='subscribers')
bills = pd.read_excel(path, sheet_name='bills')
print('المشتركون:', subs.shape)
print('الفواتير:', bills.shape)


# ---- الخطوة 2: النظرة الأولى على البيانات ----
print(subs.head().to_string())
print()
print(bills.head().to_string())

bills.info()

print(subs.describe().round(1).to_string())

print(subs['area'].value_counts().to_string())


########################################################################
# المرحلة 2: معالجة البيانات
########################################################################

# ---- الخطوة 3: حذف الصفوف المكررة ----
print('عدد الفواتير المكررة:', bills.duplicated().sum())
bills = bills.drop_duplicates()
print('عدد الفواتير بعد الحذف:', len(bills))


# ---- الخطوة 4: توحيد كتابة النصوص ----
print('قبل التوحيد:', subs['area'].nunique(), 'كتابة مختلفة')

subs['area'] = subs['area'].str.strip().str.title()
subs['area'] = subs['area'].replace({'Karada': 'Karrada', 'Kadhimia': 'Kadhimiya', 'Adhamia': 'Adhamiya'})

print('بعد التوحيد:', subs['area'].nunique(), 'مناطق')
print(subs['area'].value_counts().to_string())


# ---- الخطوة 5: تصحيح أنواع البيانات ----
print('النوع قبل:', bills['bill_amount_iqd'].dtype)
bills['bill_amount_iqd'] = pd.to_numeric(bills['bill_amount_iqd'].astype(str).str.replace(',', ''))
print('النوع بعد:', bills['bill_amount_iqd'].dtype)

bills['issue_date'] = pd.to_datetime(bills['issue_date'])
subs['subscription_type'] = subs['subscription_type'].astype('category')
print(bills.dtypes.to_string())


# ---- الخطوة 6: القيم المستحيلة والقيم المفقودة ----
print('استهلاك سالب:', (bills['consumption_kwh'] < 0).sum())
bills['consumption_kwh'] = bills['consumption_kwh'].mask(bills['consumption_kwh'] < 0)

print('\nالقيم المفقودة في الفواتير:')
print(bills.isna().sum().to_string())
print('\nالقيم المفقودة في المشتركين:')
print(subs.isna().sum().to_string())

subs['payment_method'] = subs['payment_method'].fillna(subs['payment_method'].mode()[0])
subs['years_subscribed'] = subs['years_subscribed'].fillna(subs['years_subscribed'].median())
bills = bills.dropna(subset=['paid_late'])

print('المفقود بعد المعالجة في المشتركين:', subs.isna().sum().sum())
print('عدد الفواتير بعد حذف بلا جواب:', len(bills))


# ---- الخطوة 7: ربط الجدولين وصنع أعمدة جديدة ----
df = bills.merge(subs, on='subscriber_id', how='left', validate='many_to_one')
print('الجدول المدمج:', df.shape)

# تعويض الاستهلاك المفقود بالوسيط لكل نوع اشتراك
df['consumption_kwh'] = df['consumption_kwh'].fillna(
    df.groupby('subscription_type', observed=True)['consumption_kwh'].transform('median'))
print('المفقود الآن:', df.isna().sum().sum())

df['late'] = df['paid_late'].map({'Yes': 1, 'No': 0})
df['month'] = df['issue_date'].dt.month
df['high_bill'] = np.where(df['bill_amount_iqd'] > 60000, 1, 0)
df['usage_level'] = pd.cut(df['consumption_kwh'], bins=[0, 800, 2000, 10000], labels=['Low', 'Medium', 'High'])
df = df.sort_values(['subscriber_id', 'month']).reset_index(drop=True)

print(df[['subscriber_id', 'area', 'payment_method', 'bill_amount_iqd', 'high_bill', 'usage_level', 'late']].head(6).to_string())


########################################################################
# المرحلة 3: تحليل البيانات
########################################################################

# ---- الخطوة 8: أسئلة بالأرقام: من يتأخر أكثر؟ ----
print('نسبة التأخير العامة:', round(df['late'].mean() * 100, 1), '%')

print('نسبة التأخير حسب طريقة الدفع (%):')
print((df.groupby('payment_method')['late'].mean() * 100).round(1).sort_values(ascending=False).to_string())

print('نسبة التأخير حسب نوع الاشتراك (%):')
print((df.groupby('subscription_type', observed=True)['late'].mean() * 100).round(1).to_string())

print('عدد الفواتير حسب التأخير السابق والتأخير الحالي:')
print(pd.crosstab(df['past_late_count'].clip(upper=5), df['paid_late']).to_string())


# ---- الخطوة 9: الجدول المحوري وإحصاءات numpy ----
pivot = df.pivot_table(index='area', columns='subscription_type', values='late', aggfunc='mean', observed=True)
print((pivot * 100).round(0).sort_values('Residential', ascending=False).to_string())

amounts = df['bill_amount_iqd'].to_numpy()
print('المتوسط:', round(np.mean(amounts)), 'دينار')
print('الوسيط:', round(np.median(amounts)), 'دينار')
print('الانحراف المعياري:', round(np.std(amounts)))
print('90% من الفواتير أقل من:', round(np.percentile(amounts, 90)), 'دينار')
print('أكبر فاتورة:', np.max(amounts), '| أصغر فاتورة:', np.min(amounts))


# ---- الخطوة 10: الارتباط: ما الذي يرتبط بالتأخير؟ ----
numeric = ['past_late_count', 'bill_amount_iqd', 'consumption_kwh', 'years_subscribed', 'high_bill', 'month', 'late']
corr = df[numeric].corr().round(2)
print('الارتباط بالتأخير:')
print(corr['late'].drop('late').sort_values(ascending=False).to_string())


########################################################################
# المرحلة 4: تصور البيانات
########################################################################

# ---- الخطوة 11: رسوم المقارنة: الأعمدة والدائري ----
rate = (df.groupby('payment_method')['late'].mean() * 100).sort_values()
plt.figure(figsize=(7, 4))
plt.bar(rate.index, rate.values, color=['#14B8A6', '#2F6DB5', '#C0392B'])
plt.title('Late payment rate by payment method (%)')
plt.ylabel('% late')
plt.show()

counts = df['paid_late'].value_counts()
plt.figure(figsize=(5, 5))
plt.pie(counts.values, labels=['Paid on time', 'Paid late'], autopct='%1.0f%%', colors=['#14B8A6', '#C0392B'], startangle=90)
plt.title('Share of late bills')
plt.show()


# ---- الخطوة 12: رسوم التوزيع والعلاقة ----
fig, ax = plt.subplots(1, 2, figsize=(11, 4))
ax[0].hist(df['bill_amount_iqd'] / 1000, bins=30, color='#2F6DB5')
ax[0].set_title('Bill amounts (thousand IQD)')
ax[1].boxplot([df.loc[df.late == 0, 'past_late_count'], df.loc[df.late == 1, 'past_late_count']])
ax[1].set_xticks([1, 2], ['On time', 'Late'])
ax[1].set_title('Past late count')
plt.tight_layout()
plt.show()

plt.figure(figsize=(7, 4.5))
colors = np.where(df['late'] == 1, '#C0392B', '#14B8A6')
plt.scatter(df['consumption_kwh'], df['bill_amount_iqd'] / 1000, c=colors, s=10, alpha=.6)
plt.xlabel('Consumption (kWh)'); plt.ylabel('Bill (thousand IQD)')
plt.title('Consumption vs bill (red = late)')
plt.show()

plt.figure(figsize=(7, 6))
plt.imshow(corr, cmap='RdBu_r', vmin=-1, vmax=1)
plt.xticks(range(len(corr)), corr.columns, rotation=45, ha='right')
plt.yticks(range(len(corr)), corr.columns)
for i in range(len(corr)):
    for j in range(len(corr)):
        plt.text(j, i, corr.iloc[i, j], ha='center', va='center', fontsize=8)
plt.colorbar(); plt.grid(False)
plt.title('Correlation heatmap')
plt.show()


########################################################################
# المرحلة 5: النماذج والتقييم
########################################################################

# ---- الخطوة 13: تجهيز البيانات للنموذج ----
from sklearn.model_selection import train_test_split

features = ['past_late_count', 'bill_amount_iqd', 'years_subscribed', 'month',
            'payment_method', 'subscription_type', 'area']
X = pd.get_dummies(df[features], drop_first=True, dtype=int)
y = df['late']
print('الأعمدة بعد التحويل:', list(X.columns))

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=42, stratify=y)
print('\nالتدريب:', X_train.shape, '| الاختبار:', X_test.shape)


# ---- الخطوة 14: تدريب ثلاث خوارزميات وحساب الدقة ----
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.neighbors import KNeighborsClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.metrics import accuracy_score

models = {
    'Logistic Regression': make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)),
    'Decision Tree': DecisionTreeClassifier(max_depth=4, random_state=42),
    'KNN': make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=7)),
}
predictions = {}
for name, model in models.items():
    model.fit(X_train, y_train)
    predictions[name] = model.predict(X_test)
    print(f'{name:20} الدقة = {accuracy_score(y_test, predictions[name]) * 100:.1f}%')


# ---- الخطوة 15: مصفوفة الالتباس ومقارنة النماذج ----
from sklearn.metrics import confusion_matrix, ConfusionMatrixDisplay

fig, axes = plt.subplots(1, 3, figsize=(14, 4))
for ax, (name, p) in zip(axes, predictions.items()):
    ConfusionMatrixDisplay(confusion_matrix(y_test, p), display_labels=['On time', 'Late']).plot(ax=ax, cmap='Blues', colorbar=False)
    ax.set_title(name)
    ax.grid(False)
plt.tight_layout()
plt.show()

from sklearn.metrics import recall_score, precision_score

table = pd.DataFrame({
    'الدقة %': [accuracy_score(y_test, p) * 100 for p in predictions.values()],
    'اكتشاف المتأخرين %': [recall_score(y_test, p) * 100 for p in predictions.values()],
    'صدق الإنذار %': [precision_score(y_test, p) * 100 for p in predictions.values()],
}, index=list(predictions)).round(1)
print(table.to_string())


# ---- الخطوة 16: النظام يعمل: تنبؤ لمشترك جديد والخلاصة ----
best = models['Logistic Regression']

def late_risk(subscriber: dict) -> float:
    row = pd.get_dummies(pd.DataFrame([subscriber]), dtype=int).reindex(columns=X.columns, fill_value=0)
    return round(best.predict_proba(row)[0, 1] * 100, 1)

ahmed = dict(past_late_count=4, bill_amount_iqd=85000, years_subscribed=2, month=7,
             payment_method='Cash', subscription_type='Residential', area='Dora')
sara = dict(past_late_count=0, bill_amount_iqd=30000, years_subscribed=15, month=7,
            payment_method='Online', subscription_type='Residential', area='Mansour')
print('احتمال تأخر المشترك الأول:', late_risk(ahmed), '%')
print('احتمال تأخر المشترك الثاني:', late_risk(sara), '%')

july = df[df['month'] == 7].copy()
july['risk_%'] = (best.predict_proba(X.loc[july.index])[:, 1] * 100).round(0)
reminders = july[july['risk_%'] >= 40].sort_values('risk_%', ascending=False)
caught = reminders['late'].sum() / july['late'].sum() * 100
print('نسبة متأخري تموز الذين وصلتهم رسالة:', round(caught), '%')
print('عدد المشتركين الذين نرسل لهم تذكيرًا في تموز:', len(reminders), 'من', len(july))
print(reminders[['subscriber_id', 'area', 'payment_method', 'past_late_count', 'risk_%']].head(8).to_string(index=False))

