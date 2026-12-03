import { describe, expect, it } from "vitest";
import { buildCsp } from "./csp";

const directives = (csp: string) =>
  Object.fromEntries(
    csp.split(";").map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name, values];
    }),
  );

describe("buildCsp", () => {
  it("生产：script-src 带 nonce + strict-dynamic，不带 unsafe-eval", () => {
    const csp = buildCsp({ nonce: "abc123", isDev: false });
    const d = directives(csp);
    expect(d["script-src"]).toEqual(["'self'", "'nonce-abc123'", "'strict-dynamic'"]);
    expect(csp).not.toContain("unsafe-eval");
    expect(d["upgrade-insecure-requests"]).toEqual([]);
  });

  it("style-src 不带 nonce（否则 'unsafe-inline' 被浏览器忽略，React 内联样式全被拦）", () => {
    const d = directives(buildCsp({ nonce: "n", isDev: false }));
    expect(d["style-src"]).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it("开发：放行 eval 与 HMR WebSocket，不强制 https", () => {
    const csp = buildCsp({ nonce: "n", isDev: true });
    const d = directives(csp);
    expect(d["script-src"]).toContain("'unsafe-eval'");
    expect(d["connect-src"]).toEqual(["'self'", "ws:", "wss:"]);
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("report-uri 可选", () => {
    expect(buildCsp({ nonce: "n", isDev: false })).not.toContain("report-uri");
    expect(
      directives(buildCsp({ nonce: "n", isDev: false, reportUri: "/api/csp-report" }))[
        "report-uri"
      ],
    ).toEqual(["/api/csp-report"]);
  });

  it("收紧项：object-src none、frame-ancestors self、base-uri self", () => {
    const d = directives(buildCsp({ nonce: "n", isDev: false }));
    expect(d["object-src"]).toEqual(["'none'"]);
    expect(d["frame-ancestors"]).toEqual(["'self'"]);
    expect(d["base-uri"]).toEqual(["'self'"]);
    expect(d["form-action"]).toEqual(["'self'"]);
  });
});
