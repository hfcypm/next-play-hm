import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";

/*
 * 玻璃卡三件套：复刻鸿蒙全局卡片视觉 ——
 * 半透明底 + 0.5 发丝高光描边 + 投影；列表卡 radius 16（shadow-glass），
 * 大卡 radius 20（shadow-glass-lg，variant="lg"）。
 */

interface GlassCardProps extends ComponentProps<"div"> {
  variant?: "card" | "lg";
}

export function GlassCard({
  className,
  variant = "card",
  ...props
}: GlassCardProps) {
  return (
    <div
      className={cn(
        "border-[0.5px] border-pal-card-border bg-pal-card text-pal-text-primary",
        variant === "card" ? "rounded-2xl shadow-glass" : "rounded-[20px] shadow-glass-lg",
        className
      )}
      {...props}
    />
  );
}
