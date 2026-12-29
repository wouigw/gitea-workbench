import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { errorResponse } from '@/lib/http';
import { getProjectsForRequest } from '@/lib/projects-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function computeWeakEtag(serialized: string): string {
  const hash = createHash('sha1').update(serialized).digest('base64url').slice(0, 16);
  return `W/"${hash}"`;
}

function matchesIfNoneMatch(header: string | null, etag: string): boolean {
  if (!header) return false;
  return header
    .split(',')
    .map((part) => part.trim())
    .some((candidate) => candidate === '*' || candidate === etag);
}

export async function GET(request: Request): Promise<Response> {
  try {
    const instanceId = new URL(request.url).searchParams.get('instanceId');
    const payload = await getProjectsForRequest(instanceId);
    const body = JSON.stringify(payload);
    const etag = computeWeakEtag(body);

    const headers = {
      ETag: etag,
      'Cache-Control': 'private, no-cache',
    };

    if (matchesIfNoneMatch(request.headers.get('if-none-match'), etag)) {
      return new NextResponse(null, { status: 304, headers });
    }

    return new NextResponse(body, {
      status: 200,
      headers: {
        ...headers,
        'Content-Type': 'application/json; charset=utf-8',
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
