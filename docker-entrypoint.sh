#!/bin/sh
set -e

DATA_DIR="${WORKBENCH_DATA_DIR:-/app/data}"

# 以 root 启动时：先尝试把数据目录属主改为 nextjs，再降权运行。
# 兼容 NAS（如 ZFS ACL）导致 chown 不生效的场景，必要时放宽目录写权限；仍不可写则回退 root 运行。
if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  chown -R nextjs:nodejs "$DATA_DIR" 2>/dev/null || true
  if ! su-exec nextjs:nodejs test -w "$DATA_DIR"; then
    chmod -R a+rwX "$DATA_DIR" 2>/dev/null || true
  fi
  if su-exec nextjs:nodejs test -w "$DATA_DIR"; then
    exec su-exec nextjs:nodejs "$@"
  fi
  echo "[gitea-workbench] 警告：$DATA_DIR 对 uid 1001 不可写，回退以 root 运行"
fi

exec "$@"
