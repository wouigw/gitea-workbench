import type { PlatformType } from './types';

export const PLATFORM_LABELS: Record<PlatformType, string> = {
  gitea: 'Gitea',
  github: 'GitHub',
};

export interface PlatformAdapter {
  platform: PlatformType;
  /** 规范化用户填写的实例地址 */
  normalizeBaseUrl: (raw: string) => string;
  /** 完整 API 根路径 */
  apiRoot: (baseUrl: string) => string;
  /** 鉴权请求头值 */
  authHeader: (token: string) => string;
  /** 仓库列表分页大小 */
  pageLimit: number;
  /** 仓库列表路径 */
  repoListPath: (page: number) => string;
  /** 提交列表路径 */
  commitsPath: (owner: string, repo: string) => string;
  /** 解析 Topics 响应 */
  parseTopics: (data: unknown) => string[];
  /** 更新 Topics 的请求体 */
  updateTopicsBody: (topics: string[]) => string;
  /** 默认标签 */
  defaultLabel: string;
}

const seg = (value: string) => encodeURIComponent(value);

function parseTopicArray(data: unknown, keys: string[]): string[] {
  const raw = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? keys
          .map((key) => (data as Record<string, unknown>)[key])
          .find((value) => Array.isArray(value))
      : undefined;
  return Array.isArray(raw) ? raw.filter((topic): topic is string => typeof topic === 'string') : [];
}

export const PLATFORM_ADAPTERS: Record<PlatformType, PlatformAdapter> = {
  gitea: {
    platform: 'gitea',
    normalizeBaseUrl(raw: string): string {
      let url = raw.trim().replace(/\/+$/, '');
      if (url.toLowerCase().endsWith('/api/v1')) {
        url = url.slice(0, -'/api/v1'.length).replace(/\/+$/, '');
      }
      return url;
    },
    apiRoot: (baseUrl) => `${baseUrl}/api/v1`,
    authHeader: (token) => `token ${token}`,
    pageLimit: 50,
    repoListPath: (page) => `/user/repos?limit=50&page=${page}`,
    commitsPath: (owner, repo) => `/repos/${seg(owner)}/${seg(repo)}/commits?limit=15`,
    parseTopics: (data) => parseTopicArray(data, ['topics', 'names']),
    updateTopicsBody: (topics) => JSON.stringify({ topics }),
    defaultLabel: 'Gitea',
  },
  github: {
    platform: 'github',
    normalizeBaseUrl(raw: string): string {
      let url = raw.trim().replace(/\/+$/, '');
      // 官方主页或官方 API 地址，直接映射到官方 API 根地址
      if (/^https?:\/\/(www\.)?github\.com$/i.test(url)) return 'https://api.github.com';
      if (/^https?:\/\/api\.github\.com$/i.test(url)) return 'https://api.github.com';
      if (url.toLowerCase().endsWith('/api/v3')) return url;
      // GitHub Enterprise：补 /api/v3
      return `${url}/api/v3`;
    },
    apiRoot: (baseUrl) => baseUrl,
    authHeader: (token) => `Bearer ${token}`,
    pageLimit: 100,
    repoListPath: (page) => `/user/repos?per_page=100&page=${page}`,
    commitsPath: (owner, repo) => `/repos/${seg(owner)}/${seg(repo)}/commits?per_page=15`,
    parseTopics: (data) => parseTopicArray(data, ['names', 'topics']),
    updateTopicsBody: (topics) => JSON.stringify({ names: topics }),
    defaultLabel: 'GitHub',
  },
};

export function getPlatformAdapter(platform: PlatformType): PlatformAdapter {
  return PLATFORM_ADAPTERS[platform] ?? PLATFORM_ADAPTERS.gitea;
}
