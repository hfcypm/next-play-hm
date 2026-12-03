"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassCard } from "@/components/wan/glass-card";
import { useRegister } from "@/hooks/wan-queries";
import { AuthShell, useAuthRedirectWhenLoggedIn } from "./auth-shell";

/*
 * 注册表单（对应鸿蒙 WanRegister）：
 * 表单玻璃大卡（radius 20、padding 18、space 14）；输入框高 48 圆角 12；
 * 全宽 accent 按钮高 46 圆角 23，提交中禁用。
 * 校验规则 1:1：用户名 trim ≥3、密码 ≥6、两次密码一致；失败 toast。
 */

export function RegisterForm() {
  const t = useTranslations("register");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const register = useRegister();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [repassword, setRepassword] = useState("");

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
    if (password !== repassword) {
      toast.error(tErrors("passwordMismatch"));
      return;
    }
    register.mutate(
      { username: name, password, repassword },
      {
        // 注册即登录（服务端直接下发 cookie），净效果与原版
        // 「注册成功 → 登录页检测已登录 → 自动回 Mine」一致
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
          <Input
            id="reg-username"
            autoComplete="username"
            placeholder={t("usernameHint")}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="h-12 rounded-xl border-0 bg-input text-[15px]"
          />
          <Input
            id="reg-password"
            type="password"
            autoComplete="new-password"
            placeholder={t("passwordHint")}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-12 rounded-xl border-0 bg-input text-[15px]"
          />
          <Input
            id="reg-repassword"
            type="password"
            autoComplete="new-password"
            placeholder={t("confirmHint")}
            value={repassword}
            onChange={(event) => setRepassword(event.target.value)}
            className="h-12 rounded-xl border-0 bg-input text-[15px]"
          />
          <Button
            type="submit"
            disabled={register.isPending}
            className="h-[46px] w-full cursor-pointer rounded-full bg-pal-accent text-white hover:bg-pal-accent/90 disabled:opacity-60"
          >
            {t("submit")}
          </Button>
        </GlassCard>
        <button
          type="button"
          onClick={() => router.push("/login")}
          className="w-full cursor-pointer text-sm text-pal-text-secondary hover:text-pal-text-primary"
        >
          {t("toLogin")}
        </button>
      </form>
    </AuthShell>
  );
}
