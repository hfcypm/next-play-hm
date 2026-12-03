"use client";

import type { CSSProperties, ReactNode } from "react";
import type { AppSkin } from "@/lib/config/skins";
import {
  BambooLeaves,
  Bat,
  Lantern,
  Leaf,
  Pumpkin,
  SkyLantern,
  Snowflake,
  SpiderWeb,
  Star4,
  Zongzi,
} from "./ornaments";
import { useSkin } from "./skin-provider";

/*
 * 皮肤装饰层：按当前皮肤渲染「背景场景 + 前景粒子」两层纯展示 DOM。
 *
 * - 背景层（z-index:-1）：灯笼 / 彩灯 / 月亮 / 蛛网 / 南瓜 / 粽叶 —— 画在内容之下
 * - 粒子层（z-index:-1，DOM 在背景层之后）：雪 / 星芒 / 蝙蝠 / 孔明灯 / 落叶 ——
 *   叠在背景层之上，但仍在页面内容之下：粒子从玻璃卡片后面飘过，不遮挡文字与按钮
 *   （层级契约见 lib/config/skins.test.ts 的「装饰层不得盖住内容」）
 * - 全部 aria-hidden + pointer-events:none，不拦截点击、不进无障碍树
 * - 粒子位置是写死的常量（不用 Math.random），SSR 与水合结果一致
 * - 动画只改 transform / opacity；prefers-reduced-motion 下由 skins.css 整体停用
 */

type StyleWithVars = CSSProperties & Record<`--${string}`, string | number>;

interface Particle {
  /** 视口宽度百分比 */
  left: number;
  /** 视口高度百分比（飘落类粒子从顶部外侧出发，不需要） */
  top?: number;
  /** px */
  size: number;
  /** 秒 */
  duration: number;
  /** 秒（负值 = 页面打开时已在动画中途，粒子天然散开） */
  delay: number;
  /** px：整个周期内的水平漂移 */
  drift: number;
}

function particleStyle(p: Particle): StyleWithVars {
  return {
    left: `${p.left}%`,
    top: p.top === undefined ? undefined : `${p.top}%`,
    width: p.size,
    height: p.size,
    animationDuration: `${p.duration}s`,
    animationDelay: `${p.delay}s`,
    "--skin-drift": `${p.drift}px`,
  };
}

function keyOf(prefix: string, index: number): string {
  return `${prefix}-${index}`;
}

// —— 春节：金色星芒 ——
const SPARKS: Particle[] = [
  { left: 6, top: 10, size: 16, duration: 3.2, delay: 0, drift: 0 },
  { left: 17, top: 27, size: 12, duration: 2.6, delay: -1.1, drift: 0 },
  { left: 29, top: 8, size: 14, duration: 3.6, delay: -2.3, drift: 0 },
  { left: 41, top: 21, size: 11, duration: 2.8, delay: -0.6, drift: 0 },
  { left: 54, top: 6, size: 15, duration: 3.4, delay: -1.8, drift: 0 },
  { left: 66, top: 25, size: 12, duration: 2.4, delay: -2.9, drift: 0 },
  { left: 78, top: 12, size: 17, duration: 3.8, delay: -0.4, drift: 0 },
  { left: 90, top: 31, size: 11, duration: 3, delay: -1.5, drift: 0 },
  { left: 24, top: 46, size: 10, duration: 2.9, delay: -2, drift: 0 },
  { left: 73, top: 50, size: 13, duration: 3.3, delay: -0.9, drift: 0 },
];

