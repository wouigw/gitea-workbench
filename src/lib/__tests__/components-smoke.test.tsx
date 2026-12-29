import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Toolbar } from '../../components/toolbar';
import { ErrorState } from '../../components/workbench-states';

// tsconfig 使用 jsx: "preserve"，tsx 运行组件测试时需挂载全局 React 供经典 JSX 转换使用
(globalThis as typeof globalThis & { React?: typeof React }).React = React;

test('ErrorState：触发 GITEA_RATE_LIMIT 时渲染限流说明', () => {
  const html = renderToStaticMarkup(
    <ErrorState
      error={{
        code: 'GITEA_RATE_LIMIT',
        message: '「GitHub」触发 API 限流',
        detail: '请求频率超出平台限制，预计 2026-12-29 17:00:00 后恢复。',
      }}
      onRetry={() => {}}
    />,
  );
  assert.ok(html.includes('触发 API 限流'));
  assert.ok(html.includes('自动同步间隔'));
});

test('Toolbar：渲染平台、语言、Todo 筛选与排序控件', () => {
  const html = renderToStaticMarkup(
    <Toolbar
      query=""
      onQueryChange={() => {}}
      hiddenStatuses={[]}
      onToggleStatusHidden={() => {}}
      onShowAllStatuses={() => {}}
      statusCounts={{ idea: 1, active: 2, paused: 0, done: 1 }}
      view="board"
      onViewChange={() => {}}
      totalCount={4}
      filteredCount={4}
      instances={[
        {
          id: 'g1',
          label: 'Gitea',
          platform: 'gitea',
          baseUrl: 'http://gitea.local',
          source: 'settings',
          hasToken: true,
          tokenHint: '****1234',
          tokenDecryptFailed: false,
          excludedRepos: [],
        },
        {
          id: 'gh1',
          label: 'GitHub',
          platform: 'github',
          baseUrl: 'https://api.github.com',
          source: 'settings',
          hasToken: true,
          tokenHint: '****5678',
          tokenDecryptFailed: false,
          excludedRepos: [],
        },
      ]}
      platformFilter="all"
      onPlatformFilterChange={() => {}}
      languages={['Go', 'TypeScript']}
      languageFilter="all"
      onLanguageFilterChange={() => {}}
      todoFilter="incomplete"
      onTodoFilterChange={() => {}}
      sortMode="stars"
      onSortModeChange={() => {}}
      onResetExtraFilters={() => {}}
    />,
  );
  assert.ok(html.includes('按平台筛选'));
  assert.ok(html.includes('按语言筛选'));
  assert.ok(html.includes('按 Todo 筛选'));
  assert.ok(html.includes('排序方式'));
  assert.ok(html.includes('重置筛选与排序'));
});
