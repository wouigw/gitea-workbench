import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractReadmeTitle } from '../readme-title';

test('提取首个 H1 大标题', () => {
  assert.equal(extractReadmeTitle('# Gitea Workbench\n\n一些说明'), 'Gitea Workbench');
  assert.equal(extractReadmeTitle('#  带空格的标题  \n正文'), '带空格的标题');
});

test('支持闭合 # 序列与 CRLF 换行', () => {
  assert.equal(extractReadmeTitle('# 标题 ##\r\n\r\n正文'), '标题');
  assert.equal(extractReadmeTitle('# 标题 #\n'), '标题');
});

test('跳过围栏代码块中的 # 注释，取代码块外的首个 H1', () => {
  const md = [
    '```bash',
    '# 这不是标题，只是注释',
    'echo hello',
    '```',
    '',
    '## 二级标题',
    '',
    '# 真正的大标题',
    '',
    '# 第二个大标题',
  ].join('\n');
  assert.equal(extractReadmeTitle(md), '真正的大标题');
});

test('支持 ~~~ 围栏代码块', () => {
  const md = ['~~~python', '# comment', '~~~', '# 大标题'].join('\n');
  assert.equal(extractReadmeTitle(md), '大标题');
});

test('没有 H1、只有 H2、空标题或空输入时返回 null', () => {
  assert.equal(extractReadmeTitle(null), null);
  assert.equal(extractReadmeTitle(undefined), null);
  assert.equal(extractReadmeTitle(''), null);
  assert.equal(extractReadmeTitle('## 只有二级标题'), null);
  assert.equal(extractReadmeTitle('#   \n正文'), null);
  assert.equal(extractReadmeTitle('普通文本\n#带空格缺失'), null);
});
