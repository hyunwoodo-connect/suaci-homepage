import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { swing } from "@/lib/game-kit/maths";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { SOCK_SIZE } from "./layout";
import type { Round, Sock } from "./rules";
import type { Socks } from "./socks";
import { SOCK_LENGTH } from "./socks";

// 방바닥의 양말 더미를 그린다. 양말은 바구니(나 고양이 입, 서랍)에서 포물선으로 날아와 떨어지고, 겹친 것은 위에 얹힌다.
// 누르면 들린다(떠오르고 커지고 짙은 테두리가 둘린다). 짝이 맞으면 둘이 서로에게 날아가 만나고, 틀리면 둘 다 테두리를 두른 채 부르르 떤다

/** 양말의 크기(양말 모델에 대한 배율)와 납작한 정도 */
const SIZE = SOCK_SIZE / SOCK_LENGTH,
  FLAT = 0.5;
/** 러그 위에 얹히는 높이와 한 겹마다 더 올라가는 높이(m) */
const FLOOR_Y = 0.04,
  STACK_STEP = 0.06;
/** 들린 높이(m)와 커지는 비 */
const LIFT = 0.2,
  GROW = 0.16;
/** 날아오는 시간(초)과 포물선의 높이(m), 차례로 떨어지는 간격(초) */
const FLY = 0.46,
  FLY_HIGH = 0.9,
  STAGGER = 0.07;
/** 짝이 만나러 가는 시간 · 틀려서 떠는 시간(초) */
const JOIN = 0.2,
  SHAKE = 0.5;
/** 고양이가 문 양말의 크기(양말 모델에 대한 배율) */
const HELD_SIZE = 0.62;
const QUARTER_TURN = Math.PI / 2;
/** 만나는 자리의 높이(m) */
const MEET_HIGH = 0.75;

/** 더미의 양말 하나 */
interface Item {
  mesh: THREE.Mesh;
  /** 놓일 자리 */
  home: THREE.Vector3;
  turn: number;
  /** 좌우로 뒤집힌 쪽(1 · -1) */
  side: number;
  /** 날아오는 중이면 떠난 자리와 지난 시간(초, 음수면 아직 안 떠났다) */
  fly: { from: THREE.Vector3; t: number } | null;
  /** 들린 정도(0..1)와 가려는 쪽 */
  lift: number;
  wantLift: number;
  /** 떨고 남은 시간 · 떨어져서 눌린 정도 · 꼼지락거리나 */
  shake: number;
  squash: number;
  isNudged: boolean;
}

/** 만나러 가는 두 짝 */
interface Joining {
  meshes: [THREE.Mesh, THREE.Mesh];
  from: [THREE.Vector3, THREE.Vector3];
  to: THREE.Vector3;
  t: number;
  onMeet: (at: THREE.Vector3) => void;
}

/** 양말 더미 */
export class Pile {
  readonly root = new THREE.Group();
  private readonly items = new Map<number, Item>();
  private readonly joining: Joining[] = [];
  /** 테두리 둘: 든 것 하나, 틀렸을 때는 둘 다 */
  private readonly rims: [THREE.Mesh, THREE.Mesh];
  /** 지금 테두리를 두른 것들 */
  private rimmed: readonly Item[] = [];
  private time = 0;

  constructor(private readonly socks: Socks) {
    this.rims = [socks.rim(), socks.rim()];
  }

  /** 누를 수 있는 양말들 */
  get meshes(): THREE.Mesh[] {
    return [...this.items.values()].map((item) => item.mesh).filter((mesh) => mesh.visible);
  }

  /** 그 양말 그림이 어느 양말인가(id). 더미의 것이 아니면 null */
  idOf(mesh: THREE.Object3D): number | null {
    const id: unknown = mesh.userData.sockId;
    return typeof id === "number" ? id : null;
  }

  /** 그 양말을 제자리에 바로 놓는다(판의 처음) */
  lay(sock: Sock) {
    const item = this.make(sock);
    item.mesh.position.copy(item.home);
  }

