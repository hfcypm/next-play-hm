"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassCard } from "@/components/wan/glass-card";
import { LabShell } from "@/components/lab/lab-shell";

/*
 * 待做列表：复刻鸿蒙 TodoListView ——
 * 输入 + 添加按钮；列表项（文字 + 红色删除按钮）；
 * 分割线只出现在条目之间（最后一条后面不加）。
 */

export default function TodoListPage() {
  const [todos, setTodos] = useState<string[]>(["学习ArkTS", "完成案例练习"]);
  const [inputText, setInputText] = useState("");

  const add = () => {
    const trimmed = inputText.trim();
    if (trimmed !== "") {
      setTodos([...todos, trimmed]);
      setInputText("");
    }
  };

  const remove = (index: number) => {
    setTodos(todos.filter((_, i) => i !== index));
  };

  return (
    <LabShell title="待办清单">
      <GlassCard className="p-5">
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            add();
          }}
          className="flex gap-2.5"
        >
          <Input
            placeholder="请输入待办事项"
            value={inputText}
            onChange={(event) => setInputText(event.target.value)}
            className="rounded-lg"
          />
          <Button
            type="submit"
            variant="outline"
            className="shrink-0 cursor-pointer rounded-lg"
          >
            添加
          </Button>
        </form>

        <ul className="mt-4">
          {todos.map((item, index) => (
            <li key={`${item}-${index}`}>
              <div className="flex items-center gap-2.5 py-2.5">
                <p className="min-w-0 flex-1 truncate text-pal-text-primary">
                  {item}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => remove(index)}
                  className="shrink-0 cursor-pointer rounded-lg border-red-500 text-red-500 hover:bg-red-50 hover:text-red-500"
                >
                  删除
                </Button>
              </div>
              {index < todos.length - 1 ? (
                <div className="h-px bg-[#E5E5E5] dark:bg-white/10" />
              ) : null}
            </li>
          ))}
        </ul>
      </GlassCard>
    </LabShell>
  );
}
