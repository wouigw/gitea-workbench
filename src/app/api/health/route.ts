import { jsonNoStore } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  return jsonNoStore({ status: 'ok', time: new Date().toISOString() });
}
