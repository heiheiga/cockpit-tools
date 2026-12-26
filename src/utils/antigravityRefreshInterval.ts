const DEFAULT_WAKEUP_REFRESH_MINUTES = 2;

/**
 * Keep the persisted platform interval enabled while a reset wakeup is active,
 * without capping user-selected positive intervals to 2 minutes.
 */
export function normalizeAntigravityRefreshMinutes(
  value: number,
  hasActiveResetWakeup: boolean,
): number {
  if (!hasActiveResetWakeup) return value;
  return value <= 0 ? DEFAULT_WAKEUP_REFRESH_MINUTES : value;
}

export function isAntigravityRefreshOptionAllowed(
  value: string,
  hasActiveResetWakeup: boolean,
): boolean {
  if (!hasActiveResetWakeup) return true;
  if (value === 'custom') return true;
  const minutes = Number(value);
  return Number.isInteger(minutes) && minutes > 0;
}
