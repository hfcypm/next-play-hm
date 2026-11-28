"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassCard } from "@/components/wan/glass-card";
import { LabShell } from "@/components/lab/lab-shell";

/*
 * 目标管理：复刻鸿蒙 GoalManagerView ——
 * 新增目标（初始 0%）；每个目标：标题 + 线性进度条 + [+10%] 按钮与百分比文本
 * （#f5f5f5 底圆角 8 行），进度上限 100。
 */

interface Goal {
  title: string;
  progress: number;
}

export default function GoalManagerPage() {
  const [goals, setGoals] = useState<Goal[]>([
    { title: "学习ArkUI", progress: 50 },
    { title: "完成6个案例", progress: 30 },
  ]);
  const [inputTitle, setInputTitle] = useState("");

  const add = () => {
    if (inputTitle !== "") {
      setGoals([...goals, { title: inputTitle, progress: 0 }]);
      setInputTitle("");
    }
  };

  const advance = (index: number) => {
    setGoals(
      goals.map((goal, i) =>
        i === index
          ? { ...goal, progress: Math.min(100, goal.progress + 10) }
          : goal
      )
    );
  };

  return (
    <LabShell title="目标管理">
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          add();
        }}
        className="flex gap-2.5"
      >
        <Input
          placeholder="新项目名称"
          value={inputTitle}
          onChange={(event) => setInputTitle(event.target.value)}
          className="rounded-lg"
        />
        <Button
          type="submit"
          variant="outline"
          className="shrink-0 cursor-pointer rounded-md"
        >
          添加
        </Button>
      </form>

      <ul className="space-y-3">
        {goals.map((goal, index) => (
          <li key={`${goal.title}-${index}`}>
            <GlassCard className="space-y-3 p-4">
              <p className="text-pal-text-primary">{goal.title}</p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-pal-muted">
                <div
                  className="h-full rounded-full bg-pal-accent transition-[width] duration-300"
                  style={{ width: `${goal.progress}%` }}
                />
              </div>
              <div className="flex items-center gap-2.5 rounded-lg bg-[#F5F5F5] p-3 dark:bg-white/5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => advance(index)}
                  className="cursor-pointer rounded-md"
                >
                  +10%
                </Button>
                <span className="text-pal-text-secondary">{goal.progress}%</span>
              </div>
            </GlassCard>
          </li>
        ))}
      </ul>
    </LabShell>
  );
}
