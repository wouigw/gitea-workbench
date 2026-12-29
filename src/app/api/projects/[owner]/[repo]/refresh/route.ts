import { errorResponse, jsonNoStore } from '@/lib/http';
import { configFromInstance } from '@/lib/gitea';
import { resolveInstanceById, resolveInstanceOrDefault } from '@/lib/settings';
import type { ApiErrorBody, ProjectRefreshResponse } from '@/lib/types';
import { refreshSingleProject } from '@/lib/workbench-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ owner: string; repo: string }>;
}

/** 单仓库只读强制刷新：更新该仓库详情与内存缓存，不影响其他仓库 */
export async function POST(request: Request, context: RouteContext): Promise<Response> {
  try {
    const { owner, repo } = await context.params;
    if (!owner?.trim() || !repo?.trim()) {
      return jsonNoStore<ApiErrorBody>(
        { error: '缺少仓库路径参数', code: 'BAD_REQUEST' },
        { status: 400 },
      );
    }

    let bodyInstanceId: string | null = null;
    const queryInstanceId = new URL(request.url).searchParams.get('instanceId')?.trim() || null;
    if (!queryInstanceId) {
      try {
        const body = (await request.json()) as { instanceId?: unknown };
        if (typeof body?.instanceId === 'string' && body.instanceId.trim()) {
          bodyInstanceId = body.instanceId.trim();
        }
      } catch {
        // 允许空请求体
      }
    }

    const explicitInstanceId = queryInstanceId ?? bodyInstanceId;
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

    const project = await refreshSingleProject(configFromInstance(instance), owner, repo);
    return jsonNoStore<ProjectRefreshResponse>({ project });
  } catch (error) {
    return errorResponse(error);
  }
}
