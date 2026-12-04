import type { CoinRankEntry, CoinRecord, User } from "../models";
import type { CoinRankEntryDto, CoinRecordDto, UserDto } from "../types";

/*
 * 用户域：DTO → UI 模型映射（对应鸿蒙 User 模型）。
 * 登录 / 注册 / 登出 / 用户信息全部经 /api/wan 代理在浏览器侧完成（hooks/wan-queries.ts），
 * 上一版遗留的服务端 login/register/getUserInfo/logout 无调用方，已删除。
 */

/** 积分/等级/排名来自 userinfo 的 coinInfo 节点（登录/注册响应没有，兜底 0） */
export interface CoinSummary {
  coinCount: number;
  level: number;
  rank: number;
}

export function toUser(dto: UserDto, coin: CoinSummary): User {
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

/** 积分明细：date 是毫秒时间戳，原样保留（展示时再格式化，见 lib/format/time.ts） */
export function toCoinRecord(dto: CoinRecordDto): CoinRecord {
  return {
    id: dto.id,
    coinCount: dto.coinCount,
    date: dto.date,
    desc: dto.desc,
    reason: dto.reason,
  };
}

/** 积分排行榜条目：字段一一对应，rank 已在 DTO 层归一为数字 */
export function toCoinRankEntry(dto: CoinRankEntryDto): CoinRankEntry {
  return {
    userId: dto.userId,
    username: dto.username,
    nickname: dto.nickname,
    rank: dto.rank,
    coinCount: dto.coinCount,
    level: dto.level,
  };
}

/** 排行展示名：昵称优先，兜底用户名（与 userDisplayName 同一规则） */
export function coinRankDisplayName(entry: CoinRankEntry): string {
  const nickname = entry.nickname.trim();
  return nickname === "" ? entry.username : nickname;
}
