import type { SVGProps } from "react";
import type { AppSkin } from "@/lib/config/skins";

/*
 * 皮肤装饰的 SVG 图形（纯展示，无交互、无脚本）。
 *
 * - 颜色优先走 currentColor，由 skins.css 按皮肤与明暗注入（蝙蝠 / 雪花 / 星星 / 竹叶）；
 *   固定色只用于本身不随明暗变化的部分（灯笼的红、粽叶的绿）
 * - 渐变 id 用带 skin- 前缀的静态名字：同一页面里多个实例引用同一份定义，内容完全一致，
 *   重复 id 没有副作用（避免 useId 生成的冒号 id 在 url(#…) 里出兼容问题）
 * - viewBox 比例由装饰层的外层容器用 aspect-ratio 保持，这里不写死宽高
 */

export function Lantern(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 80 180" {...props}>
      <defs>
        <radialGradient id="skin-lantern-body" cx="50%" cy="42%" r="62%">
          <stop offset="0" stopColor="#ff7a66" />
          <stop offset="0.55" stopColor="#d9202b" />
          <stop offset="1" stopColor="#9a0f1b" />
        </radialGradient>
      </defs>
      <path d="M40 0v34" stroke="#e3b341" strokeWidth="2" />
      <rect x="29" y="32" width="22" height="8" rx="2.5" fill="#e3b341" />
      <ellipse cx="40" cy="78" rx="31" ry="38" fill="url(#skin-lantern-body)" />
      <ellipse
        cx="40"
        cy="78"
        rx="19"
        ry="38"
        fill="none"
        stroke="#f6d365"
        strokeOpacity="0.55"
        strokeWidth="1.4"
      />
      <ellipse
        cx="40"
        cy="78"
        rx="6.5"
        ry="38"
        fill="none"
        stroke="#f6d365"
        strokeOpacity="0.55"
        strokeWidth="1.4"
      />
      <rect x="29" y="114" width="22" height="8" rx="2.5" fill="#e3b341" />
      <path d="M40 122v10" stroke="#e3b341" strokeWidth="2" />
      <path d="M33 132h14l-2.5 36h-9z" fill="#c8102e" />
      <path
        d="M36.5 134v32M40 134v34M43.5 134v32"
        stroke="#f6d365"
        strokeOpacity="0.8"
        strokeWidth="1"
      />
    </svg>
  );
}

export function Star4(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M12 0l2.2 9.8L24 12l-9.8 2.2L12 24l-2.2-9.8L0 12l9.8-2.2z" fill="currentColor" />
    </svg>
  );
}

export function Snowflake(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        {/* 三条主臂 */}
        <path d="M12 2v20M3.34 7l17.32 10M20.66 7L3.34 17" />
        {/* 每条主臂上的两簇分叉（顶点落在主臂上，分叉朝臂尖方向张开） */}
        <path d="M9.6 4.4L12 7l2.4-2.6M9.6 19.6L12 17l2.4 2.6" />
        <path d="M19.78 13.72L16.33 14.5l1.05 3.38M4.22 10.28l3.45-.8-1.05-3.38" />
        <path d="M4.22 13.72l3.45.78-1.05 3.38M19.78 10.28l-3.45-.78 1.05-3.38" />
      </g>
    </svg>
  );
}

export function Pumpkin(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 120 112" {...props}>
      <defs>
        <radialGradient id="skin-pumpkin-body" cx="50%" cy="42%" r="62%">
          <stop offset="0" stopColor="#ffb347" />
          <stop offset="0.65" stopColor="#f07a12" />
          <stop offset="1" stopColor="#b9500a" />
        </radialGradient>
      </defs>
      <path d="M57 26c1-10 5-17 12-20l4 6c-4 2-6 7-6 14z" fill="#5a7d2a" />
      <ellipse cx="60" cy="68" rx="54" ry="40" fill="url(#skin-pumpkin-body)" />
      <ellipse
        cx="60"
        cy="68"
        rx="33"
        ry="40"
        fill="none"
        stroke="#b9500a"
        strokeOpacity="0.45"
        strokeWidth="2"
      />
      <ellipse
        cx="60"
        cy="68"
        rx="11"
        ry="40"
        fill="none"
        stroke="#b9500a"
        strokeOpacity="0.45"
        strokeWidth="2"
      />
      {/* 镂空五官：夜里由 skins.css 换成发光的暖黄 */}
      <g className="skin-pumpkin__face" fill="#3a1c0c">
        <path d="M34 60l13-15 9 15z" />
        <path d="M86 60L73 45l-9 15z" />
        <path d="M55 70l5-7 5 7z" />
        <path d="M32 80c4 6 9 6 13 2l4 6 6-6 5 6 5-6 6 6 4-6c4 4 9 4 13-2-5 13-16 18-28 18s-23-5-28-18z" />
      </g>
    </svg>
  );
}

export function SpiderWeb(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 150 150" {...props}>
      <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
        {/* 放射丝：0° / 22.5° / 45° / 67.5° / 90° */}
        <path d="M0 0L148 0M0 0L136.7 56.6M0 0L104.7 104.7M0 0L56.6 136.7M0 0L0 148" />
        {/* 三圈横丝：相邻放射丝之间向内收（控制点半径 = 0.86r），形成蛛网的下垂弧 */}
        <path d="M48 0Q40.5 8.1 44.3 18.4Q34.3 22.9 33.9 33.9Q22.9 34.3 18.4 44.3Q8.1 40.5 0 48" />
        <path d="M85 0Q71.7 14.3 78.5 32.5Q60.8 40.6 60.1 60.1Q40.6 60.8 32.5 78.5Q14.3 71.7 0 85" />
        <path d="M122 0Q102.9 20.5 112.7 46.7Q87.2 58.3 86.3 86.3Q58.3 87.2 46.7 112.7Q20.5 102.9 0 122" />
      </g>
    </svg>
  );
}

