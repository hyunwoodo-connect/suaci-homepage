"use client";

import Image from "next/image";

import { usePhotoTurn } from "./photo-turn";
import type { StorePhoto } from "./scenes";

interface ThumbsProps {
  photos: readonly StorePhoto[];
  /** 묶음 이름(읽어 주는 말) */
  label: string;
  /**
   * grid: 넓은 화면 왼쪽 글 안의 한 줄(가격표·buy 와 같은 폭) — 폰에서는 숨는다.
   * rail: 폰에서 큰 사진 바로 아래에 붙는 가득 찬 한 줄 — 넓은 화면에서는 숨는다.
   */
  variant?: "grid" | "rail";
}

const BOX = {
  grid: "store-thumbs mt-[16px] grid max-w-[440px] gap-[6px] max-md:hidden",
  rail: "store-thumbs-rail grid gap-[2px] md:hidden",
} as const;

// 고른 장: grid 는 바깥 테두리, rail 은 안쪽 테두리(칸이 붙어 있다)에 나머지 장을 바탕색 막으로 낮춘다
const THUMB = {
  grid: "aspect-[4/5] outline-offset-2 hover:outline-1 hover:outline-edge aria-pressed:outline-2 aria-pressed:outline-ink",
  rail: "aspect-square after:absolute after:inset-0 after:bg-paper/55 after:transition-opacity after:duration-200 aria-pressed:outline-2 aria-pressed:-outline-offset-2 aria-pressed:outline-ink aria-pressed:after:opacity-0",
} as const;

/**
 * 제품 화면의 작은 사진들 — 누르면 큰 사진이 그 장으로 넘어간다. 사진 수만큼 칸을 나눠 한 줄로 세운다.
 * 넓은 화면은 왼쪽 글 안에(grid), 폰은 큰 사진 바로 아래에(rail) — 고르는 곳과 보는 곳이 붙어 있게.
 */
export default function Thumbs({ photos, label, variant = "grid" }: ThumbsProps) {
  const turn = usePhotoTurn();
  if (!turn) return null;
  const count = String(photos.length);
  const columns = `repeat(${count}, minmax(0, 1fr))`;
  return (
    <div
      role="group"
      aria-label={label}
      className={BOX[variant]}
      style={{ gridTemplateColumns: columns }}
    >
      {photos.map((photo, i) => (
        <button
          key={photo.src}
          type="button"
          aria-pressed={i === turn.index}
          aria-label={photo.alt}
          onClick={() => turn.show(i)}
          className={`relative cursor-pointer overflow-hidden ${THUMB[variant]}`}
        >
          <Image src={photo.src} alt="" fill sizes="64px" className="object-cover" />
        </button>
      ))}
    </div>
  );
}
