import { errorResponse, jsonNoStore } from '@/lib/http';
import { configFromInstance } from '@/lib/gitea';
import { resolveInstanceById, resolveInstanceOrDefault } from '@/lib/settings';
import { isProjectStatus } from '@/lib/status';
import type { ApiErrorBody, ProjectStatus, StatusUpdateResponse } from '@/lib/types';
import { updateProjectStatus } from '@/lib/workbench-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ owner: string; repo: string }>;
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  try {
    const { owner, repo } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonNoStore<ApiErrorBody>(
        { error: '请求体不是合法的 JSON', code: 'BAD_REQUEST' },
        { status: 400 },
      );
    }

    if (!body || typeof body !== 'object' || !('status' in body)) {
      return jsonNoStore<ApiErrorBody>(
        {
          error: '缺少 status 字段',
          detail: 'status 只能是 idea / active / paused / done，或 null（恢复自动识别）。',
          code: 'BAD_REQUEST',
        },
        { status: 400 },
      );
    }

    const rawStatus = (body as { status?: unknown }).status;
    let target: ProjectStatus | null;

    if (rawStatus === null) {
      target = null;
    } else if (isProjectStatus(rawStatus)) {
      target = rawStatus;
    } else {
      return jsonNoStore<ApiErrorBody>(
        {
          error: '无效的项目状态',
          detail: 'status 只能是 idea / active / paused / done，或 null（恢复自动识别）。',
          code: 'INVALID_STATUS',
        },
        { status: 400 },
      );
    }

    if (!owner?.trim() || !repo?.trim()) {
      return jsonNoStore<ApiErrorBody>(
        { error: '缺少仓库路径参数', code: 'BAD_REQUEST' },
        { status: 400 },
      );
    }

    const rawInstanceId = (body as { instanceId?: unknown }).instanceId;
    const explicitInstanceId =
      typeof rawInstanceId === 'string' && rawInstanceId.trim() ? rawInstanceId.trim() : null;
    const instance = explicitInstanceId
      ? resolveInstanceById(explicitInstanceId)
      : resolveInstanceOrDefault(null);
    if (!instance) {
      return jsonNoStore<ApiErrorBody>(
        explicitInstanceId
          ? { error: '指定的平台实例不存在', code: 'INSTANCE_NOT_FOUND' }
          : { error: '尚未配置任何 Gitea/GitHub 实例', code: 'NOT_CONFIGURED' },
        { status: explicitInstanceId ? 404 : 503 },
      );
    }

    const project = await updateProjectStatus(configFromInstance(instance), owner, repo, target);
    return jsonNoStore<StatusUpdateResponse>({ project });
  } catch (error) {
    return errorResponse(error);
  }
}
