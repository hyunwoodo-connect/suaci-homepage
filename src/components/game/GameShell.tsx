"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

import type { RunningGame } from "@/activities/game";
import { getGame } from "@/activities/games";
import { REFRESH_PATH } from "@/constants/site";
import type { Locale } from "@/i18n/routing";
import { eventsApi } from "@/lib/api/events";
import { refreshApi } from "@/lib/api/refresh";
import { tokenStore } from "@/lib/auth/token-store";
import { keepChallenge } from "@/lib/challenge";
import type { PlayRecord } from "@/lib/compete";
import { gameLabel, valueText } from "@/lib/game-labels";
import { isLanguageStale } from "@/lib/game-words";
import { pickNextGame } from "@/lib/next-game";
import type { NextGame } from "@/lib/next-game";
import { readClear, recordClear } from "@/lib/play-record";
import { createPlaySession } from "@/lib/play-session";
import type { PlayOutcome } from "@/lib/play-session";
import { keepPrizes } from "@/lib/prize-box";
import { forgetClaim } from "@/lib/refresh-claim-mark";
import {
  addOwned,
  currentLocks,
  loadRefreshSoon,
  patchBalance,
  touchRefresh,
} from "@/lib/refresh-state";

import DuoFilter from "./DuoFilter";
import GameIntro from "./GameIntro";
import PrizeBoxes from "./PrizeBoxes";
import { useChallenge } from "./useChallenge";
import { useRivals } from "./useRivals";

interface GameShellProps {
  /** 손님의 언어(레이아웃이 html 에 적은 것과 같다) */
  locale: Locale;
  title: string;
  eventId: string;
  /** 놀거리 주소 — 서버에 판을 열 때 쓴다 */
  slug: string;
  activityId: string;
  /** 미공개 놀거리의 미리보기 토큰 */
  previewToken?: string;
  /** 친구가 보낸 도전장의 코드 */
  challengeCode?: string;
  /** 하루 첫 판에 주는 포인트와 박스 수(시작 화면에 적는다. 실제 보상은 서버가 정한다) */
  points: number;
  boxes: number;
}

/**
 * 게임 틀: 시작 화면 → 게임 → 랜덤박스 × N. 모든 게임이 같은 이 틀 안에서 돈다 — 게임은 캔버스를 받아 깼다·다 보여 줬다·나간다만 알린다(activities/game.ts).
 * 시작 화면이 게임을 받는 동안 진행 막대를 채우고, 다 받으면 '시작'으로 바뀐다. 게임 코드는 이 화면에서만, 열릴 때 따로 받는다.
 * '시작'과 '다시 하기'마다 서버에 판을 열고, 깬 순간 서버에 알려 보상(하루 첫 판의 포인트와 박스)을 받는다 — 받은 옷은 바로 이 기기에 남겨 옷장이 풀린다.
 * 경쟁도 틀이 붙인다: 시작 화면에 내 최고와 넘을 기록, 끝 화면에 내 최고와 견준 말·이번 주 내 순위와 바로 위아래 사람(useRivals — 서버가 준 값만).
 * 서버에 닿지 못해도 게임은 그대로 가고 끝 화면이 남기지 못했다고 알린다. 나가면 내 아바타와 게임들이 있는 refresh 로 간다
 */
