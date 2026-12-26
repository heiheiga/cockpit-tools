import assert from 'node:assert/strict';
import test from 'node:test';
import { Children, isValidElement, type ReactNode } from 'react';
import { loadHookModule, settlePromises } from '../../tests/helpers/reactHookHarness';

function findRadios(node: ReactNode): Array<{ checked: boolean; onChange: () => void }> {
  if (!isValidElement<{ children?: ReactNode; checked: boolean; onChange: () => void }>(node)) return [];
  if (node.type === 'input') return [node.props];
  return Children.toArray(node.props.children).flatMap(findRadios);
}

function loadDialog(listInstances: () => Promise<unknown[]>) {
  return loadHookModule(new URL('./AntigravityAccountLaunchDialog.tsx', import.meta.url), {
    'react-i18next': { useTranslation: () => ({ t: (key: string) => key }) },
    '../services/antigravityLegacyInstanceService': { listInstances },
    './AntigravityLaunchDialog': { AntigravityLaunchDialog: 'launch-dialog' },
  });
}

test('Desktop defaults to the main instance and routes both actions to a selected secondary instance', async (t) => {
  const fixture = loadDialog(async () => [
    { id: '__default__', isDefault: true },
    { id: 'class', name: '课程' },
  ]);
  t.after(fixture.unmount);
  const calls: unknown[][] = [];
  const render = () => fixture.exports.AntigravityAccountLaunchDialog({
    initialClient: 'antigravity',
    instancePickerEnabled: true,
    onLaunch: async (...args: unknown[]) => { calls.push(['launch', ...args]); },
    onSwitchOnly: async (...args: unknown[]) => { calls.push(['switch', ...args]); },
    onClose: () => {},
  });
  fixture.render(render);
  await settlePromises();
  const dialog = () => fixture.flush().props;
  const [main, named] = findRadios(dialog().renderClientDetails('antigravity', false, () => calls.push(['reset'])));
  assert.equal(main.checked, true);
  assert.equal(named.checked, false);
  await dialog().onLaunch('antigravity', {});

  named.onChange();
  assert.equal(dialog().desktopSwitchHint, 'antigravityLaunch.namedDesktopSwitchHint');
  await dialog().onLaunch('antigravity', {});
  await dialog().onSwitchOnly('antigravity');
  assert.equal(dialog().renderClientDetails('antigravity_ide', false, () => {}), null);
  assert.equal(dialog().renderClientDetails('cli', false, () => {}), null);
  await dialog().onLaunch('antigravity_ide', {});
  await dialog().onSwitchOnly('cli');

  assert.deepEqual(calls, [
    ['launch', 'antigravity', {}, undefined],
    ['reset'],
    ['launch', 'antigravity', {}, 'class'],
    ['switch', 'antigravity', 'class'],
    ['launch', 'antigravity_ide', {}, undefined],
    ['switch', 'cli', undefined],
  ]);
});

test('a disabled instance picker keeps the shared Desktop launch path and skips instance discovery', async (t) => {
  let reads = 0;
  const fixture = loadDialog(async () => { reads++; return []; });
  t.after(fixture.unmount);
  const calls: unknown[][] = [];
  const { props } = fixture.render(() => fixture.exports.AntigravityAccountLaunchDialog({
    initialClient: 'antigravity',
    instancePickerEnabled: false,
    onLaunch: async (...args: unknown[]) => { calls.push(args); },
    onSwitchOnly: async () => {},
    onClose: () => {},
  }));
  assert.equal(props.renderClientDetails('antigravity', false, () => {}), null);
  await props.onLaunch('antigravity', {});
  assert.deepEqual(calls, [['antigravity', {}, undefined]]);
  assert.equal(reads, 0);
});
