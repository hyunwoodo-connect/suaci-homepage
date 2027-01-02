"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { BOX_PICTURE } from "@/components/game/pictures";
import { REFRESH_PATH } from "@/constants/site";
import { pickTodayGame } from "@/lib/next-game";

import { recordOf } from "./device-clears";
import type { LobbyGame } from "./GameLobby";
import PlayIcon from "./PlayIcon";
import { useCleared } from "./useCleared";

// 누르면 살짝 눌린다 — 손짓에 답하는 움직임이라 줄어든 움직임에서도 크기만 그대로 둔다
const PRESS = "transition-transform duration-200 ease-out motion-reduce:transition-none";

interface TodayGameProps {
  games: readonly LobbyGame[];
}

/**
 * 오늘의 세 판을 받지 못한 날에 대신 권하는 한 판: 아직 안 깬 첫 게임(다 깼으면 깬 지 가장 오래된 게임).
 * 그림 · 이름 · 한 줄 · 첫 판 보상(남았으면 선물 상자) · 들어가는 단추
 */
export default function TodayGame({ games }: TodayGameProps) {
  const t = useTranslations("refresh");
  const { cleared, takenToday } = useCleared(games);
  const events = games.map((game) => game.event);
  const picked = pickTodayGame(events, cleared);
  const game = games.find((one) => one.event === picked);
  if (!game) return null;
  const { event, thumbnail } = game;
  const hasCleared = cleared.has(event.eventId);
  const isTakenToday = takenToday?.has(event.eventId) ?? false;
  const record = hasCleared ? recordOf(event) : null;
  return (
    <Link
      href={`${REFRESH_PATH}/${event.slug}`}
      className="play-panel group block overflow-hidden md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
    >
      <div className="relative aspect-[2/1] overflow-hidden bg-[#e8f8ff] max-md:border-b-[3px] max-md:border-ink md:aspect-[4/3] pc:aspect-auto pc:min-h-[320px] md:border-r-[3px] md:border-ink">
        {thumbnail ? (
          <Image
            src={thumbnail}
            alt=""
            fill
            sizes="(min-width: 768px) 25vw, 100vw"
            className={`object-cover group-hover:scale-[1.03] group-active:scale-[0.97] ${PRESS}`}
          />
        ) : null}
        <span className="play-tag absolute top-[14px] left-[14px] -rotate-[4deg]">
          {t("today.label")}
        </span>
      </div>
      <div className="flex flex-col justify-center gap-[16px] px-[20px] pt-[18px] pb-[24px] md:px-[28px] md:py-[28px]">
        <div className="flex flex-col gap-[6px]">
          <h2 className="m-0 text-[34px] leading-[1.05] font-extrabold tracking-[-0.04em] break-keep md:text-[44px]">
            {event.card.title}
          </h2>
          {event.card.summary ? (
            <p className="m-0 text-[16px] leading-[1.4] break-keep">{event.card.summary}</p>
          ) : null}
        </div>
        <div className="flex min-h-[52px] items-center gap-[12px]">
          {isTakenToday ? null : (
            // 들어올 때 한 번 들썩이고, 손이 닿으면 다시 들썩인다
            <span className="size-[52px] shrink-0 motion-safe:animate-[game-shake_0.4s_ease-in-out_0.7s_3] motion-safe:group-hover:animate-[game-shake_0.4s_ease-in-out_infinite]">
              <Image src={BOX_PICTURE} width={104} height={104} alt="" className="size-full" />
            </span>
          )}
          {isTakenToday ? (
            <span className="play-tag gap-[6px]">
              <PlayIcon name="check" size={16} />
              {t("rewardTaken")}
            </span>
          ) : (
            <>
              <span aria-hidden="true" className="text-[22px] font-extrabold">
                +
              </span>
              <span aria-hidden="true" className="play-coin" style={{ fontSize: 40 }} />
              <span className="sr-only">{t("gamesNote")}</span>
            </>
          )}
          {record ? (
            <span className="num ml-auto text-[16px] font-extrabold">
              {t("myBest", { value: record })}
            </span>
          ) : null}
        </div>
        <span className="play-btn w-full">{hasCleared ? t("today.again") : t("today.play")}</span>
      </div>
    </Link>
  );
}
