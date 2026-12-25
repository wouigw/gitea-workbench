import { NextResponse } from 'next/server';
import { ConfigError, GiteaError } from './gitea';
import type { ApiErrorBody } from './types';

export function jsonNoStore<T>(body: T, init: { status?: number } = {}): NextResponse<T> {
  return NextResponse.json(body, {
    status: init.status ?? 200,
    headers: {
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}

export function errorResponse(error: unknown): NextResponse<ApiErrorBody> {
  if (error instanceof ConfigError) {
    return jsonNoStore<ApiErrorBody>(
      {
        error: '服务尚未配置',
        detail: error.message,
        code: 'NOT_CONFIGURED',
      },
      { status: 503 },
    );
  }

  if (error instanceof GiteaError) {
    if (error.code === 'GITEA_AUTH' || error.status === 401 || error.status === 403) {
      return jsonNoStore<ApiErrorBody>(
        {
          error: 'Gitea 鉴权失败',
          detail: '请检查 GITEA_TOKEN 是否有效，并确认令牌具备 repository 读写权限。',
          code: 'GITEA_AUTH',
        },
        { status: 502 },
      );
    }

    if (error.code === 'GITEA_NETWORK') {
      return jsonNoStore<ApiErrorBody>(
        {
          error: '无法连接 Gitea 实例',
          detail: `${error.detail ? `${error.detail}。` : ''}请确认 GITEA_URL 正确，且当前运行环境能够访问该地址。`,
          code: 'GITEA_NETWORK',
        },
        { status: 502 },
      );
    }

    if (error.code === 'GITEA_TIMEOUT') {
      return jsonNoStore<ApiErrorBody>(
        {
          error: 'Gitea 响应超时',
          detail: '请检查 Gitea 服务状态或网络连通性后重试。',
          code: 'GITEA_TIMEOUT',
        },
        { status: 504 },
      );
    }

    if (error.status === 404) {
      return jsonNoStore<ApiErrorBody>(
        {
          error: 'Gitea 资源不存在',
          detail:
            '请确认仓库仍然存在，并检查 GITEA_URL 是否填写为实例根地址（例如 http://gitea.example.com，不要包含 /用户名）。',
          code: 'GITEA_NOT_FOUND',
        },
        { status: 404 },
      );
    }

    if (error.status === 400 || error.status === 422) {
      return jsonNoStore<ApiErrorBody>(
        {
          error: 'Gitea 拒绝了请求',
          detail: error.message,
          code: 'GITEA_REJECTED',
        },
        { status: 400 },
      );
    }

    return jsonNoStore<ApiErrorBody>(
      {
        error: 'Gitea 请求失败',
        detail: error.message,
        code: 'GITEA_ERROR',
      },
      { status: 502 },
    );
  }

  console.error('[gitea-workbench] 未预期的服务端错误:', error);
  return jsonNoStore<ApiErrorBody>(
    {
      error: '服务器内部错误',
      detail: process.env.NODE_ENV === 'development' && error instanceof Error ? error.message : undefined,
      code: 'INTERNAL_ERROR',
    },
    { status: 500 },
  );
}
