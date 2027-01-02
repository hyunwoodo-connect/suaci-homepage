import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { INK, LIME } from "@/lib/game-kit/theme";

import type { ModelKey } from "./assets";
import type { Floor } from "./floors";
import type { SpreadUniforms } from "./paint";
import { blankSpread, officeMaterial, paintProp } from "./paint";
import { DOOR, FLOOR, FLOOR_LINE, GLASS, SHADE, TRIM, WALL } from "./palette";

// 사무실 한 층: 복도 바닥과 두 벽, 벽에 붙은 소품, 끝의 엘리베이터. 복도는 -z 로 뻗는다(s m 앞 = z -s).
// 층을 옮길 때마다 새로 짓고, 도형·재질·모델은 창고(OfficeKit) 하나를 같이 쓴다

/** 벽 안쪽 면까지(m)·벽 높이 */
export const WALL_X = 2.6;
const WALL_HEIGHT = 2.5,
  WALL_THICK = 0.16;
/** 층 앞뒤로 더 깔아 두는 길이(m) */
const APRON = 9;
/** 복도 옆 방(PC 에서만 보인다): 바깥 끝(m)·칸막이 사이(m)·소품이 서는 두 줄(m) */
const ROOM_X = 17,
  ROOM_LONG = 5.2,
  ROOM_ROWS = [4.6, 8.4] as const;
/** 엘리베이터: 문까지(층의 끝에서 m)·입구 너비·높이·깊이 */
const LIFT_AHEAD = 1,
  LIFT_WIDTH = 1.7,
  LIFT_HEIGHT = 2.15,
  LIFT_DEPTH = 1.7;
/** 엘리베이터 안에서 서는 자리(층의 끝에서 m) */
export const LIFT_STAND = LIFT_AHEAD + 0.85;

/** 소품마다 맞출 키(m). 모델의 앞은 모두 +z 다 */
const PROP_HEIGHT: Readonly<Record<ModelKey, number>> = {
  boss: 1.75,
  worker: 1.5,
  desk: 1.3,
  copier: 1.35,
  plant: 1.05,
  cooler: 1.45,
};

/** 층을 짓는 데 같이 쓰는 도형·재질·모델 */
export class OfficeKit {
  readonly spread: SpreadUniforms = blankSpread();
  readonly block = new RoundedBoxGeometry(1, 1, 1, 2, 0.02);
  readonly wall = officeMaterial(this.spread, { color: WALL });
  readonly trim = officeMaterial(this.spread, { color: TRIM });
  readonly door = officeMaterial(this.spread, { color: DOOR, roughness: 0.4 });
  readonly shade = officeMaterial(this.spread, { color: SHADE });
  readonly glass = officeMaterial(this.spread, { color: GLASS, roughness: 0.15 });
  /** 엘리베이터 안: 조명을 받지 않는 라임 */
  readonly glow = new THREE.MeshBasicMaterial({ color: LIME, side: THREE.BackSide });
  private readonly tiles = createTiles();
  readonly ground = officeMaterial(this.spread, {
    map: this.tiles,
    roughness: 0.45,
    hasTrail: true,
  });
  private readonly models = new Map<ModelKey, THREE.Group>();

  /** 받은 모델을 칠하고, 바닥에 서서 +z 를 보는 크기 맞춘 것으로 넣어 둔다 */
  store(key: ModelKey, scene: THREE.Group) {
    paintProp(scene, this.spread);
    const bounds = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3(),
      center = new THREE.Vector3();
    bounds.getSize(size);
    bounds.getCenter(center);
    const holder = new THREE.Group();
    scene.position.sub(center);
    scene.position.y += size.y / 2;
    holder.add(scene);
    const fit = PROP_HEIGHT[key] / size.y;
    holder.scale.setScalar(fit);
    const root = new THREE.Group();
    root.add(holder);
    this.models.set(key, root);
  }

  /** 소품 하나(도형과 재질은 같이 쓴다). 못 받은 모델이면 빈 것 */
  prop(key: ModelKey): THREE.Group {
    return this.models.get(key)?.clone(true) ?? new THREE.Group();
  }

