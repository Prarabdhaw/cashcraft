import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { toDayNumber } from '../src/dates.js';
import { categoryFeatures, prepare } from '../src/ml/features.js';
import { loadModel } from '../src/ml/model.js';
import { buildSuggestions } from '../src/ml/suggestions.js';

const fx = JSON.parse(readFileSync(new URL('./parity_fixtures.json', import.meta.url)));
const model = loadModel();

test('JS features and probabilities match Python', () => {
  const tx = prepare(fx.transactions);
  assert.ok(Object.keys(fx.expected).length >= 5);
  for (const [category, expected] of Object.entries(fx.expected)) {
    const { features } = categoryFeatures(tx, category, toDayNumber(fx.as_of));
    for (const [name, value] of Object.entries(expected.features)) {
      assert.ok(Math.abs(features[name] - value) < 1e-9, `${category}.${name}: ${features[name]} != ${value}`);
    }
    assert.ok(Math.abs(model.predict(features) - expected.probability) < 1e-9, `${category} probability`);
  }
});

test('uses the model with enough history and the baseline without', () => {
  const full = buildSuggestions(fx.transactions, fx.as_of, model, fx.transactions[0].date);
  assert.equal(full.mode, 'model');
  const recent = fx.transactions.filter((t) => t.date > '2025-06-10');
  assert.equal(buildSuggestions(recent, fx.as_of, model, '2025-06-11').mode, 'baseline');
  assert.equal(buildSuggestions([], fx.as_of, model, null).suggestions.length, 0);
});
