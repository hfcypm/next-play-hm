import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import zhMessages from "./messages/zh";
import enMessages from "./messages/en";
import {
  CATALOG_ONLY_NAMESPACES,
  namespacesForRoute,
  pickMessages,
  ROUTE_NAMESPACES,
  SHARED_NAMESPACES,
} from "./namespaces";

/*
 * 按路由下发 namespace 的回归：
 * 1. 纯函数行为（最长前缀匹配、挑拣）
 * 2. 「可达性扫描」：从每个 page.tsx 出发沿 import 递归，找出所有客户端组件用到的
 *    namespace，断言它们都在该路由的下发清单里 —— 新增页面/组件忘了加 namespace 时这里直接红
 * 局限：只能识别字面量调用（t("ns.key") / useTranslations("ns") / t(`ns.${x}`)）；
 * 动态拼接的 key（hooks/wan-queries.ts 经 error-message.ts 注入的 errors.*）靠 shared 兜底。
 */

const ROOT = path.resolve(import.meta.dirname, "../..");
const SRC = path.join(ROOT, "src");

function appPages(dir: string, routePrefix: string, out: [string, string][]): void {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      // 路由分组 (main) 不进 URL
      const next =
        entry.startsWith("(") && entry.endsWith(")") ? routePrefix : `${routePrefix}/${entry}`;
      appPages(full, next, out);
    } else if (entry === "page.tsx") {
      out.push([routePrefix === "" ? "/" : routePrefix, full]);
    }
  }
}

