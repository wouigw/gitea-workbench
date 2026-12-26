import type { Metadata, Viewport } from 'next';
import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Gitea Workbench · 个人项目工作台',
  description:
    'Headless Git 个人控制台：自动同步 Gitea 仓库，识别项目状态与 Todo 进度，并生成确定性的项目近况总结。',
  applicationName: 'Gitea Workbench',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#090b0c' },
    { media: '(prefers-color-scheme: light)', color: '#f4f3ee' },
  ],
};

/** 首屏渲染前恢复主题（auto 跟随系统，默认深色），避免闪烁 */
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('gitea-workbench-theme');var dark=t==='light'?false:t==='auto'?(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches):true;document.documentElement.classList.toggle('dark',dark);document.documentElement.dataset.theme=(t==='auto'||t==='light'||t==='dark')?t:'dark';}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="zh-CN"
      className={`dark ${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-bg font-sans text-text antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
