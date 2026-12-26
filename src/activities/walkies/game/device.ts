import { REDUCED_MOTION } from "@/lib/game-kit/theme";

/** 손에 짧게 떨림을 준다(ms) — 되는 기기에서만, 동작 줄이기면 하지 않는다 */
export function buzz(ms: number) {
  if (REDUCED_MOTION || !("vibrate" in navigator)) return;
  navigator.vibrate(ms);
}