// —— 圣诞：雪粒 + 雪花片 ——
const FLAKES: Particle[] = [
  { left: 4, size: 7, duration: 9, delay: -2, drift: 18 },
  { left: 11, size: 5, duration: 12, delay: -7, drift: -22 },
  { left: 19, size: 9, duration: 10, delay: -4, drift: 26 },
  { left: 27, size: 6, duration: 13, delay: -9, drift: -14 },
  { left: 34, size: 8, duration: 9.5, delay: -1, drift: 20 },
  { left: 42, size: 5, duration: 14, delay: -11, drift: -28 },
  { left: 50, size: 10, duration: 11, delay: -6, drift: 16 },
  { left: 58, size: 6, duration: 12.5, delay: -3, drift: -18 },
  { left: 66, size: 8, duration: 10.5, delay: -8, drift: 24 },
  { left: 73, size: 5, duration: 13.5, delay: -12, drift: -20 },
  { left: 81, size: 9, duration: 9.8, delay: -5, drift: 14 },
  { left: 88, size: 6, duration: 11.5, delay: -10, drift: -24 },
  { left: 95, size: 7, duration: 12.8, delay: -13, drift: 22 },
  { left: 8, size: 4, duration: 15, delay: -14, drift: 12 },
];
const FLAKE_GLYPHS: Particle[] = [
  { left: 15, size: 26, duration: 16, delay: -3, drift: 34 },
  { left: 45, size: 22, duration: 19, delay: -12, drift: -30 },
  { left: 70, size: 28, duration: 17, delay: -8, drift: 28 },
  { left: 91, size: 22, duration: 20, delay: -16, drift: -26 },
];

// —— 圣诞：灯串（4 段下垂弧，每段 3 个灯泡；坐标对应 viewBox 1200×26） ——
const BULB_COLORS = ["red", "gold", "green", "blue"] as const;
const BULBS = Array.from({ length: 12 }, (_, index) => {
  const segment = Math.floor(index / 3);
  const slot = index % 3;
  const x = segment * 300 + [75, 150, 225][slot];
  const y = [12.75, 16.5, 12.75][slot];
  return {
    left: (x / 1200) * 100,
    top: y,
    color: BULB_COLORS[index % BULB_COLORS.length],
    delay: -(index % 3) * 0.7,
  };
});

// —— 万圣节：蝙蝠（从左往右横穿） ——
const BATS: Particle[] = [
  { left: 0, top: 14, size: 50, duration: 26, delay: -4, drift: 0 },
  { left: 0, top: 27, size: 38, duration: 34, delay: -17, drift: 0 },
  { left: 0, top: 39, size: 44, duration: 22, delay: -11, drift: 0 },
];

// —— 中秋：孔明灯（自下而上） / 夜星 / 云 ——
const SKY_LANTERNS: Particle[] = [
  { left: 10, size: 46, duration: 26, delay: -3, drift: 26 },
  { left: 33, size: 38, duration: 32, delay: -15, drift: -18 },
  { left: 57, size: 52, duration: 28, delay: -9, drift: 22 },
  { left: 82, size: 42, duration: 34, delay: -24, drift: -24 },
];
const NIGHT_STARS: Particle[] = [
  { left: 8, top: 9, size: 3, duration: 2.6, delay: 0, drift: 0 },
  { left: 17, top: 22, size: 2, duration: 3.1, delay: -1.2, drift: 0 },
  { left: 26, top: 7, size: 3, duration: 2.4, delay: -0.7, drift: 0 },
  { left: 35, top: 18, size: 2, duration: 3.4, delay: -2.1, drift: 0 },
  { left: 44, top: 5, size: 3, duration: 2.8, delay: -1.6, drift: 0 },
  { left: 52, top: 24, size: 2, duration: 3, delay: -0.3, drift: 0 },
  { left: 61, top: 10, size: 3, duration: 2.2, delay: -2.6, drift: 0 },
  { left: 69, top: 30, size: 2, duration: 3.3, delay: -1.9, drift: 0 },
  { left: 76, top: 44, size: 3, duration: 2.7, delay: -0.9, drift: 0 },
  { left: 12, top: 38, size: 2, duration: 3.2, delay: -2.4, drift: 0 },
  { left: 40, top: 36, size: 3, duration: 2.5, delay: -1.3, drift: 0 },
  { left: 90, top: 46, size: 2, duration: 2.9, delay: -0.5, drift: 0 },
];
const AUTUMN_CLOUDS: { left: number; top: number; width: number; height: number; delay: number }[] =
  [
    { left: 56, top: 8, width: 230, height: 46, delay: 0 },
    { left: 70, top: 21, width: 170, height: 36, delay: -9 },
    { left: 6, top: 15, width: 190, height: 38, delay: -18 },
  ];

