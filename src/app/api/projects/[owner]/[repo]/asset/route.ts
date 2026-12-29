import { NextResponse } from 'next/server';
import { errorResponse, jsonNoStore } from '@/lib/http';
import { configFromInstance, getRawFileBytes } from '@/lib/gitea';
import { resolveInstanceById } from '@/lib/settings';
import type { ApiErrorBody } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ owner: string; repo: string }>;
}

/** 校验仓库相对资源路径，禁止路径穿越、协议头或控制字符 */
function sanitizeAssetPath(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (trimmed.startsWith('/') || trimmed.includes('\\')) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;

  const segments = trimmed.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) return null;
  return segments.join('/');
}

/** 只读代理私有/公有仓库 README 中的相对图片资源，避免浏览器缺 Token 裂图 */
export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    const { owner, repo } = await context.params;
    const params = new URL(request.url).searchParams;
    const instanceId = params.get('instanceId')?.trim() || null;
    const ref = params.get('ref')?.trim() || null;
    const assetPath = sanitizeAssetPath(params.get('path'));

    if (!owner?.trim() || !repo?.trim() || !instanceId || !assetPath) {
      return jsonNoStore<ApiErrorBody>(
        { error: '图片资源参数无效', code: 'BAD_REQUEST' },
        { status: 400 },
      );
    }

    const instance = resolveInstanceById(instanceId);
    if (!instance) {
      return jsonNoStore<ApiErrorBody>(
        { error: '指定的平台实例不存在', code: 'INSTANCE_NOT_FOUND' },
        { status: 404 },
      );
    }

    const file = await getRawFileBytes(configFromInstance(instance), owner, repo, assetPath, ref);
    if (!file) {
      return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }

    return new NextResponse(new Uint8Array(file.data), {
      status: 200,
      headers: {
        'Content-Type': file.contentType,
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
