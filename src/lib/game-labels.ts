// 게임 틀(시작 → 해결 → 랜덤박스)의 글자. 이 틀은 이벤트 화면(문구 묶음이 없다)에서 그려지므로 사이트의 messages 가 아니라 여기에 둔다.
// 글은 적게 — 무엇이 일어나는지는 그림이 보여 준다. 세 언어가 같은 게임 용어는 글자 하나로, 문장은 세 언어로 적는다

import type { Locale } from "@/i18n/routing";
import { judgeSelf } from "@/lib/compete";
import type { PlayRecord, RecordKind, Standing, Target } from "@/lib/compete";
import { fillWords, pageLocale } from "@/lib/game-words";
import type { Words } from "@/lib/game-words";

/** 게임 틀의 글자. 게임에서 두루 쓰는 말로 적는다(GAME START·RETRY·NEW RECORD!) — 설명하는 문장은 그림이 대신한다 */
const GAME_LABELS = {
  start: "GAME START",
  loading: "LOADING",
  failed: {
    ko: "로딩 실패. 새로고침해 주세요.",
    en: "Couldn't load. Please refresh.",
    ja: "読み込めませんでした。再読み込みしてください。",
  },
  cleared: "CLEAR!",
  /** 박스를 누르라는 손짓 옆 글자 */
  tap: "TAP!",
  next: "NEXT",
  again: "RETRY",
  leave: "EXIT",
  /** 한 판 뒤에 권하는 다른 게임 */
  nextGame: "NEXT GAME · {title}",
  close: { ko: "닫기", en: "Close", ja: "閉じる" },
  /** 읽는 이름(그림만 보이는 칸) */
  box: { ko: "랜덤박스", en: "Mystery box", ja: "ランダムボックス" },
  openBox: {
    ko: "랜덤박스 {n} 열기",
    en: "Open mystery box {n}",
    ja: "ランダムボックス{n}を開ける",
  },
  boxes: {
    ko: "랜덤박스 {total}개 가운데 {opened}개 열었어요",
    en: "{opened} of {total} mystery boxes opened",
    ja: "ランダムボックス{total}個中{opened}個を開けました",
  },
  goal: {
    ko: "목표 {goal} {count}, 보상 랜덤박스 {boxes}개",
    en: "Goal: {goal}, {count}. Reward: {boxes} mystery boxes",
    ja: "目標 {goal} {count}、報酬 ランダムボックス{boxes}個",
  },
  /** 목표 앞의 이름표 */
  mission: "MISSION",
  /** 포인트도 주는 게임의 목표(하루 첫 판) */
  goalPoints: {
    ko: "목표 {goal} {count}, 하루 한 번 보상 {points}포인트와 랜덤박스 {boxes}개",
    en: "Goal: {goal}, {count}. Daily reward: {points} points and {boxes} mystery boxes",
    ja: "目標 {goal} {count}、1日1回の報酬 {points}ポイントとランダムボックス{boxes}個",
  },
  /** 포인트만 주는 게임의 목표 */
  goalPointsOnly: {
    ko: "목표 {goal} {count}, 하루 한 번 보상 {points}포인트",
    en: "Goal: {goal}, {count}. Daily reward: {points} points",
    ja: "目標 {goal} {count}、1日1回の報酬 {points}ポイント",
  },
  /** 박스가 없는 게임의 목표 */
  goalOnly: { ko: "목표 {goal} {count}", en: "Goal: {goal}, {count}", ja: "目標 {goal} {count}" },
  won: { ko: "받은 보상", en: "Rewards", ja: "獲得したもの" },
  /** 박스에서 나온 덤 포인트·오늘 받은 포인트 */
  points: "{points}P",
  earned: "+{points}P",
  balance: "TOTAL {balance}P",
  /** 이번 판의 기록(걸린 시간이나 점수)과, 이 기기의 내 최고와 견준 말 */
  seconds: { ko: "{seconds}초", en: "{seconds}s", ja: "{seconds}秒" },
  minutes: {
    ko: "{minutes}분 {seconds}초",
    en: "{minutes}m {seconds}s",
    ja: "{minutes}分{seconds}秒",
  },
  score: { ko: "{score}점", en: "{score} pts", ja: "{score}点" },
  newBest: "NEW RECORD!",
  /** 최고를 깼을 때 얼마나: 초는 줄였고 점수는 올렸다 */
  cut: "-{gap}",
  raised: "+{gap}",
  /** 못 깼을 때: 내 최고와의 차이(초는 더 걸렸고 점수는 모자랐다) */
  slower: "BEST {record} (+{gap})",
  lower: "BEST {record} (-{gap})",
  tie: { ko: "BEST 타이기록", en: "TIED BEST", ja: "BESTタイ記録" },
  first: "FIRST CLEAR!",
  /** 시작 화면: 이 기기의 내 최고와 넘을 기록 */
  myBest: "MY BEST {record}",
  chase: "TARGET · {name} {record}",
  defend: { ko: "NO.1 방어전", en: "DEFEND NO.1", ja: "NO.1防衛戦" },
  top: "NO.1 · {name} {record}",
  /** 끝 화면의 이번 주 순위 */
  week: "WEEKLY RANKING",
  rank: "#{rank}",
  me: "YOU",
  passed: { ko: "{name} 추월!", en: "Passed {name}!", ja: "{name}を抜いた！" },
  toRival: "▲ {name} {gap}",
  sameAsRival: {
    ko: "▲ {name} 동점",
    en: "▲ {name} TIE",
    ja: "▲ {name} 同点",
  },
  leading: "NO.1!",
  beyond: "#1,000+",
  /** 손님: 순위는 로그인해야 */
  guestRank: {
    ko: "로그인하면 랭킹에 등록돼요",
    en: "Log in to get ranked",
    ja: "ログインするとランキングに登録されます",
  },
  guestBoth: {
    ko: "로그인하면 보상과 랭킹이 저장돼요",
    en: "Log in to save your rewards and rank",
    ja: "ログインすると報酬と順位が保存されます",
  },
  /** 보상이 없는 판의 한 줄 */
  repeat: {
    ko: "오늘 보상은 받았어요",
    en: "Today's reward claimed",
    ja: "本日の報酬は受け取り済み",
  },
  rejected: { ko: "기록 무효", en: "Score not counted", ja: "記録無効" },
  unsaved: {
    ko: "연결이 끊겨 기록을 저장하지 못했어요",
    en: "Connection lost. Score not saved.",
    ja: "接続が切れて記録を保存できませんでした",
  },
  /** 손님이 받았을 때 */
  guest: {
    ko: "로그인하면 보상이 저장돼요",
    en: "Log in to save your rewards",
    ja: "ログインすると報酬が保存されます",
  },
  login: "LOGIN",
  /** 친구의 도전장 */
  versus: "VS {name}",
  win: "WIN!",
  lose: "LOSE",
  draw: "DRAW",
  /** 도전장을 보내는 단추 */
  challenge: { ko: "친구에게 도전장", en: "CHALLENGE A FRIEND", ja: "友だちに挑戦状" },
  /** 도전장과 함께 가는 글 */
  dare: {
    ko: "{title} {record}, 이겨 봐!",
    en: "{title}: {record}. Beat me!",
    ja: "{title} {record}、勝ってみて！",
  },
  copied: "LINK COPIED",
  sendFailed: {
    ko: "연결 실패. 다시 시도해 주세요.",
    en: "Couldn't connect. Try again.",
    ja: "接続できませんでした。もう一度お試しください。",
  },
  /** 도전장을 받고 깬 손님에게 */
  gift: {
    ko: "가입하면 둘 다 뽑기권 1장",
    en: "Sign up and you both get a ticket",
    ja: "登録すると2人とも抽選券1枚",
  },
} as const satisfies Record<string, string | Words>;

