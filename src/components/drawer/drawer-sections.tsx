import type { ElementType, ReactNode } from 'react';
import type { CloneProtocol } from '@/lib/repo-url';

export const CLONE_PROTOCOL_KEY = 'gitea-workbench-clone-protocol';

export function readCloneProtocol(): CloneProtocol {
  try {
    return window.localStorage.getItem(CLONE_PROTOCOL_KEY) === 'ssh' ? 'ssh' : 'http';
  } catch {
    return 'http';
  }
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // 非安全上下文（如 http 局域网访问）拒绝 Clipboard API 时走降级方案
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } finally {
    document.body.removeChild(textarea);
  }
  if (!ok) throw new Error('当前浏览器不支持自动复制');
}

export function SectionHeading({
  index,
  title,
  english,
  action,
  id,
}: {
  index: string;
  title: string;
  english: string;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <div className="mb-3.5 flex items-end justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="font-mono text-[10px] tabular-nums leading-none text-accent">{index}</span>
        <h3
          id={id}
          className="whitespace-nowrap text-[14px] font-semibold leading-none tracking-[-0.01em] text-text"
        >
          {title}
        </h3>
        <span className="eyebrow hidden pt-px sm:inline-block">{english}</span>
      </div>
      {action}
    </div>
  );
}

export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10.5px] leading-none text-faint">{label}</p>
      <p className="mt-2 font-mono text-[14px] font-medium leading-none tracking-[-0.02em] text-text">
        {value}
      </p>
    </div>
  );
}

export function EmptyBlock({
  icon: Icon,
  title,
  description,
}: {
  icon: ElementType;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-surface/50 px-4 py-8 text-center">
      <Icon className="h-4 w-4 text-faint" strokeWidth={1.8} aria-hidden />
      <p className="text-[12.5px] font-medium text-muted">{title}</p>
      {description && <p className="max-w-sm text-[11.5px] leading-5 text-faint">{description}</p>}
    </div>
  );
}
