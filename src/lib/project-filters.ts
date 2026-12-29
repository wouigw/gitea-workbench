import { parseTimestamp } from './format';
import type { RepoGroup } from './project-groups';
import type { ProjectSortMode, ProjectStatus, TodoFilterMode, ViewMode } from './types';

export const SORT_OPTIONS: Array<{ value: ProjectSortMode; label: string }> = [
  { value: 'recent', label: '最近提交' },
  { value: 'name', label: '名称 A-Z' },
  { value: 'todo', label: 'Todo 进度' },
  { value: 'stars', label: 'Star 数' },
];

export const TODO_FILTER_OPTIONS: Array<{ value: TodoFilterMode; label: string }> = [
  { value: 'all', label: '全部 Todo' },
  { value: 'incomplete', label: '有未完成任务' },
  { value: 'completed', label: 'Todo 已完成' },
  { value: 'none', label: '无 Todo' },
];

export interface ProjectFilterCriteria {
  query: string;
  platformFilter: string;
  languageFilter: string;
  todoFilter: TodoFilterMode;
  sortMode: ProjectSortMode;
}

export interface UrlFilterState extends ProjectFilterCriteria {
  view: ViewMode;
  statusFilter: ProjectStatus | 'all';
}

export function isProjectSortMode(value: string | null | undefined): value is ProjectSortMode {
  return value === 'recent' || value === 'name' || value === 'todo' || value === 'stars';
}

export function isTodoFilterMode(value: string | null | undefined): value is TodoFilterMode {
  return value === 'all' || value === 'incomplete' || value === 'completed' || value === 'none';
}

/** 收集全部可见语言中出现的名称（去重排序，供筛选下拉使用） */
export function collectLanguages(groups: readonly RepoGroup[]): string[] {
  const set = new Set<string>();
  for (const group of groups) {
    for (const member of group.members) {
      const lang = member.language?.trim();
      if (lang) set.add(lang);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'en'));
}

export function hasActiveExtraFilters(criteria: ProjectFilterCriteria): boolean {
  return (
    criteria.platformFilter !== 'all' ||
    criteria.languageFilter !== 'all' ||
    criteria.todoFilter !== 'all' ||
    criteria.sortMode !== 'recent'
  );
}

/** 按隐藏状态、关键词、平台、语言、Todo 状态过滤项目组 */
export function filterRepoGroups(
  groups: readonly RepoGroup[],
  hiddenSet: ReadonlySet<ProjectStatus>,
  criteria: ProjectFilterCriteria,
): RepoGroup[] {
  const keyword = criteria.query.trim().toLowerCase();

  return groups.filter((group) => {
    if (hiddenSet.has(group.primary.status)) return false;

    if (
      criteria.platformFilter !== 'all' &&
      !group.members.some((member) => member.instanceId === criteria.platformFilter)
    ) {
      return false;
    }

    if (criteria.languageFilter !== 'all') {
      const targetLang = criteria.languageFilter.toLowerCase();
      if (!group.members.some((member) => member.language?.trim().toLowerCase() === targetLang)) {
        return false;
      }
    }

    if (criteria.todoFilter !== 'all') {
      const todo = group.primary.todo;
      if (criteria.todoFilter === 'none' && todo !== null) return false;
      if (criteria.todoFilter === 'incomplete' && (!todo || todo.completed >= todo.total)) {
        return false;
      }
      if (criteria.todoFilter === 'completed' && (!todo || todo.total === 0 || todo.completed < todo.total)) {
        return false;
      }
    }

    if (!keyword) return true;
    return group.members.some((project) => {
      const haystack = [
        project.displayName,
        project.name,
        project.fullName,
        project.description,
        project.language,
        ...project.topics,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(keyword);
    });
  });
}

function getGroupStars(group: RepoGroup): number {
  return Math.max(...group.members.map((member) => member.stars), 0);
}

function getGroupLastCommitMs(group: RepoGroup): number {
  return Math.max(...group.members.map((member) => parseTimestamp(member.lastCommitAt) ?? 0), 0);
}

/** 按指定维度对项目组排序（不修改原数组） */
export function sortRepoGroups(
  groups: readonly RepoGroup[],
  sortMode: ProjectSortMode,
): RepoGroup[] {
  const list = [...groups];
  list.sort((a, b) => {
    if (sortMode === 'name') {
      return a.name.localeCompare(b.name, 'zh-CN');
    }
    if (sortMode === 'stars') {
      const diff = getGroupStars(b) - getGroupStars(a);
      if (diff !== 0) return diff;
    } else if (sortMode === 'todo') {
      const aProgress = a.primary.todo ? a.primary.todo.progress : -1;
      const bProgress = b.primary.todo ? b.primary.todo.progress : -1;
      if (aProgress !== bProgress) return bProgress - aProgress;
    } else {
      const diff = getGroupLastCommitMs(b) - getGroupLastCommitMs(a);
      if (diff !== 0) return diff;
    }
    return a.name.localeCompare(b.name, 'zh-CN');
  });
  return list;
}

/** 从 URL SearchParams 解析初始筛选与视图偏好 */
export function parseFiltersFromSearchParams(params: URLSearchParams): Partial<UrlFilterState> {
  const result: Partial<UrlFilterState> = {};
  const q = params.get('q');
  if (q !== null) result.query = q;

  const platform = params.get('platform');
  if (platform) result.platformFilter = platform;

  const lang = params.get('lang');
  if (lang) result.languageFilter = lang;

  const todo = params.get('todo');
  if (isTodoFilterMode(todo)) result.todoFilter = todo;

  const sort = params.get('sort');
  if (isProjectSortMode(sort)) result.sortMode = sort;

  const view = params.get('view');
  if (view === 'board' || view === 'list') result.view = view;

  const status = params.get('status');
  if (
    status === 'all' ||
    status === 'idea' ||
    status === 'active' ||
    status === 'paused' ||
    status === 'done'
  ) {
    result.statusFilter = status;
  }

  return result;
}

/** 将筛选状态写回 URL SearchParams（默认值自动省略，保持 URL 整洁） */
export function serializeFiltersToSearchParams(
  state: UrlFilterState,
  base?: URLSearchParams,
): URLSearchParams {
  const params = new URLSearchParams(base);
  const setOrDelete = (key: string, value: string, defaultValue: string) => {
    const trimmed = value.trim();
    if (!trimmed || trimmed === defaultValue) params.delete(key);
    else params.set(key, trimmed);
  };

  setOrDelete('q', state.query, '');
  setOrDelete('platform', state.platformFilter, 'all');
  setOrDelete('lang', state.languageFilter, 'all');
  setOrDelete('todo', state.todoFilter, 'all');
  setOrDelete('sort', state.sortMode, 'recent');
  setOrDelete('view', state.view, 'board');
  setOrDelete('status', state.statusFilter, 'all');
  return params;
}
