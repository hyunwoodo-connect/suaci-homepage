import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { INK } from "@/lib/game-kit/theme";

import type { Gaze, Watcher } from "./gaze";
import { patrolAt } from "./gaze";
import type { OfficeKit } from "./office";
import { WALL_X } from "./office";

// 보는 눈의 모습: 동료는 의자를 돌리고, 팀장은 문에서 나오거나 복도를 오가고, 카메라는 고개를 젓는다.
// 바닥의 짙은 자리가 보는 토막 그대로다 — 판정(gaze)이 준 from..to 를 가운데 줄에서 정확히 지나게 그려서, 보이는 것과 들키는 것이 같다.
// 예고 동안에는 그 자리가 눈에서부터 옅게 자라 나온다

/** 짙은 자리의 진하기: 예고·보는 중·들킨 순간 */
const TELL_ALPHA = 0.25,
  LOOK_ALPHA = 0.42,
  CAUGHT_ALPHA = 0.72;
/** 짙은 자리가 뜨는 높이(m) — 바닥과 겹쳐 깜빡이지 않게 */
const LIFT = 0.015;
/** 의자가 놓인 자리·책상이 놓인 자리(가운데에서 m) */
const CHAIR_X = 1.62,
  DESK_X = 2.2;
/** 오가는 팀장이 걷는 줄(가운데에서 m) */
const PATROL_X = 1.15;
/** 카메라가 달린 높이 */
const CAMERA_Y = 2.35;

/** 눈 하나의 모습 */
export interface WatcherView {
  root: THREE.Group;
  /** 머리 위 말풍선을 띄울 자리(세계) */
  readonly mouth: THREE.Vector3;
  /** time: 층의 시각(판정과 같은 것) · isCaught: 이 눈에 들켰다 */
  update(gaze: Gaze, time: number, dt: number, isCaught: boolean): void;
  dispose(): void;
}

/** 눈 하나를 세운다 */
export function createWatcher(kit: OfficeKit, w: Watcher): WatcherView {
  if (w.kind === "desk") return createDesk(kit, w);
  if (w.kind === "door") return createDoor(kit, w);
  if (w.kind === "patrol") return createPatrol(kit, w);
  return createCamera(kit, w);
}

/* ─── 내부 ─────────────────────────── */

// 책상: 벽을 보고 앉아 있다가 의자를 돌려 복도를 본다
function createDesk(kit: OfficeKit, w: Watcher): WatcherView {
  const root = new THREE.Group();
  const toWall = w.side * (Math.PI / 2),
    toAisle = -toWall;
  const desk = kit.prop("desk");
  const deskX = w.side * DESK_X,
    chairX = w.side * CHAIR_X;
  desk.position.set(deskX, 0, -w.at);
  // 모니터가 앉은 사람을 본다
  desk.rotation.y = toAisle;
  const worker = kit.prop("worker");
  worker.position.set(chairX, 0, -w.at);
  root.add(desk, worker);
  const shade = createShade();
  root.add(shade.mesh);
  let turned = 0,
    clock = 0;
  const mouth = new THREE.Vector3(chairX, 1.75, -w.at);
  return {
    root,
    mouth,
    update(gaze, _time, dt, isCaught) {
      clock += dt;
      const isLooking = gaze.state === "look" || isCaught;
      const rate = isLooking ? 20 : 7;
      turned += (Number(isLooking) - turned) * ease(rate, dt);
      // 예고: 의자를 움찔거리며 조금씩 튼다
      const fast = clock * 40,
        slow = clock * 9;
      const fidget = gaze.state === "tell" ? 0.16 + Math.sin(fast) * 0.05 : 0;
      const typing = gaze.state === "rest" ? Math.sin(slow) * 0.015 : 0;
      worker.rotation.y = toWall + (Math.PI * turned + fidget + typing) * w.side;
      worker.position.y = Math.abs(typing) * 0.6 + startle(isCaught, clock);
      shade.wedge(chairX, w, gaze, isCaught);
    },
    dispose: () => shade.dispose(),
  };
}

