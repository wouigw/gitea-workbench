import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTodoMarkdown, resolveTodo } from '../todo';

test('没有任何复选框时返回 null（TODO.md 与 README.md 均适用）', () => {
  assert.equal(parseTodoMarkdown(null, 'TODO.md'), null);
  assert.equal(parseTodoMarkdown('', 'README.md'), null);
  assert.equal(parseTodoMarkdown('# 计划\n\n- 普通列表项\n- 另一项\n', 'TODO.md'), null);
  assert.equal(parseTodoMarkdown('1. [ ] 有序列表不算\n+ [x] 加号也不算\n- [x]缺少空格\n- [] 缺少空格\n', 'TODO.md'), null);
});

test('识别 - / * 与 [ ] / [x] / [X]，统计完成数并保留原始文本', () => {
  const markdown = [
    '# 任务清单',
    '',
    '- [x] 完成 **README** 初稿',
    '* [X] 接入 `Gitea API`',
    '  - [ ] 子任务：处理分页',
    '- [ ] 编写 Dockerfile',
    '- 普通列表项不计入',
    '1. [x] 有序任务不计入',
  ].join('\n');

  const todo = parseTodoMarkdown(markdown, 'TODO.md');

  assert.ok(todo);
  assert.equal(todo.completed, 2);
  assert.equal(todo.total, 4);
  assert.equal(todo.progress, 50);
  assert.equal(todo.source, 'TODO.md');
  assert.deepEqual(todo.items, [
    { text: '完成 **README** 初稿', done: true },
    { text: '接入 `Gitea API`', done: true },
    { text: '子任务：处理分页', done: false },
    { text: '编写 Dockerfile', done: false },
  ]);
});

test('CRLF 换行不会把 \\r 带进任务文本', () => {
  const todo = parseTodoMarkdown('- [x] Windows 风格换行\r\n- [ ] 第二项\r\n', 'TODO.md');
  assert.ok(todo);
  assert.deepEqual(todo.items, [
    { text: 'Windows 风格换行', done: true },
    { text: '第二项', done: false },
  ]);
});

test('总任务数超过 20 时仍完整统计，但只保留前 20 条展示', () => {
  const lines = Array.from({ length: 25 }, (_, index) => `- [${index < 5 ? 'x' : ' '}] 任务 ${index + 1}`);
  const todo = parseTodoMarkdown(lines.join('\n'), 'TODO.md');

  assert.ok(todo);
  assert.equal(todo.total, 25);
  assert.equal(todo.completed, 5);
  assert.equal(todo.progress, 20);
  assert.equal(todo.items.length, 20);
  assert.equal(todo.items[0].text, '任务 1');
  assert.equal(todo.items[19].text, '任务 20');
});

test('进度计算与边界：0% / 四舍五入 / 99% 上限 / 100%', () => {
  const make = (total: number, completed: number) => {
    const lines = Array.from(
      { length: total },
      (_, index) => `- [${index < completed ? 'x' : ' '}] 任务 ${index + 1}`,
    );
    return parseTodoMarkdown(lines.join('\n'), 'TODO.md');
  };

  assert.equal(make(4, 0)?.progress, 0);
  assert.equal(make(3, 1)?.progress, 33);
  assert.equal(make(3, 2)?.progress, 67);
  assert.equal(make(8, 6)?.progress, 75);
  // 999/1000 四舍五入为 100，但未全部完成时封顶 99，避免误报
  assert.equal(make(1000, 999)?.progress, 99);
  assert.equal(make(4, 4)?.progress, 100);
});

test('resolveTodo：优先 TODO.md，没有任务时回退 README.md，都没有则 null', () => {
  const todoMd = '- [ ] TODO 里的任务';
  const readmeMd = '- [x] README 里的任务\n- [ ] 第二项';

  const fromTodo = resolveTodo(todoMd, readmeMd);
  assert.equal(fromTodo?.source, 'TODO.md');
  assert.equal(fromTodo?.total, 1);

  const fromReadme = resolveTodo('# 没有任务\n- 普通列表', readmeMd);
  assert.equal(fromReadme?.source, 'README.md');
  assert.equal(fromReadme?.completed, 1);
  assert.equal(fromReadme?.total, 2);

  assert.equal(resolveTodo(null, readmeMd)?.source, 'README.md');
  assert.equal(resolveTodo(null, null), null);
  assert.equal(resolveTodo('# TODO\n无复选框', '# README\n无复选框'), null);
});
