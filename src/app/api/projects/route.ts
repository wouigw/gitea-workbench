import { errorResponse, jsonNoStore } from '@/lib/http';
import { getProjectsForRequest } from '@/lib/projects-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  try {
    const instanceId = new URL(request.url).searchParams.get('instanceId');
    const payload = await getProjectsForRequest(instanceId);
    return jsonNoStore(payload);
  } catch (error) {
    return errorResponse(error);
  }
}
