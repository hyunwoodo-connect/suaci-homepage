import type { GameHost, RunningGame } from "@/activities/game";

import { Game } from "./Game";

/** 게임 틀이 부른다: 캔버스에서 게임을 돌리고, 틀이 시킬 것(한 번 더·계속 놀기·멈추기)을 돌려준다 */
export function start(canvas: HTMLCanvasElement, host: GameHost): RunningGame {
  const game = new Game(canvas, host);
  (globalThis as unknown as { __game: Game }).__game = game;
  void game.open();
  return {
    playAgain: () => game.playAgain(),
    keepPlaying: () => game.keepPlaying(),
    stop: () => game.stop(),
  };
}
