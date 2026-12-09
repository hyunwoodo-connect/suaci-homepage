"use client";

import { useEffect, useRef, useState } from "react";

import Photo from "./Photo";
import type { StorePhoto } from "./scenes";

interface LookScrollerProps {
  photos: readonly StorePhoto[];
}

/**
 * 룩북 컷 화면의 오른쪽 — 사진을 가로로 이어 옆으로 넘겨 본다. 마우스 휠을 위아래로 굴려도 옆으로 간다
 * (끝에 닿으면 놓아 준다 — 그 뒤의 휠은 평소처럼 화면을 굴린다).
 * 오른쪽 위에 지금 몇 장째인지 적어, 옆으로 더 있다는 것을 알린다.
 */
export default function LookScroller({ photos }: LookScrollerProps) {
  const el = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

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
    const onScroll = () => {
      const at = photoAt(node);
      setIndex(at);
    };
    // 기본 스크롤을 막아야 해서 passive 가 아니다
    node.addEventListener("wheel", onWheel, { passive: false });
    node.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      node.removeEventListener("wheel", onWheel);
      node.removeEventListener("scroll", onScroll);
    };
  }, []);

  const shown = index + 1;
  return (
    <div className="relative">
      <div
        ref={el}
        className="flex h-[120vw] overflow-x-auto overflow-y-hidden [scrollbar-width:none] md:h-[calc(100dvh-var(--store-bar))] [&::-webkit-scrollbar]:hidden"
      >
        {photos.map((photo) => (
          <figure key={photo.src} data-dot="" className="relative m-0 h-full flex-none">
            <Photo
              photo={photo}
              sizes=""
              isFill={false}
              className="block h-full w-auto max-w-none"
            />
          </figure>
        ))}
      </div>
      <p
        aria-hidden="true"
        className="num pointer-events-none absolute right-[12px] top-[12px] m-0 bg-paper px-[9px] py-[5px] text-[12px] leading-[1.4]"
      >
        {shown} / {photos.length}
      </p>
    </div>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 칸 한가운데에 걸린 사진의 차례(0부터) — 끝까지 넘겼으면 마지막 장 */
function photoAt(node: HTMLDivElement): number {
  const figures = [...node.children] as HTMLElement[];
  const isAtEnd = node.scrollLeft >= node.scrollWidth - node.clientWidth - 1;
  if (isAtEnd) return figures.length - 1;
  const middle = node.scrollLeft + node.clientWidth / 2;
  const at = figures.findIndex((figure) => figure.offsetLeft + figure.offsetWidth > middle);
  return Math.max(at, 0);
}
