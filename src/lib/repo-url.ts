import type { Project } from './types';

type RepoUrlContext = Pick<Project, 'htmlUrl' | 'defaultBranch'>;

export function repoBaseUrl(htmlUrl: string): string {
  return htmlUrl.trim().replace(/\/+$/, '');
}

/** 分支名可能包含斜杠（如 feature/kanban），逐段编码并保留路径分隔符 */
export function encodeRepoRef(ref: string): string {
  const cleaned = ref.trim().replace(/^\/+|\/+$/g, '');
  return (cleaned || 'main')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function encodeRepoPath(filePath: string): string {
  return filePath
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/** Gitea 提交详情页：{repo}/commit/{sha} */
export function buildCommitUrl(project: Pick<Project, 'htmlUrl'>, sha: string): string {
  return `${repoBaseUrl(project.htmlUrl)}/commit/${encodeURIComponent(sha)}`;
}

/** Gitea 文件页：{repo}/src/branch/{branch}/{path}，用于 README 直达 */
export function buildRepoFileUrl(project: RepoUrlContext, filePath: string): string {
  return `${repoBaseUrl(project.htmlUrl)}/src/branch/${encodeRepoRef(project.defaultBranch || 'main')}/${encodeRepoPath(filePath)}`;
}

/** Gitea 提交历史页：{repo}/commits/branch/{branch} */
export function buildRepoCommitsUrl(project: RepoUrlContext): string {
  return `${repoBaseUrl(project.htmlUrl)}/commits/branch/${encodeRepoRef(project.defaultBranch || 'main')}`;
}
