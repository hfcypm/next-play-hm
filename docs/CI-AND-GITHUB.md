# CI 与 GitHub 推送/查看说明

> 本仓库的质量门禁分三层：**pre-commit 钩子（提交前）→ GitHub Actions CI（推送/PR 后）**，外加统一的脚本入口。本文档说明 CI 配置、日常推送到 GitHub 的流程，以及在 GitHub 上查看构建状态的方法。

## 1. 门禁总览

| 层                | 时机                                | 内容                                                                                                     | 配置位置                                                   |
| ----------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| lint-staged       | `git commit` 时（husky pre-commit） | 对暂存的 `*.{ts,tsx}` 跑 `eslint --fix` + `prettier --write`；对 `*.{json,css,md}` 跑 `prettier --write` | `.husky/pre-commit` + `package.json` 的 `lint-staged` 字段 |
| GitHub Actions CI | push 到 `main`、所有 PR             | lint → typecheck → 单测 + 覆盖率门槛 → 生产依赖审计 → 构建；另有非阻塞的 Playwright 冒烟 E2E             | `.github/workflows/ci.yml`                                 |
| Dependabot        | 每周一                              | npm（生产 / 开发分组）与 GitHub Actions 的版本更新 PR                                                    | `.github/dependabot.yml`                                   |

husky 通过 `package.json` 的 `"prepare": "husky"` 在 `npm install` 后自动安装钩子，克隆仓库后无需手动配置。

## 2. CI 说明（`.github/workflows/ci.yml`）

```yaml
name: CI

on:
  push:
    branches: [main] # 仅 push 到 main 触发（其他分支的 push 不跑）
  pull_request: # 所有 PR 都触发（任意目标分支）

concurrency: # 同一分支的新提交会取消上一轮运行
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify: # 合并门禁：任何一步失败即标红
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22 # 与 .nvmrc / engines.node 一致
          cache: npm # 缓存 ~/.npm，加速 npm ci
      - run: npm ci # 严格按 package-lock.json 安装
      - run: npm run lint # eslint
      - run: npm run typecheck # tsc --noEmit
      - run: npm run test:coverage # vitest run --coverage（按目录的覆盖率门槛）
      - run: npm audit --omit=dev --audit-level=high # 只审计生产依赖
      - run: npm run build # next build

  e2e: # 冒烟 E2E：目前 continue-on-error，不阻塞合并
    runs-on: ubuntu-latest
    needs: verify
    continue-on-error: true
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npm run build
      - run: npx playwright test
```

要点：

- **`verify` job 串行七步**：任何一步失败，整个 CI 标红，后续步骤不再执行。
- **`npm ci` 而非 `npm install`**：完全按 lockfile 还原依赖，保证 CI 环境与 lockfile 一致；lockfile 与 `package.json` 不同步时会直接报错。
- **Node 版本**：CI 固定 22，与 `.nvmrc` 和 `package.json` 的 `engines.node`（`>=22`）一致 —— CI 与本地的版本差异是「本地过了 CI 挂」的最常见嫌疑。
- **`npm run test:coverage`**：`vitest run --coverage`，跑一遍即退出；覆盖率按目录设门槛（`vitest.config.mts`），核心链路（代理 / 会话 / 请求内核 / 净化 / URL 策略 / 限流 / CSP / hooks）掉覆盖即失败。
- **`npm audit --omit=dev --audit-level=high`**：只审计生产依赖（dev 链上的告警不影响线上），high 及以上直接失败。
- **`npm run build` 是最后一关**：验证 Next 16 + Tailwind v4（turbopack）在干净环境能完整构建。
- **`e2e` job**：`npx playwright test` 跑 `e2e/smoke.spec.ts`（真实 Chromium + `next start`）。它目前是 `continue-on-error: true`（非阻塞）：断言只覆盖外壳与安全响应头，但上游 wanandroid.com 在 CI 网络里不可达时仍可能偶发失败。稳定一个周期后去掉这一行，让它成为合并门禁。

### 本地等效命令

CI 里的每一步都可以在本地等价复现，推送前建议至少跑前三项：

