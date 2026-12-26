/** 씨앗이 같으면 늘 같은 차례로 나오는 0..1 — 테스트에서 같은 판을 되풀이한다 */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
