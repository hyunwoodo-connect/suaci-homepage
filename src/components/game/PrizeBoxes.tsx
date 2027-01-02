"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { MouseEvent } from "react";
import Image from "next/image";

import BodyMark from "@/components/avatar/BodyMark";
import { closetLabels } from "@/lib/avatar/closet-labels";
import { pageLocale } from "@/lib/game-words";
import { type Rarity, RARITY_BACKDROP, rarityOf } from "@/lib/avatar/rarity";
import { LOGIN_PATH, REFRESH_PATH } from "@/constants/site";
import { judgeDuel } from "@/lib/challenge";
import type { PlayRecord, Rival, Standing, Target } from "@/lib/compete";
import { gameLabel, selfLine, standingLine, targetLine, valueText } from "@/lib/game-labels";
import type { NextGame } from "@/lib/next-game";
import type { PlayOutcome } from "@/lib/play-session";
import type { BoxPrize, Challenge } from "@/types";

import ChallengeButton from "./ChallengeButton";
import DuelResult from "./DuelResult";
import { BOX_PICTURE, BURST_PICTURE } from "./pictures";
import { usePrizePicture } from "./usePrizePicture";

/** 박스를 흔드는 시간(ms) — 그다음 펑 터지며 나온 것이 보인다 */
export const SHAKE_MS = 700;
/** 새 장면이 뜬 뒤 이만큼은 손가락을 받지 않는다 — 게임을 깨며 두드리던 손이 상자·기록을 그대로 지나치지 않게 */
export const SETTLE_MS = 900;

/** 끝 화면의 한 묶음 — 세운 화면에서는 풀려서 부모의 한 줄에 쌓이고, 낮은 화면과 넓은 화면에서는 반쪽 기둥이 된다(빈 묶음은 자리를 차지하지 않는다) */
const RESULT_HALF =
  "contents empty:hidden! pc:flex pc:min-w-0 pc:flex-1 pc:flex-col pc:items-center pc:justify-center pc:gap-[24px] [@media(max-height:480px)]:flex [@media(max-height:480px)]:min-w-0 [@media(max-height:480px)]:flex-1 [@media(max-height:480px)]:flex-col [@media(max-height:480px)]:items-center [@media(max-height:480px)]:justify-center [@media(max-height:480px)]:gap-[10px]";

interface PrizeBoxesProps {
  /** 이번에 깬 판의 결과: 보상이 있으면 박스의 속(서버가 깬 순간 뽑았다 — 여기서는 하나씩 열어 보인다), 없으면 그 까닭 */
  outcome: PlayOutcome;
  /** 이번 판의 기록(초나 점수)과 그 전의 내 최고 */
  record?: PlayRecord;
  /** 이번 주 내 자리(회원. 서버의 답이 늦으면 나중에 붙는다) */
  standing?: Standing | null;
  /** 손님에게 보일 이번 주 1위(서버가 준 값) */
  target?: Target | null;
  /** 받고 온 친구의 도전장 */
  challenge?: Challenge | null;
  /** 게임의 이름과 주소 — 이 기록을 친구에게 보낼 때 쓴다 */
  title: string;
  slug: string;
  /** 다시 하기 */
  onAgain(): void;
  /** 이어서 권할 게임(없으면 그 줄을 그리지 않는다) */
  next?: NextGame | null;
  /** 나가기(refresh 로) */
  onLeave(): void;
  /** 닫기 — 게임으로 돌아가 계속 논다 */
  onClose(): void;
}

/** 지금 보이는 장면: 해결(clear! + 박스들) → 박스 하나 열기(흔들 → 펑) → 다 연 뒤 */
type Step = { at: "clear" } | { at: "open"; index: number; isPopped: boolean } | { at: "end" };

/**
 * 게임 틀의 끝: 해결 → 랜덤박스 × N. 모든 게임이 깬 뒤에 같은 이 화면을 게임 위에 얹는다.
 * 글은 적게 — 박스를 누르면 흔들리다 펑 터지고 나온 것이 크게 뜬다(옷은 그림, 덤 포인트는 숫자). 다 열면 이번 기록을 내 최고·이번 주 순위와 견주고, 오늘 받은 포인트와 옷을 모아 보인다.
 * 보상이 없는 판(오늘 이미 받음·기록을 남기지 못함)은 박스 없이 끝 화면에 그 까닭 한 줄만 보인다
 */
