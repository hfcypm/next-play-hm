"use client";

import { useReportWebVitals } from "next/web-vitals";

/*
 * Core Web Vitals 上报：sendBeacon 优先（不阻塞页面卸载），失败退回 keepalive fetch。
 * 服务端 /api/vitals 只打结构化日志；需要指标告警时在采集侧接平台即可。
 */

function report(metric: {
  name: string;
  value: number;
  rating?: string;
  navigationType?: string;
  navigationURL?: string;
}): void {
  const body = JSON.stringify({
    name: metric.name,
    value: metric.value,
    rating: metric.rating,
    navigationType: metric.navigationType,
    navigationURL: metric.navigationURL,
  });
  if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/vitals", body)) {
    return;
  }
  void fetch("/api/vitals", { method: "POST", body, keepalive: true }).catch(() => undefined);
}

export function WebVitals() {
  useReportWebVitals(report);
  return null;
}
