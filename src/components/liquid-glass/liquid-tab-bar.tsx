"use client";

import Link from "next/link";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type SVGProps,
} from "react";
import { useScrollCollapse } from "@/hooks/use-scroll-collapse";
import { cn } from "@/lib/utils";
import { LiquidGlass } from "./liquid-glass";

/*
 * 液态玻璃页签栏（iOS 26 风格）：悬浮玻璃胶囊 + 弹簧流体的选中指示器 + 滚动收缩 / 展开。
 *
 * 指示器的「果冻感」来自三个叠加的弹簧：
 * - 位置 / 宽度各有一条略欠阻尼的弹簧：切换时冲过头一点再回弹
 * - 速度 → 形变：移动越快横向拉得越长、纵向压得越扁；形变自己也是弹簧，到位后压扁一下再弹回
 * - 尾迹：一条更软更慢的模糊胶囊跟在后面，静止时与指示器重合（透明度随速度归零）
 *
 * 收缩 / 展开只有一个进度值（collapse：0 → 1）：栏宽、槽宽、文字淡出、指示器位置
 * 全部由它推导，所以不会出现「宽度先变、指示器后追」的脱节。
 *
 * 几何常量与 src/app/liquid-glass.css 的 .lg-tabbar 保持一致。
 */

/** 玻璃内边距（px） */
const PADDING = 6;
/** 收缩态单个槽位宽度（px） */
const COMPACT_TAB_WIDTH = 46;
/** 服务端渲染时的栏宽假设（390 宽的手机正好是 350）；真实宽度在 layout 阶段量取后直接就位 */
const DEFAULT_BAR_WIDTH = 350;
/** 位移速度达到这个值（px/s）时形变到上限 */
const MAX_VELOCITY = 1500;
/** 最大横向拉伸比例 */
const MAX_STRETCH = 0.34;
/** 形变上限对应的尾迹不透明度 */
const MAX_TAIL_OPACITY = 0.6;

const INDICATOR_SPRING = { stiffness: 340, damping: 22, mass: 0.9 };
const TAIL_SPRING = { stiffness: 150, damping: 16, mass: 1 };
/** 形变本身也走一条欠阻尼弹簧：到位后会「压扁一下再弹回」，果冻感就来自这里 */
const STRETCH_SPRING = { stiffness: 300, damping: 11, mass: 0.6 };
const COLLAPSE_SPRING = { stiffness: 240, damping: 24, mass: 1 };
const PRESS_SPRING = { stiffness: 520, damping: 24, mass: 0.6 };
const ICON_SPRING = { type: "spring" as const, stiffness: 420, damping: 18, mass: 0.8 };
/** 降低动态效果时的替代：临界阻尼且极硬，等价于瞬时到位 */
const INSTANT_SPRING = { stiffness: 2000, damping: 200, mass: 1 };

export interface LiquidTabItem {
  key: string;
  label: string;
  /** 传了就是链接（next/link），不传就是按钮 */
  href?: string;
  icon?: ComponentType<SVGProps<SVGSVGElement>> | null;
  active: boolean;
  /** 按钮型页签的点击回调（链接型由路由负责） */
  onSelect?: () => void;
  disabled?: boolean;
}

export interface LiquidTabBarProps {
  items: readonly LiquidTabItem[];
  /** nav 的无障碍名称 */
  ariaLabel: string;
  className?: string;
  /** 滚动时收缩 / 展开（默认开；系统开启「减少动态效果」时自动停用） */
  collapsible?: boolean;
  /** 受控的收缩态；不传则由滚动自动控制 */
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** 变化时回到展开态并重新采样底色（一般是路由 pathname） */
  resetKey?: string;
}

/** 单个槽位宽度：展开态均分栏宽，收缩态收成紧凑宽度，中间按进度插值 */
export function liquidTabWidth(barWidth: number, count: number, collapse: number): number {
  const expanded = (barWidth - PADDING * 2) / Math.max(count, 1);
  return expanded + (COMPACT_TAB_WIDTH - expanded) * collapse;
}

