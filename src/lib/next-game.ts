import { readClear } from "@/lib/play-record";
import type { EventSummary } from "@/types";

/** 한 판 뒤에 권하는 다음 게임 */
export interface NextGame {
  slug: string;
  title: string;
}

/**
 * 다음에 권할 게임: 목록에서 지금 게임 뒤의 열린 게임 가운데 이 기기에서 아직 안 깬 첫 게임. 다 깼으면 그냥 다음 게임(끝이면 처음으로 돈다).
 * 다른 게임이 없으면 null
 */
export function pickNextGame(events: readonly EventSummary[], slug: string): NextGame | null {
  const live = events.filter((e) => e.phase === "live" && e.play);
  live.sort((a, b) => a.card.order - b.card.order);
  const at = live.findIndex((e) => e.slug === slug);
  const from = at + 1,
    later = live.slice(from),
    earlier = at > 0 ? live.slice(0, at) : [];
  const after = [...later, ...earlier];
  const next = after.find((e) => readClear(e.eventId) === null) ?? after[0];
  return next ? { slug: next.slug, title: next.card.title } : null;
}
