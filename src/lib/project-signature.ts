import type { Project } from './types';

/**
 * 计算项目列表内容指纹（FNV-1a 32-bit）。
 * 仅对 projects 内容序列化，不包含外层 syncedAt / cache / syncing 元数据，
 * 因此只有仓库数据真正发生变化时指纹才会改变。
 */
export function computeProjectsSignature(projects: readonly Project[]): string {
  const text = JSON.stringify(projects);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
