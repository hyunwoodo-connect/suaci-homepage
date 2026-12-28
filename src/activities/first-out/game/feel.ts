/** 폰을 짧게 떤다(되는 기기에서만). 목록을 주면 떨고·쉬고를 번갈아 한다 */
export function buzz(ms: number | number[]) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ms);
}
