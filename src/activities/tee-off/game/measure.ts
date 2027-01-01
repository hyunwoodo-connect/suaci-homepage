import { unit } from "@/lib/game-kit/maths";

// 그림 쪽 여러 파일이 같이 쓰는 자

/** 직각과 한 바퀴(라디안) */
export const QUARTER = Math.PI / 2,
  ROUND = Math.PI * 2;

/** value 가 from 에서 to 까지 간 몫(0..1) */
export function share(value: number, from: number, to: number): number {
  const gone = (value - from) / (to - from);
  return unit(gone);
}

/** 빠르기 rate 로 다가갈 때 dt 초에 좁히는 몫(0..1) */
export function pace(rate: number, dt: number): number {
  const gone = -rate * dt;
  return 1 - Math.exp(gone);
}
