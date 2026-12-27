# Gitea Workbench

本地部署的 **Gitea / GitHub 个人项目工作台**（Headless Git 控制台）：聚合多个 Gitea / GitHub 实例的仓库，结合提交记录、仓库元数据与 Markdown 任务清单，自动判定项目状态并生成确定性的中文近况总结；也支持在看板拖拽或详情页手动调整状态。

**核心原则**

- **全程只读**：所有平台请求均为 `GET`，不写回 Topics、文件或提交，令牌只需读取权限；手动状态仅保存在本机 `data/manual-status.json`。
- **令牌不出服务端**：浏览器只访问同源 `/api/*`；网页配置的令牌经 AES-256-GCM 加密后落盘，接口只返回掩码。
- **确定性总结**：近况总结由纯 TypeScript 模板生成，不接入任何 LLM。

## 功能概览

- **多平台多实例聚合**：支持 Gitea、GitHub（含 GitHub Enterprise），可聚合查看或切换单个平台。
- **状态自动识别 + 手动标记**：4 个固定状态 `idea`（立项）、`active`（进行中）、`paused`（搁置）、`done`（已完结）；手动标记优先，可随时恢复自动识别。
- **Todo 进度**：解析仓库根目录 `TODO.md` / `README.md` 中的任务复选框并展示进度。
- **看板 / 列表双视图**：拖拽换状态、搜索、按状态显隐与筛选；卡片优先展示 README 一级标题。
- **项目详情抽屉**：近况总结、渲染后的 README、只读 Todo 清单、最近 10 条提交，以及 HTTP / SSH 克隆链接一键复制。
- **网页设置**：管理平台与令牌、同步情况与自动同步间隔、连接仓库开关、三种外观主题（`auto` / 黑夜 / 白天）。
- **服务端自动同步**：后台定时同步，页面非阻塞秒开，内容变化时无刷新更新。

## 快速开始

### 方式一：直接拉取 Docker Hub 镜像（免构建）

已发布镜像 `islanddddddd/gitea-workbench`，支持 `linux/amd64` 与 `linux/arm64`。

```bash
docker run -d --name gitea-workbench \
  --restart unless-stopped \
  -p 3000:3000 \
  -e GITEA_URL=http://gitea.example.com \
  -e GITEA_TOKEN=replace_with_your_personal_access_token \
  -e CACHE_TTL_SECONDS=300 \
  -e TZ=Asia/Shanghai \
  -v "$(pwd)/data:/app/data" \
  islanddddddd/gitea-workbench:latest
```

也可使用仓库内 `docker-compose.yml`（已声明同名 `image`）：`docker compose pull && docker compose up -d` 即可拉取运行。

### 方式二：Docker Compose 本地构建（推荐）

仓库根目录的 `docker-compose.yml` 完整内容如下：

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

**`.env` 是否必须：不是必须的。** Compose 中所有变量都带默认值（`${VAR:-}`），不创建 `.env` 也能直接启动；此时 `GITEA_URL` / `GITEA_TOKEN` 为空，首次打开会进入引导态，在网页「设置 → 平台管理」中添加平台即可。

| 场景 | 是否需要 `.env` |
| --- | --- |
| 启动后在网页中配置平台（推荐） | **不需要**，直接 `docker compose up -d --build` |
| 用环境变量预配置默认 Gitea 实例 | **需要**，`cp .env.example .env` 并填写 `GITEA_URL`、`GITEA_TOKEN` |
| 修改宿主机端口 `WORKBENCH_PORT` 或缓存时间 `CACHE_TTL_SECONDS` | **需要**（写入 `.env`，或在执行 compose 命令时通过 shell 环境变量传入） |

```bash
# 无需 .env 即可启动（首次打开在网页中配置平台）
docker compose up -d --build

# 如需用 .env 预配置默认实例 / 端口
cp .env.example .env   # 编辑其中的 GITEA_URL 与 GITEA_TOKEN
docker compose up -d --build
```

