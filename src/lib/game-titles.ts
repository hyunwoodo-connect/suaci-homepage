import type { Locale } from "@/i18n/routing";

/** 게임 이름의 영어·일본어(놀거리 기록의 activityId 로 찾는다). 한국어 이름은 관리 툴의 기록이 정한다 */
const GAME_TITLES: Readonly<Record<string, Readonly<Record<Exclude<Locale, "ko">, string>>>> = {
  teum: { en: "Drift", ja: "すきま" },
  "clock-out": { en: "Clocking Out", ja: "お先に失礼します" },
  "skip-monday": { en: "Skip Monday", ja: "月曜日スキップ" },
  "five-more": { en: "5 More Minutes", ja: "あと5分だけ" },
  walkies: { en: "Walkies?", ja: "さんぽ行く人？" },
  "one-scoop": { en: "One More Scoop", ja: "もう一段！" },
  "till-lime": { en: "Until It's Lime", ja: "ライムになるまで" },
  "pop-pop": { en: "Pop Pop", ja: "プチプチ" },
  "do-not-disturb": { en: "Do Not Disturb", ja: "おやすみモード" },
  "to-do": { en: "Smash the To-Dos", ja: "やること全部こわす" },
  "toss-it": { en: "Crumple & Toss", ja: "丸めてポイ" },
  payday: { en: "Payday", ja: "給料日を守れ" },
  "sort-it": { en: "Let It Go", ja: "捨てるものは捨てよう" },
  "day-off": { en: "Day Off", ja: "有給とりました" },
  untangle: { en: "Tangled Day", ja: "からまった一日" },
  "full-face": { en: "Full Face", ja: "フルメイクで行きます" },
  "first-out": { en: "Move That Car", ja: "車、出します" },
  "robo-vac": { en: "The Robot's Got It", ja: "掃除はこの子が" },
  unbox: { en: "Package's Here", ja: "荷物が届いた" },
  "star-line": { en: "Stargazing?", ja: "星、見に行く？" },
  "no-lift": { en: "Elevator's Out", ja: "エレベーター故障中" },
  laundry: { en: "Laundry's Done!", ja: "洗濯おわり" },
  ramyeon: { en: "Water's Boiling", ja: "ラーメン作るよ" },
  "next-stop": { en: "Getting Off!", ja: "降ります！" },
  hoop: { en: "Starting Today", ja: "今日から運動" },
  karaoke: { en: "Friday Karaoke", ja: "金曜カラオケ" },
  "sock-pairs": { en: "Where's My Sock?", ja: "片方のくつ下どこ？" },
  "cart-run": { en: "Cart Run", ja: "カートでひとまわり" },
  snowball: { en: "Snow Day", ja: "雪が降ったから" },
  "skip-rope": { en: "Lunch Break Jump Rope", ja: "昼休みの大なわとび" },
  claw: { en: "I'm the Claw", ja: "わたしがクレーン" },
  "tee-off": { en: "I'm the Golf Ball", ja: "今日はわたしがボール" },
  "big-splash": { en: "Splash After Work", ja: "退勤後にドボン" },
};

/** 그 언어의 게임 이름. 옮긴 이름이 없으면 기록의 이름 그대로 */
export function gameTitle(activityId: string, recorded: string, locale: Locale): string {
  if (locale === "ko" || !Object.hasOwn(GAME_TITLES, activityId)) return recorded;
  return GAME_TITLES[activityId][locale];
}
