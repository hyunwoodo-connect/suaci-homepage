import { Group } from "three";
import { describe, expect, it } from "vitest";

import { DEFAULT_LOOK, optionsFor } from "./outfit";
import { blankOutfit } from "./outfit-shader";
import { AvatarProfile } from "./profile";
import { emptyAvatarRecord, MemoryAvatarStore } from "./record";
import type { RigHandle } from "./rig";
import type { RigOwner } from "./wardrobe";
import { dressAs } from "./sets";
import { SET_TRIAL, Wardrobe } from "./wardrobe";

/** 몸이 바로 오는 아바타와, 끼우고 뺀 것을 적는 뼈대 */
function setup(
  saved: Partial<ReturnType<typeof emptyAvatarRecord>> = {},
  dressNewcomer = true,
  locks = new Map<string, string>(),
  rand = () => 0,
) {
  const calls: string[] = [];
  const rig = {
    wear: (k: string) => calls.push(`+${k}`),
    strip: (slot: string) => calls.push(`-${slot}`),
    hold: new Group(),
  } as unknown as RigHandle;
  const avatar = { whenRig: (cb: (r: RigHandle) => void) => cb(rig) } as RigOwner;
  const store = new MemoryAvatarStore({ ...emptyAvatarRecord(), ...saved });
  const profile = new AvatarProfile(store);
  const outfit = blankOutfit();
  const wardrobe = new Wardrobe(outfit, avatar, profile, {
    dressNewcomer,
    rand,
    locks: () => locks,
  });
  return { wardrobe, profile, calls, outfit };
}

describe("Wardrobe · 아바타 기록", () => {
  /** 몸이 바로 오는 아바타 */
  const avatar = {
    whenRig: (cb: (r: RigHandle) => void) =>
      cb({ wear() {}, strip() {}, hold: new Group() } as unknown as RigHandle),
  } as RigOwner;
  const options = { dressNewcomer: true, rand: () => 0, locks: () => new Map<string, string>() };

  it("공용 기록은 비었지만 다른 자리에 차림이 남아 있던 사람 → 그 차림을 입는다(처음 온 사람의 아무 차림으로 덮지 않는다)", async () => {
    const old = { ...emptyAvatarRecord(), look: { ...DEFAULT_LOOK, hand: "bag" }, dressed: true };
    const store = new MemoryAvatarStore();
    const profile = new AvatarProfile(store, () => old);
    const wardrobe = new Wardrobe(blankOutfit(), avatar, profile, options);
    await wardrobe.ready;
    const kept = await store.load();
    expect([wardrobe.look, profile.record.dressed, kept]).toEqual([old.look, true, old]);
  });

  it("꾸민 적: 처음에는 false, markDressed 뒤로는 true 이고 기록에 남는다", async () => {
    const store = new MemoryAvatarStore();
    const profile = new AvatarProfile(store);
    const wardrobe = new Wardrobe(blankOutfit(), avatar, profile, options);
    await wardrobe.ready;
    const before = profile.record.dressed;
    wardrobe.markDressed();
    await profile.commit();
    const kept = await store.load();
    expect([before, profile.record.dressed, kept.dressed]).toEqual([false, true, true]);
  });

  it("refit: 계정에서 내려온 차림으로 갈아입고, 그 뒤에 고른 것은 그 차림 위에 남는다", async () => {
    const store = new MemoryAvatarStore();
    const profile = new AvatarProfile(store);
    const wardrobe = new Wardrobe(blankOutfit(), avatar, profile, options);
    await wardrobe.ready;
    const look = { ...DEFAULT_LOOK, hand: "bag" };
    await store.save({ v: 1, look, dressed: true, owner: "b", synced: true });
    await wardrobe.refit();
    wardrobe.pick("hair", "scarf");
    await profile.commit();
    const kept = await store.load();
    expect([kept.look?.hand, kept.look?.hair, kept.owner]).toEqual(["bag", "scarf", "b"]);
  });
});

