import type { ReactNode } from "react";
import { BottomBar } from "./bottom-bar";
import { PageFooter } from "./page-footer";
import { SidebarNav } from "./sidebar-nav";
import { TopNav } from "./top-nav";

/*
 * 响应式应用外壳：三形态导航切换。
 * - <768px：移动端悬浮毛玻璃底栏（1:1 复刻鸿蒙）
 * - 768–1279px：顶部导航
 * - ≥1280px：左侧边栏
 * 各形态用 Tailwind 断点互斥显隐；主内容按形态预留让位空间，
 * 移动端底部预留底栏高度（84px = 底栏 60 + 上下悬浮空间 24）。
 * 内容区尾部挂公共页脚（官网署名 + 版权）。
 */

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <TopNav className="hidden md:block xl:hidden" />
      <SidebarNav className="hidden xl:block" />
      <main className="pb-24 md:pb-8 xl:pl-[220px]">
        {children}
        <PageFooter />
      </main>
      <BottomBar className="md:hidden" />
    </div>
  );
}
