import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { GlassCard } from "@/components/wan/glass-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lab");
  return { title: t("title") };
}

/*
 * 实验室索引：复刻范围决策 —— 主 App 之外的 8 个鸿蒙练习页 + 网络测试页
 * 复刻为 Web 版，集中在 /lab 下，不进主导航。
 */

const LAB_ITEMS = [
  { href: "/lab/calculator", titleKey: "calculator", descKey: "calculatorDesc" },
  { href: "/lab/pixel-convert", titleKey: "pixelConvert", descKey: "pixelConvertDesc" },
  { href: "/lab/province-city", titleKey: "provinceCity", descKey: "provinceCityDesc" },
  { href: "/lab/lucky-draw", titleKey: "luckyDraw", descKey: "luckyDrawDesc" },
  { href: "/lab/todo-list", titleKey: "todoList", descKey: "todoListDesc" },
  { href: "/lab/goal-manager", titleKey: "goalManager", descKey: "goalManagerDesc" },
  { href: "/lab/swiper", titleKey: "swiper", descKey: "swiperDesc" },
  { href: "/lab/nav", titleKey: "nav", descKey: "navDesc" },
  { href: "/lab/net-test", titleKey: "netTest", descKey: "netTestDesc" },
] as const;

export default async function LabIndexPage() {
  const t = await getTranslations("lab");

  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-3 pb-16">
      <h1 className="pt-3 text-[26px] font-bold text-pal-text-primary">{t("title")}</h1>
      <p className="mt-1 px-0.5 text-sm text-pal-text-secondary">{t("subtitle")}</p>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {LAB_ITEMS.map((item) => (
          <Link key={item.href} href={item.href} className="block">
            <GlassCard className="p-4 transition-transform active:scale-[0.99]">
              <p className="text-[15px] font-medium text-pal-text-primary">{t(item.titleKey)}</p>
              <p className="mt-1 text-xs text-pal-text-secondary">{t(item.descKey)}</p>
            </GlassCard>
          </Link>
        ))}
      </div>
    </div>
  );
}
