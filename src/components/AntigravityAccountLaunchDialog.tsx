import { useEffect, useId, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { listInstances } from '../services/antigravityLegacyInstanceService';
import type { AntigravityCliLaunchOptions } from '../services/accountService';
import type { InstanceProfile } from '../types/instance';
import type { AntigravityLaunchClient } from '../utils/antigravityRuntimeTarget';
import { AntigravityLaunchDialog } from './AntigravityLaunchDialog';

type LaunchDialogProps = ComponentProps<typeof AntigravityLaunchDialog>;
type Props = Omit<LaunchDialogProps, 'onLaunch' | 'onSwitchOnly' | 'renderClientDetails' | 'desktopSwitchHint'> & {
  instancePickerEnabled: boolean;
  onLaunch: (client: AntigravityLaunchClient, options: AntigravityCliLaunchOptions, instanceId?: string) => Promise<void>;
  onSwitchOnly: (client: AntigravityLaunchClient, instanceId?: string) => Promise<void>;
};

type InstanceList = { instances: InstanceProfile[] } | { error: string };

export function AntigravityAccountLaunchDialog({ instancePickerEnabled, onLaunch, onSwitchOnly, ...props }: Props) {
  const { t } = useTranslation();
  const radioName = useId();
  const [selectedInstanceId, setSelectedInstanceId] = useState<string>();
  const [result, setResult] = useState<InstanceList>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!instancePickerEnabled) return;
    let disposed = false;
    void listInstances().then(
      (instances) => {
        if (!disposed) setResult({ instances: instances.filter((instance) => !instance.isDefault) });
      },
      (error) => {
        if (!disposed) setResult({ error: String(error) });
      },
    );
    return () => { disposed = true; };
  }, [instancePickerEnabled, retry]);

  const namedInstances = result && 'instances' in result ? result.instances : [];
  const namedInstanceId = instancePickerEnabled
    ? namedInstances.find((instance) => instance.id === selectedInstanceId)?.id
    : undefined;
  const options = [
    { id: undefined, name: t('instances.defaultName') },
    ...namedInstances,
  ];

  return <AntigravityLaunchDialog
    {...props}
    onLaunch={(client, options) => onLaunch(client, options, client === 'antigravity' ? namedInstanceId : undefined)}
    onSwitchOnly={(client) => onSwitchOnly(client, client === 'antigravity' ? namedInstanceId : undefined)}
    desktopSwitchHint={namedInstanceId ? t('antigravityLaunch.namedDesktopSwitchHint') : undefined}
    renderClientDetails={(client, disabled, resetTarget) => {
      if (!instancePickerEnabled || client !== 'antigravity') return null;
      return <div className="antigravity-launch-instance-details">
        <fieldset className="antigravity-launch-instance-picker" disabled={disabled}>
          <legend>{t('instances.columns.instance')}</legend>
          <div className="antigravity-launch-instance-options">
            {options.map(({ id, name }) => <label key={id ?? '__default__'}>
              <input type="radio" name={radioName} checked={namedInstanceId === id} onChange={() => {
                resetTarget();
                setSelectedInstanceId(id);
              }} />
              <span>{name}</span>
            </label>)}
          </div>
        </fieldset>
        {!result && <p className="client-launch-hint" role="status">{t('common.loading')}</p>}
        {result && 'error' in result && <>
          <p className="client-launch-hint" role="alert">{result.error}</p>
          <button type="button" className="btn btn-secondary antigravity-launch-retry" disabled={disabled} onClick={() => {
            setResult(undefined);
            setRetry((attempt) => attempt + 1);
          }}>{t('common.retry')}</button>
        </>}
      </div>;
    }}
  />;
}
