"use client";

import { useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";

import PhaseTag from "@/components/events/PhaseTag";
import { BOX_PICTURE } from "@/components/game/pictures";
import { REFRESH_PATH } from "@/constants/site";
import { formatDateKST } from "@/lib/format";
import { pickTodayGame } from "@/lib/next-game";
import { readClear } from "@/lib/play-record";
import type { EventSummary } from "@/types";

import PlayIcon from "./PlayIcon";
import { formatRankValue } from "./rank-format";
import { useRefresh } from "./useRefresh";

/** 로비의 게임 하나: 놀거리 기록과 그 게임의 목록 그림(없을 수 있다) */
export interface LobbyGame {
  event: EventSummary;
  thumbnail?: string;
}

interface GameLobbyProps {
  /** 목록의 차례대로 */
  games: readonly LobbyGame[];
  /** 오늘의 세 판이 위에 있다 — 따로 한 판을 권하지 않는다 */
  hasQuest?: boolean;
}

// 누르면 살짝 눌린다 — 손짓에 답하는 움직임이라 줄어든 움직임에서도 크기만 그대로 둔다
const PRESS = "transition-transform duration-200 ease-out motion-reduce:transition-none";

/**
 * refresh 의 게임 로비. 위에서부터: 오늘의 한 판(아직 안 깬 다음 게임 — 큰 칸, 첫 판 보상이 남았으면 선물 상자가 들썩인다) ·
 * 스티커북(몇 개 깼는지 막대, 깬 게임의 스티커와 기록 — 다음 줄까지 남은 자리는 빈 칸) · 아직 안 깬 게임(그림 칸).
 * 그림은 게임 세계의 원래 색 그대로 건다. 판·카드·단추는 refresh 만의 모양이다(globals.css 의 play-*).
 * 깬 기록은 이 기기에만 있어 서버가 그릴 때는 모두 '아직'이고, 화면이 뜬 뒤에 도장이 찍힌다
 */
export default function GameLobby({ games, hasQuest = false }: GameLobbyProps) {
  const { me } = useRefresh();
  const clearedKey = useSyncExternalStore(
    subscribe,
    () => clearedKeyOf(games),
    () => "",
  );
  const clearedIds = clearedKey === "" ? [] : clearedKey.split(",");
  // 다른 기기에서 오늘 깬 것은 서버가 안다 — 오늘의 세 판과 스티커 수가 어긋나지 않게 합친다
  const cleared = new Set([...clearedIds, ...(me?.clearedToday ?? [])]);
  const events = games.map((game) => game.event);
  const todayEvent = hasQuest ? undefined : pickTodayGame(events, cleared);
  const today = games.find((game) => game.event === todayEvent);
  const rest = games.filter((game) => game !== today);
  const fresh = rest.filter(({ event }) => event.phase !== "live" || !cleared.has(event.eventId));
  // 스티커에는 지금 열린 게임만 — 닫힌 게임이 섞이면 위의 '몇 개 중 몇 개'와 스티커 수가 어긋난다
  const done = games.filter(({ event }) => event.phase === "live" && cleared.has(event.eventId));
  const playable = games.filter(({ event }) => event.phase === "live" && event.play);
  const doneCount = playable.filter(({ event }) => cleared.has(event.eventId)).length;
  const takenToday = new Set(me?.clearedToday ?? []);
  return (
    <section className="flex flex-col gap-[24px] md:gap-[32px]">
      {today ? (
        <TodayGame
          game={today}
          hasCleared={cleared.has(today.event.eventId)}
          isTakenToday={takenToday.has(today.event.eventId)}
        />
      ) : null}
      {playable.length > 0 ? (
        <StickerBook
          done={done}
          doneCount={doneCount}
          total={playable.length}
          takenToday={me ? takenToday : null}
        />
      ) : null}
      {fresh.length > 0 ? (
        <ul className="m-0 grid list-none grid-cols-2 gap-x-[12px] gap-y-[18px] p-0 md:grid-cols-4 md:gap-x-[18px] md:gap-y-[26px]">
          {fresh.map((game) => (
            <li key={game.event.eventId}>
              <GameTile game={game} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface TodayGameProps {
  game: LobbyGame;
  /** 이 기기에서 깬 적이 있나(다 깬 사람에게는 가장 오래된 게임을 다시 권한다) */
  hasCleared: boolean;
  /** 오늘 첫 판 보상을 이미 받았나(회원만 — 서버가 안다) */
  isTakenToday: boolean;
}

/** 오늘의 한 판: 로비에서 가장 큰 칸. 그림 · 이름 · 한 줄 · 첫 판 보상(남았으면 선물 상자) · 들어가는 단추 */
function TodayGame({ game, hasCleared, isTakenToday }: TodayGameProps) {
  const t = useTranslations("refresh");
  const { event, thumbnail } = game;
  const record = hasCleared ? recordOf(event) : null;
  return (
    <Link
      href={`${REFRESH_PATH}/${event.slug}`}
      className="play-panel group block overflow-hidden md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-[#e8f8ff] max-md:border-b-[3px] max-md:border-ink md:aspect-square md:border-r-[3px] md:border-ink">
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

interface GameTileProps {
  game: LobbyGame;
}

/** 아직 안 깬 게임 한 칸: 원래 색의 그림 아래에 이름. 열려 있지 않은 게임에는 상태와 날짜가 붙는다 */
function GameTile({ game }: GameTileProps) {
  const t = useTranslations("refresh");
  const { event, thumbnail } = game;
  const { card, phase } = event;
  const startDate = formatDateKST(event.startAt);
  // 늘 열려 있는 게임은 적을 것이 없다. 기간이 있거나 아직 열리지 않았을 때만 날짜를 적는다
  const openLabel = phase === "upcoming" ? t("from", { date: startDate }) : null;
  const when = periodLabel(event.startAt, event.endAt) ?? openLabel;
  // 게임 페이지는 [locale] 밖이라 언어 접두사가 붙으면 안 되므로 next/link를 쓴다(AGENTS.md 예외)
  return (
    <Link href={`${REFRESH_PATH}/${event.slug}`} className="play-card group">
      <div className="relative aspect-square w-full shrink-0 overflow-hidden border-b-[3px] border-ink bg-[#e8f8ff]">
        {thumbnail ? (
          <Image
            src={thumbnail}
            alt=""
            fill
            sizes="(min-width: 1024px) 17vw, (min-width: 768px) 25vw, 50vw"
            className={`object-cover group-hover:scale-[1.04] group-active:scale-[0.95] ${PRESS} ${phase === "ended" ? "opacity-50" : ""}`}
          />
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
        {when ? <p className="num m-0 text-[12px] tracking-[-0.02em] text-grey">{when}</p> : null}
      </div>
    </Link>
  );
}

interface StickerBookProps {
  /** 깬 게임 */
  done: readonly LobbyGame[];
  doneCount: number;
  total: number;
  /** 오늘 보상을 받은 게임. 손님은 알 수 없어 null */
  takenToday: ReadonlySet<string> | null;
}

/** 한 줄의 스티커 수(폰) — 빈 자리는 이 줄을 채울 만큼만 그린다 */
const STICKERS_PER_ROW = 4;

/** 스티커북: 깬 게임이 스티커로 모인다. 누르면 다시 하러 들어간다 */
function StickerBook({ done, doneCount, total, takenToday }: StickerBookProps) {
  const t = useTranslations("refresh");
  const percent = (doneCount / total) * 100;
  const need = done.length / STICKERS_PER_ROW,
    filled = Math.ceil(need),
    rows = Math.max(1, filled);
  const left = total - doneCount;
  const vacant = rows * STICKERS_PER_ROW - done.length;
  const blanks = Math.min(left, vacant);
  return (
    <div className="play-panel flex flex-col gap-[16px] px-[16px] pt-[18px] pb-[20px] md:px-[28px] md:py-[26px]">
      <h2 className="play-title num m-0 flex items-center gap-[10px] text-[26px] leading-[1.1] tracking-[-0.03em] md:text-[34px]">
        <PlayIcon name="trophy" size={32} />
        {t("progress", { total, done: doneCount })}
      </h2>
      {/* 깬 만큼 차오르는 막대 — 숫자는 제목이 이미 말한다 */}
      <span
        aria-hidden="true"
        className="block h-[24px] overflow-hidden rounded-full border-[3px] border-ink bg-white"
      >
        <span
          className="block h-full rounded-full bg-[linear-gradient(#eaff9c,#caf15e_45%,#8fce1e)] transition-[width] duration-700 ease-out motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </span>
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
        {Array.from({ length: blanks }, (_, index) => (
          <li key={index} aria-hidden="true">
            <span className="flex aspect-square items-center justify-center rounded-full border-[3px] border-dashed border-ink/30 text-[24px] font-extrabold text-ink/30">
              ?
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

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

// 이 기기에서 깬 게임의 id 를 한 줄로(바뀔 때만 다른 값이 되게 — useSyncExternalStore 가 견준다)
function clearedKeyOf(games: readonly LobbyGame[]): string {
  const cleared = games.filter(({ event }) => readClear(event.eventId) !== null);
  return cleared.map(({ event }) => event.eventId).join(",");
}

// 그 게임의 내 최고 기록을 읽는 글로. 점수로 겨루는 게임은 점수, 나머지는 걸린 시간. 기록이 없으면 null
function recordOf(event: EventSummary): string | null {
  const clear = readClear(event.eventId);
  if (!clear) return null;
  if (event.play?.rank === "score" && clear.bestScore !== undefined) {
    return formatRankValue("score", clear.bestScore);
  }
  return clear.bestSeconds === undefined ? null : formatRankValue("seconds", clear.bestSeconds);
}

/** 기간이 있는 놀거리의 "시작 – 끝". 끝이 없으면(늘 열려 있는 게임) null */
function periodLabel(startAt: number, endAt: number | undefined): string | null {
  if (endAt === undefined) return null;
  return `${formatDateKST(startAt)} – ${formatDateKST(endAt)}`;
}

// 깨고 돌아왔을 때 따라간다: 다른 탭에서 깼으면 저장소가 바뀌고(storage), 뒤로가기로 되살아난 화면은 다시 그리지 않으므로 그때 다시 읽는다(pageshow)
function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener("pageshow", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("pageshow", onChange);
  };
}
