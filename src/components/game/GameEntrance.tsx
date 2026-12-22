import Link from "next/link";

import type { EntranceProps } from "@/activities/types";
import { REFRESH_PATH } from "@/constants/site";
import { GAME_LABELS } from "@/lib/game-labels";

import GameShell from "./GameShell";

/**
 * 게임 틀을 쓰는 모든 게임의 입구. 열려 있으면 게임 틀(GameShell)이 시작 화면 → 게임 → 랜덤박스를 돌리고,
 * 열리기 전·끝난 뒤에는 놀거리 기록의 문구만 사이트의 두 색으로 보인다
 */
export default function GameEntrance({ event }: EntranceProps) {
  if (event.phase === "live") {
    return (
      <GameShell title={event.card.title} eventId={event.eventId} activityId={event.activityId} />
    );
  }
  const message = event.phase === "upcoming" ? event.copy.upcoming : event.copy.ended;
  return (
    <main className="flex min-h-dvh w-full flex-col bg-paper px-[20px] pb-[28px] text-ink">
      <p className="m-0 flex h-[57px] items-center text-[20px] font-medium tracking-[-0.04em]">
        suaci
      </p>
      <h1 className="m-0 mt-[6dvh] text-[clamp(72px,24vw,160px)] leading-[0.9] font-medium tracking-[-0.05em]">
        {event.card.title}
      </h1>
      {message ? <p className="m-0 mt-[20px] text-[17px] leading-[1.4]">{message}</p> : null}
      <Link
        href={REFRESH_PATH}
        className="mt-auto flex h-[56px] w-full max-w-[420px] items-center justify-center rounded-[2px] border border-edge text-[16px] font-medium text-ink no-underline"
      >
        {GAME_LABELS.leave}
      </Link>
    </main>
  );
}
