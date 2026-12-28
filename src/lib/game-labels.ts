// 게임 틀(시작 → 해결 → 랜덤박스)의 글자. 이 틀은 이벤트 화면(문구 묶음이 없다)에서 그려지므로 사이트의 messages 가 아니라 여기에 둔다.
// 글은 적게 — 무엇이 일어나는지는 그림이 보여 준다

import { judgeSelf } from "@/lib/compete";
import type { PlayRecord, RecordKind, Standing, Target } from "@/lib/compete";

/** 게임 틀의 글자 */
export const GAME_LABELS = {
  start: "시작",
  loading: "불러오는 중",
  failed: "불러오지 못했어요",
  cleared: "clear!",
  /** 박스를 누르라는 손짓 옆 글자 */
  tap: "tap",
  next: "다음",
  again: "다시 하기",
  leave: "나가기",
  /** 한 판 뒤에 권하는 다른 게임 */
  nextGame: "다음 게임 · {title}",
  close: "닫기",
  /** 읽는 이름(그림만 보이는 칸) */
  box: "랜덤박스",
  openBox: "랜덤박스 {n} 열기",
  boxes: "랜덤박스 {total}개 가운데 {opened}개 열었어요",
  goal: "{goal} {count}개를 모으면 랜덤박스 {boxes}개를 받아요.",
  /** 포인트도 주는 게임의 목표(하루 첫 판) */
  goalPoints: "{goal} {count}개를 모으면 하루 한 번 {points}포인트와 랜덤박스 {boxes}개를 받아요.",
  /** 포인트만 주는 게임의 목표 */
  goalPointsOnly: "{goal} {count}개를 모으면 하루 한 번 {points}포인트를 받아요.",
  /** 박스가 없는 게임의 목표 */
  goalOnly: "{goal} {count}개를 모으면 끝나요.",
  won: "받은 것",
  /** 박스에서 나온 덤 포인트·오늘 받은 포인트 */
  points: "{points}포인트",
  earned: "+{points}포인트",
  balance: "지금 {balance}포인트",
  /** 이번 판의 기록(걸린 시간이나 점수)과, 이 기기의 내 최고와 견준 말 */
  seconds: "{seconds}초",
  minutes: "{minutes}분 {seconds}초",
  score: "{score}점",
  newBest: "내 최고 기록!",
  /** 최고를 깼을 때 얼마나: 초는 줄였고 점수는 올렸다 */
  cut: "{gap} 줄였어요",
  raised: "{gap} 올렸어요",
  /** 못 깼을 때: 내 최고까지 얼마 남았나 */
  toBest: "내 최고 {record}까지 {gap}",
  tie: "내 최고랑 똑같아요",
  first: "첫 기록이에요",
  /** 시작 화면: 이 기기의 내 최고와 넘을 기록 */
  myBest: "내 최고 {record}",
  chase: "넘을 기록 · {name} {record}",
  defend: "이번 주 1위예요. 지켜 봐요",
  top: "이번 주 1위 · {name} {record}",
  /** 끝 화면의 이번 주 순위 */
  week: "이번 주 순위",
  rank: "{rank}위",
  me: "나",
  passed: "{name}님을 넘었어요",
  toRival: "{name}님까지 {gap}",
  sameAsRival: "{name}님이랑 똑같아요. 먼저 깬 쪽이 위예요",
  leading: "지금 1위예요",
  beyond: "아직 1,000위 밖이에요",
  /** 손님: 순위는 로그인해야 */
  guestRank: "로그인하면 순위에 올라요.",
  guestBoth: "로그인하면 받은 것이 계정에 쌓이고 순위에도 올라요.",
  /** 보상이 없는 판의 한 줄 */
  repeat: "오늘 보상은 이미 받았어요. 내일 또 받아요.",
  rejected: "이번 기록은 받지 못했어요.",
  unsaved: "연결이 끊겨 기록을 남기지 못했어요.",
  /** 손님이 받았을 때 */
  guest: "로그인하면 받은 것이 계정에 쌓여요.",
  login: "로그인",
} as const;

