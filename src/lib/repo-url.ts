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

export type CloneProtocol = 'http' | 'ssh';

type CloneUrlContext = Pick<Project, 'htmlUrl' | 'fullName'> &
  Partial<Pick<Project, 'cloneUrl' | 'sshUrl'>>;

/** HTTP(S) 克隆地址：优先平台返回值，缺失时按仓库主页推导 `{url}.git` */
export function httpCloneUrl(project: Pick<Project, 'htmlUrl'> & Partial<Pick<Project, 'cloneUrl'>>): string {
  const fromApi = project.cloneUrl?.trim();
  return fromApi || `${repoBaseUrl(project.htmlUrl)}.git`;
}

/** SSH 克隆地址：优先平台返回值，缺失时按仓库主页主机推导 scp / ssh 形式 */
export function sshCloneUrl(project: CloneUrlContext): string {
  const fromApi = project.sshUrl?.trim();
  if (fromApi) return fromApi;

  const fallbackName = `${project.fullName || 'owner/repo'}`.replace(/^\/+/, '');
  const withGitSuffix = (value: string) => (value.endsWith('.git') ? value : `${value}.git`);
  try {
    const url = new URL(repoBaseUrl(project.htmlUrl));
    const rawPath = url.pathname.replace(/^\/+|\/+$/g, '') || fallbackName;
    const path = withGitSuffix(rawPath);
    if (url.port && url.port !== '22') {
      return `ssh://git@${url.hostname}:${url.port}/${path}`;
    }
    return `git@${url.hostname}:${path}`;
  } catch {
    return `git@localhost:${withGitSuffix(fallbackName)}`;
  }
}

export function resolveCloneUrl(project: CloneUrlContext, protocol: CloneProtocol): string {
  return protocol === 'ssh' ? sshCloneUrl(project) : httpCloneUrl(project);
}