  /** 네모 하나: 가운데 자리와 크기 */
  slab(material: THREE.Material, at: [number, number, number], size: [number, number, number]) {
    const mesh = new THREE.Mesh(this.block, material);
    mesh.position.set(...at);
    mesh.scale.set(...size);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** 치운다 */
  dispose() {
    this.block.dispose();
    this.tiles.dispose();
    for (const m of [this.wall, this.trim, this.door, this.shade, this.glass, this.ground])
      m.dispose();
    this.glow.dispose();
    for (const root of this.models.values())
      root.traverse((c) => {
        if (!(c instanceof THREE.Mesh)) return;
        const material = c.material as THREE.MeshStandardMaterial;
        c.geometry.dispose();
        material.map?.dispose();
        material.dispose();
      });
  }
}

/** 지은 층 하나 */
export interface Office {
  root: THREE.Group;
  /** 엘리베이터 문을 연다(0 닫힘..1 열림) */
  setDoors(open: number): void;
  /** 넓은 화면인가: 벽 너머가 빈 바탕으로 남지 않게 옆 방들을 보인다 */
  widen(isWide: boolean): void;
  /** 이 층에서만 쓴 것을 치운다 */
  dispose(): void;
}

/** 층을 짓는다 */
export function buildOffice(kit: OfficeKit, floor: Floor): Office {
  const root = new THREE.Group();
  const total = floor.length + LIFT_AHEAD;
  const depth = total + APRON,
    middle = -(total - APRON) / 2;
  const width = WALL_X * 2;
  const plane = new THREE.PlaneGeometry(width, depth);
  scaleTiles(plane, width, depth);
  const ground = new THREE.Mesh(plane, kit.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = middle;
  ground.receiveShadow = true;
  root.add(ground);
  for (const side of [-1, 1]) {
    const x = side * (WALL_X + WALL_THICK / 2),
      y = WALL_HEIGHT / 2,
      skirting = side * (WALL_X - 0.01);
    root.add(
      kit.slab(kit.wall, [x, y, middle], [WALL_THICK, WALL_HEIGHT, depth]),
      kit.slab(kit.trim, [skirting, 0.07, middle], [0.05, 0.14, depth]),
    );
  }
  addWindows(kit, floor, root);
  addProps(kit, floor, root);
  const lift = addLift(kit, floor, root);
  let rooms: Rooms | null = null;
  return {
    root,
    setDoors: lift.setDoors,
    widen(isWide) {
      // 폰에서는 짓지도 않는다
      if (isWide && !rooms) rooms = addRooms(kit, floor, root);
      if (rooms) rooms.root.visible = isWide;
    },
    dispose() {
      root.removeFromParent();
      rooms?.dispose();
      ground.geometry.dispose();
      lift.sign.geometry.dispose();
      lift.sign.material.map?.dispose();
      lift.sign.material.dispose();
    },
  };
}

/* ─── 내부 ─────────────────────────── */

// 벽의 유리창: 문이 있는 자리만 비우고 줄지어 놓는다
function addWindows(kit: OfficeKit, floor: Floor, root: THREE.Group) {
  for (const side of [-1, 1]) {
    const doors = floor.watchers.filter((w) => w.kind === "door" && w.side === side);
    for (let s = 1; s < floor.length; s += 2.6) {
      if (doors.some((w) => Math.abs(w.at - s) < 1.9)) continue;
      const x = side * WALL_X,
        pane = x - side * 0.01;
      root.add(
        kit.slab(kit.trim, [x, 1.55, -s], [0.05, 1.2, 1.9]),
        kit.slab(kit.glass, [pane, 1.55, -s], [0.05, 1.08, 1.78]),
      );
    }
  }
}

// 소품: 눈이 없는 쪽 벽과 숨 돌리는 자리에 번갈아 놓는다(층마다 차례가 다르다)
function addProps(kit: OfficeKit, floor: Floor, root: THREE.Group) {
  const kinds: readonly ModelKey[] = ["plant", "copier", "cooler", "desk", "plant", "cooler"];
  const last = floor.label.length - 1;
  let turn = floor.label.charCodeAt(last);
  const put = (s: number, side: number) => {
    const key = kinds[turn % kinds.length];
    turn += 1;
    const prop = kit.prop(key);
    const x = side * 2.08;
    prop.position.set(x, 0, -s);
    prop.rotation.y = -side * (Math.PI / 2);
    root.add(prop);
  };
  put(0.6, 1);
  put(1.2, -1);
  for (const w of floor.watchers) {
    const across = w.side * -1,
      before = w.at - 0.4,
      after = w.at + 1.6;
    put(before, across);
    if (w.kind === "camera" || w.kind === "patrol") put(after, across);
    if (w.kind === "camera") put(w.at, w.side);
  }
}

/** 복도 옆 방들 */
interface Rooms {
  root: THREE.Group;
  dispose(): void;
}

// 복도 옆 방: 바닥과 칸막이, 빈 책상들. 사람은 두지 않는다 — 보는 눈으로 잘못 읽힌다
function addRooms(kit: OfficeKit, floor: Floor, parent: THREE.Group): Rooms {
  const root = new THREE.Group();
  const total = floor.length + LIFT_AHEAD,
    depth = total + APRON,
    middle = -(total - APRON) / 2,
    inner = WALL_X + WALL_THICK,
    width = ROOM_X - inner,
    center = inner + width / 2;
  const plane = new THREE.PlaneGeometry(width, depth);
  scaleTiles(plane, width, depth);
  const kinds: readonly ModelKey[] = ["desk", "plant", "desk", "copier", "desk", "cooler"];
  let turn = floor.label.charCodeAt(0);
  for (const side of [-1, 1]) {
    const x = side * center,
      endZ = -total - 0.1;
    const ground = new THREE.Mesh(plane, kit.ground);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(x, 0, middle);
    ground.receiveShadow = true;
    // 복도 벽의 두께까지 덮어 모서리에 틈이 없게
    const endX = side * (center - WALL_THICK / 2),
      endWidth = width + WALL_THICK;
    const end = kit.slab(kit.wall, [endX, 1.5, endZ], [endWidth, 3, 0.2]);
    root.add(ground, end);
    for (let s = ROOM_LONG / 2 - APRON; s < total; s += ROOM_LONG) {
      const divider = kit.slab(kit.wall, [x, 0.8, -s], [width, 1.6, WALL_THICK]);
      root.add(divider);
      for (const row of ROOM_ROWS) {
        const kind = kinds[turn % kinds.length],
          prop = kit.prop(kind);
        turn += 1;
        const at = side * row,
          z = -s - ROOM_LONG / 2;
        prop.position.set(at, 0, z);
        prop.rotation.y = side * (Math.PI / 2);
        root.add(prop);
      }
    }
  }
  parent.add(root);
  return { root, dispose: () => plane.dispose() };
}

// 복도 끝의 엘리베이터: 가운데가 뚫린 벽, 라임으로 빛나는 안쪽, 양쪽으로 열리는 문, 위의 층 표지
function addLift(kit: OfficeKit, floor: Floor, root: THREE.Group) {
  const z = -(floor.length + LIFT_AHEAD);
  const sideWidth = WALL_X - LIFT_WIDTH / 2,
    sideX = LIFT_WIDTH / 2 + sideWidth / 2,
    above = WALL_HEIGHT + 0.5 - LIFT_HEIGHT;
  const wallZ = z - 0.1,
    trimZ = z + 0.02;
  for (const side of [-1, 1]) {
    const x = side * sideX,
      post = side * (LIFT_WIDTH / 2 + 0.05);
    root.add(
      kit.slab(kit.wall, [x, 1.5, wallZ], [sideWidth, 3, 0.2]),
      kit.slab(kit.trim, [post, 1.1, trimZ], [0.1, 2.2, 0.08]),
    );
  }
  const lintelY = LIFT_HEIGHT + above / 2,
    beamY = LIFT_HEIGHT + 0.05,
    beamWidth = LIFT_WIDTH + 0.2;
  root.add(
    kit.slab(kit.wall, [0, lintelY, wallZ], [LIFT_WIDTH, above, 0.2]),
    kit.slab(kit.trim, [0, beamY, trimZ], [beamWidth, 0.1, 0.08]),
  );
  const inside = new THREE.Mesh(kit.block, kit.glow);
  inside.scale.set(LIFT_WIDTH, LIFT_HEIGHT, LIFT_DEPTH);
  const insideY = LIFT_HEIGHT / 2 + 0.005,
    insideZ = z - 0.2 - LIFT_DEPTH / 2;
  inside.position.set(0, insideY, insideZ);
  // 위에서 내려다보면 벽 너머로 안쪽 뒷면이 보인다 — 지붕으로 덮는다
  const roof = kit.slab(
    kit.wall,
    [0, LIFT_HEIGHT + 0.06, z - 0.15 - LIFT_DEPTH / 2],
    [LIFT_WIDTH + 0.3, 0.1, LIFT_DEPTH + 0.3],
  );
  root.add(inside, roof);
  const half = LIFT_WIDTH / 2;
  const doors = [-1, 1].map((side) => {
    const door = kit.slab(
      kit.door,
      [(side * half) / 2, LIFT_HEIGHT / 2, z - 0.14],
      [half, LIFT_HEIGHT, 0.06],
    );
    root.add(door);
    return { door, side };
  });
  const sign = createSign(floor.label);
  const signY = LIFT_HEIGHT + 0.46,
    signZ = z + 0.06;
  sign.position.set(0, signY, signZ);
  root.add(sign);
  return {
    sign,
    setDoors(open: number) {
      // 닫혀 있어도 틈으로 라임이 샌다
      const slide = 0.03 + open * half * 0.98;
      for (const { door, side } of doors) door.position.x = side * (half / 2 + slide);
    },
  };
}

// 층 표지: 라임 동그라미에 층 이름
function createSign(label: string): THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial> {
  const size = 128;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = INK;
    pen.fillRect(0, 0, size, size);
    pen.fillStyle = LIME;
    pen.font = `700 ${label.length > 1 ? 58 : 84}px sans-serif`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    // 숫자는 글자 상자의 가운데보다 살짝 위에 앉는다
    const x = size / 2,
      y = x + 5;
    pen.fillText(label, x, y);
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.CircleGeometry(0.33, 40);
  const material = new THREE.MeshBasicMaterial({ map });
  return new THREE.Mesh(geometry, material);
}

// 바닥 타일 한 장(이음선만)
function createTiles(): THREE.CanvasTexture {
  const size = 128;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = FLOOR;
    pen.fillRect(0, 0, size, size);
    pen.fillStyle = FLOOR_LINE;
    pen.fillRect(0, 0, size, 2);
    pen.fillRect(0, 0, 2, size);
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

/** 타일 한 장의 길이(m) */
const TILE = 1.04;

// 바닥 판의 그림 좌표를 m 에 맞춘다(그림 하나를 길이가 다른 층들이 같이 쓴다)
function scaleTiles(geometry: THREE.PlaneGeometry, width: number, depth: number) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    const u = (uv.getX(i) * width) / TILE,
      v = (uv.getY(i) * depth) / TILE;
    uv.setXY(i, u, v);
  }
}
