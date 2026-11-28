"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassCard } from "@/components/wan/glass-card";
import { LabShell } from "@/components/lab/lab-shell";

/*
 * 计算器：复刻鸿蒙 CalculatorView ——
 * 两个数字输入 + 四则按钮行（高 56 等分）+ 公式回显 + 清空。
 */

export default function CalculatorPage() {
  const [num1, setNum1] = useState("");
  const [num2, setNum2] = useState("");
  const [equation, setEquation] = useState("");

  const calc = (sign: "+" | "-" | "x" | "/") => {
    const a = Number(num1);
    const b = Number(num2);
    const result =
      sign === "+" ? a + b : sign === "-" ? a - b : sign === "x" ? a * b : a / b;
    setEquation(`${num1} ${sign} ${num2} = ${result}`);
  };

  const clear = () => {
    setNum1("");
    setNum2("");
    setEquation("");
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
  };

  return (
    <LabShell title="简易计算器">
      <GlassCard className="space-y-5 p-5">
        <p className="h-[30px] text-center text-lg text-pal-text-secondary">
          {equation}
        </p>
        <form onSubmit={onSubmit} className="space-y-3">
          <Input
            type="number"
            placeholder="请输入第一个数"
            value={num1}
            onChange={(event) => setNum1(event.target.value)}
            className="rounded-lg"
          />
          <Input
            type="number"
            placeholder="请输第二个数"
            value={num2}
            onChange={(event) => setNum2(event.target.value)}
            className="rounded-lg"
          />
          <div className="flex h-14 gap-[15px]">
            {(["+", "-", "x", "/"] as const).map((sign) => (
              <Button
                key={sign}
                type="button"
                variant="outline"
                onClick={() => calc(sign)}
                className="h-full flex-1 cursor-pointer rounded-lg text-lg"
              >
                {sign}
              </Button>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={clear}
            className="w-full cursor-pointer rounded-lg"
          >
            清空
          </Button>
        </form>
      </GlassCard>
    </LabShell>
  );
}
