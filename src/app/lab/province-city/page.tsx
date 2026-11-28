"use client";

import { useState } from "react";
import { GlassCard } from "@/components/wan/glass-card";
import { LabShell } from "@/components/lab/lab-shell";
import { cn } from "@/lib/utils";

/*
 * 省市联动：复刻鸿蒙 ProvinceCityView ——
 * 左右双列表（40%/60%），省选中蓝色、市选中橙色，切省自动选第一个市。
 * 数据与原版一致（广东/浙江/四川 三组演示数据）。
 */

const DATA = [
  { name: "广东", cities: ["广州", "深圳", "珠海"] },
  { name: "浙江", cities: ["杭州", "宁波", "温州"] },
  { name: "四川", cities: ["成都", "绵阳", "德阳"] },
];

export default function ProvinceCityPage() {
  const [province, setProvince] = useState(DATA[0]?.name ?? "");
  const [cities, setCities] = useState<string[]>(DATA[0]?.cities ?? []);
  const [city, setCity] = useState(DATA[0]?.cities[0] ?? "");

  const selectProvince = (name: string, nextCities: string[]) => {
    setProvince(name);
    setCities(nextCities);
    setCity(nextCities[0] ?? "");
  };

  return (
    <LabShell title="省市联动">
      <GlassCard className="flex h-80 p-0">
        <ul className="w-2/5 overflow-y-auto py-2">
          {DATA.map((item) => (
            <li key={item.name}>
              <button
                type="button"
                onClick={() => selectProvince(item.name, item.cities)}
                className={cn(
                  "w-full cursor-pointer px-3 py-2.5 text-left text-lg",
                  province === item.name
                    ? "text-blue-600"
                    : "text-pal-text-primary"
                )}
              >
                {item.name}
              </button>
            </li>
          ))}
        </ul>
        <div className="w-px bg-pal-idle/40" />
        <ul className="w-3/5 overflow-y-auto py-2">
          {cities.map((item) => (
            <li key={item}>
              <button
                type="button"
                onClick={() => setCity(item)}
                className={cn(
                  "w-full cursor-pointer px-3 py-3 text-left text-lg",
                  city === item ? "text-orange-500" : "text-pal-text-primary"
                )}
              >
                {item}
              </button>
            </li>
          ))}
        </ul>
      </GlassCard>
    </LabShell>
  );
}
