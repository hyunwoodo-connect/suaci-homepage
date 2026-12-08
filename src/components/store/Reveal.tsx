"use client";

import { useEffect, useRef } from "react";

interface RevealProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * 화면에 들어올 때 아래에서 살짝 올라오는 칸(스토리의 사진과 글). '움직임 줄이기'거나 지켜볼 수 없는 브라우저면 처음부터 제자리.
 * 스크립트가 돌기 전에는 제자리에 있다 — 기다리는 자리(`data-reveal="wait"`)로 내리는 것도 올리는 것도 브라우저에서만 한다.
 */
export default function Reveal({ children, className = "" }: RevealProps) {
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = el.current;
    if (!node || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    node.dataset.reveal = "wait";
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        node.dataset.reveal = "shown";
        observer.disconnect();
      },
      { threshold: 0.12 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={el}
      className={`transition-[transform,opacity] duration-[800ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] data-[reveal=wait]:translate-y-[40px] data-[reveal=wait]:opacity-0 ${className}`}
    >
      {children}
    </div>
  );
}