/** 틀의 글자 하나를 그 언어로. 서버에서도 그리는 화면(시작 화면)은 언어를 직접 넘긴다 */
export function gameLabel(
  key: keyof typeof GAME_LABELS,
  values: Readonly<Record<string, string | number>> = {},
  locale: Locale = pageLocale(),
): string {
  const label: string | Words = GAME_LABELS[key];
  const text = typeof label === "string" ? label : label[locale];
  return fillWords(text, values);
}

/** 걸린 시간을 읽는 글로: 49.4초 · 1분 12.3초(소수 한 자리) */
export function recordText(seconds: number, locale: Locale = pageLocale()): string {
  const scaled = seconds * 10,
    // 버린다 — 게임 안 시계(preciseClockText)와 0.1초도 어긋나 보이지 않게. 1e-6 은 49.4 × 10 = 493.99999… 같은 소수 오차
    nudged = scaled + 1e-6,
    tenths = Math.floor(nudged),
    spare = tenths % 600,
    minutes = (tenths - spare) / 600,
    rest = (spare / 10).toFixed(1);
  if (minutes === 0) return gameLabel("seconds", { seconds: rest }, locale);
  return gameLabel("minutes", { minutes, seconds: rest }, locale);
}

/** 기록을 읽는 글로: 초는 49.4초, 점수는 1,350점 */
export function valueText(kind: RecordKind, value: number, locale: Locale = pageLocale()): string {
  if (kind === "seconds") return recordText(value, locale);
  const score = value.toLocaleString("en-US");
  return gameLabel("score", { score }, locale);
}

