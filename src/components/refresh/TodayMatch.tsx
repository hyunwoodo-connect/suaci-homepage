"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";

import Lineup from "@/components/avatar/Lineup";
import { REFRESH_PATH } from "@/constants/site";
import { togetherApi } from "@/lib/api/together";
import { useAuth } from "@/lib/auth/auth-context";
import type { LineupSpot, LineupView } from "@/lib/avatar/lineup";
import { gapBetween } from "@/lib/compete";
import type { Champion, MyRank, Today } from "@/types";

import type { LobbyGame } from "./GameLobby";
import PlayIcon from "./PlayIcon";
import { formatRankValue } from "./rank-format";
import { onReturn } from "./useLucky";

/** 단의 높이(m)와 색: 금·은·동 */
const PODIUMS = [
  { rank: 2, height: 0.5, color: "#a9b8c6" },
  { rank: 1, height: 0.78, color: "#f5b800" },
  { rank: 3, height: 0.3, color: "#cf7a3c" },
] as const;
/** 한 사람이 서는 폭(m) — 아래 이름 칸과 같은 나눔이라 이름이 제 사람 밑에 온다 */
const SEAT = 1.08;
const FLOOR = -0.06;
const MINUTE_MS = 60_000,
  LOOK_MS = MINUTE_MS / 2;

interface TodayMatchProps {
  /** 서버가 그릴 때의 오늘의 한 판 — 화면이 뜨면 새로 받는다 */
  today: Today;
  games: readonly LobbyGame[];
}

/**
 * 오늘의 한 판: 모두가 같은 게임 하나로 겨룬다. 1~3등의 아바타가 시상대에 서고, 어제의 1등은 왕관을 쓰고 옆에 선다.
 * 그 아래 오늘의 게임과 남은 시간, 회원이면 내 등수와 바로 위 사람. 아직 아무도 안 깼으면 빈 시상대다
 */
