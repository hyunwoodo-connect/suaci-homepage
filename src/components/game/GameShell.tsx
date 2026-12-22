"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import type { RunningGame } from "@/activities/game";
import { getGame } from "@/activities/games";
import { REFRESH_PATH } from "@/constants/site";
import { getBoxPlan, listBoxPlans } from "@/events/boxes";
import { recordClear } from "@/lib/play-record";
import type { BoxPrize } from "@/lib/prize-box";
import { drawBoxes, keepPrizes, lockedPrizes } from "@/lib/prize-box";

import DuoFilter from "./DuoFilter";
import GameIntro from "./GameIntro";
import PrizeBoxes from "./PrizeBoxes";

interface GameShellProps {
  title: string;
  eventId: string;
  activityId: string;
}

/**
 * 게임 틀: 시작 화면 → 게임 → 랜덤박스 × N. 모든 게임이 같은 이 틀 안에서 돈다 — 게임은 캔버스를 받아 깼다·다 보여 줬다·나간다만 알린다(activities/game.ts).
 * 시작 화면이 게임을 받는 동안 진행 막대를 채우고, 다 받으면 '시작'으로 바뀐다. 게임 코드는 이 화면에서만, 열릴 때 따로 받는다.
 * 깬 순간 기록을 남기고 박스를 다 뽑아 받은 옷을 이 기기에 남긴다(열기 전에 나가도 받은 것이다). 연출이 끝나면 랜덤박스 화면을 게임 위에 얹는다.
 * 나가면 내 아바타와 게임들이 있는 refresh 로 간다
 */
export default function GameShell({ title, eventId, activityId }: GameShellProps) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<RunningGame | null>(null);
  /** 이번에 깨서 뽑아 둔 박스(다 보여 준 뒤에 화면에 올린다) */
  const drawnRef = useRef<BoxPrize[]>([]);
  const [progress, setProgress] = useState(0);
  const [isFailed, setIsFailed] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [prizes, setPrizes] = useState<BoxPrize[] | null>(null);
  const game = getGame(activityId);
  const plan = getBoxPlan(eventId);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !game) return;
    let running: RunningGame | null = null;
    let cancelled = false;
    game
      .load()
      .then((loaded) => {
        if (cancelled) return;
        running = loaded.start(canvas, {
          onProgress: setProgress,
          onFail: () => setIsFailed(true),
          locks: () => lockedPrizes(listBoxPlans()),
          onClear({ seconds }) {
            const at = Date.now();
            recordClear({ eventId, activityId, at, seconds });
            // 깬 순간 박스를 다 뽑아 받은 옷을 남긴다 — 옷장이 바로 풀린다
            const boxPlan = getBoxPlan(eventId);
            const drawn = boxPlan ? drawBoxes(boxPlan) : [];
            keepPrizes(drawn);
            drawnRef.current = drawn;
          },
          onFinished: () => setPrizes(drawnRef.current),
          onLeave: () => router.push(REFRESH_PATH),
        });
        gameRef.current = running;
      })
      .catch(() => {
        if (!cancelled) setIsFailed(true);
      });
    return () => {
      cancelled = true;
      gameRef.current = null;
      running?.stop();
    };
  }, [game, eventId, activityId, router]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-paper select-none">
      <DuoFilter />
      {/* 게임이 이 틀 안에 안내 글자·끌기 동그라미를 붙인다 */}
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          aria-label={title}
          className="block h-full w-full touch-none"
          style={{ WebkitTouchCallout: "none" }}
        />
      </div>
      {hasStarted || !game ? null : (
        <GameIntro
          title={title}
          goal={game.goal}
          boxes={plan?.count ?? 0}
          progress={progress}
          isFailed={isFailed}
          onStart={() => setHasStarted(true)}
        />
      )}
      {prizes ? (
        <PrizeBoxes
          prizes={prizes}
          onAgain={() => {
            setPrizes(null);
            gameRef.current?.playAgain();
          }}
          onLeave={() => router.push(REFRESH_PATH)}
          onClose={() => {
            setPrizes(null);
            gameRef.current?.keepPlaying();
          }}
        />
      ) : null}
    </main>
  );
}
