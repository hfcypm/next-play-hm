import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RouteIntlProvider } from "@/components/i18n/route-intl-provider";
import { RegisterForm } from "@/views/register-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("register");
  return { title: t("title") };
}

/** 注册页（对应鸿蒙 WanRegister，路由名 WanRegister） */
export default function RegisterPage() {
  return (
    <RouteIntlProvider namespaces={["register"]}>
      <RegisterForm />
    </RouteIntlProvider>
  );
}
