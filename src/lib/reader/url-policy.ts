/*
 * 外链 URL 策略：/article/web（RSC 校验）与 /api/reader（服务端抓取）共用。
 *
 * - parseExternalUrl：只接受 http/https、禁止内嵌凭据（user:pass@）、禁止私网 /
 *   回环 / 链路本地 / 云元数据主机名 —— 这是「可信外壳里能装什么」的第一道闸。
 * - isReaderHostAllowed：阅读模式服务端抓取的主机白名单 —— SSRF 的边界。
 *   白名单之外的站点仍可在 iframe 里打开（降级），但绝不会被服务端抓取。
 *
 * 纯函数、无服务端依赖，RSC / Route Handler / 客户端均可导入。
 */

/** 阅读模式默认主机白名单（可通过 READER_ALLOWED_HOSTS 追加/覆盖） */
export const DEFAULT_READER_ALLOWED_HOSTS: readonly string[] = [
  // 玩 Android 自有
  "wanandroid.com",
  // 国内技术社区
  "weixin.qq.com",
  "jianshu.com",
  "csdn.net",
  "zhihu.com",
  "juejin.cn",
  "juejin.im",
  "cnblogs.com",
  "segmentfault.com",
  "51cto.com",
  "imooc.com",
  "jb51.net",
  "oschina.net",
  "infoq.cn",
  "ithome.com",
  "sspai.com",
  "36kr.com",
  "qq.com",
  "163.com",
  "sina.com.cn",
  "sohu.com",
  "baidu.com",
  "aliyun.com",
  "tencent.com",
  "huawei.com",
  "xiaomi.com",
  "oppo.com",
  "vivo.com.cn",
  "meizu.com",
  "hencoder.com",
  "gityuan.com",
  "v2ex.com",
  "coolshell.cn",
  "ruanyifeng.com",
  "zhangxinxu.com",
  "yuque.com",
  // Android / 官方文档
  "android.com",
  "googleblog.com",
  "google.cn",
  "google.dev",
  "google.com",
  "kotlinlang.org",
  "jetbrains.com",
  "github.com",
  "github.io",
  "gitlab.com",
  "gitee.com",
  "apache.org",
  "microsoft.com",
  "mozilla.org",
  "web.dev",
  "react.dev",
  "nextjs.org",
  "nodejs.org",
  "nodejs.cn",
  "reactnative.cn",
  "flutter.cn",
  "dart.cn",
  "go.dev",
  "rust-lang.org",
  "python.org",
  // 海外技术媒体 / 博客
  "medium.com",
  "dev.to",
  "hackernoon.com",
  "substack.com",
  "hashnode.com",
  "stackoverflow.com",
  "freecodecamp.org",
  "smashingmagazine.com",
  "css-tricks.com",
  "overreacted.io",
  "proandroiddev.com",
  "androidauthority.com",
  "xda-developers.com",
  "9to5google.com",
  "infoq.com",
  "dzone.com",
  "baeldung.com",
  "towardsdatascience.com",
  "aws.amazon.com",
  "cloud.google.com",
  "azure.microsoft.com",
  "cloudflare.com",
  "vercel.com",
  "netlify.com",
  "techcrunch.com",
  "arstechnica.com",
  "theverge.com",
  "wired.com",
];

const MAX_URL_LENGTH = 2048;

/** 整体禁止的主机名（回环 / 内网 / 云元数据） */
const BLOCKED_HOSTS = new Set(["localhost", "metadata", "instance-data", "broadcasthost"]);

/** 禁止的主机名后缀（内网约定域） */
const BLOCKED_HOST_SUFFIXES = [
  ".localhost",
  ".local",
  ".localdomain",
  ".internal",
  ".intranet",
  ".corp",
  ".private",
  ".lan",
  ".home.arpa",
];

const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function isIpv4(host: string): boolean {
  const match = IPV4_PATTERN.exec(host);
  return match !== null && match.slice(1).every((part) => Number(part) <= 255);
}

