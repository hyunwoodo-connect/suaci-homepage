"use client";

import Image from "next/image";

import { usePhotoTurn } from "./photo-turn";
import type { ReelPhoto } from "./Reel";

interface ThumbsProps {
  photos: readonly ReelPhoto[];
  /** 묶음 이름(읽어 주는 말) */
  label: string;
}

/** 제품 화면 왼쪽의 작은 사진들 — 누르면 오른쪽 큰 사진이 그 장으로 넘어간다 */
export default function Thumbs({ photos, label }: ThumbsProps) {
  const turn = usePhotoTurn();
  if (!turn) return null;
  return (
    <div role="group" aria-label={label} className="mt-[20px] flex flex-wrap gap-[8px]">
      {photos.map((photo, i) => (
        <button
          key={photo.src}
          type="button"
          aria-pressed={i === turn.index}
          aria-label={photo.alt}
          onClick={() => turn.show(i)}
          className="relative h-[75px] w-[60px] cursor-pointer overflow-hidden opacity-50 transition-opacity duration-200 aria-pressed:opacity-100 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-store-type"
        >
          <Image src={photo.src} alt="" fill sizes="60px" className="object-cover" />
        </button>
      ))}
    </div>
  );
}
