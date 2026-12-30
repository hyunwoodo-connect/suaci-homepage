import { REDUCED_MOTION } from "./theme";

/** 손끝에 짧은 진동(ms, 또는 울림·쉼의 차례). 못 하는 기기와 움직임 줄이기에서는 아무 일도 없다 */
export function buzz(pattern: number | readonly number[]) {
  if (REDUCED_MOTION || typeof navigator === "undefined") return;
  if (typeof navigator.vibrate !== "function") return;
  const beats = typeof pattern === "number" ? pattern : [...pattern];
  try {
    navigator.vibrate(beats);
  } catch {
    // 손짓 전이거나 막아 둔 브라우저 — 진동은 없어도 된다
  }
}
