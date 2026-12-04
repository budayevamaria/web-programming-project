// Invisible work detector when the ML service is down: keyword rules, never "confident".
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ML_SERVICE_URL = 'http://127.0.0.1:9'; // nothing listens here
const { detect, fallbackPredict } = require('../src/services/workDetector');
const { workKey } = require('../src/models/WorkLabel');

test('rules: mental-load words beat the physical verb they mention', () => {
  assert.equal(fallbackPredict('Remember to water the plants').label, 'remembering');
  assert.equal(fallbackPredict('Water the plants').label, 'physical');
  assert.equal(fallbackPredict('Book the dentist').label, 'organizing');
  assert.equal(fallbackPredict('Coordinate the carpool').label, 'coordinating');
  assert.equal(fallbackPredict('Plan the weekly meals').label, 'planning');
});

test('rules: five probabilities, never confident, so the app asks', () => {
  const r = fallbackPredict('Cook dinner');
  const sum = Object.values(r.probabilities).reduce((a, b) => a + b, 0);
  assert.equal(Object.keys(r.probabilities).length, 5);
  assert.ok(Math.abs(sum - 1) < 0.01);
  assert.equal(r.confident, false);
});

test('detect falls back to rules when the ML service is unreachable', async () => {
  const out = await detect(['Remember the dentist', 'Cook dinner']);
  assert.equal(out.model.source, 'rules');
  assert.deepEqual(out.results.map((r) => [r.text, r.label, r.source]), [
    ['Remember the dentist', 'remembering', 'rules'],
    ['Cook dinner', 'physical', 'rules'],
  ]);
});

test('answers match regardless of case and punctuation', () => {
  assert.equal(workKey('  Plan   the Party!! '), workKey('plan the party'));
  assert.equal(workKey('Don’t forget milk'), workKey("dont forget milk"));
  assert.equal(workKey('Организовать праздник'), 'организовать праздник'); // other alphabets are kept
});
