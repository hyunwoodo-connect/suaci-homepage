import * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { Rig } from "@/lib/avatar/rig-body";
import type { Actor } from "@/lib/game-kit/actor";
import { seeded } from "@/lib/game-kit/random";

import { BALL } from "./ground";
import { Hero, type Look } from "./hero";
import { TICK } from "./roll";
import { Links, TIMES } from "./rules";

// 공 속의 몸이 어떤 자세에서도 유리를 뚫지 않는지, 진짜 몸에서 잰 뼈대로 본다

/** 뼈의 이름 · 어미 · 선 자세의 자리(발밑이 원점, +x 왼쪽 · +y 위 · +z 앞, m) — 몸 a 에서 잰 값 */
const BONES: readonly [string, string, number, number, number][] = [
  ["Hips", "", 0, 0.758, 0],
  ["Spine01", "Hips", 0, 0.878, 0],
  ["neck", "Spine01", 0, 0.99, -0.01],
  ["Head", "neck", 0, 1.05, -0.013],
  ["LeftArm", "Spine01", 0.155, 0.954, 0.002],
  ["LeftForeArm", "LeftArm", 0.259, 0.832, -0.015],
  ["LeftHand", "LeftForeArm", 0.394, 0.807, 0.103],
  ["RightArm", "Spine01", -0.155, 0.954, 0.002],
  ["RightForeArm", "RightArm", -0.259, 0.832, -0.015],
  ["RightHand", "RightForeArm", -0.394, 0.807, 0.103],
  ["LeftUpLeg", "Hips", 0.102, 0.686, 0],
  ["LeftLeg", "LeftUpLeg", 0.182, 0.403, 0.029],
  ["LeftFoot", "LeftLeg", 0.233, 0.17, 0.018],
  ["LeftToeBase", "LeftFoot", 0.259, 0.087, 0.132],
  ["RightUpLeg", "Hips", -0.102, 0.686, 0],
  ["RightLeg", "RightUpLeg", -0.182, 0.403, 0.029],
  ["RightFoot", "RightLeg", -0.233, 0.17, 0.018],
  ["RightToeBase", "RightFoot", -0.259, 0.087, 0.132],
];
const STILL: Look = { speed: 0, pull: 0, angle: 0, front: 0, isFlying: false, roof: BALL * 2 };

/** 뼈만 있는 몸. hat: 머리 위로 이만큼(m) 솟은 모자 */
function body(hat = 0): Hero {
  const root = new THREE.Group(),
    tilt = new THREE.Group(),
    hold = new THREE.Group(),
    av = new THREE.Group(),
    B: Record<string, THREE.Bone> = {},
    R0: Record<string, object> = {},
    spots = new Map<string, THREE.Vector3>();
  tilt.position.y = 0.75;
  root.add(tilt);
  tilt.add(hold);
  hold.add(av);
  // 모델은 +x 를 본다: 틀이 앞(+z)으로 돌려 세운다
  hold.rotation.y = -Math.PI / 2;
  for (const [name, parent, x, y, z] of BONES) {
    const bone = new THREE.Bone(),
      spot = new THREE.Vector3(z, y - 0.75, -x);
    bone.name = name;
    spots.set(name, spot);
    bone.position.copy(spot).sub(spots.get(parent) ?? new THREE.Vector3());
    (B[parent] ?? av).add(bone);
    B[name] = bone;
    const turn = () => new THREE.Quaternion();
    R0[name] = { q: turn(), w: turn(), wi: turn() };
  }
  const worn: Record<string, THREE.Object3D> = {};
  if (hat) {
    worn.hat = new THREE.Group().add(
      new THREE.Mesh(new THREE.BoxGeometry(0.5, hat, 0.5).translate(0, 0.45 + hat / 2, 0)),
    );
    B.Head.add(worn.hat);
  }
  const rig = {
    tiltG: tilt,
    hold,
    av,
    B,
    R0,
    faceDir: 1,
    leftDir: -1,
    worn,
    held: null,
    skins: [],
  };
  const actor = { root, tilt, rig: rig as unknown as Rig, assetKeys: () => [] } as unknown as Actor;
  return new Hero(actor, new THREE.MeshBasicMaterial());
}

