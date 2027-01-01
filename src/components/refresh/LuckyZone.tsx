"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { refreshApi } from "@/lib/api/refresh";
import type { LuckyBoard } from "@/types";

import DailyQuest from "./DailyQuest";
import type { LobbyGame } from "./GameLobby";
import LuckyMachine from "./LuckyMachine";
import { onReturn, useLucky } from "./useLucky";

const KST_AHEAD_MS = 9 * 60 * 60 * 1000;

interface LuckyZoneProps {
  /** 서버가 그릴 때의 오늘 — 날이 바뀌었으면 여기서 새로 받는다 */
  board: LuckyBoard;
  games: readonly LobbyGame[];
  /** 두 칸 사이에 놓일 것(게임 목록) */
  children?: ReactNode;
}

/** 운 놀이 두 칸: 오늘의 세 판과 상자, 캡슐 뽑기. 포인트와 뽑기권이 두 칸을 오가서 내 것을 같이 본다 */
export default function LuckyZone({ board: drawn, games, children }: LuckyZoneProps) {
  const lucky = useLucky();
  const [fresh, setFresh] = useState<LuckyBoard | null>(null);
  const board = fresh ?? drawn;
  const { kstDay } = board;

  useEffect(() => {
    let cancelled = false;
    const check = () => {
      if (document.hidden || kstToday() === kstDay) return;
      refreshApi
        .luckyBoard()
        .then((next) => {
          if (!cancelled) setFresh(next);
        })
        .catch(() => {});
    };
    check();
    const stop = onReturn(check);
    return () => {
      cancelled = true;
      stop();
    };
  }, [kstDay]);

  return (
    <>
      <DailyQuest board={board} lucky={lucky} games={games} />
      {children}
      <LuckyMachine board={board} lucky={lucky} />
    </>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 지금의 KST 날짜(YYYYMMDD) */
function kstToday(): string {
  const shifted = Date.now() + KST_AHEAD_MS;
  return new Date(shifted).toISOString().slice(0, 10).replaceAll("-", "");
}
