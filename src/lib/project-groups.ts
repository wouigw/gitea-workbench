import type { Project } from './types';
import { isStatusTopic } from './status';

/** 同名仓库的关系判定 */
export type RepoRelation = 'same' | 'same-with-differences' | 'different' | 'unknown';

export interface RepoGroup {
  /** 分组键：仓库名小写 */
  key: string;
  name: string;
  /** 主平台成员（按实例顺序取第一个），卡片与看板列以它为准 */
  primary: Project;
  /** 组内全部成员，按实例顺序排列 */
  members: Project[];
  relation: RepoRelation;
  /** 当 relation 为 same-with-differences 时的差异说明 */
  differences: string[];
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').replace(/\r\n/g, '\n').trim();
}

function sharesCommit(a: Project, b: Project): boolean {
  if (a.commits.length === 0 || b.commits.length === 0) return false;
  const shas = new Set(a.commits.map((commit) => commit.sha));
  return b.commits.some((commit) => shas.has(commit.sha));
}

type PairRelation = 'same' | 'different' | 'unknown';

/**
 * 判断两个同名仓库是否为同一个仓库：
 * - 双方都有提交记录时，只要存在相同 SHA 即视为同一仓库（镜像/多平台同步）；
 *   完全没有交集则视为不同仓库。
 * - 任一方缺少提交记录（空仓库或读取失败）时，仅当两边 README 完全一致才视为同一仓库，
 *   否则无法确认。
 */
function pairRelation(a: Project, b: Project): PairRelation {
  if (sharesCommit(a, b)) return 'same';

  const aHasCommits = a.commits.length > 0;
  const bHasCommits = b.commits.length > 0;
  if (aHasCommits && bHasCommits) return 'different';

  const readmeA = normalizeText(a.readme);
  const readmeB = normalizeText(b.readme);
  if (readmeA && readmeA === readmeB) return 'same';

  if (a.empty !== b.empty) return 'different';
  return 'unknown';
}

function timestampOf(value: string | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function todoSignature(project: Project): string {
  if (!project.todo) return 'none';
  return [
    `${project.todo.completed}/${project.todo.total}`,
    project.todo.source,
    project.todo.items.map((item) => `${item.done ? 1 : 0}:${item.text}`).join('||'),
  ].join('|');
}

/** 收集同一仓库在各平台之间的内容差异 */
function collectDifferences(members: Project[]): string[] {
  const differences: string[] = [];
  const others = members.slice(1);
  if (others.length === 0) return differences;

  // 最新提交
  const latestShas = new Set(members.map((member) => member.commits[0]?.sha ?? ''));
  if (latestShas.size > 1) {
    const withCommits = members.filter((member) => member.commits.length > 0);
    if (withCommits.length >= 2) {
      const sorted = [...withCommits].sort(
        (a, b) => timestampOf(b.lastCommitAt) - timestampOf(a.lastCommitAt),
      );
      const newest = sorted[0];
      const oldest = sorted[sorted.length - 1];
      if (
        timestampOf(newest.lastCommitAt) > timestampOf(oldest.lastCommitAt) &&
        newest.commits[0]?.sha !== oldest.commits[0]?.sha
      ) {
        differences.push(`${newest.instanceLabel} 最新提交更新`);
      } else {
        differences.push('最新提交不同');
      }
    } else if (withCommits.length === 1) {
      differences.push(`${withCommits[0].instanceLabel} 有最新提交，其他平台暂无提交`);
    }
  }

  // 提交数
  const totals = new Set(members.map((member) => member.totalCommits));
  if (totals.size > 1) {
    differences.push(
      `提交数不同（${members.map((member) => `${member.instanceLabel} ${member.totalCommits}`).join(' / ')}）`,
    );
  }

  // README
  if (new Set(members.map((member) => normalizeText(member.readme))).size > 1) {
    differences.push('README 有差异');
  }

  // Todo
  if (new Set(members.map(todoSignature)).size > 1) {
    differences.push('Todo 有差异');
  }

  // Topics（忽略历史遗留且前端隐藏的 status-* 标签，大小写不敏感）
  const visibleTopicsSignature = (project: Project) =>
    project.topics
      .map((topic) => topic.trim().toLowerCase())
      .filter((topic) => topic && !isStatusTopic(topic))
      .sort()
      .join('|');
  if (new Set(members.map(visibleTopicsSignature)).size > 1) {
    differences.push('Topics 有差异');
  }

  // 描述
  if (new Set(members.map((member) => member.description.trim())).size > 1) {
    differences.push('描述有差异');
  }

  // 归档 / 语言
  if (new Set(members.map((member) => member.archived)).size > 1) {
    differences.push('归档状态不同');
  }
  if (new Set(members.map((member) => member.language ?? '')).size > 1) {
    differences.push('语言标注不同');
  }

  return differences;
}

function analyzeMembers(members: Project[]): { relation: RepoRelation; differences: string[] } {
  if (members.length <= 1) return { relation: 'unknown', differences: [] };
  const primary = members[0];
  const pairRelations = members.slice(1).map((member) => pairRelation(primary, member));

  if (pairRelations.every((relation) => relation === 'same')) {
    const differences = collectDifferences(members);
    return {
      relation: differences.length > 0 ? 'same-with-differences' : 'same',
      differences,
    };
  }
  if (pairRelations.every((relation) => relation === 'different')) {
    return { relation: 'different', differences: [] };
  }
  if (pairRelations.some((relation) => relation === 'same')) {
    return { relation: 'different', differences: [] };
  }
  return { relation: 'unknown', differences: [] };
}

/**
 * 按仓库名（不区分大小写）把多个平台/实例的同名仓库合并为分组。
 * 主平台按 instanceOrder 的顺序取第一个；分组顺序保持输入顺序（服务端已按最近提交排序）。
 */
export function groupProjects(projects: Project[], instanceOrder: string[] = []): RepoGroup[] {
  const orderIndex = new Map(instanceOrder.map((id, index) => [id, index]));
  const buckets = new Map<string, Project[]>();

  for (const project of projects) {
    const key = project.name.trim().toLowerCase();
    const existing = buckets.get(key);
    if (existing) existing.push(project);
    else buckets.set(key, [project]);
  }

  const groups: RepoGroup[] = [];
  for (const [key, list] of buckets) {
    const members = [...list].sort((a, b) => {
      const indexA = orderIndex.get(a.instanceId) ?? Number.MAX_SAFE_INTEGER;
      const indexB = orderIndex.get(b.instanceId) ?? Number.MAX_SAFE_INTEGER;
      if (indexA !== indexB) return indexA - indexB;
      return a.instanceId.localeCompare(b.instanceId);
    });
    const { relation, differences } = analyzeMembers(members);
    groups.push({
      key,
      name: members[0].name,
      primary: members[0],
      members,
      relation,
      differences,
    });
  }

  return groups;
}

/** 成员在组内的唯一键（同平台多实例也可能同名，需带实例 id） */
export function memberKey(project: Project): string {
  return `${project.instanceId}:${project.fullName.toLowerCase()}`;
}
