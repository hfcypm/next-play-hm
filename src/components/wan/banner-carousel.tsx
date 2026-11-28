"use client";

import useEmblaCarousel from "embla-carousel-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import type { Banner } from "@/lib/wan/models";
import { cn } from "@/lib/utils";

/*
 * Banner 轮播：复刻鸿蒙 BannerSwiper ——
 * 高 160、自动轮播 3s、循环、底部渐变遮罩（rgba(17,24,39,.45→.78)）承载
 * 白色 14px 标题（单行省略 + 文字投影）；圆角 8。
 * 可见性驱动轮播：inView=false 时停 autoplay（对应 onScrollIndex 判断）。
 * 注意：原版 Banner 不绑定点击跳转（link 字段存在但未接），Web 版保持一致。
 */

export function BannerCarousel({
  banners,
  inView = true,
  className,
}: {
  banners: Banner[];
  inView?: boolean;
  className?: string;
}) {
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true, align: "start" });
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (!emblaApi) {
      return;
    }
    const onSelect = () => setSelectedIndex(emblaApi.selectedScrollSnap());
    emblaApi.on("select", onSelect);
    onSelect();
    return () => {
      emblaApi.off("select", onSelect);
    };
  }, [emblaApi]);

  // 自动轮播 3s（对应鸿蒙 Swiper autoPlay）；滑出视口停轮播、回视口恢复
  useEffect(() => {
    if (!emblaApi || !inView) {
      return;
    }
    const timer = window.setInterval(() => emblaApi.scrollNext(), 3000);
    return () => window.clearInterval(timer);
  }, [emblaApi, inView]);

  const scrollTo = useCallback(
    (index: number) => emblaApi?.scrollTo(index),
    [emblaApi]
  );

  if (banners.length === 0) {
    return null;
  }

  return (
    <div className={cn("px-3", className)}>
      <div ref={emblaRef} className="overflow-hidden rounded-lg">
        <div className="flex">
          {banners.map((banner) => (
            <div key={banner.id} className="relative min-w-0 shrink-0 grow-0 basis-full">
              <div className="relative h-40 w-full">
                <Image
                  src={banner.imageUrl}
                  alt={banner.title}
                  fill
                  unoptimized
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-cover"
                />
                {/* 底部渐变遮罩 + 白色标题 */}
                <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[rgba(17,24,39,0.78)] to-[rgba(17,24,39,0.45)]" />
                <p
                  className="absolute inset-x-3 bottom-2.5 truncate text-sm font-medium text-white"
                  style={{ textShadow: "0 1px 2px rgba(0,0,0,0.5)" }}
                >
                  {banner.title}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* 指示器 */}
      <div className="mt-2 flex items-center justify-center gap-1.5">
        {banners.map((banner, index) => (
          <button
            key={banner.id}
            type="button"
            aria-label={`banner-${index + 1}`}
            onClick={() => scrollTo(index)}
            className={cn(
              "h-1.5 rounded-full transition-all duration-200",
              index === selectedIndex
                ? "w-4 bg-pal-accent"
                : "w-1.5 bg-pal-idle/50"
            )}
          />
        ))}
      </div>
    </div>
  );
}