/** 걸린 시간을 읽는 글로: 49.4초 · 1분 12.3초(소수 한 자리) */
export function recordText(seconds: number): string {
  const scaled = seconds * 10,
    // 버린다 — 게임 안 시계(preciseClockText)와 0.1초도 어긋나 보이지 않게. 1e-6 은 49.4 × 10 = 493.99999… 같은 소수 오차
    nudged = scaled + 1e-6,
    tenths = Math.floor(nudged),
    spare = tenths % 600,
    minutes = (tenths - spare) / 600,
    rest = (spare / 10).toFixed(1);
  if (minutes === 0) return fillLabel(GAME_LABELS.seconds, { seconds: rest });
  return fillLabel(GAME_LABELS.minutes, { minutes, seconds: rest });
}

/** 기록을 읽는 글로: 초는 49.4초, 점수는 1,350점 */
export function valueText(kind: RecordKind, value: number): string {
  if (kind === "seconds") return recordText(value);
  const score = value.toLocaleString("en-US");
  return fillLabel(GAME_LABELS.score, { score });
}

/**
 * 이번 기록을 내 최고와 견준 말. 처음 깼으면 "첫 기록이에요", 깼으면 머리말 "내 최고 기록!"과 얼마나("2.2초 줄였어요"),
 * 못 깼으면 "내 최고 49.4초까지 2.6초". 틀의 끝 화면이 머리말을 도장으로 따로 찍는다
 */
export function selfLine(record: PlayRecord): { stamp?: string; text: string } {
  const verdict = judgeSelf(record);
  if (verdict.is === "first") return { text: GAME_LABELS.first };
  if (verdict.is === "tie") return { text: GAME_LABELS.tie };
  const gap = valueText(record.kind, verdict.gap);
  if (verdict.is === "best") {
    const how = record.kind === "seconds" ? GAME_LABELS.cut : GAME_LABELS.raised;
    return { stamp: GAME_LABELS.newBest, text: fillLabel(how, { gap }) };
  }
  const best = valueText(record.kind, verdict.best);
  return { text: fillLabel(GAME_LABELS.toBest, { record: best, gap }) };
}

/**
 * 이번 기록(초)을 내 최고와 견준 한 줄 — 게임 안의 끝 화면이 쓴다: 처음 깼으면 없다(null), 더 빨랐으면 "내 최고 기록! 2.2초 줄였어요",
 * 아니면 "내 최고 49.4초까지 2.6초". 틀의 끝 화면(selfLine)과 같은 판정·같은 말이다
 */
export function recordLine(seconds: number, before: number | undefined): string | null {
  if (before === undefined) return null;
  const { stamp, text } = selfLine({ kind: "seconds", value: seconds, before });
  return stamp ? `${stamp} ${text}` : text;
}

/** 이번 주 내 자리의 한 줄: 넘었으면 그 사람, 아니면 바로 위 사람까지 남은 차이, 맨 위면 1위라고 */
export function standingLine(standing: Standing): string {
  const { kind, rank, above, passed, gap } = standing;
  if (rank === undefined) return GAME_LABELS.beyond;
  if (passed) return fillLabel(GAME_LABELS.passed, { name: passed.name });
  if (!above || gap === undefined) return GAME_LABELS.leading;
  if (gap === 0) return fillLabel(GAME_LABELS.sameAsRival, { name: above.name });
  const gapText = valueText(kind, gap);
  return fillLabel(GAME_LABELS.toRival, { name: above.name, gap: gapText });
}

/** 시작 화면의 넘을 기록 한 줄 */
export function targetLine(target: Target): string {
  if (target.is === "defend") return GAME_LABELS.defend;
  const record = valueText(target.kind, target.rival.value);
  const label = target.is === "chase" ? GAME_LABELS.chase : GAME_LABELS.top;
  return fillLabel(label, { name: target.rival.name, record });
}

/** 글자 속 {이름} 자리에 값을 넣는다 */
export function fillLabel(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : whole,
  );
}
