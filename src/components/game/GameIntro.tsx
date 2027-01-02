import Image from "next/image";
import Link from "next/link";

import type { GameGoal } from "@/activities/game";
import { REFRESH_PATH } from "@/constants/site";
import type { Locale } from "@/i18n/routing";
import type { Target } from "@/lib/compete";
import { gameLabel, targetLine, valueText } from "@/lib/game-labels";
import type { Challenge, Ranking } from "@/types";

import { BOX_PICTURE } from "./pictures";

interface GameIntroProps {
  locale: Locale;
  title: string;
  /** 목록 그림 — 넓은 화면에서만 오른쪽에 크게 건다 */
  cover?: string;
  goal: GameGoal;
  /** 깨면 받는 박스 수(없으면 0 — 박스 그림이 빠진다) */
  boxes: number;
  /** 하루 첫 판에 주는 포인트(없으면 0) */
  points: number;
  /** 이 기기의 내 최고(읽는 글). 깬 적이 없으면 null */
  bestText?: string | null;
  /** 넘을 기록: 이번 주 내 바로 위 사람이나 1위(서버가 준 값). 없으면 null */
  target?: Target | null;
  /** 이번 주 랭킹 — 위에서 세 사람을 건다 */
  ranking?: Ranking | null;
  /** 친구의 도전장을 받고 왔으면 그 기록 */
  challenge?: Challenge | null;
  /** 게임을 받는 중(0..1). 1 이면 '시작'이 열린다 */
  progress: number;
  isFailed: boolean;
  onStart(): void;
}

/**
 * 게임 틀의 시작: 사이트와 같은 라임 한 장. 위 줄에 워드마크와 돌아가는 길, 왼쪽에 붙인 큰 게임 이름, 목표 한 줄(그림 × 수 → 박스 × N), 맨 아래 시작.
 * 그 아래 겨룰 것 두 줄 — 내 최고와 넘을 기록(있을 때만). 모든 게임이 같은 이 화면으로 연다. 넓은 화면에서는 왼쪽 칸에 이 글이, 오른쪽 칸에 게임의 그림이 선다. 게임을 받는 동안 시작 자리에 진행 막대가 차고, 다 받으면 시작 단추로 바뀐다
 */