export default function GameShell({
  locale,
  title,
  eventId,
  slug,
  activityId,
  previewToken,
  challengeCode,
  points,
  boxes,
}: GameShellProps) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<RunningGame | null>(null);
  /** 이번에 깬 판의 결과(서버 답을 기다리는 중일 수 있다 — 연출이 끝나면 화면에 올린다) */
  const pendingRef = useRef<Promise<PlayOutcome> | null>(null);
  const [session] = useState(() =>
    createPlaySession({
      api: refreshApi,
      slug,
      activityId,
      previewToken,
      isMember: () => tokenStore.getAccessToken() !== null,
    }),
  );
  const [progress, setProgress] = useState(0);
  const [isFailed, setIsFailed] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  /** 끝 연출은 끝났는데 서버의 답이 아직이다 */
  const [isSaving, setIsSaving] = useState(false);
  const [outcome, setOutcome] = useState<PlayOutcome | null>(null);
  const [record, setRecord] = useState<PlayRecord | undefined>(undefined);
  const [next, setNext] = useState<NextGame | null>(null);
  /** 이 기기의 내 최고(시작 화면에 건다) — 화면이 뜬 뒤에 읽는다(서버가 그릴 때는 모른다) */
  const bestText = useSyncExternalStore(
    subscribeNever,
    () => readBestText(eventId),
    () => null,
  );
  const challenge = useChallenge(challengeCode, slug);
  /** 받은 도전장의 코드 — 게임을 다시 열지 않고 깬 순간에 읽는다 */
  const acceptedRef = useRef<string | null>(null);
  useEffect(() => {
    acceptedRef.current = challenge?.code ?? null;
  }, [challenge]);
  const {
    ranking,
    target,
    standing,
    settle,
    clear: clearStanding,
  } = useRivals({ slug, previewToken });
  const game = getGame(activityId);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !game) return;
    // 한 번 쓴 캔버스는 그래픽이 꺼져 있다(게임이 멈추며 끈다) — 그 위에 다시 띄우면 하얗기만 하니 새로 연다.
    // 개발 중에 파일을 저장해 틀이 다시 돌 때 생긴다
    const isSpent = canvas.dataset.spent === "1";
    if (isLanguageStale() || isSpent) return window.location.reload();
    let running: RunningGame | null = null;
    let cancelled = false;
    // 잠긴 옷을 먼저 알아야 게임 안의 옷장이 맞게 잠긴다(못 받으면 이 기기에 적어 둔 지난 목록으로 간다)
    const gameJob = game.load(),
      refreshJob = loadRefreshSoon();
    Promise.all([gameJob, refreshJob])
      .then(([loaded]) => {
        if (cancelled) return;
        running = loaded.start(canvas, {
          onProgress: setProgress,
          onFail: () => setIsFailed(true),
          locks: currentLocks,
          best: () => readClear(eventId)?.bestSeconds,
          bestScore: () => readClear(eventId)?.bestScore,
          // 판은 게임의 시계가 도는 순간에 연다 — 시작 단추에서 열면 꾸미는 시간이 서버 시계에 들어가 기록이 랭킹에서 빠진다
          onRound() {
            clearStanding();
            session.begin();
          },
          onClear({ seconds, score, penalty, note }) {
            // 적기 전의 최고와 견준다 — 적고 나면 이번 기록이 곧 최고다
            const played = playedRecord(eventId, seconds, score);
            setRecord({ ...played, note });
            const at = Date.now();
            recordClear({ eventId, activityId, at, seconds, score });
            // 가입하기 전에 깬 것이라야 선물이 있다 — 회원의 것은 적지 않는다
            const accepted = acceptedRef.current;
            if (accepted && tokenStore.getAccessToken() === null) keepChallenge(accepted);
            const cleared = session.clear(seconds, score, penalty).then(keepOutcome);
            pendingRef.current = cleared;
            // 서버에 판이 남은 뒤에 내 순위를 묻는다(연출이 도는 동안 온다)
            void cleared.then(settle);
            // 끝 화면에 권할 다음 게임. 못 받으면 그 줄만 없다
            eventsApi
              .list()
              .then((events) => {
                const picked = pickNextGame(events, slug);
                if (!cancelled) setNext(picked);
              })
              .catch(() => {});
          },
          onFinished() {
            const pending = pendingRef.current;
            if (!pending) return;
            setIsSaving(true);
            void pending.then((result) => {
              if (cancelled) return;
              setIsSaving(false);
              setOutcome(result);
            });
          },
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
      if (running) canvas.dataset.spent = "1";
      running?.stop();
    };
  }, [game, eventId, slug, activityId, router, session, settle, clearStanding]);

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
          locale={locale}
          title={title}
          cover={game.thumbnail}
          goal={game.goal}
          boxes={boxes}
          points={points}
          bestText={bestText}
          target={target}
          ranking={ranking}
          challenge={challenge}
          progress={progress}
          isFailed={isFailed}
          onStart={() => setHasStarted(true)}
        />
      )}
      {isSaving ? (
        <p
          role="status"
          className="absolute inset-0 m-0 flex animate-[game-pop_0.3s_0.6s_both] items-center justify-center bg-paper text-[20px] font-extrabold tracking-[-0.02em] text-ink"
        >
          {gameLabel("loading", {}, locale)}
        </p>
      ) : null}
      {outcome ? (
        <PrizeBoxes
          outcome={outcome}
          record={record}
          standing={standing}
          target={target}
          challenge={challenge}
          title={title}
          slug={slug}
          next={next}
          onAgain={() => {
            setOutcome(null);
            gameRef.current?.playAgain();
          }}
          onLeave={() => router.push(REFRESH_PATH)}
          onClose={() => {
            setOutcome(null);
            gameRef.current?.keepPlaying();
          }}
        />
      ) : null}
    </main>
  );
}

/* ─── 내부 ─────────────────────────── */

// 이번 판의 기록과 그 전까지의 내 최고: 점수를 알린 판은 점수로, 아니면 걸린 시간으로 견준다
function playedRecord(eventId: string, seconds: number, score: number | undefined): PlayRecord {
  const stored = readClear(eventId);
  if (score === undefined) return { kind: "seconds", value: seconds, before: stored?.bestSeconds };
  return { kind: "score", value: score, before: stored?.bestScore };
}

// 시작 화면의 내 최고는 틀이 열릴 때의 값이면 된다 — 따라갈 일이 없다
function subscribeNever(): () => void {
  return () => {};
}

// 이 기기의 내 최고를 읽는 글로(깬 적이 없으면 null). 점수를 남긴 놀거리는 점수로
function readBestText(eventId: string): string | null {
  const stored = readClear(eventId);
  if (stored?.bestScore !== undefined) return valueText("score", stored.bestScore);
  if (stored?.bestSeconds !== undefined) return valueText("seconds", stored.bestSeconds);
  return null;
}

// 받은 것을 이 기기와 화면 상태에 남긴다(박스를 열기 전에 나가도 받은 것이다) — 옷장이 바로 풀린다
function keepOutcome(outcome: PlayOutcome): PlayOutcome {
  if (outcome.status !== "rewarded") return outcome;
  if (outcome.isMember) {
    // 회원의 것은 계정에만 둔다 — 이 기기에 적으면 다음에 로그인하는 다른 사람에게 풀려 보인다
    const won = wonItems(outcome.prizes);
    addOwned(won);
    if (outcome.balance !== undefined) patchBalance(outcome.balance);
  } else {
    keepPrizes(outcome.prizes);
    forgetClaim();
  }
  touchRefresh();
  return outcome;
}

// 박스에서 나온 옷의 id 만
function wonItems(prizes: PlayOutcome["prizes"]): string[] {
  const items: string[] = [];
  for (const prize of prizes) if (prize.kind === "item") items.push(prize.item);
  return items;
}
