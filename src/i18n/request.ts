import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import {
  isAppLocale,
  localeFromAcceptLanguage,
  LOCALE_COOKIE,
} from "./config";

export default getRequestConfig(async () => {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  const mode = cookieStore.get(LOCALE_COOKIE)?.value ?? "system";
  const locale =
    mode !== "system" && isAppLocale(mode)
      ? mode
      : localeFromAcceptLanguage(headerList.get("accept-language"));

  const messages = (await import(`./messages/${locale}`)).default;
  return { locale, messages };
});
