"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";

import BodyMark from "@/components/avatar/BodyMark";
import { usePrizePicture } from "@/components/game/usePrizePicture";
import { useSheet } from "@/hooks/useSheet";
import { closetLabels } from "@/lib/avatar/closet-labels";
import { RARITY_BACKDROP } from "@/lib/avatar/rarity";
import { isleOf, ownedOf, piecesOf } from "@/lib/avatar/sets";
import { currentLocks } from "@/lib/refresh-state";
import type { BoxPrize, LuckyPrize } from "@/types";

import { TIER_COLORS, TIER_NAMES, TIER_RARITY } from "./tiers";

/** 캡슐이 흔들리는 시간(ms) — 등급이 높을수록 오래 뜸을 들인다. 결과는 이미 정해져 있다 */
const SHAKE_MS: Readonly<Record<LuckyPrize["tier"], number>> = {
  points: 700,
  rare: 900,
  epic: 1300,
  legend: 1900,
};

interface PrizeRevealProps {
  prize: LuckyPrize;
  /** 창의 이름(읽어 주는 프로그램) */
  label: string;
  /** 한 번 더 돌릴 수 있으면 그 단추(없으면 그리지 않는다) */
  onAgain?: () => void;
  /** 한 번 더 돌리면 내는 것 */
  againPrice?: ReactNode;
  /** 한 번 더 돌리지 못한 까닭 */
  problem?: string | null;
  /** 다음 것을 뽑는 중 */
  isBusy?: boolean;
  /** 친구 섬에서 판 보물 — 등급이 있어도 원래 포인트가 나온다(다 모아서 바뀐 것이 아니다) */
  isTreasure?: boolean;
  onClose(): void;
}

