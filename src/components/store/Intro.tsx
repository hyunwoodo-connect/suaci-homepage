"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import Image from "next/image";
import { useTranslations } from "next-intl";

import { PRODUCT_PHOTOS } from "@/constants/product";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";

/** 이 방문에서 인트로를 이미 지났는지 적어 두는 자리(탭을 닫으면 지워진다) */
const SEEN_KEY = "suaci.intro.seen";
/** 막이 걷히는 데 걸리는 시간(CSS `.store-intro` 의 늦춤 0.35s + 0.7s 보다 조금 길게) — 끝나면 치운다 */
const LEAVE_MS = 1150;
/** 네 칸: 왼쪽 위·오른쪽 위·왼쪽 아래·오른쪽 아래. 글자는 'ta ke sua ci.' */
const QUARTERS = [
  { text: "ta", box: "left-0 top-0", letter: "left-[0.4vw] top-[3.4vh] origin-top-left" },
  { text: "ke", box: "left-1/2 top-0", letter: "right-[1vw] top-[3.4vh] origin-top-right" },
  { text: "sua", box: "left-0 top-1/2", letter: "bottom-[5vh] left-[0.4vw] origin-bottom-left" },
  { text: "ci.", box: "left-1/2 top-1/2", letter: "bottom-[5vh] right-[1vw] origin-bottom-right" },
] as const;

/**
 * 인트로 — 홈을 처음 열면 사진 위에 네 칸의 막과 큰 'take suaci.' 가 덮는다. 포인터가 있는 칸만 걷히고,
 * 들어가면(누르기·enter·Esc) 막이 위로 걷히며 글자가 로고 자리로 줄어든다. 한 방문에 한 번만(`sessionStorage`).
 * 구매를 이어서 하러 돌아온 주소(?buy=1)에서는 가리지 않는다.
 */
export default function Intro() {
  const t = useTranslations("store.intro");
  const hasSeen = useSyncExternalStore(subscribeNothing, readSeen, readSeenOnServer);
  const [activeQuarter, setActiveQuarter] = useState<number | null>(null);
  const [phase, setPhase] = useState<"shown" | "leaving" | "gone">("shown");

  const enter = useCallback(() => {
    setPhase((current) => (current === "shown" ? "leaving" : current));
    rememberSeen();
  }, []);

  useEffect(() => {
    if (phase !== "leaving") return;
    const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setPhase("gone"), isStill ? 0 : LEAVE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const isCovering = !hasSeen && phase === "shown";
  useBodyScrollLock(isCovering);

  useEffect(() => {
    if (!isCovering) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") enter();
      // 누를 것은 enter 하나 — Tab 이 덮인 뒤 화면으로 나가지 않게 붙잡는다
      if (e.key === "Tab") e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enter, isCovering]);

  if (hasSeen && phase === "shown") return null;
  if (phase === "gone") return null;

  function trackQuarter(e: React.PointerEvent) {
    const column = e.clientX > window.innerWidth / 2 ? 1 : 0;
    const row = e.clientY > window.innerHeight / 2 ? 2 : 0;
    const quarter = column + row;
    setActiveQuarter(quarter);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("label")}
      data-out={phase === "leaving"}
      onPointerMove={trackQuarter}
      onPointerDown={trackQuarter}
      onPointerLeave={() => setActiveQuarter(null)}
      onClick={enter}
      className="store-intro fixed inset-0 z-30 cursor-pointer overflow-hidden bg-store-paper"
    >
      <Image
        src={PRODUCT_PHOTOS[0].src}
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover object-[50%_35%]"
      />
      {QUARTERS.map((quarter, i) => (
        <div
          key={quarter.text}
          data-on={activeQuarter === i}
          className={`store-intro__q ${quarter.box}`}
        />
      ))}
      {QUARTERS.map((quarter) => (
        <b key={quarter.text} aria-hidden="true" className={quarter.letter}>
          {quarter.text}
        </b>
      ))}
      <button
        type="button"
        autoFocus
        onClick={enter}
        className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+18px)] left-1/2 z-[2] flex min-h-[44px] -translate-x-1/2 cursor-pointer items-center bg-store-type px-[22px] text-[15px] font-semibold lowercase text-ink"
      >
        {t("enter")} ›
      </button>
    </div>
  );
}

/* ─── 내부 ─────────────────────────── */

// 값이 밖에서 바뀌는 일은 없다 — 처음 한 번 읽기만 한다
function subscribeNothing(): () => void {
  return () => undefined;
}

/** 이번 방문에서 이미 지났거나, 구매를 이어서 하러 돌아온 주소면 true(가리지 않는다) */
function readSeen(): boolean {
  if (new URLSearchParams(window.location.search).get("buy") === "1") return true;
  try {
    return sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {
    // 저장을 막아 둔 브라우저 — 기억하지 못할 뿐 보여 주는 것은 된다
    return false;
  }
}

// 서버는 방문 기록을 모른다 — 인트로가 있는 채로 그리고, 브라우저가 이어받을 때 맞춘다
function readSeenOnServer(): boolean {
  return false;
}

function rememberSeen(): void {
  try {
    sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    // 저장을 막아 둔 브라우저 — 다음에 또 보일 뿐이다
  }
}
