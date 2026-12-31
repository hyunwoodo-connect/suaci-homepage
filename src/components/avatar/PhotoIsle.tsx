"use client";

import { useRef, useState } from "react";

import { useTranslations } from "next-intl";

import PlayIcon from "@/components/refresh/PlayIcon";
import { photoCard } from "@/lib/refresh-world/photo-card";

interface PhotoIsleProps {
  /** 지금 섬을 찍은 그림(아직 그리기 전이면 null) */
  shoot: () => HTMLCanvasElement | null;
}

/** 내 섬을 사진 한 장으로 남긴다: 폰은 공유 창, 아니면 내려받는다. 손님도 된다 */
export default function PhotoIsle({ shoot }: PhotoIsleProps) {
  const t = useTranslations("refresh.avatar");
  const flash = useRef<HTMLSpanElement>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function take() {
    const shot = shoot();
    if (!shot || isBusy) return;
    setIsBusy(true);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      flash.current?.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 420 });
    try {
      const file = await photoCard(shot);
      const isPhone = matchMedia("(pointer: coarse)").matches;
      if (isPhone && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
      const url = URL.createObjectURL(file),
        link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // 공유 창을 그냥 닫았거나 브라우저가 막았다 — 섬은 그대로다
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <>
      <span
        ref={flash}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 bg-white opacity-0"
      />
      <button
        type="button"
        data-tone="white"
        data-shape="round"
        className="play-btn pointer-events-auto shrink-0"
        aria-label={t("photo")}
        onClick={() => void take()}
      >
        <PlayIcon name="camera" size={26} />
      </button>
    </>
  );
}
