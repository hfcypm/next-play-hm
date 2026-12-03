import { describe, expect, it } from "vitest";
import {
  isBlockedHostname,
  isPrivateAddress,
  isPrivateIpv4,
  isPrivateIpv6,
  isReaderHostAllowed,
  parseExternalUrl,
  parseHostAllowlist,
} from "./url-policy";

describe("parseExternalUrl", () => {
  it("接受公网 http/https 并规范化", () => {
    expect(parseExternalUrl("https://mp.weixin.qq.com/s/abc")?.hostname).toBe("mp.weixin.qq.com");
    expect(parseExternalUrl("http://example.com/a?b=1")?.protocol).toBe("http:");
  });

  it("拒绝非 http(s) 协议", () => {
    for (const raw of [
      "javascript:alert(1)",
      "data:text/html,<script>1</script>",
      "file:///etc/passwd",
      "ftp://example.com/x",
    ]) {
      expect(parseExternalUrl(raw)).toBeNull();
    }
  });

  it("拒绝内嵌凭据", () => {
    expect(parseExternalUrl("https://user:pass@example.com/")).toBeNull();
  });

  it("拒绝私网 / 回环 / 链路本地 / 元数据主机", () => {
    for (const raw of [
      "http://localhost:3000/",
      "http://127.0.0.1/",
      "http://127.0.0.53/",
      "http://10.0.0.5/",
      "http://192.168.1.1/",
      "http://172.16.0.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://[::1]/",
      "http://[fe80::1]/",
      "http://[fc00::1]/",
      "http://metadata.google.internal/",
      "http://foo.internal/",
      "http://printer.local/",
    ]) {
      expect(parseExternalUrl(raw), raw).toBeNull();
    }
  });

  it("拒绝空串、超长串与非法串", () => {
    expect(parseExternalUrl("")).toBeNull();
    expect(parseExternalUrl("not a url")).toBeNull();
    expect(parseExternalUrl(`https://example.com/${"a".repeat(3000)}`)).toBeNull();
  });

  it("公网 IP 字面量可用", () => {
    expect(parseExternalUrl("https://93.184.216.34/")?.hostname).toBe("93.184.216.34");
  });
});

describe("IP 判定", () => {
  it("IPv4 私网段", () => {
    expect(isPrivateIpv4("127.0.0.1")).toBe(true);
    expect(isPrivateIpv4("10.255.255.255")).toBe(true);
    expect(isPrivateIpv4("172.31.255.255")).toBe(true);
    expect(isPrivateIpv4("172.32.0.1")).toBe(false);
    expect(isPrivateIpv4("100.64.0.1")).toBe(true);
    expect(isPrivateIpv4("224.0.0.1")).toBe(true);
    expect(isPrivateIpv4("8.8.8.8")).toBe(false);
    expect(isPrivateIpv4("999.1.1.1")).toBe(true); // 非法即危险
  });

  it("IPv6 私网段", () => {
    expect(isPrivateIpv6("::1")).toBe(true);
    expect(isPrivateIpv6("fd00::1")).toBe(true);
    expect(isPrivateIpv6("fe80::1")).toBe(true);
    expect(isPrivateIpv6("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateIpv6("::ffff:8.8.8.8")).toBe(false);
    expect(isPrivateIpv6("2606:4700:4700::1111")).toBe(false);
  });

  it("isPrivateAddress 按地址族分派", () => {
    expect(isPrivateAddress("192.168.0.1")).toBe(true);
    expect(isPrivateAddress("2606:4700::1")).toBe(false);
  });
});

describe("isBlockedHostname", () => {
  it("大小写与尾点归一", () => {
    expect(isBlockedHostname("LOCALHOST.")).toBe(true);
    expect(isBlockedHostname("Example.COM")).toBe(false);
  });
});

describe("主机白名单", () => {
  it("解析：去空白、小写、忽略空项", () => {
    expect(parseHostAllowlist(" A.com , .b.com ,, ")).toEqual(["a.com", "b.com"]);
  });

  it("精确匹配或子域匹配，不匹配后缀相似域名", () => {
    const allowlist = ["wanandroid.com", "weixin.qq.com"];
    expect(isReaderHostAllowed("wanandroid.com", allowlist)).toBe(true);
    expect(isReaderHostAllowed("www.wanandroid.com", allowlist)).toBe(true);
    expect(isReaderHostAllowed("mp.weixin.qq.com", allowlist)).toBe(true);
    expect(isReaderHostAllowed("evil-wanandroid.com", allowlist)).toBe(false);
    expect(isReaderHostAllowed("wanandroid.com.evil.example", allowlist)).toBe(false);
    expect(isReaderHostAllowed("qq.com", allowlist)).toBe(false);
  });
});
