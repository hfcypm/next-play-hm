"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GlassCard } from "@/components/wan/glass-card";
import { useLogin } from "@/hooks/wan-queries";
import { AuthShell, useAuthRedirectWhenLoggedIn } from "./auth-shell";

/*
 * 登录表单（对应鸿蒙 WanLogin）：
 * 表单玻璃大卡（radius 20、padding 18、space 14）；输入框高 48 圆角 12；
 * 全宽 accent 按钮高 46 圆角 23，提交中禁用。
 * 校验规则 1:1：用户名 trim ≥3、密码 ≥6；失败 toast。
 */

export function LoginForm() {
  const t = useTranslations("login");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const login = useLogin();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  useAuthRedirectWhenLoggedIn();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const name = username.trim();
    if (name.length < 3) {
      toast.error(tErrors("usernameShort"));
      return;
    }
    if (password.length < 6) {
      toast.error(tErrors("passwordShort"));
      return;
    }
    login.mutate(
      { username: name, password },
      {
        onSuccess: () => {
          toast.success(t("success"));
          router.push("/mine");
        },
      },
    );
  };

  return (
    <AuthShell title={t("title")}>
      <form onSubmit={onSubmit} className="mt-7 space-y-3.5">
        <GlassCard variant="lg" className="space-y-3.5 p-4.5">
          <div className="space-y-1.5">
            <Label htmlFor="username" className="sr-only">
              {t("usernameHint")}
            </Label>
            <Input
              id="username"
              autoComplete="username"
              placeholder={t("usernameHint")}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="h-12 rounded-xl border-0 bg-input text-[15px]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password" className="sr-only">
              {t("passwordHint")}
            </Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder={t("passwordHint")}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-12 rounded-xl border-0 bg-input text-[15px]"
            />
          </div>
          <Button
            type="submit"
            disabled={login.isPending}
            className="h-[46px] w-full cursor-pointer rounded-full bg-pal-accent text-white hover:bg-pal-accent/90 disabled:opacity-60"
          >
            {t("submit")}
          </Button>
        </GlassCard>
        <button
          type="button"
          onClick={() => router.push("/register")}
          className="w-full cursor-pointer text-sm text-pal-text-secondary hover:text-pal-text-primary"
        >
          {t("toRegister")}
        </button>
      </form>
    </AuthShell>
  );
}
