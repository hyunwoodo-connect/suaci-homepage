"use client";

import Image from "next/image";

import { usePhotoTurn } from "./photo-turn";
import type { StorePhoto } from "./scenes";

interface ThumbsProps {
  photos: readonly StorePhoto[];
  /** 묶음 이름(읽어 주는 말) */
  label: string;
}

/**
 * 제품 화면 왼쪽의 작은 사진들 — 누르면 오른쪽 큰 사진이 그 장으로 넘어간다.
 * 사진 수만큼 칸을 나눠 한 줄로 세우고 가격표·buy 와 같은 폭에 맞춘다.
 */
export default function Thumbs({ photos, label }: ThumbsProps) {
  const turn = usePhotoTurn();
  if (!turn) return null;
  const count = String(photos.length);
  const columns = `repeat(${count}, minmax(0, 1fr))`;
  return (
    <div
      role="group"
      aria-label={label}
      className="store-thumbs mt-[16px] grid max-w-[440px] gap-[6px]"
      style={{ gridTemplateColumns: columns }}
    >
      {photos.map((photo, i) => (
        <button
          key={photo.src}
          type="button"
          aria-pressed={i === turn.index}
          aria-label={photo.alt}
          onClick={() => turn.show(i)}
          className="relative aspect-[4/5] cursor-pointer overflow-hidden outline-offset-2 hover:outline-1 hover:outline-edge aria-pressed:outline-2 aria-pressed:outline-ink"
        >
          <Image src={photo.src} alt="" fill sizes="64px" className="object-cover" />
        </button>
      ))}
    </div>
  );
}
