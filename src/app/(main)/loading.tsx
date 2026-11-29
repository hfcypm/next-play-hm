import { Skeleton } from "@/components/ui/skeleton";

/*
 * (main) 内容区加载骨架：Suspense 边界位于 AppShell 之内。
 * - 导航外壳（底栏/顶栏/侧栏）在切换期间保持挂载 → usePathname 立即更新，
 *   页签高亮瞬时切换；内容区先渲染本骨架，页面数据流式到达后替换
 * - 根级 app/loading.tsx 仍服务于 (main) 之外的全屏页
 * - 形状对齐文章页节奏：26px 标题条 + 大卡（banner 位）+ 列表卡
 */
export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl pb-40">
      <Skeleton className="ml-4 mt-3 h-7 w-28 rounded-lg" />
      <Skeleton className="mx-4 mt-4 h-44 w-[calc(100%-2rem)] rounded-2xl" />
      <div className="mt-4 space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="mx-4 h-24 w-[calc(100%-2rem)] rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
