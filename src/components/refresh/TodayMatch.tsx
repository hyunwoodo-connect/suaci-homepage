"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";

import Lineup from "@/components/avatar/Lineup";
import { REFRESH_PATH } from "@/constants/site";
import { Link as LocaleLink } from "@/i18n/navigation";
import { togetherApi } from "@/lib/api/together";
import { useAuth } from "@/lib/auth/auth-context";
import type { LineupSpot, LineupView } from "@/lib/avatar/lineup";
import { gapBetween } from "@/lib/compete";
import type { Champion, MyRank, Today } from "@/types";

import { isClearedOn, useDeviceClears } from "./device-clears";
import type { LobbyGame } from "./GameLobby";
import PlayIcon from "./PlayIcon";
import Podium from "./Podium";
import { formatRankValue } from "./rank-format";
import { loginHref } from "./tabs";
import TimeLeft from "./TimeLeft";

/** 어제의 1등 칸에 담을 폭(m) — 왕관까지 들어온다 */
const CHAMPION_VIEW: LineupView = { width: 1.9, bottom: -0.08 };
const LOGIN_HREF = loginHref("match");

interface TodayMatchProps {
  today: Today;
  games: readonly LobbyGame[];
  /** 게임의 기록 이름 → 이 언어의 이름(어제의 게임을 적을 때) */
  gameNames?: Readonly<Record<string, string>>;
}

/**
 * MATCH 탭. 모두가 오늘의 같은 게임 하나로 겨룬다: 오늘의 게임과 남은 시간 → 무엇을 겨루는지 한 줄 → 시상대 → 내 자리 → 어제의 1등.
 * 오늘 열린 게임이 없으면 아무것도 그리지 않는다
 */
export default function TodayMatch({ today, games, gameNames = {} }: TodayMatchProps) {
  const t = useTranslations("refresh.match");
  const { game, rows, champion, kstDay, endsAt } = today;
  if (!game) return null;
  const listed = games.find(({ event }) => event.eventId === game.eventId);
  const href = `${REFRESH_PATH}/${game.slug}`;
  const yesterdayGame = champion ? (gameNames[champion.title] ?? champion.title) : "";
  return (
    <section
      aria-label={t("label")}
      className="play-panel grid gap-x-[36px] gap-y-[10px] px-[14px] pt-[14px] pb-[16px] md:grid-cols-2 split:grid-cols-1! split:grid-rows-none! roomy:grid-cols-[minmax(0,1fr)_500px] md:grid-rows-[auto_auto_auto_auto_auto_1fr] md:gap-y-[16px] md:px-[26px] md:pt-[22px] md:pb-[26px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-[10px] gap-y-[6px]">
        <h2 className="m-0 text-[21px] leading-none font-extrabold tracking-[-0.04em] md:text-[32px]">
          {t("title")}
        </h2>
        <span className="text-[12px] leading-none font-extrabold md:text-[15px]">
          <TimeLeft endsAt={endsAt} />
        </span>
      </div>
      <div className="flex items-center gap-[12px] md:gap-[20px]">
        <span className="relative size-[88px] shrink-0 overflow-hidden rounded-[18px] border-[3px] border-ink bg-[#e8f8ff] md:size-[132px]">
          {listed?.thumbnail ? (
            <Image
              src={listed.thumbnail}
              alt=""
              fill
              sizes="(min-width: 768px) 132px, 88px"
              className="object-cover"
            />
          ) : null}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-[8px] md:gap-[16px]">
          <h3 className="m-0 truncate text-[20px] leading-[1.15] font-extrabold tracking-[-0.04em] md:text-[32px]">
            {listed?.event.card.title ?? game.title}
          </h3>
          <Link href={href} className="play-btn min-h-[50px]! w-full md:min-h-[60px]!">
            {t("play")}
          </Link>
        </div>
      </div>
      <p className="m-0 text-[13px] leading-[1.35] font-semibold break-keep md:text-[17px]">
        {t("how")}
      </p>
      <div className="md:col-start-2 md:row-span-6 md:row-start-1 split:col-start-1! split:row-auto! split:mx-auto split:w-full split:max-w-[600px] min-[1700px]:max-w-[720px]!">
        <Podium rows={rows} kind={game.rank} />
      </div>
      <MyPlace today={today} href={href} key={kstDay} />
      {champion ? <Yesterday champion={champion} title={yesterdayGame} /> : null}
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface MyPlaceProps {
  today: Today;
  /** 오늘의 게임으로 가는 길 */
  href: string;
}

/**
 * 오늘 내 자리. 회원은 등수·기록·바로 위 사람과의 차이, 아직 기록이 없으면 NO RECORD 와 들어가는 단추.
 * 손님은 오늘 이 게임을 깼을 때만 로그인을 권한다 — 손님 때의 기록은 순위로 옮겨지지 않아, 로그인하고 깨야 오른다고 적는다
 */
function MyPlace({ today, href }: MyPlaceProps) {
  const t = useTranslations("refresh.match");
  const { status } = useAuth();
  const mine = useMyPlace(today);
  const { game, kstDay } = today;
  const hasCleared = useDeviceClears(
    () => game !== undefined && isClearedOn(game.eventId, kstDay),
    false,
  );
  if (status === "anonymous" && hasCleared) {
    return (
      <div className="flex items-center justify-between gap-[12px]">
        <p className="m-0 min-w-0 text-[14px] leading-[1.35] font-semibold break-keep md:text-[16px]">
          {t("guest")}
        </p>
        <LocaleLink href={LOGIN_HREF} data-size="sm" data-tone="sun" className="play-btn">
          {t("login")}
        </LocaleLink>
      </div>
    );
  }
  if (!mine || mine.isHidden) return null;
  const { kind, value, rank, above } = mine;
  if (kind === "none" || value === undefined) {
    return (
      <div className="flex items-center justify-between gap-[12px] rounded-[18px] bg-ink py-[8px] pr-[10px] pl-[16px] text-paper">
        <p className="m-0 text-[16px] leading-none font-extrabold">
          {t("me")} <span className="ml-[6px] font-semibold">{t("noRecord")}</span>
        </p>
        <Link href={href} data-size="sm" className="play-btn">
          {t("play")}
        </Link>
      </div>
    );
  }
  const record = formatRankValue(kind, value);
  const chaseKey = kind === "seconds" ? "rankSeconds" : "rankScore";
  const gap = above ? gapBetween(kind, value, above.value) : 0;
  return (
    <p className="num m-0 flex flex-wrap items-center gap-x-[12px] gap-y-[4px] rounded-[18px] bg-ink px-[16px] py-[12px] text-paper">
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
          <PlayIcon name="crown" size={24} />
        </span>
      ) : null}
    </p>
  );
}

