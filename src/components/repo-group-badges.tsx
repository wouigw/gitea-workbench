'use client';

import { StatusDot } from '@/components/status-pill';
import { cn } from '@/lib/cn';
import type { RepoGroup } from '@/lib/project-groups';
import { STATUS_META } from '@/lib/status';

/** 平台徽标：每个成员平台一个小标签（含状态圆点），多平台时附带数量 */
export function PlatformBadges({
  group,
  className,
}: {
  group: RepoGroup;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center justify-end gap-1', className)}>
      {group.members.map((member) => (
        <span
          key={`${member.instanceId}:${member.fullName}`}
          title={`${member.instanceLabel} · ${STATUS_META[member.status].label}${member.manual ? '（手动）' : ''}`}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted"
        >
          <StatusDot status={member.status} className="h-1.5 w-1.5" />
          {member.instanceLabel}
        </span>
      ))}
      {group.members.length > 1 && (
        <span
          title={`该仓库同时存在于 ${group.members.length} 个平台`}
          className="inline-flex items-center whitespace-nowrap rounded-md border border-border bg-surface-3/70 px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-faint"
        >
          {group.members.length} 个平台
        </span>
      )}
    </div>
  );
}

/** 同名仓库关系徽标：同一仓库 / 同一仓库但有差异 / 同名但内容不同 / 无法确认 */
export function RepoRelationBadge({
  group,
  className,
}: {
  group: RepoGroup;
  className?: string;
}) {
  if (group.members.length <= 1) return null;

  if (group.relation === 'same') {
    return (
      <span
        title="各平台提交记录一致，内容无差异"
        className={cn(
          'inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-st-done/30 bg-st-done/10 px-1.5 py-0.5 text-[10px] font-medium leading-none text-st-done',
          className,
        )}
      >
        同一仓库
      </span>
    );
  }

  if (group.relation === 'same-with-differences') {
    return (
      <span
        title={`同一仓库，存在差异：${group.differences.join('；')}`}
        className={cn(
          'inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-warning/35 bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium leading-none text-warning',
          className,
        )}
      >
        同一仓库 · 有差异
      </span>
    );
  }

  if (group.relation === 'different') {
    return (
      <span
        title="仓库同名，但提交记录没有交集，可能不是同一个仓库"
        className={cn(
          'inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted',
          className,
        )}
      >
        同名 · 内容不同
      </span>
    );
  }

  return (
    <span
      title="仓库同名，但提交记录不足，暂时无法确认是否为同一仓库"
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium leading-none text-faint',
        className,
      )}
    >
      同名仓库
    </span>
  );
}