export function Bat(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 24" {...props}>
      <path
        d="M24 7L21 2l-.5 4.5C17 5 13 4.5 9 6 6 7 3 8 0 9c2.5 1 4.5 2.5 6 5 2-2 4-2.5 6-1.5.5 2 1.5 3.5 3 5 1.5-2 3-3 5-3 .5 2.5 1.5 5 4 6.5 2.5-1.5 3.5-4 4-6.5 2 0 3.5 1 5 3 1.5-1.5 2.5-3 3-5 2-1 4-.5 6 1.5 1.5-2.5 3.5-4 6-5-3-1-6-2-9-3-4-1.5-8-1-11.5.5L27 2z"
        fill="currentColor"
      />
    </svg>
  );
}

export function SkyLantern(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 40 56" {...props}>
      <defs>
        <linearGradient id="skin-sky-lantern-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffc061" />
          <stop offset="1" stopColor="#f2552c" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="45" r="11" fill="#ffd166" fillOpacity="0.35" />
      <path
        d="M8 8c4-5 20-5 24 0 3 16 2 26-1 34-6 3-16 3-22 0-3-8-4-18-1-34z"
        fill="url(#skin-sky-lantern-body)"
      />
      <ellipse cx="20" cy="43" rx="8" ry="3" fill="#ffe9a8" />
    </svg>
  );
}

export function BambooLeaves(props: SVGProps<SVGSVGElement>) {
  // 一束从顶部落下的竹叶：叶片绕束口扇形展开（旋转角为正 = 顺时针 = 朝左下）
  const leaves: { rotate: number; scale: number }[] = [
    { rotate: 40, scale: 0.9 },
    { rotate: 22, scale: 1.12 },
    { rotate: 4, scale: 0.96 },
    { rotate: -16, scale: 1.08 },
    { rotate: -36, scale: 0.84 },
  ];
  return (
    <svg viewBox="0 0 200 160" {...props}>
      {leaves.map((leaf) => (
        <path
          key={leaf.rotate}
          d="M0 0C18 30 18 90 0 130-18 90-18 30 0 0z"
          transform={`translate(150 -8) rotate(${leaf.rotate}) scale(${leaf.scale})`}
        />
      ))}
    </svg>
  );
}

export function Zongzi(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 110 110" {...props}>
      <path d="M55 8L98 80q5 12-8 14H20Q7 92 12 80z" fill="#4f9a3a" />
      <path
        d="M55 8L38 94M55 8L72 94M24 58L88 58"
        fill="none"
        stroke="#2f6f24"
        strokeOpacity="0.5"
        strokeWidth="2"
      />
      <g className="skin-zongzi__rope" fill="none" stroke="#d9480f" strokeLinecap="round">
        <path d="M20 72q35 14 70 0" strokeWidth="4" />
        <path d="M55 79q-11 9-17 4M55 79q11 9 17 4" strokeWidth="3" />
      </g>
    </svg>
  );
}

export function Leaf(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 28 12" {...props}>
      <path d="M1 6C8-2 20-2 27 6 20 14 8 14 1 6z" fill="currentColor" />
      <path d="M3 6h22" stroke="#000" strokeOpacity="0.22" strokeWidth="0.8" />
    </svg>
  );
}

/** 「我的」页皮肤卡片右下角的小图标：每个皮肤一个一眼能认出的代表物 */
export function SkinGlyph({ skin, className }: { skin: AppSkin; className?: string }) {
  switch (skin) {
    case "spring-festival":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden>
          <path d="M20 1v6" stroke="#e3b341" strokeWidth="2" />
          <rect x="14" y="6" width="12" height="4" rx="1.5" fill="#e3b341" />
          <ellipse cx="20" cy="19" rx="13" ry="11" fill="#d9202b" />
          <ellipse
            cx="20"
            cy="19"
            rx="6"
            ry="11"
            fill="none"
            stroke="#f6d365"
            strokeOpacity="0.7"
            strokeWidth="1.2"
          />
          <rect x="14" y="28" width="12" height="4" rx="1.5" fill="#e3b341" />
          <path d="M20 32v6" stroke="#d9202b" strokeWidth="2.5" />
        </svg>
      );
    case "christmas":
      return <Snowflake className={className} style={{ color: "#1f7a4c" }} aria-hidden />;
    case "halloween":
      return <Pumpkin className={className} aria-hidden />;
    case "mid-autumn":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden>
          <circle cx="20" cy="20" r="16" fill="#f6d98a" />
          <circle cx="26" cy="14" r="3.4" fill="#d9a441" fillOpacity="0.45" />
          <circle cx="14" cy="24" r="2.6" fill="#d9a441" fillOpacity="0.4" />
          <circle cx="24" cy="28" r="2" fill="#d9a441" fillOpacity="0.35" />
        </svg>
      );
    case "qixi":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden>
          <path d="M15 3l3 12 12 3-12 3-3 12-3-12-12-3 12-3z" fill="#d6336c" />
          <path d="M31 2l1.4 5.6L38 9l-5.6 1.4L31 16l-1.4-5.6L24 9l5.6-1.4z" fill="#f06595" />
        </svg>
      );
    case "duanwu":
      return <Zongzi className={className} aria-hidden />;
    default:
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden>
          <circle cx="20" cy="20" r="14" fill="none" stroke="#8a8f99" strokeWidth="2.5" />
          <circle cx="20" cy="20" r="5.5" fill="#e8423f" />
        </svg>
      );
  }
}
