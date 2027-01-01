import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { Cable } from "./cable";
import { Turner } from "./crew";
import { lookOn } from "./shot";

// 화면(px)에서 잰다: 줄과 손이 줄잡이의 얼굴에 겹치지 않고, 토끼가 화면 안에 다 들어온다

const SCREENS = [
  { w: 390, h: 844 },
  { w: 360, h: 640 },
  { w: 844, h: 390 },
];
const HEADS = { bear: { y: 0.2, r: 0.335 }, rabbit: { y: 0.18, r: 0.275 } } as const;

const TOY = new THREE.MeshBasicMaterial(),
  REST = new THREE.Vector3();
// 모양을 만드는 데 오래 걸린다: 한 번 만들어 자세만 바꾼다
const CAST = {
  bear: new Turner(TOY, "bear", -1, REST, 1),
  rabbit: new Turner(TOY, "rabbit", 1, REST, 1),
  cable: new Cable(TOY, ["#ffffff", "#000000"]),
};

interface Pose {
  turn: number;
  big: number;
  room: number;
  /** 줄을 머리 위에 세워 든 정도 · 빈 손을 들어 알리는 정도 */
  lift: number;
  signal: number;
}

function stage(screen: { w: number; h: number }, pose: Pose) {
  const { bear, rabbit, cable } = CAST,
    { turn, big, room, lift, signal } = pose,
    common = { time: 0, turn, big, lift, nod: lift, signal, slack: 0, rested: -1 };
  bear.update({ ...common, room });
  rabbit.update({ ...common, room: 0, signal: 0 });
  const camera = new THREE.PerspectiveCamera(50, screen.w / screen.h, 0.1, 100);
  lookOn(camera, { aspect: screen.w / screen.h, look: 0, room });
  camera.updateMatrixWorld(true);
  cable.update({ left: bear.paw, right: rabbit.paw, turn, show: 1, slack: 0, speed: 0, glow: 0 });
  return { bear, rabbit, camera, cable };
}

function px(spot: THREE.Vector3, camera: THREE.Camera, screen: { w: number; h: number }) {
  const at = spot.clone().project(camera);
  return new THREE.Vector2((at.x + 1) * 0.5 * screen.w, (1 - at.y) * 0.5 * screen.h);
}

/** 줄과 손에서 그 얼굴의 둘레까지 가장 가까운 거리(머리 반지름을 1로). 겹치면 0보다 작다 */
function gapOf(who: "bear" | "rabbit", screen: { w: number; h: number }, pose: Pose) {
  const all = stage(screen, pose),
    turner = all[who],
    size = HEADS[who],
    middle = turner.head.localToWorld(new THREE.Vector3(0, size.y, 0)),
    face = px(middle, all.camera, screen),
    side = new THREE.Vector3(1, 0, 0).applyQuaternion(all.camera.quaternion),
    edge = middle.clone().addScaledVector(side, size.r),
    radius = px(edge, all.camera, screen).distanceTo(face);
  const spots = [...all.cable.line, turner.paw];
  const near = spots.map((spot) => px(spot, all.camera, screen).distanceTo(face) / radius - 1);
  return Math.min(...near);
}

/** 몸이 차지하는 화면의 왼쪽 끝과 오른쪽 끝(px) */
function spanOf(who: "bear" | "rabbit", screen: { w: number; h: number }, pose: Pose) {
  const all = stage(screen, pose),
    { root } = all[who],
    xs: number[] = [];
  root.updateWorldMatrix(true, true);
  root.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const { position } = part.geometry.attributes;
    for (let i = 0; i < position.count; i += 1) {
      const spot = new THREE.Vector3().fromBufferAttribute(position, i);
      spot.applyMatrix4(part.matrixWorld);
      const at = px(spot, all.camera, screen);
      xs.push(at.x);
    }
  });
  return { left: Math.min(...xs), right: Math.max(...xs) };
}

const TURNS = Array.from({ length: 16 }, (_, i) => i / 16);
// 도는 줄(느린·빠른, 동료가 껴 물러선 곰, 빈 손을 든 곰)과 머리 위에 세운 줄
const TURNING = [0, 1].flatMap((big) => [
  { big, room: 0, lift: 0, signal: 0 },
  { big, room: 0.5, lift: 0, signal: 0 },
  { big, room: 0, lift: 0, signal: 1 },
  { big, room: 0.5, lift: 0, signal: 1 },
]);
const POSES: Pose[] = [
  ...TURNING.flatMap((pose) => TURNS.map((turn) => ({ ...pose, turn }))),
  { turn: 0.5, big: 0.6, room: 0, lift: 1, signal: 0 },
  { turn: 0.5, big: 0.6, room: 0.5, lift: 1, signal: 0 },
  { turn: 0.5, big: 0.6, room: 0, lift: 0.5, signal: 0 },
];

describe("줄잡이", () => {
  it.each(SCREENS)(
    "$w×$h: 줄이 어디를 돌든, 머리 위에 세워도 → 줄과 손이 곰·토끼의 얼굴에 겹치지 않는다",
    (screen) => {
      for (const who of ["bear", "rabbit"] as const) {
        const gaps = POSES.map((pose) => gapOf(who, screen, pose));
        expect.soft(Math.min(...gaps)).toBeGreaterThan(0.12);
      }
    },
  );

  it.each(SCREENS)("$w×$h: 팔을 뻗어도 → 토끼 옆에 16px 이 남고 곰도 다 보인다", (screen) => {
    const spans = POSES.filter((_, i) => i % 4 === 0).map((pose) => ({
      bear: spanOf("bear", screen, pose),
      rabbit: spanOf("rabbit", screen, pose),
    }));
    const right = Math.max(...spans.map((one) => one.rabbit.right)),
      left = Math.min(...spans.map((one) => one.bear.left));
    expect(right).toBeLessThan(screen.w - 16);
    expect(left).toBeGreaterThan(4);
  });
});
