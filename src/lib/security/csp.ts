/*
 * Content-Security-Policy 构造（纯函数，便于单测）。
 *
 * 关键取舍：
 * - script-src 用 nonce + 'strict-dynamic'：只有 Next 渲染时带 nonce 的脚本能执行，
 *   注入的 <script> 一律被拦（nonce CSP 要求页面动态渲染，见 proxy.ts）
 * - style-src 刻意不带 nonce：React 的 style={{...}}（字号缩放、滚动条位移等）属于
 *   style 属性，nonce 管不到；而一旦 style-src 里出现 nonce，浏览器会忽略
 *   'unsafe-inline'，所有内联样式都会被拦 —— 所以这里只能 'self' + 'unsafe-inline'
 * - frame-src 放开 http/https：文章详情页要在 iframe 里装第三方原文（url 已过
 *   lib/reader/url-policy 校验，且顶栏常驻真实主机名）
 * - img-src 放开 https：Banner / 项目封面 / 阅读模式正文图片来自任意 https 站点
 */

export interface CspOptions {
  nonce: string;
  isDev: boolean;
  /** 违规上报端点（Report-Only 阶段靠它发现误拦） */
  reportUri?: string;
}

export function buildCsp({ nonce, isDev, reportUri }: CspOptions): string {
  const directives = [
    "default-src 'self'",
    // 开发态 React 需要 eval 重建服务端错误栈
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "font-src 'self'",
    // 开发态 HMR 走 WebSocket
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    "frame-src https: http:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ];
  // 仅生产：本地 http 开发一旦带上会强制升级为 https
  if (!isDev) {
    directives.push("upgrade-insecure-requests");
  }
  if (reportUri !== undefined && reportUri !== "") {
    directives.push(`report-uri ${reportUri}`);
  }
  return directives.join("; ");
}
