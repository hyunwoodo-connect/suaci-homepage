import * as THREE from "three";

import type { AvatarLook, BodyId, Locks, LookTab } from "./outfit";
import { assetKeyOf } from "./asset-keys";
import { Aura } from "./aura";
import {
  bodyOf,
  DEFAULT_LOOK,
  isPartTab,
  isPrint,
  isShimmer,
  lookAssetKeys,
  ownClothes,
  randomLook,
  settled,
  skinKey,
  withBody,
} from "./outfit";
import type { OutfitUniforms } from "./outfit-shader";
import type { PartSlot } from "./parts";
import { PART_SLOTS, partsOnlyFor } from "./parts";
import type { AvatarProfile } from "./profile";
import { rarityOf, wearsLegend } from "./rarity";
import type { RigHandle } from "./rig";

// 옷장: 지금 차림을 몸에 입히고(옷은 몸 셰이더 값, 소품은 뼈에 끼우기) 아바타 기록에 둔다(놀이마다 같이 쓰는 공용 기록 — lib/avatar).
// 기록을 읽은 뒤에 차림이 정해지고, 몸이 오면 입힌다. 무늬 그림은 입을 때 받는다(받는 사이 다른 것을 고르면 늦게 온 그림은 버린다)

/** 뼈대 있는 몸을 가진 것(놀이의 아바타): 몸이 오면(이미 왔으면 바로) 알린다 */
export interface RigOwner {
  whenRig(cb: (rig: RigHandle) => void): void;
}

/** 받아 온 에셋 하나(그림이면 texture 가 있다) */
type FetchedAsset = { kind: "texture"; texture: THREE.Texture } | { kind: "model" };

/** 무늬 그림을 받아 주는 곳(놀이의 에셋 창구가 이 모양을 맞춘다) */
export interface PrintSource {
  fetch(key: string): Promise<FetchedAsset>;
}

/** 한 벌을 통째로 입어 보는 중 — trying 이 이 값이다 */
export const SET_TRIAL = "set";

/** 되돌리기는 이만큼까지 */
const UNDO_MAX = 30;

/** 옷장을 만들 때 */
interface WardrobeOptions {
  /** 기록에 차림이 없는 사람(처음 온 사람)에게 처음 차림을 적어 둔다 — 꾸미기 씬에서 완성만 눌러도 넘어가게 */
  dressNewcomer: boolean;
  /** 0 이상 1 미만 난수 */
  rand: () => number;
  /** 아직 받지 못한 것(지금 — 놀이를 깨면 줄어든다). 고를 수 없고, 아무 차림에도 들지 않는다 */
  locks: () => Locks;
}

/** 지금 차림과 갈아입기 */
export class Wardrobe {
  /** 지금 차림(기록을 읽기 전에는 처음 차림) */
  look: AvatarLook = { ...DEFAULT_LOOK };
  /** 기록을 읽고 차림이 정해졌다 */
  readonly ready: Promise<void>;
  private readonly history: string[] = [];
  /** 잠긴 옷을 입어 보는 동안의 진짜 차림(기록에 있는 것). 입어 보는 중이 아니면 null */
  private kept: AvatarLook | null = null;
  /** 입어 보는 옷 */
  private tried: string | null = null;
  private rig: RigHandle | null = null;
  /** 칸마다 지금 끼운 부품 키(같은 것을 다시 끼우지 않게) */
  private readonly wearing: Partial<Record<PartSlot, string>> = {};
  /** 전설을 걸친 사람 둘레의 별가루 */
  private readonly aura = new Aura();
  private loader: PrintSource | null = null;
  /** 흰 점 하나 — 흰 윗옷은 이것을 무늬로 입는다 */
  private readonly white: THREE.Texture;
  /** 무늬 그림 받기(이름마다 한 번 — 실패하면 빼서 다음에 다시) */
  private readonly prints = new Map<string, Promise<THREE.Texture>>();

  constructor(
    private readonly outfit: OutfitUniforms,
    avatar: RigOwner,
    private readonly profile: AvatarProfile,
    private readonly options: WardrobeOptions,
  ) {
    this.white = outfit.uPrT.value;
    this.ready = profile.ready.then(() => this.takeSaved());
    void this.ready.then(() =>
      avatar.whenRig((rig) => {
        this.rig = rig;
        rig.hold.add(this.aura.points);
        this.putOn();
      }),
    );
  }

  /** 에셋 받는 창구를 단다(무늬 그림을 받는다) */
  useLoader(loader: PrintSource) {
    this.loader = loader;
    this.applyClothes();
  }

  /** 지금 차림이 받아야 할 에셋 키(첫 화면에 같이 받는다) */
  assetKeys(): string[] {
    return lookAssetKeys(this.look);
  }

