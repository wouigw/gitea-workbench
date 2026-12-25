'use client';

import { CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

const TONE_STYLES: Record<ToastTone, { icon: string; ring: string }> = {
  success: { icon: 'text-accent', ring: 'border-accent/25' },
  error: { icon: 'text-danger', ring: 'border-danger/30' },
  info: { icon: 'text-info', ring: 'border-info/25' },
};

const TONE_ICON = {
  success: CircleCheck,
  error: TriangleAlert,
  info: Info,
} as const;

export function Toaster({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex flex-col items-center gap-2 p-4 sm:inset-x-auto sm:right-0 sm:items-end sm:p-6"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => {
        const Icon = TONE_ICON[toast.tone];
        const tone = TONE_STYLES[toast.tone];

        return (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex w-full max-w-sm animate-toast-in items-start gap-2.5 rounded-xl border bg-surface px-3.5 py-3 shadow-[0_18px_50px_-16px_rgb(0_0_0/0.55)]',
              tone.ring,
            )}
          >
            <Icon
              className={cn('mt-0.5 h-4 w-4 shrink-0', tone.icon)}
              strokeWidth={2}
              aria-hidden
            />
            <p className="flex-1 break-words text-[12.5px] leading-5 text-text">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="关闭提示"
              className="-mr-1 -mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-surface-3 hover:text-text"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
