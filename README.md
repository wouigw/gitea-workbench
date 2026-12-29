# Gitea Workbench

![GitHub Release](https://badgen.net/github/release/wouigw/gitea-workbench)
![Docker Pulls](https://badgen.net/docker/pulls/islanddddddd/gitea-workbench)
![Platform](https://badgen.net/badge/platform/linux%2Famd64%20%7C%20linux%2Farm64/blue?icon=docker)
![License](https://badgen.net/github/license/wouigw/gitea-workbench)
![Build](https://github.com/wouigw/gitea-workbench/actions/workflows/docker-publish.yml/badge.svg)

本地部署的 Gitea / GitHub 个人项目工作台：把多个 Gitea / GitHub 实例的仓库聚合到一个看板，自动判断项目状态、显示 Todo 进度与近况总结，也可以拖拽手动调整状态。

- **只读**：不修改远端仓库，手动状态只保存在本地。
- **令牌安全**：令牌只存在服务端，网页配置的令牌加密保存。
- **无 AI**：近况总结由固定模板生成，结果稳定可预期。

## 功能

- 多平台多实例聚合，看板 / 列表双视图，支持关键词搜索、状态隐藏、按平台 / 语言 / Todo 筛选与多种排序（筛选条件自动同步到 URL）
- 同名仓库跨平台合并：按仓库名合并为一个项目，卡片显示平台数量；通过提交记录自动判断是否同一仓库并标出差异，详情页可切换平台、单独刷新当前仓库，拖拽调整状态对整组生效
- 自动判定 `idea`（立项）/ `active`（进行中）/ `paused`（搁置）/ `done`（已完结），可手动调整
- 解析 `TODO.md` / `README.md` 中的任务复选框，显示完成进度
- 详情抽屉：近况总结、README（支持私有仓库相对图片只读代理与加载失败降级）、Todo 清单、最近提交、克隆链接一键复制
- 网页设置：平台与令牌（支持「测试连接」）、自动同步间隔、连接仓库开关、三种主题

## 快速开始

### 方式一：直接拉取镜像（免构建）

镜像同时发布在 Docker Hub 与 GitHub Packages，支持 `linux/amd64` 与 `linux/arm64`：

- Docker Hub：`islanddddddd/gitea-workbench`
- GitHub Packages：`ghcr.io/wouigw/gitea-workbench`

```bash
docker run -d --name gitea-workbench \
  --restart unless-stopped \
  -p 3000:3000 \
  -e GITEA_URL=http://gitea.example.com \
  -e GITEA_TOKEN=replace_with_your_personal_access_token \
  -v "$(pwd)/data:/app/data" \
  islanddddddd/gitea-workbench:latest
```

也可换成 `ghcr.io/wouigw/gitea-workbench:latest`，或指定版本号如 `:1.0.18`。使用仓库内 `docker-compose.yml` 时，可执行 `docker compose pull && docker compose up -d` 直接拉取镜像运行。

### 方式二：Docker Compose 本地构建（推荐）

仓库内 `docker-compose.yml` 全文：

```yaml
services:
  workbench:
    image: islanddddddd/gitea-workbench:latest
    build:
      context: .
      dockerfile: Dockerfile
    container_name: gitea-workbench
    restart: unless-stopped
    ports:
      - "${WORKBENCH_PORT:-3000}:3000"
    environment:
      GITEA_URL: ${GITEA_URL:-}
      GITEA_TOKEN: ${GITEA_TOKEN:-}
      CACHE_TTL_SECONDS: ${CACHE_TTL_SECONDS:-300}
      WORKBENCH_DATA_DIR: /app/data
      TZ: Asia/Shanghai
    volumes:
      - ./data:/app/data
    extra_hosts:
      - "host.docker.internal:host-gateway"
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3000/api/health"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 10s
```

**`.env` 不是必须的。** 不创建 `.env` 也能直接启动，启动后在网页「设置」里添加平台即可；只有想用环境变量预先配置默认 Gitea 实例、或修改端口与缓存时间时，才需要 `cp .env.example .env` 并填写。

```bash
docker compose up -d --build
```

打开 [http://localhost:3000](http://localhost:3000)。

- `GITEA_URL` 填实例根地址（如 `http://gitea.example.com`），不要带 `/用户名` 或 `/api/v1`
- Gitea 在宿主机上时，容器内填 `http://host.docker.internal:<端口>`
- 容器启动时会自动修复 `./data` 目录权限，兼容 NAS 挂载

**访问令牌（只读权限即可）**

| 平台 | 生成路径 | 所需权限 |
| --- | --- | --- |
| Gitea | 头像 → 设置 → 应用 → 生成令牌 | `repository` 读取，建议加 `user` 读取 |
| GitHub | Settings → Developer settings → Personal access tokens | 公开仓库 `public_repo`，私有仓库 `repo` |

### 方式三：本地开发

要求 Node.js 20+（推荐 22）。

```bash
cp .env.example .env
npm install
npm run dev
```

不配置 `.env` 也能启动，页面会引导你在网页中添加平台。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `GITEA_URL` | — | 默认 Gitea 实例根地址（不含 `/用户名` 与 `/api/v1`） |
| `GITEA_TOKEN` | — | 默认 Gitea 访问令牌，仅需读取权限 |
| `CACHE_TTL_SECONDS` | `300` | 服务端缓存时间（秒） |
| `WORKBENCH_ENCRYPTION_KEY` | 自动生成 | 网页令牌加密主密钥；未设置时自动生成 `data/.token.key` |
| `WORKBENCH_PORT` | `3000` | Compose 映射到宿主机的端口 |
| `WORKBENCH_DATA_DIR` | `./data` | 数据目录，保存设置、手动状态与密钥 |

- 网页设置的实例和令牌保存在 `data/settings.json`，优先于 `.env` 默认实例；两者都没有时进入引导页。
- `.env`、`data/` 已加入 `.gitignore` 和 `.dockerignore`，不会被提交或打进镜像。
- 更换或删除主密钥（`.token.key`）后，已加密的网页令牌会失效，需要在设置里重新填写。

## 自动状态规则

手动标记优先，保存在 `data/manual-status.json`，不改动远端仓库。无手动标记时按顺序匹配：

| 优先级 | 条件 | 状态 |
| --- | --- | --- |
| 1 | 仓库已归档，或 Todo 全部完成 | `done` |
| 2 | 空仓库，或提交数 ≤ 2 且创建 ≤ 30 天 | `idea` |
| 3 | 最近提交在 7 天内 | `active` |
| 4 | 其余情况（含无提交记录） | `paused` |

## 镜像发布

只有发布版本标签（`v*`）才会触发镜像构建，推送到 `main` 不会构建镜像。使用 GitHub 原生 runner（`ubuntu-latest` + `ubuntu-24.04-arm`）分别构建 `linux/amd64` 与 `linux/arm64`，合并为多架构 manifest 后同时推送到 Docker Hub（`islanddddddd/gitea-workbench`）与 GitHub Packages（`ghcr.io/wouigw/gitea-workbench`）：

| 触发方式 | 镜像标签 |
| --- | --- |
| 推送 `v1.2.3` 标签 | `1.2.3`、`latest`，并自动创建 GitHub Release |
| 手动触发 | 在 `main` 上更新 `latest`，在 `v*` 标签上推送对应版本号 |

- 发布新版本：
  1. 生成并写入更新日志：`npm run release:changelog -- v1.2.3 --update-file`（发版前标签尚未创建时统计到当前 HEAD）
  2. 修改 `package.json` 版本号：`npm version 1.2.3 --no-git-tag-version`
  3. 提交以上改动，推送 `main` 并推送对应的 `vX.Y.Z` 标签即可；Release 正文直接取自根目录 `CHANGELOG.md` 中该版本的记录。
- 发版时会根据提交记录（`feat:`、`fix:`、`perf:`、`docs:` 等）自动生成分类更新日志，写入 GitHub Release 正文并作为 `CHANGELOG.md` 附件；工作流不会再往 `main` 推送提交，保持各平台提交历史一致。
- GitHub Release 附件提供 `amd64` / `arm64` 离线镜像压缩包（下载后 `docker load -i gitea-workbench-vX.Y.Z-amd64.tar.gz` 即可导入）以及 `SHA256SUMS.txt` 校验文件。

- 推送 Docker Hub 需要在 GitHub 仓库 **Settings → Secrets and variables → Actions** 添加 `DOCKERHUB_TOKEN`（Docker Hub 访问令牌，权限 **Read & Write**）。
- 推送 GitHub Packages 使用 Actions 内置的 `GITHUB_TOKEN`，无需额外配置；首次发布后若需公开拉取，请在仓库的 Packages 设置中将包可见性设为 Public。
- 修改 `README.md` 推送到 `main` 时，会自动同步到 Docker Hub 仓库的 Overview。

## 开发命令

```bash
npm run dev        # 开发服务器（默认 3000 端口）
npm run build      # 生产构建
npm run start      # 启动生产构建
npm run typecheck  # 类型检查
npm test           # 单元测试
```

## 常见问题

- **提示 404**：Gitea 地址要填实例根地址，不要带 `/用户名`。
- **提示鉴权失败（401 / 403）或限流（429）**：401/403 请检查令牌是否过期、权限是否足够（更换主密钥后需重新填写令牌）；若为 GitHub API 触发限流会提示预计恢复时间，可调大自动同步间隔或减少同时连接的仓库数。
- **容器连不上 Gitea**：使用 `http://host.docker.internal:<端口>` 或局域网地址，并确认 Gitea 没有只监听 `127.0.0.1`。
- **保存设置报 `EACCES`**：重启容器让入口脚本自动修复权限，或在宿主机执行 `chown -R 1001:1001 <数据目录>`。
- **修改 `.env` 不生效**：本地开发需重启 `npm run dev`；Compose 需重新执行 `docker compose up -d`。
- **只支持单副本部署**：缓存保存在单个 Node.js 进程内，重启后会重新同步。
