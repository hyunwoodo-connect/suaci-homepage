import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { HeroAct } from "./hero";
import type { Run } from "./run";
import type { ShotName } from "./stage";

// 지금의 판을 사람의 몸짓과 카메라의 자리로 옮긴다

/** 무엇을 하는 중: 첫 손길 기다리기 · 놀기 · 끝 화면 */
export type Phase = "ready" | "play" | "ending";

/** 배우는 줄 앞에 멈춰 서서 강아지와 기다리는 중인가 */
export function isStanding(run: Run): boolean {
  return run.isHeld && run.speed < 1.5;
}

/** 사람의 몸짓 */
export function actOf(phase: Phase, run: Run): HeroAct {
  if (phase === "ready") return "wait";
  if (phase === "ending") return run.speed < 3 ? "cheer" : "drag";
  if (run.down > 0) return "sit";
  if (isStanding(run)) return "wait";
  if (run.turbo > 0) return "fly";
  if (run.y > 0.02) return "kite";
  return run.duck > 0 ? "slide" : "drag";
}

/** 카메라의 자리 */
export function shotOf(phase: Phase, run: Run): ShotName {
  if (phase === "ready") return "wait";
  if (phase === "ending") return REDUCED_MOTION ? "fallen" : "finale";
  if (run.down > 0) return "fallen";
  return run.turbo > 0 ? "turbo" : "run";
}
