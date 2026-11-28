import type { SVGProps } from "react";

/*
 * 鸿蒙工程 resources/base/media/*.svg 的 1:1 移植。
 * 原 SVG 为单色图标（fill="#000000"），经 fillColor 动态染色；
 * Web 版统一改为 fill="currentColor"，颜色由外层 text-* 控制。
 */

type IconProps = SVGProps<SVGSVGElement>;

function BaseIcon({ children, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function TabArticleIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path
        fillRule="evenodd"
        d="M6 2h12c1.1 0 2 .9 2 2v16c0 1.1-.9 2-2 2H6c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2zm1.5 7h9v1.7h-9V9zm0 4h9v1.7h-9V13zm0 4h6v1.7h-6V17z"
      />
    </BaseIcon>
  );
}

export function TabProjectIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M3 6a2 2 0 0 1 2-2h4.2a2 2 0 0 1 1.6.8L12 7h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6z" />
    </BaseIcon>
  );
}

export function TabAccountIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path
        fillRule="evenodd"
        d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-8.6L6 22v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm4.2 8.8a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8zm3.8 0a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8zm3.8 0a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8z"
      />
    </BaseIcon>
  );
}

export function TabSystemIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <g>
        <rect x="9.5" y="2" width="5" height="5" rx="1.5" />
        <rect x="3" y="16" width="5" height="5" rx="1.5" />
        <rect x="16" y="16" width="5" height="5" rx="1.5" />
        <rect x="11.2" y="7" width="1.6" height="3.8" />
        <rect x="4.7" y="10" width="1.6" height="6" />
        <rect x="17.7" y="10" width="1.6" height="6" />
        <rect x="4.7" y="9.2" width="14.6" height="1.6" />
      </g>
    </BaseIcon>
  );
}

export function TabMineIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <g>
        <circle cx="12" cy="7.5" r="4" />
        <path d="M12 13c-4.4 0-8 2.7-8 6v2h16v-2c0-3.3-3.6-6-8-6z" />
      </g>
    </BaseIcon>
  );
}

export function IcBack(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
    </BaseIcon>
  );
}

export function IcMore(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <g>
        <circle cx="12" cy="5" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="12" cy="19" r="2" />
      </g>
    </BaseIcon>
  );
}

export function IcRefresh(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z" />
    </BaseIcon>
  );
}