  /** 그 양말이 from 에서 날아와 제자리에 떨어진다. order: 몇 번째로 떨어지나 */
  throwIn(sock: Sock, from: THREE.Vector3, order = 0) {
    const item = this.items.get(sock.id) ?? this.make(sock);
    this.root.add(item.mesh);
    item.home.set(sock.x, item.home.y, sock.z);
    item.turn = sock.turn;
    item.side = sock.isMirrored ? -1 : 1;
    item.fly = { from: from.clone(), t: -order * STAGGER };
    item.mesh.position.copy(from);
    item.mesh.visible = order === 0;
  }

  /** 놓인 차례가 바뀌었다: 겹친 정도에 맞춰 밑에 깔린 것은 낮게, 얹힌 것은 높게 */
  settle(round: Round) {
    const depths = round.depths();
    for (const [id, item] of this.items) {
      const depth = depths.get(id) ?? 0;
      item.home.y = FLOOR_Y + depth * STACK_STEP;
    }
  }

  /** 그 양말을 든다(null 이면 다 내려놓는다) */
  pick(id: number | null) {
    for (const [each, item] of this.items) item.wantLift = each === id ? 1 : 0;
    const held = id === null ? undefined : this.items.get(id);
    const rimmed = held ? [held] : [];
    this.rim(rimmed);
  }

  /** 틀렸다: 두 짝이 테두리를 두른 채 부르르 떤다 */
  shake(ids: readonly number[]) {
    const shaken = ids.flatMap((id) => this.items.get(id) ?? []);
    for (const item of shaken) {
      item.shake = SHAKE;
      item.wantLift = 0;
    }
    this.rim(shaken);
  }

  /** 그 양말이 꼼지락거려 눈에 띈다(null 이면 그만둔다) */
  nudge(id: number | null) {
    for (const [each, item] of this.items) item.isNudged = each === id;
  }

  /** 두 짝이 서로에게 날아가 만난다. 만나면 그 자리를 onMeet 에 준다(더미에서는 바로 빠진다). near: 더미에 없는 짝(내 발의 것)이 있는 자리 */
  join(ids: readonly [number, number], near: THREE.Vector3, onMeet: (at: THREE.Vector3) => void) {
    const spots = ids.map((id) => this.items.get(id)?.mesh.position.clone() ?? near.clone()),
      meshes = ids.map((id) => this.take(id) ?? new THREE.Mesh()),
      to = spots[0].clone().add(spots[1]).multiplyScalar(0.5);
    to.y = MEET_HIGH;
    this.joining.push({
      meshes: [meshes[0], meshes[1]],
      from: [spots[0], spots[1]],
      to,
      t: 0,
      onMeet,
    });
  }

  /** 그 양말을 더미에서 빼어 holder 에 매단다(고양이가 문다) */
  give(id: number, holder: THREE.Object3D) {
    const item = this.items.get(id);
    if (!item) return;
    item.fly = null;
    item.lift = 0;
    item.wantLift = 0;
    const { mesh } = item;
    holder.add(mesh);
    mesh.visible = true;
    // 목이 입에 물리고 발이 아래로 늘어진다. 무늬는 고양이 얼굴 쪽을 본다
    mesh.scale.setScalar(HELD_SIZE);
    const hang = -HELD_SIZE * SOCK_LENGTH * 0.42;
    mesh.rotation.set(QUARTER_TURN, 0, 0.5);
    mesh.position.set(0.02, hang, 0.02);
  }

  /** 그 양말이 지금 있는 자리(세계)를 out 에 담는다. 더미에 없으면 null */
  at(id: number, out: THREE.Vector3): THREE.Vector3 | null {
    const item = this.items.get(id);
    return item ? item.mesh.getWorldPosition(out) : null;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    for (const item of this.items.values()) if (item.mesh.parent === this.root) this.pose(item, dt);
    for (const joining of [...this.joining]) this.meet(joining, dt);
    // 다 떨고 내려놓인 것의 테두리는 거둔다
    const isRimIdle = this.rimmed.every((item) => item.shake === 0 && item.wantLift === 0);
    if (isRimIdle && this.rimmed.length > 0) this.rim([]);
  }

  /** 다 치운다(새 판) */
  reset() {
    this.rim([]);
    for (const item of this.items.values()) item.mesh.removeFromParent();
    this.items.clear();
    for (const { meshes } of this.joining) for (const mesh of meshes) mesh.removeFromParent();
    this.joining.length = 0;
  }

