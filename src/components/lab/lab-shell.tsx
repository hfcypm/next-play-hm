"use client";

import Link from "next/link";
import { IcBack } from "@/components/icons/hm-icons";
import { cn } from "@/lib/utils";

/*
 * Lab 页公共外壳：返回链接 + 标题 + 内容容器。
 * Lab 页面不进主导航（按复刻范围决策），仅经 /lab 索引或直达 URL 访问。
 */

export function LabShell({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full min-h-dvh max-w-xl px-4 pt-3 pb-16">
      <div className="flex h-12 items-center gap-3">
        <Link
          href="/lab"
          aria-label="back"
          className="flex h-9 w-9 items-center justify-center rounded-full border-[0.5px] border-pal-card-border bg-pal-card text-pal-text-primary"
        >
          <IcBack className="h-[18px] w-[18px]" />
        </Link>
        <h1 className="text-lg font-bold text-pal-text-primary">{title}</h1>
      </div>
      <div className={cn("mt-4 space-y-4", className)}>{children}</div>
    </div>
  );
}
