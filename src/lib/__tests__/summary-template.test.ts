import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSummary, truncateCommitMessage, type SummaryInput } from '../summary-template';

const base: SummaryInput = {
  status: 'active',
  daysSinceLastCommit: 0,
  commitsLast7d: 1,
  commitsLast30d: 3,
  lastCommitMessage: 'feat: init',
  todo: null,
  totalCommits: 10,
  lastCommitDate: '2026-12-25',
};

function summary(overrides: Partial<SummaryInput>): string {
  return buildSummary({ ...base, ...overrides });
}

test('需求示例 1：今日更新 + 近 7 天高频 + Todo 接近收尾', () => {
  const result = summary({
    daysSinceLastCommit: 0,
    commitsLast7d: 8,
    lastCommitMessage: 'feat: 完成看板拖拽与状态同步',
    todo: { completed: 6, total: 8, progress: 75 },
  });

  assert.equal(
    result,
    '今日刚有更新，近 7 天高频提交 8 次，Todo 进度已达 75% (6/8)，接近收尾；最新动态：「feat: 完成看板拖拽与状态同步」。',
  );
});

test('需求示例 2：进行中但 19 天未提交，触发吃灰预警', () => {
  const result = summary({
    daysSinceLastCommit: 19,
    commitsLast7d: 0,
    commitsLast30d: 2,
    lastCommitMessage: 'fix: 修复移动端样式错位',
  });

  assert.equal(
    result,
    '已连续 19 天未提交（注意吃灰预警）；最新动态：「fix: 修复移动端样式错位」。',
  );
});

test('活跃度片段：1-3 天与 4-14 天的不同组合', () => {
  assert.equal(
    summary({ daysSinceLastCommit: 2, commitsLast7d: 3, lastCommitMessage: 'chore: tidy' }),
    '2 天前有提交，开发节奏紧凑；最新动态：「chore: tidy」。',
  );

  assert.equal(
    summary({ daysSinceLastCommit: 3, commitsLast7d: 5, lastCommitMessage: 'chore: tidy' }),
    '3 天前有提交，开发节奏紧凑，近 7 天高频提交 5 次；最新动态：「chore: tidy」。',
  );

  assert.equal(
    summary({ daysSinceLastCommit: 5, commitsLast7d: 6, lastCommitMessage: 'chore: tidy' }),
    '近 7 天高频提交 6 次；最新动态：「chore: tidy」。',
  );

  assert.equal(
    summary({
      daysSinceLastCommit: 6,
      commitsLast7d: 2,
      commitsLast30d: 9,
      lastCommitMessage: 'chore: tidy',
    }),
    '6 天前有提交，近 30 天累计 9 次提交；最新动态：「chore: tidy」。',
  );
});

test('活跃度片段：14 天边界仍为活跃，15 天触发吃灰预警', () => {
  assert.equal(
    summary({
      daysSinceLastCommit: 14,
      commitsLast7d: 0,
      commitsLast30d: 1,
      lastCommitMessage: 'chore: tidy',
    }),
    '14 天前有提交，近 30 天累计 1 次提交；最新动态：「chore: tidy」。',
  );

  assert.equal(
    summary({
      daysSinceLastCommit: 15,
      commitsLast7d: 0,
      commitsLast30d: 0,
      lastCommitMessage: null,
    }),
    '已连续 15 天未提交（注意吃灰预警）；暂无提交动态。',
  );
});

test('搁置状态：0 天、正数天数与无提交记录', () => {
  assert.equal(
    summary({ status: 'paused', daysSinceLastCommit: 0, lastCommitMessage: 'chore: tidy' }),
    '已搁置，最近一次提交在今日；最新动态：「chore: tidy」。',
  );

  assert.equal(
    summary({ status: 'paused', daysSinceLastCommit: 19, lastCommitMessage: 'chore: tidy' }),
    '已搁置 19 天；最新动态：「chore: tidy」。',
  );

  assert.equal(
    summary({
      status: 'paused',
      daysSinceLastCommit: null,
      totalCommits: 0,
      lastCommitMessage: null,
      lastCommitDate: null,
    }),
    '项目已搁置，暂无提交记录；暂无提交动态。',
  );
});

test('已完结状态：有/无最后提交日期，且可与 Todo 片段组合', () => {
  assert.equal(
    summary({
      status: 'done',
      daysSinceLastCommit: 20,
      lastCommitDate: '2026-12-01',
      lastCommitMessage: 'release: v1.0',
      todo: { completed: 4, total: 4, progress: 100 },
    }),
    '项目已完结，最后更新于 2026-12-01，清单任务已全部完成 (4/4)；最新动态：「release: v1.0」。',
  );

  assert.equal(
    summary({
      status: 'done',
      daysSinceLastCommit: null,
      totalCommits: 0,
      lastCommitDate: null,
      lastCommitMessage: null,
    }),
    '项目已完结，暂无提交记录；暂无提交动态。',
  );
});

