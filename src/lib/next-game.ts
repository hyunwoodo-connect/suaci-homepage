import { gameTitle } from "@/lib/game-titles";
import { pageLocale } from "@/lib/game-words";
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
  if (!next) return null;
  const locale = pageLocale(),
    title = gameTitle(next.activityId, next.card.title, locale);
  return { slug: next.slug, title };
}

/**
 * refresh 화면이 권하는 오늘의 한 판: 열린 게임 가운데 아직 안 깬 첫 게임(목록의 차례). 다 깼으면 깬 지 가장 오래된 게임.
 * 깬 게임은 부르는 쪽이 넘긴다(서버가 그릴 때는 비어 있다 — 그때는 이 기기의 기록을 읽지 않는다). 열린 게임이 없으면 null
 */
export function pickTodayGame(
  events: readonly EventSummary[],
  cleared: ReadonlySet<string>,
): EventSummary | null {
  const live = events.filter((e) => e.phase === "live" && e.play);
  live.sort((a, b) => a.card.order - b.card.order);
  const fresh = live.find((e) => !cleared.has(e.eventId));
  if (fresh) return fresh;
  let oldest: EventSummary | null = null;
  let oldestAt = Infinity;
  for (const event of live) {
    const at = readClear(event.eventId)?.lastAt ?? 0;
    if (at < oldestAt) {
      oldest = event;
      oldestAt = at;
    }
  }
  return oldest;
}
