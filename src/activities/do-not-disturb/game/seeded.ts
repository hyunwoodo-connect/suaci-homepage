/** 그 판의 씨앗: 한국 날짜(YYYYMMDD)와 판 번호로 — 판마다 다른 알림이 나온다 */
export function roundSeed(now: Date, play: number): number {
  // 한국은 협정 세계시보다 9시간 빠르다
  const shifted = now.getTime() + 9 * 3600 * 1000,
    korea = new Date(shifted),
    day = korea.getUTCFullYear() * 10000 + (korea.getUTCMonth() + 1) * 100 + korea.getUTCDate();
  return day * 100 + (play % 100);
}

/** 화면을 열 때의 첫 판 번호(0..99) — 열 때마다 다른 판에서 시작한다 */
export function firstPlay(): number {
  const roll = Math.random() * 100;
  return Math.floor(roll);
}
