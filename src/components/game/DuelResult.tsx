"use client";

import { useEffect, useMemo, useState } from "react";

import Lineup from "@/components/avatar/Lineup";
import type { LineupSpot, LineupView, Mood } from "@/lib/avatar/lineup";
import { LocalAvatarStore } from "@/lib/avatar/record";
import type { DuelVerdict } from "@/lib/challenge";
import type { PlayRecord } from "@/lib/compete";
import { gameLabel, valueText } from "@/lib/game-labels";
import type { Challenge } from "@/types";

/** 둘이 선 그림의 폭과 아래 끝(m) */
const VIEW: LineupView = { width: 2.9, bottom: -0.08 };
const APART = 0.725;

const MY_MOOD: Record<DuelVerdict, Mood> = { win: "cheer", lose: "slump", tie: "dance" };
const RIVAL_MOOD: Record<DuelVerdict, Mood> = { win: "slump", lose: "cheer", tie: "dance" };
const VERDICT_LABEL = { win: "win", lose: "lose", tie: "draw" } as const;

interface DuelResultProps {
  record: PlayRecord;
  rival: Challenge;
  verdict: DuelVerdict;
}

/** 도전장의 승패: 내 아바타와 친구의 아바타가 나란히 선다 — 이긴 쪽은 뛰고 진 쪽은 고개를 떨군다 */
export default function DuelResult({ record, rival, verdict }: DuelResultProps) {
  const [myLook, setMyLook] = useState<object | null>(null);
  useEffect(() => {
    let cancelled = false;
    const store = new LocalAvatarStore();
    void store.load().then(({ look }) => {
      if (!cancelled) setMyLook(look ?? {});
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const spots = useMemo((): LineupSpot[] => {
    if (!myLook) return [];
    return [
      { x: -APART, mood: MY_MOOD[verdict], look: myLook },
      { x: APART, mood: RIVAL_MOOD[verdict], look: rival.look ?? {} },
    ];
  }, [myLook, rival.look, verdict]);
  return (
    <section className="flex w-full max-w-[360px] flex-col items-center pc:max-w-[460px]">
      <p className="m-0 animate-[game-pop_0.5s_cubic-bezier(.3,1.6,.5,1)_both] text-[56px] leading-none font-black tracking-[-0.04em] motion-reduce:animate-none [@media(max-height:480px)]:text-[34px]">
        {gameLabel(VERDICT_LABEL[verdict])}
      </p>
      <Lineup
        spots={spots}
        view={VIEW}
        className="aspect-[2.9/2.05] w-full [@media(max-height:480px)]:max-w-[46dvh]"
      />
      <div className="grid w-full grid-cols-2 border-t-[3px] border-ink pt-[10px] text-center">
        <Side
          name={gameLabel("me")}
          value={valueText(record.kind, record.value)}
          isAhead={verdict === "win"}
        />
        <Side
          name={rival.name}
          value={valueText(rival.kind, rival.value)}
          isAhead={verdict === "lose"}
        />
      </div>
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface SideProps {
  name: string;
  value: string;
  isAhead: boolean;
}

/** 한 사람의 이름과 기록. 앞선 쪽이 크다 */
function Side({ name, value, isAhead }: SideProps) {
  return (
    <p className="num m-0 flex min-w-0 flex-col items-center gap-[2px] px-[6px]">
      <span className="w-full truncate text-[15px] font-semibold">{name}</span>
      <span
        className={`leading-none font-extrabold tracking-[-0.03em] ${isAhead ? "text-[30px]" : "text-[22px] opacity-75"}`}
      >
        {value}
      </span>
    </p>
  );
}
