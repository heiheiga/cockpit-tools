import { invoke } from '@tauri-apps/api/core';
import type { InstanceProfile } from '../types/instance';
import { createPlatformInstanceService } from './platform/createPlatformInstanceService';

export interface DesktopAccountUsage {
  instanceId: string;
  instanceName: string;
  accountId: string;
  isDefault: boolean;
}

export const listActiveAccounts = () =>
  invoke<DesktopAccountUsage[]>('antigravity_legacy_active_accounts');

const service = createPlatformInstanceService('antigravity_legacy');

export const getInstanceDefaults = service.getInstanceDefaults;
export const listInstances = service.listInstances;
export const createInstance = service.createInstance;
export const updateInstance = service.updateInstance;
export const deleteInstance = service.deleteInstance;
export const startInstance = service.startInstance;
export const stopInstance = service.stopInstance;
export const closeAllInstances = service.closeAllInstances;
export const openInstanceWindow = service.openInstanceWindow;

export function switchNamedInstanceAccount(instanceId: string, accountId: string, launch: boolean): Promise<InstanceProfile> {
  return invoke('antigravity_legacy_start_instance', { instanceId, accountId, launch });
}