describe("Wardrobe", () => {
  it("기록에 차림이 없으면 → 누구나 같은 처음 차림을 입고 기록에 둔다, 몸이 오면 칸마다 끼운다", async () => {
    const { wardrobe, profile, calls } = setup();
    await wardrobe.ready;
    expect([wardrobe.look, profile.record.look]).toEqual([DEFAULT_LOOK, DEFAULT_LOOK]);
    expect(calls).toEqual([
      "-suit",
      "+hair_bob",
      "-hat",
      "-face",
      "-ear",
      "-back",
      "-waist",
      "-hand",
      "-board",
      "-pet",
    ]);
  });

  it("저장된 차림 → 그대로 입는다(아무 차림으로 바꾸지 않는다)", async () => {
    const look = { ...DEFAULT_LOOK, hand: "bag", bot: "#ff8fbd" };
    const { wardrobe, outfit } = setup({ look });
    await wardrobe.ready;
    expect(wardrobe.look).toEqual(look);
    expect([outfit.uSkOn.value, `#${outfit.uSkC.value.getHexString()}`]).toEqual([1, "#ff8fbd"]);
  });

  it("이미 입은 것을 다시 고르면 → false, 되돌리기에 남지 않는다", async () => {
    const { wardrobe } = setup({ look: { ...DEFAULT_LOOK } });
    await wardrobe.ready;
    expect(wardrobe.pick("hand", "bouquet")).toBe(true);
    expect(wardrobe.pick("hand", "bouquet")).toBe(false);
    expect(wardrobe.undo()).toBe(true);
    expect(wardrobe.look.hand).toBe("");
    expect(wardrobe.undo()).toBe(false);
  });

  it("망토를 걸치면 → 뚫고 나오는 허리 고리를 벗고, 고리를 걸면 망토를 벗는다", async () => {
    const { wardrobe } = setup({ look: { ...DEFAULT_LOOK, waist: "tutu" } });
    await wardrobe.ready;
    wardrobe.pick("back", "moon_cape");
    const caped = [wardrobe.look.back, wardrobe.look.waist];
    wardrobe.pick("waist", "tutu");
    expect([caped, [wardrobe.look.back, wardrobe.look.waist]]).toEqual([
      ["moon_cape", ""],
      ["", "tutu"],
    ]);
  });

  it("되돌리면 → 바뀐 칸만 다시 끼운다", async () => {
    const { wardrobe, calls } = setup({ look: { ...DEFAULT_LOOK } });
    await wardrobe.ready;
    wardrobe.pick("hair", "scarf");
    calls.length = 0;
    wardrobe.undo();
    expect(calls).toEqual(["+hair_bob"]);
  });

  it("아직 받지 못한 것을 고르면 → false, 차림도 기록도 그대로", async () => {
    const locks = new Map([["board", "틈"]]);
    const { wardrobe, profile } = setup({ look: { ...DEFAULT_LOOK } }, true, locks);
    await wardrobe.ready;
    expect(wardrobe.pick("board", "board")).toBe(false);
    expect([wardrobe.look.board, profile.record.look?.board]).toEqual(["", ""]);
  });

  it("받은 뒤에는(잠금이 풀리면) → 고를 수 있다", async () => {
    const locks = new Map([["board", "틈"]]);
    const { wardrobe } = setup({ look: { ...DEFAULT_LOOK } }, true, locks);
    await wardrobe.ready;
    locks.delete("board");
    expect(wardrobe.pick("board", "board")).toBe(true);
  });

  it("아무거나·처음 온 사람의 차림 → 아직 받지 못한 것은 들지 않는다", async () => {
    const locks = new Map([["board", "틈"]]);
    const { wardrobe } = setup({}, true, locks, () => 0.999);
    await wardrobe.ready;
    const first = wardrobe.look.board;
    wardrobe.shuffle();
    expect([first, wardrobe.look.board]).toEqual(["", ""]);
  });

  it("이미 입고 있던 것은 → 잠겨 있어도 그대로 입고 있다", async () => {
    const locks = new Map([["board", "틈"]]);
    const look = { ...DEFAULT_LOOK, board: "board" };
    const { wardrobe } = setup({ look }, true, locks);
    await wardrobe.ready;
    expect(wardrobe.look.board).toBe("board");
  });
});

describe("Wardrobe · 입어 보기", () => {
  const locks = new Map([["angel_wings", "빨래 끝"]]);
  const saved = { look: { ...DEFAULT_LOOK }, dressed: true };

  it("잠긴 옷을 입어 보면 → 몸에는 걸치지만 기록에는 남지 않고, 그만두면 벗는다", async () => {
    const { wardrobe, profile, calls } = setup(saved, true, locks);
    await wardrobe.ready;
    const tried = wardrobe.tryOn("back", "angel_wings");
    const during = [wardrobe.look.back, profile.record.look?.back];
    wardrobe.endTrial();
    expect([tried, during, wardrobe.look.back, calls.slice(-2)]).toEqual([
      true,
      ["angel_wings", ""],
      "",
      ["+angel_wings", "-back"],
    ]);
  });

  it("입어 보다가 가진 옷을 고르면 → 입어 보던 것은 벗고 고른 것만 기록된다", async () => {
    const { wardrobe, profile } = setup(saved, true, locks);
    await wardrobe.ready;
    wardrobe.tryOn("back", "angel_wings");
    wardrobe.pick("top", "daisy");
    const look = profile.record.look;
    expect([look?.top, look?.back, wardrobe.look.back]).toEqual(["daisy", "", ""]);
  });

  it("한 벌을 입어 보면 → 섬까지 바뀌지만 기록은 그대로, 다 모았으면 이사한 것으로 남는다", async () => {
    const { wardrobe, profile } = setup(saved, true, locks);
    await wardrobe.ready;
    const set = dressAs(wardrobe.own, "cloudtop");
    wardrobe.wearSet(set, false);
    const trying = [wardrobe.look.isle, wardrobe.trying, profile.record.look?.isle];
    wardrobe.endTrial();
    const after = [wardrobe.look.isle, wardrobe.trying];
    wardrobe.wearSet(set, true);
    const moved = profile.record.look?.isle;
    wardrobe.moveTo("");
    expect([trying, after, moved, wardrobe.look.isle, wardrobe.look.back]).toEqual([
      ["cloudtop", SET_TRIAL, ""],
      ["", null],
      "cloudtop",
      "",
      "angel_wings",
    ]);
  });

  it("잠기지 않은 옷 → 입어 보기가 아니다", async () => {
    const { wardrobe } = setup(saved, true, locks);
    await wardrobe.ready;
    expect(wardrobe.tryOn("top", "daisy")).toBe(false);
  });

  it("의상 밑에 입고 있던 옷을 고르면 → 옷은 그대로이고 의상만 벗겨진다", async () => {
    const { wardrobe } = setup({ look: { ...DEFAULT_LOOK, suit: "suit_robe" } });
    await wardrobe.ready;
    expect(wardrobe.pick("top", DEFAULT_LOOK.top)).toBe(true);
    expect([wardrobe.look.suit, wardrobe.look.top]).toEqual(["", DEFAULT_LOOK.top]);
  });

  it("몸을 바꾸면 → 머리는 그 몸의 것으로 바뀌고 모자는 그대로이며, 되돌릴 수 있다", async () => {
    const { wardrobe, calls } = setup({ look: { ...DEFAULT_LOOK, hat: "crown" } });
    await wardrobe.ready;
    wardrobe.chooseBody("b");
    expect([wardrobe.look.body, wardrobe.look.hair, wardrobe.look.hat]).toEqual([
      "b",
      "hair_crop",
      "crown",
    ]);
    expect(calls).toContain("+body_b");
    wardrobe.undo();
    expect(wardrobe.look.hair).toBe("hair_bob");
  });
});

