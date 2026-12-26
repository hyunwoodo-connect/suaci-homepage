// refresh 의 지금 상태(잠긴 옷 · 내 포인트와 옷)를 화면들이 같이 본다 — refresh 화면의 아바타·포인트·가게와 게임 틀이 한 벌을 쓴다.
// React 밖(꾸미기 씬·게임)에서도 지금 잠긴 칸을 바로 물어야 해서 모듈에 두고, React 는 useSyncExternalStore 로 읽는다.
// 잠긴 옷 목록은 이 기기에도 적어 둔다 — 다음에 열 때 서버 답보다 먼저 옷장이 열려도 잠긴 칸이 풀려 보이지 않게

import { refreshApi } from "@/lib/api/refresh";
import type { Locks } from "@/lib/avatar/outfit";
import { readLook } from "@/lib/avatar/outfit";
import { emptyAvatarRecord, LocalAvatarStore } from "@/lib/avatar/record";
import { tokenStore } from "@/lib/auth/token-store";
import { readOwnedItems } from "@/lib/prize-box";
import type { LockedItem, MeRefresh } from "@/types";

/** 화면이 읽는 한 장 */
export interface RefreshSnapshot {
  /** 서버에서 한 번이라도 받아 왔나 */
  isLoaded: boolean;
  /** 잠긴 옷 모두 */
  locked: readonly LockedItem[];
  /** 로그인한 사람의 것. 손님이거나 받지 못했으면 null */
  me: MeRefresh | null;
  /** 로그인한 사람의 것을 받는 중인가(받는 중과 받지 못함을 가른다) */
  isMeLoading: boolean;
}

/** 이 기기에 적어 두는 잠긴 옷 목록의 자리 */
export const LOCKS_KEY = "suaci.locks";

const EMPTY: RefreshSnapshot = { isLoaded: false, locked: [], me: null, isMeLoading: false };
/** 서버 답을 기다려 주는 가장 긴 시간 — 넘으면 이 기기에 적어 둔 지난 목록으로 간다 */
const WAIT_MS = 3000;

let snapshot: RefreshSnapshot = EMPTY;
let loading: Promise<void> | null = null;
/** 지금 받는 것(또는 마지막으로 받은 것)이 누구의 것인가 — 로그인 토큰. 손님이면 null, 받은 적 없으면 undefined */
let owner: string | null | undefined;
const listeners = new Set<() => void>();

/** useSyncExternalStore 의 구독 */
export function subscribeRefresh(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 지금 상태(바뀔 때만 새 객체) */
export function refreshSnapshot(): RefreshSnapshot {
  return snapshot;
}

/** 서버가 그릴 때의 상태 — 아직 아무것도 모른다 */
export function serverRefreshSnapshot(): RefreshSnapshot {
  return EMPTY;
}

/**
 * 잠긴 옷과 (로그인했으면) 내 것을 받아 온다. 같이 부르면 한 번만 간다. 실패해도 던지지 않는다 —
 * 잠긴 옷은 이 기기에 적어 둔 지난 목록으로 두고, 내 것은 없는 것으로 둔다(화면은 손님처럼 보인다)
 */
export function loadRefresh(): Promise<void> {
  // 받는 도중에 로그인한 사람이 바뀌었으면 그 답은 옛 사람의 것이다 — 끝난 뒤에 한 번 더 받는다
  if (loading && owner !== tokenStore.getAccessToken()) return reloadRefresh();
  loading ??= fetchAll().finally(() => {
    loading = null;
  });
  return loading;
}

/** 지금 받는 것이 끝난 뒤에 새로 받는다 — 서버의 내 것이 방금 바뀌었을 때(손님 것 옮기기·옷 받기 실패 뒤) */
export function reloadRefresh(): Promise<void> {
  const before = loading ?? Promise.resolve();
  const next: Promise<void> = before.then(fetchAll).finally(() => {
    if (loading === next) loading = null;
  });
  loading = next;
  return next;
}

/** loadRefresh 를 기다리되 오래 걸리면 놓아준다 — 게임과 아바타가 느린 서버에 붙잡히지 않게 */
export function loadRefreshSoon(): Promise<void> {
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, WAIT_MS));
  const loaded = loadRefresh();
  return Promise.race([loaded, timeout]);
}