/** 나온 것 보여 주기: 캡슐이 흔들리다 갈라지며 크게 뜬다. 옷이면 어느 섬의 몇 번째 조각인지도 */
export default function PrizeReveal({
  prize,
  label,
  onAgain,
  againPrice,
  problem,
  isBusy,
  isTreasure = false,
  onClose,
}: PrizeRevealProps) {
  const t = useTranslations("refresh.lucky");
  const locale = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const { close, panelRef } = useSheet(onClose);
  const item = prize.kind === "item" ? prize.item : null;
  const shown: BoxPrize = item ? { kind: "item", item } : { kind: "points", points: 0 };
  const picture = usePrizePicture(shown);
  useEffect(() => {
    const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = isStill ? 0 : SHAKE_MS[prize.tier];
    const timer = setTimeout(() => setIsOpen(true), wait);
    return () => clearTimeout(timer);
  }, [prize]);
  // 다음 것을 뽑는 동안 단추가 사라진다 — 초점이 창 밖으로 새지 않게 창이 받아 둔다
  useEffect(() => {
    if (isBusy) panelRef.current?.focus();
  }, [isBusy, panelRef]);
  const labels = closetLabels(locale);
  const isle = item ? isleOf(item) : null;
  const locks = currentLocks();
  const total = isle ? piecesOf(isle).length : 0;
  const got = isle ? ownedOf(isle, locks) : 0;
  // 그 등급의 옷을 다 가졌으면 포인트로 나온다
  const isRefund = !isTreasure && prize.kind === "points" && prize.tier !== "points";
  const isShown = isOpen && !isBusy;
  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      aria-busy={!isShown}
      tabIndex={-1}
      onClick={(e) => {
        // 빈 바탕: 흔들리는 동안에는 바로 열고, 열린 뒤에는 닫는다
        if (e.target !== e.currentTarget || isBusy) return;
        if (isOpen) close();
        else setIsOpen(true);
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-[22px] overflow-y-auto bg-[#08341ef2] px-[24px] py-[24px] outline-none [@media(max-height:480px)]:flex-row"
    >
      {isShown ? (
        <>
          <div className="pointer-events-none relative flex size-[min(64vw,40vh,280px)] shrink-0 items-center justify-center">
            <span
              aria-hidden="true"
              className={`absolute inset-[-34%] rounded-full opacity-70 blur-[2px] motion-safe:animate-[game-spin_14s_linear_infinite] ${prize.tier === "legend" ? "play-legend" : ""}`}
              style={prize.tier === "legend" ? undefined : { background: RAYS }}
            />
            <span
              className="relative flex size-full items-center justify-center overflow-hidden rounded-[36px] border-[4px] border-ink motion-safe:animate-[game-pop_0.5s_cubic-bezier(.3,1.6,.5,1)_both]"
              style={{ background: RARITY_BACKDROP[TIER_RARITY[prize.tier]] }}
            >
              <PrizePicture prize={prize} picture={picture} />
            </span>
            {item ? (
              <BodyMark item={item} className="absolute right-[-6px] bottom-[-6px] size-[64px]" />
            ) : null}
          </div>
          <div
            role="status"
            className="relative flex w-full max-w-[340px] flex-col items-center gap-[12px] text-center text-white"
          >
            <span className="play-tag text-ink" style={{ background: TIER_COLORS[prize.tier] }}>
              {TIER_NAMES[prize.tier]}
            </span>
            <p className="m-0 text-[30px] leading-[1.1] font-extrabold tracking-[-0.03em] break-keep">
              {item ? (labels.options[item] ?? item) : <PrizeAmount prize={prize} />}
            </p>
            {isRefund ? (
              <p className="m-0 text-[15px] font-bold text-paper">{t("allOwned")}</p>
            ) : null}
            {problem ? (
              <p role="alert" className="m-0 text-[15px] font-bold text-paper">
                {problem}
              </p>
            ) : null}
            {isle ? (
              <p className="num m-0 text-[17px] font-bold text-paper">
                {got === total
                  ? t("complete")
                  : t("setCount", { isle: labels.isles[isle], n: got, total })}
              </p>
            ) : null}
            <div className="mt-[6px] flex w-full gap-[12px] max-[359px]:flex-col">
              {onAgain ? (
                <button
                  type="button"
                  data-tone="sun"
                  className="play-btn min-w-0 flex-1"
                  onClick={onAgain}
                >
                  {t("again")}
                  {againPrice}
                </button>
              ) : null}
              <button type="button" className="play-btn min-w-0 flex-1" onClick={close}>
                {t("ok")}
              </button>
            </div>
          </div>
        </>
      ) : (
        // 다음 것을 기다리는 동안에는 등급을 비추지 않는다
        <Capsule tier={isBusy ? "points" : prize.tier} />
      )}
    </div>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

const RAYS = "repeating-conic-gradient(#ffffff38 0deg 14deg,transparent 14deg 28deg)";

interface PrizePictureProps {
  prize: LuckyPrize;
  picture: string | null;
}

/** 나온 것의 그림: 옷은 옷장 그림, 포인트는 동전, 뽑기권은 표 */
function PrizePicture({ prize, picture }: PrizePictureProps) {
  if (prize.kind === "points") {
    return <span aria-hidden="true" className="play-coin" style={{ fontSize: 120 }} />;
  }
  if (prize.kind === "ticket") return <Ticket size={130} />;
  if (!picture) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- 옷장 칸 그림은 아바타 에셋 CDN(버전마다 주소가 바뀐다)이라 next/image 최적화를 못 탄다
    <img
      src={picture}
      alt=""
      className="size-[84%] rounded-[20px] object-contain mix-blend-multiply"
    />
  );
}

/** 포인트나 뽑기권의 양 */
export function PrizeAmount({ prize }: { prize: LuckyPrize }) {
  const t = useTranslations("refresh.lucky");
  if (prize.kind === "points") return <>{t("points", { points: prize.points })}</>;
  if (prize.kind === "ticket") return <>{`${t("ticket")} ×${prize.tickets}`}</>;
  return null;
}

/** 뽑기권 그림 */
export function Ticket({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <path
        d="M3 9h26v5a2.500 2.500 0 0 0 0 5v5H3v-5a2.500 2.500 0 0 0 0-5V9Z"
        fill="#ffd84a"
        stroke="#08341e"
        strokeWidth="2.2"
        strokeLinejoin="round"
        transform="rotate(-10 16 16)"
      />
      <path
        d="m16 11.500 1.500 3 3.300.500-2.400 2.300.600 3.300-3-1.600-3 1.600.600-3.300-2.400-2.300 3.300-.500 1.500-3Z"
        fill="#fff"
        stroke="#08341e"
        strokeWidth="1.500"
        strokeLinejoin="round"
        transform="rotate(-10 16 16)"
      />
    </svg>
  );
}

/** 흔들리는 캡슐. 색으로 등급이 먼저 비친다 */
function Capsule({ tier }: { tier: LuckyPrize["tier"] }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none relative block size-[170px] overflow-hidden rounded-full border-[5px] border-ink bg-white shadow-[inset_0_-14px_0_#08341e1a] motion-safe:animate-[game-shake_0.32s_ease-in-out_infinite]"
    >
      <span
        className="absolute inset-x-0 top-0 h-1/2 border-b-[5px] border-ink"
        style={{ background: TIER_COLORS[tier] }}
      />
      <span className="absolute top-[16px] left-[30px] h-[22px] w-[44px] -rotate-[24deg] rounded-full bg-white/70" />
    </span>
  );
}
