"use client";

import { useEffect, useState } from "react";

import { useTranslations } from "next-intl";

/** 같은 글을 몇 번 이어 붙이나 — 넓은 화면도 빈틈 없이 채운다(이 묶음을 두 번 그려 절반만큼 옮긴다) */
const REPEAT = 8;

/**
 * 맨 위에 흐르는 띠 — 슬로건과 제품 이름. 장식이라 읽어 주지 않는다(같은 글이 화면에 있다).
 * 스크롤을 위로 올리면 거꾸로 흐른다. 넓은 화면에서는 맨 위에 붙어 있다.
 */
export default function Ticker() {
  const t = useTranslations("store");
  const [isReverse, setIsReverse] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setIsReverse(y < lastY);
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // 제품 이름은 용기 정면의 두 줄 그대로 — take 01 · facial serum mist
  const product = `${t("take")} ${t("productName")}`;
  const line = t("ticker", { product });
  const half = Array.from({ length: REPEAT }, (_, i) => i);

  return (
    <div
      aria-hidden="true"
      data-reverse={isReverse}
      className="store-ticker h-(--store-bar) flex-none overflow-hidden whitespace-nowrap border-b border-ink text-[13px] leading-(--store-bar) tracking-[0.02em]"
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
