// 이 기기의 아바타와 계정의 아바타를 맞춘다. 규칙은 셋:
// 1. 계정에 차림이 있으면 계정이 이긴다 — 새 폰에서도 같은 아바타가 선다.
// 2. 주인이 이 기기에서 갈아입고 아직 올리지 못한 차림은 기기가 이긴다 — 이어서 올린다.
// 3. 남의 차림은 올리지도, 보이지도 않는다.
// 손님이 꾸민 차림(주인 없음)은 차림이 없는 계정으로 로그인하면 그 계정의 것이 된다

import { refreshApi } from "@/lib/api/refresh";
import { memberIdOf } from "@/lib/auth/member-id";
import { tokenStore } from "@/lib/auth/token-store";
import { readLook } from "@/lib/avatar/outfit";
import { emptyAvatarRecord, LocalAvatarStore } from "@/lib/avatar/record";
import type { MeRefresh } from "@/types";

/** 올리기는 한 줄로 — 잇달아 닫아도 나중 차림이 서버에 남는다 */
let pushing: Promise<void> = Promise.resolve();

/** 내 것을 받은 뒤: 이 기기의 아바타를 로그인한 사람(member)의 것으로 맞춘다. accountLook 은 계정에 있는 차림 */
export async function adoptAccountLook(
  member: string,
  accountLook: MeRefresh["look"],
): Promise<void> {
  const store = new LocalAvatarStore();
  const here = await store.load();
  const isMine = here.owner === member;
  if (isMine && here.look && !here.synced) {
    void pushLook();
    return;
  }
  const blank = emptyAvatarRecord();
  if (accountLook) {
    const look = readLook(accountLook);
    await store.save({ ...blank, look, dressed: true, owner: member, synced: true });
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

/* ─── 내부 ─────────────────────────── */

async function push(): Promise<void> {
  const token = tokenStore.getAccessToken();
  const member = token === null ? null : memberIdOf(token);
  if (member === null) return;
  const store = new LocalAvatarStore();
  const { look, owner, synced } = await store.load();
  if (!look || synced || owner !== member) return;
  await refreshApi.saveLook(look);
  // 올리는 사이에 또 갈아입었거나 주인이 바뀌었으면 표시하지 않는다
  const now = await store.load();
  const isSame = now.owner === member && JSON.stringify(now.look) === JSON.stringify(look);
  if (isSame) await store.save({ ...now, synced: true });
}