export default function TodayMatch({ today: drawn, games }: TodayMatchProps) {
  const t = useTranslations("refresh.match");
  const { status } = useAuth();
  const [fresh, setFresh] = useState<Today | null>(null);
  // 어느 날의 자리인지 함께 든다 — 날이 바뀌면 어제의 자리를 오늘 것처럼 보이지 않는다
  const [mine, setMine] = useState<{ kstDay: string; rank: MyRank } | null>(null);
  const today = fresh ?? drawn;
  const { game, rows, champion, kstDay, endsAt } = today;
  const slug = game?.slug;
  const isMember = status === "authenticated";
  const left = useTimeLeft(endsAt);
  const isOver = left === "";

  // 게임을 깨고 돌아오거나 날이 바뀌면 다시 받는다
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      if (document.hidden) return;
      togetherApi
        .today()
        .then((next) => {
          if (!cancelled) setFresh(next);
        })
        .catch(() => {});
    };
    load();
    const stop = onReturn(load);
    return () => {
      cancelled = true;
      stop();
    };
  }, [isOver]);

  useEffect(() => {
    if (!isMember || !slug) return;
    let cancelled = false;
    togetherApi
      .myToday(slug, kstDay)
      .then((got) => {
        if (!cancelled) setMine({ kstDay, rank: got });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // fresh 가 바뀌면(돌아왔다) 내 자리도 다시 묻는다
  }, [isMember, slug, kstDay, fresh]);

  // 새로 받아도 선 사람이 그대로면 3D 를 다시 세우지 않는다
  const standKey = JSON.stringify([
    rows.slice(0, 3).map(lookOf),
    champion ? lookOf(champion) : null,
  ]);
  const spots = useMemo(() => spotsOf(standKey), [standKey]);
  const seats = champion ? 4 : 3;
  const view: LineupView = { width: seats * SEAT, bottom: FLOOR };

  // 아직 아무도 없으면 시상대만큼만 — 사람이 설 자리를 비워 두면 화면이 휑하다
  const alone = rows.length > 0 ? "aspect-[3.24/2.75]" : "aspect-[3.24/1.1]",
    ratio = champion ? "aspect-[4.32/2.75]" : alone;

  if (!game) return null;
  const listed = games.find(({ event }) => event.eventId === game.eventId);
  const title = listed?.event.card.title ?? game.title;
  const kind = game.rank;
  return (
    <section aria-label={t("label")} className="flex flex-col">
      <Lineup spots={spots} view={view} className={`mx-auto w-full max-w-[640px] ${ratio}`} />
      {/* 이름과 기록은 제 사람 바로 아래. 읽는 차례는 1등부터 */}
      <ol
        className="m-0 mx-auto grid w-full max-w-[640px] list-none p-0"
        style={{ gridTemplateColumns: `repeat(${seats}, minmax(0, 1fr))` }}
      >
        {[1, 2, 3].map((rank) => {
          const row = rows.find((one) => one.rank === rank);
          const column = PODIUMS.findIndex((podium) => podium.rank === rank) + 1;
          const value = row ? formatRankValue(kind, row.value) : null;
          return (
            <li key={rank} className="min-w-0" style={{ gridColumn: column, gridRow: 1 }}>
              <Seat name={row?.name ?? t("vacant")} value={value} isVacant={!row} />
            </li>
          );
        })}
        {champion ? (
          <li className="min-w-0" style={{ gridColumn: 4, gridRow: 1 }}>
            <Crowned champion={champion} />
          </li>
        ) : null}
      </ol>
      <div className="play-panel mt-[16px] flex flex-col gap-[16px] p-[14px] md:p-[22px]">
        <div className="flex items-center gap-[14px] md:gap-[24px]">
          <span className="relative size-[104px] shrink-0 overflow-hidden rounded-[20px] border-[3px] border-ink bg-[#e8f8ff] md:size-[168px]">
            {listed?.thumbnail ? (
              <Image
                src={listed.thumbnail}
                alt=""
                fill
                sizes="(min-width: 768px) 168px, 104px"
                className="object-cover"
              />
            ) : null}
          </span>
          <div className="flex min-w-0 flex-1 flex-col items-start gap-[8px]">
            <span className="flex flex-wrap items-center gap-[8px]">
              <span className="text-[14px] leading-none font-extrabold">{t("title")}</span>
              {left ? <span className="play-tag num">{t("ends", { time: left })}</span> : null}
            </span>
            <h2 className="m-0 text-[28px] leading-[1.05] font-extrabold tracking-[-0.04em] break-keep md:text-[46px]">
              {title}
            </h2>
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="m-0 text-center text-[16px] leading-[1.35] font-semibold">{t("empty")}</p>
        ) : null}
        {isMember && mine?.kstDay === kstDay ? <MyPlace mine={mine.rank} /> : null}
        <Link href={`${REFRESH_PATH}/${game.slug}`} className="play-btn w-full">
          {t("play")}
        </Link>
      </div>
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface SeatProps {
  name: string;
  value: string | null;
  isVacant: boolean;
}

/** 시상대 한 자리의 이름과 기록 */
function Seat({ name, value, isVacant }: SeatProps) {
  return (
    <span
      className={`num flex flex-col items-center gap-[3px] px-[3px] pt-[8px] text-center ${isVacant ? "opacity-60" : ""}`}
    >
      <span className="line-clamp-2 w-full text-[14px] leading-[1.15] font-extrabold break-words md:text-[18px]">
        {name}
      </span>
      {value ? <span className="text-[14px] font-semibold md:text-[17px]">{value}</span> : null}
    </span>
  );
}

/** 어제의 1등 — 오늘 하루 왕관을 쓴다 */
function Crowned({ champion }: { champion: Champion }) {
  const t = useTranslations("refresh.match");
  return (
    <span className="flex flex-col items-center gap-[3px] px-[3px] pt-[8px] text-center">
      <span className="line-clamp-2 w-full text-[14px] leading-[1.15] font-extrabold break-words md:text-[18px]">
        {champion.name}
      </span>
      <span className="text-[13px] leading-[1.2] font-semibold break-keep md:text-[16px]">
        {t("yesterday")}
      </span>
    </span>
  );
}

/** 오늘 내 자리: 등수와 기록, 바로 위 사람까지 남은 차이. 오늘 깬 적이 없으면 없다 */
function MyPlace({ mine }: { mine: MyRank }) {
  const t = useTranslations("refresh.match");
  const { kind, value, rank, above, isHidden } = mine;
  if (kind === "none" || value === undefined || isHidden) return null;
  const record = formatRankValue(kind, value);
  const chaseKey = kind === "seconds" ? "rankSeconds" : "rankScore";
  const gap = above ? gapBetween(kind, value, above.value) : 0;
  return (
    <p className="num m-0 flex flex-wrap items-center gap-x-[12px] gap-y-[4px] rounded-[16px] bg-ink px-[16px] py-[12px] text-paper">
      <span className="text-[24px] leading-none font-black">
        {rank === undefined ? t("beyond") : `#${rank}`}
      </span>
      <span className="text-[16px] font-bold">
        {t("me")} {record}
      </span>
      {above ? (
        <span className="ml-auto text-[14px] font-semibold">
          {t(chaseKey, { name: above.name, gap })}
        </span>
      ) : null}
      {rank === 1 ? (
        <span className="ml-auto">
          <PlayIcon name="trophy" size={24} />
        </span>
      ) : null}
    </p>
  );
}

/* ─── 내부 ─────────────────────────── */

// 차림을 안 남긴 사람은 처음 차림으로 선다
function lookOf({ look }: { look?: object }): object {
  return look ?? {};
}

// 시상대 셋과 그 옆의 어제 1등
function spotsOf(standKey: string): LineupSpot[] {
  const [looks, crowned] = JSON.parse(standKey) as [object[], object | null];
  const seats = crowned ? 4 : 3;
  const first = (-(seats - 1) / 2) * SEAT;
  const spots: LineupSpot[] = PODIUMS.map((podium, index) => ({
    x: first + index * SEAT,
    mood: podium.rank === 1 ? "cheer" : "dance",
    podium,
    look: looks[podium.rank - 1],
  }));
  if (crowned) spots.push({ x: -first, mood: "dance", isCrowned: true, look: crowned });
  return spots;
}

// 오늘이 끝날 때까지 남은 시간(7:05 = 7시간 5분). 서버가 그릴 때는 모른다(null), 지났으면 빈 글
function useTimeLeft(endsAt: number): string | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const look = () => {
      const at = Date.now();
      setNow(at);
    };
    const first = requestAnimationFrame(look);
    const timer = setInterval(look, LOOK_MS);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(timer);
    };
  }, []);
  if (now === null) return null;
  const rest = endsAt - now;
  if (rest <= 0) return "";
  const exact = rest / MINUTE_MS,
    minutes = Math.ceil(exact),
    spare = minutes % 60,
    hours = (minutes - spare) / 60;
  return `${hours}:${String(spare).padStart(2, "0")}`;
}
