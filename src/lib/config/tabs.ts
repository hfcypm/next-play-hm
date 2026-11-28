import type { ComponentType, SVGProps } from "react";
import {
  TabAccountIcon,
  TabArticleIcon,
  TabMineIcon,
  TabProjectIcon,
  TabSystemIcon,
} from "@/components/icons/hm-icons";

/*
 * 复刻鸿蒙工程 resources/rawfile/play_tabs.json + PlayTabConfig 的配置驱动页签：
 * - 新增页签：TABS_CONFIG 加一条 + 图标注册表加一行 + i18n 文案加一个 key
 * - title 是 i18n 消息 key（对应鸿蒙 $r('app.string.*') 多语言映射）
 * - icon 是图标注册表 key（对应鸿蒙 TAB_ICONS 的 $r('app.media.*') 映射）
 * - page 是页面分发键（对应鸿蒙 play_tabs.json 的 page 字段），同时映射 Web 路由
 */

export type TabPage = "home" | "project" | "official" | "system" | "mine";

export interface TabItemConfig {
  /** i18n 消息 key（对应鸿蒙 title 字段） */
  title: string;
  /** 图标注册表 key（对应鸿蒙 icon 字段） */
  icon: TabIconKey;
  /** 页面分发键（对应鸿蒙 page 字段） */
  page: TabPage;
  /** Web 路由路径（鸿蒙由 Tabs 平级切换承载，Web 由路由承载） */
  href: string;
}

type TabIconKey =
  | "tab_article"
  | "tab_project"
  | "tab_account"
  | "tab_system"
  | "tab_mine";

// 图标注册表（对应鸿蒙 TAB_ICONS）：key → 图标组件
const TAB_ICONS: Record<TabIconKey, ComponentType<SVGProps<SVGSVGElement>>> = {
  tab_article: TabArticleIcon,
  tab_project: TabProjectIcon,
  tab_account: TabAccountIcon,
  tab_system: TabSystemIcon,
  tab_mine: TabMineIcon,
};

// 页面分发键 → 路由（对应鸿蒙 TabPageBuild 的分支分发）
export const TAB_ROUTES: Record<TabPage, string> = {
  home: "/",
  project: "/project",
  official: "/official",
  system: "/system",
  mine: "/mine",
};

export const TABS_CONFIG: TabItemConfig[] = [
  { title: "tab_home", icon: "tab_article", page: "home", href: TAB_ROUTES.home },
  {
    title: "tab_project",
    icon: "tab_project",
    page: "project",
    href: TAB_ROUTES.project,
  },
  {
    title: "tab_official",
    icon: "tab_account",
    page: "official",
    href: TAB_ROUTES.official,
  },
  {
    title: "tab_system",
    icon: "tab_system",
    page: "system",
    href: TAB_ROUTES.system,
  },
  { title: "tab_mine", icon: "tab_mine", page: "mine", href: TAB_ROUTES.mine },
];

/** 取页签图标组件；未注册的 key 返回 null（对应鸿蒙「未注册则跳过该条」校验） */
export function tabIcon(key: TabIconKey): ComponentType<SVGProps<SVGSVGElement>> | null {
  return TAB_ICONS[key] ?? null;
}
