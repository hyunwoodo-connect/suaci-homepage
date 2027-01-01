import * as THREE from "three";

import { style } from "@/lib/game-kit/dom";
import { onScreen } from "@/lib/game-kit/pops";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Stick } from "./hud";
import { PULL } from "./hud";
import { distance } from "./math";
import type { Round } from "./rules";
import { SUNK } from "./snowball";

// 첫 시범: 사람 아래 빈 눈밭을 누르면 고리가 생기고, 눈사람 자리 쪽으로 끌면 손잡이가 늘어난다. 실제 손잡이와 같은 모양이다

/** 한 번의 시범(초) */
const LOOP = 2.4;
const feet = new THREE.Vector3();

/** 시범을 그릴 곳 */
export interface DemoView {
  hand: HTMLElement;
  stick: Stick;
  canvas: HTMLCanvasElement;
  camera: THREE.Camera;
}

/** 첫 자리 쪽으로 끄는 손을 그린다. time: 흐른 시간(초) */
export function showDemo(view: DemoView, time: number, round: Round) {
  const { hand, stick, canvas, camera } = view,
    { ball, site } = round,
    wide = canvas.clientWidth,
    tall = canvas.clientHeight;
  feet.set(ball.x, -SUNK, ball.z);
  const foot = onScreen(feet, camera, canvas),
    lowest = tall - 150,
    below = foot.y + 84,
    under = Math.min(lowest, below),
    at = wide > tall ? { x: foot.x + 170, y: tall * 0.5 } : { x: foot.x, y: under },
    far = distance(ball, site) || 1,
    wayX = (site.x - ball.x) / far,
    wayY = (site.z - ball.z) / far,
    phase = REDUCED_MOTION ? 0.6 : (time / LOOP) % 1,
    pressed = THREE.MathUtils.smoothstep(phase, 0.06, 0.18),
    pulled = THREE.MathUtils.smoothstep(phase, 0.24, 0.52),
    gone = THREE.MathUtils.smoothstep(phase, 0.86, 0.97),
    pullX = wayX * PULL * pulled,
    pullY = wayY * PULL * pulled,
    shown = pressed * (1 - gone),
    size = 1.5 - pressed * 0.5,
    ringShown = shown * 0.6;
  stick.show(at, pullX, pullY, ringShown, size);
  // 손끝이 손잡이 가운데에 온다
  const left = at.x + pullX - 22,
    top = at.y + pullY - 4;
  style(hand, {
    opacity: `${1 - gone}`,
    transform: `translate(${left}px, ${top}px)`,
  });
}
