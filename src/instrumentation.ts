export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { ensureAutoSyncScheduler } = await import('./lib/auto-sync');
    ensureAutoSyncScheduler();
  }
}