  dispose() {
    this.reset();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private make(sock: Sock): Item {
    const mesh = this.socks.sock(sock.kind);
    mesh.userData.sockId = sock.id;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    const item: Item = {
      mesh,
      home: new THREE.Vector3(sock.x, FLOOR_Y, sock.z),
      turn: sock.turn,
      side: sock.isMirrored ? -1 : 1,
      fly: null,
      lift: 0,
      wantLift: 0,
      shake: 0,
      squash: 0,
      isNudged: false,
    };
    this.items.set(sock.id, item);
    return item;
  }

  private take(id: number): THREE.Mesh | undefined {
    const item = this.items.get(id);
    if (!item) return undefined;
    this.items.delete(id);
    for (const rim of this.rims) if (rim.parent === item.mesh) rim.removeFromParent();
    return item.mesh;
  }

  // 테두리를 그 양말들에 두른다(둘까지)
  private rim(items: readonly Item[]) {
    this.rimmed = items;
    this.rims.forEach((rim, order) => {
      const item = items[order];
      if (item) item.mesh.add(rim);
      else rim.removeFromParent();
    });
  }

  // 양말 하나의 모습: 날아오고, 떨어져 눌렸다 펴지고, 들리면 떠올라 커지고, 틀리면 떤다
  private pose(item: Item, dt: number) {
    const { mesh, home } = item,
      still = REDUCED_MOTION ? 0 : 1;
    item.lift += (item.wantLift - item.lift) * ease(18, dt);
    item.squash *= 1 - ease(9, dt);
    item.shake = item.shake > dt ? item.shake - dt : 0;
    let spin = 0;
    if (item.fly) {
      item.fly.t += dt;
      const along = REDUCED_MOTION ? 1 : item.fly.t / FLY,
        flown = THREE.MathUtils.clamp(along, 0, 1),
        arc = swing(flown, Math.PI) * FLY_HIGH;
      mesh.visible = item.fly.t >= 0;
      mesh.position.lerpVectors(item.fly.from, home, flown);
      mesh.position.y += arc;
      spin = (1 - flown) * 5;
      if (flown >= 1) {
        item.fly = null;
        item.squash = 1;
      }
    } else {
      const bob = swing(this.time, 7) * 0.02 * item.lift * still,
        shaking = item.shake > 0.25 ? 1 : item.shake * 4,
        jitter = swing(this.time, 55) * 0.035 * shaking * still,
        x = home.x + jitter,
        y = home.y + item.lift * LIFT + bob;
      mesh.position.set(x, y, home.z);
    }
    // 알려 주는 짝은 꼼지락거리며 부푼다(움직임을 줄인 기기에서도 부풀기는 남긴다)
    const beat = item.isNudged ? swing(this.time, 14) : 0,
      wobble = beat * 0.16 * still,
      pulse = item.isNudged ? 0.06 + beat * 0.05 : 0,
      size = SIZE * (1 + item.lift * GROW + pulse),
      wide = size * item.side,
      tall = size * FLAT * (1 - item.squash * 0.4),
      turn = item.turn + spin + wobble;
    mesh.scale.set(wide, tall, size);
    mesh.rotation.set(0, turn, 0);
  }

  // 두 짝이 가운데 위로 모이며 작아진다. 만나면 사라지고 그 자리를 알린다
  private meet(joining: Joining, dt: number) {
    joining.t += REDUCED_MOTION ? JOIN : dt;
    const along = joining.t < JOIN ? joining.t / JOIN : 1,
      size = SIZE * (1 - along * 0.55),
      tall = size * FLAT;
    joining.meshes.forEach((mesh, order) => {
      mesh.position.lerpVectors(joining.from[order], joining.to, along);
      const wide = mesh.scale.x < 0 ? -size : size;
      mesh.scale.set(wide, tall, size);
      mesh.rotation.y += dt * 14;
    });
    if (along < 1) return;
    for (const mesh of joining.meshes) mesh.removeFromParent();
    const order = this.joining.indexOf(joining);
    this.joining.splice(order, 1);
    joining.onMeet(joining.to);
  }
}
