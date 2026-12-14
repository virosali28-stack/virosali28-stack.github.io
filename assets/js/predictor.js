// تشغيل النماذج المدرّبة داخل المتصفح (بلا خادم): نفس الحسابات التي يجريها scikit-learn

// تحويل مدخلات المشترك إلى الأعمدة نفسها التي تدرّب عليها النموذج (get_dummies مع drop_first)
export function encode(input, columns) {
  return columns.map((c) => {
    if (c in input) return Number(input[c]);
    for (const key of ['payment_method', 'subscription_type', 'area']) {
      if (c.startsWith(key + '_')) return input[key] === c.slice(key.length + 1) ? 1 : 0;
    }
    return 0;
  });
}

const scale = (x, m) => x.map((v, j) => (v - m.mean[j]) / m.scale[j]);

export function predictLR(x, m, columns) {
  const z = scale(x, m);
  const parts = z.map((v, j) => ({ name: columns[j], value: v * m.coef[j] }));
  const s = m.intercept + parts.reduce((a, p) => a + p.value, 0);
  return { prob: 1 / (1 + Math.exp(-s)), parts };
}

export function predictTree(x, m, columns) {
  let node = 0;
  const path = [];
  while (m.left[node] !== -1) {
    const f = m.feature[node], t = m.threshold[node];
    const goLeft = x[f] <= t;
    path.push({ feature: columns[f], threshold: t, value: x[f], left: goLeft });
    node = goLeft ? m.left[node] : m.right[node];
  }
  const v = m.value[node];
  return { prob: v[1] / (v[0] + v[1]), path };
}

export function predictKNN(x, m) {
  const z = scale(x, m);
  const d = m.X.map((row, i) => {
    let s = 0;
    for (let j = 0; j < row.length; j++) { const t = row[j] - z[j]; s += t * t; }
    return { d: s, y: m.y[i], i };
  });
  d.sort((a, b) => a.d - b.d || a.i - b.i);
  const near = d.slice(0, m.k);
  const late = near.filter((n) => n.y === 1).length;
  return { prob: late / m.k, late, k: m.k };
}

export function predict(algo, x, model) {
  const m = model.models[algo];
  if (algo === 'lr') return predictLR(x, m, model.columns);
  if (algo === 'tree') return predictTree(x, m, model.columns);
  return predictKNN(x, m);
}
