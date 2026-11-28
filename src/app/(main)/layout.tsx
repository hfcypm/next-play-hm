import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";

/** 主应用分组：所有 Tab 页共用响应式外壳（底栏/顶栏/侧栏三形态） */
export default function MainLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
