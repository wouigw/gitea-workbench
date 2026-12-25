'use client';

import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { encodeRepoRef, repoBaseUrl } from '@/lib/repo-url';
import type { Project } from '@/lib/types';

type RepoLinkContext = Pick<Project, 'htmlUrl' | 'defaultBranch'>;

function normalizeRepoPath(path: string): string {
  const parts: string[] = [];
  for (const segment of path.replace(/\\/g, '/').split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      parts.pop();
      continue;
    }
    parts.push(segment);
  }
  return parts.map((segment) => encodeURIComponent(segment)).join('/');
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

/**
 * 将 README 中的相对链接/图片解析到 Gitea 仓库页面或原始文件地址。
 * 拒绝 javascript: 等危险协议；站内绝对路径（/...）指向 Gitea 站点根。
 */
function resolveMarkdownUrl(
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
  const normalized = normalizeRepoPath(path);
  if (!normalized) return undefined;

  const branch = encodeRepoRef(project.defaultBranch || 'main');
  const route = kind === 'image' ? 'raw' : 'src';
  return `${baseHref}/${route}/branch/${branch}/${normalized}${query}${hash}`;
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url) || url.startsWith('//');
}

function createComponents(project: RepoLinkContext): Components {
  return {
    a({ node: _node, href, children, ...props }) {
      const resolved = resolveMarkdownUrl(href, 'link', project);
      if (!resolved) return <span {...props}>{children}</span>;

      if (isHttpUrl(resolved)) {
        return (
          <a {...props} href={resolved} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        );
      }

      return (
        <a {...props} href={resolved}>
          {children}
        </a>
      );
    },

    img({ node: _node, src, alt, ...props }) {
      const rawSrc = typeof src === 'string' ? src : '';
      const resolved = resolveMarkdownUrl(rawSrc, 'image', project);
      if (!resolved) return null;

      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          {...props}
          src={resolved}
          alt={alt ?? ''}
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      );
    },

    table({ node: _node, children, ...props }) {
      return (
        <div className="md-table-wrap">
          <table {...props}>{children}</table>
        </div>
      );
    },

    input({ node: _node, type, checked, ...props }) {
      if (type === 'checkbox') {
        return (
          <input
            type="checkbox"
            checked={Boolean(checked)}
            readOnly
            disabled
            aria-label={checked ? '已完成' : '未完成'}
          />
        );
      }
      return <input {...props} type={type} readOnly />;
    },
  };
}

export function MarkdownView({ content, project }: { content: string; project: RepoLinkContext }) {
  return (
    <div className="markdown-body">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={createComponents(project)}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
