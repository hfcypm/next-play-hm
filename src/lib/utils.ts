/*
 * 唯一的 className 合并入口：全项目（业务代码与 components/ui）一律 `import { cn } from "@/lib/utils"`，
 * 不再出现第二条导入路径（上一版 UI 组件直接 `from "cn"`，两处写法并存，升级/替换实现时要改两遍）。
 */
export { cn } from "cn";
