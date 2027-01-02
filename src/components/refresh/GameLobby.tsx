"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";

import PhaseTag from "@/components/events/PhaseTag";
import { REFRESH_PATH } from "@/constants/site";
import { formatDateKST } from "@/lib/format";
import type { EventSummary } from "@/types";

import { recordOf } from "./device-clears";
import PlayIcon from "./PlayIcon";
import { useCleared } from "./useCleared";

/** 로비의 게임 하나: 놀거리 기록과 그 게임의 목록 그림(없을 수 있다) */
export interface LobbyGame {
  event: EventSummary;
  thumbnail?: string;
}

interface GameLobbyProps {
  /** 목록의 차례대로 */
  games: readonly LobbyGame[];
}

// 누르면 살짝 눌린다 — 손짓에 답하는 움직임이라 줄어든 움직임에서도 크기만 그대로 둔다
const PRESS = "transition-transform duration-200 ease-out motion-reduce:transition-none";

/**
 * refresh 의 게임 목록: 제목 옆에 몇 개 깼는지 막대, 아래에 그림 칸. 아직 안 깬 게임이 먼저, 깬 게임은 뒤에 도장과 내 기록을 달고 선다.
 * 그림은 게임 세계의 원래 색 그대로 건다. 판·카드·단추는 refresh 만의 모양이다(globals.css 의 play-*).
 * 깬 기록은 이 기기에만 있어 서버가 그릴 때는 모두 '아직'이고, 화면이 뜬 뒤에 도장이 찍힌다
 */
export default function GameLobby({ games }: GameLobbyProps) {
  const t = useTranslations("refresh");
  const { done, total } = useCleared(games);
  const fresh = games.filter((game) => !done.includes(game));
  const ratio = total > 0 ? done.length / total : 0;
  const percent = ratio * 100;
  return (
    <section className="flex flex-col gap-[14px] md:gap-[20px]">
      <div className="flex items-center gap-[14px] md:gap-[24px]">
        <h2 className="play-title m-0 text-[24px] leading-none tracking-[-0.03em] md:text-[34px]">
          {t("games")}
        </h2>
        {total > 0 ? (
          <p className="num m-0 flex min-w-0 flex-1 items-center gap-[10px] text-[14px] leading-none font-extrabold md:text-[18px]">
            {/* 깬 만큼 차오르는 막대 — 숫자는 옆의 글이 말한다 */}
            <span
              aria-hidden="true"
              className="block h-[20px] min-w-0 flex-1 overflow-hidden rounded-full border-[3px] border-ink bg-white md:h-[24px]"
            >
              <span
                className="block h-full rounded-full bg-[linear-gradient(#eaff9c,#caf15e_45%,#8fce1e)] transition-[width] duration-700 ease-out motion-reduce:transition-none"
                style={{ width: `${percent}%` }}
              />
            </span>
            {t("progress", { total, done: done.length })}
          </p>
        ) : null}
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-x-[12px] gap-y-[18px] p-0 md:grid-cols-[repeat(auto-fill,minmax(176px,1fr))] md:gap-x-[18px] md:gap-y-[26px]">
        {fresh.map((game) => (
          <li key={game.event.eventId}>
            <GameTile game={game} />
          </li>
        ))}
        {done.map((game) => (
          <li key={game.event.eventId}>
            <GameTile game={game} isDone />
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface GameTileProps {
  game: LobbyGame;
  isDone?: boolean;
}

/** 게임 한 칸: 원래 색의 그림 아래에 이름. 깬 게임에는 도장과 내 기록이, 열려 있지 않은 게임에는 상태와 날짜가 붙는다 */
function GameTile({ game, isDone = false }: GameTileProps) {
  const t = useTranslations("refresh");
  const { event, thumbnail } = game;
  const { card, phase } = event;
  const startDate = formatDateKST(event.startAt);
  // 늘 열려 있는 게임은 적을 것이 없다. 기간이 있거나 아직 열리지 않았을 때만 날짜를 적는다
  const openLabel = phase === "upcoming" ? t("from", { date: startDate }) : null;
  const when = periodLabel(event.startAt, event.endAt) ?? openLabel;
  const record = isDone ? recordOf(event) : null;
  // 게임 페이지는 [locale] 밖이라 언어 접두사가 붙으면 안 되므로 next/link를 쓴다(AGENTS.md 예외)
  return (
    <Link href={`${REFRESH_PATH}/${event.slug}`} className="play-card group">
      <div className="relative aspect-square w-full shrink-0 overflow-hidden border-b-[3px] border-ink bg-[#e8f8ff]">
        {thumbnail ? (
          <Image
            src={thumbnail}
            alt=""
            fill
            sizes="(min-width: 768px) 260px, 50vw"
            className={`object-cover group-hover:scale-[1.04] group-active:scale-[0.95] ${PRESS} ${phase === "ended" ? "opacity-50" : ""}`}
          />
        ) : null}
        {isDone ? (
          <span className="absolute top-[8px] right-[8px] flex size-[46px] -rotate-[8deg] items-center justify-center rounded-full border-[3px] border-ink bg-paper md:size-[56px]">
            <PlayIcon name="check" size={28} />
            <span className="sr-only">{t("done")}</span>
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-[4px] px-[12px] pt-[10px] pb-[14px]">
        {phase === "live" ? null : (
          <span>
            <PhaseTag phase={phase} />
          </span>
        )}
        <h3 className="m-0 text-[18px] leading-[1.2] font-extrabold tracking-[-0.03em] break-keep">
          {card.title}
        </h3>
        {record ? (
          <p className="num m-0 text-[14px] font-bold">{t("myBest", { value: record })}</p>
        ) : null}
        {when ? <p className="num m-0 text-[12px] tracking-[-0.02em] text-grey">{when}</p> : null}
      </div>
    </Link>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 기간이 있는 놀거리의 "시작 – 끝". 끝이 없으면(늘 열려 있는 게임) null */
function periodLabel(startAt: number, endAt: number | undefined): string | null {
  if (endAt === undefined) return null;
  return `${formatDateKST(startAt)} – ${formatDateKST(endAt)}`;
}
