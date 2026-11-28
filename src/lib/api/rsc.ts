import { cookies } from "next/headers";
import { WAN_AUTH_COOKIE } from "./session";

/** RSC 读取登录态 cookie（wanandroid cookie 合并串）。仅读，不写。 */
export async function getWanAuthCookie(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(WAN_AUTH_COOKIE)?.value;
}
