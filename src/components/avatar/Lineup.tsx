"use client";

import { useEffect, useRef } from "react";

import { loadAvatarManifest } from "@/lib/avatar/bundle";
import type { LineupSpot, LineupView } from "@/lib/avatar/lineup";

interface LineupProps {
  /** 세울 사람들 — 바뀌면 새로 세우므로 부르는 쪽이 같은 배열을 들고 있는다 */
  spots: readonly LineupSpot[];
  view: LineupView;
  /** 읽어 주는 이름(이름을 글로도 적는 화면이면 비운다) */
  label?: string;
  className?: string;
}

/** 나란히 선 아바타들(3D). 받지 못하면 빈 그림이고, 이름과 기록은 부르는 쪽이 글자로 적는다 */
export default function Lineup({ spots, view, label, className = "" }: LineupProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const { width, bottom } = view;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // 치운 캔버스는 다시 그릴 수 없다 — 세울 때마다 새로 만든다
    const canvas = document.createElement("canvas");
    canvas.className = "block h-full w-full";
    box.append(canvas);
    let stop: (() => void) | null = null;
    let cancelled = false;
    const manifestJob = loadAvatarManifest();
    const lineupJob = import("@/lib/avatar/lineup");
    Promise.all([manifestJob, lineupJob])
      .then(([manifest, lineup]) => {
        if (!cancelled) stop = lineup.openLineup(canvas, manifest, spots, { width, bottom });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      stop?.();
      canvas.remove();
    };
  }, [spots, width, bottom]);

  const named = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return <div ref={boxRef} {...named} className={className} />;
}