  /** 섬의 한 벌을 통째로: 이사할 만큼 모았으면(isMine) 입고 이사하고, 아니면 입어만 본다 */
  wearSet(look: AvatarLook, isMine: boolean) {
    if (isMine) {
      this.endTrial();
      this.snap();
      this.look = { ...look };
      this.keep();
    } else {
      this.kept ??= { ...this.look };
      this.tried = SET_TRIAL;
      this.look = { ...look };
    }
    this.putOn();
  }

  /** 사는 섬만 옮긴다(빈 값은 처음 섬). 옷은 그대로 */
  moveTo(isle: string) {
    this.endTrial();
    // 살던 섬이면 옮길 것이 없다(되돌리기에 빈 걸음을 남기지 않는다)
    if (this.look.isle === isle) return;
    this.snap();
    this.look = { ...this.look, isle };
    this.keep();
  }

  /** 아직 받지 못한 것을 입어만 본다(기록에 남지 않는다 — endTrial 이나 다음에 고를 때 벗는다). 잠긴 것이 아니면 false */
  tryOn(tab: LookTab, value: string): boolean {
    if (!this.options.locks().has(value)) return false;
    this.kept ??= { ...this.look };
    this.tried = value;
    this.look = settled({ ...this.kept, [tab]: value }, tab);
    this.putOn();
    return true;
  }

  /** 입어 보던 것을 벗고 진짜 차림으로 돌아간다. 입어 보던 중이 아니면 false */
  endTrial(): boolean {
    if (!this.kept) return false;
    this.look = this.kept;
    this.kept = null;
    this.tried = null;
    this.putOn();
    return true;
  }

  /** 진짜 차림(입어 보는 중이면 그 전의 것) */
  get own(): Readonly<AvatarLook> {
    return this.kept ?? this.look;
  }

  /** 입어 보는 잠긴 옷(한 벌이면 SET_TRIAL, 입어 보는 중이 아니면 null) */
  get trying(): string | null {
    return this.tried;
  }

  /** 되돌릴 것이 있나(입어 보던 것을 벗는 것도 되돌리기다) */
  get canUndo(): boolean {
    return this.tried !== null || this.history.length > 0;
  }

  /** 한 탭의 것을 고른다(되돌리기에 남고 기록에 둔다). 이미 입은 것이거나 아직 받지 못한 것이면 false */
  pick(tab: LookTab, value: string): boolean {
    if (this.options.locks().has(value)) return false;
    const wasTrying = this.endTrial();
    const before = this.look,
      next = settled({ ...before, [tab]: value }, tab);
    // 의상 밑에 입고 있던 옷을 고르면 옷은 그대로여도 의상이 벗겨진다
    if (before[tab] === value && next.suit === before.suit) return wasTrying;
    this.snap();
    this.look = next;
    this.keep();
    if (isPartTab(tab)) {
      const changed = PART_SLOTS.filter((slot) => this.look[slot] !== before[slot]);
      for (const slot of changed) this.wearSlot(slot);
    } else {
      this.applyClothes();
      // 의상을 입고 있었으면 벗겨졌다(settled)
      this.wearSlot("suit");
    }
    this.aura.points.visible = wearsLegend(this.look);
    return true;
  }

  /** 몸을 고른다(되돌리기에 남는다). 몸마다 따로 입는 것은 벗어 둔 채로 기억하고, 그 몸이 마지막에 입었던 것을 꺼낸다 */
  chooseBody(body: BodyId) {
    this.endTrial();
    if (this.look.body === body) return;
    this.snap();
    const { record } = this.profile,
      left = bodyOf(this.look);
    const worn = { ...record.worn, [left]: ownClothes(this.look) };
    record.worn = worn;
    this.look = withBody(this.look, body, worn[body]);
    this.keep();
    this.putOn();
  }

  /** 다른 몸만 입는 옷 가운데 받아 놓고 아직 옷장에서 못 본 것이 있나 */
  get hasNewsOnOther(): boolean {
    const other = bodyOf(this.look) === "b" ? "a" : "b",
      seen = this.profile.record.seen ?? [];
    return this.earnedFor(other).some((item) => !seen.includes(item));
  }

  /** 지금 몸의 옷은 옷장에서 보았다고 적는다 */
  markSeen() {
    const { record } = this.profile,
      body = bodyOf(this.look),
      seen = new Set(record.seen),
      before = seen.size;
    for (const item of this.earnedFor(body)) seen.add(item);
    if (seen.size === before) return;
    record.seen = [...seen];
    void this.profile.commit();
  }

  /** 아무 차림이나 */
  shuffle() {
    this.endTrial();
    this.snap();
    const locks = this.options.locks();
    const { isle, body } = this.look,
      wearer = bodyOf(this.look);
    this.look = { ...randomLook(this.options.rand, locks, wearer), isle, body };
    this.keep();
    this.putOn();
  }

  /** 바로 앞 차림으로. 되돌릴 것이 없으면 false */
  undo(): boolean {
    if (this.endTrial()) return true;
    const last = this.history.pop();
    if (last === undefined) return false;
    this.look = JSON.parse(last) as AvatarLook;
    this.keep();
    this.putOn();
    return true;
  }

