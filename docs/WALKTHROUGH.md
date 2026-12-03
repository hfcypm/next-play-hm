# next-play 项目解读（由浅入深）

> 这份文档带新维护者从「它是什么」一路读到「怎么改」。每一层都建立在前一层之上：
>
> - 只想了解或使用 → 读 **第 0 ~ 2 层**
> - 要改页面和功能 → 读到 **第 5 层**
> - 要动架构、安全、部署 → 读到底
>
> 本文只讲「为什么这样设计」和「对应哪段代码」；完整的分层职责表在 [ARCHITECTURE.md](./ARCHITECTURE.md)，CI 流程在 [CI-AND-GITHUB.md](./CI-AND-GITHUB.md)。**以代码为准**。

## 目录

- [第 0 层 · 一句话](#第-0-层--一句话)
- [第 1 层 · 30 秒看懂它长什么样](#第-1-层--30-秒看懂它长什么样)
- [第 2 层 · 功能地图：每个页面做什么](#第-2-层--功能地图每个页面做什么)
- [第 3 层 · 一次点击的完整旅程](#第-3-层--一次点击的完整旅程)
- [第 4 层 · 代码地图：目录与分层](#第-4-层--代码地图目录与分层)
- [第 5 层 · 五个核心机制](#第-5-层--五个核心机制)
- [第 6 层 · 横切关注点：国际化 / 主题 / 安全 / 可观测](#第-6-层--横切关注点国际化--主题--安全--可观测)
- [第 7 层 · 测试与门禁](#第-7-层--测试与门禁)
- [第 8 层 · 动手改：常见任务手册](#第-8-层--动手改常见任务手册)
- [第 9 层 · 术语表](#第-9-层--术语表)

---

## 第 0 层 · 一句话

next-play 是鸿蒙应用 **PlayHM** 的 Web 复刻：界面和交互照着鸿蒙版做，数据全部来自 [玩 Android](https://www.wanandroid.com) 的开放接口，**自己不存任何业务数据**。

浏览器不能直接请求上游（上游没有 CORS，鉴权又靠 cookie），所以这个项目在浏览器和上游之间充当「**代理 + 会话层**」——这决定了它的几乎所有架构选择。

---

## 第 1 层 · 30 秒看懂它长什么样

打开网站看到的是五个页签：

| 页签   | 路由        | 一眼看到什么                         |
| ------ | ----------- | ------------------------------------ |
| 博文   | `/`         | Banner 轮播 + 文章流                 |
| 项目   | `/project`  | 分类胶囊条 + 带封面的项目卡          |
| 公众号 | `/official` | 分类胶囊条 + 文章卡                  |
| 体系   | `/system`   | 目录宫格，点进去是二级目录的文章列表 |
| 我     | `/mine`     | 登录态 / 积分等级排名 / 语言 / 主题  |

几个容易被忽略但很重要的点：

- **导航有三种形态**，由视口宽度决定（`components/layout/app-shell.tsx`）：`<768px` 悬浮毛玻璃底栏（鸿蒙 1:1）、`768–1279px` 顶栏、`≥1280px` 左侧边栏。
- **登录只需要一次**：之后所有请求自动带会话，页面不用管。
- **点文章进的是「阅读模式」**：服务端把原文抓回来、净化成自己的 DOM，字号三档和进度浮标都能用；抓不到才退回 iframe。
- **`/lab` 是练习页合集**（计算器、待办、轮播…），不在主导航里，只能从 `/lab` 进入或直接输 URL。
- **全站没有静态页**。语言来自 cookie，CSP 需要每请求生成 nonce —— 两者都要求页面在请求时渲染。所以缓存全部做在**数据层**，而不是页面层。

技术栈一句话：Next.js 16（App Router）+ React 19 + TanStack Query v5（客户端数据）+ Zod v4（校验上游数据）+ Tailwind CSS v4 + next-intl。

---

## 第 2 层 · 功能地图：每个页面做什么

| 路由                       | 用户能做什么                                                                                                         | 数据来源（上游端点）                              | 对应鸿蒙               |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ---------------------- |
| `/`                        | 看 Banner（3s 自动轮播，滑出视口就停）；文章流窄屏单列、宽屏（≥1280px）两栏；触屏下拉刷新 / 桌面点刷新按钮；触底加载 | `/banner/json`、`/article/list/{page}/json`       | HomePage               |
| `/project`                 | 切分类（自动选中第一个）；看项目卡（左封面 + 标题摘要 + 作者时间）；分类加载失败与列表加载失败各有独立重试入口       | `/project/tree/json`、`/project/list/{page}/json` | Project                |
| `/official`                | 切公众号；看该公众号的文章流                                                                                         | `/wxarticle/chapters/json`、`/wxarticle/list/...` | 原版为占位             |
| `/system`                  | 看体系一级目录宫格（目录名 + 二级数量 + 二级名），点进二级                                                           | `/tree/json`                                      | System                 |
| `/tree/[chapterId]`        | 在二级目录间切换；每个目录独立分页；首屏由服务端预取                                                                 | 同上 + `/article/list/{page}/json?cid=`           | TreeDetail             |
| `/mine`                    | 看登录态（头像首字母、昵称、用户名、积分 / 等级 / 排名）；切换语言、主题；退出登录（二次确认）                       | `/user/lg/userinfo/json`                          | Mine                   |
| `/login` `/register`       | 登录 / 注册（用户名 ≥3、密码 ≥6、注册需两次一致）；已登录会自动跳回「我」                                            | `/user/login`、`/user/register`                   | WanLogin / WanRegister |
| `/article/web?url=&title=` | 阅读模式看文章；字号小 / 中 / 大；右侧自绘滚动条 + `N%` 进度浮标；菜单里「在新标签页打开」；顶栏常驻真实主机名       | `/api/reader`（服务端抓取）                       | WebDetail              |
| `/lab` + 9 个子页          | 计算器、尺寸转换、省市联动、幸运抽奖、待做列表、目标管理、轮播图、导航示例、网络测试（httpbin 演示）                 | 本地状态；网络测试页走 `/api/httpbin`             | 各练习页               |

还有一批「看不见但必须有」的页面与文件：

- `app/not-found.tsx`：主题化 404。
- `app/error.tsx` / `app/(main)/error.tsx` / `app/global-error.tsx`：三层错误边界（整页 / 只换内容区保留导航 / 根布局自己挂掉时的最后防线），共用 `components/wan/error-boundary-card.tsx`。
- `app/loading.tsx` / `app/(main)/loading.tsx`：路由切换时的骨架屏。
- `app/sitemap.ts` / `robots.ts` / `manifest.ts`：SEO 与「添加到主屏幕」（standalone 打开，贴近原生）。

---

## 第 3 层 · 一次点击的完整旅程

### 3.1 打开首页

```mermaid
sequenceDiagram
    participant B as 浏览器
    participant P as proxy.ts
    participant R as RSC（app/**）
    participant V as HomeView（客户端）
    participant A as /api/wan/[...path]
    participant U as wanandroid.com

    B->>P: GET /
    P->>R: 转发（带 x-request-id、x-nonce）
    P-->>B: 响应头：CSP(Report-Only) + request-id + HSTS（仅生产）
    R-->>B: HTML：导航外壳 + <HomeView/> 占位 + 带 nonce 的脚本
    B->>V: 水合后挂载
    V->>A: fetch /api/wan/banner/json
    V->>A: fetch /api/wan/article/list/0/json?page_size=30
    A->>U: 公共读：不带 cookie
    U-->>A: JSON
    A-->>V: JSON（进 Next 数据缓存 120s）
    V-->>B: Zod 校验 → 映射 → 渲染
```

要点：

1. **页面壳不取数**。`(main)/page.tsx` 只有十几行，直接渲染 `<HomeView/>`；数据由客户端 hooks 去拿。这样切页时外壳秒开。
2. **代理层做缓存**。`/api/wan` 判定这是「公共内容读」（GET 且不是 `user` 域），于是不读不写会话，结果进 Next 数据缓存 120 秒 —— 所有人共享同一份。
3. **每一步都有兜底**：上游挂了，代理返回 `200 + { wanError }`，页面显示可重试的错误态，导航照常可用。

### 3.2 点一篇文章

1. `HomeView` 调 `router.push('/article/web?url=…&title=…')`。
2. `article/web/page.tsx` 先用 `parseExternalUrl` 校验 `url`（只允许 http/https、禁止私网 / 回环主机），不合法直接 404 —— 否则本站会被当成「可信外壳」去装任意页面。
3. `WebDetailView` 请求 `/api/reader?url=…`。服务端依次做：主机白名单 → DNS 逐地址复检 → 抓取（流式 3MB 上限）→ 手动跟随重定向（≤5 跳，每跳重新校验）→ linkedom 解析 → 净化成白名单节点树；结果按 URL 缓存 1 小时。
4. 成功 → 阅读模式；失败（主机不在白名单 / 正文太短 / 超时）→ 回退 iframe（带 `sandbox` 与 `no-referrer`）。

---

## 第 4 层 · 代码地图：目录与分层

```
src/
├── proxy.ts              每一页请求进路由之前先过这里：CSP、request-id、HSTS
├── instrumentation*.ts   启动钩子：日志兜底、按需加载 Sentry
├── app/                  路由层：页面薄壳 + API 端点
├── views/                页面级视图（客户端组件，一个路由对应一个）
├── components/           可复用 UI：layout/（外壳）、wan/（业务组件）、ui/（shadcn 原子）
├── hooks/                数据 hooks + 手势 hooks
├── lib/                  纯逻辑，不依赖 React
└── i18n/                 文案与「哪个路由下发哪些文案」
```

依赖方向只有一条：**`views → hooks → lib`**，以及 `app → views / lib`。

| 层            | 职责                                         | 不该做                                       |
| ------------- | -------------------------------------------- | -------------------------------------------- |
| `app/**`      | 路由、参数校验、组合组件、`generateMetadata` | 不写业务逻辑、不直接拼上游 URL               |
| `views/**`    | 一个页面的 UI 与交互                         | 不直接 `fetch` 上游（走 hooks / api-client） |
| `hooks/**`    | TanStack Query 封装、手势                    | 不做 DTO→模型的转换（交给 `mappers/`）       |
| `lib/wan/**`  | 端点表、请求内核、DTO schema、映射、错误模型 | 不依赖 React                                 |
| `lib/reader/` | 外链策略、HTML 净化                          | 不做渲染                                     |

一条贯穿全项目的规矩：**上游数据必须先过 `lib/wan/types.ts` 的 Zod schema 再用**，不要 `as` 断言。关键字段（`id` / `title` / `link` / `over`）严格，错了就让请求内核 `wanRequest` 抛 `PARSE`；非关键字段（作者、描述、日期…）用 `.catch()` 兜底成空串，页面不崩。

---

## 第 5 层 · 五个核心机制

### 5.1 会话：登录态怎么保持

**问题**：上游用 cookie 鉴权，浏览器又不能直连上游。

**做法**：把上游的 cookie 合并成一个字符串，存进本站的 HttpOnly cookie `wan_auth`，由代理在需要时转发。

```
登录      浏览器 ──POST /api/wan/user/login──▶ 代理 ──表单原样透传──▶ 上游
                                              上游 set-cookie ◀──
                                              mergeCookies → 写 wan_auth（HttpOnly / lax / 30 天）
之后      user 域请求：wan_auth → Cookie 头转发；上游没下发新 cookie 就不写（不续期）
登出      上游把 cookie 置空 → 合并后为空 → 删 wan_auth
```

几个设计点：

- **只在 cookie jar 真的变化时才回写**（`lib/api/session.ts` 的 `resolveSessionUpdate`）。上游没下发就什么都不做，避免每次请求都重发 `Set-Cookie`。
- **公共内容与登录态彻底解耦**。文章、项目、Banner、体系这些 GET 不读也不写 `wan_auth`，所以才能全用户共享缓存。
- **`errorCode === -1001` 表示未登录**，`useUser` 把它映射成 `null`（而不是抛错），「我」页据此显示未登录卡。
- **HttpOnly**：浏览器脚本读不到 `wan_auth`，XSS 也偷不走会话；日志里也绝不记 cookie。

### 5.2 缓存：三层，各管各的

| 层               | 在哪                             | 键             | 时长             | 谁共享 |
| ---------------- | -------------------------------- | -------------- | ---------------- | ------ |
| Next 数据缓存    | `/api/wan` 代理的公共读          | 上游路径 + tag | 120s             | 全用户 |
| `unstable_cache` | 体系树 / 二级文章首屏 / 阅读模式 | 参数或文章 URL | 5min / 2min / 1h | 全用户 |
| TanStack Query   | 浏览器                           | `queryKey`     | `staleTime` 30s  | 单用户 |

**永不缓存**：`user` 域请求与所有写请求（会话不能共享）。

**主动驱逐**：上游返回 200 但不是 JSON（典型是 WAF 拦截页），代理立刻 `revalidateTag(tag, { expire: 0 })` 把这条路径的缓存清掉，避免拦截页被当成正常数据共享 120 秒。

### 5.3 列表：分页、竞态、触底、下拉刷新

- **分页**：`useInfiniteQuery` + `getNextPageParam`。规则是 `over === false 且本页有数据` 才算有下一页 —— **空页视为到底**，防止触底死循环。页码起点沿用上游约定：首页文章流与体系二级目录从 0 起，项目 / 公众号从 1 起。
- **竞态**：`cid` / `id` 进 `queryKey`。切分类时 key 变了，旧请求的结果自然落不到新 key 上，不需要手写「丢弃迟到响应」。
- **触底**：`useScrollEnd` 用 `IntersectionObserver` 观察列表底部的一个哨兵元素，配合 `hasNextPage && !isFetchingNextPage` 双守卫。哨兵元素被卸载再挂载（比如 loading 态切换）时会重新 observe。
- **下拉刷新**：`usePullToRefresh` 只在**页面处于顶部**（读 `window.scrollY`）时才跟手下拉；阈值 64px、阻尼 0.5、最大位移 80px。
- **取消**：所有 `queryFn` 把 TanStack 给的 `signal` 传给 `fetch`，组件卸载或切 key 时在途请求立即中止。

### 5.4 错误：一种类型贯穿全栈

`WanError`（`lib/wan/error.ts`）有六种 `kind`，每一层都只处理这一种错误类型：

| kind       | 什么时候                         | 用户看到（`errors.*`）         |
| ---------- | -------------------------------- | ------------------------------ |
| `network`  | 连不上                           | 网络连接失败，请检查网络后重试 |
| `timeout`  | 超时                             | 请求超时，请稍后再试           |
| `server`   | 上游 5xx                         | 服务器开小差了，请稍后再试     |
| `client`   | 4xx / 被代理拦下                 | 请求出错，请稍后再试           |
| `business` | 上游业务码非 0（如账号密码错误） | 直接显示 `errorMsg`            |
| `parse`    | 响应结构不符                     | 数据加载异常，请稍后再试       |

约定：**传输类错误在代理层被转成 HTTP 200 + `{ wanError }`**，浏览器端 `api-client` 再还原成 `WanError`。这样前端只需看响应体，不用区分「HTTP 层错误」和「业务错误」两套逻辑。只有代理自己拒绝的请求（403 白名单外、413 请求体过大、429 限流）才用真实状态码。

页面层统一三态：**加载骨架 → 错误态（可重试）→ 正常**。banner 失败是例外 —— 静默降级成空数组，不影响文章流。

### 5.5 阅读模式：把第三方文章变成自己的 DOM

**为什么不用 iframe 就够了**：跨域 iframe 内部滚动观测不到，所以自绘滚动条、进度浮标、字号缩放都做不了。

**怎么做**：`/api/reader` 服务端抓 HTML → 净化成白名单节点树（`lib/reader/sanitize.ts`）→ 浏览器用 `createElement` 渲染成自己的 DOM。

**七道安全关**（`lib/reader/url-policy.ts` + 路由）：

1. 协议只允许 http/https，禁止 URL 里内嵌凭据；
2. 禁止私网 / 回环 / 链路本地 / 云元数据地址（防 SSRF 打内网）；
3. 主机必须在白名单里（`READER_ALLOWED_HOSTS`，默认覆盖玩 Android 自有与国内技术社区）；
4. DNS 解析结果**逐个地址**复检（防 DNS rebinding 指向内网）；
5. 手动跟随重定向，最多 5 跳，**每一跳**重新过 1~4；
6. 流式读取，超过 3MB 立即中止（不是读完再判断）；
7. 渲染端**再校验一遍**：白名单外的标签不创建元素，`img` / `a` 只接受 http(s) 地址 —— 不盲信服务端响应。

任何一关不过就返回失败，客户端自动回退 iframe。顶栏始终显示真实主机名，因为 iframe 里装的是第三方页面，域名必须可见。

---

## 第 6 层 · 横切关注点：国际化 / 主题 / 安全 / 可观测

### 6.1 国际化

- 不用 `[locale]` 路由段。语言模式存在 cookie `app_language`（`system | zh | en`），`system` 时按 `Accept-Language` 推断。
- 在「我」页切换：Server Action 写 cookie + `router.refresh()`，**即时生效**（鸿蒙原版要冷启动，这是 Web 的刻意差异）。
- **按路由下发文案**（`i18n/namespaces.ts`）：根布局只下发外壳用的 4 个 namespace（`common` / `tabs` / `list` / `errors`），各路由用 `<RouteIntlProvider>` 追加自己的。漏发会被 `namespaces.test.ts` 的「可达性扫描」直接测出来。

### 6.2 主题

鸿蒙的 16 个调色板 token 只存在于 `app/globals.css` 的 CSS 变量（`--pal-*`，`:root` / `.dark` 两套），并直接映射到 shadcn 的语义变量。所以**改色只动一个文件**。明暗切换由 next-themes 管理。

### 6.3 安全

| 面         | 措施                                                                                                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CSP        | `proxy.ts` 每请求生成 nonce，同时写进请求头（Next 渲染时自动挂到它生成的脚本上）和响应头。默认 **Report-Only**，观察无误拦后再切 `enforce`                                  |
| 其它响应头 | `X-Content-Type-Options` / `X-Frame-Options` / `Referrer-Policy` / `Permissions-Policy`；生产 HSTS                                                                          |
| 开放代理   | `/api/wan` 只放行 6 个业务域前缀（先按 WHATWG 规则规范化再判定，防 `..`、编码点段、`//host` 绕过）；`/api/httpbin` 主机固定 + 5 条路径白名单 + 请求体 / 响应体 / 查询串上限 |
| SSRF       | 见 §5.5 的七道关                                                                                                                                                            |
| 会话       | `wan_auth` HttpOnly；日志不记 cookie / 请求体 / 完整 query                                                                                                                  |
| 限流       | 固定窗口计数。默认是单实例内存桶（只挡单实例突发）；配了 `UPSTASH_REDIS_REST_URL/TOKEN` 后所有实例 / 区域共享计数，Redis 异常时退回内存桶（fail-open）                      |
| 图片       | Banner 与项目封面走 `next/image` 优化器，`images.remotePatterns` 只放行 `www.wanandroid.com`；阅读模式里的外站图片地址不可预知，用原生 `<img>`                              |

各端点的限流配额：代理与阅读器 120 次/分、httpbin 30、健康深检查 10、CSP 上报 30、Web Vitals 60（都按客户端 IP）。

### 6.4 可观测

- **结构化日志**：单行 JSON，事件名约定 `<域>.<动作>`（`wan.proxy`、`wan.proxy.error`、`csp.violation`、`web-vitals`、`server.request_error`…），级别由 `LOG_LEVEL` 控制。
- **request-id**：每个请求有 `x-request-id`（客户端可自带），响应头和日志里都有，排查时用它把一条链路串起来。
- **健康检查**：`/api/health` 默认浅检查（零上游开销，可高频轮询）；`?deep=1` 用 5 秒预算探一次上游，异常返回 503 `degraded` —— 用来区分「本站挂了」和「上游挂了」。
- **Web Vitals**：客户端 `useReportWebVitals` → `sendBeacon` → `/api/vitals`（只接受 TTFB / FCP / LCP / INP / CLS）。
- **CSP 违规上报**：Report-Only 期间浏览器把违规 POST 到 `/api/csp-report`，服务端只记必要字段（`document-uri` / `blocked-uri` 一律去掉 query，可能带 token）并打 `csp.violation` 日志。
- **Sentry（可选）**：没配 DSN 时 SDK 根本不加载；配了才由 `instrumentation.ts` / `instrumentation-client.ts` 动态引入。

---

## 第 7 层 · 测试与门禁

**33 个测试文件 / 317 个用例**，分五类：

| 类型 | 位置                                                 | 测什么                                                                                                    |
| ---- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 单元 | `src/lib/**/*.test.ts`、`src/hooks/*.test.tsx`       | 请求内核、会话、cookie 合并、错误模型、DTO schema、映射、URL 策略、净化、CSP、限流、日志、hooks           |
| 集成 | `src/app/api/**/route.test.ts`、`src/proxy.test.ts`  | 直接调用 Route Handler / Proxy，mock 上游 fetch 与 DNS：白名单、缓存分层、会话、体积上限、限流、SSRF 边界 |
| 组件 | `src/views/*.test.tsx`                               | 「我」页登录态三态、文章详情（阅读模式 / 回退 / 纵深防御）                                                |
| 契约 | `upstream-policy.test.ts`、`i18n/namespaces.test.ts` | 端点表 ↔ 代理白名单 ↔ 缓存分层；页面 ↔ 客户端文案 namespace                                               |
| 冒烟 | `e2e/smoke.spec.ts`（Playwright）                    | 真实 Chromium + `next start`：健康检查、五个页签、CSP 响应头、「我」页                                    |

**覆盖率门槛**（`vitest.config.mts`）按目录设下限：请求内核 / 会话 / 净化 / URL 策略 / 限流 / CSP / hooks 掉覆盖就红。

**CI**（`.github/workflows/ci.yml`）：`lint → typecheck → test:coverage → npm audit --omit=dev → build`；另有非阻塞的 Playwright 冒烟 job。

本地四道门禁：

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

---

## 第 8 层 · 动手改：常见任务手册

### 加一个页签

导航是配置驱动的，**导航组件本身不用改**：

1. `src/lib/config/tabs.ts`：
   - `TabPage` 联合类型加一个键，`TAB_ROUTES` 加 `page → 路由` 映射；
   - `TabIconKey` 联合类型加一个键，`TAB_ICONS` 注册表加一行（类型约束会强制补齐；运行期 `tabIcon()` 对未注册 key 返回 `null` 并跳过）；
   - `TABS_CONFIG` 加一条（`title` 是 i18n key、`icon` 是注册表 key、`page`、`href`）。
2. `src/i18n/messages/{zh,en}.ts` 的 `tabs` 加一个 key；
3. `src/app/(main)/<新页>/page.tsx` + `src/views/<新页>-view.tsx`；
4. `src/i18n/namespaces.ts` 的 `ROUTE_NAMESPACES` 加路由前缀（如果用到了新 namespace）。

### 加一个上游接口

1. `src/lib/wan/endpoints.ts` 加端点函数（**路径只在这里出现**）；
2. `src/lib/wan/types.ts` 加 Zod schema（想清楚哪些字段严格、哪些兜底）；
3. `src/lib/wan/mappers/<域>.ts` 加映射函数；
4. `src/hooks/wan-queries.ts` 加 hook（记得传 `signal`）；
5. `src/lib/wan/upstream-policy.test.ts` 的 `samples` 补一条 —— 契约测试要求「端点表里的每个函数都出现在样本中」，并检查它是否在代理白名单内、是否被误标成可公共缓存。如果新端点需要一个新的业务域前缀，还要同步 `ALLOWED_UPSTREAM_PREFIXES` 与该测试里的前缀清单。

### 加一个页面

1. `src/app/…/page.tsx` 薄壳 + `src/views/…-view.tsx`；
2. 用到新文案 namespace 时在 `ROUTE_NAMESPACES` 登记，页面里用 `<RouteIntlProvider>` 包住；
3. `namespaces.test.ts` 的「可达性扫描」会自动守护，不用手写清单。

### 改主题色

只动 `src/app/globals.css` 的 `--pal-*`（刻意不做独立的 TS 调色板文件，避免两份漂移）。

### 加一个环境变量

`src/lib/config/env.ts` 的 zod schema 加一项（带默认值）+ `.env.example` 写一行说明。浏览器侧需要的常量不要放进 `env.ts`，否则会被打进客户端包。

### 线上排查

1. `GET /api/health` 看本站是否正常；`?deep=1` 看上游是否可达；
2. 用响应头里的 `x-request-id` 去日志里捞这条链路；
3. 常见事件：`wan.proxy.error`（上游失败）、`wan.proxy.blocked`（白名单拦截）、`wan.proxy.non_json`（上游返回拦截页）、`csp.violation`（CSP 误拦）。

### 把 CSP 切到 enforce

先部署 Report-Only，观察 `/api/csp-report` 的 `csp.violation` 日志确认没有误拦（重点看 `style-src` 与第三方 iframe），再把环境变量 `CSP_MODE` 设为 `enforce`。

---

## 第 9 层 · 术语表

| 词               | 在本项目里的意思                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------- |
| RSC              | React Server Component，服务端渲染的组件。本项目里页面壳是 RSC，视图是客户端组件         |
| Route Handler    | `app/api/**/route.ts`，Next 的 API 端点。本项目的代理、健康检查、上报端点都是它          |
| `proxy.ts`       | Next 16 里 `middleware` 的新名字，在请求进路由之前统一处理（CSP / request-id / HSTS）    |
| DTO              | 上游返回的原始数据结构，在 `lib/wan/types.ts` 里用 Zod 描述                              |
| `queryKey`       | TanStack Query 的缓存键。`["wan","user"]` 就是登录态                                     |
| nonce            | 一次性随机数，写进 CSP 头和 `<script nonce>`，只有带对 nonce 的脚本才执行                |
| CSP              | Content-Security-Policy，限制页面能加载 / 执行什么资源。Report-Only 表示只上报不拦截     |
| SSRF             | 服务端请求伪造：让服务器去请求它本不该访问的地址（比如内网）。阅读模式抓取是重点防护对象 |
| `unstable_cache` | Next 的跨请求缓存函数。体系树和阅读模式用它做全用户共享缓存                              |
| tag              | 缓存标签。`revalidateTag(tag)` 可以按标签精准驱逐                                        |
| fail-open        | 保护机制自己出故障时选择放行而不是拦截。限流拿不到 IP 或 Redis 不可达时就是这样          |

---

## 延伸阅读

- [ARCHITECTURE.md](./ARCHITECTURE.md) —— 面向维护者的完整架构说明（分层职责表、路由地图、与鸿蒙工程的映射、已知约束）
- [CI-AND-GITHUB.md](./CI-AND-GITHUB.md) —— 门禁、CI 配置、推送与查看构建状态
- `.env.example` —— 全部可调环境变量及含义