/**
 * 이번 기록을 내 최고와 견준 말. 처음 깼으면 "FIRST CLEAR!", 깼으면 머리말 "NEW RECORD!"와 얼마나("-2.2초"),
 * 못 깼으면 "BEST 49.4초 (+2.6초)". 틀의 끝 화면이 머리말을 도장으로 따로 찍는다
 */
export function selfLine(record: PlayRecord): { stamp?: string; text: string } {
  const verdict = judgeSelf(record);
  if (verdict.is === "first") return { text: gameLabel("first") };
  if (verdict.is === "tie") return { text: gameLabel("tie") };
  const gap = valueText(record.kind, verdict.gap);
  if (verdict.is === "best") {
    const how = record.kind === "seconds" ? "cut" : "raised";
    return { stamp: gameLabel("newBest"), text: gameLabel(how, { gap }) };
  }
  const best = valueText(record.kind, verdict.best);
  const behind = record.kind === "seconds" ? "slower" : "lower";
  return { text: gameLabel(behind, { record: best, gap }) };
}

/**
 * 이번 기록(초)을 내 최고와 견준 한 줄 — 게임 안의 끝 화면이 쓴다: 처음 깼으면 없다(null), 더 빨랐으면 "NEW RECORD! -2.2초",
 * 아니면 "BEST 49.4초 (+2.6초)". 틀의 끝 화면(selfLine)과 같은 판정·같은 말이다
 */
export function recordLine(seconds: number, before: number | undefined): string | null {
  if (before === undefined) return null;
  const { stamp, text } = selfLine({ kind: "seconds", value: seconds, before });
  return stamp ? `${stamp} ${text}` : text;
}

/** 이번 주 내 자리의 한 줄: 넘었으면 그 사람, 아니면 바로 위 사람까지 남은 차이, 맨 위면 1위라고 */
export function standingLine(standing: Standing): string {
  const { kind, rank, above, passed, gap } = standing;
  if (rank === undefined) return gameLabel("beyond");
  if (passed) return gameLabel("passed", { name: passed.name });
  if (!above || gap === undefined) return gameLabel("leading");
  if (gap === 0) return gameLabel("sameAsRival", { name: above.name });
  const gapText = valueText(kind, gap);
  return gameLabel("toRival", { name: above.name, gap: gapText });
}

/** 시작 화면의 넘을 기록 한 줄 */
export function targetLine(target: Target): string {
  if (target.is === "defend") return gameLabel("defend");
  const record = valueText(target.kind, target.rival.value);
  const label = target.is === "chase" ? "chase" : "top";
  return gameLabel(label, { name: target.rival.name, record });
}
