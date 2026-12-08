"use client";

import { useEffect, useRef } from "react";

import Photo from "./Photo";
import type { StorePhoto } from "./scenes";

interface LookScrollerProps {
  photos: readonly StorePhoto[];
}

/**
 * 룩북 컷 화면의 오른쪽 — 사진을 가로로 이어 옆으로 넘겨 본다. 마우스 휠을 위아래로 굴려도 옆으로 간다
 * (끝에 닿으면 놓아 준다 — 그 뒤의 휠은 평소처럼 화면을 굴린다).
 */
export default function LookScroller({ photos }: LookScrollerProps) {
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const max = node.scrollWidth - node.clientWidth;
      const isAtEnd = e.deltaY > 0 && node.scrollLeft >= max - 1;
      const isAtStart = e.deltaY < 0 && node.scrollLeft <= 0;
      if (isAtEnd || isAtStart) return;
      e.preventDefault();
      node.scrollLeft += e.deltaY;
    };
    // 기본 스크롤을 막아야 해서 passive 가 아니다
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <div
      ref={el}
      className="flex h-[120vw] overflow-x-auto overflow-y-hidden [scrollbar-width:none] md:h-[calc(100dvh-var(--store-bar))] [&::-webkit-scrollbar]:hidden"
    >
      {photos.map((photo) => (
        <figure key={photo.src} data-dot="" className="relative m-0 h-full flex-none">
          <Photo photo={photo} sizes="" isFill={false} className="block h-full w-auto max-w-none" />
        </figure>
      ))}
    </div>
  );
}
