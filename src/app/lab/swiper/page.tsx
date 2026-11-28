"use client";

import Image from "next/image";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { GlassCard } from "@/components/wan/glass-card";
import { LabShell } from "@/components/lab/lab-shell";
import { cn } from "@/lib/utils";

/*
 * 轮播图：复刻鸿蒙 SwiperView ——
 * 4 张本地 banner；左右箭头悬浮两侧（arrow_left/right 30x30）；
 * 自定义指示器（选中 16x6 红 / 未选 6x6 灰）；右下角页码 n/4；
 * 自动轮播 + 图片点击 toast 当前页（原版无 loop/无 dot）。
 */

const IMAGES = ["/lab/banner_1.png", "/lab/banner_2.png", "/lab/banner_3.png", "/lab/banner_4.png"];

export default function SwiperPage() {
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: false, align: "start" });
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (!emblaApi) {
      return;
    }
    const onSelect = () => setCurrentIndex(emblaApi.selectedScrollSnap());
    emblaApi.on("select", onSelect);
    onSelect();
    return () => {
      emblaApi.off("select", onSelect);
    };
  }, [emblaApi]);

  // 自动轮播 3s；末页停住（对应原版 loop=false）
  useEffect(() => {
    if (!emblaApi) {
      return;
    }
    const timer = window.setInterval(() => {
      if (emblaApi.canScrollNext()) {
        emblaApi.scrollNext();
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [emblaApi]);

  const scrollTo = (index: number) => emblaApi?.scrollTo(index);

  return (
    <LabShell title="轮播图">
      <GlassCard className="overflow-hidden bg-[#F5F5F5] p-0 dark:bg-white/5">
        <div className="relative">
          <div ref={emblaRef} className="overflow-hidden">
            <div className="flex">
              {IMAGES.map((src, index) => (
                <button
                  key={src}
                  type="button"
                  className="relative min-w-0 shrink-0 grow-0 basis-full cursor-pointer"
                  onClick={() => toast(`当前页：${index + 1}`)}
                >
                  <Image
                    src={src}
                    alt={`banner-${index + 1}`}
                    width={800}
                    height={360}
                    className="h-auto w-full"
                    priority={index === 0}
                  />
                </button>
              ))}
            </div>
          </div>
          {/* 左右箭头 */}
          <button
            type="button"
            aria-label="previous"
            onClick={() => emblaApi?.scrollPrev()}
            className="absolute top-1/2 left-3 -translate-y-1/2 cursor-pointer text-3xl text-white drop-shadow-md"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="next"
            onClick={() => emblaApi?.scrollNext()}
            className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-3xl text-white drop-shadow-md"
          >
            ›
          </button>
        </div>

        {/* 指示器 */}
        <div className="mt-4 flex items-center justify-center gap-2.5">
          {IMAGES.map((src, index) => (
            <button
              key={src}
              type="button"
              aria-label={`page-${index + 1}`}
              onClick={() => scrollTo(index)}
              className={cn(
                "h-1.5 cursor-pointer rounded-full transition-all",
                currentIndex === index ? "w-4 bg-red-500" : "w-1.5 bg-gray-400"
              )}
            />
          ))}
        </div>

        {/* 右下角页码 */}
        <div className="flex justify-end px-2.5 pb-2.5">
          <span className="text-sm text-gray-500">
            {currentIndex + 1}/{IMAGES.length}
          </span>
        </div>
      </GlassCard>
    </LabShell>
  );
}