// —— 七夕：鹊桥星弧（两端是牛郎 / 织女两颗亮星） + 繁星 + 粉云 ——
const BRIDGE_DOTS: Particle[] = Array.from({ length: 13 }, (_, index) => {
  const t = index / 12;
  return {
    left: 6 + 88 * t,
    top: 4 + 9 * (2 * t - 1) ** 2,
    size: index % 3 === 0 ? 6 : 4,
    duration: 3,
    delay: -index * 0.23,
    drift: 0,
  };
});
const QIXI_STARS: Particle[] = [
  { left: 10, top: 30, size: 18, duration: 2.8, delay: -0.4, drift: 0 },
  { left: 22, top: 52, size: 13, duration: 3.3, delay: -1.7, drift: 0 },
  { left: 33, top: 34, size: 15, duration: 2.5, delay: -2.6, drift: 0 },
  { left: 47, top: 48, size: 20, duration: 3.1, delay: -0.9, drift: 0 },
  { left: 59, top: 30, size: 13, duration: 2.7, delay: -2.2, drift: 0 },
  { left: 68, top: 56, size: 16, duration: 3.4, delay: -1.3, drift: 0 },
  { left: 80, top: 38, size: 14, duration: 2.9, delay: -0.2, drift: 0 },
  { left: 91, top: 54, size: 18, duration: 3.2, delay: -2.9, drift: 0 },
  { left: 15, top: 70, size: 12, duration: 2.6, delay: -1.1, drift: 0 },
  { left: 74, top: 72, size: 13, duration: 3, delay: -2, drift: 0 },
];
const QIXI_CLOUDS = [
  { left: -4, top: 78, width: 300, height: 70, delay: 0 },
  { left: 58, top: 84, width: 260, height: 60, delay: -12 },
];

// —— 端午：飘落的竹叶 ——
const DRIFT_LEAVES: Particle[] = [
  { left: 8, size: 32, duration: 12, delay: -2, drift: 46 },
  { left: 24, size: 26, duration: 15, delay: -9, drift: -34 },
  { left: 41, size: 34, duration: 13, delay: -5, drift: 38 },
  { left: 57, size: 28, duration: 16, delay: -12, drift: -42 },
  { left: 74, size: 32, duration: 11.5, delay: -7, drift: 30 },
  { left: 90, size: 26, duration: 14.5, delay: -3, drift: -36 },
];

interface DecorLayers {
  bg: ReactNode;
  fg: ReactNode;
}

