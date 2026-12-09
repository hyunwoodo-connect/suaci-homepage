"use client";

import Image from "next/image";

import { usePhotoTurn } from "./photo-turn";
import type { StorePhoto } from "./scenes";

interface ThumbsProps {
  photos: readonly StorePhoto[];
  /** 묶음 이름(읽어 주는 말) */
  label: string;
}

/** 묶음 — 폰은 큰 사진 바로 아래에 붙는 가득 찬 한 줄, 넓은 화면은 큰 사진의 왼쪽 아래에 얹는 작은 판 */
const BOX =
  "store-thumbs grid gap-[2px] md:absolute md:bottom-[20px] md:left-[20px] md:z-[2] md:w-[344px] md:gap-[4px] md:bg-paper md:p-[4px]";

/** 한 장 — 고른 장은 안쪽 테두리, 나머지는 바탕색 막으로 낮춘다(가리키면 걷힌다) */
const THUMB =
  "relative aspect-square cursor-pointer overflow-hidden md:aspect-[4/5] after:absolute after:inset-0 after:bg-paper/55 after:transition-opacity md:after:bg-paper/30 after:duration-200 hover:after:opacity-0 aria-pressed:outline-2 aria-pressed:-outline-offset-2 aria-pressed:outline-ink aria-pressed:after:opacity-0";

/**
 * 제품 화면의 작은 사진들 — 누르면 큰 사진이 그 장으로 넘어간다. 사진 수만큼 칸을 나눠 한 줄로 세운다.
 * 어느 화면에서나 큰 사진에 붙어 있다 — 고르는 곳과 보는 곳이 떨어지지 않게(왼쪽 글에는 두지 않는다).
 */
export default function Thumbs({ photos, label }: ThumbsProps) {
  const turn = usePhotoTurn();
  if (!turn) return null;

  const count = String(photos.length);
  const columns = `repeat(${count}, minmax(0, 1fr))`;

  return (
    <div role="group" aria-label={label} className={BOX} style={{ gridTemplateColumns: columns }}>
      {photos.map((photo, i) => (
        <button
          key={photo.src}
          type="button"
          aria-pressed={i === turn.index}
          aria-label={photo.alt}
          onClick={() => turn.show(i)}
          className={THUMB}
        >
          <Image src={photo.src} alt="" fill sizes="64px" className="object-cover" />
        </button>
      ))}
    </div>
  );
}
