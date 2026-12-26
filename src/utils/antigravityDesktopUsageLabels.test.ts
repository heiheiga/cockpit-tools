import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveAntigravityDesktopUsageLabels } from './antigravityDesktopUsageLabels.ts';

const usage = [
  { instanceId: 'class', instanceName: '课程', accountId: 'shared', isDefault: false },
  { instanceId: 'class', instanceName: '课程', accountId: 'shared', isDefault: false },
  { instanceId: 'dev', instanceName: 'Dev', accountId: 'shared', isDefault: false },
  { instanceId: '__default__', instanceName: '', accountId: 'shared', isDefault: true },
  { instanceId: 'lab', instanceName: 'Lab', accountId: 'secondary', isDefault: false },
];

test('Desktop badges show the localized default first, plus distinct named instances', () => {
  assert.deepEqual(resolveAntigravityDesktopUsageLabels(usage, 'shared', '默认实例', '当前'), ['默认实例', '课程', 'Dev']);
  assert.deepEqual(resolveAntigravityDesktopUsageLabels(usage, 'secondary', 'Default Instance'), ['Lab']);
});

test('a loaded Desktop snapshot suppresses the generic current badge', () => {
  assert.deepEqual(resolveAntigravityDesktopUsageLabels(usage, 'inactive', '默认实例', '当前'), []);
  assert.deepEqual(resolveAntigravityDesktopUsageLabels([], 'inactive', '默认实例', '当前'), []);
});

test('unavailable Desktop usage preserves the calling view’s current badge behavior', () => {
  assert.deepEqual(resolveAntigravityDesktopUsageLabels(undefined, 'current', '默认实例', '当前'), ['当前']);
  assert.deepEqual(resolveAntigravityDesktopUsageLabels(undefined, 'other', '默认实例'), []);
});
