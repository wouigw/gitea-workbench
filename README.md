# Gitea Workbench

本地部署的 **Gitea 个人项目工作台** —— 一个 “Headless Git 个人控制台”。

它会自动拉取你本地 Gitea 实例中的全部仓库，结合提交记录、仓库元数据与 Markdown 清单，自动判断项目状态与进度，并生成确定性的中文近况总结；你也可以在看板上拖拽卡片手动调整状态，工作台会通过 Gitea Topics 把状态写回仓库。

> 默认深色模式，支持亮 / 暗切换；所有 Gitea 请求均由 Next.js 服务端代理，Token 不会进入浏览器。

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
   - **GITEA_TOKEN** 在 Gitea 右上角头像 → 设置 → 应用 → 生成令牌中创建，权限勾选 `repository` 读取/写入（建议同时勾选 `user` 读取）。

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
| `GITEA_URL` | 是 | — | Gitea 实例根地址，例如 `http://gitea.example.com` |
| `GITEA_TOKEN` | 是 | — | Gitea 个人访问令牌（PAT），需要仓库读写权限 |
| `CACHE_TTL_SECONDS` | 否 | `300` | 服务端内存缓存有效期（秒）；无效值自动回退为 300 |
| `WORKBENCH_PORT` | 否 | `3000` | 仅 `docker-compose.yml` 使用，宿主机映射端口 |

---

## 核心机制

### 1. 项目状态

固定 4 个状态：`idea`（立项）、`active`（进行中）、`paused`（搁置）、`done`（已完结）。

**手动状态（最高优先级）**：通过 Gitea 仓库的 Topics 持久化，保留标签为 `status-idea`、`status-active`、`status-paused`、`status-done`。只要仓库包含任意合法的 `status-*` 标签，就采用该状态并标记为「手动」。更新状态时，后端会先读取当前 Topics，移除全部 `status-*` 标签、保留其他标签，再写入新的状态标签。「恢复自动识别」会删除全部 `status-*` 标签。

**自动识别规则**（无合法 `status-*` 标签时，按优先级从上到下匹配）：

| 优先级 | 条件 | 结果 |
| --- | --- | --- |
| 1 | 仓库已归档（`archived === true`） | `done` |
| 2 | 检测到 Todo，且总任务数 > 0、完成率 100% | `done` |
| 3 | 仓库为空，或总提交数 ≤ 2 且创建时间在 30 天内 | `idea` |
| 4 | 最近一次提交距今 ≤ 14 天 | `active` |
| 5 | 最近一次提交距今 > 14 天 | `paused` |

> 进行中（`active`）但超过 14 天未提交的项目会显示「吃灰预警」黄标，并计入顶部预警统计。

### 2. Todo 自动识别（只读）

- 后端依次读取仓库根目录的 `TODO.md` 与 `README.md`（Gitea Contents API，Base64 解码）。
- 优先采用 `TODO.md` 中检测到的任务；若 `TODO.md` 不存在或不含复选框，则回退到 `README.md`。
- 使用正则 `/^[\s]*[-*]\s+\[([ xX])\]\s+(.+)$/gm` 统计 `completed` / `total`，并保留前 20 条原始任务文本供详情页只读展示。
- 两者都没有复选框时，`todo` 为 `null`，卡片上不渲染进度条。
- 未全部完成时进度最多显示 99%，避免 `999/1000` 被四舍五入为 100% 造成误判。

### 3. 模板化近况总结

纯确定性 TypeScript 模板引擎：`src/lib/summary-template.ts`，**不接入任何 LLM / AI**。相同输入永远得到相同输出。

输出结构：`活跃度片段` +（可选）`Todo 进度片段` + `最新动态片段`。

- 活跃度：今日刚有更新 / N 天前有提交 / 近 7 天高频提交 / 近 30 天累计提交 / 吃灰预警 / 已搁置 / 已完结 / 立项阶段 / 无提交记录降级文案。
- Todo：全部完成 / ≥70% 接近收尾 / 部分完成 / 尚未勾选。
- 最新动态：最新提交信息折叠换行并截断（含省略号最多 30 字），无提交时输出「暂无提交动态」。

示例：

> 今日刚有更新，近 7 天高频提交 8 次，Todo 进度已达 75% (6/8)，接近收尾；最新动态：「feat: 完成看板拖拽与状态同步」。

> 已连续 19 天未提交（注意吃灰预警）；最新动态：「fix: 修复移动端样式错位」。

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

