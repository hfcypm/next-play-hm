# next-play 项目架构说明

> 仿「玩 Android」客户端 · 鸿蒙工程 PlayHM（`/Users/wendell/wendell/learn/HM/Stage1/Calculator`，入口页 PlayHM）的 **Next.js 1:1 复刻**。
> 本文档面向后续维护者，说明整体架构、分层职责与关键设计决策。

## 1. 项目定位

- **目标**：把鸿蒙 ArkTS 工程 PlayHM 的页面、交互、状态管理语义逐一映射到 Web，做到 1:1 复刻；同时按 Web 习惯做 PC 端适配（三断点导航、内容限宽）。
- **后端**：不自建服务端，全部数据来自 [wanandroid.com](https://www.wanandroid.com) 开放接口；因上游无 CORS 且靠 cookie 鉴权，**所有请求必须经本站服务端代理**转发。
- **归属声明**：文章、项目等数据与内容版权归 [玩 Android 官网](https://www.wanandroid.com/) 所有，本项目仅供学习交流，不作商业用途。
- **性质**：cookie 会话驱动的动态渲染应用（登录态、语言、主题都挂在 cookie / 客户端状态上），未启用 `cacheComponents` 静态壳模型（见 `next.config.ts` 注释）。

## 2. 技术栈

| 层             | 选型                                           | 说明                                                                               |
| -------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------- |
| 框架           | Next.js **16.4.6**（App Router）+ React 19.3   | `next dev/build` 默认 Turbopack                                                    |
| 样式           | Tailwind CSS **v4** + `tw-animate-css`         | v4 经 `next.config.ts` 的 `turbopack.rules["*.css"]` loader 接入，**该配置不可删** |
| 组件库         | shadcn（radix-nova 风格，`radix-ui` 1.8）+ CVA | 仅 `src/components/ui/*` 原子组件                                                  |
| 数据（客户端） | TanStack Query **v5**                          | 分页游标、竞态隔离、缓存失效                                                       |
| 校验           | Zod v4                                         | 上游 DTO schema 校验（`lib/wan/types.ts`）                                         |
| 国际化         | next-intl v4                                   | 无 `[locale]` 路由段，cookie 切换即时生效                                          |
| 主题           | next-themes                                    | system / light / dark 三态                                                         |
| 动效 / 轮播    | motion、embla-carousel（+ autoplay）           | 下拉刷新、Banner 轮播                                                              |
| 通知           | sonner                                         | toast 顶部长条                                                                     |

脚本：`npm run dev` / `build` / `start` / `lint`。

## 3. 目录结构总览

```
src/
├── app/                        # 路由层（RSC 页面 = 薄壳，只做取数与组装）
│   ├── layout.tsx              # 根布局：字体 / NextIntlClientProvider / Providers / Toaster
│   ├── (main)/                 # 主应用路由组：共用 AppShell 响应式外壳
│   │   ├── page.tsx            #   /         首页（博文流）
│   │   ├── project/            #   /project  项目页
│   │   ├── official/           #   /official 公众号页
│   │   ├── system/             #   /system  体系页
│   │   └── mine/               #   /mine    我的页
│   ├── login/  register/       # 登录/注册（全屏页，无外壳）
│   ├── article/web/            # 文章 WebView 详情页（全屏页）
│   ├── tree/[chapterId]/       # 体系二级列表页（全屏页）
│   ├── lab/                    # 练习页入口 + 9 个练习（calculator、todo-list、swiper、
│   │                           #   goal-manager、nav、net-test、pixel-convert、
│   │                           #   province-city、lucky-draw），不进主导航
│   ├── actions/settings.ts     # Server Action：写 app_language cookie
│   └── api/
│       ├── wan/[...path]/      # ★ wanandroid 代理（会话中枢，见 §5.2）
│       └── httpbin/[...path]/  # httpbin 代理（供 Lab 网络测试页演示）
├── views/                      # 页面级视图（对应鸿蒙 @Component 页面）
│   ├── home-view / project-view / official-view / system-view / mine-view
│   ├── tree-detail-view / web-detail-view
│   └── auth-forms              # 登录/注册表单
├── components/
│   ├── layout/                 # AppShell + top-nav / bottom-bar / sidebar-nav
│   ├── wan/                    # 业务组件：article-card、banner-carousel、glass-card、
│   │                           #   pill-tabs、pull-refresh、list-footer、states、page-title
│   ├── lab/lab-shell.tsx       # Lab 页共用外壳
│   ├── icons/hm-icons.tsx      # 鸿蒙图标复刻（含 TAB_ICONS 注册表引用）
│   ├── ui/                     # shadcn 原子组件
│   └── providers.tsx           # QueryClientProvider + ThemeProvider
├── hooks/
│   ├── wan-queries.ts          # ★ 客户端数据 hooks（对应鸿蒙 4 个 ViewModel）
│   ├── use-pull-to-refresh.ts  # 下拉刷新手势
│   └── use-scroll-end.ts       # 触底加载哨兵
├── lib/
│   ├── wan/                    # ★ wanandroid 访问层（见 §5.1）
│   │   ├── client.ts           #   服务端上游客户端（超时/重试/业务码）
│   │   ├── api-client.ts       #   浏览器侧助手（走 /api/wan 代理）
│   │   ├── cookies.ts          #   mergeCookies（空值=删除）
│   │   ├── error.ts            #   WanError（network/timeout/business…）
│   │   ├── types.ts            #   Zod DTO schema
│   │   ├── models.ts           #   领域模型
│   │   ├── repositories/       #   按域拆分：article / banner / project / tree / user / wxarticle
│   │   └── index.ts            #   barrel 导出
│   ├── api/
│   │   ├── session.ts          #   wan_auth cookie 常量 + 合并回写
│   │   └── rsc.ts              #   RSC 只读 cookie
│   ├── config/tabs.ts          # ★ 配置驱动页签（对应 play_tabs.json）
│   └── utils.ts                #   cn()
└── i18n/
    ├── config.ts               # locale/语言模式定义（cookie 'app_language'）
    ├── request.ts              # next-intl 服务端请求配置
    └── messages/{zh,en}.ts     # 文案包
```

## 4. 整体数据流

```mermaid
flowchart LR
    subgraph Browser["浏览器"]
        Q["TanStack Query hooks\n(hooks/wan-queries)"]
        AC["api-client.ts"]
        Q --> AC
    end
    subgraph Server["Next.js 服务端"]
        P["Route Handler\n/api/wan/[...path]"]
        RSC["RSC 页面 (app/**)"]
        C["lib/wan/client.ts"]
        S["session.ts + cookies.ts\nwan_auth cookie jar"]
        RSC --> C
        P --> S
        AC -->|fetch /api/wan/*| P
    end
    UP["wanandroid.com"]
    C -->|带 cookie 直连| UP
    P -->|带 cookie 直连| UP
    UP -->|set-cookie| P
    P -->|合并回写 HttpOnly wan_auth| Browser
    RSC -->|首屏数据作 initialData 注水| Q
```

两条取数通道：

1. **RSC 首屏（服务端直连）**：页面服务端组件经 `lib/api/rsc.ts` 读取 `wan_auth` cookie，用 `lib/wan/client.ts` + repositories 直接请求上游，首屏数据以 `initialData` 注入客户端 hooks —— 首屏无请求瀑布，且 RSC 只读 cookie（无法写）。
2. **客户端后续请求（代理）**：分页、刷新、登录等走 `api-client.ts → /api/wan/* → 上游`，由代理推进 cookie 会话。

## 5. 核心子系统

### 5.1 wanandroid 访问层（`src/lib/wan/`）

复刻鸿蒙 `wanClient + 拦截器链` 的语义，按职责分层：

| 文件            | 职责                                                                                                                                                                                  | 对应鸿蒙                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `client.ts`     | 服务端上游客户端：连接+读超时 15s；**仅幂等 GET 且 network/timeout 错误才重试**，指数退避 500ms×2ⁿ，最多 2 次；POST 立即抛错防重复提交；`errorCode !== 0` 统一抛 `WanError(BUSINESS)` | `setReadTimeout(15000)`、`RetryInterceptor(2, 500)` |
| `cookies.ts`    | `mergeCookies`：合并 set-cookie，**空值=删除**语义                                                                                                                                    | `CookieInterceptor`                                 |
| `error.ts`      | `WanError`（kind: network / timeout / business…），调用方只需 catch 一种类型                                                                                                          | 统一异常外壳                                        |
| `types.ts`      | Zod DTO schema，上游响应先校验再使用                                                                                                                                                  | 接口 Bean                                           |
| `models.ts`     | 领域模型（Article、ProjectItem、User…）                                                                                                                                               | 数据类                                              |
| `repositories/` | 每个域一个文件：拼 endpoint、DTO→Model 映射、分页常量（如 `ARTICLE_PAGE_SIZE`）                                                                                                       | Repository                                          |

### 5.2 代理与会话（`/api/wan` + cookie jar）

`src/app/api/wan/[...path]/route.ts` 是**整个鉴权体系的中枢**，复刻鸿蒙 `CookieInterceptor` 会话语义：

1. 读取 HttpOnly cookie `wan_auth`（内容 = wanandroid cookie 合并串）→ 作为 `Cookie` 头转发上游；
2. 收集上游 `set-cookie` → `mergeCookies` 合并（空值=删除）；
3. 合并结果回写 `wan_auth`（HttpOnly / lax / 30 天），jar 为空则清除 cookie —— 登录、登出、会话过期都靠这一步自然完成；
4. 上游 JSON 与业务码**原样透传**；传输类错误转为 HTTP 200 + `{ wanError: { kind, code, message } }` 结构体，浏览器端 `api-client.ts` 据此还原 `WanError`。

约定：`errorCode === -1001` 表示未登录（`useUser` 映射为 `null`）。表单参数（登录/注册）与 JSON body 均直接透传。同构的 `/api/httpbin/[...path]` 是 Lab 网络测试页的无状态演示代理。

### 5.3 数据获取策略（对应鸿蒙 ViewModel）

`src/hooks/wan-queries.ts` 用 TanStack Query 复刻鸿蒙 4 个 ViewModel 的状态语义：

- 分页统一用 `useInfiniteQuery`：`cid`/`id` 进 queryKey，切分类天然竞态隔离（对应 ProjectViewModel 迟到响应丢弃）；触底加载由 `useScrollEnd` 哨兵 + `hasNextPage && !isFetchingNextPage` 双守卫；**空 datas 视为到底**（防触底死循环）。
- 降级策略：banner 失败静默降级为空数组（对应 HomeViewModel）；文章失败保留旧列表，仅空列表时展示错误态。
- 登录态：`useUser`（-1001 → null）、`useLogin` / `useRegister` / `useLogout` mutation，成功/失败都失效 `["wan","user"]` 缓存（对应「请求失败也照样清本地」）。
- 全局 QueryClient 配置：`refetchOnWindowFocus: false`、`retry: 1`、`staleTime: 30s`，数据新鲜度由页面显式刷新（下拉刷新/切页签）驱动。
- **服务端缓存**（`lib/wan/client.ts`）：公共 GET（不带 cookie）进 Next 数据缓存 `revalidate 120s`——同一份内容全用户共享，重复导航免跨网络回源；带 cookie 或写请求恒 `no-store`（会话不可缓存）。部署端 Vercel 函数区域固定 `hkg1`（`vercel.json`），贴近国内用户与上游，避免默认美东区域的跨太平洋链路。

### 5.4 布局系统与配置驱动页签

**AppShell 三断点**（`src/components/layout/app-shell.tsx`，Tailwind 断点互斥显隐）：

| 视口           | 形态                                                    |
| -------------- | ------------------------------------------------------- |
| `< 768px`      | 悬浮毛玻璃**底栏**（鸿蒙 1:1 复刻），主内容预留 `pb-24` |
| `768 – 1279px` | **顶栏**（内容 `max-w-5xl mx-auto` 限宽）               |
| `≥ 1280px`     | 左侧**边栏**（220px，主内容 `xl:pl-[220px]` 让位）      |

页签配置在 `src/lib/config/tabs.ts`：`TABS_CONFIG`（title = i18n key、icon = 图标注册表 key、page = 分发键、href = Web 路由）对应鸿蒙 `resources/rawfile/play_tabs.json` + `TAB_ICONS`。**新增页签 = 配置加一条 + 图标注册表加一行 + i18n 加一个 key**，未注册的图标 key 返回 null 跳过该条（与鸿蒙校验一致）。

**二级页刻意放在 `(main)` 路由组之外**：`/login`、`/register`、`/article/web`、`/tree/[chapterId]` 无 AppShell，对应鸿蒙 NavDestination 全屏覆盖语义；PC 适配靠内容限宽（顶栏与正文 `max-w-5xl` 对齐，`/article/web` 的 iframe md+ 限宽 1024 居中）。

### 5.5 主题与调色板

鸿蒙工程 `rawfile/theme_palette.json` 的 **18 个调色板 token** 只存在于 `src/app/globals.css` 的 CSS 变量（`:root` / `.dark` 两套，`--pal-*`），并**直接映射到 shadcn 语义变量**（`--card` / `--primary` / `--border` …），使 shadcn 组件自动跟随鸿蒙调色板；`pal-*` 经 `@theme inline` 暴露为工具类（如 `bg-pal-bar`）。

> 刻意**不做**独立 TS palette 文件，防止调色板出现 CSS/TS 双份漂移——改色只动 `globals.css` 一处。

明暗模式切换由 next-themes 管理（class 策略，system/light/dark 三态，对应鸿蒙 ThemeManager）。

### 5.6 国际化

next-intl，但**不使用 `[locale]` 路由段**：语言模式存 cookie `app_language`（`system | zh | en`，对应鸿蒙 Mine 页语言菜单与 Preferences `LANG_KEY`），`system` 时按 `Accept-Language` 请求头推断。切换走 Server Action `setAppLanguage`（`src/app/actions/settings.ts`）写 cookie + `router.refresh()`，**即时生效**（鸿蒙原版需冷启动等待，此为 Web 的刻意差异）。文案包在 `src/i18n/messages/{zh,en}.ts`。

## 6. 路由地图速查

| 路由                                     | 归属     | 说明                                                   |
| ---------------------------------------- | -------- | ------------------------------------------------------ |
| `/`                                      | `(main)` | 首页博文流（Banner + 文章混合流，下拉刷新 + 触底加载） |
| `/project` `/official` `/system` `/mine` | `(main)` | 项目 / 公众号 / 体系 / 我的                            |
| `/login` `/register`                     | 独立全屏 | 登录 / 注册（注册即登录）                              |
| `/article/web`                           | 独立全屏 | 文章 WebView 详情（iframe）                            |
| `/tree/[chapterId]`                      | 独立全屏 | 体系二级列表                                           |
| `/lab` + 9 个子页                        | Lab 外壳 | 练习页复刻，不进主导航                                 |
| `/api/wan/[...path]`                     | API      | wanandroid 代理（会话中枢）                            |
| `/api/httpbin/[...path]`                 | API      | httpbin 代理（Lab 网络测试演示）                       |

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
3. **未启用 `cacheComponents`**：cookie 会话驱动的动态渲染应用，静态壳模型不适用。
4. **跨域限制是架构前提**：wanandroid 无 CORS，任何直接从浏览器请求上游的写法都不可行，必须经代理。
5. **`.zcode/` 未加入 `.gitignore`**：ZCode 工作区元数据被刻意排除在版本库外，每次 `git add` 需手动排除，或经确认后补 `.gitignore`。
6. **上游无官方类型**：所有响应必须过 `lib/wan/types.ts` 的 Zod schema 再使用，不要绕过校验直接 `as` 断言。
