"use client";

import { useEffect, useState } from "react";

import Image from "next/image";

import { usePhotoTurn } from "./photo-turn";

/** 저절로 넘길 때 한 장을 보여 주는 시간 */
const AUTO_MS = 4200;
/** 넘어가는 데 걸리는 시간(CSS `.store-reel figure` 와 같다) — 끝나면 나간 사진을 아래 대기 자리로 돌린다 */
const TURN_MS = 900;

/** 넘겨 볼 사진 한 장 */
export interface ReelPhoto {
  src: string;
  alt: string;
}

interface ReelProps {
  photos: readonly ReelPhoto[];
  /** true 면 몇 초마다 저절로 넘긴다(홈). '움직임 줄이기'면 넘기지 않는다 */
  isAuto?: boolean;
  /** 사진 칸의 크기·자리(화면마다 다르다) */
  className?: string;
  /** 브라우저에 알려 주는 사진 폭 */
  sizes: string;
}

/**
 * 사진 넘김 — 다음 사진이 아래에서 밀고 올라오고 지금 사진은 위로 나간다.
 * 제품 화면에서는 왼쪽 작은 사진(`Thumbs`)이 고른 차례를 따르고(`PhotoTurnProvider`), 홈에서는 저절로 돈다.
 */
export default function Reel({ photos, isAuto = false, className = "", sizes }: ReelProps) {
  const turn = usePhotoTurn();
  const [autoIndex, setAutoIndex] = useState(0);
  const index = turn ? turn.index : autoIndex;
  // 방금 나간 사진 — 넘어가는 동안만 위로 나가는 자리에 두고, 끝나면 아래 대기 자리로.
  // 차례가 바뀐 그 그리기에서 바로 정한다(효과에서 정하면 한 프레임 동안 나간 사진이 아래로 튀었다가 올라간다)
  const [shown, setShown] = useState(index);
  const [leaving, setLeaving] = useState<number | null>(null);
  if (shown !== index) {
    setLeaving(shown);
    setShown(index);
  }

  useEffect(() => {
    if (leaving === null) return;
    const timer = setTimeout(() => setLeaving(null), TURN_MS);
    return () => clearTimeout(timer);
  }, [leaving, index]);

  useEffect(() => {
    if (!isAuto || photos.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setAutoIndex((i) => (i + 1) % photos.length), AUTO_MS);
    return () => clearInterval(timer);
  }, [isAuto, photos.length]);

  return (
    <div data-dot="" className={`store-reel relative overflow-hidden ${className}`}>
      {photos.map((photo, i) => (
        <figure key={photo.src} data-state={stateOf(i, index, leaving)} aria-hidden={i !== index}>
          <Image
            src={photo.src}
            alt={photo.alt}
            fill
            sizes={sizes}
            priority={i === 0}
            // 기다리는 사진은 화면 밖(아래)에 있어 게으르게 받으면 올라오는 동안 비어 보인다 — 미리 받는다(한 장 40~90KB)
            loading={i === 0 ? undefined : "eager"}
            className="object-cover"
          />
        </figure>
      ))}
    </div>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 사진 한 장의 자리 — 보이는 중(on), 위로 나가는 중(off), 아래에서 기다림(wait) */
function stateOf(i: number, index: number, leaving: number | null): "on" | "off" | "wait" {
  if (i === index) return "on";
  return i === leaving ? "off" : "wait";
}
