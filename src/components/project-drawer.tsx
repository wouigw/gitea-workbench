'use client';

import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FolderGit2,
  GitCompareArrows,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  TriangleAlert,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { DrawerCommits } from '@/components/drawer/drawer-commits';
import { DrawerOverview } from '@/components/drawer/drawer-overview';
import {
  CLONE_PROTOCOL_KEY,
  copyTextToClipboard,
  readCloneProtocol,
} from '@/components/drawer/drawer-sections';
import { STATUS_STYLES } from '@/components/status-pill';
import { cn } from '@/lib/cn';
import { memberKey, type RepoGroup } from '@/lib/project-groups';
import { resolveCloneUrl, type CloneProtocol } from '@/lib/repo-url';
import { STATUS_META, STATUS_ORDER, isProjectStatus, isStatusTopic } from '@/lib/status';
import type { Project, ProjectStatus } from '@/lib/types';

const AUTO_SELECT_VALUE = '__auto__';

type DrawerTab = 'overview' | 'commits';

const DRAWER_TABS: Array<{ id: DrawerTab; label: string }> = [
  { id: 'overview', label: '总结 & README' },
  { id: 'commits', label: '最近提交' },
];

interface ProjectDrawerProps {
  group: RepoGroup;
  pending: boolean;
  refreshing?: boolean;
  now: number;
  onClose: () => void;
  onStatusChange: (group: RepoGroup, target: ProjectStatus | null) => void;
  onRefreshProject?: (project: Project) => void;
}

