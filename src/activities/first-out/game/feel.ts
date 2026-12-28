/** 폰을 짧게 떤다(되는 기기에서만) */
export function buzz(ms: number) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ms);
}
