"use client";

import { useId, useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useBackdropTone } from "./use-backdrop-tone";
import { useLensRefraction } from "./use-lens-refraction";

/*
 * 液态玻璃（Liquid Glass，iOS 26 风格）通用表面。
 *
 * 一块「浮在内容之上」的玻璃由四层效果叠成：
 * 1. 边缘折射：按玻璃形状生成透镜位移图（lib/liquid-glass/lens-map.ts），用 SVG
 *    feDisplacementMap 扭曲 backdrop —— 边缘像凸透镜一样把底下的画面放大、弯折
 * 2. 中心雾化 + 边缘透亮：同一张位移图的 B 通道当遮罩，把「清晰折射层」叠回「模糊折射层」
 * 3. 色调自适应：采样玻璃正下方的背景色（use-backdrop-tone.ts），亮底加深、暗底提亮
 * 4. 高光：1px 渐变描边 + 边缘内发光 + 缓慢扫过的环境光反射（liquid-glass.css）
 *
 * 降级链：支持 backdrop-filter: url() → 真折射；只支持普通 backdrop-filter → 毛玻璃 + 高光；
 * 完全不支持 → 不透明底色。样式在 src/app/liquid-glass.css。
 *
 * 用法：<LiquidGlass role="navigation" aria-label="…" className="…">…</LiquidGlass>
 * 任何需要「玻璃质感」的悬浮层（底栏、浮层、胶囊按钮…）都可以直接套。
 */

export interface LiquidGlassProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
  /** 圆角（px）；缺省为胶囊（高度的一半） */
  radius?: number;
  /** 透镜带宽度（px）：边缘向内多远之内有折射 */
  bezel?: number;
  /** 边缘最大位移（px）：越大折射越强 */
  refraction?: number;
  /** 中心雾化强度（高斯模糊的 stdDeviation，px） */
  blur?: number;
  /** 清晰边缘层占透镜带的比例（0~1）：越小边缘越通透 */
  ring?: number;
  /** 色调随底层内容自适应（默认开） */
  adaptive?: boolean;
  /** 变化时重新采样底色（一般是路由 pathname） */
  toneKey?: string;
}

export function LiquidGlass({
  className,
  style,
  children,
  radius,
  bezel = 24,
  refraction = 30,
  blur = 12,
  ring = 0.5,
  adaptive = true,
  toneKey,
  ...rest
}: LiquidGlassProps) {
  const elementRef = useRef<HTMLDivElement | null>(null);
  const filterRef = useRef<SVGFilterElement | null>(null);
  const imageRef = useRef<SVGFEImageElement | null>(null);
  const rawId = useId();
  // useId 在不同 React 版本里带 «» / : : 等字符，url(#id) 里用不了：只留安全字符
  const filterId = `lg-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const mapUrl = useLensRefraction(elementRef, filterRef, imageRef, { radius, bezel, ring });
  useBackdropTone(elementRef, { enabled: adaptive, resetKey: toneKey });

  // 位移图就绪才启用折射；此前（以及不支持的浏览器）由样式表里的模糊降级接管
  const refracting = mapUrl !== null;
  const backdrop = refracting
    ? `url(#${filterId}) saturate(var(--lg-sat)) brightness(var(--lg-bright))`
    : undefined;

  return (
    <div
      {...rest}
      ref={elementRef}
      className={cn("lg", className)}
      data-lg-refract={refracting ? "true" : "false"}
      style={
        {
          ...style,
          backdropFilter: backdrop,
          WebkitBackdropFilter: backdrop,
        } as CSSProperties
      }
    >
      <svg className="lg-filter" width="0" height="0" aria-hidden="true" focusable="false">
        <filter
          ref={filterRef}
          id={filterId}
          x="0"
          y="0"
          filterUnits="userSpaceOnUse"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          {/* 位移图：R/G = 位移，B = 清晰边缘遮罩；宽高由 hook 按元素尺寸直接设置 */}
          <feImage
            ref={imageRef}
            href={mapUrl ?? undefined}
            x="0"
            y="0"
            preserveAspectRatio="none"
            result="map"
          />
          {/* 中心：模糊后的背景同样参与折射，边缘过渡才连续 */}
          <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="soft" />
          <feDisplacementMap
            in="soft"
            in2="map"
            scale={refraction}
            xChannelSelector="R"
            yChannelSelector="G"
            result="softRefracted"
          />
          {/* 边缘：清晰的折射层，按遮罩（最高 70% 不透明度）叠回去 */}
          <feDisplacementMap
            in="SourceGraphic"
            in2="map"
            scale={refraction}
            xChannelSelector="R"
            yChannelSelector="G"
            result="sharpRefracted"
          />
          <feColorMatrix
            in="map"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.7 0 0"
            result="ringAlpha"
          />
          <feComposite in="sharpRefracted" in2="ringAlpha" operator="in" result="sharpRing" />
          <feBlend in="sharpRing" in2="softRefracted" mode="normal" />
        </filter>
      </svg>
      <span className="lg-sheen" aria-hidden="true" />
      <div className="lg-content">{children}</div>
    </div>
  );
}
