import { configFromInstance } from './gitea';
import { readSettings, resolveInstances } from './settings';
import { forceSync, getInstanceSyncStatus } from './workbench-service';

const CHECK_INTERVAL_MS = 5_000;
const BUSY_RETRY_MS = 10_000;

interface SchedulerState {
  timer: NodeJS.Timeout | null;
  ticking: boolean;
  /** instanceId -> 下次计划同步的时间戳（ms） */
  nextDueByInstance: Map<string, number>;
}

const globalForAutoSync = globalThis as typeof globalThis & {
  __giteaWorkbenchAutoSync?: SchedulerState;
};

export function computeNextDueMs(nowMs: number, intervalSeconds: number): number {
  return nowMs + Math.max(0, intervalSeconds) * 1000;
}

export function isAutoSyncDue(nextDueMs: number | undefined, nowMs: number): boolean {
  return nextDueMs === undefined || nowMs >= nextDueMs;
}

function getSchedulerState(): SchedulerState {
  if (!globalForAutoSync.__giteaWorkbenchAutoSync) {
    globalForAutoSync.__giteaWorkbenchAutoSync = {
      timer: null,
      ticking: false,
      nextDueByInstance: new Map(),
    };
  }
  return globalForAutoSync.__giteaWorkbenchAutoSync;
}

/** 单轮调度检查：仅对到期且空闲的实例发起后台同步，永不阻塞 HTTP 请求 */
export async function runAutoSyncTick(): Promise<void> {
  const state = getSchedulerState();
  if (state.ticking) return;
  state.ticking = true;

  try {
    const intervalSeconds = readSettings().autoRefreshSeconds;
    const instances = resolveInstances();
    const activeIds = new Set(instances.map((item) => item.id));

    for (const key of Array.from(state.nextDueByInstance.keys())) {
      if (!activeIds.has(key)) state.nextDueByInstance.delete(key);
    }

    const nowMs = Date.now();
    if (intervalSeconds <= 0) {
      // 关闭自动同步时清空到期表，重新开启后按新周期重新计时
      state.nextDueByInstance.clear();
      return;
    }

    for (const instance of instances) {
      const dueMs = state.nextDueByInstance.get(instance.id);
      if (!isAutoSyncDue(dueMs, nowMs)) continue;

      if (getInstanceSyncStatus(instance.id).syncing) {
        state.nextDueByInstance.set(instance.id, nowMs + BUSY_RETRY_MS);
        continue;
      }

      state.nextDueByInstance.set(instance.id, computeNextDueMs(nowMs, intervalSeconds));
      void forceSync(configFromInstance(instance)).catch(() => {
        // 同步失败已由 getInstanceSyncStatus().lastError 记录，下一轮按计划重试
      });
    }
  } catch {
    // 读取设置或实例异常不中断定时器，下一轮继续尝试
  } finally {
    state.ticking = false;
  }
}

/** 启动服务端全局自动同步定时器（单例，可在进程启动或任意 API 请求中懒加载调用） */
export function ensureAutoSyncScheduler(): void {
  const state = getSchedulerState();
  if (state.timer) return;

  state.timer = setInterval(() => {
    void runAutoSyncTick();
  }, CHECK_INTERVAL_MS);
  state.timer.unref?.();

  // 启动后尽快在后台做一次检查，补齐内存缓存，不阻塞任何请求
  const kickoff = setTimeout(() => {
    void runAutoSyncTick();
  }, 300);
  kickoff.unref?.();
}

/** 设置保存后调用：重置排期并在后台立即按新配置同步一轮，不阻塞保存接口返回 */
export function notifyAutoSyncSettingsChanged(): void {
  const state = getSchedulerState();
  state.nextDueByInstance.clear();
  ensureAutoSyncScheduler();

  const timer = setTimeout(() => {
    void runAutoSyncTick();
  }, 300);
  timer.unref?.();
}
