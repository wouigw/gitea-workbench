# Gitea Workbench

本地部署的 **Gitea 个人项目工作台** —— 一个 “Headless Git 个人控制台”。

它会自动拉取你本地 Gitea / GitHub 中的全部仓库，结合提交记录、仓库元数据与 Markdown 清单，自动判断项目状态与进度，并生成确定性的中文近况总结；你也可以在看板上拖拽卡片手动调整状态。

> **对仓库全程只读**：工作台只执行 GET 请求，从不向 Gitea / GitHub 写回 Topics、标签、文件或提交，令牌只需读取权限。手动标记的状态仅保存在工作台服务器本地（`data/manual-status.json`），与远端仓库完全隔离。

> 默认深色模式，支持亮 / 暗切换；所有 Gitea / GitHub 请求均由 Next.js 服务端代理，Token 不会进入浏览器。

---

## 快速开始

### 方式一：Docker Compose（推荐）

1. 准备配置文件：

   ```bash
   cp .env.example .env
   ```

2. 编辑 `.env`，至少填写 `GITEA_URL` 和 `GITEA_TOKEN`：

   ```dotenv
   GITEA_URL=http://gitea.example.com
   GITEA_TOKEN=你的个人访问令牌
   CACHE_TTL_SECONDS=300
   ```

   - **GITEA_URL 填实例根地址**。如果你的 Gitea 个人主页是 `http://gitea.example.com/your-username`，这里应填 `http://gitea.example.com`，不要带 `/your-username`，也不要带 `/api/v1`。
   - **GITEA_TOKEN** 在 Gitea 右上角头像 → 设置 → 应用 → 生成令牌中创建，只需勾选 `repository` **读取**权限（建议同时勾选 `user` 读取）。工作台对仓库只读，无需写权限。

   **如何生成 Personal Access Token（PAT）**：

   | 平台 | 生成路径 | 需要的权限 |
   | --- | --- | --- |
   | Gitea | 右上角头像 → 设置 → 应用 → 生成令牌 | 仅 `repository` 读取；建议另勾 `user` 读取 |
   | GitHub | 右上角头像 → Settings → Developer settings → Personal access tokens → Generate new token | 仅需仓库读取：公开仓库勾 `public_repo`，私有仓库勾 `repo`；建议另勾 `read:user` |

   > 工作台对仓库全程只读，不需要任何写权限，因此可直接沿用你现有的只读令牌。GitHub 令牌在网页「设置 → 平台管理」中添加 GitHub 平台时填写（地址填 `https://api.github.com` 或 `https://github.com`），加密保存在服务端，无需写入 `.env`。

3. 构建并启动：

   ```bash
   docker compose up -d --build
   ```

