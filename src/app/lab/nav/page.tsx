"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/wan/glass-card";
import { LabShell } from "@/components/lab/lab-shell";
import { cn } from "@/lib/utils";

/*
 * 导航示例：复刻鸿蒙 NavPathStackContainerPage 及四个 NavDestination 页 ——
 * 用页内迷你导航栈（stack）复刻 NavPathStack 语义：
 * - pushPathByName / pop(result) / popToName（跨级回退带回传结果）
 * - willShow 路由拦截：未登录 push Detail 时 toast「请先登录」并 pop（练习3）
 * - onPop 仅在带 result 的 pop 触发：搜索页取消不误加数据（练习2）
 * 页面集合：navBar（自选股）/ Login / Search / Detail / FlowStep 1-3。
 */

type RouteName = "navBar" | "Login" | "Search" | "Detail" | "FlowHome" | "FlowStep2" | "FlowStep3";

interface StackEntry {
  name: RouteName;
  param: string | number;
}

interface PopEvent {
  info: StackEntry;
  result: string | number | null;
}

export default function NavDemoPage() {
  const [stack, setStack] = useState<StackEntry[]>([{ name: "navBar", param: "" }]);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [stockList, setStockList] = useState<string[]>(["apple", "tsla"]);
  const [flowBackResult, setFlowBackResult] = useState("");
  const [fullMode, setFullMode] = useState(false);

  const current = stack[stack.length - 1] as StackEntry;

  // pop 回调注册表：弹栈时触发（对应 pushPathByName 的 onPop 回调）
  const pendingPopRef = useRef<((event: PopEvent) => void) | null>(null);

  /** push + willShow 拦截：未登录禁入 Detail（对应 setInterception.willShow） */
  const push = useCallback(
    (name: RouteName, param: string | number = "", onPop?: (event: PopEvent) => void) => {
      if (name === "Detail" && !isLoggedIn) {
        toast.error("请先登录");
        return;
      }
      setStack((previous) => [...previous, { name, param }]);
      pendingPopRef.current = onPop ?? null;
    },
    [isLoggedIn]
  );

  const pop = useCallback(
    (result: string | number | null = null) => {
      setStack((previous) => {
        if (previous.length <= 1) {
          return previous;
        }
        const popped = previous[previous.length - 1] as StackEntry;
        pendingPopRef.current?.({ info: popped, result });
        pendingPopRef.current = null;
        return previous.slice(0, -1);
      });
    },
    []
  );

  /** popToName：一次性退回栈内指定名字的页面（练习4，跨两级） */
  const popToName = useCallback((name: RouteName, result: string) => {
    setStack((previous) => {
      const index = previous.findIndex((entry) => entry.name === name);
      if (index < 0) {
        return previous;
      }
      const popped = previous.slice(index + 1);
      pendingPopRef.current?.({
        info: popped[popped.length - 1] as StackEntry,
        result,
      });
      pendingPopRef.current = null;
      return previous.slice(0, index + 1);
    });
  }, []);

  const goLogin = () => {
    push("Login", "", (event) => {
      if (event.result === "ok") {
        setIsLoggedIn(true);
        toast.success("登录成功");
      }
    });
  };

  const addStock = () => {
    push("Search", "", (event) => {
      const picked = String(event.result ?? "");
      if (picked.length === 0) {
        toast("已取消");
        return;
      }
      toast(picked);
      setStockList((list) => (list.indexOf(picked) < 0 ? [...list, picked] : list));
    });
  };

  return (
    <LabShell title="导航示例">
      {/* 当前栈顶页面渲染区 */}
      <GlassCard className={cn("p-5", fullMode && "fixed inset-0 z-50 rounded-none")}>
        {current.name === "navBar" ? (
          <NavBarBody
            isLoggedIn={isLoggedIn}
            stockList={stockList}
            goLogin={goLogin}
            logout={() => setIsLoggedIn(false)}
            addStock={addStock}
            openFlow={() => {
              setFlowBackResult("");
              push("FlowHome", 1);
            }}
            openDetail={(symbol) => push("Detail", symbol)}
          />
        ) : null}

        {current.name === "Login" ? (
          <PageBody title="模拟登录页" onBack={() => pop("")}>
            <Button className="cursor-pointer" onClick={() => pop("ok")}>
              登录成功
            </Button>
            <Button variant="outline" className="cursor-pointer" onClick={() => pop("")}>
              取消
            </Button>
          </PageBody>
        ) : null}

        {current.name === "Search" ? (
          <PageBody title="搜索（共 3 条结果）" onBack={() => pop("")}>
            <Button className="cursor-pointer" onClick={() => pop("NVDA")}>
              选 NVDA
            </Button>
            <Button className="cursor-pointer" onClick={() => pop("MSFT")}>
              选 MSFT
            </Button>
            <Button variant="outline" className="cursor-pointer" onClick={() => pop("")}>
              取消
            </Button>
          </PageBody>
        ) : null}

        {current.name === "Detail" ? (
          <PageBody title={String(current.param)} onBack={() => pop()}>
            <p className="text-pal-text-secondary">
              {fullMode ? "全屏模式" : "普通模式"}
            </p>
            <Button
              className="cursor-pointer"
              onClick={() => setFullMode((value) => !value)}
            >
              切换全屏
            </Button>
          </PageBody>
        ) : null}

        {(current.name === "FlowHome" ||
          current.name === "FlowStep2" ||
          current.name === "FlowStep3") ? (
          <FlowStepBody
            step={Number(current.param) || 1}
            backResult={flowBackResult}
            onNext={(nextStep) => push(nextStep === 2 ? "FlowStep2" : "FlowStep3", nextStep)}
            onPop={() => pop(String(current.param))}
            onPopToHome={() => {
              popToName("FlowHome", "回归原处...");
              setFlowBackResult("回归原处...");
            }}
          />
        ) : null}
      </GlassCard>

      {/* 迷你栈可视化：当前导航栈状态 */}
      <div className="rounded-lg bg-pal-muted p-3 text-xs text-pal-text-secondary">
        栈：{stack.map((entry) => entry.name).join(" → ")}
      </div>
    </LabShell>
  );
}

