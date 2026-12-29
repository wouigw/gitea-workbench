import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigError, GiteaError } from '../gitea';
import { errorResponse } from '../http';

test('errorResponse：多平台错误文案携带实例名称且不硬编码 GITEA_URL', async () => {
  const networkRes = errorResponse(
    new GiteaError('无法连接 GitHub「我的 GitHub」', {
      code: 'GITEA_NETWORK',
      detail: 'fetch failed',
      instanceLabel: '我的 GitHub',
      platform: 'github',
    }),
  );
  assert.equal(networkRes.status, 502);
  const networkBody = (await networkRes.json()) as { error: string; detail?: string; code?: string };
  assert.equal(networkBody.error, '无法连接「我的 GitHub」');
  assert.equal(networkBody.code, 'GITEA_NETWORK');
  assert.equal(networkBody.detail?.includes('GITEA_URL'), false);

  const timeoutRes = errorResponse(
    new GiteaError('请求超时', {
      code: 'GITEA_TIMEOUT',
      instanceLabel: '家庭 NAS',
      platform: 'gitea',
    }),
  );
  assert.equal(timeoutRes.status, 504);
  const timeoutBody = (await timeoutRes.json()) as { error: string; code?: string };
  assert.equal(timeoutBody.error, '「家庭 NAS」响应超时');
  assert.equal(timeoutBody.code, 'GITEA_TIMEOUT');

  const notFoundRes = errorResponse(
    new GiteaError('Not Found', {
      status: 404,
      code: 'GITEA_NOT_FOUND',
      instanceLabel: 'GitHub',
      platform: 'github',
    }),
  );
  assert.equal(notFoundRes.status, 404);
  const notFoundBody = (await notFoundRes.json()) as { error: string; code?: string };
  assert.equal(notFoundBody.error, '「GitHub」资源不存在');
  assert.equal(notFoundBody.code, 'GITEA_NOT_FOUND');
});

test('errorResponse：未提供实例名时回退通用平台提示，ConfigError 返回 503', async () => {
  const authRes = errorResponse(new GiteaError('Unauthorized', { status: 401, code: 'GITEA_AUTH' }));
  assert.equal(authRes.status, 502);
  const authBody = (await authRes.json()) as { error: string; code?: string };
  assert.equal(authBody.error, '平台实例鉴权失败');

  const configRes = errorResponse(new ConfigError('缺少配置'));
  assert.equal(configRes.status, 503);
  const configBody = (await configRes.json()) as { code?: string };
  assert.equal(configBody.code, 'NOT_CONFIGURED');
});
