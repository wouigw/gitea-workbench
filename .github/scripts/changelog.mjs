import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const args = process.argv.slice(2);
let tag = null;
let outFile = null;
let updateFile = false;
let extractMode = false;

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--out') {
    outFile = args[++i] ?? null;
    continue;
  }
  if (arg === '--update-file') {
    updateFile = true;
    continue;
  }
  if (arg === '--extract') {
    extractMode = true;
    continue;
  }
  if (!arg.startsWith('--') && !tag) tag = arg;
}

if (!tag) {
  console.error('用法: node changelog.mjs <tag> [--out <file>] [--update-file] [--extract]');
  process.exit(1);
}

function git(...gitArgs) {
  return execFileSync('git', gitArgs, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

function tagExists(name) {
  try {
    git('rev-parse', '--verify', `refs/tags/${name}`);
    return true;
  } catch {
    return false;
  }
}

function stripHeading(section) {
  return `${section.replace(/^## .*\n+/, '').trim()}\n`;
}

function readSectionFromChangelog(targetTag) {
  if (!fs.existsSync('CHANGELOG.md')) return null;
  const content = fs.readFileSync('CHANGELOG.md', 'utf8');
  const matches = [...content.matchAll(/^## .*$/gm)];
  for (let i = 0; i < matches.length; i += 1) {
    const start = matches[i].index;
    const end = matches[i + 1]?.index ?? content.length;
    const section = content.slice(start, end).trim();
    if (section.startsWith(`## ${targetTag} `) || section === `## ${targetTag}`) {
      return section;
    }
  }
  return null;
}

// 从 CHANGELOG.md 提取指定版本作为 Release 正文（发版前已写入根目录 CHANGELOG）
if (extractMode) {
  const section = readSectionFromChangelog(tag);
  if (!section) {
    console.error(`CHANGELOG.md 中未找到 ${tag} 的更新记录`);
    process.exit(2);
  }
  const body = stripHeading(section);
  if (outFile) fs.writeFileSync(outFile, body, 'utf8');
  else process.stdout.write(body);
  process.exit(0);
}

function findPreviousTag(reference) {
  try {
    return git('describe', '--tags', '--abbrev=0', reference);
  } catch {
    return null;
  }
}

const GROUPS = [
  { id: 'feat', title: '✨ 新功能', types: ['feat'] },
  { id: 'fix', title: '🐛 问题修复', types: ['fix'] },
  { id: 'perf', title: '⚡ 性能优化', types: ['perf'] },
  { id: 'refactor', title: '♻️ 重构', types: ['refactor'] },
  { id: 'docs', title: '📝 文档', types: ['docs'] },
  { id: 'test', title: '✅ 测试', types: ['test'] },
  { id: 'style', title: '💄 样式', types: ['style'] },
  { id: 'ci', title: '🔧 构建与维护', types: ['ci', 'build', 'chore'] },
  { id: 'revert', title: '⏪ 回滚', types: ['revert'] },
  { id: 'other', title: '📦 其他', types: [] },
];

function categorize(subject) {
  const match = /^([a-zA-Z]+)(\([^)]*\))?!?:\s*(.+)$/.exec(subject.trim());
  if (!match) return { id: 'other', text: subject.trim() };
  const type = match[1].toLowerCase();
  const group = GROUPS.find((item) => item.types.includes(type));
  return { id: group ? group.id : 'other', text: match[3].trim() };
}

// 标签已存在时统计 上一标签..该标签；发版前标签尚未创建时统计 上一标签..HEAD
const exists = tagExists(tag);
const endRef = exists ? tag : 'HEAD';
const previousTag = exists ? findPreviousTag(`${tag}^`) : findPreviousTag('HEAD');
const range = previousTag ? `${previousTag}..${endRef}` : endRef;

let rawLog = '';
try {
  rawLog = git(
    'log',
    '--no-merges',
    '--pretty=format:%h%x1f%s%x1f%an%x1f%ad',
    '--date=short',
    range,
  );
} catch {
  rawLog = '';
}

const commits = rawLog
  ? rawLog
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [hash, subject, author, date] = line.split('\x1f');
        return { hash, subject, author, date };
      })
  : [];

const todayShanghai = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());

const date = (() => {
  if (exists) {
    try {
      const tagDate = git('log', '-1', '--format=%ad', '--date=short', tag);
      if (tagDate) return tagDate;
    } catch {
      // 回退到今天
    }
  }
  return todayShanghai();
})();

const grouped = new Map();
for (const commit of commits) {
  const { id, text } = categorize(commit.subject);
  const list = grouped.get(id) ?? [];
  list.push({ ...commit, text });
  grouped.set(id, list);
}

let body = '';
for (const group of GROUPS) {
  const items = grouped.get(group.id);
  if (!items || items.length === 0) continue;
  body += `### ${group.title}\n\n`;
  for (const item of items) {
    body += `- ${item.text}（${item.hash}）\n`;
  }
  body += '\n';
}
if (!body) body = '- 无提交记录\n\n';
if (previousTag) {
  const repo = process.env.GITHUB_REPOSITORY || 'wouigw/gitea-workbench';
  const compareUrl = `https://github.com/${repo}/compare/${previousTag}...${tag}`;
  body += `**完整变更**：[${previousTag}...${tag}](${compareUrl})\n`;
}

const section = `## ${tag} (${date})\n\n${body}`;

if (outFile) {
  fs.writeFileSync(outFile, body, 'utf8');
}

if (updateFile) {
  const defaultHeader = '# 更新日志\n\n本项目遵循 [语义化版本](https://semver.org/lang/zh-CN/)，版本变更记录如下。\n\n';
  const existing = fs.existsSync('CHANGELOG.md') ? fs.readFileSync('CHANGELOG.md', 'utf8') : defaultHeader;
  const sectionStart = existing.search(/^## /m);
  const header = sectionStart === -1 ? existing.replace(/\n*$/, '\n\n') : existing.slice(0, sectionStart);
  const rest = sectionStart === -1 ? '' : existing.slice(sectionStart);

  const sections = [];
  const matches = [...rest.matchAll(/^## .*$/gm)];
  for (let i = 0; i < matches.length; i += 1) {
    const start = matches[i].index;
    const end = matches[i + 1]?.index ?? rest.length;
    sections.push(rest.slice(start, end).trim());
  }

  const filtered = sections.filter((item) => !item.startsWith(`## ${tag} `));
  const next = `${header}${section}\n${filtered.join('\n\n')}${filtered.length > 0 ? '\n' : ''}`;
  fs.writeFileSync('CHANGELOG.md', next, 'utf8');
}
