import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  getManualStatus,
  getManualStatusFilePath,
  manualStatusKey,
  readManualStatuses,
  setManualStatus,
} from '../manual-status';

function withTempDataDir(run: (dir: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-manual-status-'));
  const prev = process.env.WORKBENCH_DATA_DIR;
  process.env.WORKBENCH_DATA_DIR = dir;
  try {
    run(dir);
  } finally {
    if (prev === undefined) delete process.env.WORKBENCH_DATA_DIR;
    else process.env.WORKBENCH_DATA_DIR = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('manualStatusKey：按实例与仓库全名生成大小写不敏感的唯一键', () => {
  assert.equal(manualStatusKey('env-default', 'Alice/Demo'), 'env-default:alice/demo');
  assert.notEqual(manualStatusKey('gitea', 'a/b'), manualStatusKey('github', 'a/b'));
});

test('文件不存在或损坏时返回空映射，不抛错', () => {
  withTempDataDir(() => {
    assert.equal(fs.existsSync(getManualStatusFilePath()), false);
    assert.deepEqual(readManualStatuses(), {});
    assert.equal(getManualStatus('env-default', 'a/b'), null);

    fs.writeFileSync(getManualStatusFilePath(), '{bad json', 'utf8');
    assert.deepEqual(readManualStatuses(), {});
  });
});

test('setManualStatus：增改查与恢复自动识别（null 删除键）均原子落盘', () => {
  withTempDataDir(() => {
    assert.deepEqual(setManualStatus('gitea', 'alice/demo', 'active'), {
      'gitea:alice/demo': 'active',
    });
    assert.equal(getManualStatus('gitea', 'ALICE/DEMO'), 'active');
    assert.equal(getManualStatus('github', 'alice/demo'), null);

    assert.deepEqual(setManualStatus('gitea', 'alice/demo', 'done'), {
      'gitea:alice/demo': 'done',
    });
    assert.equal(getManualStatus('gitea', 'alice/demo'), 'done');

    // 不同仓库、不同实例共存
    setManualStatus('github', 'alice/demo', 'paused');
    setManualStatus('gitea', 'alice/other', 'idea');
    assert.deepEqual(readManualStatuses(), {
      'gitea:alice/demo': 'done',
      'github:alice/demo': 'paused',
      'gitea:alice/other': 'idea',
    });

    // 恢复自动识别仅清除对应键
    assert.deepEqual(setManualStatus('gitea', 'alice/demo', null), {
      'github:alice/demo': 'paused',
      'gitea:alice/other': 'idea',
    });
    assert.equal(getManualStatus('gitea', 'alice/demo'), null);

    // 文件内容为合法 JSON，且无临时文件残留
    const parsed = JSON.parse(fs.readFileSync(getManualStatusFilePath(), 'utf8'));
    assert.deepEqual(parsed, {
      'github:alice/demo': 'paused',
      'gitea:alice/other': 'idea',
    });
    assert.equal(fs.readdirSync(path.dirname(getManualStatusFilePath())).some((f) => f.endsWith('.tmp')), false);
  });
});

test('readManualStatuses：忽略非法状态值与非法键', () => {
  withTempDataDir(() => {
    fs.mkdirSync(path.dirname(getManualStatusFilePath()), { recursive: true });
    fs.writeFileSync(
      getManualStatusFilePath(),
      JSON.stringify({
        'gitea:alice/demo': 'active',
        'gitea:alice/bad': 'archived',
        '': 'done',
      }),
      'utf8',
    );
    assert.deepEqual(readManualStatuses(), { 'gitea:alice/demo': 'active' });
  });
});

test('readManualStatuses：缓存感知外部文件变更与删除', () => {
  withTempDataDir(() => {
    setManualStatus('gitea', 'alice/demo', 'active');
    assert.equal(getManualStatus('gitea', 'alice/demo'), 'active');

    // 外部直接修改文件（不同内容长度）后可立即读到新值
    const filePath = getManualStatusFilePath();
    fs.writeFileSync(filePath, JSON.stringify({ 'gitea:alice/demo': 'done', 'github:alice/demo': 'idea' }), 'utf8');
    assert.equal(getManualStatus('gitea', 'alice/demo'), 'done');
    assert.equal(getManualStatus('github', 'alice/demo'), 'idea');

    // 同毫秒等长替换（"done" -> "idea" 字节数相同）也能立即感知
    fs.writeFileSync(filePath, JSON.stringify({ 'gitea:alice/demo': 'idea', 'github:alice/demo': 'done' }), 'utf8');
    assert.equal(getManualStatus('gitea', 'alice/demo'), 'idea');
    assert.equal(getManualStatus('github', 'alice/demo'), 'done');

    // 文件被删除后缓存失效，回退空映射
    fs.unlinkSync(filePath);
    assert.deepEqual(readManualStatuses(), {});
  });
});
