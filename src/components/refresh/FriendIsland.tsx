"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { wearIsleMood } from "@/components/avatar/isle-mood";
import ShareIsle from "@/components/avatar/ShareIsle";
import { ISLAND_PATH, REFRESH_PATH } from "@/constants/site";
import { Link } from "@/i18n/navigation";
import { ApiClientError, isAuthRequired, isNotFound } from "@/lib/api/errors";
import { refreshApi } from "@/lib/api/refresh";
import { useAuth } from "@/lib/auth/auth-context";
import { loadAvatarManifest } from "@/lib/avatar/bundle";
import { readLook } from "@/lib/avatar/outfit";
import type { AvatarLook } from "@/lib/avatar/outfit";
import type { OpenRoom } from "@/lib/avatar/room";
import { addOwned, patchBalance } from "@/lib/refresh-state";
import type { DigResult, FriendIsle, MyLucky } from "@/types";

import PlayIcon from "./PlayIcon";
import PrizeReveal, { PrizeAmount, Ticket } from "./PrizeReveal";
import { formatRankValue } from "./rank-format";
import { TIER_COLORS } from "./tiers";

/** PC 화면의 섬 칸: 화면 높이만큼 크게 왼쪽에 선다(내 섬과 같다) */
const STAGE_PC = "pc:h-[calc(100dvh-var(--store-bar))] pc:border-r-[3px] pc:border-ink";
/** 보물이 묻힌 자리 */
const SPOTS = [0, 1, 2] as const;
/** 하루에 파는 섬의 수(서버의 DIGS_PER_DAY 와 같다) — 손님에게 알리는 말에만 쓴다 */
const DIGS = 3;

type IsleStatus = "loading" | "gone" | "failed";

interface FriendIslandProps {
  code: string;
}

