# Gitea Workbench

本地部署的 **Gitea / GitHub 个人项目工作台** —— 一个 “Headless Git 个人控制台”。

它会拉取你配置的多个 Gitea / GitHub 实例中的仓库，结合提交记录、仓库元数据与 Markdown 任务清单，自动判断项目状态与进度，并生成确定性的中文近况总结；你也可以在看板拖拽卡片或在详情页下拉手动调整状态。

核心原则：

- **对远端仓库全程只读**：所有平台 API 请求均为 `GET`，从不写回 Topics、标签、文件或提交，令牌只需读取权限。手动状态仅保存在工作台服务器本地（`data/manual-status.json`），与远端仓库完全隔离。
- **令牌不出服务端**：浏览器只访问同源 `/api/*`，由 Next.js 服务端携带 Token 请求平台接口；网页配置的令牌经 AES-256-GCM 加密后落盘，接口只返回掩码。
- **确定性总结，不接入 LLM**：近况总结由纯 TypeScript 模板生成，相同输入永远得到相同输出。
- **三种主题模式**：支持 `auto`（跟随系统）、黑夜、白天，选择后即时生效，主题与状态显隐偏好保存在浏览器 `localStorage`。

---

## 功能概览

- **多平台多实例聚合**：支持同时接入多个 Gitea、GitHub（含 GitHub Enterprise）实例，自定义平台化名；可查看「全部平台（聚合）」或切换单个平台。
- **状态自动识别 + 本地手动标记**：4 个固定状态 `idea`（立项）、`active`（进行中）、`paused`（搁置）、`done`（已完结）；手动标记优先于自动规则，可随时「恢复自动识别」。
- **Todo 进度自动解析**：读取仓库根目录 `TODO.md` / `README.md` 中的任务复选框，计算完成进度并在卡片、列表和详情中展示。
- **README H1 展示名**：卡片与列表优先展示仓库 `README.md` 的第一个一级标题，真实仓库名作为副标题；无 H1 时回退为仓库名。
- **看板 / 列表双视图**：支持 `@dnd-kit/core` 拖拽、关键词搜索、按状态显隐与筛选、紧凑表格列表。
- **项目详情抽屉**：不跳转页面即可查看近况总结、渲染后的 README、只读 Todo 清单与最近 10 条提交；详情页顶部提供克隆链接行，支持 HTTP / SSH 一键切换与一键复制。
- **灵活配置**：支持 `.env` 部署级配置，也可在网页「设置」中直接管理平台、加密令牌、同步情况与自动同步间隔（统一在「平台管理」）、连接仓库开关与外观主题。

---

## 快速开始

### 方式一：直接拉取 Docker Hub 镜像（免构建）

已发布镜像 `islanddddddd/gitea-workbench`，支持 `linux/amd64` 与 `linux/arm64`（标签规则见「持续集成与镜像发布」）。

```bash
docker pull islanddddddd/gitea-workbench:latest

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

也可以直接复用仓库内的 `docker-compose.yml`（已声明同名 `image`）：先执行 `docker compose pull` 拉取镜像，再执行 `docker compose up -d` 启动；如需在本地重新构建，则使用下一节的 `docker compose up -d --build`。

### 方式二：Docker Compose 本地构建（推荐）

1. 准备配置文件：

   ```bash
   cp .env.example .env
   # Windows PowerShell 可使用：Copy-Item .env.example .env
   ```

2. 编辑 `.env`：

   ```dotenv
   GITEA_URL=http://gitea.example.com
   GITEA_TOKEN=replace_with_your_personal_access_token
   CACHE_TTL_SECONDS=300
   ```

   - **`GITEA_URL` 填实例根地址**：例如个人主页是 `http://gitea.example.com/your-username`，这里应填 `http://gitea.example.com`，不要带 `/your-username`，也不要带 `/api/v1`（代码会自动剥离末尾误填的 `/api/v1`，但建议直接填根地址）。以上 `gitea.example.com` 仅为示例域名，请替换为你自己的实例地址。
   - **`GITEA_TOKEN` 只需读取权限**（见下方令牌权限表）。`.env` 中的 `GITEA_URL` / `GITEA_TOKEN` 也可以留空，启动后直接在网页设置中添加平台。

   **Personal Access Token（PAT）生成与权限**：

   | 平台 | 生成路径 | 需要的权限（只读） |
   | --- | --- | --- |
   | Gitea | 右上角头像 → 设置 → 应用 → 生成令牌 | 勾选 `repository` 读取；建议同时勾选 `user` 读取 |
   | GitHub | 右上角头像 → Settings → Developer settings → Personal access tokens | 公开仓库勾 `public_repo`，私有仓库勾 `repo`；建议另勾 `read:user` |

   > 工作台不需要任何写权限，可直接使用只读令牌。GitHub 平台推荐在网页「设置 → 平台管理」中添加：地址填 `https://github.com` 或 `https://api.github.com` 均可（会自动映射到 `https://api.github.com`），令牌加密保存在服务端，无需写入 `.env`。

