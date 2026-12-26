import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isAntigravityRefreshOptionAllowed,
  normalizeAntigravityRefreshMinutes,
} from './antigravityRefreshInterval';

test('normalization leaves every interval unchanged without an active wakeup', () => {
  for (const value of [-1, 1, 2, 5, 15, 30]) {
    assert.equal(normalizeAntigravityRefreshMinutes(value, false), value);
  }
});

test('normalization enables disabled intervals and preserves positive intervals with an active wakeup', () => {
  assert.equal(normalizeAntigravityRefreshMinutes(-1, true), 2);
  assert.equal(normalizeAntigravityRefreshMinutes(0, true), 2);
  for (const value of [1, 2, 5, 10, 15, 30]) {
    assert.equal(normalizeAntigravityRefreshMinutes(value, true), value);
  }
});

test('active wakeup permits custom and positive integer intervals while blocking disabled values', () => {
  for (const value of ['-1', '0', '-2', '1.5']) {
    assert.equal(isAntigravityRefreshOptionAllowed(value, true), false);
    assert.equal(isAntigravityRefreshOptionAllowed(value, false), true);
  }
  for (const value of ['1', '2', '5', '10', '15', '27', 'custom']) {
    assert.equal(isAntigravityRefreshOptionAllowed(value, true), true);
  }
});
