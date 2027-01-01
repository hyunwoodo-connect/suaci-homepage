// 이 기기의 아바타와 계정의 아바타를 맞춘다. 규칙은 셋:
// 1. 계정에 차림이 있으면 계정이 이긴다 — 새 폰에서도 같은 아바타가 선다.
// 2. 주인이 이 기기에서 갈아입고 아직 올리지 못한 차림은 기기가 이긴다 — 이어서 올린다.
// 3. 남의 차림은 올리지도, 보이지도 않는다.
// 손님이 꾸민 차림(주인 없음)은 차림이 없는 계정으로 로그인하면 그 계정의 것이 된다.
// 꾸미기를 마친 적 없는 차림(처음 온 사람에게 입힌 아무 차림)은 고른 것이 아니라 올리지 않는다

import { refreshApi } from "@/lib/api/refresh";
import { memberIdOf } from "@/lib/auth/member-id";
import { tokenStore } from "@/lib/auth/token-store";
import { readLook } from "@/lib/avatar/outfit";
import { emptyAvatarRecord, LocalAvatarStore } from "@/lib/avatar/record";
import type { MeRefresh } from "@/types";

/** 올리기는 한 줄로 — 잇달아 닫아도 나중 차림이 서버에 남는다 */
let pushing: Promise<void> = Promise.resolve();
/** 계정의 차림이 바뀔 수 있었던 횟수 — 올리기를 시작할 때와 끝낼 때 센다 */
let changes = 0;
/** 로그아웃할 때 못 올린 차림을 올려 보는 가장 긴 시간 */
const LAST_PUSH_MS = 1500;

/** 내 것을 묻기 전에 찍어 두는 표 — 답이 오는 사이에 차림을 올렸으면 그 답의 차림은 옛것이다 */
export function lookStamp(): number {
  return changes;
}

/** 내 것을 받은 뒤: 이 기기의 아바타를 로그인한 사람(member)의 것으로 맞춘다. accountLook 은 계정에 있는 차림, stamp 는 묻기 전의 표 */
export async function adoptAccountLook(
  member: string,
  accountLook: MeRefresh["look"],
  stamp: number,
): Promise<void> {
  const store = new LocalAvatarStore();
  const here = await store.load();
  const isMine = here.owner === member;
  if (isMine && here.dressed && here.look && !here.synced) {
    void pushLook();
    return;
  }
  if (stamp !== changes) return;
  const blank = emptyAvatarRecord();
  if (accountLook) {
    const look = readLook(accountLook);
    // 몸마다 벗어 둔 것과 본 옷은 계정에 없다 — 같은 사람의 기기면 지킨다
    const kept = isMine ? { ...here, ...blank } : blank;
    await store.save({ ...kept, look, dressed: true, owner: member, synced: true });
    return;
  }
  if (here.owner !== undefined && !isMine) {
    await store.save({ ...blank, owner: member });
    return;
  }
  await store.save({ ...here, owner: member });
  if (here.dressed) void pushLook();
}

/** 지금 차림을 계정에 올린다 — 로그인한 사람의 차림일 때만. 실패해도 조용히 지나간다(다음에 열 때 이어서 올린다) */
export function pushLook(): Promise<void> {
  pushing = pushing.then(push).catch(() => {});
  return pushing;
}

/** 로그아웃·탈퇴: 이 기기에서 그 사람의 차림을 치운다(못 올린 것이 있으면 토큰이 살아 있을 때 먼저 올려 본다) */
export async function forgetMemberLook(): Promise<void> {
  // 이미 물어 둔 내 것의 답이 뒤늦게 와서 치운 차림을 다시 쓰지 못하게
  changes += 1;
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, LAST_PUSH_MS)),
    pushed = pushLook();
  await Promise.race([pushed, timeout]);
  const store = new LocalAvatarStore();
  const { owner } = await store.load();
  if (owner === undefined) return;
  const blank = emptyAvatarRecord();
  await store.save(blank);
}

/* ─── 내부 ─────────────────────────── */

async function push(): Promise<void> {
  const token = tokenStore.getAccessToken();
  const member = token === null ? null : memberIdOf(token);
  if (member === null) return;
  const store = new LocalAvatarStore();
  const { look, dressed, owner, synced } = await store.load();
  if (!look || !dressed || synced || owner !== member) return;
  changes += 1;
  await refreshApi.saveLook(look).finally(() => {
    changes += 1;
  });
  // 올리는 사이에 또 갈아입었거나 주인이 바뀌었으면 표시하지 않는다
  const now = await store.load();
  const isSame = now.owner === member && JSON.stringify(now.look) === JSON.stringify(look);
  if (isSame) await store.save({ ...now, synced: true });
}
