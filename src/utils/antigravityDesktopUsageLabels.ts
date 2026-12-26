import type { DesktopAccountUsage } from '../services/antigravityLegacyInstanceService';

export function resolveAntigravityDesktopUsageLabels(
  usage: readonly DesktopAccountUsage[] | undefined,
  accountId: string,
  defaultName: string,
  currentLabel?: string,
): string[] {
  if (!usage) return currentLabel ? [currentLabel] : [];

  const labels = new Set<string>();
  if (usage.some((instance) => instance.accountId === accountId && instance.isDefault)) {
    labels.add(defaultName);
  }
  for (const instance of usage) {
    if (instance.accountId === accountId && !instance.isDefault) {
      const label = instance.instanceName.trim();
      if (label) labels.add(label);
    }
  }
  return [...labels];
}