function resolveImport(fromFile: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) {
    base = path.join(SRC, specifier.slice(2));
  } else if (specifier.startsWith(".")) {
    base = path.resolve(path.dirname(fromFile), specifier);
  } else {
    return null; // 第三方包
  }
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ]) {
    try {
      if (statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {
      // 继续尝试下一个候选
    }
  }
  return null;
}

const IMPORT_RE =
  /(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

function reachableClientNamespaces(entry: string): { namespaces: Set<string>; files: string[] } {
  const seen = new Set<string>();
  const namespaces = new Set<string>();
  const stack = [entry];
  while (stack.length > 0) {
    const file = stack.pop();
    if (file === undefined || seen.has(file)) {
      continue;
    }
    seen.add(file);
    const source = readFileSync(file, "utf8");
    const isClient = /^\s*["']use client["']/.test(source);
    if (isClient) {
      for (const match of source.matchAll(/useTranslations\(\s*["']([A-Za-z]+)["']\s*\)/g)) {
        if (match[1] !== undefined) namespaces.add(match[1]);
      }
      for (const match of source.matchAll(/\bt\(\s*["']([A-Za-z]+)\./g)) {
        if (match[1] !== undefined) namespaces.add(match[1]);
      }
      for (const match of source.matchAll(/\bt\(\s*`([A-Za-z]+)\./g)) {
        if (match[1] !== undefined) namespaces.add(match[1]);
      }
    }
    for (const match of source.matchAll(IMPORT_RE)) {
      const specifier = match[1] ?? match[2];
      if (specifier === undefined) {
        continue;
      }
      const resolved = resolveImport(file, specifier);
      if (resolved !== null) {
        stack.push(resolved);
      }
    }
  }
  return { namespaces, files: [...seen] };
}

describe("namespacesForRoute", () => {
  it("未命中的路由只有 shared", () => {
    expect(namespacesForRoute("/")).toEqual([...SHARED_NAMESPACES]);
    expect(namespacesForRoute("/project")).toEqual([...SHARED_NAMESPACES]);
    expect(namespacesForRoute("/lab/swiper")).toEqual([...SHARED_NAMESPACES]);
  });

  it("命中路由 = shared + 路由专属", () => {
    expect(namespacesForRoute("/mine")).toEqual([
      "common",
      "tabs",
      "list",
      "errors",
      "mine",
      "theme",
      "language",
      "skins",
    ]);
  });

  it("最长前缀匹配（/tree/60 → /tree；/system 不会被 /s 之类误伤）", () => {
    expect(namespacesForRoute("/tree/60")).toContain("system");
    expect(namespacesForRoute("/system")).toContain("system");
    expect(namespacesForRoute("/system")).not.toContain("mine");
  });

  it("尾斜杠与根路径", () => {
    expect(namespacesForRoute("/mine/")).toEqual(namespacesForRoute("/mine"));
    expect(namespacesForRoute("/")).toEqual([...SHARED_NAMESPACES]);
  });

  it("不会把相似前缀当成命中（/miner、/loginx）", () => {
    expect(namespacesForRoute("/miner")).toEqual([...SHARED_NAMESPACES]);
    expect(namespacesForRoute("/loginx")).toEqual([...SHARED_NAMESPACES]);
  });
});

describe("pickMessages", () => {
  it("只挑指定 namespace，不修改入参", () => {
    const picked = pickMessages(zhMessages, ["common", "mine"]);
    expect(Object.keys(picked).sort()).toEqual(["common", "mine"]);
    expect(picked.common).toBe(zhMessages.common);
    expect(zhMessages.tabs).toBeDefined();
  });

  it("未知 namespace 忽略", () => {
    expect(pickMessages(zhMessages, ["nope"])).toEqual({});
  });

  it("中英文文案表的顶层 key 完全一致（否则会漏下发）", () => {
    expect(Object.keys(enMessages).sort()).toEqual(Object.keys(zhMessages).sort());
  });
});

describe("namespace 分类完整", () => {
  it("文案表的每个顶层 key 都被显式归类（shared / 某路由 / catalog-only）", () => {
    const catalog = Object.keys(zhMessages).filter((key) => key !== "appName");
    const classified = new Set<string>([
      ...SHARED_NAMESPACES,
      ...Object.values(ROUTE_NAMESPACES).flat(),
      ...CATALOG_ONLY_NAMESPACES,
    ]);
    expect(catalog.filter((key) => !classified.has(key))).toEqual([]);
    expect([...classified].filter((key) => !catalog.includes(key))).toEqual([]);
  });
});

describe("可达性扫描：每个页面的客户端组件用到的 namespace 都已下发", () => {
  const pages: [string, string][] = [];
  appPages(path.join(SRC, "app"), "", pages);

  it("至少扫描到全部页面", () => {
    expect(pages.map(([route]) => route).sort()).toEqual(
      [
        "/",
        "/article/web",
        "/lab",
        "/lab/calculator",
        "/lab/goal-manager",
        "/lab/lucky-draw",
        "/lab/nav",
        "/lab/net-test",
        "/lab/pixel-convert",
        "/lab/province-city",
        "/lab/swiper",
        "/lab/todo-list",
        "/login",
        "/mine",
        "/official",
        "/project",
        "/register",
        "/system",
        "/tree/[chapterId]",
      ].sort(),
    );
  });

  it.each(pages)("路由 %s 的客户端 namespace 都在下发清单内", (route, file) => {
    const { namespaces } = reachableClientNamespaces(file);
    const delivered = new Set<string>(namespacesForRoute(route));
    const missing = [...namespaces].filter((namespace) => !delivered.has(namespace));
    expect(missing, `${route} 缺少：${missing.join(", ")}`).toEqual([]);
  });

  it("扫描确实能看见真实调用（防「扫描器本身失效」的假绿）", () => {
    const mine = pages.find(([route]) => route === "/mine");
    expect(mine).toBeDefined();
    expect([...reachableClientNamespaces(mine?.[1] ?? "").namespaces]).toContain("mine");
    const login = pages.find(([route]) => route === "/login");
    expect([...reachableClientNamespaces(login?.[1] ?? "").namespaces].sort()).toEqual([
      "errors",
      "login",
    ]);
  });
});