function NavBarBody({
  isLoggedIn,
  stockList,
  goLogin,
  logout,
  addStock,
  openFlow,
  openDetail,
}: {
  isLoggedIn: boolean;
  stockList: string[];
  goLogin: () => void;
  logout: () => void;
  addStock: () => void;
  openFlow: () => void;
  openDetail: (symbol: string) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-2xl font-bold text-pal-text-primary">自选股</p>
      <p className={isLoggedIn ? "text-green-600" : "text-pal-text-tertiary"}>
        {isLoggedIn ? "已登录" : "未登录"}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="cursor-pointer"
          onClick={isLoggedIn ? logout : goLogin}
        >
          {isLoggedIn ? "退出登录" : "去登录"}
        </Button>
        <Button variant="outline" className="cursor-pointer" onClick={addStock}>
          添加股票
        </Button>
        <Button variant="outline" className="cursor-pointer" onClick={openFlow}>
          三级流程演示
        </Button>
      </div>
      <ul className="mt-2 space-y-2">
        {stockList.map((symbol) => (
          <li key={symbol}>
            <button
              type="button"
              onClick={() => openDetail(symbol)}
              className="w-full cursor-pointer rounded-lg bg-[#EEEEEE] px-4 py-4 text-left text-pal-text-primary dark:bg-white/10"
            >
              {symbol}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PageBody({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      <p className="text-xl font-bold text-pal-text-primary">{title}</p>
      <div className="flex flex-col items-start gap-2">{children}</div>
      <Button variant="ghost" className="cursor-pointer" onClick={onBack}>
        ← 返回
      </Button>
    </div>
  );
}

function FlowStepBody({
  step,
  backResult,
  onNext,
  onPop,
  onPopToHome,
}: {
  step: number;
  backResult: string;
  onNext: (nextStep: number) => void;
  onPop: () => void;
  onPopToHome: () => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-xl font-bold text-pal-text-primary">流程步骤{step}</p>
      <p className="text-pal-text-secondary">当前步骤：{step}</p>
      {step === 1 && backResult.length > 0 ? (
        <p className="text-red-500">收到返回：{backResult}</p>
      ) : null}
      {step === 1 ? (
        <>
          <Button className="cursor-pointer" onClick={() => onNext(2)}>
            下一步：步骤2
          </Button>
          <Button variant="outline" className="cursor-pointer" onClick={onPop}>
            返回上一个页面
          </Button>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <Button className="cursor-pointer" onClick={() => onNext(3)}>
            下一步：步骤3
          </Button>
          <Button variant="outline" className="cursor-pointer" onClick={onPop}>
            返回上一个页面
          </Button>
        </>
      ) : null}
      {step === 3 ? (
        <>
          <Button className="cursor-pointer" onClick={onPopToHome}>
            一键回流程首页（popToName）
          </Button>
          <Button variant="outline" className="cursor-pointer" onClick={onPop}>
            逐级返回（pop）
          </Button>
        </>
      ) : null}
    </div>
  );
}
