"use client";

import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { GlassCard } from "@/components/wan/glass-card";
import { SKINS } from "@/lib/config/skins";
import { cn } from "@/lib/utils";
import { SkinGlyph } from "./ornaments";
import { useSkin } from "./skin-provider";

/*
 * 「我的」页的皮肤选择器：一屏看全所有皮肤，点一下即时切换（全站生效）。
 * - 预览块直接挂 data-skin，用真实 token 画一个迷你界面（标题 / 卡片 / 强调色 / 图标）
 * - 选中态同时用 accent 描边 + 对勾 + aria-pressed 表达，不只靠颜色
 */
export function SkinPicker() {
  const t = useTranslations("skins");
  const { skin, setSkin } = useSkin();

  return (
    <GlassCard variant="lg" className="mx-4 mt-4 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-medium text-pal-text-primary">{t("title")}</h2>
        <span className="text-xs text-pal-text-tertiary">{t("subtitle")}</span>
      </div>
      <div
        role="group"
        aria-label={t("title")}
        className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4"
      >
        {SKINS.map((meta) => {
          const active = skin === meta.id;
          return (
            <button
              key={meta.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSkin(meta.id)}
              className={cn(
                "group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border-[0.5px] p-1.5 text-left transition-colors",
                active
                  ? "border-pal-accent ring-2 ring-pal-accent/35"
                  : "border-pal-card-border hover:border-pal-accent/50",
              )}
            >
              <span
                data-skin={meta.id}
                className="skin-swatch relative block h-20 w-full overflow-hidden rounded-xl"
              >
                <span className="absolute top-2.5 left-2.5 h-2 w-14 rounded-full bg-pal-text-primary/75" />
                <span className="absolute top-6 left-2.5 h-1.5 w-20 rounded-full bg-pal-text-secondary/55" />
                <span className="absolute inset-x-2.5 bottom-2.5 h-7 rounded-lg border-[0.5px] border-pal-card-border bg-pal-card shadow-glass" />
                <span className="absolute bottom-4 left-4 h-3.5 w-3.5 rounded-full bg-pal-accent" />
                <SkinGlyph skin={meta.id} className="absolute right-2 bottom-1 h-9 w-9" />
              </span>
              <span className="mt-1.5 flex items-center justify-between gap-1 px-1">
                <span
                  className={cn(
                    "truncate text-[13px]",
                    active ? "font-medium text-pal-text-primary" : "text-pal-text-secondary",
                  )}
                >
                  {t(meta.labelKey)}
                </span>
                {active ? <Check className="h-3.5 w-3.5 shrink-0 text-pal-accent" /> : null}
              </span>
              <span className="truncate px-1 pb-0.5 text-[11px] text-pal-text-tertiary">
                {t(meta.descKey)}
              </span>
            </button>
          );
        })}
      </div>
    </GlassCard>
  );
}
