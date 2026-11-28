import { useTranslations } from "next-intl";
import Link from "next/link";
import { Button } from "@/components/ui/button";

/** 主题化 404：替代 Next 内置默认页 */
export default function NotFound() {
  const t = useTranslations("errors");

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-6xl font-bold text-pal-accent">404</p>
      <h1 className="text-lg font-bold text-pal-text-primary">{t("notFoundTitle")}</h1>
      <p className="text-sm text-pal-text-secondary">{t("notFoundHint")}</p>
      <Button
        asChild
        className="mt-4 rounded-full bg-pal-accent px-6 text-white hover:bg-pal-accent/90"
      >
        <Link href="/">{t("backHome")}</Link>
      </Button>
    </div>
  );
}
