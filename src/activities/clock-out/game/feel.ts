// 손에 오는 느낌: 폰의 진동. 못 떠는 기기(아이폰 사파리 등)에서는 아무 일도 없다

/** 폰을 떤다(ms, 또는 떨기·쉬기를 번갈아 적은 것) */
export function buzz(pattern: number | number[]) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // 손짓 전이거나 막아 둔 브라우저 — 진동은 없어도 된다
  }
}
