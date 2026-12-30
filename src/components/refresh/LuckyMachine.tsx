"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { REFRESH_PATH } from "@/constants/site";
import type { LuckyBoard, LuckyPrize, LuckyTier } from "@/types";

import PrizeReveal, { Ticket } from "./PrizeReveal";
import { TIER_COLORS, TIER_NAMES } from "./tiers";
import type { LuckyControl } from "./useLucky";

const LOGIN_HREF = { pathname: "/login", query: { next: REFRESH_PATH } } as const;
const TIERS: readonly LuckyTier[] = ["legend", "epic", "rare", "points"];

/** 유리 안의 캡슐: 자리(%)와 등급 */
const BALLS: readonly (readonly [number, number, LuckyTier])[] = [
  [8, 58, "rare"],
  [27, 66, "points"],
  [47, 62, "epic"],
  [66, 66, "points"],
  [78, 50, "rare"],
  [17, 36, "points"],
  [38, 40, "legend"],
  [58, 38, "rare"],
];

interface LuckyMachineProps {
  board: LuckyBoard;
  lucky: LuckyControl;
}

/**
 * 캡슐 뽑기: 뽑기권이나 포인트로 돌린다. 적힌 확률은 서버가 뽑을 때 쓰는 값 그대로이고, 전설이 꼭 나올 때까지 남은 횟수도 늘 보인다
 */
