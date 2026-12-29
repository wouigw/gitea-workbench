import { encodeRepoRef, repoBaseUrl } from './repo-url';
import type { PlatformType, Project } from './types';

export type RepoLinkContext = Pick<
  Project,
  'htmlUrl' | 'defaultBranch' | 'instanceId' | 'owner' | 'name'
> & {
  platform?: PlatformType;
};

export function normalizeRepoRelativePath(rawPath: string): string {
  const parts: string[] = [];
  for (const segment of rawPath.replace(/\\/g, '/').split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      parts.pop();
      continue;
    }
    parts.push(segment);
  }
  return parts.join('/');
}

function encodeRepoPath(normalized: string): string {
  return normalized
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function splitUrlSuffix(raw: string): { path: string; query: string; hash: string } {
  let rest = raw;
  let hash = '';
  let query = '';

  const hashIndex = rest.indexOf('#');
  if (hashIndex >= 0) {
    hash = rest.slice(hashIndex);
    rest = rest.slice(0, hashIndex);
  }

  const queryIndex = rest.indexOf('?');
  if (queryIndex >= 0) {
    query = rest.slice(queryIndex);
    rest = rest.slice(0, queryIndex);
  }

  return { path: rest, query, hash };
}

function isGitHubContext(project: RepoLinkContext): boolean {
  if (project.platform === 'github') return true;
  if (project.platform === 'gitea') return false;
  try {
    return /(^|\.)github\.com$/i.test(new URL(project.htmlUrl).hostname);
  } catch {
    return false;
  }
}

/**
 * 将 README 中的相对链接/图片解析到对应平台或工作台只读图片代理。
 * - 拒绝 javascript: 等危险协议；
 * - 相对图片优先走 /api/projects/[owner]/[repo]/asset 代理（兼容私有 Gitea / GitHub 仓库）；
 * - 相对链接自动区分 GitHub（/blob/）与 Gitea（/src/branch/）。
 */
export function resolveMarkdownUrl(
  raw: string | undefined,
  kind: 'link' | 'image',
  project: RepoLinkContext,
): string | undefined {
  const value = (raw ?? '').trim();
  if (!value) return undefined;

  if (value.startsWith('#')) return kind === 'link' ? value : undefined;
  if (/^https?:\/\//i.test(value) || value.startsWith('//')) return value;
  if (kind === 'link' && /^(mailto:|tel:)/i.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return undefined;

  const baseHref = repoBaseUrl(project.htmlUrl);
  let origin: string;
  try {
    origin = new URL(baseHref).origin;
  } catch {
    return undefined;
  }

  if (value.startsWith('/')) return `${origin}${value}`;

  const { path, query, hash } = splitUrlSuffix(value);
  const normalized = normalizeRepoRelativePath(path);
  if (!normalized) return undefined;

  const branchName = project.defaultBranch || 'main';

  if (kind === 'image' && project.instanceId && project.owner && project.name) {
    const search = new URLSearchParams({
      instanceId: project.instanceId,
      ref: branchName,
      path: normalized,
    });
    return `/api/projects/${encodeURIComponent(project.owner)}/${encodeURIComponent(project.name)}/asset?${search.toString()}`;
  }

  const branch = encodeRepoRef(branchName);
  const encodedPath = encodeRepoPath(normalized);
  if (isGitHubContext(project)) {
    const route = kind === 'image' ? 'raw' : 'blob';
    return `${baseHref}/${route}/${branch}/${encodedPath}${query}${hash}`;
  }
  const route = kind === 'image' ? 'raw' : 'src';
  return `${baseHref}/${route}/branch/${branch}/${encodedPath}${query}${hash}`;
}

export function isExternalHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url) || url.startsWith('//');
}
