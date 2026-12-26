// 게임 틀(시작 → 해결 → 랜덤박스)의 글자. 이 틀은 이벤트 화면(문구 묶음이 없다)에서 그려지므로 사이트의 messages 가 아니라 여기에 둔다.
// 글은 적게 — 무엇이 일어나는지는 그림이 보여 준다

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
  /** 이번 판에 걸린 시간과, 이 기기에서 가장 빨랐던 기록 */
  seconds: "{seconds}초",
  minutes: "{minutes}분 {seconds}초",
  best: "내 최고 {record}",
  newBest: "내 최고 기록!",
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

/**
 * 이번 기록을 내 최고와 견준 한 줄: 처음 깼으면 없다(null), 더 빨랐으면 "내 최고 기록!", 아니면 "내 최고 49.4초".
 * 결과 화면과 모든 게임의 끝 화면이 같은 이 판정·같은 말을 쓴다
 */
export function recordLine(seconds: number, before: number | undefined): string | null {
  if (before === undefined) return null;
  if (seconds < before) return GAME_LABELS.newBest;
  const record = recordText(before);
  return fillLabel(GAME_LABELS.best, { record });
}

/** 글자 속 {이름} 자리에 값을 넣는다 */
export function fillLabel(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : whole,
  );
}
