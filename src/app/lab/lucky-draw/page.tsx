"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/wan/glass-card";
import { LabShell } from "@/components/lab/lab-shell";

/*
 * 幸运抽奖：复刻鸿蒙 LuckyDraw ——
 * 🎡 色块转盘旋转 360*5 + 奖项槽位*90 度，2000ms EaseOut；
 * 动画结束展示结果并归零角度（Web 用 motion spring/ease 等效 animateTo）。
 */

const PRIZES = ["一等奖", "二等奖", "三等奖", "谢谢参与"];

export default function LuckyDrawPage() {
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState("");
  const [spinning, setSpinning] = useState(false);

  const spin = () => {
    if (spinning) {
      return;
    }
    const randomIndex = Math.floor(Math.random() * PRIZES.length);
    const spinAngle = 360 * 5 + randomIndex * 90;
    setSpinning(true);
    setResult("");
    setRotation(spinAngle);
    window.setTimeout(() => {
      setResult(PRIZES[randomIndex] ?? "");
      setRotation(0);
      setSpinning(false);
    }, 2000);
  };

  return (
    <LabShell title="简易抽奖">
      <GlassCard className="flex flex-col items-center gap-5 p-6">
        <motion.div
          className="text-[100px] leading-none"
          animate={{ rotate: rotation }}
          transition={{ duration: 2, ease: "easeOut" }}
        >
          🎡
        </motion.div>
        <Button
          onClick={spin}
          disabled={spinning}
          className="cursor-pointer rounded-lg bg-pal-accent px-6 text-white hover:bg-pal-accent/90"
        >
          开始抽奖
        </Button>
        {result !== "" ? (
          <p className="text-xl font-medium text-red-500">恭喜获得：{result}</p>
        ) : null}
      </GlassCard>
    </LabShell>
  );
}
