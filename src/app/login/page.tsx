import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RouteIntlProvider } from "@/components/i18n/route-intl-provider";
import { LoginForm } from "@/views/login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: t("title") };
}

/** 登录页（对应鸿蒙 WanLogin，路由名 WanLogin） */
export default function LoginPage() {
  return (
    <RouteIntlProvider namespaces={["login"]}>
      <LoginForm />
    </RouteIntlProvider>
  );
}
