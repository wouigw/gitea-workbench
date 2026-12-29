import { errorResponse, jsonNoStore } from '@/lib/http';
import { testConnection, type GiteaConfig } from '@/lib/gitea';
import { getPlatformAdapter, PLATFORM_LABELS } from '@/lib/platform';
import { normalizePlatform, resolveInstanceById } from '@/lib/settings';
import type { ApiErrorBody, TestConnectionResponse } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 只读测试平台连通性与令牌权限（GET /user），绝不落盘或修改远端 */
export async function POST(request: Request): Promise<Response> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonNoStore<ApiErrorBody>(
        { error: '请求体不是合法 JSON', code: 'BAD_REQUEST' },
        { status: 400 },
      );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonNoStore<ApiErrorBody>(
        { error: '请求体格式错误', code: 'BAD_REQUEST' },
        { status: 400 },
      );
    }

    const record = body as {
      instanceId?: unknown;
      platform?: unknown;
      baseUrl?: unknown;
      token?: unknown;
    };

    const platform = normalizePlatform(record.platform);
    const adapter = getPlatformAdapter(platform);
    const rawUrl = typeof record.baseUrl === 'string' ? record.baseUrl.trim() : '';
    if (!rawUrl) {
      return jsonNoStore<ApiErrorBody>(
        { error: '请先填写实例地址', code: 'BAD_REQUEST' },
        { status: 400 },
      );
    }

    let baseUrl: string;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('protocol');
      }
      baseUrl = adapter.normalizeBaseUrl(rawUrl);
    } catch {
      return jsonNoStore<ApiErrorBody>(
        { error: '实例地址格式无效，请填写 http:// 或 https:// 开头的地址', code: 'BAD_REQUEST' },
        { status: 400 },
      );
    }

    const instanceId =
      typeof record.instanceId === 'string' && record.instanceId.trim()
        ? record.instanceId.trim()
        : null;
    const existing = instanceId ? resolveInstanceById(instanceId) : null;
    const inputToken = typeof record.token === 'string' ? record.token.trim() : '';

    // 未输入新 token 时仅在地址未变更的情况下复用已保存令牌，防止误把旧令牌发往新域名
    let token = inputToken;
    if (!token && existing) {
      if (existing.baseUrl !== baseUrl || existing.platform !== platform) {
        return jsonNoStore<ApiErrorBody>(
          {
            error: '实例地址或平台已变更，请重新输入令牌后再测试连接',
            code: 'TOKEN_REQUIRED',
          },
          { status: 400 },
        );
      }
      token = existing.token;
    }

    if (!token) {
      return jsonNoStore<ApiErrorBody>(
        { error: '请先填写访问令牌', code: 'BAD_REQUEST' },
        { status: 400 },
      );
    }

    const config: GiteaConfig = {
      instanceId: existing?.id ?? 'test-connection',
      label: existing?.label ?? PLATFORM_LABELS[platform],
      platform,
      baseUrl,
      token,
      cacheTtlSeconds: 60,
      excludedRepos: [],
    };

    const user = await testConnection(config);
    return jsonNoStore<TestConnectionResponse>({
      ok: true,
      platform,
      baseUrl,
      username: user.username,
      displayName: user.displayName,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
