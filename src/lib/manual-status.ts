import fs from 'node:fs';
import path from 'node:path';
import { isProjectStatus } from './status';
import type { ProjectStatus } from './types';

interface ManualStatusCache {
  filePath: string;
  raw: string;
  data: Record<string, ProjectStatus>;
}

let cache: ManualStatusCache | null = null;

/** 手动状态持久化文件：与 settings.json 同目录，仅保存在工作台服务器 */
export function getManualStatusFilePath(): string {
  const dir = process.env.WORKBENCH_DATA_DIR?.trim() || path.join(process.cwd(), 'data');
  return path.join(dir, 'manual-status.json');
}

/** 按实例 + 仓库全名生成唯一键，大小写不敏感 */
export function manualStatusKey(instanceId: string, fullName: string): string {
  return `${instanceId.trim()}:${fullName.trim().toLowerCase()}`;
}

/** 读取全部手动状态；缓存原文以避免重复 JSON 解析并免疫同毫秒等长修改，文件不存在或损坏时回退为空对象，不抛错 */
export function readManualStatuses(): Record<string, ProjectStatus> {
  const filePath = getManualStatusFilePath();
  try {
    const text = fs.readFileSync(filePath, 'utf8');
    if (cache && cache.filePath === filePath && cache.raw === text) {
      return { ...cache.data };
    }
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      cache = { filePath, raw: text, data: {} };
      return {};
    }
    const result: Record<string, ProjectStatus> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (key && isProjectStatus(value)) result[key] = value;
    }
    cache = { filePath, raw: text, data: result };
    return { ...result };
  } catch {
    if (cache?.filePath === filePath) cache = null;
    return {};
  }
}

/** 查询某个仓库在工作台的手动状态；未标记返回 null */
export function getManualStatus(instanceId: string, fullName: string): ProjectStatus | null {
  return readManualStatuses()[manualStatusKey(instanceId, fullName)] ?? null;
}

/** 设置或清除（status 为 null）某个仓库的手动状态，原子落盘并返回最新映射 */
export function setManualStatus(
  instanceId: string,
  fullName: string,
  status: ProjectStatus | null,
): Record<string, ProjectStatus> {
  const current = readManualStatuses();
  const key = manualStatusKey(instanceId, fullName);
  if (status === null) delete current[key];
  else current[key] = status;

  const filePath = getManualStatusFilePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.tmp`;
  const serialized = `${JSON.stringify(current, null, 2)}\n`;
  fs.writeFileSync(tempPath, serialized, 'utf8');
  fs.renameSync(tempPath, filePath);

  cache = { filePath, raw: serialized, data: { ...current } };

  return current;
}