4. 打开 [http://localhost:3000](http://localhost:3000)。若修改了宿主机端口，请访问 `http://localhost:${WORKBENCH_PORT}`。

> 如果 Gitea 与工作台运行在同一台 Docker 主机上，`GITEA_URL` 可填写 `http://host.docker.internal:3080`（compose 已配置 `host-gateway`）。如果 Gitea 在局域网另一台机器上，直接填写其局域网地址即可，并确认 Gitea 监听地址不是仅 `127.0.0.1`。

### 方式二：本地开发

要求 Node.js 20+（推荐 22）。

```bash
cp .env.example .env
npm install
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)。

---

## 环境变量

| 变量 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `GITEA_URL` | 否* | — | 默认 Gitea 实例根地址，例如 `http://gitea.example.com` |
| `GITEA_TOKEN` | 否* | — | 默认 Gitea 个人访问令牌（PAT），需要仓库读写权限 |
| `CACHE_TTL_SECONDS` | 否 | `300` | 服务端内存缓存有效期（秒）；无效值自动回退为 300 |
| `WORKBENCH_ENCRYPTION_KEY` | 否 | 自动生成 | 加密网页配置令牌的主密钥；强烈建议生产环境显式设置 |
| `WORKBENCH_PORT` | 否 | `3000` | 仅 `docker-compose.yml` 使用，宿主机映射端口 |
| `WORKBENCH_DATA_DIR` | 否 | `./data` | 设置持久化目录（存放 `settings.json` 与 `.token.key`）；compose 已挂载 `./data:/app/data` |

> \* `GITEA_URL` 与 `GITEA_TOKEN` 可留空：此时打开网页会进入设置界面，直接添加 Gitea / GitHub 实例并填写令牌即可，无需改 `.env` 重启。

### 配置边界与优先级

配置分为两类，边界与优先级如下：

| 类别 | 来源 | 包含项 | 生效方式 |
| --- | --- | --- | --- |
| **部署级配置** | `.env`（仅服务端读取） | `GITEA_URL`、`GITEA_TOKEN`、`CACHE_TTL_SECONDS`、`WORKBENCH_ENCRYPTION_KEY`、`WORKBENCH_DATA_DIR` | 需重启服务，网页只读展示 |
| **工作台级配置** | 网页设置 → `data/settings.json` | 多平台实例（化名 / 地址 / 加密令牌）、自动更新间隔、每实例仓库展示开关、默认实例 | 保存即生效，无需重启 |

**优先级**：
1. 网页中已配置任意实例时，完全以网页实例为准（`.env` 的 `GITEA_URL` / `GITEA_TOKEN` 不再参与）。
2. 仅当网页无任何实例，且 `.env` 同时有 `GITEA_URL` 与 `GITEA_TOKEN` 时，自动生成一条只读的「默认实例 (.env)」，令牌从环境变量实时读取、不落盘。
3. 两者皆无时，页面进入引导态并打开设置界面，让用户先配置实例与令牌。
4. `CACHE_TTL_SECONDS` 等部署级配置始终由 `.env` 决定，网页不可覆盖。

### 令牌存储方式评估

网页配置的令牌采用 **AES-256-GCM 对称加密** 后写入 `data/settings.json`，**不采用明文**：

- **为何不用明文**：PAT 具备仓库读写权限，一旦 `settings.json` 被备份、同步到网盘或误提交，明文令牌会直接泄露；而加密后的密文脱离密钥无法还原。
- **为何选 AES-256-GCM**：认证加密同时保证机密性与完整性（密文被篡改会解密失败），256 位密钥 + 每次随机 12 字节 IV，无已知实用攻击；依赖 Node.js 内置 `crypto`，无额外依赖。
- **密钥来源**：优先 `WORKBENCH_ENCRYPTION_KEY` 环境变量（经 scrypt 派生 32 字节，密钥不落盘）；未设置时在数据目录自动生成一个 `0600` 权限的 `.token.key` 随机密钥（开箱即用，但与数据同目录，建议生产环境显式设置环境变量并将密钥妥善保管）。
- **边界与诚实说明**：加密防的是「配置文件意外泄露」，不能防御已取得主机文件系统与进程访问权的攻击者（此时密钥同样可取到，内存里也有明文令牌用于请求 Gitea）；浏览器全程只拿到掩码，永不接触明文令牌。对本地个人部署而言，这是安全性与可用性之间合理的平衡。

---

## 核心机制

### 1. 项目状态

固定 4 个状态：`idea`（立项）、`active`（进行中）、`paused`（搁置）、`done`（已完结）。

**手动状态（最高优先级，仅存工作台）**：在看板拖拽卡片或在详情页下拉切换状态时，工作台把 `实例 ID : 仓库全名 → 状态` 写入服务器本地的 `data/manual-status.json`（原子落盘，随 `./data` 卷持久化），并标记为「手动」。整个过程不向 Gitea / GitHub 发起任何写请求，也不改动仓库的 Topics 或文件；仓库上若存在历史遗留的 `status-*` 标签，仅作隐藏展示、不参与状态判定。「恢复自动识别」只清除这条本地标记，状态回落到自动规则。

> 手动标记与远端仓库完全解耦：换用只读令牌、切换实例或重装工作台（保留 `./data` 卷）都不会影响标记；只有删除 `data/manual-status.json` 才会清空全部手动标记。

**自动识别规则**（无工作台手动标记时，按优先级从上到下严格匹配）：

| 优先级 | 条件 | 结果 |
| --- | --- | --- |
| 1 | 仓库已归档（`archived === true`），或检测到 Todo 且总任务数 > 0、完成率 100% | `done` |
| 2 | 仓库为空，或总提交数 ≤ 2 且创建时间在 30 天内 | `idea` |
| 3 | 未完结，且最近一次提交距今 ≤ 7 天 | `active` |
| 4 | 未完结，且最近一次提交距今 > 7 天 | `paused` |

> 以 7 天为活跃分界；搁置状态本身即代表停更。

### 2. Todo 自动识别（只读）

- 后端依次读取仓库根目录的 `TODO.md` 与 `README.md`（Gitea Contents API，Base64 解码）。
- 优先采用 `TODO.md` 中检测到的任务；若 `TODO.md` 不存在或不含复选框，则回退到 `README.md`。
- 使用正则 `/^[\s]*[-*]\s+\[([ xX])\]\s+(.+)$/gm` 统计 `completed` / `total`，并保留前 20 条原始任务文本供详情页只读展示。
- 两者都没有复选框时，`todo` 为 `null`，卡片上不渲染进度条。
- 未全部完成时进度最多显示 99%，避免 `999/1000` 被四舍五入为 100% 造成误判。

### 3. 模板化近况总结

纯确定性 TypeScript 模板引擎：`src/lib/summary-template.ts` 的 `generateProjectSummary`，**不接入任何 LLM / AI**。相同输入永远得到相同输出。

输出结构：`活跃度片段` +（可选）`Todo 片段` + `最新动态片段`。

- 活跃度：`今日刚有更新` / `${days} 天前有提交，近 7 天共提交 ${count} 次` / 搁置 `已搁置 ${days} 天` / 已完结 `项目已完结，最后更新于 ${date}` / 立项 `处于立项阶段，累计 ${totalCommits} 次提交` / 无提交记录降级文案。
- Todo（仅当检测到 Todo 时拼接）：`清单任务已全部完成` / `Todo 已完成 ${completed}/${total} (${progress}%)` / `共有 ${total} 项待办尚未勾选`。
- 最新动态：最新提交信息折叠换行并截断（含省略号最多 30 字），拼接为 `；最新动态：「${shortMsg}」。`；无提交时输出「暂无提交动态」。

示例：

> 今日刚有更新，近 7 天共提交 8 次，Todo 已完成 6/8 (75%)；最新动态：「feat: 完成看板拖拽与状态同步」。

> 已搁置 19 天；最新动态：「fix: 修复移动端样式错位」。

### 4. 缓存、并发与降级

- **内存缓存**：`GET /api/projects` 首次请求会全量拉取，结果写入带 TTL 的进程内缓存；TTL 内重复访问直接命中缓存。并发的首次请求共享同一个 in-flight Promise。
- **强制同步**：`POST /api/sync` 清空缓存并重新拉取，旧请求结果通过版本号隔离，不会回写覆盖新缓存。
- **并发上限 5**：拉取仓库列表分页（`limit=50` 直到拉完）后，最多同时处理 5 个仓库；仓库的 Topics / Commits / TODO.md / README.md 辅助请求也由全局信号量限制为最多 5 个在途。
- **单仓库降级**：某个仓库的 Topics、提交记录或文件读取失败不会拖垮整个工作台；会使用仓库元数据估算并返回非致命提示，在详情页展示。
- **提交统计**：每个仓库拉取最近 15 条提交（`limit=15`），详情页展示最近 10 条；`commitsLast7d` / `commitsLast30d` 基于这 15 条计算，`totalCommits` 优先取响应头 `X-Total-Count`，缺失时退化为已拉取数量。
- **时区**：日期展示与“最后更新于”按 `Asia/Shanghai` 计算；Docker 镜像已设置 `TZ=Asia/Shanghai`。

> 内存缓存位于单个 Node.js 进程内，请以**单副本**方式部署；重启容器或点击「强制同步」会重新拉取。

---

## 页面与交互

- **顶部导航栏**：3 个概览指标（总项目数、进行中、已完结）、上次同步时间、强制同步、设置按钮、亮暗主题切换。
- **平台切换**：位于顶部导航栏，可切换「全部平台（聚合）」或某个平台的实例；切换时优先读取缓存，不立即触发同步，仅当服务器后台自动同步时才更新数据并弹出小提示。卡片与列表行显示平台化名，手动标记按实例与仓库全名分别保存在工作台服务器。
- **设置界面**（右上角齿轮按钮，带左侧导航栏）：
  - **平台管理**：添加 / 编辑 / 删除 Gitea 或 GitHub 平台，设置化名、地址、独立令牌与默认展示平台；添加平台时展示对应平台的 Token 获取路径小注释；令牌加密存储，浏览器仅见掩码。下方合并了「连接仓库」：默认聚合显示所有平台的仓库，可逐个启用/停用展示，停用的仓库不再采集与显示。
  - **自动更新**：关闭 / 1 / 5 / 15 / 30 / 60 分钟，按间隔自动同步；默认 5 分钟，每次自动同步均弹出小提示。
  - **配置说明**：只读展示 .env 状态、令牌加密方案与配置边界/优先级。
- **展示名**：仓库卡片与列表行优先取 `README.md` 的第一个一级标题（H1）作为展示名，真实仓库名以小字号灰色字体显示在下方；无 README 或找不到 H1 时直接显示真实仓库名。
- **工具栏**：按项目名 / 描述 / 标签实时搜索（按 `/` 快速聚焦）、按状态显示/隐藏项目（点击状态按钮切换，提供「全部显示」恢复；隐藏配置保存在 `localStorage`）、看板 / 列表视图切换。
- **看板视图**：4 列拖拽（`@dnd-kit/core`）。拖拽采用乐观更新，后台静默将手动标记保存到工作台服务器本地；失败时自动回滚并弹出 Toast 提示。每列标题栏提供「隐藏此列」按钮。移动端长按 200ms 可拖拽，左右滑动浏览列。
- **列表视图**：紧凑表格，展示状态、近况总结、Todo 进度、语言、最近提交与 Gitea 外链；顶部提供「全部状态 / 立项 / 进行中 / 搁置 / 已完结」状态过滤条。
- **项目详情抽屉**：点击卡片 / 行从右侧滑出（不跳转页面，支持 `Esc` 关闭与焦点圈定）。顶部包含状态下拉切换、恢复自动识别（仅手动状态显示）与对应平台仓库直链（按钮文案显示平台化名，如「在 <化名> 打开」）；下方提供两个 Tab：
  - **总结 & README（默认）**：先展示完整近况总结，再展示 `README.md` 渲染结果（`react-markdown` + `remark-gfm`），最后展示只读 Todo 清单（若有）。README 标题栏提供「在 <化名> 查看 README」直达链接。
  - **最近提交**：展示最近 10 条提交（Hash 前 7 位、提交信息、作者、时间），**每一条提交均可点击直接跳转到对应平台的提交页**；另提供「查看全部提交」直达仓库提交历史。
  - Tab 支持左右方向键 / `Home` / `End` 切换，切换后内容自动回到顶部。
- **主题**：默认深色；主题选择保存在 `localStorage`，首屏渲染前恢复，避免闪烁。

---

## API

所有接口均为 Next.js Route Handlers，浏览器只访问同源 `/api/*`，由服务端携带 Token **只读**请求 Gitea / GitHub。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/projects?instanceId=` | 获取项目（省略 `instanceId` 聚合全部实例；命中缓存则直接返回） |
| `POST` | `/api/sync?instanceId=` | 清空缓存并强制同步（省略 `instanceId` 同步全部实例） |
| `PATCH` | `/api/projects/{owner}/{repo}/status` | 保存手动标记到工作台本地 `data/manual-status.json`；Body：`{"status":"active","instanceId":"..."}`，传 `null` 表示恢复自动识别。不写回远端仓库 |
| `GET` | `/api/settings?instanceId=` | 获取实例视图（仅掩码）、指定实例仓库列表与只读 .env 配置 |
| `PUT` | `/api/settings` | 保存设置（实例增删改、化名、令牌、自动更新间隔、仓库展示开关），加密落盘并清空缓存 |
| `GET` | `/api/health` | 容器健康检查 |

错误响应统一为 `{ "error": "...", "detail": "...", "code": "..." }`，并带 `Cache-Control: no-store`。

平台 API 适配（Gitea `/api/v1` 与 GitHub 通过 `src/lib/platform.ts` 统一抽象，**全部为 GET 只读请求**）：

- 仓库列表：Gitea `GET /api/v1/user/repos?limit=50&page={page}`；GitHub `GET /user/repos?per_page=100&page={page}`
- Topics：`GET /repos/{owner}/{repo}/topics`（仅读取展示，从不 PUT 修改）
- 提交列表：Gitea `?limit=15`；GitHub `?per_page=15`
- 文件内容：`GET /repos/{owner}/{repo}/contents/{filepath}`（Base64 解码）
- 鉴权 Header：Gitea `Authorization: token ${TOKEN}`；GitHub `Authorization: Bearer ${TOKEN}`

---

## 目录结构

```text
.
├── Dockerfile                  # 多阶段构建，Next.js standalone 运行时
├── docker-compose.yml
├── .env.example
├── next.config.ts              # output: 'standalone'
├── tailwind.config.ts
├── public/
└── src/
    ├── app/
    │   ├── api/
    │   │   ├── projects/route.ts
    │   │   ├── projects/[owner]/[repo]/status/route.ts
    │   │   ├── sync/route.ts
    │   │   └── health/route.ts
    │   ├── globals.css         # 设计令牌、Markdown 样式、动效
    │   ├── icon.svg
    │   ├── layout.tsx
    │   └── page.tsx
    ├── components/
    │   ├── workbench.tsx       # 工作台状态编排、乐观更新与回滚
    │   ├── app-header.tsx
    │   ├── overview-stats.tsx
    │   ├── toolbar.tsx
    │   ├── kanban-board.tsx    # DndContext + DragOverlay
    │   ├── project-card.tsx
    │   ├── list-view.tsx
    │   ├── project-drawer.tsx  # 双 Tab 详情抽屉（总结 & README / 最近提交）
    │   ├── settings-view.tsx   # 带左侧导航栏的设置界面（多实例、化名、令牌、自动更新、仓库展示）
    │   ├── project-name.tsx    # 展示名（README H1）与真实仓库名
    │   ├── markdown-view.tsx
    │   ├── badges.tsx
    │   ├── status-pill.tsx
    │   ├── todo-progress.tsx
    │   ├── theme-toggle.tsx
    │   └── toaster.tsx
    ├── hooks/
    │   └── use-now.ts
    └── lib/
        ├── types.ts
        ├── status.ts           # 状态规则与乐观状态变更
        ├── manual-status.ts    # 手动标记本地持久化（data/manual-status.json）
        ├── summary-template.ts # 纯确定性总结模板引擎
        ├── todo.ts             # Markdown 任务列表解析
        ├── readme-title.ts     # README 一级标题提取（展示名）
        ├── settings.ts         # 多实例设置持久化（data/settings.json）
        ├── settings-payload.ts # 设置接口响应构造
        ├── projects-api.ts     # 多实例项目聚合与同步
        ├── platform.ts         # Gitea / GitHub API 差异适配
        ├── token-crypto.ts     # 令牌 AES-256-GCM 加密与掩码
        ├── format.ts           # 时区日期与相对时间
        ├── repo-url.ts         # Gitea 提交 / README / 提交历史直链构造
        ├── concurrency.ts      # 并发信号量
        ├── gitea.ts            # Gitea API 客户端
        ├── workbench-service.ts# 聚合、只读缓存、强制同步、手动标记本地保存
        ├── http.ts             # 统一错误响应
        ├── client-api.ts       # 浏览器端 /api 封装
        ├── cn.ts
        └── __tests__/          # node:test 单元测试
```

---

## 脚本

```bash
npm run dev        # 开发模式
npm run build      # 生产构建（output: standalone）
npm run start      # 启动生产构建
npm run typecheck  # TypeScript 类型检查
npm test           # 单元测试：模板、状态规则、Todo 解析、README 标题、时间格式、并发限制
```

---

## 常见问题

- **页面提示「Gitea 接口返回 404」**：最常见原因是 `GITEA_URL` 填成了个人主页地址（带 `/用户名`）。请改为实例根地址，例如 `http://gitea.example.com`。
- **页面提示「平台鉴权失败」**：检查对应平台令牌是否有效，是否具备仓库**读取**权限（工作台对仓库只读，无需写权限）。
- **Docker 容器内无法连接 Gitea**：如果 Gitea 在宿主机上，使用 `http://host.docker.internal:3080`；如果 Gitea 在局域网其他机器上，填写其局域网 IP，并确认 Gitea 未只监听 `127.0.0.1`。
- **修改 `.env` 后不生效**：本地开发需重启 `npm run dev`；Docker 部署请重新执行 `docker compose up -d`。
- **保存标记失败**：仅发生在工作台服务器本地文件写入异常时；看板会立即回滚并弹出 Toast，原有状态不受影响，可稍后重试。远端仓库始终只读，不会因标记操作报错。
- **手动标记是否会影响 Gitea / GitHub**：不会。工作台从不向仓库写入任何内容，标记只存在 `data/manual-status.json`。
- **README 中的图片不显示**：工作台会把相对图片地址解析到 Gitea 的 `raw/branch/{branch}/...` 地址；私有仓库图片需要浏览器本身已登录对应 Gitea 实例。
