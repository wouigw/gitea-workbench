import type { ConnectedRepoOption, PlatformType, SettingsPayload } from '@/lib/types';

export type NavSection = 'instances' | 'appearance' | 'about';

export interface RepoOptionWithInstance extends ConnectedRepoOption {
  instanceId: string;
  instanceLabel: string;
}

export interface InstanceDraft {
  key: string;
  id?: string;
  label: string;
  platform: PlatformType;
  baseUrl: string;
  /** 本次输入的新 token；留空表示沿用已保存的加密 token */
  tokenInput: string;
  hasToken: boolean;
  tokenHint: string;
  tokenDecryptFailed: boolean;
  source: 'env' | 'settings';
  excludedRepos: string[];
}

export function formatInterval(seconds: number): string {
  if (seconds === 0) return '关闭';
  return `${seconds / 60} 分钟`;
}

export function makeDraftKey(): string {
  return `draft-${Math.random().toString(36).slice(2, 10)}`;
}

export function toDraft(instance: SettingsPayload['instances'][number]): InstanceDraft {
  return {
    key: instance.id,
    id: instance.id,
    label: instance.label,
    platform: instance.platform,
    baseUrl: instance.baseUrl,
    tokenInput: '',
    hasToken: instance.hasToken,
    tokenHint: instance.tokenHint,
    tokenDecryptFailed: instance.tokenDecryptFailed,
    source: instance.source,
    excludedRepos: instance.excludedRepos,
  };
}
