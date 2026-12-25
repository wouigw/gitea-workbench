import { errorResponse, jsonNoStore } from '@/lib/http';
import { getProjects } from '@/lib/workbench-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    const payload = await getProjects();
    return jsonNoStore(payload);
  } catch (error) {
    return errorResponse(error);
  }
}
