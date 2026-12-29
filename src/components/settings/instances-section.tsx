'use client';

import {
  AlertCircle,
  Check,
  CheckCircle2,
  LoaderCircle,
  Pencil,
  PlugZap,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { describeError, testConnection } from '@/lib/client-api';
import { cn } from '@/lib/cn';
import { PLATFORM_LABELS } from '@/lib/platform';
import { PLATFORM_TYPES, type PlatformType } from '@/lib/types';
import type { InstanceDraft } from './types';

interface TestState {
  status: 'testing' | 'ok' | 'error';
  message: string;
}

interface InstancesListSectionProps {
  instances: InstanceDraft[];
  editingKey: string | null;
  activeInstanceId: string | null;
  needsSetup?: boolean;
  saving: boolean;
  onEdit: (key: string | null) => void;
  onUpdateDraft: (key: string, patch: Partial<InstanceDraft>) => void;
  onAddDraft: () => void;
  onRemoveDraft: (key: string, id?: string) => void;
  onFinishEditing: () => Promise<void>;
  onActiveInstanceChange: (nextId: string | null) => void;
}

export function InstancesListSection({
  instances,
  editingKey,
  activeInstanceId,
  needsSetup,
  saving,
  onEdit,
  onUpdateDraft,
  onAddDraft,
  onRemoveDraft,
  onFinishEditing,
  onActiveInstanceChange,
}: InstancesListSectionProps) {
  const [testStates, setTestStates] = useState<Record<string, TestState>>({});

  async function handleTestConnection(item: InstanceDraft) {
    setTestStates((prev) => ({
      ...prev,
      [item.key]: { status: 'testing', message: '正在测试连接…' },
    }));
    try {
      const result = await testConnection({
        instanceId: item.id,
        platform: item.platform,
        baseUrl: item.baseUrl.trim(),
        token: item.source === 'settings' ? item.tokenInput.trim() || undefined : undefined,
      });
      const who = result.username
        ? result.displayName && result.displayName !== result.username
          ? `${result.displayName} (@${result.username})`
          : `@${result.username}`
        : '已验证';
      setTestStates((prev) => ({
        ...prev,
        [item.key]: {
          status: 'ok',
          message: `连接成功：${PLATFORM_LABELS[result.platform]} · ${who}`,
        },
      }));
    } catch (caught) {
      setTestStates((prev) => ({
        ...prev,
        [item.key]: {
          status: 'error',
          message: describeError(caught),
        },
      }));
    }
  }

  return (
    <>
      <div>
        <h2 id="section-instances" className="text-[17px] font-semibold tracking-[-0.02em] text-text">
          平台管理
        </h2>
        <p className="mt-1.5 text-[12.5px] leading-6 text-muted">
          支持 Gitea 与 GitHub，可为每个平台设置化名与独立令牌。令牌以 AES-256-GCM 加密保存在服务端，不会返回浏览器。
        </p>

        {needsSetup && (
          <div className="mt-4 rounded-xl border border-accent/30 bg-accent/[0.06] p-4 text-[12.5px] leading-6 text-muted">
            当前 <span className="font-mono text-text">.env</span> 中没有配置 Gitea 令牌，
            你可以直接点击下方「添加平台」，在此填写平台地址与令牌即可开始使用。
          </div>
        )}
      </div>

      <div className="mt-5 space-y-3">
        {instances.map((item) => {
          const editing = editingKey === item.key;
          const testState = testStates[item.key];
          return (
            <div key={item.key} className="rounded-xl border border-border bg-surface p-4">
              {editing ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="eyebrow mb-1.5 block">平台类型</label>
                      <select
                        value={item.platform}
                        disabled={item.source === 'env'}
                        onChange={(event) => {
                          const platform = event.target.value as PlatformType;
                          const defaultUrl = platform === 'github' ? 'https://api.github.com' : '';
                          onUpdateDraft(item.key, {
                            platform,
                            baseUrl: item.id ? item.baseUrl : defaultUrl,
                          });
                        }}
                        className="h-9 w-full rounded-lg border border-border bg-surface-2 px-2.5 text-[12.5px] text-text disabled:opacity-60 focus:border-accent/50 focus:outline-none"
                      >
                        {PLATFORM_TYPES.map((platform) => (
                          <option key={platform} value={platform}>
                            {PLATFORM_LABELS[platform]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="eyebrow mb-1.5 block">化名（显示名称）</label>
                      <input
                        type="text"
                        value={item.label}
                        onChange={(event) => onUpdateDraft(item.key, { label: event.target.value })}
                        placeholder={PLATFORM_LABELS[item.platform]}
                        className="h-9 w-full rounded-lg border border-border bg-surface-2 px-2.5 text-[12.5px] text-text placeholder:text-faint focus:border-accent/50 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="eyebrow mb-1.5 block">实例地址</label>
                    <input
                      type="text"
                      value={item.baseUrl}
                      disabled={item.source === 'env'}
                      onChange={(event) => onUpdateDraft(item.key, { baseUrl: event.target.value })}
                      placeholder={
                        item.platform === 'github'
                          ? 'https://api.github.com 或 https://github.com'
                          : 'http://gitea.example.com'
                      }
                      className="h-9 w-full rounded-lg border border-border bg-surface-2 px-2.5 font-mono text-[12px] text-text placeholder:text-faint disabled:opacity-60 focus:border-accent/50 focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-faint">
                      {item.platform === 'github'
                        ? '填 GitHub 主页或 API 地址；企业版自动拼接 /api/v3。'
                        : '填 Gitea 实例根地址，不要带 /用户名 或 /api/v1。'}
                    </p>
                  </div>
                  <div>
                    <label className="eyebrow mb-1.5 block">
                      访问令牌（Personal Access Token）
                    </label>
                    <input
                      type="password"
                      value={item.tokenInput}
                      disabled={item.source === 'env'}
                      onChange={(event) => onUpdateDraft(item.key, { tokenInput: event.target.value })}
                      placeholder={
                        item.source === 'env'
                          ? '由 .env 提供，网页不可修改'
                          : item.hasToken
                            ? `已加密保存 ${item.tokenHint}，留空表示不修改`
                            : item.tokenDecryptFailed
                              ? '令牌无法解密，请重新粘贴 token'
                              : '粘贴 token（只需仓库读取权限，工作台对仓库只读）'
                      }
                      className="h-9 w-full rounded-lg border border-border bg-surface-2 px-2.5 font-mono text-[12px] text-text placeholder:text-faint disabled:opacity-60 focus:border-accent/50 focus:outline-none"
                    />
                    <p className="mt-1.5 text-[11px] leading-5 text-faint">
                      {item.platform === 'github' ? (
                        <>
                          Token 获取路径：GitHub 右上角头像 → Settings → Developer settings →
                          Personal access tokens → Generate new token，只需勾选仓库读取权限
                          （公开仓库可用 <span className="font-mono text-muted">public_repo</span>，
                          私有仓库用 <span className="font-mono text-muted">repo</span>；无需写权限）。
                        </>
                      ) : (
                        <>
                          Token 获取路径：Gitea 右上角头像 → 设置 → 应用 → 生成新的访问令牌，
                          只需勾选 <span className="font-mono text-muted">repository</span> 读取权限
                          （建议同时勾选 <span className="font-mono text-muted">user</span> 读取；无需写权限）。
                        </>
                      )}
                    </p>
                  </div>

                  {testState && (
                    <p
                      className={cn(
                        'flex items-start gap-1.5 rounded-lg border px-3 py-2 text-[11.5px] leading-5',
                        testState.status === 'ok'
                          ? 'border-accent/30 bg-accent/[0.06] text-accent'
                          : testState.status === 'error'
                            ? 'border-warning/30 bg-warning/[0.07] text-warning'
                            : 'border-border bg-surface-2 text-muted',
                      )}
                    >
                      {testState.status === 'testing' ? (
                        <LoaderCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={2} aria-hidden />
                      ) : testState.status === 'ok' ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />
                      ) : (
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />
                      )}
                      <span className="break-words">{testState.message}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleTestConnection(item)}
                      disabled={testState?.status === 'testing' || !item.baseUrl.trim()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 text-[12px] font-medium text-muted transition-colors hover:border-accent/40 hover:text-text disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {testState?.status === 'testing' ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden />
                      ) : (
                        <PlugZap className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
                      )}
                      测试连接
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!item.id) onRemoveDraft(item.key, item.id);
                          else onEdit(null);
                        }}
                        className="inline-flex h-8 items-center rounded-lg border border-border bg-surface px-3 text-[12px] font-medium text-muted hover:border-border-strong hover:text-text"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => void onFinishEditing()}
                        disabled={saving}
                        title="保存设置并完成编辑"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[12px] font-semibold text-accent-fg hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
                      >
                        {saving ? (
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" strokeWidth={2.2} aria-hidden />
                        ) : (
                          <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden />
                        )}
                        完成编辑
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-[13.5px] font-semibold text-text">
                        {item.label}
                      </span>
                      <span className="rounded border border-border bg-surface-2 px-1.5 py-px font-mono text-[10px] leading-4 text-muted">
                        {PLATFORM_LABELS[item.platform]}
                      </span>
                      {item.source === 'env' && (
                        <span className="rounded border border-border bg-surface-2 px-1.5 py-px font-mono text-[10px] leading-4 text-faint">
                          .env 只读
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-faint">
                      <span className="truncate">{item.baseUrl}</span>
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="h-3 w-3" strokeWidth={1.8} aria-hidden />
                        {item.tokenDecryptFailed ? (
                          <span
                            className="text-warning"
                            title="已保存的令牌无法解密，通常是加密主密钥被更换或 .token.key 丢失"
                          >
                            令牌无法解密，请编辑重新填写
                          </span>
                        ) : item.hasToken ? (
                          `令牌 ${item.tokenHint}`
                        ) : (
                          '未配置令牌'
                        )}
                      </span>
                      <span>隐藏 {item.excludedRepos.length} 个仓库</span>
                    </div>
                    {testState && testState.status !== 'testing' && (
                      <p
                        className={cn(
                          'mt-1.5 text-[11px]',
                          testState.status === 'ok' ? 'text-accent' : 'text-warning',
                        )}
                      >
                        {testState.message}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleTestConnection(item)}
                      disabled={testState?.status === 'testing'}
                      aria-label={`测试连接 ${item.label}`}
                      title="测试平台连通性与令牌权限"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-accent disabled:opacity-50"
                    >
                      {testState?.status === 'testing' ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden />
                      ) : (
                        <PlugZap className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(item.key)}
                      aria-label={`编辑 ${item.label}`}
                      title="编辑化名 / 地址 / 令牌"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-text"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveDraft(item.key, item.id)}
                      aria-label={`删除 ${item.label}`}
                      title="删除实例"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-warning"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div>
        <button
          type="button"
          onClick={onAddDraft}
          className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-border-strong bg-surface/50 px-3.5 text-[12.5px] font-medium text-muted transition-colors hover:border-accent/50 hover:text-text"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          添加平台（Gitea / GitHub）
        </button>

        <div className="mt-6">
          <label className="eyebrow mb-2 block">工作台默认显示的平台</label>
          <select
            value={activeInstanceId ?? ''}
            onChange={(event) => onActiveInstanceChange(event.target.value || null)}
            className="h-9 w-full max-w-sm rounded-lg border border-border bg-surface px-2.5 text-[12.5px] text-text focus:border-accent/50 focus:outline-none"
          >
            <option value="">全部平台（聚合显示）</option>
            {instances.map((item) => (
              <option key={item.key} value={item.id ?? ''}>
                {item.label} · {PLATFORM_LABELS[item.platform]}
              </option>
            ))}
          </select>
        </div>
      </div>
    </>
  );
}