// 문: 열리면 팀장이 반쯤 나와 복도를 본다
function createDoor(kit: OfficeKit, w: Watcher): WatcherView {
  const root = new THREE.Group();
  const x = w.side * (WALL_X - 0.02),
    leafX = x - w.side * 0.05,
    gapX = x - w.side * 0.02;
  const boss = kit.prop("boss");
  boss.rotation.y = -w.side * (Math.PI / 2);
  const leaf = kit.slab(kit.door, [leafX, 1.02, -w.at], [0.07, 2.04, 1.1]);
  root.add(
    kit.slab(kit.trim, [x, 1.08, -w.at], [0.06, 2.16, 1.3]),
    kit.slab(kit.shade, [gapX, 1.02, -w.at], [0.05, 2.04, 1.1]),
    leaf,
    boss,
  );
  const shade = createShade();
  root.add(shade.mesh);
  const inside = WALL_X + 0.5,
    outside = 1.95;
  let open = 0,
    out = 0,
    clock = 0;
  const eyeX = w.side * (WALL_X - 0.05),
    mouthX = w.side * outside;
  const mouth = new THREE.Vector3(mouthX, 1.95, -w.at);
  return {
    root,
    mouth,
    update(gaze, _time, dt, isCaught) {
      clock += dt;
      const isLooking = gaze.state === "look" || isCaught;
      const isOpen = isLooking || gaze.state === "tell";
      open += (Number(isOpen) - open) * ease(10, dt);
      const rate = isLooking ? 18 : 8;
      out += (Number(isLooking) - out) * ease(rate, dt);
      leaf.position.z = -w.at - open * 1.08;
      boss.visible = out > 0.05;
      const bossX = w.side * (inside + (outside - inside) * out),
        sway = out * Math.PI;
      const hop = startle(isCaught, clock);
      boss.position.set(bossX, hop, -w.at);
      boss.rotation.z = Math.sin(sway) * 0.12 * w.side;
      shade.wedge(eyeX, w, gaze, isCaught);
    },
    dispose: () => shade.dispose(),
  };
}

// 오가는 팀장: 뒤뚱뒤뚱 걸어갔다가 돌아서 온다
function createPatrol(kit: OfficeKit, w: Watcher): WatcherView {
  const root = new THREE.Group();
  const boss = kit.prop("boss");
  root.add(boss);
  const shade = createShade();
  root.add(shade.mesh);
  const lane = w.side * PATROL_X;
  const mouth = new THREE.Vector3(lane, 1.95, 0);
  let clock = 0;
  return {
    root,
    mouth,
    update(gaze, time, dt, isCaught) {
      clock += dt;
      const { s, facing, turn } = patrolAt(w, time);
      const away = facing === 1 ? Math.PI : 0;
      boss.rotation.y = away + turn * Math.PI;
      if (isCaught) boss.position.y = startle(true, clock);
      if (!isCaught) {
        const phase = s * 5,
          waddle = Math.sin(phase);
        const hop = Math.abs(waddle) * 0.05;
        boss.position.set(lane, hop, -s);
        mouth.z = -s;
        boss.rotation.z = waddle * 0.09;
      }
      // 돌아서는 동안에는 돌아설 쪽의 자리가 옅게 자라 나온다
      const isTurning = gaze.state === "tell",
        ahead = isTurning ? -facing : facing,
        grown = isTurning ? gaze.ratio : 1;
      shade.ahead({ side: w.side, s, facing: ahead, grown }, gaze, isCaught);
    },
    dispose: () => shade.dispose(),
  };
}

// 카메라: 벽 위에서 고개를 저으며 동그란 자리를 훑는다
function createCamera(kit: OfficeKit, w: Watcher): WatcherView {
  const root = new THREE.Group();
  const head = new THREE.Group();
  const headX = w.side * (WALL_X - 0.42);
  head.position.set(headX, CAMERA_Y, -w.at);
  const lensGeometry = new THREE.CylinderGeometry(0.1, 0.13, 0.12, 24),
    lens = new THREE.Mesh(lensGeometry, kit.shade);
  lens.rotation.x = Math.PI / 2;
  lens.position.z = 0.33;
  const body = kit.slab(kit.door, [0, 0, 0], [0.3, 0.28, 0.56]);
  body.castShadow = true;
  head.add(body, lens);
  const arm = kit.slab(
    kit.trim,
    [w.side * (WALL_X - 0.2), CAMERA_Y + 0.1, -w.at],
    [0.45, 0.08, 0.08],
  );
  const shade = createShade();
  root.add(head, arm, shade.mesh);
  const aim = new THREE.Vector3();
  const mouthX = w.side * 1.7;
  const mouth = new THREE.Vector3(mouthX, 2.6, -w.at);
  return {
    root,
    mouth,
    update(gaze, _time, _dt, isCaught) {
      const middle = (gaze.from + gaze.to) / 2;
      aim.set(0, 0, -middle);
      head.lookAt(aim);
      shade.spot(gaze, isCaught);
    },
    dispose() {
      shade.dispose();
      lensGeometry.dispose();
    },
  };
}

