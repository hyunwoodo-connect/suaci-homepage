import type { GameGoal } from "../game";

/** '빨래 끝'의 목표: 옷장에 넣은 빨래(수는 rules 의 TRIPS — rules.test 가 지킨다). 틀이 "{name} N개를 모으면…" 꼴로 쓴다 */
export const LAUNDRY_GOAL: GameGoal = {
  picture: "/events/laundry/basket.svg",
  name: { ko: "옷장에 넣은 빨래", en: "Laundry put away", ja: "片づけた洗濯物" },
  count: 5,
};