export default function PrizeBoxes({
  outcome,
  record,
  standing = null,
  target = null,
  challenge = null,
  title,
  slug,
  next = null,
  onAgain,
  onLeave,
  onClose,
}: PrizeBoxesProps) {
  const { prizes } = outcome;
  const [step, setStep] = useState<Step>(prizes.length > 0 ? { at: "clear" } : { at: "end" });
  const titleId = useId();

  // 흔든 뒤 펑
  const isShaking = step.at === "open" && !step.isPopped;
  useEffect(() => {
    if (!isShaking) return;
    const timer = setTimeout(() => {
      setStep((s) => (s.at === "open" ? { ...s, isPopped: true } : s));
    }, SHAKE_MS);
    return () => clearTimeout(timer);
  }, [isShaking]);

  // 장면이 바뀐 직후에 시작된 누름은 버린다(키보드는 그대로 받는다)
  const scene = step.at === "open" ? `open-${step.index}-${step.isPopped}` : step.at;
  const shownAt = useRef(0);
  const isStrayTap = useRef(false);
  useEffect(() => {
    shownAt.current = performance.now();
  }, [scene]);
  const notePress = () => {
    const sinceShown = performance.now() - shownAt.current;
    isStrayTap.current = sinceShown < SETTLE_MS;
  };
  const dropStrayTap = (event: MouseEvent) => {
    if (!isStrayTap.current) return;
    isStrayTap.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const openBox = (index: number) => setStep({ at: "open", index, isPopped: false });
  const goNext = (index: number) => {
    const next = index + 1;
    if (next < prizes.length) openBox(next);
    else setStep({ at: "end" });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 overflow-hidden select-none"
      onPointerDownCapture={notePress}
      onClickCapture={dropStrayTap}
    >
      {step.at === "clear" ? (
        <ClearScene titleId={titleId} count={prizes.length} onOpen={() => openBox(0)} />
      ) : null}
      {step.at === "open" ? (
        <OpenScene
          titleId={titleId}
          prize={prizes[step.index]}
          index={step.index}
          total={prizes.length}
          isPopped={step.isPopped}
          onNext={() => goNext(step.index)}
        />
      ) : null}
      {step.at === "end" ? (
        <EndScene
          titleId={titleId}
          outcome={outcome}
          record={record}
          standing={standing}
          target={target}
          challenge={challenge}
          title={title}
          slug={slug}
          next={next}
          onAgain={onAgain}
          onLeave={onLeave}
          onClose={onClose}
        />
      ) : null}
    </div>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface ClearSceneProps {
  titleId: string;
  count: number;
  onOpen(): void;
}

/** 해결: 라임 한 장에 펑 + clear!, 박스들이 떨어진다. 어느 박스를 눌러도 첫 박스부터 연다 */
function ClearScene({ titleId, count, onOpen }: ClearSceneProps) {
  // 박스마다 읽는 이름("랜덤박스 1 열기")
  const openLabels: string[] = [];
  for (let n = 1; n <= count; n++) {
    const openLabel = gameLabel("openBox", { n });
    openLabels.push(openLabel);
  }
  return (
    <div className="absolute inset-0 flex flex-col items-center bg-paper text-ink">
      <div className="relative mt-[12dvh] pc:mt-[7dvh] flex size-[min(88vw,420px,50dvh)] pc:size-[min(560px,56dvh)] items-center justify-center">
        {/* 도는 것은 바깥 칸, 두 색으로 찍는 것은 그림 — 필터를 건 채 돌리면 프레임마다 다시 찍는다 */}
        <div className="absolute inset-0 animate-[game-spin_24s_linear_infinite] motion-reduce:animate-none">
          <Image
            src={BURST_PICTURE}
            width={720}
            height={720}
            alt=""
            aria-hidden="true"
            className="game-duo size-full"
          />
        </div>
        <h2
          id={titleId}
          className="relative m-0 animate-[game-pop_0.5s_cubic-bezier(.3,1.6,.5,1)_both] text-[52px] pc:text-[min(72px,7.6dvh)] [@media(max-height:480px)]:text-[26px] leading-none font-medium tracking-[-0.04em]"
        >
          {gameLabel("cleared")}
        </h2>
      </div>
      <div className="mt-auto mb-[24px] flex flex-col items-center gap-[12px]">
        <div className="flex items-end justify-center gap-[8px]">
          {openLabels.map((openLabel, i) => (
            <button
              key={i}
              type="button"
              aria-label={openLabel}
              onClick={onOpen}
              className="size-[min(28vw,112px,22dvh)] pc:size-[148px] animate-[game-drop_0.6s_cubic-bezier(.3,1.4,.5,1)_both] cursor-pointer border-0 bg-transparent p-0 motion-reduce:animate-none"
              style={{ animationDelay: `${0.25 + i * 0.12}s` }}
            >
              <Image
                src={BOX_PICTURE}
                width={435}
                height={480}
                alt=""
                className="game-duo size-full"
              />
            </button>
          ))}
        </div>
        <p
          aria-hidden="true"
          className="m-0 flex items-center gap-[6px] text-[14px] font-semibold pc:text-[20px]"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5a5 5 0 0 1-4-2L4 14.5a1.5 1.5 0 0 1 2.3-1.9L9 15V11" />
          </svg>
          {gameLabel("tap")}
        </p>
      </div>
    </div>
  );
}

interface OpenSceneProps {
  titleId: string;
  prize: BoxPrize;
  index: number;
  total: number;
  isPopped: boolean;
  onNext(): void;
}

/** 박스 하나 열기: 흔들리다 펑 — 나온 것이 크게, 이름만. 아래 박스 줄이 몇 개째인지 그림으로 보인다 */
function OpenScene({ titleId, prize, index, total, isPopped, onNext }: OpenSceneProps) {
  const picture = usePrizePicture(prize);
  const name = prizeName(prize);
  const rarity = prize.kind === "item" ? rarityOf(prize.item) : "basic";
  const opened = isPopped ? index + 1 : index;
  return (
    <div className="absolute inset-0 flex flex-col items-center bg-paper text-ink">
      <div className="relative mt-[14dvh] pc:mt-[9dvh] flex size-[min(88vw,400px,42dvh)] pc:size-[min(520px,52dvh)] items-center justify-center">
        {isPopped ? (
          <>
            {/* 전설은 뒤에서 무지갯빛이 돈다 */}
            {rarity === "legend" ? (
              <div className="play-legend absolute inset-[-14%] animate-[game-spin_6s_linear_infinite] rounded-full blur-[18px] motion-reduce:animate-none" />
            ) : null}
            <div className="absolute inset-0 animate-[game-pop_0.45s_cubic-bezier(.3,1.6,.5,1)_both]">
              <Image
                src={BURST_PICTURE}
                width={720}
                height={720}
                alt=""
                aria-hidden="true"
                className="game-duo size-full"
              />
            </div>
            <div
              className="relative flex size-[52%] animate-[game-pop_0.5s_0.08s_cubic-bezier(.3,1.6,.5,1)_both] items-center justify-center rounded-full bg-paper"
              style={{ background: rarity === "basic" ? undefined : RARITY_BACKDROP[rarity] }}
            >
              {picture ? (
                // eslint-disable-next-line @next/next/no-img-element -- 옷장 칸 그림은 아바타 에셋 CDN(버전마다 주소가 바뀐다)이라 next/image 최적화를 못 탄다
                <img
                  src={picture}
                  alt=""
                  className="size-[78%] rounded-[16px] object-contain mix-blend-multiply"
                />
              ) : null}
              {prize.kind === "item" ? (
                <BodyMark
                  item={prize.item}
                  className="absolute right-[2%] bottom-[2%] size-[30%]"
                />
              ) : null}
              {prize.kind === "points" ? (
                <span
                  aria-hidden="true"
                  className="num text-[64px] leading-none font-medium tracking-[-0.05em]"
                >
                  +{prize.points}
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <div className="size-[60%] animate-[game-shake_0.35s_ease-in-out_infinite] motion-reduce:animate-none">
            <Image
              src={BOX_PICTURE}
              width={435}
              height={480}
              alt=""
              aria-hidden="true"
              className="game-duo size-full"
            />
          </div>
        )}
      </div>
      <h2
        id={titleId}
        aria-live="polite"
        className={`m-0 mt-[20px] min-h-[36px] text-[28px] font-medium tracking-[-0.03em] ${isPopped ? "animate-[game-pop_0.4s_0.15s_both]" : "invisible"}`}
      >
        {isPopped && rarity !== "basic" ? (
          <span
            className={`mr-[10px] inline-block rounded-full border-2 border-ink px-[12px] py-[5px] align-middle text-[15px] leading-none font-extrabold ${rarity === "legend" ? "bg-ink text-paper" : "bg-white"}`}
          >
            {rarityName(rarity)}
          </span>
        ) : null}
        {/* 포인트는 별 안에 이미 크게 적혔다 — 여기서는 읽어 주기만 한다 */}
        <span className={prize.kind === "points" ? "sr-only" : undefined}>
          {isPopped ? name : gameLabel("box")}
        </span>
      </h2>
      <div className="mt-auto flex w-full flex-col items-center gap-[20px] px-[16px] pb-[28px]">
        <BoxRow total={total} opened={opened} />
        <button
          type="button"
          onClick={onNext}
          disabled={!isPopped}
          className="play-btn w-full max-w-[420px] disabled:invisible"
        >
          {gameLabel("next")}
        </button>
      </div>
    </div>
  );
}

interface BoxRowProps {
  total: number;
  opened: number;
}

/** 박스 줄: 연 것은 흐리게. 몇 개 남았는지를 글 대신 보인다 */
function BoxRow({ total, opened }: BoxRowProps) {
  return (
    <div
      role="img"
      aria-label={gameLabel("boxes", { total, opened })}
      className="flex items-center gap-[8px]"
    >
      {Array.from({ length: total }, (_, i) => (
        <Image
          key={i}
          src={BOX_PICTURE}
          width={435}
          height={480}
          alt=""
          className={`game-duo size-[36px] transition-opacity pc:size-[52px] ${i < opened ? "opacity-25" : ""}`}
        />
      ))}
    </div>
  );
}

interface EndSceneProps {
  titleId: string;
  outcome: PlayOutcome;
  record?: PlayRecord;
  standing: Standing | null;
  target: Target | null;
  challenge: Challenge | null;
  title: string;
  slug: string;
  next: NextGame | null;
  onAgain(): void;
  onLeave(): void;
  onClose(): void;
}

/**
 * 다 연 뒤: 이번 기록(가장 크게)과 내 최고와 견준 말, 이번 주 내 순위와 바로 위아래 사람, 오늘 받은 포인트와 옷(없으면 그 까닭 한 줄),
 * 다시 하기 · 다음 게임 · 나가기. 왼쪽 위 닫기는 게임으로 돌아간다. 눕힌 폰처럼 낮은 화면에서는 스크롤된다(단추가 잘리지 않게)
 */
function EndScene({
  titleId,
  outcome,
  record,
  standing,
  target,
  challenge,
  title,
  slug,
  next,
  onAgain,
  onLeave,
  onClose,
}: EndSceneProps) {
  const items = outcome.prizes.filter((prize) => prize.kind === "item");
  const earned = earnedPoints(outcome);
  const note = outcomeNote(outcome);
  const verdict = record && challenge ? judgeDuel(record, challenge) : null;
  const isDuel = verdict !== null;
  const guest = isDuel ? null : guestNote(outcome, target);
  const { playId, isMember } = outcome;
  // 기록이 있으면 숫자가 주인공이다 — clear! 는 작게 물러난다
  const headingSize = record
    ? "text-[22px] tracking-[-0.03em] pc:text-[30px]"
    : "text-[56px] tracking-[-0.05em]";
  return (
    <div className="absolute inset-0 flex flex-col overflow-y-auto bg-paper text-ink pc:justify-center-safe">
      <div className="flex h-[50px] shrink-0 items-center px-[4px] pt-[6px] pc:absolute pc:top-0 pc:left-0">
        <button
          type="button"
          aria-label={gameLabel("close")}
          onClick={onClose}
          className="flex size-[44px] cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-ink"
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      {/* 낮은 화면(눕힌 폰)은 둘로 나눈다 — 기록은 왼쪽, 순위·받은 것·로그인 안내는 오른쪽. 세운 화면에서는 두 묶음이 풀려 한 줄로 쌓인다 */}
      <div className="flex flex-1 flex-col items-center justify-center gap-[22px] px-[16px] py-[12px] pc:mx-auto pc:w-full pc:max-w-[1080px] pc:flex-none pc:flex-row pc:gap-[56px] pc:py-[24px] [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:gap-[32px] [@media(max-height:480px)]:py-[4px]">
        <div className={RESULT_HALF}>
          <h2
            id={titleId}
            className={isDuel ? "sr-only" : `m-0 leading-none font-medium ${headingSize}`}
          >
            {gameLabel("cleared")}
          </h2>
          {record && challenge && verdict ? (
            <DuelResult record={record} rival={challenge} verdict={verdict} />
          ) : null}
          {record && !isDuel ? <RecordHero record={record} /> : null}
          {record?.note && !isDuel ? (
            <p className="m-0 max-w-[320px] text-center text-[14px] text-grey">{record.note}</p>
          ) : null}
        </div>
        <div className={RESULT_HALF}>
          {standing ? <WeekLadder standing={standing} /> : null}
          {earned > 0 ? (
            <p className="m-0 flex flex-col items-center gap-[6px]">
              <span className="num text-[40px] leading-none font-medium tracking-[-0.04em] pc:text-[56px]">
                {gameLabel("earned", { points: earned })}
              </span>
              {outcome.balance === undefined ? null : (
                <span className="num text-[14px] text-grey pc:text-[17px]">
                  {gameLabel("balance", { balance: outcome.balance })}
                </span>
              )}
            </p>
          ) : null}
          {items.length > 0 ? (
            <ul
              aria-label={gameLabel("won")}
              className="m-0 flex w-full max-w-[420px] list-none justify-center gap-[10px] p-0 pc:max-w-[540px]"
            >
              {items.map((prize, i) => (
                <li key={i} className="w-[calc((100%-20px)/3)]">
                  <PrizeTile prize={prize} />
                </li>
              ))}
            </ul>
          ) : null}
          {note ? (
            <p role="status" className="m-0 max-w-[18em] text-center text-[17px] leading-[1.4]">
              {note}
            </p>
          ) : null}
          {isDuel && !isMember ? (
            <a
              href={`${LOGIN_PATH}?next=${REFRESH_PATH}`}
              className="flex min-h-[44px] items-center text-center text-[17px] leading-[1.35] font-bold text-ink underline underline-offset-[4px]"
            >
              {gameLabel("gift")}
            </a>
          ) : null}
          {guest ? (
            <p className="m-0 flex flex-col items-center gap-[2px] text-center text-[14px] leading-[1.4] text-grey pc:text-[17px]">
              {guest.top ? (
                <span className="num text-[16px] text-ink pc:text-[19px]">{guest.top}</span>
              ) : null}
              {guest.text}
              <a
                href={`${LOGIN_PATH}?next=${REFRESH_PATH}`}
                className="flex min-h-[44px] items-center text-[15px] font-medium text-ink underline underline-offset-[4px] pc:text-[18px]"
              >
                {gameLabel("login")}
              </a>
            </p>
          ) : null}
        </div>
      </div>
      {/* 낮은 화면(눕힌 폰)에서도 다시 하기가 첫 화면에 있게 바닥에 붙인다 — 내용은 그 위에서 스크롤된다 */}
      <div className="sticky bottom-0 flex shrink-0 flex-col gap-[8px] bg-paper px-[16px] pt-[8px] pb-[28px] pc:mx-auto pc:w-full pc:max-w-[1080px] pc:static pc:mt-[32px] pc:flex-row pc:items-center pc:gap-[14px] pc:pb-[24px] [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:items-center [@media(max-height:480px)]:pb-[10px]">
        <button
          type="button"
          onClick={onAgain}
          className="play-btn mx-auto w-full max-w-[420px] pc:min-w-0 pc:max-w-none pc:flex-1 [@media(max-height:480px)]:min-w-0 [@media(max-height:480px)]:flex-1"
        >
          {gameLabel("again")}
        </button>
        {playId && record ? (
          <ChallengeButton
            slug={slug}
            playId={playId}
            isMember={isMember}
            text={dareText(title, record)}
          />
        ) : null}
        {next ? (
          // 게임 틀은 게임마다 새로 선다 — 앞 게임의 3D 를 확실히 내려놓게 새 문서로 연다
          <a
            href={`${REFRESH_PATH}/${next.slug}`}
            data-tone="white"
            data-size="sm"
            className="play-btn mx-auto w-full max-w-[420px] no-underline pc:min-h-[60px]! pc:min-w-0 pc:max-w-none pc:flex-1 [@media(max-height:480px)]:min-w-0 [@media(max-height:480px)]:flex-1"
          >
            <span className="truncate">{gameLabel("nextGame", { title: next.title })}</span>
          </a>
        ) : null}
        <button
          type="button"
          onClick={onLeave}
          className="mx-auto h-[48px] shrink-0 cursor-pointer border-0 bg-transparent px-[16px] text-[15px] text-ink underline underline-offset-[3px] pc:text-[18px]"
        >
          {gameLabel("leave")}
        </button>
      </div>
    </div>
  );
}

interface RecordHeroProps {
  record: PlayRecord;
}

/**
 * 이번 기록을 가장 크게 — 다시 하게 만드는 것은 숫자다. 내 최고를 깬 판은 숫자 뒤에서 펑이 돌고 "내 최고 기록!" 도장이 찍힌다.
 * 아래 한 줄은 얼마나 줄였는지(못 깼으면 최고까지 얼마 남았는지)
 */
function RecordHero({ record }: RecordHeroProps) {
  const { stamp, text } = selfLine(record);
  const value = valueText(record.kind, record.value);
  // "1분 12.3초"처럼 긴 기록은 펑 밖으로 나가지 않게 줄인다
  const heroSize =
    value.length > LONG_RECORD
      ? "text-[min(38px,10vw)] pc:text-[min(44px,5.4dvh)]"
      : "text-[min(52px,13vw)] pc:text-[min(66px,8dvh)]";
  if (!stamp) {
    return (
      <p className="m-0 flex flex-col items-center gap-[8px]">
        <span className="num text-[48px] pc:text-[88px] leading-none font-medium tracking-[-0.04em]">
          {value}
        </span>
        <span className="num text-[16px] font-medium">{text}</span>
      </p>
    );
  }
  return (
    <p className="m-0 flex flex-col items-center gap-[4px]">
      <span className="relative flex size-[min(64vw,248px,30dvh)] pc:size-[min(380px,46dvh)] items-center [@media(max-height:480px)]:size-[42dvh] justify-center">
        {/* 도는 것은 바깥 칸, 두 색으로 찍는 것은 그림(ClearScene 과 같다) */}
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-[game-spin_24s_linear_infinite] motion-reduce:animate-none"
        >
          <Image
            src={BURST_PICTURE}
            width={720}
            height={720}
            alt=""
            className="game-duo size-full"
          />
        </span>
        <span
          className={`num relative animate-[game-pop_0.5s_cubic-bezier(.3,1.6,.5,1)_both] leading-none font-medium tracking-[-0.05em] motion-reduce:animate-none ${heroSize}`}
        >
          {value}
        </span>
        <span className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-[35%]">
          <span className="block -rotate-6 animate-[game-pop_0.45s_0.35s_cubic-bezier(.3,1.6,.5,1)_both] rounded-[2px] bg-ink px-[12px] py-[7px] text-[16px] leading-none font-medium whitespace-nowrap text-paper motion-reduce:animate-none">
            {stamp}
          </span>
        </span>
      </span>
      <span className="num text-[19px] font-medium">{text}</span>
    </p>
  );
}

interface WeekLadderProps {
  standing: Standing;
}

/**
 * 이번 주 내 자리: 바로 위 사람 · 나(뒤집은 색) · 바로 아래 사람 세 줄과, 그 아래 한 줄 — 넘었으면 "○○님을 넘었어요", 아니면 "○○님까지 1.5초".
 * 이름·기록·등수는 서버가 준 것이다. 1,000위 밖이면 줄 없이 그 말만
 */
function WeekLadder({ standing }: WeekLadderProps) {
  const line = standingLine(standing);
  const rows = ladderRows(standing);
  const lineTone = standing.passed
    ? "animate-[game-pop_0.5s_0.2s_cubic-bezier(.3,1.6,.5,1)_both] text-[20px] motion-reduce:animate-none"
    : "text-[17px]";
  return (
    <section
      aria-label={gameLabel("week")}
      className="flex w-full max-w-[420px] pc:max-w-[480px] animate-[game-rise_0.4s_ease-out_both] flex-col gap-[10px] motion-reduce:animate-none"
    >
      <p aria-hidden="true" className="m-0 text-[13px] leading-none text-grey">
        {gameLabel("week")}
      </p>
      {rows.length > 0 ? (
        <ol className="m-0 flex list-none flex-col p-0">
          {rows.map((row) => (
            <li
              key={row.rank}
              aria-current={row.isMe ? "true" : undefined}
              className={`num grid h-[40px] grid-cols-[44px_1fr_auto] items-center gap-[8px] px-[12px] text-[16px] pc:h-[48px] pc:text-[19px] ${row.isMe ? "rounded-[2px] bg-ink font-medium text-paper" : ""}`}
            >
              <span className="text-[14px]">{gameLabel("rank", { rank: row.rank })}</span>
              <span className="min-w-0 truncate">{row.name}</span>
              <span>{row.value}</span>
            </li>
          ))}
        </ol>
      ) : null}
      <p className={`m-0 text-center leading-[1.35] font-medium ${lineTone}`}>{line}</p>
    </section>
  );
}

interface PrizeTileProps {
  prize: BoxPrize;
}

/** 받은 옷 한 칸: 그림과 이름 */
function PrizeTile({ prize }: PrizeTileProps) {
  const picture = usePrizePicture(prize);
  return (
    <figure className="m-0 flex flex-col items-center gap-[8px]">
      <span className="relative flex aspect-square w-full items-center justify-center rounded-[16px] bg-studio">
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- 옷장 칸 그림은 아바타 에셋 CDN(버전마다 주소가 바뀐다)이라 next/image 최적화를 못 탄다
          <img src={picture} alt="" className="size-[80%] rounded-[12px] object-contain" />
        ) : null}
        {prize.kind === "item" ? (
          <BodyMark item={prize.item} className="absolute right-[-4px] bottom-[-4px] size-[36px]" />
        ) : null}
      </span>
      <figcaption className="text-center text-[13px] leading-[1.3] pc:text-[16px]">
        {prizeName(prize)}
      </figcaption>
    </figure>
  );
}

/* ─── 내부 ─────────────────────────── */

// 등급의 이름(손님의 언어로)
function rarityName(rarity: Rarity): string {
  const locale = pageLocale();
  return closetLabels(locale).rarity[rarity];
}

// 나온 것의 이름: 덤 포인트는 "5포인트", 옷장 칸은 옷장에 보이는 이름 그대로(손님의 언어로)
function prizeName(prize: BoxPrize): string {
  if (prize.kind === "points") return gameLabel("points", { points: prize.points });
  const locale = pageLocale(),
    { options, isles } = closetLabels(locale);
  return options[prize.item] ?? isles[prize.item] ?? prize.item;
}

// 도전장과 함께 가는 글
function dareText(title: string, { kind, value }: PlayRecord): string {
  const record = valueText(kind, value);
  return gameLabel("dare", { title, record });
}

// 이번 판에 받은 포인트: 늘 주는 것 + 박스에서 나온 덤
function earnedPoints(outcome: PlayOutcome): number {
  let total = outcome.points;
  for (const prize of outcome.prizes) if (prize.kind === "points") total += prize.points;
  return total;
}

/** 이보다 긴 기록 글자는 작게 그린다(펑 안에 들어가게) */
const LONG_RECORD = 5;

interface LadderRow {
  rank: number;
  name: string;
  value: string;
  isMe: boolean;
}

// 순위 세 줄: 바로 위 · 나 · 바로 아래(없는 줄은 뺀다). 등수가 없으면(1,000위 밖) 빈 목록
function ladderRows({ kind, value, rank, above, below }: Standing): LadderRow[] {
  if (rank === undefined) return [];
  const toRow = (rival: Rival): LadderRow => {
    const text = valueText(kind, rival.value);
    return { rank: rival.rank, name: rival.name, value: text, isMe: false };
  };
  const mine = valueText(kind, value);
  const me: LadderRow = { rank, name: gameLabel("me"), value: mine, isMe: true };
  const upper = above ? [above].map(toRow) : [];
  const lower = below ? [below].map(toRow) : [];
  return [...upper, me, ...lower];
}

// 손님에게: 이번 주 1위(있으면)와 로그인하면 되는 것. 회원이거나 알릴 것이 없으면 null
function guestNote(
  outcome: PlayOutcome,
  target: Target | null,
): { top: string | null; text: string } | null {
  if (outcome.isMember) return null;
  const isRewarded = outcome.status === "rewarded";
  const top = target?.is === "top" ? targetLine(target) : null;
  if (top === null) return isRewarded ? { top, text: gameLabel("guest") } : null;
  return { top, text: isRewarded ? gameLabel("guestBoth") : gameLabel("guestRank") };
}

// 보상이 없는 판의 까닭 한 줄(보상을 받았으면 없다)
function outcomeNote(outcome: PlayOutcome): string | null {
  if (outcome.status === "repeat") return gameLabel("repeat");
  if (outcome.status === "rejected") return gameLabel("rejected");
  if (outcome.status === "failed") return gameLabel("unsaved");
  return null;
}