export function LiquidTabBar({
  items,
  ariaLabel,
  className,
  collapsible = true,
  collapsed: controlledCollapsed,
  onCollapsedChange,
  resetKey,
}: LiquidTabBarProps) {
  const reduceMotion = useReducedMotion() === true;
  const [barWidth, setBarWidth] = useState(DEFAULT_BAR_WIDTH);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const [autoCollapsed, setAutoCollapsed] = useScrollCollapse({
    enabled: collapsible && controlledCollapsed === undefined && !reduceMotion,
    resetKey,
  });
  const collapsed = controlledCollapsed ?? autoCollapsed;
  const setCollapsed = useCallback(
    (next: boolean) => {
      if (controlledCollapsed === undefined) {
        setAutoCollapsed(next);
      }
      onCollapsedChange?.(next);
    },
    [controlledCollapsed, onCollapsedChange, setAutoCollapsed],
  );

  const count = items.length;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.active),
  );
  const initialCollapse = collapsed ? 1 : 0;
  const initialTabWidth = liquidTabWidth(DEFAULT_BAR_WIDTH, count, initialCollapse);

  // —— 弹簧 ——
  const collapseTarget = useMotionValue(initialCollapse);
  const collapse = useSpring(collapseTarget, reduceMotion ? INSTANT_SPRING : COLLAPSE_SPRING);
  const xTarget = useMotionValue(PADDING + activeIndex * initialTabWidth);
  const wTarget = useMotionValue(initialTabWidth);
  const x = useSpring(xTarget, reduceMotion ? INSTANT_SPRING : INDICATOR_SPRING);
  const width = useSpring(wTarget, reduceMotion ? INSTANT_SPRING : INDICATOR_SPRING);
  const tailX = useSpring(xTarget, reduceMotion ? INSTANT_SPRING : TAIL_SPRING);
  const press = useSpring(1, reduceMotion ? INSTANT_SPRING : PRESS_SPRING);
  const velocity = useVelocity(x);
  const stretchTarget = useTransform(
    velocity,
    [-MAX_VELOCITY, 0, MAX_VELOCITY],
    [-MAX_STRETCH, 0, MAX_STRETCH],
    { clamp: true },
  );
  const stretch = useSpring(stretchTarget, reduceMotion ? INSTANT_SPRING : STRETCH_SPRING);
  // 带符号：正 = 横向拉长（移动中），负 = 横向压扁（回弹过冲）
  const scaleX = useTransform(stretch, (value) => Math.max(0.6, 1 + value));
  const scaleY = useTransform(stretch, (value) => 1 - value * 0.22);
  const tailOpacity = useTransform(
    velocity,
    [-MAX_VELOCITY, 0, MAX_VELOCITY],
    [MAX_TAIL_OPACITY, 0, MAX_TAIL_OPACITY],
    { clamp: true },
  );

  // 几何放 ref 里：弹簧的 change 回调每帧都要读最新值，不能等 React 重渲染
  const geometry = useRef({ barWidth: DEFAULT_BAR_WIDTH, count, activeIndex });
  useLayoutEffect(() => {
    geometry.current.count = count;
    geometry.current.activeIndex = activeIndex;
  });

  const apply = useCallback(
    (progress: number) => {
      const current = geometry.current;
      const tabWidth = liquidTabWidth(current.barWidth, current.count, progress);
      wTarget.set(tabWidth);
      xTarget.set(PADDING + current.activeIndex * tabWidth);
    },
    [wTarget, xTarget],
  );

  // 首次量到真实栏宽：直接就位（jump），不从默认宽度弹过来
  const place = useCallback(() => {
    const current = geometry.current;
    const tabWidth = liquidTabWidth(current.barWidth, current.count, collapse.get());
    const left = PADDING + current.activeIndex * tabWidth;
    xTarget.set(left);
    wTarget.set(tabWidth);
    x.jump(left);
    width.jump(tabWidth);
    tailX.jump(left);
  }, [collapse, tailX, wTarget, width, x, xTarget]);

  useLayoutEffect(() => {
    const element = wrapperRef.current;
    if (element === null) {
      return;
    }
    const measure = () => {
      const width = Math.round(element.clientWidth);
      if (width <= 0) {
        return;
      }
      geometry.current.barWidth = width;
      setBarWidth((previous) => (previous === width ? previous : width));
    };
    measure();
    place();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [place]);

  // 收缩 / 展开：只改弹簧目标
  useEffect(() => {
    collapseTarget.set(collapsed ? 1 : 0);
  }, [collapsed, collapseTarget]);

  // 进度或选中项变化 → 指示器目标
  useEffect(() => {
    apply(collapse.get());
    return collapse.on("change", apply);
  }, [apply, collapse, barWidth, count, activeIndex]);

  // 进度 → CSS 变量（栏宽、槽宽、文字淡出都读它；写在包裹层上，玻璃与页签都继承得到）
  useEffect(() => {
    const element = wrapperRef.current;
    if (element === null) {
      return;
    }
    const write = (progress: number) => {
      element.style.setProperty("--lg-collapse", progress.toFixed(4));
    };
    write(collapse.get());
    return collapse.on("change", write);
  }, [collapse]);

  const onPress = useCallback(() => {
    press.set(0.93);
  }, [press]);
  const onRelease = useCallback(() => {
    press.set(1);
  }, [press]);

  if (count === 0) {
    return null;
  }

  return (
    <div ref={wrapperRef} className={cn("lg-tabbar-wrap", className)}>
      <LiquidGlass
        role="navigation"
        aria-label={ariaLabel}
        className="lg-tabbar"
        data-collapsed={collapsed ? "true" : "false"}
        toneKey={resetKey}
        style={
          {
            "--lg-count": count,
            "--lg-bar-w": `${barWidth}px`,
            "--lg-pad": `${PADDING}px`,
            "--lg-tab-w-collapsed": `${COMPACT_TAB_WIDTH}px`,
          } as CSSProperties
        }
      >
        <div className="lg-tabbar-list">
          <motion.span
            aria-hidden="true"
            className="lg-tabbar-tail"
            style={{ x: tailX, width, opacity: tailOpacity }}
          />
          <motion.span
            aria-hidden="true"
            className="lg-tabbar-indicator"
            style={{ x, width, scaleX, scaleY, scale: press }}
          />
          <ul className="lg-tabbar-items">
            {items.map((item) => (
              <TabItem
                key={item.key}
                item={item}
                instant={reduceMotion}
                onPress={onPress}
                onRelease={onRelease}
                onActivate={() => {
                  // 收缩态下点任何页签都先展开（与 iOS 一致），再执行原本的跳转 / 回调
                  if (collapsed) {
                    setCollapsed(false);
                  }
                  item.onSelect?.();
                }}
              />
            ))}
          </ul>
        </div>
      </LiquidGlass>
    </div>
  );
}

