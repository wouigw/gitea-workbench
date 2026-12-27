'use client';

import {
  Check,
  ChevronDown,
  Circle,
  CircleCheck,
  Copy,
  ExternalLink,
  FileText,
  GitCommitHorizontal,
  Link2,
  LoaderCircle,
  RotateCcw,
  TriangleAlert,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ElementType,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { ModeBadge } from '@/components/badges';
import { MarkdownView } from '@/components/markdown-view';
import { RepoRelationBadge } from '@/components/repo-group-badges';
import { STATUS_STYLES, StatusDot } from '@/components/status-pill';
import { cn } from '@/lib/cn';
import { formatDateKey, formatDateTime, formatRelativeTime } from '@/lib/format';
import { memberKey, type RepoGroup } from '@/lib/project-groups';
import {
  buildCommitUrl,
  buildRepoCommitsUrl,
  buildRepoFileUrl,
  resolveCloneUrl,
  type CloneProtocol,
} from '@/lib/repo-url';
import {
  STATUS_META,
  STATUS_ORDER,
  isProjectStatus,
  isStatusTopic,
} from '@/lib/status';
import type { ProjectStatus } from '@/lib/types';

const AUTO_SELECT_VALUE = '__auto__';
const CLONE_PROTOCOL_KEY = 'gitea-workbench-clone-protocol';

function readCloneProtocol(): CloneProtocol {
  try {
    return window.localStorage.getItem(CLONE_PROTOCOL_KEY) === 'ssh' ? 'ssh' : 'http';
  } catch {
    return 'http';
  }
}

async function copyTextToClipboard(text: string): Promise<void> {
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

type DrawerTab = 'overview' | 'commits';

const DRAWER_TABS: Array<{ id: DrawerTab; label: string }> = [
  { id: 'overview', label: '总结 & README' },
  { id: 'commits', label: '最近提交' },
];

interface ProjectDrawerProps {
  group: RepoGroup;
  pending: boolean;
  now: number;
  onClose: () => void;
  onStatusChange: (group: RepoGroup, target: ProjectStatus | null) => void;
}

function SectionHeading({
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

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10.5px] leading-none text-faint">{label}</p>
      <p className="mt-2 font-mono text-[14px] font-medium leading-none tracking-[-0.02em] text-text">
        {value}
      </p>
    </div>
  );
}

function EmptyBlock({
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

export function ProjectDrawer({
  group,
  pending,
  now,
  onClose,
  onStatusChange,
}: ProjectDrawerProps) {
  const panelRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<Record<DrawerTab, HTMLButtonElement | null>>({
    overview: null,
    commits: null,
  });
  const [activeTab, setActiveTab] = useState<DrawerTab>('overview');
  const [cloneProtocol, setCloneProtocol] = useState<CloneProtocol>('http');
  const [selectedMemberKey, setSelectedMemberKey] = useState(() => memberKey(group.primary));
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const project =
    group.members.find((member) => memberKey(member) === selectedMemberKey) ?? group.primary;
  const statusProject = group.primary;

  useEffect(() => {
    setCloneProtocol(readCloneProtocol());
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  function handleProtocolChange(protocol: CloneProtocol) {
    setCloneProtocol(protocol);
    setCopied(false);
    setCopyFailed(false);
    try {
      window.localStorage.setItem(CLONE_PROTOCOL_KEY, protocol);
    } catch {
      // localStorage 不可用时仅本次会话生效
    }
  }

  async function handleCopyCloneUrl() {
    const url = resolveCloneUrl(project, cloneProtocol);
    try {
      await copyTextToClipboard(url);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      setCopyFailed(false);
    }, 2200);
  }

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusableSelector =
      'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;

      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(focusableSelector)).filter(
        (element) => element.getClientRects().length > 0,
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    closeButtonRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [onClose]);

  function handleSelectChange(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;
    if (isProjectStatus(value)) onStatusChange(group, value);
  }

  function handleMemberSelect(nextKey: string) {
    setSelectedMemberKey(nextKey);
    setCopied(false);
    setCopyFailed(false);
  }

  function handleTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, tab: DrawerTab) {
    const currentIndex = DRAWER_TABS.findIndex((item) => item.id === tab);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % DRAWER_TABS.length;
    else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + DRAWER_TABS.length) % DRAWER_TABS.length;
    } else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = DRAWER_TABS.length - 1;

    if (nextIndex === null) return;
    event.preventDefault();

    const nextTab = DRAWER_TABS[nextIndex].id;
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  }

  const visibleTopics = project.topics.filter((topic) => !isStatusTopic(topic));
  const todo = project.todo;
  const hasReadme = Boolean(project.readme && project.readme.trim());
  const platformLabel = project.instanceLabel || '平台';
  const readmeUrl = buildRepoFileUrl(project, 'README.md');
  const commitsUrl = buildRepoCommitsUrl(project);
  const cloneUrl = resolveCloneUrl(project, cloneProtocol);

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div
        className="absolute inset-0 animate-fade-in bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden
      />

      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className="relative flex h-full w-full max-w-[720px] animate-drawer-in flex-col border-l border-border bg-bg shadow-drawer"
      >
        {/* 顶部信息与控制区 */}
        <header className="shrink-0 border-b border-border bg-surface/75 px-5 pb-5 pt-4 backdrop-blur-xl sm:px-7 sm:pb-6 sm:pt-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
              <span className="text-accent">Repository</span>
              <span className="h-px w-4 shrink-0 bg-border-strong" aria-hidden />
              <span className="truncate normal-case tracking-normal">{project.fullName}</span>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="关闭详情"
              title="关闭（Esc）"
              className="-mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-text"
            >
              <X className="h-4 w-4" strokeWidth={2} aria-hidden />
            </button>
          </div>

          {group.members.length > 1 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="eyebrow mr-1">Platform</span>
              {group.members.map((member) => {
                const active = memberKey(member) === memberKey(project);
                return (
                  <button
                    key={memberKey(member)}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleMemberSelect(memberKey(member))}
                    title={`切换到 ${member.instanceLabel}（${STATUS_META[member.status].label}）`}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors',
                      active
                        ? 'border-accent/40 bg-accent/12 text-accent'
                        : 'border-border bg-surface text-muted hover:border-border-strong hover:text-text',
                    )}
                  >
                    <StatusDot status={member.status} className="h-1.5 w-1.5" />
                    {member.instanceLabel}
                  </button>
                );
              })}
              <RepoRelationBadge group={group} />
            </div>
          )}

          {group.members.length > 1 && group.differences.length > 0 && (
            <p
              className="mt-2 flex flex-wrap items-start gap-x-1.5 text-[11.5px] leading-5 text-warning"
              title={`各平台差异：${group.differences.join('；')}`}
            >
              <span className="shrink-0 font-medium">差异：</span>
              <span>{group.differences.join('；')}</span>
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="drawer-title"
                className="break-words text-[22px] font-semibold leading-tight tracking-[-0.03em] text-text sm:text-[25px]"
              >
                {project.name}
              </h2>
              <p className="mt-1.5 font-mono text-[11px] text-faint">
                {project.owner} / {project.name}
              </p>
            </div>

            <a
              href={project.htmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-[12.5px] font-medium text-muted transition-colors hover:border-border-strong hover:text-text"
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
              在 {platformLabel} 打开
            </a>
          </div>

          {project.description && (
            <p className="mt-3 max-w-[60ch] text-[13px] leading-6 text-muted">{project.description}</p>
          )}

          {visibleTopics.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {visibleTopics.map((topic) => (
                <span
                  key={topic}
                  className="rounded-md border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10.5px] leading-4 text-muted"
                >
                  #{topic}
                </span>
              ))}
            </div>
          )}

          {/* 状态与克隆链接合并卡片：上下两行共用一层边框，细线分隔 */}
          <div className="mt-4 overflow-hidden rounded-xl border border-border bg-surface">
            <div className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="drawer-status-select" className="eyebrow mr-1">
                Status
              </label>

              <div className="relative inline-flex items-center">
                <span
                  className={cn(
                    'pointer-events-none absolute left-2.5 h-2 w-2 rounded-full',
                    STATUS_STYLES[statusProject.status].dot,
                  )}
                  aria-hidden
                />
                <select
                  id="drawer-status-select"
                  value={statusProject.manual ? statusProject.status : AUTO_SELECT_VALUE}
                  onChange={handleSelectChange}
                  disabled={pending}
                  aria-label="切换项目状态"
                  className="h-9 appearance-none rounded-lg border border-border bg-surface-2 pl-7 pr-8 text-[12.5px] font-medium text-text transition-colors hover:border-border-strong focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/15 focus-visible:outline-none disabled:cursor-wait disabled:opacity-60"
                >
                  {!statusProject.manual && (
                    <option value={AUTO_SELECT_VALUE}>
                      自动识别 · {STATUS_META[statusProject.status].label}
                    </option>
                  )}
                  {STATUS_ORDER.map((status) => (
                    <option key={status} value={status}>
                      {STATUS_META[status].label} · {STATUS_META[status].english}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-faint"
                  strokeWidth={1.9}
                  aria-hidden
                />
              </div>

              <ModeBadge manual={statusProject.manual} />

              {statusProject.archived && (
                <span className="rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium leading-none text-faint">
                  已归档
                </span>
              )}

                {pending && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-faint">
                    <LoaderCircle className="h-3 w-3 animate-spin" strokeWidth={2} aria-hidden />
                    正在保存标记…
                  </span>
                )}
              </div>

              {statusProject.manual && (
                <button
                  type="button"
                  onClick={() => onStatusChange(group, null)}
                  disabled={pending}
                  title="清除该仓库在工作台服务器的手动标记，交还给自动规则判断"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 text-[12px] font-medium text-muted transition-colors hover:border-accent/40 hover:text-text disabled:cursor-wait disabled:opacity-55"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
                  恢复自动识别
                </button>
              )}
            </div>

            {/* 克隆链接子行：与状态行同卡，使用浅色底与顶部分隔线形成层级 */}
            <div className="flex items-center gap-2 border-t border-border/70 bg-surface-2/45 px-3 py-2">
              <div
                role="group"
                aria-label="克隆协议"
                className="flex shrink-0 items-center rounded-lg border border-border bg-surface p-0.5"
              >
                {(['http', 'ssh'] as const).map((protocol) => {
                  const active = cloneProtocol === protocol;
                  return (
                    <button
                      key={protocol}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleProtocolChange(protocol)}
                      className={cn(
                        'h-6 rounded-md px-2 font-mono text-[10.5px] font-semibold uppercase transition-colors',
                        active
                          ? 'bg-accent text-accent-fg shadow-sm'
                          : 'text-muted hover:text-text',
                      )}
                    >
                      {protocol}
                    </button>
                  );
                })}
              </div>

              <Link2 className="hidden h-3.5 w-3.5 shrink-0 text-faint sm:block" strokeWidth={1.9} aria-hidden />
              <code
                className="min-w-0 flex-1 select-all truncate font-mono text-[11.5px] leading-6 text-muted"
                title={cloneUrl}
                aria-label={`${cloneProtocol.toUpperCase()} 克隆地址`}
              >
                {cloneUrl}
              </code>

              <button
                type="button"
                onClick={() => void handleCopyCloneUrl()}
                title={copyFailed ? '复制失败，请选中链接手动复制' : `复制 ${cloneProtocol.toUpperCase()} 克隆地址`}
                className={cn(
                  'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors',
                  copied
                    ? 'border-accent/40 bg-accent/10 text-accent'
                    : copyFailed
                      ? 'border-warning/40 bg-warning/10 text-warning'
                      : 'border-border bg-surface text-muted hover:border-border-strong hover:text-text',
                )}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden />
                ) : copyFailed ? (
                  <TriangleAlert className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
                ) : (
                  <Copy className="h-3 w-3" strokeWidth={1.9} aria-hidden />
                )}
                <span>{copied ? '已复制' : copyFailed ? '复制失败' : '复制'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* 视图切换 Tab */}
        <div
          role="tablist"
          aria-label="仓库详情视图"
          className="flex shrink-0 items-center gap-1 border-b border-border bg-bg/95 px-5 sm:px-7"
        >
          {DRAWER_TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[tab.id] = node;
                }}
                type="button"
                role="tab"
                id={`drawer-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`drawer-panel-${tab.id}`}
                aria-label={
                  tab.id === 'commits' ? `最近提交，共 ${project.commits.length} 条` : tab.label
                }
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, tab.id)}
                className={cn(
                  'relative inline-flex h-11 items-center gap-2 whitespace-nowrap px-2.5 text-[12.5px] font-medium transition-colors sm:px-3',
                  selected ? 'text-text' : 'text-faint hover:text-muted',
                )}
              >
                {tab.label}
                {tab.id === 'commits' && (
                  <>
                    {' '}
                    <span
                      className={cn(
                        'inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 font-mono text-[10px] leading-none tabular-nums',
                        selected ? 'bg-accent/12 text-accent' : 'bg-surface-3 text-faint',
                      )}
                    >
                      {project.commits.length}
                    </span>
                  </>
                )}
                {selected && (
                  <span
                    className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-accent"
                    aria-hidden
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* 可滚动内容区：key 切换时回到顶部 */}
        <div
          key={activeTab}
          role="tabpanel"
          id={`drawer-panel-${activeTab}`}
          aria-labelledby={`drawer-tab-${activeTab}`}
          className="flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-7 sm:py-7"
        >
          {activeTab === 'overview' ? (
            <div className="space-y-8">
              {/* 01 近况总结 */}
              <section aria-labelledby="drawer-summary-heading">
                <SectionHeading
                  index="01"
                  title="近况总结"
                  english="Template Summary"
                  id="drawer-summary-heading"
                />

                <div className="rounded-xl border border-accent/20 bg-accent/[0.045] p-4 sm:p-5">
                  <p className="text-[15px] leading-[1.8] tracking-[-0.005em] text-text">
                    {project.summary}
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-3 border-t border-accent/15 pt-3.5">
                    <Metric label="近 7 天提交" value={`${project.commitsLast7d} 次`} />
                    <Metric label="近 30 天提交" value={`${project.commitsLast30d} 次`} />
                    <Metric label="累计提交" value={`${project.totalCommits} 次`} />
                  </div>

                  {project.warning && (
                    <p className="mt-3.5 flex items-start gap-1.5 border-t border-accent/15 pt-3 text-[11.5px] leading-4 text-warning">
                      <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={2} aria-hidden />
                      数据提示：{project.warning}
                    </p>
                  )}
                </div>
              </section>

              {/* 02 README：紧随总结，支持直达对应平台 */}
              <section aria-labelledby="drawer-readme-heading">
                <SectionHeading
                  index="02"
                  title="README"
                  english="Markdown"
                  id="drawer-readme-heading"
                  action={
                    hasReadme ? (
                      <a
                        href={readmeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`在 ${platformLabel} 中查看 README.md`}
                        className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-2 text-[11px] font-medium leading-none text-muted transition-colors hover:border-accent/40 hover:text-text"
                      >
                        <span className="sm:hidden">{platformLabel} 查看</span>
                        <span className="hidden sm:inline">在 {platformLabel} 查看 README</span>
                        <ExternalLink className="h-3 w-3" strokeWidth={1.9} aria-hidden />
                      </a>
                    ) : (
                      <span className="shrink-0 rounded-md border border-border bg-surface px-2 py-1 font-mono text-[10px] leading-none text-faint">
                        README.md
                      </span>
                    )
                  }
                />

                {hasReadme ? (
                  <div className="rounded-xl border border-border bg-surface px-4 py-5 sm:px-6 sm:py-6">
                    <MarkdownView content={project.readme ?? ''} project={project} />
                  </div>
                ) : (
                  <EmptyBlock
                    icon={FileText}
                    title="暂无 README.md"
                    description="在仓库根目录添加 README.md 后，点击「强制同步」即可在这里看到渲染结果。"
                  />
                )}
              </section>

              {/* 03 Todo 清单（只读，若有） */}
              {todo && (
                <section aria-labelledby="drawer-todo-heading" className="pb-2">
                  <SectionHeading
                    index="03"
                    title="Todo 清单"
                    english="Read-only"
                    id="drawer-todo-heading"
                    action={
                      <span className="shrink-0 rounded-md border border-border bg-surface px-2 py-1 font-mono text-[10px] leading-none text-faint">
                        {todo.source}
                      </span>
                    }
                  />

                  <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                    <div className="flex items-end justify-between gap-4">
                      <div>
                        <p className="font-mono text-[26px] font-medium leading-none tracking-[-0.04em] text-text">
                          {todo.completed}
                          <span className="text-faint"> / {todo.total}</span>
                        </p>
                        <p className="mt-2.5 text-[11.5px] text-faint">
                          已完成任务 · {todo.progress}%
                        </p>
                      </div>
                      <span className="rounded-md border border-border bg-surface-2 px-2 py-1 text-[10.5px] leading-none text-faint">
                        只读 · 自动解析
                      </span>
                    </div>

                    <div
                      className="mt-4 h-2 overflow-hidden rounded-full bg-surface-3"
                      role="progressbar"
                      aria-label="Todo 完成进度"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={todo.progress}
                    >
                      <div
                        className={cn(
                          'h-full rounded-full transition-[width] duration-500 ease-out',
                          todo.completed >= todo.total ? 'bg-st-done' : 'bg-accent',
                        )}
                        style={{ width: `${Math.min(100, Math.max(0, todo.progress))}%` }}
                      />
                    </div>

                    <ul className="mt-4 max-h-[310px] space-y-0.5 overflow-y-auto pr-1">
                      {todo.items.map((item, index) => (
                        <li
                          key={`${index}-${item.text}`}
                          className="flex items-start gap-2.5 rounded-lg px-1.5 py-1.5"
                        >
                          {item.done ? (
                            <CircleCheck
                              className="mt-[3px] h-4 w-4 shrink-0 text-accent"
                              strokeWidth={1.9}
                              aria-hidden
                            />
                          ) : (
                            <Circle
                              className="mt-[3px] h-4 w-4 shrink-0 text-faint"
                              strokeWidth={1.7}
                              aria-hidden
                            />
                          )}
                          <span
                            className={cn(
                              'text-[13px] leading-[1.65]',
                              item.done
                                ? 'text-faint line-through decoration-faint/50'
                                : 'text-text/90',
                            )}
                          >
                            {item.text}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {todo.total > todo.items.length && (
                      <p className="mt-3 border-t border-border/70 pt-3 text-[11.5px] text-faint">
                        仅展示前 {todo.items.length} 条，共 {todo.total} 项任务
                      </p>
                    )}
                  </div>
                </section>
              )}
            </div>
          ) : (
            /* 最近提交 Tab：每条提交均可直达对应平台 */
            <section aria-labelledby="drawer-commits-heading">
              <SectionHeading
                index="01"
                title="最近提交"
                english="Recent Commits"
                id="drawer-commits-heading"
                action={
                  project.empty ? undefined : (
                    <a
                      href={commitsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`在 ${platformLabel} 中查看完整提交历史`}
                      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-2 text-[11px] font-medium leading-none text-muted transition-colors hover:border-accent/40 hover:text-text"
                    >
                      查看全部提交
                      <ExternalLink className="h-3 w-3" strokeWidth={1.9} aria-hidden />
                    </a>
                  )
                }
              />

              {project.commits.length === 0 ? (
                <EmptyBlock
                  icon={GitCommitHorizontal}
                  title="暂无提交记录"
                  description={
                    project.empty
                      ? '这是一个空仓库，完成首次提交后即可在这里看到提交历史。'
                      : '未能读取到提交记录，可稍后强制同步重试。'
                  }
                />
              ) : (
                <>
                  <div className="overflow-hidden rounded-xl border border-border bg-surface">
                    <ol>
                      {project.commits.map((commit) => {
                        const commitUrl = commit.htmlUrl || buildCommitUrl(project, commit.sha);
                        return (
                          <li key={commit.sha} className="border-b border-border/70 last:border-b-0">
                            <a
                              href={commitUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`在 ${platformLabel} 中查看该提交`}
                              aria-label={`在 ${platformLabel} 中查看提交 ${commit.shortSha}：${commit.message}`}
                              className="group flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2/70 focus-visible:bg-surface-2/70 sm:gap-3.5 sm:px-5"
                            >
                              <span
                                className="mt-0.5 inline-flex h-6 shrink-0 items-center rounded-md border border-border bg-surface-2 px-1.5 font-mono text-[10.5px] leading-none text-muted transition-colors group-hover:border-accent/45 group-hover:text-accent"
                                title={commit.sha}
                              >
                                {commit.shortSha}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="break-words text-[13px] leading-[1.6] text-text">
                                  {commit.message}
                                </p>
                                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] leading-none text-faint">
                                  {commit.author && (
                                    <>
                                      <span className="max-w-[160px] truncate">{commit.author}</span>
                                      <span aria-hidden>·</span>
                                    </>
                                  )}
                                  <span title={formatDateTime(commit.date)}>
                                    {formatRelativeTime(commit.date, now)}
                                  </span>
                                  <span aria-hidden>·</span>
                                  <span className="font-mono">{formatDateKey(commit.date)}</span>
                                </div>
                              </div>
                              <ExternalLink
                                className="mt-1 h-3.5 w-3.5 shrink-0 text-faint transition-colors group-hover:text-accent"
                                strokeWidth={1.9}
                                aria-hidden
                              />
                            </a>
                          </li>
                        );
                      })}
                    </ol>
                  </div>

                  <p className="mt-3 text-[11.5px] leading-5 text-faint">
                    展示最近 {project.commits.length} 条提交，点击任意一条可在 {platformLabel} 中查看完整 Diff。
                  </p>
                </>
              )}
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