/** 지금 잠긴 칸(옷 id → 받는 곳 이름): 잠긴 옷 가운데 이 기기에서도 계정에서도 받지 못한 것 */
export function currentLocks(): Locks {
  const locked = snapshot.isLoaded ? snapshot.locked : readStoredLocks();
  const owned = readOwnedItems();
  for (const item of snapshot.me?.owned ?? []) owned.add(item);
  const locks = new Map<string, string>();
  for (const { item, source } of locked) if (!owned.has(item)) locks.set(item, source);
  return locks;
}

/** 내 것을 고쳐 적는다(보상·옷 사기·이름 바꾸기 뒤). 손님이면 아무 일도 없다 */
export function patchMe(patch: Partial<MeRefresh>): void {
  if (!snapshot.me) return;
  publish({ ...snapshot, me: { ...snapshot.me, ...patch } });
}

/** 계정이 방금 받은 옷을 더해 적는다(박스에서 나온 것) */
export function addOwned(items: readonly string[]): void {
  if (!snapshot.me || items.length === 0) return;
  const owned = new Set([...snapshot.me.owned, ...items]);
  patchMe({ owned: [...owned] });
}

/** 가진 포인트만 고쳐 적는다 */
export function patchBalance(balance: number): void {
  if (!snapshot.me) return;
  patchMe({ points: { ...snapshot.me.points, balance } });
}

/** 이 기기의 옷이 바뀌었다(박스에서 받음)고 알린다 — 잠긴 칸을 다시 세게 한다 */
export function touchRefresh(): void {
  publish({ ...snapshot });
}

/** 테스트가 상태를 비울 때 */
export function resetRefresh(): void {
  snapshot = EMPTY;
  loading = null;
  owner = undefined;
}

/* ─── 내부 ─────────────────────────── */

async function fetchAll(): Promise<void> {
  const who = tokenStore.getAccessToken();
  // 사람이 바뀌었으면 앞사람의 포인트와 옷을 먼저 치운다 — 새 답이 올 때까지 남의 것이 보이지 않게
  const kept = owner === who ? snapshot.me : null;
  owner = who;
  publish({ ...snapshot, me: kept, isMeLoading: who !== null });
  const [locked, me] = await Promise.all([
    refreshApi.locks().catch(() => null),
    who === null ? null : refreshApi.me().catch(() => null),
  ]);
  if (locked) storeLocks(locked);
  // 기다리는 사이에 사람이 바뀌었으면 이 답은 버린다(loadRefresh 가 이어서 다시 받는다)
  if (tokenStore.getAccessToken() !== who) return;
  // 화면에 알리기 전에 — 이 답을 기다리던 아바타와 게임이 곧바로 기기의 차림을 읽는다
  if (me) await adoptLook(me.look);
  const known = locked ?? readStoredLocks();
  publish({ isLoaded: true, locked: known, me, isMeLoading: false });
}

// 이 기기의 아바타를 로그인한 사람의 것으로 맞춘다 — 새 폰에서도 같은 아바타가 서고, 앞서 로그인했던 사람의 차림이 남지 않는다.
// 이 기기에서 직접 꾸미고 아직 계정에 올리지 않은 차림은 덮지 않는다(처음 온 사람에게 입힌 아무 차림은 꾸민 것이 아니다)
async function adoptLook(look: MeRefresh["look"]): Promise<void> {
  const store = new LocalAvatarStore();
  const { dressed, synced } = await store.load();
  if (dressed && !synced) return;
  const blank = emptyAvatarRecord();
  if (look) {
    const theirs = readLook(look);
    await store.save({ ...blank, look: theirs, dressed: true, synced: true });
  } else if (synced) await store.save(blank);
}

function publish(next: RefreshSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

function storeLocks(locked: readonly LockedItem[]): void {
  try {
    const text = JSON.stringify({ v: 1, locked });
    localStorage.setItem(LOCKS_KEY, text);
  } catch {
    // 저장을 막아 둔 브라우저 — 다음에는 서버 답을 기다린다
  }
}

function readStoredLocks(): LockedItem[] {
  try {
    const text = localStorage.getItem(LOCKS_KEY);
    if (!text) return [];
    const raw: unknown = JSON.parse(text);
    if (typeof raw !== "object" || raw === null || !("locked" in raw)) return [];
    const locked = (raw as { locked: unknown }).locked;
    return Array.isArray(locked) ? locked.filter(isLockedItem) : [];
  } catch {
    return [];
  }
}

function isLockedItem(v: unknown): v is LockedItem {
  if (typeof v !== "object" || v === null) return false;
  const row = v as Record<string, unknown>;
  return typeof row.item === "string" && typeof row.source === "string";
}
