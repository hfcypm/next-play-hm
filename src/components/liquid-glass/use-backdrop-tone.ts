"use client";

import { useEffect, type RefObject } from "react";
import { backdropTone, resolveBackdropColor, type Rgb } from "@/lib/liquid-glass/backdrop-tone";

/*
 * 玻璃色调自适应：采样玻璃正下方的元素背景色，换算成亮度 / 彩度，
 * 写进 --lg-lum / --lg-chroma，由 liquid-glass.css 调整玻璃的色调浓度与饱和度。
 *
 * 只在「滚动停下来 140ms 后 / 尺寸变化 / 换页」时采样：每次采样要读几层计算样式，
 * 跟着滚动每帧做会白白拖慢主线程；而滚动过程中 backdrop-filter 本身已经在实时折射底下的内容。
 */

/** 沿玻璃中线取几个点 */
const SAMPLE_POINTS = 5;
const SETTLE_MS = 140;

export interface BackdropToneOptions {
  enabled?: boolean;
  /** 变化时重新采样（一般是路由 pathname） */
  resetKey?: string;
}

export function useBackdropTone(
  targetRef: RefObject<HTMLElement | null>,
  { enabled = true, resetKey }: BackdropToneOptions = {},
): void {
  useEffect(() => {
    const element = targetRef.current;
    if (!enabled || element === null || typeof document.elementsFromPoint !== "function") {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = "";

    const sample = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const colors: Rgb[] = [];
      for (let i = 0; i < SAMPLE_POINTS; i += 1) {
        const x = rect.left + (rect.width * (i + 0.5)) / SAMPLE_POINTS;
        const y = rect.top + rect.height / 2;
        // 命中栈里先剔除玻璃自身及其子节点，剩下的第一个就是玻璃下面的内容
        const hits = document.elementsFromPoint(x, y).filter((node) => !element.contains(node));
        const color = resolveBackdropColor(hits);
        if (color !== null) {
          colors.push(color);
        }
      }
      if (colors.length === 0) {
        return;
      }
      const tone = backdropTone(colors);
      const key = `${tone.luminance.toFixed(2)}:${tone.chroma.toFixed(2)}`;
      if (key === last) {
        return;
      }
      last = key;
      element.style.setProperty("--lg-lum", tone.luminance.toFixed(3));
      element.style.setProperty("--lg-chroma", tone.chroma.toFixed(3));
    };

    const schedule = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      timer = setTimeout(sample, SETTLE_MS);
    };

    sample();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // 主题 / 皮肤切换只改 <html> 上的 class、data-skin、style，不会触发滚动或 resize
    const mutations = new MutationObserver(schedule);
    mutations.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-skin", "style"],
    });
    // 列表 / 详情加载完成后页面高度变化，玻璃下方的内容也就变了
    const size = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    size?.observe(document.body);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      mutations.disconnect();
      size?.disconnect();
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    };
  }, [targetRef, enabled, resetKey]);
}
