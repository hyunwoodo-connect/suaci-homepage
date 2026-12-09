"use client";

import { useEffect, useRef, useState } from "react";

import Photo from "./Photo";
import { usePhotoTurn } from "./photo-turn";
import type { StorePhoto } from "./scenes";

/** 저절로 넘길 때 한 장을 보여 주는 시간 */
const AUTO_MS = 4200;
/** 넘어가는 데 걸리는 시간(CSS `.store-reel figure` 와 같다) — 끝나면 나간 사진을 아래 대기 자리로 돌린다 */
const TURN_MS = 900;
/** 옆 넘김이 멈췄다고 보는 시간 */
const SETTLE_MS = 140;

interface ReelProps {
  photos: readonly StorePhoto[];
  /** true 면 몇 초마다 저절로 넘긴다(홈). '움직임 줄이기'면 넘기지 않는다 */
  isAuto?: boolean;
  /** 폰에서는 손으로 옆으로 넘겨 본다(제품 화면) — 넓은 화면은 그대로 아래에서 밀고 올라온다 */
  isSwipeOnPhone?: boolean;
  /** 사진 칸의 크기·자리(화면마다 다르다) */
  className?: string;
  /** 브라우저에 알려 주는 사진 폭 */
  sizes: string;
}

/**
 * 사진 넘김 — 다음 사진이 아래에서 밀고 올라오고 지금 사진은 위로 나간다.
 * 제품 화면에서는 작은 사진(`Thumbs`)이 고른 차례를 따르고(`PhotoTurnProvider`), 홈에서는 저절로 돈다.
 * 폰의 제품 화면은 다른 모양이다(`isSwipeOnPhone`): 사진을 옆으로 이어 놓고 손으로 넘기며, 넘긴 장이 지금 차례가 된다
 * (배치는 `globals.css` 의 `.store-reel[data-swipe]`).
 */
export default function Reel({
  photos,
  isAuto = false,
  isSwipeOnPhone = false,
  className = "",
  sizes,
}: ReelProps) {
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

  // ── 폰의 옆 넘김 ──
  const track = useRef<HTMLDivElement>(null);
  // 작은 사진을 눌러 스스로 넘기는 중인 목적지 — 그동안 지나가는 장은 차례로 치지 않는다
  const goal = useRef<number | null>(null);
  // 방금 차례를 바꾼 것이 손 넘김인가 — 그렇다면 다시 그 자리로 끌어다 놓지 않는다(손가락과 다투지 않게)
  const isFromSwipe = useRef(false);

  // 손으로 넘기면 그 장이 지금 차례가 된다
  useEffect(() => {
    const node = track.current;
    if (!node || !turn || !isSwipeOnPhone) return;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const follow = (at: number) => {
      if (at === index) return;
      isFromSwipe.current = true;
      turn.show(at);
    };
    const onScroll = () => {
      if (!isSwiping(node)) return;
      const at = slideAt(node);
      if (goal.current === null) follow(at);
      clearTimeout(settle);
      settle = setTimeout(() => {
        goal.current = null;
        const rest = slideAt(node);
        follow(rest);
      }, SETTLE_MS);
    };
    node.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      node.removeEventListener("scroll", onScroll);
      clearTimeout(settle);
    };
  }, [turn, index, isSwipeOnPhone]);

  // 작은 사진을 누르면 그 장으로 넘어간다
  useEffect(() => {
    const node = track.current;
    if (!node || !isSwipeOnPhone || !isSwiping(node)) return;
    if (isFromSwipe.current) {
      isFromSwipe.current = false;
      return;
    }
    const left = index * node.clientWidth;
    const gap = node.scrollLeft - left;
    if (Math.abs(gap) < 2) return;
    goal.current = index;
    const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior = isStill ? "auto" : "smooth";
    node.scrollTo({ left, behavior });
  }, [index, isSwipeOnPhone]);

  const shownNo = index + 1;
  return (
    <div data-dot="" className={`store-reel-box relative overflow-hidden ${className}`}>
      <div
        ref={track}
        data-swipe={isSwipeOnPhone ? "" : undefined}
        className="store-reel absolute inset-0 overflow-hidden"
      >
        {photos.map((photo, i) => (
          <figure key={photo.src} data-state={stateOf(i, index, leaving)} aria-hidden={i !== index}>
            {/* 기다리는 사진은 화면 밖(아래)에 있어 게으르게 받으면 올라오는 동안 비어 보인다 — 미리 받는다 */}
            <Photo photo={photo} sizes={sizes} isPriority={i === 0} isEager />
          </figure>
        ))}
      </div>
      {isSwipeOnPhone && (
        // 폰: 지금 몇 장째인지 — 옆으로 더 있다는 표시
        <p
          aria-hidden="true"
          className="num pointer-events-none absolute right-[12px] top-[12px] m-0 bg-paper px-[9px] py-[5px] text-[12px] leading-[1.4] md:hidden"
        >
          {shownNo} / {photos.length}
        </p>
      )}
    </div>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 사진 한 장의 자리 — 보이는 중(on), 위로 나가는 중(off), 아래에서 기다림(wait) */
function stateOf(i: number, index: number, leaving: number | null): "on" | "off" | "wait" {
  if (i === index) return "on";
  return i === leaving ? "off" : "wait";
}

/** 지금 옆으로 넘기는 모양인가(폰의 제품 화면 — CSS 가 가로 스크롤 칸으로 바꿔 둔다) */
function isSwiping(node: HTMLElement): boolean {
  return getComputedStyle(node).overflowX === "auto";
}

/** 칸에 걸려 있는 사진의 차례(0부터) */
function slideAt(node: HTMLElement): number {
  const width = node.clientWidth || 1;
  const ratio = node.scrollLeft / width;
  const at = Math.round(ratio);
  return Math.max(0, at);
}
