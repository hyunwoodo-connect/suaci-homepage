import GameEntrance from "@/components/game/GameEntrance";

import { listGames } from "./games";
import { TAKE_FOUR } from "./take-four";
import type { ActivityModule } from "./types";

/** 게임 틀을 쓰는 게임의 입구는 모두 같다(GameEntrance) — 게임마다 입구를 다시 쓰지 않는다 */
const GAME_ACTIVITIES = listGames().map((game): ActivityModule => ({
  id: game.id,
  usesAvatar: game.usesAvatar,
  thumbnail: game.thumbnail,
  Entrance: GameEntrance,
  route() {
    return null;
  },
}));

const ACTIVITIES: Record<string, ActivityModule> = Object.fromEntries(
  [TAKE_FOUR, ...GAME_ACTIVITIES].map((activity) => [activity.id, activity]),
);

/** 놀거리 기록의 activityId로 놀이 모듈을 찾는다. */
export function getActivity(activityId: string): ActivityModule | undefined {
  return Object.hasOwn(ACTIVITIES, activityId) ? ACTIVITIES[activityId] : undefined;
}

/** 그 놀이가 내 아바타를 데리고 들어가나(모르는 놀이는 아니다) */
export function usesAvatar(activityId: string): boolean {
  return getActivity(activityId)?.usesAvatar === true;
}
