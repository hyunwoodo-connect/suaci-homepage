/** 한 판의 기록 */
export interface FlightRecord {
  /** 회사의 것에 부딪힌 수 */
  hits: number;
  /** 모은 금빛 도장의 수 */
  golds: number;
  /** 놓치지 않고 이어 모은 가장 긴 줄 */
  bestChain: number;
}

/** 이만큼 이으면 자랑할 만하다 */
const LONG_CHAIN = 50;
/** 금빛 도장을 이만큼 모으면 길 밖의 것까지 다녀온 것이다 */
const MANY_GOLDS = 7;

/** 끝 화면의 한 줄: 어떻게 날았느냐에 따라 다르다 */
export function flightNote({ hits, golds, bestChain }: FlightRecord): string {
  if (hits >= 7) return `연락 ${hits}통 받음. 이거 연차 맞아요?`;
  if (hits === 0 && golds >= MANY_GOLDS) return "회사 연락 0통. 금빛 도장은 싹쓸이";
  if (hits === 0) return "회사 연락 0통. 완벽한 연차";
  if (bestChain >= LONG_CHAIN) return `도장 ${bestChain}개를 한 줄로. 연차 체질`;
  if (hits >= 3) return `연락 ${hits}통은 못 본 걸로`;
  return `연락 ${hits}통, 내일의 내가 볼게요`;
}