/** 오가는 사람의 자리: 걷는 벽 쪽(side)·선 자리(s)·자리가 뻗는 쪽(facing)·자란 정도(grown, 0..1) */
interface Stride {
  side: number;
  s: number;
  facing: number;
  grown: number;
}

// 들킨 순간 본 사람이 깜짝 놀라 폴짝폴짝 뛴다(높이 m)
function startle(isCaught: boolean, clock: number): number {
  if (!isCaught) return 0;
  const phase = clock * 13,
    wave = Math.sin(phase);
  return Math.abs(wave) * 0.16;
}

/** 짙은 자리의 꼭짓점 수(부채로 채운다 — 동그라미까지 그릴 만큼) */
const SHADE_POINTS = 40;

// 보는 자리: 바닥에 깔리는 짙은 도형 하나. 모양은 매 프레임 꼭짓점으로 준다
function createShade() {
  const geometry = new THREE.BufferGeometry();
  const room = SHADE_POINTS * 3,
    spots = new Float32Array(room);
  const position = new THREE.BufferAttribute(spots, 3);
  position.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", position);
  const index: number[] = [];
  for (let i = 2; i < SHADE_POINTS; i += 1) {
    const before = i - 1;
    index.push(0, before, i);
  }
  geometry.setIndex(index);
  const material = new THREE.MeshBasicMaterial({
    color: INK,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = LIFT;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  // 남는 꼭짓점은 마지막 점에 모은다
  const draw = (points: readonly (readonly [number, number])[]) => {
    const last = points.length - 1;
    for (let i = 0; i < SHADE_POINTS; i += 1) {
      const at = Math.min(i, last);
      const [x, s] = points[at];
      position.setXYZ(i, x, 0, -s);
    }
    position.needsUpdate = true;
  };
  const ink = (gaze: Gaze, isCaught: boolean) => {
    if (isCaught) material.opacity = CAUGHT_ALPHA;
    else if (gaze.state === "look") material.opacity = LOOK_ALPHA;
    else material.opacity = gaze.state === "tell" ? TELL_ALPHA : 0;
    mesh.visible = material.opacity > 0;
  };
  return {
    mesh,
    /** 벽 쪽의 눈(eyeX)에서 건너편 벽까지 퍼지는 부채. 가운데 줄에서 from..to 를 지난다 */
    wedge(eyeX: number, w: Watcher, gaze: Gaze, isCaught: boolean) {
      ink(gaze, isCaught);
      const far = -w.side * WALL_X;
      const grown = gaze.state === "tell" ? gaze.ratio : 1;
      const x = eyeX + (far - eyeX) * grown;
      // 가운데 줄(x=0)에서의 폭을 x 까지 그대로 늘인다
      const spread = (eyeX - x) / eyeX;
      const near = w.at + (gaze.from - w.at) * spread,
        end = w.at + (gaze.to - w.at) * spread;
      draw([
        [eyeX, w.at],
        [x, near],
        [x, end],
      ]);
    },
    /** 걷는 사람 앞의 자리: 발 앞에서 시작해 먼 끝이 가로로 잘린다 */
    ahead({ side, s, facing, grown }: Stride, gaze: Gaze, isCaught: boolean) {
      ink(gaze, isCaught);
      const near = facing === 1 ? gaze.from : gaze.to,
        end = facing === 1 ? gaze.to : gaze.from,
        far = near + (end - near) * grown;
      const eye = side * PATROL_X;
      // 발에서 뻗은 선이 가운데 줄을 near 에서 지나 건너편까지
      const reach = 1.9;
      const across = s + ((near - s) * reach) / PATROL_X;
      draw([
        [eye, s],
        [eye - side * reach, across],
        [eye - side * reach, far],
        [side * WALL_X, far],
        [side * WALL_X, across],
      ]);
    },
    /** 동그란 자리 */
    spot(gaze: Gaze, isCaught: boolean) {
      ink(gaze, isCaught);
      const center = (gaze.from + gaze.to) / 2,
        radius = (gaze.to - gaze.from) / 2;
      const points: [number, number][] = [];
      for (let i = 0; i < SHADE_POINTS; i += 1) {
        const angle = (i / (SHADE_POINTS - 1)) * Math.PI * 2;
        const x = Math.sin(angle) * radius * 1.25,
          s = center + Math.cos(angle) * radius;
        points.push([x, s]);
      }
      draw(points);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
