import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { bubbleAt } from "./bubble";
import { TALL } from "./crew";
import { crownOf, facesIn, pixelsOf } from "./faces";
import { BED, CHEER } from "./hero";
import { MAT, MAT_SIZE } from "./roof";
import { lookOn } from "./shot";
import type { Round } from "./rules";
import type { Skill } from "./testing";
import { playWith } from "./testing";
import { Yard } from "./yard";

// 진짜 판을 돌리며 마당을 프레임마다 잰다: 줄과 동료의 머리, 둘째 줄이 자라는 때, 눕는 자리, 말풍선 자리

const TOY = new THREE.MeshBasicMaterial();
const EXACT: Skill = { jitter: 0, fooled: 0, wrong: 0, short: 0 },
  CLUMSY: Skill = { jitter: 0.085, fooled: 0.4, wrong: 0.09, short: 0.25 };
/** 부장 곰의 머리(귀까지)와 고양이의 머리: 가운데와 반지름(m) */
const SKULL = {
  boss: { at: new THREE.Vector3(0, 0.22, 0), r: 0.33 },
  cat: { at: new THREE.Vector3(0, 0.32, 0.17), r: 0.17 },
};
/** 인사가 끝날 때까지(초) */
const TALK = 1.3;

// 모양을 만드는 데 오래 걸린다: 하나를 되풀이해 쓴다
const yard = new Yard(TOY);

type Look = (round: Round) => void;

/** 한 판을 끝까지 돌린다. 한 프레임은 규칙 두 걸음(1/60초) */
function run(seed: number, skill: Skill, look: Look, isWide = false) {
  yard.reset();
  let time = 0,
    held = 0,
    talk = 0;
  playWith(seed, skill, 240, (round, dt, events) => {
    for (const event of events)
      if (event.type === "stage" && event.guest) {
        yard.welcome(event.guest);
        talk = TALK;
      }
    held += dt;
    if (held < 1 / 61) return;
    time += held;
    // 인사는 앞의 동료가 비켜난 다음에 한다
    if (yard.canGreet || talk > 0.8) talk -= held;
    yard.update({ dt: held, time, round, rested: -1, isTalking: talk > 0, isWide });
    held = 0;
    look(round);
  });
}

/** 보이는 줄에서 동료의 머리 겉까지 가장 가까운 거리(m) */
function headGap(who: "boss" | "cat"): number {
  const friend = yard.friends.find((one) => one.who === who)!;
  if (!friend.root.visible) return Infinity;
  friend.root.updateMatrixWorld(true);
  const skull = SKULL[who],
    middle = friend.head.localToWorld(skull.at.clone()),
    scale = friend.head.getWorldScale(new THREE.Vector3()).x,
    ropes = yard.cables.filter((one) => one.root.visible);
  const near = ropes.flatMap((one) => one.line.map((spot) => spot.distanceTo(middle)));
  return Math.min(...near) - skull.r * scale - 0.03;
}

/** 줄이 동료의 몸통(발목 위부터 어깨까지)을 지나고 있나 */
function isPierced(who: "boss" | "cat"): boolean {
  const { root } = yard.friends.find((one) => one.who === who)!,
    { x, y, z } = root.position,
    size = who === "boss" ? { r: 0.2, tall: 0.75 } : { r: 0.1, tall: 0.4 };
  if (!root.visible) return false;
  return yard.cables.some(
    (one) =>
      one.root.visible &&
      one.line.some(
        (spot) =>
          Math.hypot(spot.x - x, spot.z - z) < size.r &&
          spot.y > y + 0.04 &&
          spot.y < y + size.tall,
      ),
  );
}

const SEEDS = Array.from({ length: 24 }, (_, i) => i);

