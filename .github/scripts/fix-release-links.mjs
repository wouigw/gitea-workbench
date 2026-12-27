// 把历史 Release 正文里不可点击的 `a...b` 完整变更文本修复为可点击的 compare 链接
const repo = process.env.GITHUB_REPOSITORY || 'wouigw/gitea-workbench';
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
if (!token) {
  console.error('缺少 GH_TOKEN / GITHUB_TOKEN');
  process.exit(1);
}

const api = `https://api.github.com/repos/${repo}/releases`;
const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
};

const response = await fetch(`${api}?per_page=100`, { headers });
if (!response.ok) {
  console.error(`读取 Releases 失败: ${response.status} ${await response.text()}`);
  process.exit(1);
}
const releases = await response.json();

const pattern = /\*\*完整变更\*\*：`([^`]+\.\.\.[^`]+)`/g;
let fixed = 0;
for (const release of releases) {
  const body = release.body || '';
  if (!pattern.test(body)) continue;
  pattern.lastIndex = 0;
  const nextBody = body.replace(pattern, (_match, range) => {
    const url = `https://github.com/${repo}/compare/${range}`;
    return `**完整变更**：[${range}](${url})`;
  });
  if (nextBody === body) continue;
  const update = await fetch(`${api}/${release.id}`, {
    method: 'PATCH',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: nextBody }),
  });
  if (!update.ok) {
    console.error(`更新 ${release.tag_name} 失败: ${update.status} ${await update.text()}`);
    continue;
  }
  console.log(`已修复 ${release.tag_name} 的完整变更链接`);
  fixed += 1;
}
console.log(`共修复 ${fixed} 个 Release`);
