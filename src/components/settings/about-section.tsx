'use client';

import type { SettingsPayload } from '@/lib/types';

export function AboutSection({ envConfig }: { envConfig: SettingsPayload['envConfig'] }) {
  return (
    <section aria-labelledby="section-about" className="space-y-5">
      <div>
        <h2 id="section-about" className="text-[17px] font-semibold tracking-[-0.02em] text-text">
          配置说明
        </h2>
        <p className="mt-1.5 text-[12.5px] leading-6 text-muted">
          仓库只读策略、手动标记存储、令牌安全策略与两类配置的边界、优先级。
        </p>
      </div>

      <div className="rounded-xl border border-border bg-surface p-4">
        <h3 className="text-[13px] font-semibold text-text">仓库只读 · 手动标记仅存工作台</h3>
        <p className="mt-2 text-[12px] leading-6 text-muted">
          工作台对 Gitea / GitHub 上所有仓库<strong className="font-semibold text-text">全程只读</strong>，
          不会写回 Topics、标签、文件或提交，令牌也不需要写权限。你在看板上手动标记的状态保存在工作台服务器的{' '}
          <span className="font-mono text-text">data/manual-status.json</span> 中（随{' '}
          <span className="font-mono text-text">./data</span> 卷持久化），与远端仓库完全隔离；
          「恢复自动识别」仅清除这条本地标记。
        </p>
      </div>

      <div className="rounded-xl border border-border bg-surface p-4">
        <h3 className="text-[13px] font-semibold text-text">令牌存储：加密保存</h3>
        <p className="mt-2 text-[12px] leading-6 text-muted">
          网页配置的令牌使用 <span className="font-mono text-text">AES-256-GCM</span>{' '}
          加密后写入服务端 <span className="font-mono text-text">data/settings.json</span>，
          密钥来自环境变量{' '}
          <span className="font-mono text-text">WORKBENCH_ENCRYPTION_KEY</span>
          {envConfig.encryptionKeySource === 'env'
            ? '（已配置，密钥不落盘）'
            : '（未配置，已自动在数据目录生成 0600 权限的 .token.key，建议显式设置环境变量）'}
          。浏览器仅拿到掩码，永不接触明文令牌。
        </p>
      </div>

      <div className="rounded-xl border border-border bg-surface p-4">
        <h3 className="text-[13px] font-semibold text-text">配置边界与优先级</h3>
        <ul className="mt-2 space-y-2 text-[12px] leading-6 text-muted">
          <li>
            <span className="font-semibold text-text">.env（部署级，仅服务端读取）</span>：
            <span className="font-mono text-text">GITEA_URL</span>、
            <span className="font-mono text-text">GITEA_TOKEN</span>、
            <span className="font-mono text-text">CACHE_TTL_SECONDS</span>、
            <span className="font-mono text-text">WORKBENCH_ENCRYPTION_KEY</span>、
            <span className="font-mono text-text">WORKBENCH_DATA_DIR</span> 等，需重启生效，网页只读展示。
          </li>
          <li>
            <span className="font-semibold text-text">网页设置（工作台级，加密持久化）</span>：
            多平台实例（化名 / 地址 / 令牌）、自动更新间隔、每实例仓库展示开关、默认实例。
          </li>
          <li>
            <span className="font-semibold text-text">优先级</span>：网页中已配置实例时，以网页实例为准；
            仅当网页无任何实例且 .env 同时有 URL 与 TOKEN 时，才用 .env 生成只读的「默认实例 (.env)」。
            因此 .env 未填令牌也能先进网页配置；缓存 TTL 等始终由 .env 决定。
          </li>
        </ul>
      </div>

      <div className="rounded-xl border border-border bg-surface/60 p-4">
        <h3 className="text-[13px] font-semibold text-text">当前 .env 只读状态</h3>
        <div className="mt-2 space-y-1.5 font-mono text-[11.5px] text-muted">
          <p>
            GITEA_URL：{envConfig.giteaUrl || <span className="text-faint">未配置</span>}
          </p>
          <p>
            GITEA_TOKEN：{envConfig.hasGiteaToken ? '已配置' : '未配置'}
          </p>
          <p>CACHE_TTL_SECONDS：{envConfig.cacheTtlSeconds} 秒</p>
        </div>
      </div>
    </section>
  );
}
