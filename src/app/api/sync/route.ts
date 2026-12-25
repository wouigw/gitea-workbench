import { errorResponse, jsonNoStore } from '@/lib/http';
import { forceSync } from '@/lib/workbench-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(): Promise<Response> {
  try {
    const payload = await forceSync();
    return jsonNoStore(payload);
  } catch (error) {
    return errorResponse(error);
  }
}