打开 [http://localhost:3000](http://localhost:3000)（修改 `WORKBENCH_PORT` 后访问对应端口）。

- `GITEA_URL` 填实例根地址，如 `http://gitea.example.com`，不要带 `/用户名` 或 `/api/v1`。
- Gitea 在宿主机上时，容器内可填 `http://host.docker.internal:<端口>`（compose 已配置 `host-gateway`）。
- 容器启动时会自动修正 `./data` 挂载目录属主（uid 1001）后降权运行，兼容 NAS 挂载；手工修复可执行 `chown -R 1001:1001 <数据目录>`。
- compose 同时声明了 `image` 与 `build`：`docker compose up -d --build` 为本地构建；只想拉取 Docker Hub 镜像运行时，用 `docker compose pull && docker compose up -d`。

**Personal Access Token（只读）**

| 平台 | 生成路径 | 所需权限 |
| --- | --- | --- |
| Gitea | 头像 → 设置 → 应用 → 生成令牌 | `repository` 读取；建议加 `user` 读取 |
| GitHub | Settings → Developer settings → Personal access tokens | 公开仓库 `public_repo`，私有仓库 `repo`；建议加 `read:user` |

### 方式三：本地开发

要求 Node.js 20+（推荐 22）。

```bash
cp .env.example .env
npm install
npm run dev
```

未配置 `.env` 时页面会进入引导态并自动打开设置界面。

## 配置与环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `GITEA_URL` | — | 默认 Gitea 实例根地址（不含 `/用户名` 与 `/api/v1`） |
| `GITEA_TOKEN` | — | 默认 Gitea 个人访问令牌，仅需仓库读取权限 |
| `CACHE_TTL_SECONDS` | `300` | 服务端内存缓存有效期（秒） |
| `WORKBENCH_ENCRYPTION_KEY` | 自动生成 | 加密网页令牌的主密钥；未设置时在数据目录生成 `.token.key` |
| `WORKBENCH_PORT` | `3000` | 仅 `docker-compose.yml` 宿主机端口映射使用 |
| `WORKBENCH_DATA_DIR` | `./data` | 数据目录，存放 `settings.json`、`manual-status.json` 与 `.token.key` |

- 网页设置的实例与令牌保存在 `data/settings.json`，优先级高于 `.env` 默认实例；两者皆无时进入引导态。
- Compose 的 `environment` 仅透传 `GITEA_URL`、`GITEA_TOKEN`、`CACHE_TTL_SECONDS`，并固定 `WORKBENCH_DATA_DIR=/app/data`；如需启用 `WORKBENCH_ENCRYPTION_KEY`，请在 `docker-compose.yml` 中自行补充透传。
- `.env*`（除 `.env.example`）、`data/` 均已加入 `.gitignore` 与 `.dockerignore`，不会提交到 Git 或打入镜像。
- 更换或丢失主密钥（含删除 `.token.key`）会导致已加密的网页令牌无法解密，需要在设置中重新填写。

## 状态判定

- **手动标记**优先：写入 `data/manual-status.json`（原子写入），不修改远端仓库；删除该文件即清空全部手动标记。
- **自动规则**（无手动标记时按优先级匹配）：

| 优先级 | 条件 | 状态 |
| --- | --- | --- |
| 1 | 仓库已归档，或 Todo 全部完成 | `done` |
| 2 | 空仓库，或提交数 ≤ 2 且创建 ≤ 30 天 | `idea` |
| 3 | 最近提交距今 ≤ 7 天 | `active` |
| 4 | 其余（含无提交记录） | `paused` |

## 持续集成与镜像发布

`.github/workflows/docker-publish.yml` 使用 Buildx + QEMU 构建 `linux/amd64` / `linux/arm64` 双架构镜像并推送至 `islanddddddd/gitea-workbench`：

| 触发方式 | 镜像标签 |
| --- | --- |
| 推送到 `main` | `latest`、`sha-<短提交号>` |
| 推送 `v1.2.3` 标签 | `1.2.3`、`1.2`、`sha-<短提交号>` |
| 手动触发（Run workflow） | `sha-<短提交号>`（在 `main` 上触发时同时更新 `latest`） |

首次启用前需在 GitHub 仓库 **Settings → Secrets and variables → Actions** 添加 Secret `DOCKERHUB_TOKEN`（Docker Hub → Account settings → Personal access tokens，权限选 **Read & Write**）。Docker Hub 仓库会在首次推送时自动创建；用户名已写入工作流，更换账号时修改其中的 `IMAGE_NAME` 即可。

README 同步：`.github/workflows/dockerhub-description.yml` 在 `README.md` 变更推送到 `main`（或手动触发）时，使用同一个 `DOCKERHUB_TOKEN` 将本文件自动同步为 Docker Hub 仓库 `islanddddddd/gitea-workbench` 的 Overview 描述与简短描述。

## 脚本与测试

```bash
npm run dev        # 开发服务器（默认 3000 端口）
npm run build      # 生产构建（output: 'standalone'）
npm run start      # 启动生产构建
npm run typecheck  # TypeScript 类型检查
npm test           # node:test 单元测试（12 个测试文件）
```

## 目录结构

```text
.
├── .github/workflows/
│   ├── docker-publish.yml                # 构建并推送 Docker Hub 镜像
│   └── dockerhub-description.yml         # 同步 README 到 Docker Hub 仓库描述
├── Dockerfile                            # Node 22 Alpine + Next.js standalone 多阶段构建
├── docker-entrypoint.sh                  # 修正数据目录权限并降权运行
├── docker-compose.yml                    # 单服务编排、数据卷挂载、健康检查
├── .env.example                          # 环境变量示例（仅占位符）
└── src/
    ├── app/                              # 页面与 /api Route Handlers
    ├── components/                       # 看板、列表、详情抽屉、设置界面等
    ├── hooks/
    └── lib/                              # 状态规则、平台适配、缓存同步、模板总结、加密等
```

## 常见问题

- **提示 404 / 找不到接口**：Gitea 地址应填实例根地址（如 `http://gitea.example.com`），不要带 `/用户名`。
- **提示「平台鉴权失败」（401 / 403）**：检查令牌是否过期、权限是否足够；更换主密钥后需重新填写令牌。
- **容器内无法连接 Gitea**：使用 `http://host.docker.internal:<端口>` 或局域网地址，并确认 Gitea 未只监听 `127.0.0.1`。
- **保存平台报 `EACCES`**：重启容器让入口脚本自动修权，或在宿主机执行 `chown -R 1001:1001 <数据目录>`。
- **修改 `.env` 后不生效**：本地开发需重启 `npm run dev`；Compose 需执行 `docker compose up -d` 重建容器。
- **手动标记与只读性**：只写入本机 `data/manual-status.json`，远端仓库完全不变。
- **已知限制**：GitHub 实例的「查看全部提交」「查看 README」及 README 内相对链接仍沿用 Gitea 路径格式，可能无法直接命中；提交条目链接优先使用 API 返回的 `html_url`，可正常打开。内存缓存位于单进程内，请以单副本部署。