/** 그 모습으로 seconds 초를 보내는 동안 가장 멀리 나간 몸의 끝(m) */
function farthest(hero: Hero, look: Look, seconds: number): number {
  let most = 0;
  for (let t = 0; t < seconds; t += 1 / 30) {
    if (look.speed) hero.roll(look.speed / 30, look.speed / 50);
    hero.update(look, 1 / 30, t);
    most = Math.max(most, hero.reach());
  }
  return most;
}

describe.each([
  ["맨머리", 0],
  ["높은 모자", 0.35],
])("공 속의 몸(%s)", (_, hat) => {
  it.each<[string, Partial<Look>]>([
    ["쉴 때", {}],
    ["끝까지 당길 때", { pull: 1, angle: 0.8 }],
    ["빨리 구를 때", { speed: 9 }],
    ["날아갈 때", { isFlying: true }],
    ["도장에 눌릴 때", { roof: 0 }],
  ])("%s → 손끝도 발끝도 유리 안이다", (_, change) => {
    const hero = body(hat);
    expect(farthest(hero, { ...STILL, ...change }, 2)).toBeLessThan(BALL);
  });

  it("세게 박아 얼굴이 유리에 붙을 때 → 손끝도 발끝도 유리 안이다", () => {
    const hero = body(hat);
    farthest(hero, { ...STILL, speed: 9 }, 1);
    hero.smoosh(1);
    hero.jolt(6);
    expect(farthest(hero, { ...STILL, speed: 5 }, 1)).toBeLessThan(BALL);
  });
});

it("뼈대 확인: 줄이지 않은 몸은 선 채로 공에 거의 찬다", () => {
  const most = farthest(body(), STILL, 0.5);
  expect(most).toBeGreaterThan(BALL * 0.85);
});

/** 세게 아무 데나 치는 한 판을 화면처럼 그리며, 한 장(1/60초)에 몸이 가장 많이 돈 각(도)을 잰다 */
function sharpest(seed: number): number {
  const hero = body(),
    rng = seeded(seed),
    links = new Links(seeded(seed)),
    was = new THREE.Quaternion();
  let most = 0,
    { x, y } = links.ball;
  for (let frame = 0; frame < 60 * 60 && !links.isClear; frame += 1) {
    if (links.phase === "rest" && links.since > 0.3)
      links.shoot(rng() * Math.PI * 2, 0.5 + rng() * 0.5);
    for (let tick = 0; tick < 1 / 60 / TICK - 0.01; tick += 1)
      for (const event of links.advance(TICK)) {
        if (event.type === "bump" && event.speed > 4.6) hero.smoosh(1);
        if (event.type === "stamped") hero.press();
        if (event.type === "splash") hero.smoosh(0.6);
      }
    const { ball, phase, speed, since } = links,
      isHere = phase === "roll" || phase === "rest";
    if (isHere) hero.roll(ball.x - x, y - ball.y);
    ({ x, y } = ball);
    const isPressed = phase === "flat" && since < TIMES.flat - 0.16;
    hero.update(
      {
        ...STILL,
        speed: phase === "roll" ? speed : 0,
        pull: phase === "rest" ? 0.6 : 0,
        angle: frame / 40,
        isFlying: phase === "fly" || phase === "sink",
        roof: isPressed ? 0 : BALL * 2,
      },
      1 / 60,
      frame / 60,
    );
    const turned = THREE.MathUtils.radToDeg(was.angleTo(hero.pivot.quaternion));
    was.copy(hero.pivot.quaternion);
    if (frame > 0) most = Math.max(most, turned);
  }
  return most;
}

it.each([1, 2, 3, 4, 5, 6])(
  "세게 치는 한 판(씨앗 %i) → 몸이 한 장에 50도 넘게 돌지 않는다",
  (seed) => {
    expect(sharpest(seed)).toBeLessThan(50);
  },
);
