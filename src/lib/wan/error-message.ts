import { WAN_ERROR_KIND, WanError } from "./error";

/*
 * WanError → 用户友好文案映射：kind → i18n key；
 * 业务错误（BUSINESS）直接透传服务端 errorMsg（wanandroid 返回中文文案）。
 * t 由调用方注入（next-intl 的 useTranslations），避免本模块耦合 React。
 */

export function wanErrorI18nKey(error: unknown): string | null {
  if (!(error instanceof WanError)) {
    return "errors.networkGeneric";
  }
  switch (error.kind) {
    case WAN_ERROR_KIND.NETWORK:
      return "errors.kindNetwork";
    case WAN_ERROR_KIND.TIMEOUT:
      return "errors.kindTimeout";
    case WAN_ERROR_KIND.SERVER:
      return "errors.kindServer";
    case WAN_ERROR_KIND.CLIENT:
      return "errors.kindClient";
    case WAN_ERROR_KIND.PARSE:
      return "errors.kindParse";
    case WAN_ERROR_KIND.BUSINESS:
      return null;
    default:
      return "errors.networkGeneric";
  }
}

export function friendlyWanError(error: unknown, t: (key: string) => string): string {
  if (error instanceof WanError && error.kind === WAN_ERROR_KIND.BUSINESS) {
    return error.message;
  }
  const key = wanErrorI18nKey(error);
  if (key !== null) {
    return t(key);
  }
  return error instanceof Error ? error.toString() : String(error);
}
