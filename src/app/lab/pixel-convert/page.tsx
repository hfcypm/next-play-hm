"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassCard } from "@/components/wan/glass-card";
import { LabShell } from "@/components/lab/lab-shell";

/*
 * 尺寸转换：鸿蒙 PixelConvertView（px↔vp，密度为 densityPixels）的 Web 等价物。
 * Web 无 vp 概念，改为常用三组换算：px↔rem（root 16px）、px↔vw（视口宽）。
 */

type Mode = "px2rem" | "rem2px" | "px2vw";

const MODE_LABEL: Record<Mode, string> = {
  px2rem: "px → rem",
  rem2px: "rem → px",
  px2vw: "px → vw",
};

export default function PixelConvertPage() {
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<Mode>("px2rem");
  const [output, setOutput] = useState("请输入数值后点击转换");

  const convert = (next: Mode) => {
    setMode(next);
    const value = Number(input);
    if (input === "" || Number.isNaN(value)) {
      setOutput("请先输入有效数值");
      return;
    }
    const rootFontSize = 16;
    const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 390;
    switch (next) {
      case "px2rem":
        setOutput(`${value}px = ${(value / rootFontSize).toFixed(2)}rem`);
        break;
      case "rem2px":
        setOutput(`${value}rem = ${(value * rootFontSize).toFixed(2)}px`);
        break;
      case "px2vw":
        setOutput(
          `${value}px = ${((value / viewportWidth) * 100).toFixed(2)}vw（视口 ${viewportWidth}px）`
        );
        break;
    }
  };

  return (
    <LabShell title="像素单位转换">
      <GlassCard className="space-y-4 p-5">
        <Input
          type="number"
          placeholder="请输入数值"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          className="rounded-lg"
        />
        <div className="flex h-12 gap-[15px]">
          {(Object.keys(MODE_LABEL) as Mode[]).map((key) => (
            <Button
              key={key}
              type="button"
              onClick={() => convert(key)}
              className={`h-full flex-1 cursor-pointer rounded-lg ${
                mode === key ? "bg-pal-accent text-white" : "bg-pal-card text-pal-text-primary"
              }`}
            >
              {MODE_LABEL[key]}
            </Button>
          ))}
        </div>
        <p className="text-lg text-pal-text-primary">结果：{output}</p>
      </GlassCard>
    </LabShell>
  );
}