export function ProjectDrawer({
  group,
  pending,
  refreshing = false,
  now,
  onClose,
  onStatusChange,
  onRefreshProject,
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
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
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
  const platformLabel = project.instanceLabel || '平台';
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
        <header className="shrink-0 border-b border-border bg-surface/75 px-5 pb-4 pt-4 backdrop-blur-xl sm:px-7 sm:pb-5 sm:pt-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <span
                className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-2 text-muted"
                aria-hidden
              >
                <FolderGit2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="drawer-title"
                    className="break-words text-[21px] font-semibold leading-7 tracking-[-0.025em] text-text sm:text-[23px]"
                  >
                    {project.name}
                  </h2>
                  {statusProject.archived && (
                    <span className="rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium leading-none text-faint">
                      已归档
                    </span>
                  )}
                </div>
                <p
                  className="mt-0.5 truncate font-mono text-[11.5px] leading-5 text-faint"
                  title={project.fullName}
                >
                  {project.fullName}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {onRefreshProject && (
                <button
                  type="button"
                  onClick={() => onRefreshProject(project)}
                  disabled={refreshing}
                  title={`仅刷新 ${platformLabel} 端的当前仓库`}
                  aria-label="刷新当前仓库"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-[12px] font-medium text-muted transition-colors hover:border-border-strong hover:text-text disabled:cursor-wait disabled:opacity-60"
                >
                  <RefreshCw
                    className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')}
                    strokeWidth={1.9}
                    aria-hidden
                  />
                  <span className="hidden sm:inline">{refreshing ? '刷新中' : '刷新'}</span>
                </button>
              )}
              <a
                href={project.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-[12px] font-medium text-muted transition-colors hover:border-border-strong hover:text-text"
              >
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
                <span className="hidden sm:inline">在 {platformLabel} 打开</span>
                <span className="sm:hidden">打开</span>
              </a>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                aria-label="关闭详情"
                title="关闭（Esc）"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-text"
              >
                <X className="h-4 w-4" strokeWidth={2} aria-hidden />
              </button>
            </div>
          </div>

          {project.description && (
            <p
              className="mt-2.5 line-clamp-2 max-w-[68ch] text-[12.5px] leading-5 text-muted"
              title={project.description}
            >
              {project.description}
            </p>
          )}

          {visibleTopics.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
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

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
            {group.members.length > 1 && (
              <div className="flex flex-wrap items-center gap-2.5">
                <div
                  role="group"
                  aria-label="切换查看的平台来源"
                  className="inline-flex items-center rounded-lg bg-surface-3/70 p-0.5"
                >
                  {group.members.map((member) => {
                    const active = memberKey(member) === memberKey(project);
                    return (
                      <button
                        key={memberKey(member)}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleMemberSelect(memberKey(member))}
                        title={`查看 ${member.instanceLabel} 端的 README、提交与克隆地址`}
                        className={cn(
                          'inline-flex h-7 items-center rounded-md px-3 text-[12px] font-medium transition-all',
                          active
                            ? 'bg-surface text-text shadow-sm ring-1 ring-border'
                            : 'text-muted hover:text-text',
                        )}
                      >
                        {member.instanceLabel}
                      </button>
                    );
                  })}
                </div>

                <span
                  className={cn(
                    'inline-flex items-center gap-1 text-[11.5px]',
                    group.relation === 'same-with-differences' || group.relation === 'different'
                      ? 'text-warning'
                      : 'text-faint',
                  )}
                  title={
                    group.relation === 'same'
                      ? '各平台提交记录一致，属于同一仓库'
                      : group.differences.length > 0
                        ? `各平台差异：${group.differences.join('；')}`
                        : '同名仓库在各平台的对应关系'
                  }
                >
                  {group.relation === 'same-with-differences' || group.relation === 'different' ? (
                    <TriangleAlert className="h-3 w-3 shrink-0" strokeWidth={1.9} aria-hidden />
                  ) : (
                    <GitCompareArrows className="h-3 w-3 shrink-0" strokeWidth={1.8} aria-hidden />
                  )}
                  {group.relation === 'same'
                    ? '内容一致'
                    : group.relation === 'same-with-differences'
                      ? '存在差异'
                      : group.relation === 'different'
                        ? '同名不同内容'
                        : '同名仓库'}
                </span>
              </div>
            )}

            <div
              className="flex flex-wrap items-center gap-2"
              title={
                group.members.length > 1
                  ? '手动调整状态后，同名仓库在各平台的标记会同步更新'
                  : undefined
              }
            >
              <label htmlFor="drawer-status-select" className="text-[12px] text-muted">
                状态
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
                  className="h-8 appearance-none rounded-lg border border-border bg-surface pl-7 pr-7 text-[12px] font-medium text-text transition-colors hover:border-border-strong focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/15 focus-visible:outline-none disabled:cursor-wait disabled:opacity-60"
                >
                  {!statusProject.manual && (
                    <option value={AUTO_SELECT_VALUE}>
                      自动识别 · {STATUS_META[statusProject.status].label}
                    </option>
                  )}
                  {STATUS_ORDER.map((status) => (
                    <option key={status} value={status}>
                      {STATUS_META[status].label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-faint"
                  strokeWidth={1.9}
                  aria-hidden
                />
              </div>

              {statusProject.manual && (
                <button
                  type="button"
                  onClick={() => onStatusChange(group, null)}
                  disabled={pending}
                  title="清除手动标记，恢复按提交活跃度自动识别"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[11.5px] font-medium text-muted transition-colors hover:bg-surface-3 hover:text-text disabled:cursor-wait disabled:opacity-55"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.9} aria-hidden />
                  恢复自动
                </button>
              )}

              {pending && (
                <span className="inline-flex items-center gap-1 text-[11px] text-faint">
                  <LoaderCircle className="h-3 w-3 animate-spin" strokeWidth={2} aria-hidden />
                  保存中…
                </span>
              )}
            </div>
          </div>

          {group.members.length > 1 && group.differences.length > 0 && (
            <p
              className="mt-2 line-clamp-2 text-[11px] leading-4 text-warning"
              title={`各平台差异：${group.differences.join('；')}`}
            >
              差异：{group.differences.join('；')}
            </p>
          )}

          <div className="mt-3 flex items-center gap-2 rounded-lg border border-border bg-surface px-2 py-1.5">
            <div
              role="group"
              aria-label="克隆协议"
              className="flex shrink-0 items-center rounded-md bg-surface-3/70 p-0.5"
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
                      'h-6 rounded px-2 font-mono text-[10.5px] font-semibold uppercase transition-colors',
                      active ? 'bg-surface text-text shadow-sm' : 'text-muted hover:text-text',
                    )}
                  >
                    {protocol}
                  </button>
                );
              })}
            </div>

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
              title={
                copyFailed
                  ? '复制失败，请选中链接手动复制'
                  : `复制 ${cloneProtocol.toUpperCase()} 克隆地址`
              }
              className={cn(
                'inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[11.5px] font-medium transition-colors',
                copied
                  ? 'bg-accent/10 text-accent'
                  : copyFailed
                    ? 'bg-warning/10 text-warning'
                    : 'text-muted hover:bg-surface-3 hover:text-text',
              )}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden />
              ) : copyFailed ? (
                <TriangleAlert className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
              ) : (
                <Copy className="h-3 w-3" strokeWidth={1.9} aria-hidden />
              )}
              <span>{copied ? '已复制' : copyFailed ? '失败' : '复制'}</span>
            </button>
          </div>
        </header>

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
                  <span
                    className={cn(
                      'inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 font-mono text-[10px] leading-none tabular-nums',
                      selected ? 'bg-accent/12 text-accent' : 'bg-surface-3 text-faint',
                    )}
                  >
                    {project.commits.length}
                  </span>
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

        <div
          key={activeTab}
          role="tabpanel"
          id={`drawer-panel-${activeTab}`}
          aria-labelledby={`drawer-tab-${activeTab}`}
          className="flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-7 sm:py-7"
        >
          {activeTab === 'overview' ? (
            <DrawerOverview project={project} />
          ) : (
            <DrawerCommits project={project} now={now} />
          )}
        </div>
      </aside>
    </div>
  );
}