interface YesterdayProps {
  champion: Champion;
  /** 어제의 한 판 이름(이 언어로) */
  title: string;
}

/** 어제의 1등 — 오늘 하루 왕관을 쓴다 */
function Yesterday({ champion, title }: YesterdayProps) {
  const t = useTranslations("refresh.match");
  const lookKey = JSON.stringify(champion.look ?? {});
  const spots = useMemo(() => crowned(lookKey), [lookKey]);
  return (
    <div className="flex items-center gap-[14px] border-t-[3px] border-dashed border-ink/25 pt-[12px]">
      <span className="relative h-[108px] w-[92px] shrink-0 overflow-hidden rounded-[18px] border-[3px] border-ink bg-[#fff2a0]">
        <Lineup spots={spots} view={CHAMPION_VIEW} className="absolute inset-0" />
      </span>
      <p className="num m-0 flex min-w-0 flex-col gap-[5px]">
        <span className="text-[13px] leading-none font-extrabold">{t("yesterday")}</span>
        <span className="truncate text-[20px] leading-[1.15] font-extrabold tracking-[-0.03em]">
          {champion.name}
        </span>
        <span className="text-[14px] leading-[1.3] font-semibold">
          {title} · {formatRankValue(champion.kind, champion.value)}
        </span>
      </p>
    </div>
  );
}

/* ─── 내부 ─────────────────────────── */

// 회원의 오늘 자리. 오늘의 한 판을 새로 받을 때마다(돌아왔다) 다시 묻는다. 손님이거나 아직 모르면 null
function useMyPlace(today: Today): MyRank | null {
  const { status } = useAuth();
  const [mine, setMine] = useState<MyRank | null>(null);
  const isMember = status === "authenticated";
  useEffect(() => {
    const { game, kstDay } = today;
    if (!isMember || !game) return;
    let cancelled = false;
    togetherApi
      .myToday(game.slug, kstDay)
      .then((got) => {
        if (!cancelled) setMine(got);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isMember, today]);
  return isMember ? mine : null;
}

function crowned(lookKey: string): readonly LineupSpot[] {
  const look = JSON.parse(lookKey) as object;
  return [{ x: 0, mood: "dance", isCrowned: true, look }];
}
