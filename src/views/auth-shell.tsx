"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { IcBack } from "@/components/icons/hm-icons";
import { useUser } from "@/hooks/wan-queries";

/*
 * 登录/注册表单的公共外壳（对应鸿蒙 WanLogin / WanRegister，布局完全一致）：
 * 顶栏玻璃圆钮返回 + 标题；已登录自动跳回 Mine（对应 onShown 检测已登录自动 pop 的净效果）。
 *
 * 拆成三个文件的原因：登录页与注册页各自只打包自己的表单（路由级代码分割），
 * 也让「按路由下发 namespace」的扫描能精确到组件（见 i18n/namespaces.test.ts）。
 */

export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <div className="mx-auto w-full min-h-dvh max-w-md px-5 pt-2 md:flex md:flex-col md:justify-center">
      <div className="flex h-[56px] items-center gap-3">
        <button
          type="button"
          aria-label="back"
          onClick={() => router.back()}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-[0.5px] border-pal-card-border bg-pal-card text-pal-text-primary"
        >
          <IcBack className="h-[18px] w-[18px]" />
        </button>
        <h1 className="text-lg font-medium text-pal-text-primary">{title}</h1>
      </div>
      {children}
    </div>
  );
}

export function useAuthRedirectWhenLoggedIn() {
  const router = useRouter();
  const userQuery = useUser();
  useEffect(() => {
    if (userQuery.data) {
      router.replace("/mine");
    }
  }, [userQuery.data, router]);
}
