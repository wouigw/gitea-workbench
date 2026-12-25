/**
 * 从 README Markdown 中提取第一个一级标题（H1）作为展示名。
 * 跳过围栏代码块（``` / ~~~）中的内容，避免把代码示例里的 `# 注释` 当成标题。
 * 找不到有效 H1 时返回 null，由调用方回退到真实仓库名。
 */
const ATX_H1 = /^#\s+(.+?)\s*$/;
const FENCE = /^\s*(`{3,}|~{3,})/;

export function extractReadmeTitle(markdown: string | null | undefined): string | null {
  if (!markdown) return null;

  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  let fenceMarker: string | null = null;

  for (const line of lines) {
    const fenceMatch = FENCE.exec(line);
    if (fenceMarker) {
      // 只有同类型、长度不小于开头的围栏才结束代码块
      if (fenceMatch && fenceMatch[1][0] === fenceMarker[0] && fenceMatch[1].length >= fenceMarker.length) {
        fenceMarker = null;
      }
      continue;
    }

    if (fenceMatch) {
      fenceMarker = fenceMatch[1];
      continue;
    }

    const match = ATX_H1.exec(line);
    if (!match) continue;

    // 去掉可选的闭合 # 序列与首尾空白
    const title = match[1].replace(/\s+#+\s*$/, '').trim();
    if (title) return title;
  }

  return null;
}
