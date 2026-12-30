import type { Round } from "./rules";
import { slowest } from "./rules";

// 깬 뒤의 말: 앉아 쉬는 장면에 크게 띄우는 한 줄과, 결과 화면에 적히는 그 판의 한 줄

/** 엎은 수를 말로(열 번까지) */
const TIMES = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열"] as const;

/** 앉아 쉬는 장면에 크게 띄우는 한 줄 — 두 줄로 나눠 적는다(줄바꿈 글자로 나눈다. 좁은 화면에서 한 글자만 떨어지지 않게).
 * 가장 오래 걸린 탑을 탓하되, 그 탑에서 실제로 있었던 일만 탓한다. 탓할 것이 없으면 엎은 수를 말한다 */
export function restLine(round: Pick<Round, "spills" | "laps" | "marks">): string {
  const worst = slowest(round),
    mark = worst ? round.marks[worst.trip] : undefined,
    nth = worst ? worst.trip + 1 : 1;
  if (mark?.late) return `${nth}번째 탑,\n문만 가만있었어도`;
  if (mark?.dark) return `${nth}번째 탑,\n불만 안 나갔어도`;
  if (mark?.cat) return `${nth}번째 탑,\n고양이만 아니었어도`;
  if (mark?.toy) return `${nth}번째 탑,\n오리만 없었어도`;
  if (round.spills === 0) return "오늘 갠 것 중\n제일 반듯한 건 나";
  const said = TIMES[round.spills],
    times = said ? `${said} 번` : `${round.spills}번`;
  return `${times} 엎고도\n다 넣었다`;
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
