"use server";

import { cookies } from "next/headers";
import { isLanguageMode, LOCALE_COOKIE, type LanguageMode } from "@/i18n/config";

/**
 * 语言切换 Server Action：写 'app_language' cookie（对应鸿蒙 Mine 页 LANG_KEY）。
 * Web 版即时生效：调用方随后 router.refresh() 重渲染文案。
 */
export async function setAppLanguage(mode: LanguageMode): Promise<void> {
  if (!isLanguageMode(mode)) {
    return;
  }
  const store = await cookies();
  store.set(LOCALE_COOKIE, mode, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
