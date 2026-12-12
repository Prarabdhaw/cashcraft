// Scores the JSON model exported by ml/train.py (logistic, random forest or gradient boosting).
import { readFileSync } from 'node:fs';

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

function leaf(tree, x) {
  let node = 0;
  while (tree.left[node] !== -1) {
    node = Math.fround(x[tree.feature[node]]) <= tree.threshold[node] ? tree.left[node] : tree.right[node];
  }
  return tree.value[node];
}

export function loadModel(path = new URL('../../model/savings_model.json', import.meta.url)) {
  let m;
  try {
    m = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    console.warn(`Model not loaded, using rules only: ${err.message}`);
    return null;
  }
  const predict = (features) => {
    const x = m.feature_names.map((name) => features[name]);
    if (m.kind === 'logistic') {
      return sigmoid(x.reduce((z, v, i) => z + m.coef[i] * (v - m.mean[i]) / m.scale[i], m.intercept));
    }
    if (m.kind === 'forest') return m.trees.reduce((s, t) => s + leaf(t, x), 0) / m.trees.length;
    if (m.kind === 'gbm') return sigmoid(m.trees.reduce((s, t) => s + m.learning_rate * leaf(t, x), m.init));
    throw new Error(`Unknown model kind: ${m.kind}`);
  };
  return { predict, threshold: m.threshold, trainedAt: m.trained_at };
}
