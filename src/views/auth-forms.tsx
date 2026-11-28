"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { IcBack } from "@/components/icons/hm-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GlassCard } from "@/components/wan/glass-card";
import { useLogin, useRegister, useUser } from "@/hooks/wan-queries";

/*
 * 登录/注册表单（对应鸿蒙 WanLogin / WanRegister，布局完全一致）：
 * 顶栏玻璃圆钮返回 + 标题；表单玻璃大卡（radius 20、padding 18、space 14）；
 * 输入框高 48 圆角 12；全宽 accent 按钮高 46 圆角 23，提交中禁用。
 * 校验规则 1:1：用户名 trim ≥3、密码 ≥6、注册两次密码一致；失败 toast。
 * 已登录自动跳回 Mine（对应 onShown 检测已登录自动 pop 的净效果）。
 */

/** 顶栏 + 表单卡的公共外壳（w-full：body 为 flex 容器，auto-margin 子项会 fit-content 收缩） */
function AuthShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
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

function useAuthRedirectWhenLoggedIn() {
  const router = useRouter();
  const userQuery = useUser();
  useEffect(() => {
    if (userQuery.data) {
      router.replace("/mine");
    }
  }, [userQuery.data, router]);
}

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
      }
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
      }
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
