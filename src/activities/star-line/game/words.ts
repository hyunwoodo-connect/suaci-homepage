import type { Rng } from "./rng";
import type { Slip } from "./round";

// 게임이 하는 말. 옥상에 같이 올라간 친구가 옆에서 하는 말투로, 그 순간에 붙은 짧은 말만

/** 시작 전 안내 한 줄 */
export const TIP = "손 떼지 말고 한 번에 이어 봐";

/** 틀렸을 때 */
export const SLIP_WORDS: Readonly<Record<Slip, readonly string[]>> = {
  stuck: ["아 막혔다", "어 갈 데가 없네", "여기 막다른 길이네"],
  astray: ["거긴 선 없어", "선 따라가야지"],
  dropped: ["어 손 뗐다", "떼면 처음부터야"],
};

/** 알려 준 별이 아닌 데를 눌렀을 때 */
export const REFUSED_WORD = "반짝이는 별부터";
/** 여러 번 틀려서 시작 별을 알려 줄 때 */
export const HINT_WORD = "반짝이는 별에서 시작해 봐";
/** 시작 별을 더는 안 알려 주는 별자리가 떴을 때 */
export const NO_HINT_WORD = "이제 어디서 시작할지는 네가 찾아";
/** 하늘이 돌기 시작할 때 */
export const SPIN_WORD = "밤이 깊어서 하늘이 돈다";

/** 다 그린 별자리에 붙이는 이름(진짜 별자리가 아니라 오늘 하루에서 온 것) */
const NAMES: readonly string[] = [
  "치킨자리",
  "칼퇴자리",
  "늦잠자리",
  "월급자리",
  "이불자리",
  "라면자리",
  "주말자리",
  "연차자리",
  "떡볶이자리",
  "낮잠자리",
  "택배자리",
  "맥주자리",
];

/** 한 판에 쓸 별자리 이름을 섞어서 낸다(한 판 안에서는 안 겹친다) */
export function shuffleNames(rng: Rng): string[] {
  const names = [...NAMES];
  for (let i = names.length - 1; i > 0; i -= 1) {
    const scaled = rng() * (i + 1),
      j = Math.floor(scaled);
    [names[i], names[j]] = [names[j], names[i]];
  }
  return names;
}

/** 별자리를 다 그렸을 때의 한마디 */
export function namedWord(name: string): string {
  return `${name} 떴다`;
}

/** 끝 화면의 한 줄(기록에 따라) */
export function farewell(seconds: number): string {
  if (seconds < 45) return "별자리 박사네. 이제 눕자";
  if (seconds < 90) return "별 다 이었다. 이제 눕자";
  return "오래도 봤다. 이제 진짜 눕자";
}
