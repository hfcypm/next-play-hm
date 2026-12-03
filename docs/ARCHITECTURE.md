# next-play 项目架构说明

> 仿「玩 Android」客户端 · 鸿蒙工程 PlayHM（`/Users/wendell/wendell/learn/HM/Stage1/Calculator`，入口页 PlayHM）的 **Next.js 1:1 复刻**。
> 本文档面向后续维护者，说明整体架构、分层职责与关键设计决策。**以代码为准**：本文与实现不一致时，请改本文。

## 1. 项目定位

- **目标**：把鸿蒙 ArkTS 工程 PlayHM 的页面、交互、状态管理语义逐一映射到 Web，做到 1:1 复刻；同时按 Web 习惯做 PC 端适配（三断点导航、内容限宽）。
- **后端**：不自建服务端，全部数据来自 [wanandroid.com](https://www.wanandroid.com) 开放接口；因上游无 CORS 且靠 cookie 鉴权，**所有请求必须经本站服务端代理**转发。
- **归属声明**：文章、项目等数据与内容版权归 [玩 Android 官网](https://www.wanandroid.com/) 所有，本项目仅供学习交流，不作商业用途。
- **性质**：cookie 会话驱动的动态渲染应用（登录态、语言、主题都挂在 cookie / 客户端状态上），未启用 `cacheComponents` 静态壳模型（见 `next.config.ts` 与 `src/app/layout.tsx` 注释）。

## 2. 技术栈

| 层             | 选型                                              | 说明                                                                               |
| -------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 框架           | Next.js **16.4.6**（App Router）+ React 19.3      | `next dev/build` 默认 Turbopack；`middleware` 已更名为根级 `proxy.ts`              |
| 样式           | Tailwind CSS **v4** + `tw-animate-css`            | v4 经 `next.config.ts` 的 `turbopack.rules["*.css"]` loader 接入，**该配置不可删** |
| 组件库         | shadcn（radix-nova 风格，`radix-ui` 1.8）+ CVA    | 仅 `src/components/ui/*` 原子组件                                                  |
| 数据（客户端） | TanStack Query **v5**                             | 分页游标、竞态隔离、缓存失效、取消信号透传                                         |
| 校验           | Zod v4                                            | 上游 DTO schema 校验（`lib/wan/types.ts`）                                         |
| 国际化         | next-intl v4                                      | 无 `[locale]` 路由段，cookie 切换即时生效；按路由下发 namespace（§5.6）            |
| 主题           | next-themes                                       | system / light / dark 三态                                                         |
| 动效 / 轮播    | motion、embla-carousel（+ autoplay）              | 下拉刷新、Banner 轮播                                                              |
| 通知           | sonner                                            | toast 顶部长条                                                                     |
| 阅读模式       | linkedom                                          | 服务端解析第三方 HTML → 白名单节点树（`lib/reader/sanitize.ts`）                   |
| 可观测         | 结构化 JSON 日志 + Web Vitals + Sentry（可选）    | Sentry 仅在配置了 DSN 时动态加载（§5.8）                                           |
| 限流           | 内存滑动窗口 / Upstash Redis REST（可选，无 SDK） | 多实例或多区域部署时配 Upstash 共享计数（§5.7）                                    |
| 测试           | Vitest 5 + Testing Library + happy-dom            | 单元 / 集成（Route Handler）/ 契约测试 + 覆盖率门槛；Playwright 冒烟 E2E（§5.9）   |

脚本：`npm run dev` / `build` / `start` / `lint` / `typecheck` / `test` / `test:coverage` / `test:watch` / `format`。
Node 版本：`engines.node >= 22`（`.nvmrc` 固定 22，CI 同版本）。

## 3. 目录结构总览

```
src/
├── proxy.ts                   # ★ Proxy（Next 16 的 middleware）：nonce CSP + x-request-id + 生产 HSTS
├── instrumentation.ts         # 服务端启动钩子：按需加载 Sentry；onRequestError 统一打日志
├── instrumentation-client.ts  # 客户端启动钩子：按 NEXT_PUBLIC_SENTRY_DSN 动态加载 Sentry
├── app/                       # 路由层（RSC 页面 = 薄壳，只做取数与组装）
│   ├── layout.tsx             # 根布局：字体 / NextIntlClientProvider(shared) / Providers / Toaster / WebVitals
│   ├── (main)/                # 主应用路由组：共用 AppShell 响应式外壳
│   │   ├── page.tsx           #   /         首页（博文流）
│   │   ├── project/ official/ system/ mine/
│   │   ├── error.tsx          #   分组级错误边界（复用 ErrorBoundaryCard）
│   │   └── loading.tsx
│   ├── login/  register/      # 登录/注册（全屏页，无外壳）
│   ├── article/web/           # 文章详情页（阅读模式 / iframe 回退）
│   ├── tree/[chapterId]/      # 体系二级列表页（唯一保留 RSC 预取的页面）
│   ├── lab/                   # 练习页入口 + 9 个练习，不进主导航
│   ├── error.tsx / global-error.tsx / not-found.tsx / loading.tsx
│   ├── sitemap.ts / robots.ts / manifest.ts
│   ├── actions/settings.ts    # Server Action：写 app_language cookie
│   └── api/
│       ├── wan/[...path]/     # ★ wanandroid 代理（会话中枢，见 §5.2）
│       ├── reader/            # 阅读模式抓取代理（SSRF 防护见 §5.7）
│       ├── httpbin/[...path]/ # 受限 httpbin 代理（Lab 网络测试页演示）
│       ├── health/            # 健康检查（浅检查 / ?deep=1 深检查）
│       ├── csp-report/        # CSP 违规上报（Report-Only 阶段的「眼睛」）
│       └── vitals/            # Web Vitals 采集
├── views/                     # 页面级视图（对应鸿蒙 @Component 页面）
│   ├── home-view / project-view / official-view / system-view / mine-view
│   ├── tree-detail-view / web-detail-view
│   └── auth-shell / login-form / register-form   # 登录注册拆三个文件：路由级代码分割
├── components/
│   ├── layout/                # AppShell + top-nav / bottom-bar / sidebar-nav / page-footer
│   ├── wan/                   # 业务组件：article-card、banner-carousel、glass-card、pill-tabs、
│   │                          #   pull-refresh、list-footer、states、page-title、
│   │                          #   scroll-bar-indicator（rAF 节流）、error-boundary-card
│   ├── i18n/route-intl-provider.tsx  # 路由级 namespace 下发（服务端组件）
│   ├── observability/web-vitals.tsx  # useReportWebVitals → /api/vitals
│   ├── lab/lab-shell.tsx      # Lab 页共用外壳
│   ├── icons/hm-icons.tsx     # 鸿蒙图标复刻（含 TAB_ICONS 注册表引用）
│   ├── ui/                    # shadcn 原子组件（cn 统一从 @/lib/utils 导入）
│   └── providers.tsx          # QueryClientProvider + ThemeProvider
├── hooks/
│   ├── wan-queries.ts         # ★ 客户端数据 hooks（对应鸿蒙 4 个 ViewModel）
│   ├── use-pull-to-refresh.ts # 下拉刷新手势（读 window.scrollY 判断是否在顶部）
│   └── use-scroll-end.ts      # 触底加载哨兵（回调 ref，节点换新自动重新 observe）
├── lib/
│   ├── wan/                   # ★ wanandroid 访问层（见 §5.1）
│   │   ├── client.ts          #   服务端上游客户端（超时/重试/退避/总预算/响应上限）
│   │   ├── api-client.ts      #   浏览器侧助手（走 /api/wan 代理，25s 超时，signal 透传）
│   │   ├── endpoints.ts       #   端点注册表（唯一路径来源，分页大小常量）
│   │   ├── upstream-policy.ts #   代理白名单 + 公共/会话域判定（契约测试守护）
│   │   ├── cookies.ts         #   mergeCookies（空值=删除）
│   │   ├── error.ts           #   WanError（network/timeout/server/client/business/parse）
│   │   ├── error-message.ts   #   错误 → 用户可读文案（i18n key）
│   │   ├── types.ts           #   Zod DTO schema（关键字段严格、非关键字段兜底）
│   │   ├── models.ts          #   领域模型
│   │   ├── mappers/           #   按域拆分：article / banner / project / tree / user / wxarticle
│   │   └── server/tree.ts     #   体系域服务端取数（unstable_cache 5min / 2min）
│   ├── reader/                # 阅读模式：url-policy（外链/私网/白名单）+ sanitize（HTML→节点树）
│   ├── api/session.ts         # wan_auth cookie 常量 + resolveSessionUpdate（写回策略）
│   ├── config/env.ts          # 服务端环境变量（zod 校验 + 默认值），.env.example 有逐项说明
│   ├── config/tabs.ts         # ★ 配置驱动页签（对应 play_tabs.json）
│   ├── http/read-body.ts      # 带上限的流式读取（请求体 / 上游响应体 / 第三方 HTML）
│   ├── observability/         # logger（结构化 JSON）/ rate-limit / sentry
│   ├── security/csp.ts        # CSP 构造（纯函数）
│   └── utils.ts               # cn() 的唯一导出点
└── i18n/
    ├── config.ts              # locale/语言模式定义（cookie 'app_language'）
    ├── request.ts             # next-intl 服务端请求配置
    ├── namespaces.ts          # ★ 路由 → namespace 映射 + pickMessages
    └── messages/{zh,en}.ts    # 文案包（15 个 namespace）
```

## 4. 整体数据流

```
                         ┌──────────────── 浏览器 ────────────────┐
  views/*  ──► hooks/wan-queries ──► lib/wan/api-client ──► fetch /api/wan/*
                                                             │
                         ┌────────────── Next.js 服务端 ───────┴──────────┐
                         │  proxy.ts（CSP / request-id / HSTS）           │
                         │  /api/wan/[...path] ──► lib/wan/client ──► 上游 │
                         │  /api/reader        ──► linkedom + sanitize     │
                         │  tree/[chapterId] (RSC) ──► lib/wan/server/tree │
                         └────────────────────────────────────────────────┘
```

两条取数通道：

1. **客户端代理（主通道）**：所有 Tab 页的列表、分页、刷新、登录都走 `api-client.ts → /api/wan/*`。公共内容的缓存在代理层（Next 数据缓存，120s，全用户共享）；页面壳保持轻量，切页秒开。
2. **RSC 预取（仅体系二级页）**：`tree/[chapterId]` 在服务端用 `lib/wan/server/tree.ts` 读体系树与首屏文章（`unstable_cache` 5min / 2min），以 `initialData` 注入 `TreeDetailView`。其余页面不再在 RSC 里跨境回源。

## 5. 核心子系统

### 5.1 wanandroid 访问层（`src/lib/wan/`）

复刻鸿蒙 `wanClient + 拦截器链` 的语义，按职责分层：

| 文件                 | 职责                                                                                                                                                                                                                           | 对应鸿蒙                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| `client.ts`          | 服务端上游客户端：单次读超时 15s；**仅幂等 GET 且 network/timeout 错误才重试**，指数退避 500ms×2ⁿ + ≤250ms 抖动，最多 2 次；总预算 20s；POST 立即抛错防重复提交；响应体上限 5MB；`errorCode !== 0` 统一抛 `WanError(BUSINESS)` | `setReadTimeout(15000)`、`RetryInterceptor(2, 500)` |
| `endpoints.ts`       | 端点注册表：路径 + 分页大小（30）的唯一来源                                                                                                                                                                                    | 各 Repository 里散落的路径常量                      |
| `upstream-policy.ts` | 代理放行的业务域白名单 + 公共/会话域判定；内部按 WHATWG URL 规范化后再判定（防 `..`、编码点段、主机逃逸绕过）                                                                                                                  | —（Web 侧新增的防护层）                             |
| `api-client.ts`      | 浏览器侧助手：同源凭证、25s 超时、调用方 `signal` 透传（取消抛 `AbortError`，TanStack 识别为取消）、代理 `wanError` 还原为 `WanError`                                                                                          | —                                                   |
| `cookies.ts`         | `mergeCookies`：合并 set-cookie，**空值=删除**语义                                                                                                                                                                             | `CookieInterceptor`                                 |
| `error.ts`           | `WanError`（kind: network / timeout / server / client / business / parse），调用方只需 catch 一种类型                                                                                                                          | 统一异常外壳                                        |
| `types.ts`           | Zod DTO schema：关键字段（id/title/link/over）严格，非关键字段 `.catch()` 兜底                                                                                                                                                 | 接口 Bean                                           |
| `models.ts`          | 领域模型（Article、ProjectItem、User…）                                                                                                                                                                                        | 数据类                                              |
| `mappers/`           | 每个域一个文件：**只做 DTO→Model 映射**（不再拼端点、不再取数）                                                                                                                                                                | Repository                                          |
| `server/tree.ts`     | 体系域服务端取数 + `unstable_cache`（tag `wan-public`）                                                                                                                                                                        | TreeRepository                                      |

### 5.2 代理与会话（`/api/wan` + cookie jar）

`src/app/api/wan/[...path]/route.ts` 是**整个鉴权体系的中枢**，复刻鸿蒙 `CookieInterceptor` 会话语义：

1. 读取 HttpOnly cookie `wan_auth`（内容 = wanandroid cookie 合并串）→ 作为 `Cookie` 头转发上游；
2. 收集上游 `set-cookie` → `mergeCookies` 合并（空值=删除）；
3. `resolveSessionUpdate` 决定回写：**仅在 jar 真的变化时**才写 `wan_auth`（HttpOnly / lax / 30 天 / 生产 secure）；合并后为空 → 删除 cookie；部分清空 → 写剩余值；
4. 上游 JSON 与业务码**原样透传**；传输类错误转为 HTTP 200 + `{ wanError: { kind, code, message } }`，浏览器端 `api-client.ts` 据此还原 `WanError`。

缓存与防护分层（Route Handler 不受页面段 `force-dynamic` 影响，缓存在这一层真正生效）：

- **公共内容域 GET**（`article` / `banner` / `tree` / `project` / `wxarticle`）与登录态彻底解耦：不读、不写、不续期 `wan_auth`，走 Next 数据缓存 `revalidate 120s` + 按路径 tag。
- **用户态域（`user`）与所有写请求**：恒 `no-store`，转发 cookie。
- 上游 200 但不是 JSON（WAF 拦截页）：立即 `revalidateTag(tag, { expire: 0 })` 驱逐该路径缓存。
- 请求体上限 64KB（流式累计，超限即中止）；限流 120 次/分/IP；每个响应带 `x-request-id`。

约定：`errorCode === -1001` 表示未登录（`useUser` 映射为 `null`）。表单参数（登录/注册）与 JSON body 均直接透传。

### 5.3 数据获取策略（对应鸿蒙 ViewModel）

`src/hooks/wan-queries.ts` 用 TanStack Query 复刻鸿蒙 4 个 ViewModel 的状态语义：

- 分页统一用 `useInfiniteQuery`：`cid`/`id` 进 queryKey，切分类天然竞态隔离（对应 ProjectViewModel 迟到响应丢弃）；触底加载由 `useScrollEnd` 哨兵 + `hasNextPage && !isFetchingNextPage` 双守卫；**空 datas 视为到底**（防触底死循环）。
- 降级策略：banner 失败静默降级为空数组（对应 HomeViewModel）；文章失败保留旧列表，仅空列表时展示错误态。
- 登录态：`useUser`（-1001 → null）、`useLogin` / `useRegister` / `useLogout` mutation，成功/失败都失效 `["wan","user"]` 缓存（对应「请求失败也照样清本地」）。
- 所有 `queryFn` 把 TanStack 的 `signal` 传给 `api-client`：卸载或切 key 时在途请求立即中止。
- 全局 QueryClient 配置：`refetchOnWindowFocus: false`、`retry: 1`、`staleTime: 30s`，数据新鲜度由页面显式刷新（下拉刷新/切页签）驱动。

### 5.4 布局系统与配置驱动页签

**AppShell 三断点**（`src/components/layout/app-shell.tsx`，Tailwind 断点互斥显隐）：

| 视口           | 形态                                                    |
| -------------- | ------------------------------------------------------- |
| `< 768px`      | 悬浮毛玻璃**底栏**（鸿蒙 1:1 复刻），主内容预留 `pb-24` |
| `768 – 1279px` | **顶栏**（内容 `max-w-5xl mx-auto` 限宽）               |
| `≥ 1280px`     | 左侧**边栏**（220px，主内容 `xl:pl-[220px]` 让位）      |

页签配置在 `src/lib/config/tabs.ts`：`TABS_CONFIG`（title = i18n key、icon = 图标注册表 key、page = 分发键、href = Web 路由）对应鸿蒙 `resources/rawfile/play_tabs.json` + `TAB_ICONS`。**新增页签 = 配置加一条 + 图标注册表加一行 + i18n 加一个 key**，未注册的图标 key 返回 null 跳过该条（与鸿蒙校验一致）。

**二级页刻意放在 `(main)` 路由组之外**：`/login`、`/register`、`/article/web`、`/tree/[chapterId]` 无 AppShell，对应鸿蒙 NavDestination 全屏覆盖语义；PC 适配靠内容限宽。

### 5.5 主题与调色板

鸿蒙工程 `rawfile/theme_palette.json` 的 **18 个调色板 token** 只存在于 `src/app/globals.css` 的 CSS 变量（`:root` / `.dark` 两套，`--pal-*`），并**直接映射到 shadcn 语义变量**（`--card` / `--primary` / `--border` …），使 shadcn 组件自动跟随鸿蒙调色板；`pal-*` 经 `@theme inline` 暴露为工具类（如 `bg-pal-bar`）。

> 刻意**不做**独立 TS palette 文件，防止调色板出现 CSS/TS 双份漂移——改色只动 `globals.css` 一处。

明暗模式切换由 next-themes 管理（class 策略，system/light/dark 三态，对应鸿蒙 ThemeManager）。

### 5.6 国际化与按路由下发 namespace

next-intl，但**不使用 `[locale]` 路由段**：语言模式存 cookie `app_language`（`system | zh | en`，对应鸿蒙 Mine 页语言菜单与 Preferences `LANG_KEY`），`system` 时按 `Accept-Language` 请求头推断。切换走 Server Action `setAppLanguage`（`src/app/actions/settings.ts`）写 cookie + `router.refresh()`，**即时生效**（鸿蒙原版需冷启动等待，此为 Web 的刻意差异）。文案包在 `src/i18n/messages/{zh,en}.ts`。

**按路由下发**（`src/i18n/namespaces.ts`）：根布局只把外壳/通用 namespace（`common` / `tabs` / `list` / `errors`）放进 `NextIntlClientProvider`；各路由用服务端组件 `<RouteIntlProvider namespaces={…}>` 追加自己的 namespace（next-intl 的嵌套 Provider 是「替换」而非「合并」，所以它会带上 shared + 路由专属）。`namespaces.test.ts` 会从每个 `page.tsx` 出发沿 import 递归扫描客户端组件用到的 namespace，漏下发直接测试失败。

### 5.7 安全边界

| 面               | 措施                                                                                                                                                                                                                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CSP              | `proxy.ts` 每请求生成一次性 nonce，同时写入请求头（Next 渲染时自动挂到它生成的脚本上）与响应头。模式由 `CSP_MODE` 控制：`report-only`（默认）→ `enforce` → `off`。`script-src` 用 nonce + `'strict-dynamic'`；`style-src` 刻意不带 nonce（否则浏览器忽略 `'unsafe-inline'`，React 内联样式全被拦）。API 路由不下发 CSP。 |
| CSP 灰度         | Report-Only 期间浏览器把违规 POST 到 `/api/csp-report`（16KB 上限、限流、去掉 query 后打 `csp.violation` 日志）。**确认无误拦后**再把 `CSP_MODE` 切到 `enforce`。                                                                                                                                                        |
| 其它响应头       | `next.config.ts`：`X-Content-Type-Options` / `X-Frame-Options` / `Referrer-Policy` / `Permissions-Policy`；`proxy.ts`：生产 HSTS。                                                                                                                                                                                       |
| 开放代理         | `/api/wan` 只放行 6 个业务域前缀（规范化后判定）；`/api/httpbin` 主机固定 + 5 条路径白名单 + 请求体 16KB / 响应 128KB / 查询串 512 字符上限。                                                                                                                                                                            |
| SSRF（阅读模式） | `/api/reader`：协议 http/https、禁内嵌凭据、禁私网/回环/链路本地/元数据主机；主机白名单 `READER_ALLOWED_HOSTS`；DNS 逐地址复检（防 rebinding）；手动重定向 ≤5 跳且每跳重新校验；流式 3MB 上限。                                                                                                                          |
| 阅读模式渲染     | `sanitize.ts` 只产出白名单标签/属性；`web-detail-view.tsx` 渲染端**再校验一遍**（白名单外标签不创建元素、只接受 http(s) URL），不信任服务端响应。                                                                                                                                                                        |
| 会话             | `wan_auth` 为 HttpOnly cookie，浏览器脚本读不到；日志不记录 cookie / 请求体 / 完整 query。                                                                                                                                                                                                                               |
| 限流             | 固定窗口计数（`lib/observability/rate-limit.ts`）。未配置 Upstash 时是单实例内存桶（只能挡单实例突发）；配置 `UPSTASH_REDIS_REST_URL/TOKEN` 后所有实例/区域共享计数，Redis 异常时退回内存桶（fail-open）。拿不到客户端 IP 时放行。                                                                                       |
| 图片优化器       | `images.remotePatterns` 只放行 `www.wanandroid.com`（外站图片走原生 `<img>`）。                                                                                                                                                                                                                                          |

### 5.8 可观测性

- **结构化日志**：`lib/observability/logger.ts` 单行 JSON → stdout/stderr，级别由 `LOG_LEVEL` 控制。事件名约定：`<域>.<动作>`（`wan.proxy`、`wan.proxy.error`、`csp.violation`、`web-vitals`、`server.request_error` …）。
- **request-id**：`proxy.ts` 生成或透传 `x-request-id`，代理日志与响应头都带它；`instrumentation.ts` 的 `onRequestError` 把未捕获的服务端错误统一打日志（不记 headers / body）。
- **健康检查**：`/api/health` 默认浅检查（零上游开销，可高频轮询）；`?deep=1` 用 5s 预算探测一次上游，异常返回 503 `degraded`（独立限流 10 次/分）。
- **Web Vitals**：`components/observability/web-vitals.tsx`（`useReportWebVitals`）经 `sendBeacon` 上报到 `/api/vitals`，只接受 TTFB/FCP/LCP/INP/CLS。
- **Sentry（可选）**：未配置 `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` 时 SDK 根本不加载；配置后服务端由 `instrumentation.ts`、客户端由 `instrumentation-client.ts` 动态加载。

### 5.9 测试策略

| 层次     | 位置                                                                 | 覆盖内容                                                                                                            |
| -------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 单元     | `src/lib/**/*.test.ts`、`src/hooks/*.test.tsx`                       | 请求内核、会话写回、cookie 合并、错误模型、DTO schema、映射、URL 策略、净化、CSP、限流、日志、Sentry 接入口、hooks  |
| 集成     | `src/app/api/**/route.test.ts`、`src/proxy.test.ts`                  | 直接调用 Route Handler / Proxy，mock 上游 fetch 与 DNS：白名单、缓存分层、会话、错误透传、体积上限、限流、SSRF 边界 |
| 组件     | `src/views/*.test.tsx`                                               | 「我的」登录态三态、文章详情（阅读模式 / iframe 回退 / 纵深防御）                                                   |
| 契约     | `src/lib/wan/upstream-policy.test.ts`、`src/i18n/namespaces.test.ts` | 端点表 ↔ 代理白名单 ↔ 缓存分层；页面 ↔ 客户端 namespace 下发                                                        |
| 冒烟 E2E | `e2e/smoke.spec.ts`（Playwright）                                    | 真实 Chromium + `next start`：健康检查、五个 Tab、CSP 响应头、「我的」页                                            |

覆盖率门槛在 `vitest.config.mts`（按目录设 statements / branches / functions / lines 下限），CI 跑 `npm run test:coverage`。

## 6. 路由地图速查

| 路由                                     | 归属     | 说明                                                   |
| ---------------------------------------- | -------- | ------------------------------------------------------ |
| `/`                                      | `(main)` | 首页博文流（Banner + 文章混合流，下拉刷新 + 触底加载） |
| `/project` `/official` `/system` `/mine` | `(main)` | 项目 / 公众号 / 体系 / 我的                            |
| `/login` `/register`                     | 独立全屏 | 登录 / 注册（注册即登录）                              |
| `/article/web?url=…&title=…`             | 独立全屏 | 文章详情（阅读模式，失败回退 iframe）                  |
| `/tree/[chapterId]`                      | 独立全屏 | 体系二级列表（RSC 预取）                               |
| `/lab` + 9 个子页                        | Lab 外壳 | 练习页复刻，不进主导航                                 |
| `/api/wan/[...path]`                     | API      | wanandroid 代理（会话中枢）                            |
| `/api/reader?url=…`                      | API      | 阅读模式抓取（白名单 + SSRF 防护 + 按 URL 缓存）       |
| `/api/httpbin/[...path]`                 | API      | 受限 httpbin 代理（Lab 网络测试演示）                  |
| `/api/health`                            | API      | 健康检查（`?deep=1` 深检查）                           |
| `/api/csp-report` `/api/vitals`          | API      | CSP 违规上报 / Web Vitals 采集                         |

## 7. 与鸿蒙工程的映射

| 鸿蒙（HM/Stage1/Calculator）             | 本仓库                                                 |
| ---------------------------------------- | ------------------------------------------------------ |
| 页面 `@Component`（HomePage…）           | `src/views/*-view.tsx` + `src/app/(main)/*/page.tsx`   |
| `Tabs` + `play_tabs.json` + `TAB_ICONS`  | `AppShell` + `lib/config/tabs.ts`                      |
| `NavDestination` 全屏覆盖                | `(main)` 组之外的全屏路由                              |
| `wanClient` + 拦截器链                   | `lib/wan/client.ts`（服务端）+ `/api/wan` 代理（会话） |
| `CookieInterceptor` + Prefs `wan_cookie` | cookie jar `wan_auth`（HttpOnly）+ `mergeCookies`      |
| 4 个 ViewModel                           | `hooks/wan-queries.ts`（TanStack Query）               |
| `theme_palette.json` 18 token            | `globals.css` 的 `--pal-*`（唯一来源）                 |
| ThemeManager / 语言菜单                  | next-themes / next-intl + `app_language` cookie        |
| AppStorage `wanLogged` / `wanUser`       | `["wan","user"]` query（null = 未登录）                |

## 8. 已知约束与注意事项

1. **`turbopack.rules["*.css"]` 不可删**：Next 16.4 模板中 Tailwind v4 依赖该 loader 配置，删掉会导致 CSS 模块解析失败（`next.config.ts`）。
2. **`app/page.tsx` 与 `(main)/page.tsx` 会静默冲突**：create-next-app 的模板残留页优先，必须删除前者（现已删除，勿再新增根级 `page.tsx`）。
3. **未启用 `cacheComponents`**：cookie 会话驱动的动态渲染应用，静态壳模型不适用；nonce CSP 也要求页面在请求时渲染。
4. **跨域限制是架构前提**：wanandroid 无 CORS，任何直接从浏览器请求上游的写法都不可行，必须经代理。
5. **上游无官方类型**：所有响应必须过 `lib/wan/types.ts` 的 Zod schema 再使用，不要绕过校验直接 `as` 断言。
6. **不要给 `/api/wan` 路由加 `force-dynamic`**：Route Handler 的数据缓存要靠默认行为生效；会话类请求已经显式 `no-store`。
7. **CSP 切换**：`CSP_MODE` 默认 `report-only`。切 `enforce` 前先观察 `/api/csp-report` 的日志，确认没有误拦（尤其 `style-src` 与第三方 iframe）。
8. **部署**：`vercel.json` 固定 `regions: ["hkg1"]`（贴近国内用户与上游）。函数时限用各路由的 `export const maxDuration` 声明（wan/reader 30s、httpbin 15s、health 10s）——不要用 `vercel.json` 的 `functions` glob：`[...path]` 里的方括号会被当成字符类，匹配不到任何函数。多区域部署时务必配置 Upstash 限流，否则计数按实例各自为政。
9. **环境变量**：全部有默认值（`src/lib/config/env.ts`），逐项说明见 `.env.example`；`.env*` 被忽略，只有 `.env.example` 入库。
