import { errorResponse, jsonNoStore } from '@/lib/http';
import { forceSyncForRequest } from '@/lib/projects-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  try {
    const instanceId = new URL(request.url).searchParams.get('instanceId');
    const payload = await forceSyncForRequest(instanceId);
    return jsonNoStore(payload);
  } catch (error) {
    return errorResponse(error);
  }
}