test('立项状态：累计提交数、尚无提交与待办', () => {
  assert.equal(
    summary({
      status: 'idea',
      daysSinceLastCommit: null,
      totalCommits: 0,
      lastCommitDate: null,
      lastCommitMessage: null,
      todo: { completed: 0, total: 3, progress: 0 },
    }),
    '处于立项/初始化阶段，尚无提交记录，共有 3 项待办尚未勾选；暂无提交动态。',
  );

  assert.equal(
    summary({
      status: 'idea',
      daysSinceLastCommit: 0,
      totalCommits: 2,
      lastCommitMessage: 'chore: tidy',
    }),
    '处于立项/初始化阶段，累计 2 次提交；最新动态：「chore: tidy」。',
  );
});

test('进行中但无提交记录 / 提交未知时的降级文案', () => {
  assert.equal(
    summary({
      daysSinceLastCommit: null,
      totalCommits: 0,
      lastCommitMessage: null,
      lastCommitDate: null,
    }),
    '尚无提交记录，等待首次提交；暂无提交动态。',
  );

  assert.equal(
    summary({
      daysSinceLastCommit: null,
      totalCommits: 0,
      lastCommitMessage: null,
      lastCommitDate: null,
      todo: { completed: 0, total: 2, progress: 0 },
    }),
    '尚无提交记录，等待首次提交，共有 2 项待办尚未勾选；暂无提交动态。',
  );

  assert.equal(
    summary({
      daysSinceLastCommit: null,
      totalCommits: 3,
      lastCommitMessage: null,
    }),
    '最近暂无提交记录，等待下一次更新；暂无提交动态。',
  );
});

test('Todo 进度片段：100% / 70% / 部分完成 / 0% / 空清单', () => {
  const commit = 'chore: tidy';

  assert.equal(
    summary({ lastCommitMessage: commit, todo: { completed: 4, total: 4, progress: 100 } }),
    '今日刚有更新，清单任务已全部完成 (4/4)；最新动态：「chore: tidy」。',
  );

  assert.equal(
    summary({ lastCommitMessage: commit, todo: { completed: 7, total: 10, progress: 70 } }),
    '今日刚有更新，Todo 进度已达 70% (7/10)，接近收尾；最新动态：「chore: tidy」。',
  );

  assert.equal(
    summary({ lastCommitMessage: commit, todo: { completed: 1, total: 2, progress: 50 } }),
    '今日刚有更新，Todo 已完成 1/2 (50%)；最新动态：「chore: tidy」。',
  );

  // 四舍五入后 progress 为 0，但确实完成了 1 项，不应误报“尚未勾选”
  assert.equal(
    summary({ lastCommitMessage: commit, todo: { completed: 1, total: 1000, progress: 0 } }),
    '今日刚有更新，Todo 已完成 1/1000 (0%)；最新动态：「chore: tidy」。',
  );

  assert.equal(
    summary({ lastCommitMessage: commit, todo: { completed: 0, total: 4, progress: 0 } }),
    '今日刚有更新，共有 4 项待办尚未勾选；最新动态：「chore: tidy」。',
  );

  assert.equal(
    summary({ lastCommitMessage: commit, todo: { completed: 0, total: 0, progress: 0 } }),
    '今日刚有更新；最新动态：「chore: tidy」。',
  );

  // 未全部完成时即使百分比四舍五入到 100，也不能说“全部完成”
  assert.equal(
    summary({ lastCommitMessage: commit, todo: { completed: 999, total: 1000, progress: 100 } }),
    '今日刚有更新，Todo 进度已达 100% (999/1000)，接近收尾；最新动态：「chore: tidy」。',
  );
});

test('提交信息截断：折叠换行与空白，含省略号最多 30 字', () => {
  assert.equal(truncateCommitMessage('  feat:   line one\nline two\tend  '), 'feat: line one line two end');
  assert.equal(truncateCommitMessage('a'.repeat(40)), `${'a'.repeat(29)}…`);
  assert.equal(Array.from(truncateCommitMessage('a'.repeat(40)) ?? '').length, 30);
  assert.equal(truncateCommitMessage('a'.repeat(30)), 'a'.repeat(30));
  assert.equal(truncateCommitMessage('汉'.repeat(31)), `${'汉'.repeat(29)}…`);
  assert.equal(Array.from(truncateCommitMessage('🚀'.repeat(31)) ?? '').length, 30);
  assert.equal(truncateCommitMessage('🚀'.repeat(31)), `${'🚀'.repeat(29)}…`);
  assert.equal(truncateCommitMessage('   \n\t  '), null);
  assert.equal(truncateCommitMessage(null), null);
});

test('长提交信息在总结中被截断，且整句以中文句号收尾', () => {
  const result = summary({
    daysSinceLastCommit: 0,
    commitsLast7d: 1,
    lastCommitMessage: `feat: ${'很长的提交说明'.repeat(10)}`,
    todo: null,
  });

  assert.ok(result.endsWith('」。'));
  const message = result.match(/「(.+)」/)?.[1] ?? '';
  assert.equal(Array.from(message).length, 30);
  assert.ok(message.endsWith('…'));
});

test('相同输入始终得到相同输出（纯确定性）', () => {
  const input: SummaryInput = {
    ...base,
    lastCommitMessage: 'fix: deterministic',
    todo: { completed: 2, total: 5, progress: 40 },
  };
  assert.equal(buildSummary(input), buildSummary({ ...input }));
});
