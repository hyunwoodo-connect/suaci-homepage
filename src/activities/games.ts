import type { GameModule } from "./game";
import { TEUM } from "./teum";
import { CLOCK_OUT } from "./clock-out";
import { SKIP_MONDAY } from "./skip-monday";
import { FIVE_MORE } from "./five-more";
import { WALKIES } from "./walkies";
import { ONE_SCOOP } from "./one-scoop";
import { TILL_LIME } from "./till-lime";
import { POP_POP } from "./pop-pop";
import { DO_NOT_DISTURB } from "./do-not-disturb";
import { TO_DO } from "./to-do";
import { TOSS_IT } from "./toss-it";
import { PAYDAY } from "./payday";
import { SORT_IT } from "./sort-it";
import { DAY_OFF } from "./day-off";
import { UNTANGLE } from "./untangle";
import { FULL_FACE } from "./full-face";
import { FIRST_OUT } from "./first-out";
import { ROBO_VAC } from "./robo-vac";
import { STAR_LINE } from "./star-line";
import { UNBOX } from "./unbox";
import { LAUNDRY } from "./laundry";
import { RAMYEON } from "./ramyeon";
import { SOCK_PAIRS } from "./sock-pairs";
import { NO_LIFT } from "./no-lift";
import { KARAOKE } from "./karaoke";
import { NEXT_STOP } from "./next-stop";
import { HOOP } from "./hoop";
import { CART_RUN } from "./cart-run";
import { SNOWBALL } from "./snowball";
import { SKIP_ROPE } from "./skip-rope";
import { CLAW } from "./claw";
import { TEE_OFF } from "./tee-off";
import { BIG_SPLASH } from "./big-splash";

// 게임 틀에 끼운 게임 모두. 새 게임은 여기 한 줄 — 놀이 목록(index.ts)과 게임 틀(GameShell)이 둘 다 이 표를 읽는다.
// 브라우저 묶음에도 들어가므로 여기서는 게임 코드를 바로 import 하지 않는다(각 게임의 load 가 따로 받는다)

const GAMES: Record<string, GameModule> = {
  [TEUM.id]: TEUM,
  [CLOCK_OUT.id]: CLOCK_OUT,
  [SKIP_MONDAY.id]: SKIP_MONDAY,
  [FIVE_MORE.id]: FIVE_MORE,
  [WALKIES.id]: WALKIES,
  [ONE_SCOOP.id]: ONE_SCOOP,
  [TILL_LIME.id]: TILL_LIME,
  [POP_POP.id]: POP_POP,
  [DO_NOT_DISTURB.id]: DO_NOT_DISTURB,
  [TO_DO.id]: TO_DO,
  [TOSS_IT.id]: TOSS_IT,
  [PAYDAY.id]: PAYDAY,
  [SORT_IT.id]: SORT_IT,
  [DAY_OFF.id]: DAY_OFF,
  [UNTANGLE.id]: UNTANGLE,
  [FULL_FACE.id]: FULL_FACE,
  [FIRST_OUT.id]: FIRST_OUT,
  [ROBO_VAC.id]: ROBO_VAC,
  [STAR_LINE.id]: STAR_LINE,
  [UNBOX.id]: UNBOX,
  [LAUNDRY.id]: LAUNDRY,
  [RAMYEON.id]: RAMYEON,
  [SOCK_PAIRS.id]: SOCK_PAIRS,
  [NO_LIFT.id]: NO_LIFT,
  [KARAOKE.id]: KARAOKE,
  [NEXT_STOP.id]: NEXT_STOP,
  [HOOP.id]: HOOP,
  [CART_RUN.id]: CART_RUN,
  [SNOWBALL.id]: SNOWBALL,
  [SKIP_ROPE.id]: SKIP_ROPE,
  [CLAW.id]: CLAW,
  [TEE_OFF.id]: TEE_OFF,
  [BIG_SPLASH.id]: BIG_SPLASH,
};

/** 놀거리 기록의 activityId 로 게임을 찾는다(게임 틀을 쓰지 않는 놀이·모르는 값은 undefined) */
export function getGame(activityId: string): GameModule | undefined {
  return Object.hasOwn(GAMES, activityId) ? GAMES[activityId] : undefined;
}

/** 게임 모두 — 놀이 목록이 게임마다 입구를 만든다 */
export function listGames(): readonly GameModule[] {
  return Object.values(GAMES);
}