/** 친구의 섬: 친구의 아바타가 자기 섬에서 춤추고, 아래에(PC 화면에서는 오른쪽에) 이번 주 기록과 보물 세 자리가 있다 */
export default function FriendIsland({ code }: FriendIslandProps) {
  const t = useTranslations("refresh.lucky");
  const [isle, setIsle] = useState<FriendIsle | null>(null);
  const [status, setStatus] = useState<IsleStatus>("loading");

  useEffect(() => {
    let cancelled = false;
    refreshApi
      .island(code)
      .then((found) => {
        if (!cancelled) setIsle(found);
      })
      .catch((err: unknown) => {
        const why = isNotFound(err) ? "gone" : "failed";
        if (!cancelled) setStatus(why);
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  const trouble = status === "gone" ? t("gone") : t("failed");
  return (
    <div className="pc:grid pc:grid-cols-[56%_44%]">
      {isle ? (
        <FriendStage isle={isle} />
      ) : (
        <div
          className={`flex h-[max(480px,70svh)] items-center justify-center bg-[var(--sky-low)] px-[24px] ${STAGE_PC}`}
        >
          {status === "loading" ? (
            <span
              role="status"
              aria-label={t("digTitle")}
              className="size-[90px] animate-pulse rounded-full bg-white/70 motion-reduce:animate-none"
            />
          ) : (
            <h1 role="alert" className="play-panel m-0 px-[24px] py-[20px] text-[17px] font-bold">
              {trouble}
            </h1>
          )}
        </div>
      )}
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-[32px] px-[16px] pt-[28px] pb-[64px] pc:justify-center pc:px-[28px] pc:pt-[96px] pc:pb-[40px]">
        {isle ? <Treasure code={code} /> : null}
        {isle && isle.records.length > 0 ? <Records records={isle.records} /> : null}
        <Link href={REFRESH_PATH} data-tone="sun" className="play-btn w-full">
          {t("myIsland")}
        </Link>
      </div>
    </div>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

/** 친구의 섬과 아바타(3D). 못 받아도 이름과 보물은 그대로 쓴다 */
function FriendStage({ isle }: { isle: FriendIsle }) {
  const locale = useLocale();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let room: OpenRoom | null = null;
    const visiting: AvatarLook = readLook(isle.look ?? {});
    const manifestJob = loadAvatarManifest();
    const roomJob = import("@/lib/avatar/room");
    const worldJob = import("@/lib/refresh-world/world");
    Promise.all([manifestJob, roomJob, worldJob])
      .then(([manifest, avatar, world]) => {
        if (cancelled) return;
        const options = { locale, locks: () => new Map(), set: world.myIsland, visiting };
        room = avatar.openAvatarRoom(canvas, manifest, options, {
          onNewcomer: () => {},
          onReady: () => {},
          onToggle: () => {},
          onTurn: () => {},
          onIsle: (mood) => wearIsleMood(canvas, mood),
          onFail: () => {},
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      room?.stop();
      wearIsleMood(canvas, null);
    };
  }, [isle, locale]);

  return (
    <div className={`relative h-[max(330px,78svh)] bg-[var(--sky-low)] ${STAGE_PC}`}>
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={isle.name}
          className="block h-full w-full cursor-grab active:cursor-grabbing"
          style={{ WebkitTouchCallout: "none" }}
        />
      </div>
      <h1 className="play-title pointer-events-none absolute inset-x-0 bottom-[20px] m-0 px-[16px] text-center text-[34px] leading-[1.1] break-keep md:text-[46px]">
        {isle.name}
      </h1>
    </div>
  );
}

/** 이번 주 기록 셋까지 — 누르면 그 게임으로 */
function Records({ records }: { records: FriendIsle["records"] }) {
  const t = useTranslations("refresh.lucky");
  return (
    <section className="play-panel px-[18px] py-[18px]">
      <h2 className="m-0 mb-[10px] flex items-center gap-[8px] text-[18px] font-extrabold">
        <PlayIcon name="trophy" size={26} />
        {t("records")}
      </h2>
      <ul className="m-0 flex list-none flex-col gap-[8px] p-0">
        {records.map((record) => (
          <li key={record.slug}>
            {/* 게임 주소는 언어 접두사가 없어 다국어 Link 를 쓰지 않는다 */}
            <a
              href={`${REFRESH_PATH}/${record.slug}`}
              className="flex min-h-[48px] items-center justify-between gap-[12px] rounded-[16px] border-[2.5px] border-ink px-[14px] text-[16px] font-bold text-ink no-underline"
            >
              {record.title}
              <span className="num shrink-0 text-[19px] font-extrabold">
                {formatRankValue(record.kind, record.value)}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 보물 세 자리: 하나만 판다. 파고 나면 나머지 둘에 무엇이 있었는지도 보인다 */
function Treasure({ code }: { code: string }) {
  const t = useTranslations("refresh.lucky");
  const { status, recheckSession } = useAuth();
  const [mine, setMine] = useState<MyLucky | null>(null);
  const [result, setResult] = useState<DigResult | null>(null);
  const [isShown, setIsShown] = useState(false);
  const boxRef = useRef<HTMLElement>(null);
  const [digging, setDigging] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // 들어오자마자 안다: 내 섬인지, 오늘 이미 판 섬인지, 삽이 남았는지
  const isMember = status === "authenticated";
  useEffect(() => {
    if (!isMember) return;
    let cancelled = false;
    const look = async () => {
      const now = await refreshApi.lucky();
      if (cancelled) return;
      setMine(now);
      // 오늘 판 섬은 다시 물어도 그때의 결과만 온다
      const before = now.dug.includes(code) ? await refreshApi.dig(code, 0) : null;
      if (!cancelled && before) setResult(before);
    };
    look().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isMember, code]);

  async function dig(spot: number) {
    if (digging !== null) return;
    setDigging(spot);
    setNote(null);
    try {
      const dug = await refreshApi.dig(code, spot);
      patchBalance(dug.mine.balance);
      if (dug.prize.kind === "item") addOwned([dug.prize.item]);
      setMine(dug.mine);
      setResult(dug);
      setIsShown(true);
    } catch (err) {
      if (isAuthRequired(err)) {
        void recheckSession();
        return;
      }
      const key = troubleOf(err),
        text = t(key);
      setNote(text);
    } finally {
      setDigging(null);
    }
  }

  const loginHref = { pathname: "/login", query: { next: `${ISLAND_PATH}/${code}` } } as const;
  const isGuest = status === "anonymous";
  const isOwn = mine?.island === code;
  const left = mine?.digsLeft;
  const isSpent = left === 0;
  const hint = isOwn ? t("mine") : digHint();
  const isShut = isGuest || isOwn || isSpent || result !== null;

  function closePrize() {
    setIsShown(false);
    // 누른 자리는 다 판 자리라 초점을 받지 못한다
    requestAnimationFrame(() => boxRef.current?.focus());
  }

  function digHint(): string {
    if (isSpent) return result ? t("digDone") : t("noMore");
    if (result) return t("digLeft", { n: left ?? 0 });
    return t("digHint", { n: left ?? DIGS });
  }

  return (
    <section
      ref={boxRef}
      tabIndex={-1}
      aria-label={t("digTitle")}
      className="play-panel flex flex-col items-center gap-[16px] px-[16px] pt-[20px] pb-[22px] text-center outline-none"
    >
      <h2 className="play-title m-0 text-[32px] leading-none tracking-[-0.03em]">
        {t("digTitle")}
      </h2>
      <div className="grid w-full grid-cols-3 gap-[12px]">
        {SPOTS.map((spot) => {
          const found = result?.spots[spot];
          const isMine = result?.spot === spot,
            order = spot + 1;
          return (
            <button
              key={spot}
              type="button"
              disabled={isShut || digging !== null}
              aria-label={t("spot", { n: order })}
              onClick={() => void dig(spot)}
              className={`relative flex aspect-square min-w-0 cursor-pointer items-end justify-center overflow-hidden rounded-[22px] border-[3px] border-ink p-0 text-ink shadow-[0_5px_0_var(--ink)] transition-transform duration-100 active:translate-y-[4px] disabled:cursor-default ${isShut && !isMine ? "opacity-55" : ""} ${digging === spot ? "motion-safe:animate-[game-shake_0.3s_ease-in-out_infinite]" : ""}`}
              style={{
                background: found
                  ? TIER_COLORS[found.tier]
                  : "linear-gradient(#bdeaff 55%,#c9ef6a 55%)",
              }}
            >
              {found ? <Found prize={found} /> : <Mound />}
            </button>
          );
        })}
      </div>
      <p role="status" className="m-0 text-[15px] leading-[1.4] font-semibold break-keep">
        {note ?? hint}
      </p>
      {isOwn ? <ShareIsle isCentered /> : null}
      {isGuest ? (
        <Link href={loginHref} className="play-btn w-full">
          {t("login")}
        </Link>
      ) : null}
      {result && isShown ? (
        <PrizeReveal isTreasure label={t("digTitle")} prize={result.prize} onClose={closePrize} />
      ) : null}
    </section>
  );
}

/** 파낸 자리: 나온 것을 짧게 */
function Found({ prize }: { prize: DigResult["prize"] }) {
  const isTicket = prize.kind === "ticket";
  return (
    <span className="num flex size-full flex-col items-center justify-center gap-[4px] text-[17px] font-extrabold">
      {isTicket ? (
        <Ticket size={46} />
      ) : (
        <span aria-hidden="true" className="play-coin" style={{ fontSize: 38 }} />
      )}
      {prize.kind === "item" ? <PlayIcon name="wear" size={30} /> : <PrizeAmount prize={prize} />}
    </span>
  );
}

/** 보물이 묻힌 흙더미: X 표가 꽂혀 있다 */
function Mound() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="size-full">
      <path
        d="M8 88c6-26 20-40 42-40s36 14 42 40c-24 6-60 6-84 0Z"
        fill="#c98d56"
        stroke="#08341e"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path d="m38 60 24 20M62 60 38 80" stroke="#ff5f7e" strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}

/* ─── 내부 ─────────────────────────── */

function troubleOf(err: unknown): "mine" | "noMore" | "gone" | "failed" {
  if (!(err instanceof ApiClientError)) return "failed";
  if (isNotFound(err)) return "gone";
  if (err.code === "ISLAND_IS_MINE") return "mine";
  if (err.code === "ISLAND_NO_MORE_DIG") return "noMore";
  return "failed";
}
