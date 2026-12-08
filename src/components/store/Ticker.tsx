"use client";

import { useEffect, useState } from "react";

import { useTranslations } from "next-intl";

/** 같은 글을 몇 번 이어 붙이나 — 넓은 화면도 빈틈 없이 채운다(이 묶음을 두 번 그려 절반만큼 옮긴다) */
const REPEAT = 8;

/**
 * 맨 위에 흐르는 띠 — 슬로건과 제품 이름. 장식이라 읽어 주지 않는다(같은 글이 화면에 있다).
 * 스크롤을 위로 올리면 거꾸로 흐른다. 넓은 화면은 오른쪽 칸(`data-store-scroller`)이, 폰은 문서가 스크롤된다.
 */
export default function Ticker() {
  const t = useTranslations("store");
  const [isReverse, setIsReverse] = useState(false);

  useEffect(() => {
    let lastY = 0;
    const onScroll = (e: Event) => {
      const y = scrollTopOf(e.target);
      if (y === undefined) return;
      setIsReverse(y < lastY);
      lastY = y;
    };
    // 스크롤은 위로 전해지지 않아 잡는 단계에서 듣는다
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  const product = t("productName");
  const line = t("ticker", { product });
  const half = Array.from({ length: REPEAT }, (_, i) => i);

  return (
    <div
      aria-hidden="true"
      data-reverse={isReverse}
      className="store-ticker h-(--store-bar) flex-none overflow-hidden whitespace-nowrap border-b border-store-type text-[13px] leading-(--store-bar) tracking-[0.02em]"
    >
      <div className="store-ticker__track">
        {[0, 1].map((copy) =>
          half.map((i) => (
            <span key={`${String(copy)}-${String(i)}`} className="pr-[56px]">
              {line}
            </span>
          )),
        )}
      </div>
    </div>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 스크롤된 곳의 세로 위치 — 문서나 스토어의 스크롤 칸일 때만(시트·목록 같은 다른 칸은 undefined) */
function scrollTopOf(target: EventTarget | null): number | undefined {
  if (target === document) return window.scrollY;
  if (target instanceof HTMLElement && target.dataset.storeScroller !== undefined) {
    return target.scrollTop;
  }
  return undefined;
}
