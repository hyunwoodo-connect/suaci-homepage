"use client";

import { useEffect, useRef } from "react";

/**
 * 사진 위에서 포인터를 따라다니는 점 — 마우스가 있는 기기에서만. 사진 칸은 `data-dot` 으로 알린다(룩북 타일은 "big" — 점이 커진다).
 * 장식이라 읽어 주지 않고, 누르는 것을 막지도 않는다.
 */
export default function PointerDot() {
  const dot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const onMove = (e: PointerEvent) => {
      const el = dot.current;
      if (!el) return;
      const over = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-dot]") : null;
      el.style.setProperty("--mx", `${String(e.clientX)}px`);
      el.style.setProperty("--my", `${String(e.clientY)}px`);
      el.dataset.on = String(over !== null);
      el.dataset.big = String(over?.dataset.dot === "big");
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return <div ref={dot} aria-hidden="true" className="store-dot max-md:hidden" />;
}
