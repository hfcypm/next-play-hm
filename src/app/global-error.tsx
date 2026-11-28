"use client";

/*
 * 全局错误边界：根布局本身抛错时的最后防线（error.tsx 不在根布局内时兜不住）。
 * 必须自带 <html>/<body>；next-intl 文案可能不可用，使用中英双语硬编码。
 */

import "./globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="zh">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: 360,
            padding: 24,
            textAlign: "center",
            borderRadius: 20,
            border: "0.5px solid rgba(255,255,255,0.6)",
            background: "rgba(255,255,255,0.6)",
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            页面出错了 / Something went wrong
          </h2>
          <p style={{ margin: "8px 0 0", fontSize: 13, color: "#666" }}>
            刷新重试，或稍后再来 / Try again, or come back later.
          </p>
          {error.digest ? (
            <p style={{ margin: "4px 0 0", fontSize: 11, color: "#999" }}>digest: {error.digest}</p>
          ) : null}
          <button
            onClick={reset}
            style={{
              marginTop: 20,
              padding: "8px 24px",
              borderRadius: 9999,
              border: "none",
              background: "#E8423F",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            重试 / Retry
          </button>
        </div>
      </body>
    </html>
  );
}
