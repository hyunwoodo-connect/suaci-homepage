// 랜덤박스에서 받은 옷: 박스는 서버가 뽑는다(lib/play-session). 여기는 이 기기가 받은 옷을 기억하는 자리다 —
// 손님이 받은 옷은 서버가 기기 토큰으로 맡아 두지만 옷장은 바로 풀려야 하고, 회원도 서버 답이 오기 전에 옷장이 열릴 수 있다.
// 무엇이 잠겼는지는 서버의 잠긴 옷 목록이 정하고(lib/refresh-state), 여기 적힌 것은 "이 기기에서는 풀렸다"일 뿐이다

import type { BoxPrize } from "@/types";

/** 이 기기에서 받은 옷장 칸을 두는 자리 */
export const PRIZES_KEY = "suaci.prizes";

/** 받은 것 가운데 옷장 칸을 이 기기에 남긴다. 저장을 막아 둔 브라우저면 false(옷장은 잠긴 채다) */
export function keepPrizes(prizes: readonly BoxPrize[]): boolean {
  const items = prizes.flatMap((prize) => (prize.kind === "item" ? [prize.item] : []));
  return keepItems(items);
}

/** 옷장 칸들을 이 기기에 남긴다(산 옷·계정에서 온 옷) */
export function keepItems(items: readonly string[]): boolean {
  const owned = readOwnedItems();
  for (const item of items) owned.add(item);
  try {
    const text = JSON.stringify({ v: 1, items: [...owned] });
    localStorage.setItem(PRIZES_KEY, text);
    return true;
  } catch {
    return false;
  }
}

/** 이 기기가 받아 둔 옷을 비운다 — 로그인해서 계정으로 옮겨진 뒤(다음에 이 기기로 들어오는 다른 사람에게 풀려 보이지 않게) */
export function clearItems(): void {
  try {
    localStorage.removeItem(PRIZES_KEY);
  } catch {
    // 저장을 막아 둔 브라우저 — 적어 둔 것도 없다
  }
}

/** 이 기기에서 받은 옷장 칸. 없거나 깨졌으면 빈 것 */
export function readOwnedItems(): Set<string> {
  try {
    const text = localStorage.getItem(PRIZES_KEY);
    if (!text) return new Set();
    const raw: unknown = JSON.parse(text);
    if (typeof raw !== "object" || raw === null || !("items" in raw)) return new Set();
    const items = (raw as { items: unknown }).items;
    if (!Array.isArray(items)) return new Set();
    return new Set(items.filter((v): v is string => typeof v === "string"));
  } catch {
    return new Set();
  }
}
