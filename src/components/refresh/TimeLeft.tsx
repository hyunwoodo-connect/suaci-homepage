"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

const SECOND_MS = 1000;

interface TimeLeftProps {
  /** 오늘이 끝나는 때(Unix ms) */
  endsAt: number;
}

/** 오늘이 끝날 때까지 남은 시간(ENDS IN 05:12:33). 서버가 그릴 때와 지난 뒤에는 비어 있다 */
export default function TimeLeft({ endsAt }: TimeLeftProps) {
  const t = useTranslations("refresh.match");
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const look = () => setNow(Date.now());
    const first = requestAnimationFrame(look);
    const timer = setInterval(look, SECOND_MS);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(timer);
    };
  }, []);
  if (now === null || endsAt <= now) return null;
  const left = endsAt - now;
  const time = clockOf(left);
  return <span className="num whitespace-nowrap">{t("ends", { time })}</span>;
}

/* ─── 내부 ─────────────────────────── */

// 밀리초 → 시:분:초(두 자리씩)
function clockOf(ms: number): string {
  const exact = ms / SECOND_MS,
    seconds = Math.ceil(exact),
    spare = seconds % 60,
    minutes = (seconds - spare) / 60,
    rest = minutes % 60,
    hours = (minutes - rest) / 60;
  return [hours, rest, spare].map((part) => String(part).padStart(2, "0")).join(":");
}