interface TabItemProps {
  item: LiquidTabItem;
  /** 减少动态效果：图标不做弹簧缩放 */
  instant: boolean;
  onPress: () => void;
  onRelease: () => void;
  onActivate: () => void;
}

function TabItem({ item, instant, onPress, onRelease, onActivate }: TabItemProps) {
  const Icon = item.icon ?? null;
  const handlers = {
    onPointerDown: onPress,
    onPointerUp: onRelease,
    onPointerLeave: onRelease,
    onPointerCancel: onRelease,
    onClick: onActivate,
  };
  const content = (
    <>
      <motion.span
        className="lg-tab-icon"
        animate={{ scale: item.active ? 1.14 : 1, y: item.active ? -1 : 0 }}
        transition={instant ? { duration: 0 } : ICON_SPRING}
      >
        {Icon === null ? null : <Icon className="lg-tab-svg" aria-hidden="true" />}
      </motion.span>
      <span className="lg-tab-label">{item.label}</span>
    </>
  );
  return (
    <li className="lg-tab" data-active={item.active ? "true" : undefined}>
      {item.href === undefined ? (
        <button
          type="button"
          className="lg-tab-hit"
          aria-label={item.label}
          aria-pressed={item.active}
          disabled={item.disabled}
          {...handlers}
        >
          {content}
        </button>
      ) : (
        <Link
          href={item.href}
          className="lg-tab-hit"
          aria-label={item.label}
          aria-current={item.active ? "page" : undefined}
          {...handlers}
        >
          {content}
        </Link>
      )}
    </li>
  );
}
