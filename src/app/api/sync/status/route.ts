import { errorResponse, jsonNoStore } from '@/lib/http';
import { resolveInstances } from '@/lib/settings';
import { getInstanceSyncStatus } from '@/lib/workbench-service';
import type { SyncStatusPayload } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 查询所有平台的内存同步状态：不请求远端 Git 平台，适合设置页轮询 */
export async function GET(): Promise<Response> {
  try {
    const instances = resolveInstances();
    const payload: SyncStatusPayload = {
      syncStatus: instances.map((instance) => getInstanceSyncStatus(instance.id)),
      serverTime: new Date().toISOString(),
    };
    return jsonNoStore(payload);
  } catch (error) {
    return errorResponse(error);
  }
}
