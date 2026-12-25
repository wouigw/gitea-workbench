/** 并发上限：同时最多处理 5 个仓库，且最多 5 个 Gitea 辅助请求在途 */
export const REPO_CONCURRENCY = 5;

/**
 * 异步信号量：超过并发上限的调用排队等待，
 * 释放名额时直接把槽位“移交”给下一个等待者，保证 active 永不超过 max。
 */
export function createLimiter(maxConcurrency: number): <T>(task: () => Promise<T>) => Promise<T> {
  const max = Math.max(1, Math.floor(maxConcurrency));
  let active = 0;
  const queue: Array<() => void> = [];

  async function acquire(): Promise<void> {
    if (active < max) {
      active += 1;
      return;
    }
    await new Promise<void>((resolve) => queue.push(resolve));
  }

  function release(): void {
    const next = queue.shift();
    if (next) next();
    else active -= 1;
  }

  return async function limit<T>(task: () => Promise<T>): Promise<T> {
    await acquire();
    try {
      return await task();
    } finally {
      release();
    }
  };
}

/** 保持顺序的并发 map：同时最多运行 maxConcurrency 个 worker */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  maxConcurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];

  const results = new Array<R>(items.length);
  let cursor = 0;

  async function run(): Promise<void> {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  }

  const workerCount = Math.min(Math.max(1, Math.floor(maxConcurrency)), items.length);
  await Promise.all(Array.from({ length: workerCount }, () => run()));
  return results;
}