- **顶部状态栏**：4 个概览指标（总项目数、进行中、已完结、吃灰预警）、上次同步时间、强制同步、亮暗主题切换。
- **工具栏**：按仓库名 / 描述 / 标签实时搜索（按 `/` 快速聚焦）、筛选（全部 / 仅手动 / 仅自动 / 吃灰预警）、看板 / 列表视图切换。
- **看板视图**：4 列拖拽（`@dnd-kit/core`）。拖拽采用乐观更新，后台静默写回 Gitea；失败时自动回滚并弹出 Toast 提示。移动端长按 200ms 可拖拽，左右滑动浏览列。
- **列表视图**：紧凑表格，展示状态、近况总结、Todo 进度、语言、最近提交与 Gitea 外链。
- **项目详情抽屉**：点击卡片 / 行从右侧滑出（不跳转页面，支持 `Esc` 关闭与焦点圈定）。顶部包含状态下拉切换、恢复自动识别（仅手动状态显示）与 Gitea 仓库直链；下方提供两个 Tab：
  - **总结 & README（默认）**：先展示完整近况总结，再展示 `README.md` 渲染结果（`react-markdown` + `remark-gfm`），最后展示只读 Todo 清单（若有）。README 标题栏提供「在 Gitea 查看 README」直达链接。
  - **最近提交**：展示最近 10 条提交（Hash 前 7 位、提交信息、作者、时间），**每一条提交均可点击直接跳转到 Gitea 对应提交页**；另提供「查看全部提交」直达仓库提交历史。
  - Tab 支持左右方向键 / `Home` / `End` 切换，切换后内容自动回到顶部。
- **主题**：默认深色；主题选择保存在 `localStorage`，首屏渲染前恢复，避免闪烁。

---

## API

所有接口均为 Next.js Route Handlers，浏览器只访问同源 `/api/*`，由服务端携带 Token 请求 Gitea。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/projects` | 获取全部项目（命中缓存则直接返回） |
| `POST` | `/api/sync` | 清空缓存并强制全量同步 |
| `PATCH` | `/api/projects/{owner}/{repo}/status` | 修改状态；Body：`{"status":"active"}`，传 `null` 表示恢复自动识别 |
| `GET` | `/api/health` | 容器健康检查 |

错误响应统一为 `{ "error": "...", "detail": "...", "code": "..." }`，并带 `Cache-Control: no-store`。

用到的 Gitea API：

- `GET /api/v1/user/repos?limit=50&page={page}`
- `GET /api/v1/repos/{owner}/{repo}/topics`
- `PUT /api/v1/repos/{owner}/{repo}/topics`（Body：`{"topics":[...]}`）
- `GET /api/v1/repos/{owner}/{repo}/commits?limit=15`
- `GET /api/v1/repos/{owner}/{repo}/contents/{filepath}`
- `GET /api/v1/repos/{owner}/{repo}`（缓存未命中时写回状态前读取单个仓库）
- 鉴权 Header：`Authorization: token ${GITEA_TOKEN}`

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
        ├── status.ts           # 状态规则、Topics 处理、状态变更
        ├── summary-template.ts # 纯确定性总结模板引擎
        ├── todo.ts             # Markdown 任务列表解析
        ├── format.ts           # 时区日期与相对时间
        ├── repo-url.ts         # Gitea 提交 / README / 提交历史直链构造
        ├── concurrency.ts      # 并发信号量
        ├── gitea.ts            # Gitea API 客户端
        ├── workbench-service.ts# 聚合、缓存、强制同步、状态写回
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
npm test           # 单元测试：模板、状态规则、Todo 解析、时间格式、并发限制
```

---

## 常见问题

- **页面提示「Gitea 接口返回 404」**：最常见原因是 `GITEA_URL` 填成了个人主页地址（带 `/用户名`）。请改为实例根地址，例如 `http://gitea.example.com`。
- **页面提示「Gitea 鉴权失败」**：检查 `GITEA_TOKEN` 是否过期，是否具备 `repository` 读写权限。
- **Docker 容器内无法连接 Gitea**：如果 Gitea 在宿主机上，使用 `http://host.docker.internal:3080`；如果 Gitea 在局域网其他机器上，填写其局域网 IP，并确认 Gitea 未只监听 `127.0.0.1`。
- **修改 `.env` 后不生效**：本地开发需重启 `npm run dev`；Docker 部署请重新执行 `docker compose up -d`。
- **状态更新失败**：看板会立即回滚并弹出 Toast，原有状态不受影响；详情页抽屉保持打开，可稍后重试。
- **README 中的图片不显示**：工作台会把相对图片地址解析到 Gitea 的 `raw/branch/{branch}/...` 地址；私有仓库图片需要浏览器本身已登录对应 Gitea 实例。
