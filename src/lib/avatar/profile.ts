import type { AvatarRecord, AvatarStore } from "./record";
import { emptyAvatarRecord, isBlankRecord } from "./record";

// 이번에 쓰는 아바타 기록: 처음에 읽어 두고(읽기 전에는 빈 기록), 바꾼 뒤 commit 으로 둔다.
// 공용 기록이 비어 있으면 다른 자리에 남은 기록(adopt)을 한 번 물어 옮겨 온다 —
// 아바타 기록을 놀이 기록 안에 두던 기기에서 그 차림을 잃지 않게

/** 이번에 쓰는 아바타 기록 */
export class AvatarProfile {
  /** 지금 기록(읽기 전에는 빈 기록) */
  record: AvatarRecord = emptyAvatarRecord();
  /** 기록을 다 읽었다(읽지 못했어도 빈 기록으로 끝난다) */
  readonly ready: Promise<void>;
  /** 마지막으로 읽었거나 쓴 차림 — 그 뒤에 다른 곳에서 바꿨는지 가른다 */
  private known = "null";

  /** adopt: 공용 기록이 비어 있을 때 대신 쓸, 다른 자리에 남은 기록(없으면 null) */
  constructor(
    private readonly store: AvatarStore,
    adopt?: () => AvatarRecord | null,
  ) {
    this.ready = store.load().then((loaded) => {
      const found = isBlankRecord(loaded) && adopt ? adopt() : null;
      this.record = found ?? loaded;
      this.known = JSON.stringify(loaded.look);
      if (found) void this.commit();
    });
  }

  /**
   * 바꾼 기록을 둔다. 읽은 뒤에 계정의 차림이나 다른 사람의 것으로 바뀌었으면 두지 않는다 — 여기 든 것은 옛 차림이다(reload 뒤부터 다시 둔다).
   * 같은 차림에 주인만 생겼으면 그 주인의 것으로 둔다
   */
  async commit(): Promise<void> {
    const kept = await this.store.load();
    const keptLook = JSON.stringify(kept.look),
      mine = JSON.stringify(this.record.look);
    const isHandedOver = kept.owner !== this.record.owner || kept.synced === true;
    if (keptLook !== this.known && isHandedOver) return;
    this.known = mine;
    if (kept.owner === undefined) delete this.record.owner;
    else this.record.owner = kept.owner;
    const isSame = keptLook === mine;
    // 갈아입었으면 계정의 차림과 달라진다 — 다시 올릴 때까지
    if (isSame && kept.synced) this.record.synced = true;
    else delete this.record.synced;
    await this.store.save(this.record);
  }

  /** 다른 곳에서 바꾼 기록을 다시 읽는다 */
  async reload() {
    this.record = await this.store.load();
    this.known = JSON.stringify(this.record.look);
  }
}
