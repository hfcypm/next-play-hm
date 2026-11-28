import { WanError } from "../error";
import { wanRequest, wanRequestRaw } from "../client";
import type { User } from "../models";
import {
  WAN_ERROR_NOT_LOGIN,
  WAN_ERROR_SUCCESS,
  userInfoPageDtoSchema,
  userDtoSchema,
} from "../types";

/*
 * 用户仓库：复刻鸿蒙 UserRepository。
 * 登录/注册必须表单提交（JSON body 服务端解析不出参数）；注册即下发登录 cookie；
 * userinfo 的 errorCode === -1001 表示未登录（返回 null 而非抛错）；无独立积分
 * 接口，积分/等级/排名全部来自 coinInfo 节点。
 */

/** DTO → UI 模型转换唯一发生地（对应鸿蒙 User 模型） */
export function toUser(
  dto: { id: number; username: string; nickname: string; email: string; icon: string },
  coin: { coinCount: number; level: number; rank: number }
): User {
  return {
    id: dto.id,
    username: dto.username,
    nickname: dto.nickname,
    email: dto.email,
    icon: dto.icon,
    coinCount: coin.coinCount,
    level: coin.level,
    rank: coin.rank,
  };
}

/** 登录：成功后服务端 set-cookie 经调用方（代理/session 层）持久化 */
export async function login(
  username: string,
  password: string
): Promise<User> {
  const { result } = await wanRequest(userDtoSchema, "/user/login", {
    method: "POST",
    form: { username, password },
  });
  return toUser(result.data, { coinCount: result.data.coinCount, level: 0, rank: 0 });
}

/** 注册：注册即下发登录 cookie（注册即登录） */
export async function register(
  username: string,
  password: string,
  repassword: string
): Promise<User> {
  const { result } = await wanRequest(userDtoSchema, "/user/register", {
    method: "POST",
    form: { username, password, repassword },
  });
  return toUser(result.data, { coinCount: result.data.coinCount, level: 0, rank: 0 });
}

/**
 * 拉取完整用户信息（积分/等级/排名）。
 * -1001 未登录/失效 → 返回 null（对应鸿蒙 fetchUserInfo 失效清本地）。
 * 其余业务错误抛 WanError(BUSINESS)。
 */
export async function getUserInfo(cookie?: string): Promise<User | null> {
  const { result } = await wanRequest(userInfoPageDtoSchema, "/user/lg/userinfo/json", {
    cookie,
    // -1001 未登录不抛错，返回 null 由调用方清登录态
    acceptBusinessCodes: [WAN_ERROR_NOT_LOGIN],
  });
  if (result.errorCode === WAN_ERROR_NOT_LOGIN) {
    return null;
  }
  if (result.errorCode !== WAN_ERROR_SUCCESS) {
    throw WanError.business(result.errorCode, result.errorMsg);
  }
  const { userInfo, coinInfo } = result.data;
  if (!userInfo) {
    return null;
  }
  return toUser(userInfo, {
    coinCount: coinInfo?.coinCount ?? userInfo.coinCount,
    level: coinInfo?.level ?? 0,
    rank: coinInfo?.rank ?? 0,
  });
}

/**
 * 退出登录：服务端把 cookie 全部置空。
 * 请求失败也照样清本地（以客户端数据为准），因此这里吞掉业务错误只尽力而为。
 */
export async function logout(cookie?: string): Promise<void> {
  try {
    await wanRequestRaw("/user/logout/json", { cookie });
  } catch {
    // 对应鸿蒙 logout「请求失败也照样清本地」的语义
  }
}
