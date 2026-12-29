/** 끝 화면이 돌아볼 한 판의 숫자 */
export interface Recap {
  bonks: number;
  socksEaten: number;
  /** 공과 부딪힌 횟수 */
  bumps: number;
}

/** 이만큼 박으면 가구가 고생했다 */
const MANY_BONKS = 12;

/** 공을 이만큼 찼으면 청소가 아니라 축구다 */
const MANY_KICKS = 3;

/** 끝 화면의 한 줄: 이 판에서 가장 이야깃거리가 되는 것 하나 */
export function farewell({ bonks, socksEaten, bumps }: Recap): string {
  if (socksEaten >= 2) return `양말 ${socksEaten}짝 먹었다. 내일 신을 게 없다`;
  if (bonks === 0 && socksEaten === 0 && bumps === 0) return "한 번도 안 박았다. 가구가 서운해한다";
  if (socksEaten === 1) return "양말 한 짝 먹었다. 짝짝이로 나가야 한다";
  if (bumps >= MANY_KICKS || bonks === 0) return `공을 ${bumps}번 찼다. 축구는 밖에서`;
  if (bonks >= MANY_BONKS) return `${bonks}번 박았다. 식탁 다리가 더 아프다`;
  return `${bonks}번 박았다. 그래도 바닥은 반짝`;
}

/** 끝 화면에 남기는 이번 판의 숫자 한 줄 — 다음 판에 줄일 것. 공은 부딪혔을 때만 적는다 */
export function recapLine({ bonks, socksEaten, bumps }: Recap): string {
  const parts = [`박음 ${bonks}번`, `양말 ${socksEaten}짝`];
  if (bumps > 0) parts.push(`공 ${bumps}번`);
  return parts.join(" · ");
}

/** 묶음이 새로 떨어질 때 뜨는 한 줄(첫 묶음은 없다) */
export const WAVE_LINES: readonly string[] = [
  "",
  "누가 과자 흘렸다",
  "양말은 좀 치우지",
  "어, 공이 굴러다닌다",
  "배터리 간당간당, 터보",
];