export function isIpv6(host: string): boolean {
  return host.includes(":");
}

/** IPv4 是否属于非公网地址段（私网 / 回环 / 链路本地 / CGNAT / 保留 / 组播） */
export function isPrivateIpv4(ip: string): boolean {
  const match = IPV4_PATTERN.exec(ip);
  if (match === null) {
    return true; // 解析不了就按危险处理
  }
  const [a, b, c, d] = match.slice(1).map(Number) as [number, number, number, number];
  if ([a, b, c, d].some((part) => part > 255)) {
    return true;
  }
  if (a === 0 || a === 10 || a === 127) return true; // 0/8、10/8、127/8
  if (a === 169 && b === 254) return true; // 链路本地（含 169.254.169.254 元数据）
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12
  if (a === 192 && b === 168) return true; // 192.168/16
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18/15 基准测试
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64/10 CGNAT
  if (a >= 224) return true; // 组播 + 保留 + 广播
  return false;
}

/** IPv6 是否属于非公网地址段（回环 / 未指定 / ULA / 链路本地 / 组播 / 文档 / NAT64 / 内嵌 IPv4） */
export function isPrivateIpv6(ip: string): boolean {
  const host =
    ip
      .toLowerCase()
      .replace(/^\[|\]$/g, "")
      .split("%")[0] ?? "";
  if (host === "::1" || host === "::" || host === "0:0:0:0:0:0:0:1" || host === "0:0:0:0:0:0:0:0") {
    return true;
  }
  // IPv4 映射 / 兼容地址：取末段 IPv4 判定
  const mapped = /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(host);
  if (mapped !== null) {
    return isPrivateIpv4(mapped[1] ?? "");
  }
  const first = host.split(":")[0] ?? "";
  if (first === "fc" || first === "fd" || first.startsWith("fc") || first.startsWith("fd")) {
    return true; // fc00::/7 唯一本地
  }
  if (/^fe[89ab]/.test(first)) {
    return true; // fe80::/10 链路本地
  }
  if (first === "ff") {
    return true; // ff00::/8 组播
  }
  if (host.startsWith("2001:db8:") || host.startsWith("2001:0db8:")) {
    return true; // 文档地址
  }
  if (host.startsWith("64:ff9b:")) {
    return true; // NAT64
  }
  return false;
}

/** 任意 IP 字面量是否非公网 */
export function isPrivateAddress(ip: string): boolean {
  return isIpv6(ip) ? isPrivateIpv6(ip) : isPrivateIpv4(ip);
}

/** 主机名是否整体禁止（内网约定域、回环、IP 字面量中的非公网地址） */
export function isBlockedHostname(hostname: string): boolean {
  const host = hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "");
  if (host === "") {
    return true;
  }
  if (BLOCKED_HOSTS.has(host)) {
    return true;
  }
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return true;
  }
  if (isIpv4(host) || isIpv6(host)) {
    return isPrivateAddress(host);
  }
  return false;
}

/**
 * 校验并规范化外链 URL；不合法返回 null。
 * 规则：http/https、长度 ≤ 2048、禁止内嵌凭据、禁止非公网主机名。
 */
export function parseExternalUrl(raw: string): URL | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_URL_LENGTH) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return null;
  }
  if (url.username !== "" || url.password !== "") {
    return null;
  }
  if (isBlockedHostname(url.hostname)) {
    return null;
  }
  return url;
}

/** 解析逗号分隔的主机白名单（小写、去空白、忽略空项） */
export function parseHostAllowlist(csv: string): string[] {
  return csv
    .split(",")
    .map((entry) => entry.trim().toLowerCase().replace(/^\.+/, "").replace(/\.$/, ""))
    .filter((entry) => entry !== "");
}

/** 主机是否命中白名单（精确匹配或白名单域名的子域） */
export function isReaderHostAllowed(hostname: string, allowlist: readonly string[]): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return allowlist.some((entry) => host === entry || host.endsWith(`.${entry}`));
}
