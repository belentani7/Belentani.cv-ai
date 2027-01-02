"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { HeroShaderProps } from "./hero-shader-canvas";

const DeferredHero = dynamic(() => import("./hero-shader-canvas").then((m) => m.HeroShaderCanvas), {
  ssr: false,
});

export function HeroShaderLazy({
  colorVoid = "#05030a",
  colorGold = "#d4af37",
  colorCyan = "#4de8e0",
  colorEmber = "#ff073a",
  intensity,
  className,
  style,
}: HeroShaderProps) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce), (max-width: 767px), (pointer: coarse)");
    let timer: ReturnType<typeof setTimeout> | undefined;
    let idle: number | undefined;
    let cancelled = false;

    const activate = () => {
      if (!cancelled && !preference.matches) setReady(true);
    };

    const schedule = () => {
      if (preference.matches || cancelled) return;
      timer = setTimeout(() => {
        if (typeof window.requestIdleCallback === "function") {
          idle = window.requestIdleCallback(activate, { timeout: 3000 });
        } else {
          activate();
        }
      }, 2000);
    };

    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("load", schedule);
      if (timer !== undefined) clearTimeout(timer);
      if (idle !== undefined && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idle);
      }
    };
  }, []);

  const background = [
    `radial-gradient(circle at 76% 24%, ${colorGold}22 0%, transparent 52%)`,
    `radial-gradient(circle at 18% 78%, ${colorCyan}1c 0%, transparent 50%)`,
    `radial-gradient(circle at 58% 88%, ${colorEmber}14 0%, transparent 44%)`,
    `linear-gradient(160deg, ${colorVoid} 0%, #090a0f 100%)`,
  ].join(", ");

  return (
    <div
      aria-hidden="true"
      className={className}
      style={{ width: "100%", height: "100%", background, ...style }}
    >
      {ready && (
        <DeferredHero
          colorVoid={colorVoid}
          colorGold={colorGold}
          colorCyan={colorCyan}
          colorEmber={colorEmber}
          intensity={intensity}
        />
      )}
    </div>
  );
}
