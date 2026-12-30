"use client";

import type { LuckyBoard } from "@/types";

import DailyQuest from "./DailyQuest";
import type { LobbyGame } from "./GameLobby";
import LuckyMachine from "./LuckyMachine";
import { useLucky } from "./useLucky";

interface LuckyZoneProps {
  board: LuckyBoard;
  games: readonly LobbyGame[];
}

/** 운 놀이 두 칸: 오늘의 세 판과 상자, 캡슐 뽑기. 포인트와 뽑기권이 두 칸을 오가서 내 것을 같이 본다 */
export default function LuckyZone({ board, games }: LuckyZoneProps) {
  const lucky = useLucky();
  return (
    <>
      <DailyQuest board={board} lucky={lucky} games={games} />
      <LuckyMachine board={board} lucky={lucky} />
    </>
  );
}