| CI 步骤                    | 本地命令                                                                         |
| -------------------------- | -------------------------------------------------------------------------------- |
| Install                    | `npm ci`                                                                         |
| Lint                       | `npm run lint`                                                                   |
| Typecheck                  | `npm run typecheck`                                                              |
| Unit tests + 覆盖率门槛    | `npm run test:coverage`（调试用 `npm run test:watch`）                           |
| Audit                      | `npm audit --omit=dev --audit-level=high`                                        |
| Build                      | `npm run build`                                                                  |
| Smoke E2E                  | `npx playwright install chromium && npx playwright test`（需先 `npm run build`） |
| 格式化（钩子同款，全仓库） | `npm run format`                                                                 |

## 3. 日常提交与推送流程

远程仓库：`git@github.com:hfcypm/next-play-hm.git`（SSH），`main` 分支已跟踪 `origin/main`。

```bash
# 1. 日常开发（提交时 pre-commit 钩子自动对暂存文件 lint+format）
git add <文件>          # .zcode/、.env* 已被 .gitignore 排除（.env.example 例外）
git commit -m "feat(scope): 描述"

# 2. 推送（main 已设 upstream，直接 push 即可）
git push

# 3. 功能分支走 PR（PR 会自动触发 CI）
git checkout -b feat/xxx
git push -u origin feat/xxx
# → 在 GitHub 上开 PR：https://github.com/hfcypm/next-play-hm/compare/main...feat/xxx
```

注意事项：

- **pre-commit 会改文件**：lint-staged 的 `--fix`/`--write` 可能直接修改暂存文件并加回暂存区；如果改动导致 lint 报错，提交会被拦下，修完再提交。
- **不建议 `--no-verify`**：跳过钩子只会把问题推迟到 CI。
- **SSH 推送**需要本机已配好 GitHub SSH key；若换 HTTPS 远程则改用 token 认证。

## 4. 在 GitHub 上查看

仓库主页：<https://github.com/hfcypm/next-play-hm>

| 看什么                              | 入口                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------ |
| **CI 运行列表**（通过/失败/进行中） | [Actions 页](https://github.com/hfcypm/next-play-hm/actions)             |
| 某次推送的 CI 结果                  | Actions → 对应 workflow run → `verify` job 逐步展开                      |
| 失败原因排查                        | 点失败的 step（如 `Typecheck` / `Unit tests`）看日志，本地跑同款命令复现 |
| 提交历史及每次提交的 CI 状态点      | [Commits 页](https://github.com/hfcypm/next-play-hm/commits/main)        |
| PR 列表及其 CI 检查                 | [Pull requests 页](https://github.com/hfcypm/next-play-hm/pulls)         |
| 单个 commit 的检查详情              | Commits 页提交信息旁的 ✓/✗/• 图标 →「Details」                           |

本机未安装 `gh` CLI；如需在终端查看 CI（`gh run list` / `gh run view`），先 `brew install gh && gh auth login`。

## 5. 常见问题

1. **本地通过、CI 失败**：先对齐环境——CI 是 Node 22 + 干净安装；本地跑 `npm ci`（注意会重装 node_modules）或换 Node 22 复现。其次是 `npm ci` 暴露的 lockfile 与 `package.json` 不同步问题。
2. **lockfile 报错（`npm ci` 失败）**：改过依赖后忘了更新 lockfile，本地跑一次 `npm install` 把 `package-lock.json` 一起提交。
3. **push 到非 main 分支没触发 CI**：`on.push` 限定了 `main`；其他分支请走 PR（`pull_request` 触发）来获得 CI 检查。
4. **覆盖率门槛失败**：看 `Coverage for functions (xx%) does not meet "src/lib/wan/**" threshold` 这类行，本地跑 `npm run test:coverage` 复现；补测试优先于调低门槛。
5. **E2E job 标黄但没阻塞**：它是 `continue-on-error` 的非阻塞 job，点进去看失败用例；确认稳定后再去掉该配置。
6. **给 README 加 CI 徽章（可选）**：
   ```markdown
   [![CI](https://github.com/hfcypm/next-play-hm/actions/workflows/ci.yml/badge.svg)](https://github.com/hfcypm/next-play-hm/actions/workflows/ci.yml)
   ```

## 6. 相关文档

- [ARCHITECTURE.md](./ARCHITECTURE.md) — 项目整体架构与分层设计