  /** 밖에서 바뀐 기록(계정에서 뒤늦게 내려온 차림)으로 갈아입는다. 그대로면 아무 일도 없다 */
  async refit() {
    await this.ready;
    this.endTrial();
    await this.profile.reload();
    const worn = JSON.stringify(this.look),
      saved = JSON.stringify(this.profile.record.look);
    if (saved === worn) return;
    this.takeSaved();
    this.clearHistory();
    this.putOn();
  }

  /** 되돌리기를 비운다(꾸미기 씬을 열 때마다 새로) */
  clearHistory() {
    this.history.length = 0;
  }

  /** 아직 한 번도 고르지 않은 사람인가 */
  get isNew(): boolean {
    return !this.profile.record.dressed;
  }

  /** 꾸미기 씬을 지났다고 기록한다 */
  markDressed() {
    if (this.profile.record.dressed) return;
    this.profile.record.dressed = true;
    void this.profile.commit();
  }

  /** 옷장을 열 때: 고를 수 있는 무늬 그림을 미리 받아 둔다(고르는 순간 바로 입게) */
  prefetchPrints(names: readonly string[]) {
    for (const name of names) this.withPrint(name, () => {});
  }

  // 옷과 소품을 지금 차림대로
  // 기록에 있는 차림으로. 없으면 처음 온 사람이다
  private takeSaved() {
    const saved = this.profile.record.look;
    if (saved) this.look = { ...saved };
    else if (this.options.dressNewcomer) {
      this.look = { ...DEFAULT_LOOK };
      this.keep();
    }
  }

  private putOn() {
    this.aura.points.visible = wearsLegend(this.look);
    this.applyClothes();
    for (const slot of PART_SLOTS) this.wearSlot(slot);
  }

  private wearSlot(slot: PartSlot) {
    const rig = this.rig;
    if (!rig) return;
    // 의상 칸은 겉몸이다: 의상을 벗으면 고른 몸이 남는다
    const key = slot === "suit" ? skinKey(this.look) : this.look[slot];
    if (this.wearing[slot] === key) return;
    this.wearing[slot] = key;
    if (key) rig.wear(key);
    else rig.strip(slot);
  }

  // 윗옷 무늬, 치마 무늬 또는 단색, 신발 색을 몸 셰이더 값으로
  private applyClothes() {
    const { top, bot, shoe } = this.look,
      u = this.outfit;
    u.uBrow.value = this.look.body === "b" ? 1 : 0;
    u.uTopFx.value = isShimmer(top) ? 1 : 0;
    u.uBotFx.value = isShimmer(bot) ? 1 : 0;
    const isPlainTop = top.startsWith("#");
    u.uPrTon.value = isPlainTop ? 1 : 0;
    if (isPlainTop) u.uPrT.value = this.white;
    if (isPrint(top))
      this.withPrint(top, (texture) => {
        if (this.look.top !== top) return;
        u.uPrT.value = texture;
        u.uPrTon.value = 1;
      });
    u.uPrBon.value = 0;
    if (isPrint(bot))
      this.withPrint(bot, (texture) => {
        if (this.look.bot !== bot) return;
        u.uPrB.value = texture;
        u.uPrBon.value = 1;
      });
    const isSkirtColor = bot.startsWith("#");
    u.uSkOn.value = isSkirtColor ? 1 : 0;
    if (isSkirtColor) u.uSkC.value.set(bot);
    u.uShOn.value = shoe ? 1 : 0;
    if (shoe) u.uShC.value.set(shoe);
  }

  // 무늬 그림: 받은 것은 두고 쓴다. 몸에 감기게 거울처럼 되풀이한다
  private withPrint(name: string, apply: (texture: THREE.Texture) => void) {
    const loader = this.loader;
    if (!loader) return;
    let job = this.prints.get(name);
    if (!job) {
      const key = assetKeyOf(name, "picture");
      job = loader.fetch(key).then((asset) => {
        if (asset.kind !== "texture") throw new Error(`${key} 는 그림이 아니다`);
        const t = asset.texture;
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
        t.needsUpdate = true;
        return t;
      });
      this.prints.set(name, job);
    }
    job.then(apply).catch((err) => {
      console.error("avatar print", name, err);
      this.prints.delete(name);
    });
  }

  // 그 몸만 입는 옷 가운데 받은 것(처음부터 있던 기본 옷은 빼고)
  private earnedFor(body: BodyId): string[] {
    const locks = this.options.locks();
    return partsOnlyFor(body).filter((item) => !locks.has(item) && rarityOf(item) !== "basic");
  }

  private snap() {
    const was = JSON.stringify(this.look);
    this.history.push(was);
    if (this.history.length > UNDO_MAX) this.history.shift();
  }

  private keep() {
    this.profile.record.look = { ...this.look };
    void this.profile.commit();
  }
}