const DECOR: Record<Exclude<AppSkin, "none">, DecorLayers> = {
  "spring-festival": {
    bg: (
      <>
        <div className="skin-lantern skin-lantern--a" style={{ aspectRatio: "80 / 180" }}>
          <Lantern />
        </div>
        <div className="skin-lantern skin-lantern--b" style={{ aspectRatio: "80 / 180" }}>
          <Lantern />
        </div>
      </>
    ),
    fg: SPARKS.map((p, index) => (
      <div key={keyOf("spark", index)} className="skin-spark" style={particleStyle(p)}>
        <Star4 />
      </div>
    )),
  },
  christmas: {
    bg: (
      <div className="skin-lights">
        <svg viewBox="0 0 1200 26" preserveAspectRatio="none" aria-hidden>
          <path
            className="skin-lights__wire"
            d="M0 6Q150 24 300 6Q450 24 600 6Q750 24 900 6Q1050 24 1200 6"
            fill="none"
            stroke="#8a8f99"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {BULBS.map((bulb, index) => (
          <span
            key={keyOf("bulb", index)}
            className={`skin-bulb skin-bulb--${bulb.color}`}
            style={{
              left: `${bulb.left}%`,
              top: `${bulb.top}px`,
              animationDelay: `${bulb.delay}s`,
            }}
          />
        ))}
      </div>
    ),
    fg: (
      <>
        {FLAKES.map((p, index) => (
          <div key={keyOf("flake", index)} className="skin-flake" style={particleStyle(p)} />
        ))}
        {FLAKE_GLYPHS.map((p, index) => (
          <div
            key={keyOf("glyph", index)}
            className="skin-flake skin-flake--glyph"
            style={particleStyle(p)}
          >
            <Snowflake />
          </div>
        ))}
      </>
    ),
  },
  halloween: {
    bg: (
      <>
        <div className="skin-web" style={{ aspectRatio: "1 / 1" }}>
          <SpiderWeb />
        </div>
        <div className="skin-moon skin-moon--night" />
        <div className="skin-pumpkin skin-pumpkin--a" style={{ aspectRatio: "120 / 112" }}>
          <Pumpkin />
        </div>
        <div className="skin-pumpkin skin-pumpkin--b" style={{ aspectRatio: "120 / 112" }}>
          <Pumpkin />
        </div>
      </>
    ),
    fg: BATS.map((p, index) => (
      <div key={keyOf("bat", index)} className="skin-bat" style={particleStyle(p)}>
        <div style={{ aspectRatio: "2 / 1" }}>
          <Bat />
        </div>
      </div>
    )),
  },
  "mid-autumn": {
    bg: (
      <>
        <div className="skin-moon skin-moon--autumn" />
        {AUTUMN_CLOUDS.map((cloud, index) => (
          <div
            key={keyOf("cloud", index)}
            className="skin-cloud"
            style={{
              left: `${cloud.left}%`,
              top: `${cloud.top}%`,
              width: cloud.width,
              height: cloud.height,
              animationDelay: `${cloud.delay}s`,
            }}
          />
        ))}
        {NIGHT_STARS.map((p, index) => (
          <div
            key={keyOf("night-star", index)}
            className="skin-star-dot"
            style={particleStyle(p)}
          />
        ))}
      </>
    ),
    fg: SKY_LANTERNS.map((p, index) => (
      <div
        key={keyOf("sky-lantern", index)}
        className="skin-sky-lantern"
        style={{ ...particleStyle(p), height: p.size * 1.4 }}
      >
        <SkyLantern />
      </div>
    )),
  },
  qixi: {
    bg: (
      <>
        <div className="skin-star" style={{ left: "3%", top: "12%", width: 28, height: 28 }}>
          <Star4 />
        </div>
        <div
          className="skin-star"
          style={{ left: "93%", top: "12%", width: 24, height: 24, animationDelay: "-1.3s" }}
        >
          <Star4 />
        </div>
        {BRIDGE_DOTS.map((p, index) => (
          <div key={keyOf("bridge", index)} className="skin-bridge-dot" style={particleStyle(p)} />
        ))}
        {QIXI_CLOUDS.map((cloud, index) => (
          <div
            key={keyOf("qixi-cloud", index)}
            className="skin-cloud"
            style={{
              left: `${cloud.left}%`,
              top: `${cloud.top}%`,
              width: cloud.width,
              height: cloud.height,
              animationDelay: `${cloud.delay}s`,
            }}
          />
        ))}
      </>
    ),
    fg: QIXI_STARS.map((p, index) => (
      <div key={keyOf("qixi-star", index)} className="skin-star" style={particleStyle(p)}>
        <Star4 />
      </div>
    )),
  },
  duanwu: {
    bg: (
      <>
        <div className="skin-leaves" style={{ aspectRatio: "200 / 160" }}>
          <BambooLeaves />
        </div>
        <div className="skin-zongzi" style={{ aspectRatio: "1 / 1" }}>
          <Zongzi />
        </div>
      </>
    ),
    fg: DRIFT_LEAVES.map((p, index) => (
      <div
        key={keyOf("leaf", index)}
        className="skin-drift-leaf"
        style={{ ...particleStyle(p), height: Math.round(p.size * 0.43) }}
      >
        <Leaf />
      </div>
    )),
  },
};

/** 纯展示：给定皮肤渲染两层装饰（none 不渲染任何东西） */
export function SkinDecorLayer({ skin }: { skin: AppSkin }) {
  if (skin === "none") {
    return null;
  }
  const decor = DECOR[skin];
  return (
    <>
      <div aria-hidden data-testid="skin-decor-bg" className="skin-decor skin-decor--bg">
        {decor.bg}
      </div>
      <div aria-hidden data-testid="skin-decor-fg" className="skin-decor skin-decor--fg">
        {decor.fg}
      </div>
    </>
  );
}

/** 跟随当前皮肤（SkinProvider）的装饰层，挂在根布局里 */
export function SkinDecor() {
  const { skin } = useSkin();
  return <SkinDecorLayer skin={skin} />;
}
