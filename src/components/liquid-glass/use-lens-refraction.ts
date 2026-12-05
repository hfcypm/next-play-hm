"use client";

import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import {
  buildLensMap,
  lensMapSpecKey,
  type LensMap,
  type LensMapSpec,
} from "@/lib/liquid-glass/lens-map";

/*
 * 边缘折射的运行时：量玻璃尺寸 → 生成透镜位移图 → 预加载完成后交给组件挂到 feImage 上。
 *
 * 两个取舍：
 * 1. 尺寸连续变化（收缩弹簧动画）时**不**每帧重建位移图 —— 重建要编码 PNG 再等图片解码，
 *    每帧做会掉帧；动画期间沿用旧图拉伸（preserveAspectRatio="none"），停下来 70ms 后重建一次
 * 2. feImage 的 href 是异步加载的：没加载完就启用折射，边缘会先闪一帧「整体偏移」。
 *    所以先 new Image() 预加载，解码完成才把 data URL 交给滤镜
 */

const REBUILD_DELAY_MS = 70;
/** 同参数位移图缓存条数上限（同一块玻璃换页 / 重挂载时直接复用） */
const MAX_CACHE_ENTRIES = 8;
/** 位移衰减指数：>1 让折射集中在最外沿 */
const LENS_POWER = 1.7;

const mapCache = new Map<string, string>();

/** 能力值在一次会话里不会变：订阅是空操作 */
function subscribeNothing(): () => void {
  return () => undefined;
}

/** 浏览器是否支持把 SVG 滤镜用于 backdrop-filter（Chromium / Firefox 支持，Safari 走模糊降级） */
export function supportsBackdropUrlFilter(): boolean {
  return (
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("backdrop-filter", "url(#liquid-glass-probe)")
  );
}

/** 位图 → PNG data URL（canvas 不可用 / 被禁用时返回 null，调用方走模糊降级） */
function renderLensMap(map: LensMap): string | null {
  if (typeof document === "undefined") {
    return null;
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = map.width;
    canvas.height = map.height;
    const context = canvas.getContext("2d");
    if (context === null || typeof canvas.toDataURL !== "function") {
      return null;
    }
    const image = context.createImageData(map.width, map.height);
    image.data.set(map.data);
    context.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

function preload(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("lens map load failed"));
    image.src = url;
  });
}

function remember(key: string, url: string): void {
  mapCache.set(key, url);
  if (mapCache.size > MAX_CACHE_ENTRIES) {
    const oldest = mapCache.keys().next().value;
    if (oldest !== undefined) {
      mapCache.delete(oldest);
    }
  }
}

export interface LensRefractionOptions {
  /** 圆角（px）；缺省为胶囊（高度的一半） */
  radius?: number;
  /** 透镜带宽度（px） */
  bezel: number;
  /** 清晰边缘层占透镜带的比例（0~1） */
  ring: number;
}

/**
 * @returns 可用的位移图 data URL；不支持 / 尚未就绪时为 null（组件保持模糊降级）
 */
export function useLensRefraction(
  targetRef: RefObject<HTMLElement | null>,
  filterRef: RefObject<SVGFilterElement | null>,
  imageRef: RefObject<SVGFEImageElement | null>,
  { radius, bezel, ring }: LensRefractionOptions,
): string | null {
  const [mapUrl, setMapUrl] = useState<string | null>(null);
  // 能力探测是客户端专属：服务端快照恒为 false，水合后再切到真实值（不会在 effect 里同步 setState）
  const supported = useSyncExternalStore(subscribeNothing, supportsBackdropUrlFilter, () => false);

  useEffect(() => {
    const element = targetRef.current;
    if (!supported || element === null || typeof ResizeObserver === "undefined") {
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let generation = 0;

    // 滤镜区域与 feImage 的尺寸跟随元素（直接改属性，不经 React 状态：动画期间每帧都在变）
    const applySize = (width: number, height: number) => {
      const filter = filterRef.current;
      const image = imageRef.current;
      filter?.setAttribute("width", String(width));
      filter?.setAttribute("height", String(height));
      image?.setAttribute("width", String(width));
      image?.setAttribute("height", String(height));
    };

    const publish = (key: string, url: string) => {
      const token = ++generation;
      void preload(url)
        .then(() => {
          if (!cancelled && token === generation) {
            setMapUrl(url);
          }
        })
        .catch(() => {
          // 预加载失败：保持模糊降级，不启用折射
        });
      remember(key, url);
    };

    const build = (width: number, height: number) => {
      const spec: LensMapSpec = {
        width,
        height,
        radius: radius ?? height / 2,
        bezel,
        ring,
        power: LENS_POWER,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      };
      const key = lensMapSpecKey(spec);
      const cached = mapCache.get(key);
      if (cached !== undefined) {
        publish(key, cached);
        return;
      }
      const url = renderLensMap(buildLensMap(spec));
      if (url === null) {
        return;
      }
      publish(key, url);
    };

    const measure = () => {
      const width = Math.round(element.offsetWidth);
      const height = Math.round(element.offsetHeight);
      if (width <= 0 || height <= 0) {
        return;
      }
      applySize(width, height);
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => build(width, height), REBUILD_DELAY_MS);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    };
  }, [targetRef, filterRef, imageRef, supported, radius, bezel, ring]);

  return supported ? mapUrl : null;
}
