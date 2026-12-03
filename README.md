# next-play · PlayHM

仿「玩 Android」客户端 —— 鸿蒙工程 PlayHM（`HM/Stage1/Calculator`）的 **Next.js 1:1 复刻**，用于个人学习与技术交流。

- 仓库：<https://github.com/hfcypm/next-play-hm>

## 技术栈

Next.js 16（App Router）· React 19 · Tailwind CSS v4 · shadcn/ui · TanStack Query v5 · Zod v4 · next-intl · Vitest · Playwright

## 快速开始

```bash
npm install
npm run dev          # 开发服务器 http://localhost:3000

npm run lint            # ESLint 检查
npm run typecheck       # TypeScript 类型检查
npm test                # Vitest 单元 / 集成 / 契约测试
npm run test:coverage   # 同上 + 按目录的覆盖率门槛
npm run format          # Prettier 全量格式化
npm run build           # 生产构建
```

环境变量全部有默认值（见 `src/lib/config/env.ts`），可调项与含义见 [`.env.example`](.env.example)：复制为 `.env.local` 即可覆盖。

提交时 husky + lint-staged 会自动对暂存文件执行 lint 与格式化；GitHub Actions CI 在 push 到 `main` 及所有 PR 上运行 lint / typecheck / test + 覆盖率门槛 / 生产依赖审计 / build，另有非阻塞的 Playwright 冒烟 E2E（见 [CI 说明](docs/CI-AND-GITHUB.md)）。Dependabot 每周提交依赖更新 PR。

## 文档

| 文档                                            | 内容                                                                                |
| ----------------------------------------------- | ----------------------------------------------------------------------------------- |
| [项目架构说明](docs/ARCHITECTURE.md)            | 整体架构、wanandroid 代理与 cookie 会话、安全边界、可观测性、测试策略、鸿蒙工程映射 |
| [CI 与 GitHub 推送/查看](docs/CI-AND-GITHUB.md) | 质量门禁三层、CI 配置解读、推送与在 GitHub 上查看构建状态                           |

## 数据来源与声明

本项目的文章、项目、公众号、体系等全部数据来自 **玩 Android** 开放接口：

- 官网：<https://www.wanandroid.com/>

相关内容与数据版权归 **玩 Android** 所有，本项目仅为个人学习与技术交流用途，不作任何商业使用。
