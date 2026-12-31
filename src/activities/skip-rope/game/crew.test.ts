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
  cables: [new Cable(TOY, ["#ffffff", "#000000"]), new Cable(TOY, ["#ffffff", "#000000"])],
};

interface Pose {
  turn: number;
  raise: number;
  second: number;
  big: number;
  room: number;
}

function stage(screen: { w: number; h: number }, pose: Pose) {
  const { bear, rabbit, cables } = CAST,
    { turn, raise, second, big, room } = pose,
    turns = [turn, turn + 0.5] as const,
    common = { time: 0, turns, raise, second, big, held: 0, slack: 0, rested: -1 };
  bear.update({ ...common, room });
  rabbit.update({ ...common, room: 0 });
  const camera = new THREE.PerspectiveCamera(50, screen.w / screen.h, 0.1, 100);
  lookOn(camera, { aspect: screen.w / screen.h, look: 0, room });
  camera.updateMatrixWorld(true);
  for (const [i, cable] of cables.entries())
    cable.update({
      left: bear.paws[i],
      right: rabbit.paws[i],
      turn: turns[i],
      raise: i === 0 ? raise : 0,
      show: 1,
      grow: 1,
      slack: 0,
      speed: 0,
      glow: 0,
    });
  return { bear, rabbit, camera, cables };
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
  const ropes = pose.second > 0 ? all.cables : [all.cables[0]];
  const spots = ropes.flatMap((one, i) => [...one.line, turner.paws[i]]);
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
const POSES = [0, 1].flatMap((big) => [
  { raise: 0, second: 0, big, room: 0 },
  { raise: 0, second: 1, big, room: 0 },
  { raise: 0, second: 1, big, room: 0.5 },
  { raise: 0.5, second: 1, big, room: 0 },
  { raise: 0.5, second: 1, big, room: 0.5 },
  { raise: 1, second: 0, big, room: 0 },
  { raise: 1, second: 0, big, room: 0.5 },
]);

describe("줄잡이", () => {
  it.each(SCREENS)(
    "$w×$h: 줄이 어디를 돌든 → 줄과 손이 곰·토끼의 얼굴에 겹치지 않는다",
    (screen) => {
      for (const who of ["bear", "rabbit"] as const) {
        const gaps = POSES.flatMap((pose) =>
          TURNS.map((turn) => gapOf(who, screen, { ...pose, turn })),
        );
        if (process.env.SHOW)
          POSES.forEach((pose, i) =>
            console.log(
              screen.w,
              who,
              JSON.stringify(pose),
              gaps
                .slice(i * 16, i * 16 + 16)
                .map((g) => g.toFixed(1))
                .join(" "),
            ),
          );
        expect.soft(Math.min(...gaps)).toBeGreaterThan(0.12);
      }
    },
  );

  it.each(SCREENS)("$w×$h: 팔을 뻗어도 → 토끼 옆에 16px 이 남고 곰도 다 보인다", (screen) => {
    const spans = POSES.flatMap((pose) =>
      TURNS.filter((_, i) => i % 4 === 0).map((turn) => ({
        bear: spanOf("bear", screen, { ...pose, turn }),
        rabbit: spanOf("rabbit", screen, { ...pose, turn }),
      })),
    );
    const right = Math.max(...spans.map((one) => one.rabbit.right)),
      left = Math.min(...spans.map((one) => one.bear.left));
    if (process.env.SHOW) console.log(screen.w, "span", left | 0, right | 0);
    expect(right).toBeLessThan(screen.w - 16);
    expect(left).toBeGreaterThan(4);
  });
});
