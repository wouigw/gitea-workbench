'use client';

import { ImageOff } from 'lucide-react';
import { useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { isExternalHttpUrl, resolveMarkdownUrl, type RepoLinkContext } from '@/lib/markdown-url';

function MarkdownImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span className="my-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-dashed border-border bg-surface-2 px-2.5 py-1.5 text-[11.5px] text-faint">
        <ImageOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden />
        <span className="truncate">{alt || '图片加载失败'}</span>
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

function createComponents(project: RepoLinkContext): Components {
  return {
    a({ node: _node, href, children, ...props }) {
      const resolved = resolveMarkdownUrl(href, 'link', project);
      if (!resolved) return <span {...props}>{children}</span>;

      if (isExternalHttpUrl(resolved)) {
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

    img({ node: _node, src, alt }) {
      const rawSrc = typeof src === 'string' ? src : '';
      const resolved = resolveMarkdownUrl(rawSrc, 'image', project);
      if (!resolved) return null;
      return <MarkdownImage src={resolved} alt={alt ?? ''} />;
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
