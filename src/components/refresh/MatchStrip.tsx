"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";

import type { Today } from "@/types";

import type { LobbyGame } from "./GameLobby";
import PlayIcon from "./PlayIcon";
import { formatRankValue } from "./rank-format";
import TimeLeft from "./TimeLeft";

interface MatchStripProps {
  today: Today;
  games: readonly LobbyGame[];
  /** MATCH 탭을 연다 */
  onOpen(): void;
}

/** PLAY 맨 위의 오늘의 한 판 띠: 그림 · 남은 시간 · 지금 1등. 누르면 MATCH 탭 */
export default function MatchStrip({ today, games, onOpen }: MatchStripProps) {
  const t = useTranslations("refresh.match");
  const { game, rows, endsAt } = today;
  if (!game) return null;
  const listed = games.find(({ event }) => event.eventId === game.eventId);
  const top = rows.find((row) => row.rank === 1);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="play-card w-full cursor-pointer flex-row! items-center gap-[12px] p-[8px] text-left text-ink md:gap-[18px] md:p-[12px]"
    >
      <span className="relative size-[62px] shrink-0 overflow-hidden rounded-[16px] border-[3px] border-ink bg-[#e8f8ff] md:size-[84px]">
        {listed?.thumbnail ? (
          <Image src={listed.thumbnail} alt="" fill sizes="84px" className="object-cover" />
        ) : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[7px]">
        <span className="flex flex-wrap items-center gap-x-[10px] gap-y-[3px]">
          <span className="text-[17px] leading-none font-extrabold tracking-[-0.03em] md:text-[24px]">
            {t("title")}
          </span>
          <span className="text-[12px] leading-none font-semibold text-grey md:text-[15px]">
            <TimeLeft endsAt={endsAt} />
          </span>
        </span>
        <span className="num flex items-center gap-[6px] text-[14px] leading-[1.2] font-bold md:text-[17px]">
          <span className="shrink-0 [&_path]:fill-[#ffd84a]">
            <PlayIcon name="crown" size={20} />
          </span>
          {top ? (
            <>
              <span className="sr-only">1ST</span>
              <span className="min-w-0 truncate">{top.name}</span>
              <span className="shrink-0">{formatRankValue(game.rank, top.value)}</span>
            </>
          ) : (
            t("empty")
          )}
        </span>
      </span>
      <PlayIcon name="next" size={26} />
    </button>
  );
}