describe("Wardrobe · 몸마다 제 것", () => {
  it("몸을 바꿨다가 돌아오면 → 그 몸이 마지막에 입었던 머리·아래옷·허리로", async () => {
    const look = { ...DEFAULT_LOOK, body: "a", hair: "hair_pony", bot: "rose", waist: "tutu" };
    const { wardrobe } = setup({ look });
    await wardrobe.ready;
    const worn = () => [wardrobe.look.hair, wardrobe.look.bot, wardrobe.look.waist];
    wardrobe.chooseBody("b");
    const first = worn();
    wardrobe.pick("hair", "hair_perm");
    wardrobe.pick("bot", "#2b2e2d");
    wardrobe.chooseBody("a");
    const back = worn();
    wardrobe.chooseBody("b");
    expect([first, back, worn()]).toEqual([
      ["hair_crop", "rose", ""],
      ["hair_pony", "rose", "tutu"],
      ["hair_perm", "#2b2e2d", ""],
    ]);
  });

  it("벗어 둔 것은 기록에 남아 → 다음에 열어도 꺼내 입는다", async () => {
    const look = { ...DEFAULT_LOOK, body: "a", hair: "hair_pony" };
    const { wardrobe, profile } = setup({ look });
    await wardrobe.ready;
    wardrobe.chooseBody("b");
    const next = setup(profile.record).wardrobe;
    await next.ready;
    next.chooseBody("a");
    expect(next.look.hair).toBe("hair_pony");
  });

  it("입어 보던 잠긴 머리 → 벗어 둔 것으로 기억하지 않는다", async () => {
    const locks = new Map([["hair_holo", "틈"]]);
    const { wardrobe } = setup({ look: { ...DEFAULT_LOOK } }, true, locks);
    await wardrobe.ready;
    wardrobe.tryOn("hair", "hair_holo");
    wardrobe.chooseBody("b");
    wardrobe.chooseBody("a");
    expect(wardrobe.look.hair).toBe("hair_bob");
  });

  it("아무거나 → 어떤 난수에도 다른 몸의 것을 고르지 않는다", async () => {
    for (const r of [0, 0.5, 0.999]) {
      const look = { ...DEFAULT_LOOK, body: "b", hair: "hair_crop" };
      const { wardrobe } = setup({ look }, true, new Map(), () => r);
      await wardrobe.ready;
      wardrobe.shuffle();
      expect([wardrobe.look.body, optionsFor("hair", "b")]).toEqual([
        "b",
        expect.arrayContaining([wardrobe.look.hair]),
      ]);
    }
  });

  it("다른 몸의 옷을 새로 받으면 → 그 몸으로 옷장을 볼 때까지 새 옷이 있다", async () => {
    const mine = ["scarf", "hair_buns", "hair_twin", "hair_holo", "hair_pony", "tutu"];
    const locks = new Map(mine.map((item) => [item, "틈"]));
    const look = { ...DEFAULT_LOOK, body: "b", hair: "hair_crop" };
    const { wardrobe } = setup({ look }, true, locks);
    await wardrobe.ready;
    const before = wardrobe.hasNewsOnOther;
    locks.delete("hair_twin");
    wardrobe.markSeen();
    const won = wardrobe.hasNewsOnOther;
    wardrobe.chooseBody("a");
    wardrobe.markSeen();
    wardrobe.chooseBody("b");
    expect([before, won, wardrobe.hasNewsOnOther]).toEqual([false, true, false]);
  });
});