export default function LuckyMachine({ board, lucky }: LuckyMachineProps) {
  const t = useTranslations("refresh.lucky");
  const [prize, setPrize] = useState<LuckyPrize | null>(null);
  const [round, setRound] = useState(0);
  const { mine, isGuest, isBusy, trouble, hasPending } = lucky;
  const hasTicket = (mine?.tickets ?? 0) > 0;
  const canPay = (mine?.balance ?? 0) >= board.cost;
  // 누르는 동안에도 부른 키를 들고 있다 — 답을 잃은 뒤에만 다시 받기로 보인다
  const canRetry = hasPending && !isBusy;
  const canDraw = hasTicket || canPay || hasPending;
  const isLost = !mine && trouble !== null;
  const short = mine && !canDraw ? board.cost - mine.balance : 0;

  async function draw() {
    if (isBusy) return;
    const pay = hasTicket ? "ticket" : "points";
    const drawn = await lucky.pull(pay);
    if (!drawn) return;
    setPrize(drawn);
    setRound((n) => n + 1);
  }

  const price = (
    <span className="num flex items-center gap-[4px]">
      {hasTicket ? (
        <Ticket />
      ) : (
        <span aria-hidden="true" className="play-coin" style={{ fontSize: 22 }} />
      )}
      <span className="sr-only">{hasTicket ? t("ticket") : "P"}</span>
      {hasTicket ? mine?.tickets : board.cost}
    </span>
  );
  const isMyTrouble = trouble !== null && trouble.at !== "chest";
  const message = isMyTrouble ? t(trouble.why) : null;
  const shortNote = short > 0 ? t("short", { more: short }) : null;
  const note = message ?? (isGuest ? t("guest") : shortNote);
  const pityLeft = mine?.untilLegend ?? board.pity;
  const filled = ((board.pity - pityLeft) / board.pity) * 100;
  return (
    <section
      id="capsule"
      className="play-panel grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-x-[18px] gap-y-[16px] px-[16px] pt-[20px] pb-[22px] md:gap-x-[40px] md:px-[36px] md:py-[32px]"
    >
      <Machine isTurning={isBusy} />
      <div className="flex min-w-0 flex-col gap-[14px]">
        <h2 className="play-title m-0 text-[26px] leading-[1.05] tracking-[-0.03em] md:text-[38px]">
          {t("machine")}
        </h2>
        <div className="flex flex-col gap-[6px]">
          <span
            aria-hidden="true"
            className="block h-[20px] overflow-hidden rounded-full border-[3px] border-ink bg-white"
          >
            <span className="play-legend block h-full" style={{ width: `${filled}%` }} />
          </span>
          <span className="num text-[14px] font-bold">{t("pity", { n: pityLeft })}</span>
        </div>
        {isGuest ? (
          <Link href={LOGIN_HREF} data-tone="sun" className="play-btn w-full">
            {t("login")}
          </Link>
        ) : isLost ? (
          <button
            type="button"
            className="play-btn w-full"
            data-tone="white"
            onClick={lucky.reload}
          >
            {t("retry")}
          </button>
        ) : (
          <button
            type="button"
            className="play-btn w-full"
            data-tone="sun"
            disabled={!mine || !canDraw}
            aria-disabled={isBusy}
            aria-busy={isBusy}
            onClick={() => void draw()}
          >
            {/* 답을 잃은 뽑기는 이미 냈다 — 값을 적지 않는다 */}
            {canRetry ? t("retry") : t("draw")}
            {canRetry ? null : price}
          </button>
        )}
      </div>
      <dl
        aria-label={t("odds")}
        className="num col-span-2 m-0 grid grid-cols-4 gap-[6px] text-center md:gap-[12px]"
      >
        {TIERS.map((tier) => (
          <div
            key={tier}
            className="flex flex-col gap-[3px] rounded-[14px] border-[2.5px] border-ink py-[7px]"
            style={{ background: TIER_COLORS[tier] }}
          >
            <dt className="text-[11px] leading-none font-extrabold">{TIER_NAMES[tier]}</dt>
            <dd className="m-0 text-[17px] leading-none font-extrabold">{board.odds[tier]}%</dd>
          </div>
        ))}
      </dl>
      {note ? (
        <p role="status" className="col-span-2 m-0 text-center text-[14px] font-semibold">
          {note}
        </p>
      ) : null}
      {prize ? (
        <PrizeReveal
          key={round}
          prize={prize}
          label={t("machine")}
          onAgain={canDraw ? () => void draw() : undefined}
          againPrice={canRetry ? undefined : price}
          problem={message}
          isBusy={isBusy}
          onClose={() => setPrize(null)}
        />
      ) : null}
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface MachineProps {
  /** 돌리는 중 */
  isTurning: boolean;
}

/** 캡슐 기계 그림: 유리 안에 등급색 캡슐이 쌓여 있고, 돌리는 동안 들썩인다 */
function Machine({ isTurning }: MachineProps) {
  return (
    <div aria-hidden="true" className="mx-auto flex w-full max-w-[230px] flex-col items-center">
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-full border-[4px] border-ink bg-[linear-gradient(#e8f8ff,#bfe9ff)] ${isTurning ? "motion-safe:animate-[game-shake_0.3s_ease-in-out_infinite]" : ""}`}
      >
        {BALLS.map(([x, y, tier]) => (
          <span
            key={`${x}-${y}`}
            className="absolute size-[25%] overflow-hidden rounded-full border-[2.5px] border-ink bg-white"
            style={{ left: `${x}%`, top: `${y}%` }}
          >
            <span
              className="absolute inset-x-0 top-0 h-1/2 border-b-[2.5px] border-ink"
              style={{ background: TIER_COLORS[tier] }}
            />
          </span>
        ))}
        <span className="absolute top-[12%] left-[18%] h-[12%] w-[28%] -rotate-[28deg] rounded-full bg-white/80" />
      </div>
      <div className="relative -mt-[10%] h-[clamp(52px,16vw,88px)] w-[82%] rounded-[16px_16px_22px_22px] border-[4px] border-ink bg-[linear-gradient(#ff9fc6,#ff5f9e)]">
        <span
          className={`absolute top-[14%] left-1/2 flex size-[46%] max-w-[44px] -translate-x-1/2 items-center justify-center rounded-full border-[3px] border-ink bg-white ${isTurning ? "motion-safe:animate-[game-spin_0.5s_linear_infinite]" : ""}`}
        >
          <span className="h-[7px] w-[80%] rounded-full bg-ink" />
        </span>
        <span className="absolute bottom-[10%] left-1/2 h-[18%] w-[44%] -translate-x-1/2 rounded-full bg-ink" />
      </div>
    </div>
  );
}
