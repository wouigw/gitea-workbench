export const DISPLAY_TIME_ZONE = 'Asia/Shanghai';

export const DAY_MS = 24 * 60 * 60 * 1000;

export function parseTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

/** 向下取整的已过去天数；无效时间返回 null，未来时间按 0 处理 */
export function elapsedDays(value: string | null | undefined, nowMs: number = Date.now()): number | null {
  const timestamp = parseTimestamp(value);
  if (timestamp === null) return null;
  return Math.max(0, Math.floor((nowMs - timestamp) / DAY_MS));
}

function dateParts(iso: string, options: Intl.DateTimeFormatOptions): Record<string, string> | null {
  const timestamp = parseTimestamp(iso);
  if (timestamp === null) return null;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: DISPLAY_TIME_ZONE,
    hourCycle: 'h23',
    ...options,
  }).formatToParts(new Date(timestamp));
  const result: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') result[part.type] = part.value;
  }
  return result;
}

/** 以 Asia/Shanghai 输出 YYYY-MM-DD，用于“最后更新于”等确定性文案 */
export function formatDateKey(iso: string | null | undefined): string {
  if (!iso) return '';
  const parts = dateParts(iso, { year: 'numeric', month: '2-digit', day: '2-digit' });
  if (!parts) return '';
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** 以 Asia/Shanghai 输出 YYYY-MM-DD HH:mm */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const parts = dateParts(iso, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  if (!parts) return '';
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

/** 以 Asia/Shanghai 输出 HH:mm:ss */
export function formatClock(iso: string | null | undefined): string {
  if (!iso) return '';
  const parts = dateParts(iso, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  if (!parts) return '';
  return `${parts.hour}:${parts.minute}:${parts.second}`;
}

/** 相对时间：刚刚 / N 分钟前 / N 小时前 / N 天前 / N 个月前 / N 年前 */
export function formatRelativeTime(iso: string | null | undefined, nowMs: number = Date.now()): string {
  const timestamp = parseTimestamp(iso);
  if (timestamp === null) return '—';
  const diff = Math.max(0, nowMs - timestamp);
  const minute = 60_000;
  const hour = 60 * minute;
  if (diff < minute) return '刚刚';
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < DAY_MS) return `${Math.floor(diff / hour)} 小时前`;
  const days = Math.floor(diff / DAY_MS);
  if (days < 30) return `${days} 天前`;
  if (days < 365) return `${Math.floor(days / 30)} 个月前`;
  return `${Math.floor(days / 365)} 年前`;
}
