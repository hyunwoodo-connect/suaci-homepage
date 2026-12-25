import type { GameModule } from "./game";
import { TEUM } from "./teum";
import { CLOCK_OUT } from "./clock-out";

// 게임 틀에 끼운 게임 모두. 새 게임은 여기 한 줄 — 놀이 목록(index.ts)과 게임 틀(GameShell)이 둘 다 이 표를 읽는다.
// 브라우저 묶음에도 들어가므로 여기서는 게임 코드를 바로 import 하지 않는다(각 게임의 load 가 따로 받는다)

const GAMES: Record<string, GameModule> = { [TEUM.id]: TEUM, [CLOCK_OUT.id]: CLOCK_OUT };

/** 놀거리 기록의 activityId 로 게임을 찾는다(게임 틀을 쓰지 않는 놀이·모르는 값은 undefined) */
export function getGame(activityId: string): GameModule | undefined {
  return Object.hasOwn(GAMES, activityId) ? GAMES[activityId] : undefined;
}

/** 게임 모두 — 놀이 목록이 게임마다 입구를 만든다 */
export function listGames(): readonly GameModule[] {
  return Object.values(GAMES);
}
