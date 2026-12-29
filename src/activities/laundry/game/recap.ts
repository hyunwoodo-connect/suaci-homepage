import type { Round } from "./rules";
import { slowest } from "./rules";

// 깬 뒤의 말: 앉아 쉬는 장면에 크게 띄우는 한 줄과, 결과 화면에 적히는 그 판의 한 줄

/** 가장 오래 걸린 탑(0부터)을 탓하는 말 */
const BLAME = [
  "다 개 놓고 또 갰다, 그게 나",
  "2번째 탑부터 손이 떨렸다",
  "3번째 탑, 고양이만 아니었어도",
  "4번째 탑, 불만 안 나갔어도",
  "5번째 탑, 문만 가만있었어도",
] as const;

/** 앉아 쉬는 장면에 크게 띄우는 한 줄 */
export function restLine(round: Pick<Round, "spills" | "laps">): string {
  const worst = slowest(round);
  if (round.spills === 0 || !worst) return "오늘 갠 것 중 제일 반듯한 건 나";
  return BLAME[worst.trip] ?? BLAME[0];
}

/** 결과 화면에 적히는 그 판의 한 줄: 엎은 횟수와 가장 오래 걸린 탑 */
export function recapNote(round: Pick<Round, "spills" | "laps">): string {
  const worst = slowest(round),
    spilt = round.spills === 0 ? "한 번도 안 엎었다" : `엎은 것 ${round.spills}번`;
  if (!worst) return spilt;
  const nth = worst.trip + 1,
    seconds = worst.seconds.toFixed(1);
  return `${spilt} · 제일 오래 든 ${nth}번째 탑 ${seconds}초`;
}
