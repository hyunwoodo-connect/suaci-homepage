import Link from "next/link";

import type { EntranceProps } from "@/activities/types";
import { REFRESH_PATH } from "@/constants/site";
import { gameLabel } from "@/lib/game-labels";
import { gameTitle } from "@/lib/game-titles";

import GameShell from "./GameShell";

/**
 * 게임 틀을 쓰는 모든 게임의 입구. 열려 있으면 게임 틀(GameShell)이 시작 화면 → 게임 → 랜덤박스를 돌리고,
 * 열리기 전·끝난 뒤에는 놀거리 기록의 문구만 사이트의 두 색으로 보인다
 */
export default function GameEntrance({ event, url, locale, challengeCode }: EntranceProps) {
  const title = gameTitle(event.activityId, event.card.title, locale);
  if (event.phase === "live") {
    // 미공개 놀거리는 미리보기 토큰이 있어야 판이 열린다 — 입구 주소에 실려 온 것을 그대로 넘긴다
    const previewToken = new URL(url).searchParams.get("preview") ?? undefined;
    return (
      <GameShell
        locale={locale}
        title={title}
        eventId={event.eventId}
        slug={event.slug}
        activityId={event.activityId}
        previewToken={previewToken}
        challengeCode={challengeCode}
        points={event.play?.points ?? 0}
        boxes={event.play?.boxCount ?? 0}
      />
    );
  }
  const message = event.phase === "upcoming" ? event.copy.upcoming : event.copy.ended;
  return (
    <main className="flex min-h-dvh w-full flex-col bg-paper px-[20px] pb-[28px] text-ink">
      <p className="m-0 flex h-[57px] items-center text-[20px] font-medium tracking-[-0.04em]">
        suaci
      </p>
      <h1 className="m-0 mt-[6dvh] text-[clamp(72px,24vw,160px)] leading-[0.9] font-medium tracking-[-0.05em]">
        {title}
      </h1>
      {message ? <p className="m-0 mt-[20px] text-[17px] leading-[1.4]">{message}</p> : null}
      <Link
        href={REFRESH_PATH}
        className="mt-auto flex h-[56px] w-full max-w-[420px] items-center justify-center rounded-[2px] border border-edge text-[16px] font-medium text-ink no-underline"
      >
        {gameLabel("leave", {}, locale)}
      </Link>
    </main>
  );
}
