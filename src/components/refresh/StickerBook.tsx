"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { REFRESH_PATH } from "@/constants/site";

import { recordOf } from "./device-clears";
import type { LobbyGame } from "./GameLobby";
import PlayIcon from "./PlayIcon";
import { useCleared } from "./useCleared";

// 누르면 살짝 눌린다 — 손짓에 답하는 움직임이라 줄어든 움직임에서도 크기만 그대로 둔다
const PRESS = "transition-transform duration-200 ease-out motion-reduce:transition-none";
/** 한 줄의 스티커 수(폰·PC) — 빈 자리는 이 줄을 채울 만큼만 그린다 */
const STICKERS_PER_ROW = 4,
  STICKERS_PER_WIDE_ROW = 8;

interface StickerBookProps {
  games: readonly LobbyGame[];
}

/** 스티커북: 깬 게임이 스티커로 모인다. 누르면 다시 하러 들어간다. 몇 개를 깼는지 막대는 PLAY 의 목록 제목 옆에 있다 */
export default function StickerBook({ games }: StickerBookProps) {
  const t = useTranslations("refresh");
  const { done, total, takenToday } = useCleared(games);
  if (total === 0) return null;
  const left = total - done.length;
  const vacant = vacantIn(STICKERS_PER_ROW, done.length);
  const wideVacant = vacantIn(STICKERS_PER_WIDE_ROW, done.length);
  const blanks = Math.min(left, vacant);
  const wideBlanks = Math.min(left, wideVacant);
  return (
    <div className="play-panel flex flex-col gap-[16px] px-[16px] pt-[18px] pb-[20px] md:px-[28px] md:py-[26px]">
      <h2 className="play-title num m-0 flex items-center gap-[10px] text-[26px] leading-[1.1] tracking-[-0.03em] md:text-[34px]">
        <PlayIcon name="trophy" size={32} />
        {t("done")}
      </h2>
      <ul
        aria-label={t("done")}
        className="m-0 grid list-none grid-cols-4 gap-x-[8px] gap-y-[14px] p-0 md:grid-cols-8 md:gap-x-[14px]"
      >
        {done.map((game, index) => (
          <li key={game.event.eventId} className="min-w-0">
            <Sticker
              game={game}
              isTilted={index % 2 === 1}
              hasReward={takenToday !== null && !takenToday.has(game.event.eventId)}
            />
          </li>
        ))}
        {Array.from({ length: wideBlanks }, (_, index) => (
          <li
            key={index}
            aria-hidden="true"
            className={index < blanks ? "" : "hidden pc:list-item"}
          >
            <span className="flex aspect-square items-center justify-center rounded-full border-[3px] border-dashed border-ink/30 text-[24px] font-extrabold text-ink/30">
              ?
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface StickerProps {
  game: LobbyGame;
  isTilted: boolean;
  /** 오늘 첫 판 보상이 남았다 — 동전이 붙는다 */
  hasReward: boolean;
}

/** 스티커 하나: 둥근 그림, 이름, 내 기록 */
function Sticker({ game, isTilted, hasReward }: StickerProps) {
  const t = useTranslations("refresh");
  const { event, thumbnail } = game;
  const record = recordOf(event);
  return (
    <Link
      href={`${REFRESH_PATH}/${event.slug}`}
      className="group flex flex-col items-center gap-[5px] text-center text-ink no-underline"
    >
      <span className={`relative block w-full ${isTilted ? "rotate-[5deg]" : "-rotate-[5deg]"}`}>
        <span className="relative block aspect-square animate-[game-pop_0.45s_cubic-bezier(.3,1.6,.5,1)_both] overflow-hidden rounded-full border-[3px] border-ink bg-[#e8f8ff] outline-[4px] -outline-offset-[7px] outline-white">
          {thumbnail ? (
            <Image
              src={thumbnail}
              alt=""
              fill
              sizes="(min-width: 768px) 110px, 22vw"
              className={`object-cover group-hover:scale-[1.08] group-active:scale-[0.92] ${PRESS}`}
            />
          ) : null}
        </span>
        {hasReward ? (
          <span className="absolute -right-[2px] -bottom-[2px]">
            <span aria-hidden="true" className="play-coin" style={{ fontSize: 24 }} />
            <span className="sr-only">{t("gamesNote")}</span>
          </span>
        ) : null}
      </span>
      <span className="w-full truncate text-[12px] leading-[1.2] font-extrabold tracking-[-0.03em]">
        {event.card.title}
      </span>
      {record ? (
        <span className="num text-[12px] leading-none font-semibold text-grey">
          <span className="sr-only">BEST </span>
          {record}
        </span>
      ) : null}
    </Link>
  );
}

/* ─── 내부 ─────────────────────────── */

// 마지막 줄까지 채우려면 비는 자리 수(하나도 없으면 한 줄)
function vacantIn(perRow: number, count: number): number {
  const need = count / perRow,
    filled = Math.ceil(need),
    rows = Math.max(1, filled);
  return rows * perRow - count;
}
