"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { BOX_PICTURE } from "@/components/game/pictures";
import { REFRESH_PATH } from "@/constants/site";
import { readClear } from "@/lib/play-record";
import type { LuckyBoard, LuckyPrize } from "@/types";

import type { LobbyGame } from "./GameLobby";
import PlayIcon from "./PlayIcon";
import PrizeReveal from "./PrizeReveal";
import { TIER_COLORS, TIER_NAMES } from "./tiers";
import type { LuckyControl } from "./useLucky";

interface DailyQuestProps {
  board: LuckyBoard;
  lucky: LuckyControl;
  /** 로비의 게임들 — 오늘의 세 판의 그림을 여기서 찾는다 */
  games: readonly LobbyGame[];
}

/**
 * 오늘의 세 판: 누구에게나 같은 게임 셋. 다 깨면 상자가 열린다 — 바로 열거나(STOP), 한 등급을 걸고 GO.
 * 상자를 연 날마다 도장이 하나, 다 모으면 다음 상자는 에픽부터다. 하루를 걸러도 도장은 그대로 있다
 */
export default function DailyQuest({ board, lucky, games }: DailyQuestProps) {
  const t = useTranslations("refresh.lucky");
  const { mine } = lucky;
  // 손님은 이 기기에서 오늘 깬 것으로 센다
  const localKey = useSyncExternalStore(
    subscribe,
    () => clearedToday(board),
    () => "",
  );
  // 회원은 서버의 것만 센다 — 같은 기기를 쓴 다른 사람의 기록이 섞이지 않게
  const ids = mine ? mine.cleared : localKey.split(",");
  const cleared = new Set(ids);
  const doneCount = board.quest.filter((game) => cleared.has(game.eventId)).length;
  const next = board.quest.find((game) => !cleared.has(game.eventId));
  const hasQuest = board.quest.length > 0;
  return (
    <section className="play-panel flex flex-col gap-[18px] px-[16px] pt-[18px] pb-[22px] md:px-[32px] md:py-[30px]">
      <h2 className="play-title num m-0 flex items-baseline justify-between text-[28px] leading-[1.1] tracking-[-0.03em] md:text-[40px]">
        {t("quest")}
        {hasQuest ? (
          <span>
            {doneCount}/{board.quest.length}
          </span>
        ) : null}
      </h2>
      <ol className="m-0 grid list-none grid-cols-3 gap-[10px] p-0 md:gap-[20px]">
        {board.quest.map((game) => {
          const picture = games.find(({ event }) => event.eventId === game.eventId)?.thumbnail;
          return (
            <li key={game.eventId} className="min-w-0">
              <QuestTile
                slug={game.slug}
                title={game.title}
                picture={picture}
                isDone={cleared.has(game.eventId)}
              />
            </li>
          );
        })}
      </ol>
      {next ? (
        <Link href={`${REFRESH_PATH}/${next.slug}`} className="play-btn w-full">
          {t("start")}
        </Link>
      ) : null}
      <Chest board={board} lucky={lucky} />
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface QuestTileProps {
  slug: string;
  title: string;
  picture?: string;
  isDone: boolean;
}

/** 오늘의 한 판. 깬 것에는 체크 도장이 찍힌다 */
function QuestTile({ slug, title, picture, isDone }: QuestTileProps) {
  const t = useTranslations("refresh.lucky");
  return (
    <Link
      href={`${REFRESH_PATH}/${slug}`}
      className="group flex flex-col gap-[7px] text-center text-ink no-underline"
    >
      <span className="relative block aspect-square overflow-hidden rounded-[20px] border-[3px] border-ink bg-[#e8f8ff] shadow-[0_5px_0_var(--ink)] transition-transform duration-100 group-active:translate-y-[4px]">
        {picture ? (
          <Image
            src={picture}
            alt=""
            fill
            sizes="(min-width: 768px) 300px, 30vw"
            className="object-cover"
          />
        ) : null}
        {isDone ? (
          <span className="absolute inset-0 flex items-center justify-center bg-paper/35">
            <span className="flex size-[56%] -rotate-[8deg] items-center justify-center rounded-full border-[4px] border-ink bg-paper motion-safe:animate-[game-pop_0.45s_cubic-bezier(.3,1.6,.5,1)_both]">
              <PlayIcon name="check" size={34} />
            </span>
            <span className="sr-only">{t("done")}</span>
          </span>
        ) : null}
      </span>
      <span className="line-clamp-2 text-[13px] leading-[1.25] font-extrabold tracking-[-0.03em] break-keep md:text-[17px]">
        {title}
      </span>
    </Link>
  );
}

interface ChestProps {
  board: LuckyBoard;
  lucky: LuckyControl;
}

/** 오늘의 상자: 등급색 받침 위에 놓이고, 준비되면 들썩인다. GO 는 확률을 적어 두고 부른다 */
function Chest({ board, lucky }: ChestProps) {
  const t = useTranslations("refresh.lucky");
  const [prize, setPrize] = useState<LuckyPrize | null>(null);
  const { mine, isGuest, isBusy, trouble } = lucky;
  const chest = mine?.chest;
  const isReady = chest?.state === "ready";
  const isOpen = chest?.state === "open";
  const tier = chest?.tier ?? "rare";
  const stamps = mine?.stamps ?? 0;

  async function open() {
    const drawn = await lucky.open();
    setPrize(drawn);
  }

  const lockedNote = isGuest ? t("guest") : t("locked");
  const boxMotion = isReady ? "motion-safe:animate-[game-shake_0.5s_ease-in-out_1s_infinite]" : "";
  return (
    <div className="flex flex-col gap-[14px] rounded-[24px] border-[3px] border-ink bg-[#fff8dc] px-[14px] py-[14px] md:px-[24px] md:py-[20px]">
      <div className="flex items-center gap-[14px]">
        <span
          // 등급이 바뀔 때마다 새로 튀어 오른다
          key={`${tier}-${chest?.goes ?? 0}`}
          className="flex size-[84px] shrink-0 items-center justify-center rounded-[22px] border-[3px] border-ink motion-safe:animate-[game-pop_0.45s_cubic-bezier(.3,1.6,.5,1)_both]"
          style={{ background: isReady || isOpen ? TIER_COLORS[tier] : "#fff" }}
        >
          <Image
            src={BOX_PICTURE}
            width={128}
            height={128}
            alt=""
            className={`size-[64px] ${boxMotion} ${isReady ? "" : "opacity-45 grayscale"}`}
          />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-[4px]" role="status">
          <span className="sr-only">{t("chest")}</span>
          {isReady || isOpen ? (
            <span className="text-[30px] leading-none font-black tracking-[-0.03em]">
              {TIER_NAMES[tier]}
            </span>
          ) : null}
          <span className="num text-[14px] leading-[1.35] font-semibold break-keep">
            {isReady && chest.canGo ? t("go", { up: board.goUp }) : null}
            {isReady || isOpen ? null : lockedNote}
          </span>
        </div>
        {isOpen ? <PlayIcon name="check" size={34} /> : null}
      </div>
      {isReady ? (
        <div className="flex gap-[12px]">
          {chest.canGo ? (
            <button
              type="button"
              data-tone="sun"
              className="play-btn min-w-0 flex-1"
              disabled={isBusy}
              onClick={() => void lucky.go()}
            >
              {t("goButton")}
            </button>
          ) : null}
          <button
            type="button"
            className="play-btn min-w-0 flex-1"
            disabled={isBusy}
            onClick={() => void open()}
          >
            {t("stop")}
          </button>
        </div>
      ) : null}
      {trouble ? (
        <p role="alert" className="m-0 text-center text-[14px] font-semibold">
          {t(trouble)}
        </p>
      ) : null}
      <div className="flex flex-col gap-[7px]">
        <ol
          aria-label={t("stamp", { n: stamps, total: board.stampsFull })}
          className="m-0 flex list-none justify-between p-0"
        >
          {Array.from({ length: board.stampsFull }, (_, index) => (
            <Stamp key={index} isOn={index < stamps} isLast={index === board.stampsFull - 1} />
          ))}
        </ol>
        <p className="num m-0 text-center text-[13px] font-semibold text-grey">
          {t("full", { total: board.stampsFull })}
        </p>
      </div>
      {prize ? <PrizeReveal prize={prize} onClose={() => setPrize(null)} /> : null}
    </div>
  );
}

interface StampProps {
  isOn: boolean;
  /** 마지막 칸 — 에픽 상자의 색 */
  isLast: boolean;
}

/** 도장 한 칸 */
function Stamp({ isOn, isLast }: StampProps) {
  const vacant = isLast ? TIER_COLORS.epic : "#fff";
  return (
    <li
      aria-hidden="true"
      className={`flex size-[36px] items-center justify-center rounded-full border-ink md:size-[48px] ${isOn ? "-rotate-[10deg] border-[3px]" : "border-[2.5px] border-dashed"}`}
      style={{ background: isOn ? "var(--paper)" : vacant }}
    >
      {isOn ? <PlayIcon name="check" size={20} /> : null}
    </li>
  );
}

/* ─── 내부 ─────────────────────────── */

// 이 기기에서 오늘(KST) 깬 오늘의 판을 한 줄로. 기록의 시각은 +09:00 로 적혀 있다
function clearedToday(board: LuckyBoard): string {
  const { kstDay } = board;
  const today = `${kstDay.slice(0, 4)}-${kstDay.slice(4, 6)}-${kstDay.slice(6)}`;
  const done = board.quest.filter(({ eventId }) => readClear(eventId)?.lastDtm.startsWith(today));
  return done.map(({ eventId }) => eventId).join(",");
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener("pageshow", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("pageshow", onChange);
  };
}