export default function GameIntro({
  locale,
  title,
  cover,
  goal,
  boxes,
  points,
  bestText = null,
  target = null,
  ranking = null,
  challenge = null,
  progress,
  isFailed,
  onStart,
}: GameIntroProps) {
  const isReady = progress >= 1;
  const filled = Math.min(1, progress),
    hundredth = filled * 100,
    percent = Math.round(hundredth);
  const goalKey = goalLabel(boxes, points);
  const goalName = gameLabel(
    goalKey,
    { goal: goal.name[locale], count: goal.count, boxes, points },
    locale,
  );
  const myBest = bestText === null ? null : gameLabel("myBest", { record: bestText });
  // 1위는 아래 순위표에 있다 — 순위표를 접는 낮은 화면에서만, 도전장의 상대가 없을 때 한 줄로 말한다
  const isListed = target?.is === "top",
    rival = target && !(isListed && challenge) ? targetLine(target) : null,
    isOnlyListed = isListed && myBest === null;
  const leaders = ranking && ranking.kind !== "none" ? ranking.rows.slice(0, LEADERS) : [];
  const kind = ranking?.kind === "score" ? "score" : "seconds";
  return (
    <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-paper px-[20px] text-ink select-none [--title-room:1vw] md:px-[32px] pc:[--title-room:min(0.48vw,7.4px)]">
      <div className="flex h-[57px] shrink-0 items-center justify-between">
        <span className="text-[20px] font-medium tracking-[-0.04em]">suaci</span>
        <Link
          href={REFRESH_PATH}
          className="flex h-[44px] items-center text-[14px] text-ink underline underline-offset-[4px]"
        >
          {gameLabel("leave", {}, locale)}
        </Link>
      </div>
      {/* 폰에서는 두 칸이 풀려 한 줄로 쌓인다 */}
      <div className="contents pc:mx-auto pc:grid pc:w-full pc:max-w-[1560px] pc:flex-1 pc:grid-cols-[minmax(0,1fr)_auto] pc:items-center pc:gap-[4vw] pc:px-[2vw] pc:pb-[40px]">
        <div className="contents pc:flex pc:min-w-0 pc:flex-col">
          <h1
            className="m-0 mt-[5dvh] pc:mt-0 leading-[0.86] font-medium tracking-[-0.06em] whitespace-nowrap"
            style={{ fontSize: titleSize(title) }}
          >
            {title}
          </h1>
          {/* 보이는 것은 이름표와 그림, 문장은 읽어 주는 프로그램에만 */}
          <p className="sr-only">{goalName}</p>
          <p
            aria-hidden="true"
            className="num m-0 mt-[24px] flex items-center gap-[10px] text-[20px] font-extrabold tracking-[-0.02em] [@media(max-height:480px)]:mt-[8px]"
          >
            <span className="play-tag">{gameLabel("mission", {}, locale)}</span>
            {goal.name[locale]} {goal.count}
          </p>
          <p
            aria-hidden="true"
            className="m-0 mt-[20px] mb-[16px] flex items-center [@media(max-height:480px)]:my-[6px] gap-[10px] text-[20px] font-medium tracking-[-0.02em]"
          >
            <Image
              src={goal.picture}
              alt=""
              width={80}
              height={80}
              className="game-duo h-[44px] w-auto"
            />
            <span className="num whitespace-nowrap">× {goal.count}</span>
            {boxes > 0 || points > 0 ? (
              <svg
                width="24"
                height="24"
                viewBox="0 0 28 28"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                className="mx-[4px]"
              >
                <path d="M3 14h21M16 6l8 8-8 8" />
              </svg>
            ) : null}
            {points > 0 ? (
              <>
                <span className="play-coin" style={{ fontSize: 30 }} />
                <span className="num">{points}</span>
              </>
            ) : null}
            {boxes > 0 ? (
              <>
                <Image
                  src={BOX_PICTURE}
                  width={435}
                  height={480}
                  alt=""
                  className="game-duo h-[44px] w-auto"
                />
                <span className="num whitespace-nowrap">× {boxes}</span>
              </>
            ) : null}
          </p>
          {challenge ? (
            <p className="num m-0 mb-[16px] flex max-w-[420px] items-baseline gap-[12px] rounded-[18px] bg-ink px-[18px] py-[14px] text-paper [@media(max-height:480px)]:mb-[8px] [@media(max-height:480px)]:py-[6px]">
              <span className="min-w-0 flex-1 truncate text-[20px] font-extrabold">
                {gameLabel("versus", { name: challenge.name }, locale)}
              </span>
              <span className="text-[26px] leading-none font-black tracking-[-0.03em]">
                {valueText(challenge.kind, challenge.value)}
              </span>
            </p>
          ) : null}
          {myBest || rival ? (
            <ul
              className={`num m-0 mb-[16px] list-none flex-col gap-[6px] border-l-2 border-ink p-0 pl-[12px] text-[16px] leading-[1.35] tracking-[-0.02em] ${isOnlyListed ? "hidden [@media(max-height:480px)]:flex" : "flex"}`}
            >
              {myBest ? <li className="font-medium">{myBest}</li> : null}
              {rival ? (
                <li className={isListed ? "hidden [@media(max-height:480px)]:list-item" : ""}>
                  {rival}
                </li>
              ) : null}
            </ul>
          ) : null}
          {leaders.length > 0 ? (
            <section
              aria-label={gameLabel("week", {}, locale)}
              className="mb-[16px] max-w-[420px] [@media(max-height:480px)]:hidden"
            >
              <p aria-hidden="true" className="m-0 mb-[6px] text-[13px] font-semibold text-grey">
                {gameLabel("week", {}, locale)}
              </p>
              <ol className="num m-0 flex list-none flex-col p-0 text-[16px]">
                {leaders.map((row) => (
                  <li
                    key={row.rank}
                    className="grid grid-cols-[34px_1fr_auto] items-center border-t border-line py-[7px]"
                  >
                    <span className="font-extrabold">{row.rank}</span>
                    <span className="truncate">{row.name}</span>
                    <span className="font-semibold">{valueText(kind, row.value)}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          {/* 낮은 화면(눕힌 폰)에서도 시작이 첫 화면에 있게 바닥에 붙인다 */}
          <div className="sticky bottom-0 mt-auto pc:mt-[12px] flex h-[84px] w-full max-w-[420px] shrink-0 items-center bg-paper pb-[28px] [@media(max-height:480px)]:h-[62px] [@media(max-height:480px)]:pb-[10px]">
            {isFailed ? (
              <p role="alert" className="m-0 text-[15px] text-alert">
                {gameLabel("failed", {}, locale)}
              </p>
            ) : isReady ? (
              <button type="button" onClick={onStart} className="play-btn w-full">
                {gameLabel("start", {}, locale)}
              </button>
            ) : (
              <div className="flex w-full flex-col gap-[10px]">
                <div
                  className="h-[2px] w-full bg-line"
                  role="progressbar"
                  aria-label={gameLabel("loading", {}, locale)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                >
                  <div
                    className="h-full bg-ink transition-[width] motion-reduce:transition-none"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p aria-hidden="true" className="num m-0 text-[13px] text-grey">
                  {gameLabel("loading", {}, locale)} {percent}%
                </p>
              </div>
            )}
          </div>
        </div>
        <div className="relative hidden aspect-square w-[min(42vw,74dvh,640px)] play-panel overflow-hidden pc:block">
          {cover ? <Image src={cover} alt="" fill sizes="640px" className="object-cover" /> : null}
        </div>
      </div>
    </div>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 시작 화면에 거는 이번 주 순위의 수 */
const LEADERS = 3;
/** 한 글자 이름('틈')의 크기(칸 폭의 %) — 이보다 크면 아래 목표가 밀려난다 */
const TITLE_MAX_VW = 34;

// 영문은 한글·일본어보다 좁다 — 한 글자를 0.62자로 친다
function letterWidth(title: string): number {
  return [...title].reduce((sum, letter) => sum + (letter.charCodeAt(0) < 0x250 ? 0.62 : 1), 0);
}

// 게임 이름은 제 칸의 폭(--title-room × 100)을 채운다: 글자 수로 나눠, 긴 이름도 한 줄에 다 보인다. 낮은 화면에서는 높이로도 묶는다(시작 단추가 밀려나지 않게)
function titleSize(title: string): string {
  const perLetter = 100 / letterWidth(title),
    share = Math.min(TITLE_MAX_VW, perLetter);
  return `clamp(26px, min(calc(${share} * var(--title-room)), 26dvh), 220px)`;
}

// 목표 한 줄: 무엇을 받는지(포인트·박스)에 따라 고른다
function goalLabel(boxes: number, points: number) {
  if (points > 0) return boxes > 0 ? "goalPoints" : "goalPointsOnly";
  return boxes > 0 ? "goal" : "goalOnly";
}
