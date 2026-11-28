/*
 * Cookie 合并器：复刻鸿蒙 CookieInterceptor.mergeCookies 的完整语义。
 * 输入当前 cookie 合并串（"k=v; k2=v2"）与上游 set-cookie 列表，
 * 输出合并后的串；全部被删除时返回 null（调用方据此移除 cookie）。
 * 规则：
 * 1. 现有 jar 按 ";" 拆分、首个 "=" 前为名，进 Map
 * 2. 每条 set-cookie 只取 ";" 前第一段 name=value
 * 3. 值为 '' 或 '""' 视为删除该 cookie（logout 置空语义）
 * 4. 其余覆盖写回
 */

export function parseCookieJar(jar: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of jar.split(";")) {
    const trimmed = part.trim();
    if (trimmed === "") {
      continue;
    }
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const name = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    map.set(name, value);
  }
  return map;
}

export function serializeCookieJar(jar: Map<string, string>): string | null {
  if (jar.size === 0) {
    return null;
  }
  return Array.from(jar.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

/**
 * 合并上游 set-cookie 到现有 jar。
 * @returns 合并后的 cookie 串；jar 为空时返回 null
 */
export function mergeCookies(
  current: string | undefined,
  setCookieValues: readonly string[]
): string | null {
  const jar =
    current !== undefined && current !== ""
      ? parseCookieJar(current)
      : new Map<string, string>();

  for (const setCookie of setCookieValues) {
    const firstSegment = setCookie.split(";")[0]?.trim() ?? "";
    const eq = firstSegment.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const name = firstSegment.slice(0, eq).trim();
    const value = firstSegment.slice(eq + 1).trim();
    if (value === "" || value === '""') {
      jar.delete(name);
    } else {
      jar.set(name, value);
    }
  }

  return serializeCookieJar(jar);
}
