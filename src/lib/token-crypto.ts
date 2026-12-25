import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ALGORITHM = 'aes-256-gcm';
const PREFIX = 'enc:v1:';
const KEY_FILE_NAME = '.token.key';

/** 获取数据目录（与 settings.ts 保持一致） */
function getDataDir(): string {
  return process.env.WORKBENCH_DATA_DIR?.trim() || path.join(process.cwd(), 'data');
}

/**
 * 获取加密主密钥：
 * 1. 优先 WORKBENCH_ENCRYPTION_KEY 环境变量（推荐，密钥不落盘）
 * 2. 否则使用数据目录下的 .token.key 随机密钥文件（首次自动生成，权限 0600）
 */
export function getEncryptionKey(): Buffer {
  const fromEnv = process.env.WORKBENCH_ENCRYPTION_KEY?.trim();
  if (fromEnv) {
    return crypto.scryptSync(fromEnv, 'gitea-workbench-token-v1', 32);
  }

  const keyPath = path.join(getDataDir(), KEY_FILE_NAME);
  fs.mkdirSync(path.dirname(keyPath), { recursive: true });
  try {
    const existing = fs.readFileSync(keyPath);
    if (existing.length === 32) return existing;
  } catch {
    // 文件不存在，下面生成
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(keyPath, generated, { mode: 0o600 });
  try {
    fs.chmodSync(keyPath, 0o600);
  } catch {
    // Windows 上 chmod 语义有限，忽略
  }
  return generated;
}

/** 是否已通过环境变量提供主密钥（用于设置页安全提示） */
export function hasEnvEncryptionKey(): boolean {
  return Boolean(process.env.WORKBENCH_ENCRYPTION_KEY?.trim());
}

/** AES-256-GCM 加密，输出 enc:v1:<iv>:<tag>:<ciphertext>（均为 base64） */
export function encryptToken(plaintext: string, key: Buffer = getEncryptionKey()): string {
  if (!plaintext) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return (
    PREFIX +
    [iv.toString('base64'), tag.toString('base64'), encrypted.toString('base64')].join(':')
  );
}

/** 解密 enc:v1 密文；兼容读取失败时返回空串 */
export function decryptToken(payload: string, key: Buffer = getEncryptionKey()): string {
  if (!payload) return '';
  if (!payload.startsWith(PREFIX)) return '';
  const parts = payload.slice(PREFIX.length).split(':');
  if (parts.length !== 3) return '';
  try {
    const iv = Buffer.from(parts[0], 'base64');
    const tag = Buffer.from(parts[1], 'base64');
    const data = Buffer.from(parts[2], 'base64');
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

/** 生成仅用于展示的 token 掩码，绝不回传明文 */
export function maskToken(token: string): string {
  const trimmed = token.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '****';
  return `${'•'.repeat(8)}${trimmed.slice(-4)}`;
}