describe("마당", () => {
  it.each([
    ["틀리지 않는 손", EXACT],
    ["서툰 손", CLUMSY],
  ] as const)(
    "%s: 들어오고 뛰고 숙이고 나가는 내내 → 줄이 동료의 머리에 닿지 않는다",
    (_, skill) => {
      const least = { boss: { gap: Infinity, note: "" }, cat: { gap: Infinity, note: "" } };
      let pierced = 0;
      let joined = 0,
        left = 0;
      for (const seed of SEEDS) {
        const was = { boss: false, cat: false };
        run(seed, skill, (round) => {
          for (const one of yard.friends) {
            const gap = headGap(one.who);
            if (round.down <= 0 && isPierced(one.who)) {
              pierced += 1;
              if (process.env.SHOW && pierced % 9 === 1)
                console.log(
                  "PIERCE",
                  one.who,
                  seed,
                  round.time.toFixed(2),
                  yard.turns[0].toFixed(2),
                  yard.turns[1].toFixed(2),
                  one.root.position.y.toFixed(2),
                  one.root.position.z.toFixed(2),
                  one.isIn,
                  round.passes[0].kind,
                  round.passes[0].shape,
                  round.passes[0].double,
                );
            }
            if (gap < least[one.who].gap) {
              const { x, y, z } = one.root.position;
              const note = `${seed} t${round.time.toFixed(2)} turn${yard.turns.map((t) => t.toFixed(2))} at${[x, y, z].map((v) => v.toFixed(2))} ${round.passes[0].kind}${round.passes[0].shape}${round.caughtBy} n${round.count} down${round.down.toFixed(2)} in${one.isIn} bow${one.head.rotation.x.toFixed(2)}`;
              least[one.who] = { gap, note };
            }
            if (one.isIn && !was[one.who]) joined += 1;
            if (!one.isTaking && was[one.who]) left += 1;
            was[one.who] = one.isTaking && (was[one.who] || one.isIn);
          }
        });
      }
      if (process.env.SHOW)
        console.log(JSON.stringify(least), "joined", joined, "left", left, "pierced", pierced);
      expect(joined).toBeGreaterThan(SEEDS.length * 1.8);
      expect(left).toBeGreaterThan(SEEDS.length * 0.9);
      expect(least.boss.gap).toBeGreaterThan(0.03);
      expect(least.cat.gap).toBeGreaterThan(0.05);
      expect(pierced).toBe(0);
    },
  );

  it("숙이거나 내려앉아도 → 동료의 세로 크기가 0.85 아래로 눌리지 않는다", () => {
    let least = Infinity,
      bow = 0;
    for (const seed of SEEDS)
      run(seed, EXACT, () => {
        for (const one of yard.friends) {
          least = Math.min(least, one.root.scale.y);
          bow = Math.min(bow, one.head.rotation.x);
        }
      });
    expect(TALL.least).toBeGreaterThan(0.85);
    expect(least).toBeGreaterThan(0.85);
    // 숙이기는 했다
    expect(bow).toBeLessThan(-0.4);
  });

  it("둘째 줄 → 손을 다 든 뒤에 자라고, 돌기 전에 다 자란다", () => {
    let early = 0,
      late = 0,
      used = 0;
    for (const seed of SEEDS)
      for (const skill of [EXACT, CLUMSY])
        run(seed, skill, (round) => {
          if (yard.grow > 0 && yard.hand < 0.9) early += 1;
          const turning = round.passes.find((one) => one.rope === 1);
          if (!turning || round.time < turning.from || round.down > 0) return;
          used += 1;
          if (yard.grow < 1) late += 1;
        });
    expect(used).toBeGreaterThan(100);
    expect(early).toBe(0);
    expect(late).toBe(0);
  });

  it("끝 → 부장 곰까지 돗자리 안에 눕고, 누운 몸끼리 겹치지 않는다", () => {
    for (const isInside of [true, false]) {
      yard.reset();
      const boss = yard.friends[1];
      let round: Round | null = null;
      playWith(1, EXACT, 240, (one) => (round = one));
      boss.call();
      const common = { dt: 1 / 60, time: 0, y: 0, flat: 0, x: -0.6, waitX: -2.2 };
      for (let i = 0; i < 120; i += 1)
        boss.update({ ...common, canEnter: isInside, canLeave: false, rested: -1 });
      expect(boss.isIn).toBe(isInside);
      for (let t = 0; t < 4.4; t += 1 / 60)
        yard.update({
          dt: 1 / 60,
          time: t,
          round: round!,
          rested: t,
          isTalking: false,
          isWide: false,
        });
      const bodies = [yard.turners[0], yard.turners[1], boss].map((one) => {
        one.root.updateMatrixWorld(true);
        return new THREE.Box3().setFromObject(one.root, true);
      });
      for (const box of bodies) {
        expect(box.min.z).toBeGreaterThan(MAT.z + MAT_SIZE.back - 0.02);
        expect(box.max.z).toBeLessThan(MAT.z + MAT_SIZE.front);
        expect(box.min.x).toBeGreaterThan(MAT.x - MAT_SIZE.x / 2);
        expect(box.max.x).toBeLessThan(MAT.x + MAT_SIZE.x / 2);
      }
      expect(bodies[1].max.z).toBeLessThan(bodies[2].min.z + 0.12);
    }
  });

  it("끝 → 내가 돗자리로 가는 길과 눕는 자리에 다른 이가 없다", () => {
    for (const isInside of [true, false]) {
      yard.reset();
      const boss = yard.friends[1];
      let round: Round | null = null;
      playWith(1, EXACT, 240, (one) => (round = one));
      boss.call();
      const common = { dt: 1 / 60, time: 0, y: 0, flat: 0, x: -0.6, waitX: -2.2 };
      for (let i = 0; i < 120; i += 1)
        boss.update({ ...common, canEnter: isInside, canLeave: false, rested: -1 });
      let pair = Infinity,
        near = Infinity,
        note = "";
      for (let t = 0; t < 4.4; t += 1 / 60) {
        yard.update({
          dt: 1 / 60,
          time: t,
          round: round!,
          rested: t,
          isTalking: false,
          isWide: false,
        });
        const along = THREE.MathUtils.clamp((t - CHEER) / 0.55, 0, 1),
          lying = THREE.MathUtils.clamp((t - CHEER - 0.6) / 0.55, 0, 1),
          me = new THREE.Vector3(isInside ? 0.48 : 0, 0, 0).lerp(BED, along);
        const bear = yard.turners[0].root.position,
          chief = boss.root.position;
        pair = Math.min(pair, Math.hypot(bear.x - chief.x, bear.z - chief.z));
        for (const one of [yard.turners[0], yard.turners[1], boss]) {
          const { x, z } = one.root.position,
            // 누운 나는 발에서 머리까지 +x 로 뻗는다
            nearest = THREE.MathUtils.clamp(x, me.x, me.x + lying * 1.1);
          const gap = Math.hypot(x - nearest, z - me.z);
          if (gap < near) {
            near = gap;
            note = `${t.toFixed(2)} ${x.toFixed(2)} ${z.toFixed(2)} me ${me.x.toFixed(2)} ${me.z.toFixed(2)}`;
          }
        }
      }
      if (process.env.SHOW) console.log("near", isInside, near, note, "bears", pair);
      expect.soft(near).toBeGreaterThan(0.45);
      expect.soft(pair).toBeGreaterThan(0.55);
    }
  });

  it.each([
    { w: 390, h: 844, words: 118 },
    { w: 390, h: 844, words: 184 },
    { w: 360, h: 640, words: 184 },
    { w: 844, h: 390, words: 150 },
    { w: 844, h: 390, words: 92 },
  ])("$w×$h: 인사하는 동안(글 $words px) → 말풍선이 얼굴도 줄 잡는 손도 덮지 않는다", (screen) => {
    const camera = new THREE.PerspectiveCamera(50, screen.w / screen.h, 0.1, 100);
    const px = (spot: THREE.Vector3) => {
      const at = spot.clone().project(camera);
      return { x: (at.x + 1) * 0.5 * screen.w, y: (1 - at.y) * 0.5 * screen.h };
    };
    let covered = 0,
      seen = 0,
      far = 0;
    for (const seed of SEEDS.slice(0, 8))
      run(
        seed,
        EXACT,
        () => {
          const { friend } = yard;
          if (!friend || !yard.canGreet) return;
          lookOn(camera, { aspect: screen.w / screen.h, look: 0, room: yard.room });
          camera.updateMatrixWorld(true);
          const keep = facesIn(yard).map(({ spot, r }) => ({
            ...px(spot),
            r: pixelsOf(r, spot, camera, screen.h),
          }));
          const size = { w: screen.words, h: screen.w > screen.h ? 33 : 44 },
            mouth = px(crownOf(friend)),
            at = bubbleAt(mouth, size, keep, { w: screen.w, top: 62 });
          seen += 1;
          far = Math.max(far, mouth.y - at.y - size.h);
          for (const one of keep) {
            const dx = Math.max(at.x - one.x, 0, one.x - at.x - size.w),
              dy = Math.max(at.y - one.y, 0, one.y - at.y - size.h);
            if (Math.hypot(dx, dy) < one.r - 1) covered += 1;
          }
        },
        screen.w > screen.h,
      );
    if (process.env.SHOW)
      console.log(screen.w, screen.words, "seen", seen, "covered", covered, "far", far);
    expect(seen).toBeGreaterThan(50);
    expect(covered).toBe(0);
  });
});
