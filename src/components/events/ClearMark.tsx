"use client";

import { useTranslations } from "next-intl";

import { useHasCleared } from "@/components/events/useHasCleared";

interface ClearMarkProps {
  eventId: string;
}

/** 이 기기에서 그 게임을 깬 적이 있으면 그림 위에 남기는 표시 — 사이트의 완료 표시와 같은 뒤집은 색 */
export default function ClearMark({ eventId }: ClearMarkProps) {
  const t = useTranslations("refresh");
  const hasCleared = useHasCleared(eventId);
  if (!hasCleared) return null;
  return (
    <span className="inline-flex items-center rounded-[2px] bg-ink px-[10px] py-[5px] text-[12px] text-paper">
      {t("cleared")}
    </span>
  );
}
