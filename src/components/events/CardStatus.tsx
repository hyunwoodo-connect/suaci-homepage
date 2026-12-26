"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";

import { useRefresh } from "@/components/refresh/useRefresh";
import { recordText } from "@/lib/game-labels";
import { readClear } from "@/lib/play-record";

interface CardStatusProps {
  eventId: string;
}

/**
 * 게임 한 칸 아래의 내 상태 한 줄: 이 기기의 내 기록, 오늘 보상을 이미 받았으면 그 말(회원 — 서버가 안다). 둘 다 없으면 그리지 않는다.
 * 서버가 그릴 때는 비어 있고, 화면이 뜬 뒤에 내 것이 붙는다
 */
export default function CardStatus({ eventId }: CardStatusProps) {
  const t = useTranslations("refresh");
  const { me } = useRefresh();
  const best = useSyncExternalStore(
    subscribe,
    () => readClear(eventId)?.bestSeconds,
    () => undefined,
  );
  const isTakenToday = me?.clearedToday.includes(eventId) ?? false;
  const rewardText = isTakenToday ? t("rewardTaken") : null;
  const value = best === undefined ? null : recordText(best);
  const bestText = value === null ? null : t("myBest", { value });
  const parts = [bestText, rewardText].filter((part) => part !== null);
  if (parts.length === 0) return null;
  return <p className="num m-0 text-[13px] text-grey">{parts.join(" · ")}</p>;
}

/* ─── 내부 ─────────────────────────── */

// 깨고 돌아왔을 때 따라간다(useHasCleared 와 같은 이유 — 다른 탭의 저장, 뒤로가기로 되살아난 화면)
function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener("pageshow", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("pageshow", onChange);
  };
}