3. 构建并启动：

   ```bash
   docker compose up -d --build
   ```

4. 打开 [http://localhost:3000](http://localhost:3000)。若修改了 `.env` 中的 `WORKBENCH_PORT`，请访问 `http://localhost:${WORKBENCH_PORT}`。

> **Docker 网络提示**：若 Gitea 与工作台运行在同一台 Docker 主机的宿主机上，`GITEA_URL` 可填 `http://host.docker.internal:3000`（compose 已配置 `host-gateway`）；若 Gitea 在局域网另一台机器上，直接填其局域网地址，并确认 Gitea 监听地址不是仅 `127.0.0.1`。
>
> **数据目录权限说明（NAS / 挂载绝对路径）**：容器初始以 root 启动，由 `docker-entrypoint.sh` 自动修复 `WORKBENCH_DATA_DIR` 属主为 `nextjs`（uid 1001）后降权运行；若宿主机文件系统 ACL 阻止 `chown`，脚本会尝试放宽目录写权限，仍不可写则回退以 root 运行。因此即便在 ZFS / NAS 绝对路径挂载下遇到 `EACCES: permission denied, open '.../.token.key'`，重建/重启容器即可自动恢复；手工修复也可在宿主机执行 `chown -R 1001:1001 <挂载目录>` 后重启容器。

### 方式三：本地开发

要求 Node.js 20+（推荐 22）。

```bash
cp .env.example .env
npm install
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)。未配置 `.env` 时页面会进入引导态并打开设置界面，直接在网页中添加实例即可。

---

## 配置与环境变量

### 环境变量一览

| 变量 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `GITEA_URL` | 否 | — | 默认 Gitea 实例根地址（不含 `/用户名` 与 `/api/v1`） |
| `GITEA_TOKEN` | 否 | — | 默认 Gitea 个人访问令牌，**仅需仓库读取权限** |
| `CACHE_TTL_SECONDS` | 否 | `300` | 服务端内存缓存有效期（秒），非正数或无效值回退为 300 |
| `WORKBENCH_ENCRYPTION_KEY` | 否 | 自动生成 | 加密网页令牌的主密钥；生产环境建议显式设置（见下方 Compose 说明） |
| `WORKBENCH_PORT` | 否 | `3000` | 仅 `docker-compose.yml` 端口映射使用（宿主机端口） |
| `WORKBENCH_DATA_DIR` | 否 | `./data` | 数据持久化目录，存放 `settings.json`、`manual-status.json` 及 `.token.key`（未设环境主密钥时） |

> **Docker Compose 环境变量透传说明**：当前 `docker-compose.yml` 的 `environment` 仅透传 `GITEA_URL`、`GITEA_TOKEN`、`CACHE_TTL_SECONDS`，并固定 `WORKBENCH_DATA_DIR=/app/data`（挂载宿主机 `./data`）与 `TZ=Asia/Shanghai`。
> 因此：
> - 修改 `./data` 挂载位置需同步调整 `volumes`；
> - 若要在 Compose 中启用 `WORKBENCH_ENCRYPTION_KEY`，需在 `docker-compose.yml` 的 `environment:` 下补充一行 `WORKBENCH_ENCRYPTION_KEY: ${WORKBENCH_ENCRYPTION_KEY:-}` 后重新 `docker compose up -d`。

### 配置来源与优先级

| 类别 | 来源 | 包含项 | 生效方式 |
| --- | --- | --- | --- |
| **部署级配置** | 环境变量（`.env` / compose） | `GITEA_URL`、`GITEA_TOKEN`、`CACHE_TTL_SECONDS`、`WORKBENCH_ENCRYPTION_KEY`、`WORKBENCH_DATA_DIR` | 需重启服务，网页「配置说明」中只读展示 |
| **工作台级配置** | 网页设置 → `data/settings.json` | 实例列表（化名 / 平台 / 地址 / 加密令牌 / 停用仓库 `excludedRepos`）、默认显示平台 `activeInstanceId`、自动更新间隔 `autoRefreshSeconds` | 保存即生效并清空服务端项目缓存，无需重启 |

实例解析优先级（`resolveInstances`）：

1. `settings.json` 的 `instances` 非空时，以该列表为准。其中 `source: 'settings'` 的网页实例使用解密后的落盘令牌；`source: 'env'` 的实例（如从 `.env` 迁移保留的默认实例）令牌仍实时读取环境变量 `GITEA_TOKEN`。
2. `settings.json` 无实例时，若环境变量同时存在合法的 `GITEA_URL` 与 `GITEA_TOKEN`，自动生成唯一的兜底实例「默认实例 (.env)」（`id: env-default`），令牌不落盘。
3. 两者皆无时，接口返回 `needsSetup: true`，前端展示引导页并自动打开设置界面。
4. `CACHE_TTL_SECONDS`、`WORKBENCH_ENCRYPTION_KEY` 等部署级配置始终由环境变量决定，网页不可修改。

### 令牌加密存储

网页配置的令牌使用 **AES-256-GCM** 对称加密后写入 `data/settings.json`（格式 `enc:v1:<iv>:<tag>:<ciphertext>`，均为 Base64），不保存明文：

- **算法与密钥**：每次加密使用随机 12 字节 IV，认证标签保证完整性（密文被篡改会解密失败）；依赖 Node.js 内置 `crypto`，无第三方加密依赖。
- **主密钥来源**：优先取 `WORKBENCH_ENCRYPTION_KEY`（经 `scrypt` 加固定盐派生 32 字节密钥，密钥不落盘）；未设置时在数据目录自动生成 32 字节随机密钥文件 `.token.key`（权限 `0600`）。
- **更换密钥的影响**：若更换或丢失了主密钥（含删除 `.token.key`），原有密文将无法解密，对应实例令牌会变为空，需要在网页设置中重新填写令牌。
- **安全边界**：加密用于防止 `settings.json` 被备份、同步或误提交时直接泄露明文，不能防御已经取得宿主机文件系统与进程权限的攻击者。浏览器端始终只拿到掩码（长度 > 8 时显示 `••••••••` + 末 4 位，否则 `****`）。
- **Git 与镜像隔离**：`.env*`（除 `.env.example`）与 `data/` 均已加入 `.gitignore` 和 `.dockerignore`，不会被提交进 Git 或打进 Docker 构建上下文。

---

## 核心机制

### 1. 项目状态判定

固定 4 个状态：`idea`（立项）、`active`（进行中）、`paused`（搁置）、`done`（已完结）。

**手动状态（最高优先级，仅存工作台服务器）**：
- 在看板拖拽卡片或在详情抽屉下拉选择状态后，写入服务器本地 `data/manual-status.json`，键为 `实例ID:仓库全名小写`（如 `"inst-xxx:owner/repo": "active"`），采用临时文件 + rename 原子写入。
- 「恢复自动识别」会删除该键，项目状态回落到 `autoStatus`。
- 全程不向 Gitea / GitHub 发起任何写请求。仓库若存在历史遗留的 `status-*` Topics，前端仅将其隐藏，不参与状态判定也不修改。
- 只要保留 `./data` 目录（Docker 卷），重装或重启工作台、更换只读令牌都不会丢失手动标记；删除 `data/manual-status.json` 才会清空全部手动标记。

**自动识别规则**（无手动标记时按优先级从上到下匹配，`src/lib/status.ts`）：

| 优先级 | 条件 | 结果 |
| --- | --- | --- |
| 1 | 仓库已归档（`archived === true`），或检测到 Todo 且任务总数 > 0、全部完成 | `done` |
| 2 | 仓库为空（`empty`），或（提交记录读取成功且总提交数 ≤ 2 且创建时间在 30 天内） | `idea` |
| 3 | 最近提交距今 ≤ 7 天 | `active` |
| 4 | 最近提交距今 > 7 天，或无可用提交记录 | `paused` |

> 提交记录读取失败时不会套用「提交数 ≤ 2」规则，会改用仓库 `pushed_at` / `updated_at` 估算最近活跃时间。

### 2. Todo 自动识别（只读）

- 读取仓库根目录 `TODO.md` 与 `README.md`（Contents API，Base64 解码为 UTF-8）。
- 优先使用 `TODO.md` 中的复选框任务；`TODO.md` 不存在或不含复选框时回退到 `README.md`。
- 匹配正则：`/^[\s]*[-*]\s+\[([ xX])\]\s+(.+)$/gm`（兼容 CRLF）。
- 统计 `completed` / `total` 并保留前 20 条任务文本供详情展示；两者均无复选框时 `todo` 为 `null`，不显示进度条。
- 未全部完成时进度百分比最高显示 99%，避免 `999/1000` 四舍五入成 100% 造成误判。

### 3. 模板化近况总结

`src/lib/summary-template.ts` 的 `generateProjectSummary` 为纯确定性模板，**不接入任何 LLM**。输出拼接顺序：`活跃度片段` + `（可选）Todo 片段` + `最新动态片段`。

- **活跃度片段**（按当前 `status`）：
  - `done`：`项目已完结，最后更新于 YYYY-MM-DD`（无提交日期时为 `项目已完结，暂无提交记录`）
  - `idea`：`处于立项阶段，累计 N 次提交`（0 提交时为 `处于立项阶段，尚无提交记录`）
  - `paused`：`已搁置 N 天`（今日有提交但手动标为搁置时为 `已搁置，最近一次提交在今日`，无提交日期为 `项目已搁置，暂无提交记录`）
  - `active`：今日有提交且近 7 天提交 ≥ 5 次时为 `今日刚有更新，近 7 天共提交 N 次`，今日有提交但近 7 天 < 5 次时为 `今日刚有更新`；非今日为 `${days} 天前有提交，近 7 天共提交 ${count} 次`；无提交日期时输出等待更新/首次提交的降级文案。
- **Todo 片段**（仅当检测到 Todo 时拼接）：
  - 全部完成：`，清单任务已全部完成`
  - 部分完成：`，Todo 已完成 ${completed}/${total} (${progress}%)`
  - 尚未勾选：`，共有 ${total} 项待办尚未勾选`
- **最新动态片段**：最新提交标题折叠连续空白后按字符截断（含 `…` 最多 30 字），拼接为 `；最新动态：「${shortMsg}」。`；无提交信息时输出 `；暂无提交动态。`

示例（通用演示数据）：

> 今日刚有更新，近 7 天共提交 8 次，Todo 已完成 6/8 (75%)；最新动态：「feat: 完成看板拖拽交互」。

> 已搁置 19 天；最新动态：「fix: 修复移动端样式错位」。

### 4. 缓存、并发与降级

- **按实例隔离的内存缓存**：每个实例维护独立的 TTL 快照、in-flight Promise 与版本号。TTL 内重复请求直接命中缓存（`cache.hit = true`）；并发未命中或强制同步请求共享同一个在途 Promise，避免重复拉取。
- **服务端后台自动同步（`src/lib/auto-sync.ts`）**：通过 `instrumentation.ts` 与 API 懒加载启动单例定时器，按 `autoRefreshSeconds` 间隔由 Node 服务端自动全量同步（关闭浏览器也照常执行；设为 0 则关闭）。设置保存后立即重置排期并在后台按新配置同步一轮，不阻塞保存接口。
- **非阻塞读取（stale-while-revalidate）**：`GET /api/projects` 有任何快照就立即返回（哪怕已过期，刷新在后台静默进行）；完全无快照时立即返回空列表与 `initializing: true` 并在后台启动首次同步。同步期间旧快照始终可读，页面秒开不等同步。
- **前端无刷新增量更新**：网页只定时轮询（平时每 15s，后台同步中每 3s）读取服务端缓存，用内容指纹（FNV-1a，`src/lib/project-signature.ts`）比对 `projects`：内容未变化不替换列表引用、不弹提示；检测到变化才直接替换数据并弹出小提示，绝不整页刷新。
- **聚合与单实例**：`GET /api/projects` 省略 `instanceId` 时并发获取全部实例并合并结果（`syncedAt` 取最新、`expiresAt` 与 `ttlSeconds` 取最小值，`cache.hit` 仅在全部实例命中时为 `true`）；指定 `instanceId` 时只返回该实例数据。
- **强制同步**：`POST /api/sync` 手动触发立即重新拉取（供顶栏「强制同步」与设置页「立即同步」使用）；若已有同步在途则直接共享该任务，拉取期间旧快照仍对非阻塞读接口可见。
- **连接仓库过滤（`excludedRepos`）**：分页拉完仓库列表后先按 `excludedRepos` 过滤，被停用的仓库不再请求 Topics / 提交 / 文件详情，也不在工作台显示。
- **并发上限**：同时最多处理 5 个仓库，且同一实例的 Topics / Commits / 文件辅助请求共享信号量，最多 5 个在途；单次平台 HTTP 请求超时时间为 20 秒。
- **单仓库降级**：某仓库的 Topics、提交或文件读取失败不会拖垮整体结果，而是记录非致命提示（`warning`）并在详情页展示；提交读取失败时用仓库更新时间估算活跃度。
- **提交统计**：每仓库拉取最近 15 条提交（`limit=15` / `per_page=15`），详情页展示最近 10 条；`commitsLast7d` / `commitsLast30d` 基于已拉取的 15 条计算；`totalCommits` 优先取响应头 `X-Total-Count`（不小于已拉取数），缺失时退化为拉取数量。
- **时区**：日期、时间与「最后更新于」统一按 `Asia/Shanghai` 计算与展示，Docker 镜像默认 `TZ=Asia/Shanghai`。
- **部署形态**：内存缓存位于单个 Node.js 进程内，请以**单副本**方式部署；重启服务会清空内存缓存（不影响 `./data` 中的设置与手动标记）。

---

## 页面与交互

- **顶部导航栏（右侧操作区从左到右）**：上次同步时间（Last Sync）、**平台切换**下拉（「全部平台（聚合）」或各平台「化名 · 类型」）、强制同步按钮、设置按钮、亮暗主题切换。
  - 平台切换优先读前端缓存（`projectsCacheRef`），未命中再走 `GET /api/projects` 非阻塞读服务端缓存，**绝不触发 `POST /api/sync`**；自动同步完全由服务端后台定时器执行，网页仅在轮询发现内容变化时静默替换并弹小提示。
- **概览卡片**：3 张指标卡 —— 总项目数（附 `N 个立项 · M 个搁置`）、进行中（附 `N 个手动 · M 个自动`）、已完结（附 `其中 N 个已在 Gitea 归档`）。
- **设置界面**（右上角齿轮按钮，左侧导航共 3 项）：
  - **平台管理**：添加 / 编辑 / 删除 Gitea 或 GitHub 平台，设置化名、实例地址、独立令牌（附对应平台 Token 获取路径注释）与「工作台默认显示的平台」。令牌加密落盘，编辑时不重填令牌则保留原令牌。
    - 内置**同步情况**区块：实时展示各平台同步状态（同步中 / 已同步 / 同步异常 / 尚未同步）、上次同步时间、耗时、缓存仓库数与错误详情，支持「立即同步」单个平台或全部平台（每 4 秒轮询内存状态，不额外请求远端平台）。
    - 原「自动更新」分区的**自动同步间隔**已合并到此处：关闭 / 1 / 5 / 15 / 30 / 60 分钟，默认 5 分钟（300 秒），随「保存设置」生效。由服务端后台定时执行，网页仅在内容变化时更新并提示。
    - 底部合并了**连接仓库**区块：默认聚合列出所有平台的仓库（带平台化名标签），可逐个开关；关闭的仓库写入对应实例的 `excludedRepos`，不再采集与显示。
  - **外观**：主题支持 `auto`（跟随系统）、黑夜、白天三种模式，点击立即生效并保存在浏览器 `localStorage`，无需点击保存。
  - **配置说明**：只读展示环境变量配置状态、令牌加密方案、密钥来源（环境变量 / 自动生成）与「仓库只读 · 手动标记仅存工作台」说明。
- **工具栏**：实时搜索项目展示名 / 仓库名 / 全名 / 描述 / 标签（按 `/` 快速聚焦，`Esc` 清空）；点击状态按钮切换显示/隐藏对应状态（有隐藏时提供「全部显示」，配置持久化在 `localStorage`）；看板 / 列表视图切换。
- **看板视图**：4 列拖拽（`@dnd-kit/core`），乐观更新后静默调用本地标记接口，失败自动回滚并弹出 Toast；列标题栏「隐藏此列」与工具栏状态显隐共用同一份隐藏状态；移动端长按 200ms 拖拽、横向滑动浏览。
- **列表视图**：紧凑表格展示状态、近况总结、Todo 进度、语言、最近提交时间与平台外链，并标注平台化名；顶部提供「全部状态 / 立项 / 进行中 / 搁置 / 已完结」过滤条。
- **项目详情抽屉**：点击卡片或列表行从右侧滑出（支持 `Esc` 关闭、焦点圈定）。顶部提供状态下拉、恢复自动识别（仅手动标记时显示）与「在 <化名> 打开」仓库直链；下方两个 Tab（支持左右方向键 / `Home` / `End` 切换，切换后自动回到顶部）：
  - **总结 & README（默认）**：完整近况总结与近 7 天 / 近 30 天 / 累计提交指标 → 渲染后的 `README.md`（`react-markdown` + `remark-gfm`）→ 只读 Todo 清单（若有）。
  - **最近提交**：最近 10 条提交（短 Hash、信息、作者、相对时间），每条点击直达提交页（优先使用平台 API 返回的 `html_url`），另提供「查看全部提交」链接。
- **主题**：默认黑夜；支持 `auto`（跟随 `prefers-color-scheme` 并响应系统实时切换）、黑夜、白天三种模式，选择保存在 `localStorage` 并在首屏渲染前恢复，避免闪烁。顶栏亮暗按钮可快速切换黑夜 / 白天。
- **克隆链接**：仓库详情抽屉顶部状态栏下方展示一行克隆地址（优先取平台 API 返回的 `clone_url` / `ssh_url`，缺失时自动推导），支持 HTTP / SSH 分段切换与一键复制（非安全上下文自动降级到 `execCommand` 复制），协议选择记忆在浏览器本地。

---

## API

所有接口均为 Next.js Route Handlers，浏览器只访问同源 `/api/*`，由服务端携带 Token **只读（GET）** 请求 Gitea / GitHub。成功响应均带 `Cache-Control: no-store`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/projects?instanceId=` | 非阻塞获取项目列表：立即返回当前内存快照（含已过期旧快照并触发后台刷新），冷启动首次同步时返回 `initializing: true` + `syncing: true`，返回 `syncing` 表示服务端后台同步状态 |
| `POST` | `/api/sync?instanceId=` | 清空缓存并强制同步（省略 `instanceId` 同步全部实例） |
| `GET` | `/api/sync/status` | 获取所有平台实例的内存同步状态（`syncStatus`：是否同步中、最近同步时间、最近错误、耗时、缓存仓库数与过期时间），不请求远端平台 |
| `PATCH` | `/api/projects/{owner}/{repo}/status` | 本地保存 / 清除手动标记。Body：`{"status":"idea"\|"active"\|"paused"\|"done"\|null, "instanceId"?: string}`（`status: null` 恢复自动识别；省略 `instanceId` 时使用第一个可用实例）。返回 `{ "project": ... }`，不写远端仓库 |
| `GET` | `/api/settings?instanceId=` | 获取设置视图：实例列表（仅令牌掩码）、目标实例的连接仓库选项、各实例初始 `syncStatus`、只读 `envConfig` 与 `needsSetup` 标记 |
| `PUT` | `/api/settings` | 保存设置（`instances`、`autoRefreshSeconds`、`activeInstanceId` 等），新令牌加密后落盘并清空全部项目缓存，返回最新设置视图 |
| `GET` | `/api/health` | 容器健康检查 |

错误响应统一为 `{ "error": "...", "detail": "...", "code": "..." }`。

平台 API 适配（由 `src/lib/platform.ts` 与 `src/lib/gitea.ts` 协作，**全部为 GET**）：

| 项目 | Gitea | GitHub |
| --- | --- | --- |
| 地址规范化 | 去末尾 `/` 与 `/api/v1` 后缀；API 根为 `{baseUrl}/api/v1` | `github.com` / `api.github.com` 映射为 `https://api.github.com`；企业版根地址自动补 `/api/v3` |
| 仓库列表 | `GET /api/v1/user/repos?limit=50&page={page}` | `GET {apiRoot}/user/repos?per_page=100&page={page}` |
| Topics（只读） | `GET /repos/{owner}/{repo}/topics` | `GET /repos/{owner}/{repo}/topics` |
| 提交列表 | `GET /repos/{owner}/{repo}/commits?limit=15` | `GET /repos/{owner}/{repo}/commits?per_page=15` |
| 文件内容 | `GET /repos/{owner}/{repo}/contents/{filepath}`（Base64） | 同左（404 / 422 视为文件不存在，返回 `null`） |
| 鉴权 Header | `Authorization: token ${TOKEN}` | `Authorization: Bearer ${TOKEN}` |

---

## 目录结构

```text
.
├── .github/
│   └── workflows/
│       └── docker-publish.yml  # 推送到 GitHub 后自动构建多架构镜像并推送 Docker Hub
├── Dockerfile                  # 多阶段构建，Node 22 Alpine + Next.js standalone，入口修权后降权 nextjs 运行
├── docker-entrypoint.sh        # 启动时修正挂载数据目录权限并通过 su-exec 降权运行
├── docker-compose.yml          # 单服务编排、数据卷挂载、健康检查（镜像同名发布至 Docker Hub）
├── .env.example                # 环境变量示例（仅含占位符）
├── next.config.ts              # output: 'standalone'
├── tailwind.config.ts
├── public/
└── src/
    ├── app/
    │   ├── api/
    │   │   ├── projects/route.ts                       # GET 项目列表
    │   │   ├── projects/[owner]/[repo]/status/route.ts # PATCH 本地手动状态
    │   │   ├── settings/route.ts                       # GET / PUT 设置与实例管理
    │   │   ├── sync/route.ts                           # POST 强制同步
    │   │   ├── sync/status/route.ts                    # GET 平台同步状态查询
    │   │   └── health/route.ts                         # GET 健康检查
    │   ├── globals.css         # 设计令牌、Markdown 样式、动效
    │   ├── icon.svg
    │   ├── layout.tsx
    │   └── page.tsx
    ├── components/
    │   ├── workbench.tsx       # 页面状态编排、平台缓存优先切换、自动同步与乐观更新回滚
    │   ├── app-header.tsx      # 顶部导航（平台切换、强制同步、设置、主题）
    │   ├── overview-stats.tsx  # 3 张概览指标卡
    │   ├── toolbar.tsx         # 搜索、状态显隐、视图切换
    │   ├── kanban-board.tsx    # DndContext 看板与列显隐
    │   ├── project-card.tsx
    │   ├── list-view.tsx       # 列表视图与状态过滤条
    │   ├── project-drawer.tsx  # 双 Tab 详情抽屉（含 HTTP/SSH 克隆链接复制行）
    │   ├── settings-view.tsx   # 设置界面（平台管理含同步情况/自动同步间隔/连接仓库、外观、配置说明）
    │   ├── project-name.tsx    # README H1 展示名与真实仓库名
    │   ├── markdown-view.tsx   # Markdown 渲染与相对链接/图片解析
    │   ├── badges.tsx
    │   ├── status-pill.tsx
    │   ├── todo-progress.tsx
    │   ├── theme-toggle.tsx
    │   └── toaster.tsx
    ├── hooks/
    │   └── use-now.ts
    └── lib/
        ├── types.ts            # 共享类型与常量
        ├── status.ts           # 自动状态规则与状态变更（含本地手动标记）
        ├── manual-status.ts    # 手动标记读写（data/manual-status.json，原子落盘）
        ├── summary-template.ts # 纯确定性近况总结模板
        ├── todo.ts             # Markdown 复选框解析
        ├── readme-title.ts     # README 一级标题提取
        ├── settings.ts         # 多实例设置持久化与实例解析优先级
        ├── settings-payload.ts # 设置接口安全视图构造（令牌掩码）
        ├── projects-api.ts     # 非阻塞项目快照读取（stale-while-revalidate）与多实例聚合
        ├── auto-sync.ts        # 服务端后台定时自动同步调度器（单例）
        ├── project-signature.ts# 项目内容指纹（FNV-1a），用于无变化不更新页面
        ├── workbench-service.ts# 单实例采集、按实例缓存、降级与手动标记保存
        ├── platform.ts         # Gitea / GitHub API 差异适配
        ├── gitea.ts            # 平台 HTTP 客户端（仅 GET）、分页与数据读取
        ├── token-crypto.ts     # 令牌 AES-256-GCM 加解密与掩码
        ├── repo-url.ts         # 提交 / README / 提交历史 / HTTP 与 SSH 克隆链接拼接
        ├── theme.ts            # 主题模式（auto / dark / light）解析与应用
        ├── format.ts           # Asia/Shanghai 时区日期与相对时间
        ├── concurrency.ts      # 并发信号量（上限 5）
        ├── http.ts             # 统一 JSON / 错误响应
        ├── client-api.ts       # 浏览器端同源 /api 封装
        ├── cn.ts
        └── __tests__/          # node:test 单元测试
```

---

## 脚本与测试

```bash
npm run dev        # 启动开发服务器（默认 3000 端口）
npm run build      # 生产构建（output: 'standalone'）
npm run start      # 启动生产构建
npm run typecheck  # TypeScript 类型检查（tsc --noEmit）
npm test           # 运行 node:test 单元测试（通过 tsx --test）
```

`npm test` 覆盖以下 12 个测试文件：近况总结模板（`summary-template`）、状态规则（`status`）、Todo 解析（`todo`）、时区格式化（`format`）、并发限制（`concurrency`）、仓库链接（`repo-url`，含克隆地址推导）、README 标题提取（`readme-title`）、设置归一化与实例解析（`settings`）、手动标记本地持久化（`manual-status`）、主题模式归一化（`theme`）、项目内容指纹（`project-signature`）、自动同步排期（`auto-sync`）。

---

## 持续集成与镜像发布

仓库通过 GitHub Actions 自动构建镜像并推送到 Docker Hub，工作流定义在 `.github/workflows/docker-publish.yml`：使用 Buildx + QEMU 构建 `linux/amd64` 与 `linux/arm64` 双架构镜像，推送到 `islanddddddd/gitea-workbench`，并使用 GitHub Actions 缓存加速重复构建。

| 触发方式 | 推送的镜像标签 |
| --- | --- |
| 推送到 `main` 分支 | `latest`、`sha-<短提交号>` |
| 推送 `v1.2.3` 形式的版本标签 | `1.2.3`、`1.2`、`sha-<短提交号>` |
| 手动触发（Actions 页面 Run workflow） | `sha-<短提交号>`（在 `main` 上触发时同时更新 `latest`） |

首次启用前，需在 GitHub 仓库的 **Settings → Secrets and variables → Actions → New repository secret** 中添加：

| Secret 名称 | 说明 |
| --- | --- |
| `DOCKERHUB_TOKEN` | Docker Hub 个人访问令牌：Docker Hub → Account settings → Personal access tokens → Generate new token，权限选择 **Read & Write** |

> Docker Hub 用户名已写入工作流（`islanddddddd`），只需配置令牌；若更换 Docker Hub 账号，同步修改工作流中的 `IMAGE_NAME` 即可。Docker Hub 上的 `islanddddddd/gitea-workbench` 仓库会在首次推送时自动创建，也可提前在 Docker Hub 手动创建。

---

## 常见问题与已知限制

- **提示 404 / 找不到接口**：最常见原因是 Gitea 地址填成了带 `/用户名` 的个人主页，或平台实例地址填错。Gitea 请只填实例根地址（如 `http://gitea.example.com`）。
- **提示「平台鉴权失败」（401 / 403）**：检查令牌是否过期或被吊销、是否勾选了 `repository`（GitHub 为 `public_repo` / `repo`）读取权限。若网页令牌解密失败（例如更换了加密主密钥），接口会因空令牌鉴权失败，请在「设置 → 平台管理」重新编辑并填入令牌。
- **Docker 容器内无法连接 Gitea**：Gitea 在宿主机上时使用 `http://host.docker.internal:<端口>`；在局域网其他机器上时填对应局域网 IP，并确认 Gitea 未只监听 `127.0.0.1`。
- **保存平台报 `EACCES`（`.token.key` / `settings.json` permission denied）**：宿主机挂载的数据目录对容器内 `nextjs`（uid 1001）不可写（常见于 NAS ZFS/ACL 目录）。新版镜像启动时会自动修复目录权限；旧镜像可在宿主机执行 `chown -R 1001:1001 <数据目录绝对路径>`（若无 chown 权限则 `chmod -R a+rwX <数据目录>`）后重启容器。
- **修改 `.env` 后不生效**：本地开发需重启 `npm run dev`；Docker 部署修改 `.env` 后执行 `docker compose up -d` 重建容器环境（若只是网页设置中的实例/间隔配置，保存即生效，无需改 `.env`）。
- **手动标记保存在哪里、会不会改动仓库**：只写入工作台服务器的 `data/manual-status.json`，远端仓库 Topics、文件、提交完全不变。若保存标记报错（仅可能是服务器本地磁盘/权限写入异常），看板会立即回滚并弹出提示。
- **README 中的相对图片/链接打不开**：工作台会把 README 中的相对图片和相对文件链接拼到 `{仓库地址}/raw/branch/{分支}/...` 与 `{仓库地址}/src/branch/{分支}/...`。私有 Gitea 仓库的图片需要浏览器本身已登录该 Gitea 实例才能加载。
- **GitHub 仓库部分直达链接的已知限制**：提交条目链接优先使用平台返回的 `html_url`，在 GitHub 上可正常打开；但「查看全部提交」「在 <化名> 查看 README」以及 README 内相对链接/图片的拼接逻辑目前沿用 Gitea 的路径格式（`/commits/branch/...`、`/src/branch/...`、`/raw/branch/...`），对 GitHub 实例可能无法直接命中对应页面。
