/** 끝 화면이 돌아볼 한 판의 숫자 */
export interface Recap {
  drops: number;
  spills: number;
  misses: number;
  bestChain: number;
}

/** 이만큼 한 번에 이어지면 자랑할 만하다 */
const LONG_CHAIN = 6;
/** 이보다 적게 떨어뜨리면 알뜰하다 */
const FEW_DROPS = 38;
/** 이만큼 빗맞히면 그 이야기를 한다 */
const MANY_MISSES = 5;

/** 끝 화면의 한 줄: 이 판에서 가장 이야깃거리가 되는 것 하나 */
export function recapLine({ drops, spills, misses, bestChain }: Recap): string {
  if (spills >= 3) return `상자를 ${spills}번 엎긴 했지만`;
  if (misses >= MANY_MISSES) return `${misses}알은 고양이 몫이 됐지만`;
  if (bestChain >= LONG_CHAIN) return `한 번에 ${bestChain}번 톡톡톡`;
  if (drops <= FEW_DROPS) return `과일 ${drops}알로 알뜰하게`;
  if (spills > 0) return "고양이는 좀 놀랐지만";
  return `과일 ${drops}알을 떨어뜨린 끝에`;
}

/** 걸린 시간을 끝 화면의 큰 글로: 49.4초 */
export function recordText(seconds: number): string {
  return `${seconds.toFixed(1)}초`;
}

/** 큰 글 아래 한 줄: 이 기기의 지난 최고(before, 없으면 null)와 견준다 */
export function bestLine(seconds: number, before: number | null): string {
  if (before === null || seconds < before) return "내 최고 기록!";
  return `내 최고 ${recordText(before)}`;
}
