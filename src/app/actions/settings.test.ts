import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * 设置类 Server Action：只做「校验 + 写 cookie」，非法值一律忽略（不抛错、不写脏值）。
 */

const { cookieStore } = vi.hoisted(() => ({ cookieStore: { set: vi.fn() } }));
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));

const { setAppLanguage } = await import("./settings");

const YEAR = 60 * 60 * 24 * 365;

beforeEach(() => {
  cookieStore.set.mockClear();
});

describe("setAppLanguage", () => {
  it("写入 app_language cookie", async () => {
    await setAppLanguage("en");
    expect(cookieStore.set).toHaveBeenCalledWith("app_language", "en", {
      path: "/",
      maxAge: YEAR,
      sameSite: "lax",
    });
  });

  it("非法语言模式忽略", async () => {
    await setAppLanguage("fr" as "zh");
    expect(cookieStore.set).not.toHaveBeenCalled();
  });
});
