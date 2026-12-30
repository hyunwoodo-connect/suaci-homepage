import * as THREE from "three";

import type { RoomSet, SetParts } from "@/lib/avatar/room";
import { listenTurn } from "@/lib/avatar/turn-drag";

import { Island } from "./island";
import type { RingGame } from "./ring";
import { GameRing } from "./ring";

// refresh 의 3D 로비: 떠 있는 섬 가운데에 내 아바타가 서고 게임 타일이 둘레를 돈다.
// 아바타를 잡고 밀면 아바타가 돌고, 그 밖을 밀면 고리가 돈다. 페이지를 굴리면 카메라가 위로 물러나며 섬이 통째로 보인다

/** 로비가 화면에 알리는 것 */
export interface WorldHandlers {
  /** 앞에 온 게임이 바뀌었다 */
  onFront(index: number): void;
  /** 앞의 게임을 눌렀다 */
  onOpen(index: number): void;
  /** 손으로 밀었다 */
  onTurn(): void;
}

/** 화면이 로비를 부리는 손잡이 */
export interface WorldRemote {
  go(by: number): void;
  /** 그 차례의 게임을 앞으로 부른다 */
  show(index: number): void;
}

/** 화각과 카메라: 보통 자리, 페이지를 굴려 물러난 자리 */
const FOV = 44;
const NEAR = { y: 1.0, z: 6.3, aim: -0.86, tallAim: -0.7 },
  FAR = { y: 4.8, z: 8.4, aim: -0.7 };
/** 밀어 도는 각(라디안/px): 고리와 아바타 */
const RING_PER_PX = 0.0042,
  AVATAR_PER_PX = 0.011;
/** 마우스를 따라 카메라가 비켜서는 폭(m) */
const LEAN = 0.35;

/** 무대를 차리는 함수를 만든다(방의 set 에 넘긴다). remote 는 화면의 단추가 부린다 */
export function gameWorld(
  games: readonly RingGame[],
  on: WorldHandlers,
): { set: (parts: SetParts) => RoomSet; remote: WorldRemote } {
  let ring: GameRing | null = null;
  return {
    remote: { go: (by) => ring?.go(by), show: (index) => ring?.call(index) },
    set: (parts) => {
      const world = new World(parts, games, on);
      ring = world.ring;
      return world;
    },
  };
}

/* ─── 내부 ─────────────────────────── */

class World implements RoomSet {
  readonly ring: GameRing;
  private readonly island: Island;
  private readonly ray = new THREE.Raycaster();
  private camera: THREE.PerspectiveCamera | null = null;
  private time = 0;
  private spin = 0;
  private isAvatarHeld = false;
  private lean = { x: 0, y: 0 };
  private readonly leanAim = { x: 0, y: 0 };
  private press: { x: number; y: number } | null = null;
  private readonly undo: (() => void)[] = [];

  constructor(
    private readonly parts: SetParts,
    games: readonly RingGame[],
    private readonly on: WorldHandlers,
  ) {
    this.ring = new GameRing(games, (index) => on.onFront(index));
    this.island = new Island(parts.loader);
    parts.scene.add(this.island.group, this.ring.group);
    this.listen();
  }

  step(dt: number, camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    if (!this.parts.isStill) this.time += dt;
    this.ring.update(dt, this.time);
    this.island.update(this.time);
    const avatar = this.parts.avatar;
    avatar.rotation.y += this.spin * dt;
    const calm = -3.2 * dt;
    this.spin *= Math.exp(calm);
    this.aim(dt, camera);
  }

  dispose() {
    for (const stop of this.undo) stop();
    this.ring.dispose();
    this.island.dispose();
  }

  // 페이지를 굴린 만큼 위로 물러나고, 마우스를 따라 조금 비켜선다. 좁은 화면은 고리가 담기게 더 물러선다
  private aim(dt: number, camera: THREE.PerspectiveCamera) {
    const box = this.parts.canvas.getBoundingClientRect(),
      height = Math.max(1, box.height),
      rolled = -box.top / height,
      gone = THREE.MathUtils.clamp(rolled, 0, 1),
      back = gone * gone * (3 - 2 * gone);
    const ease = -4 * dt,
      follow = 1 - Math.exp(ease);
    this.lean.x += (this.leanAim.x - this.lean.x) * follow;
    this.lean.y += (this.leanAim.y - this.lean.y) * follow;
    const y = THREE.MathUtils.lerp(NEAR.y, FAR.y, back),
      z = THREE.MathUtils.lerp(NEAR.z, FAR.z, back),
      // 세운 폰은 아래에 자리가 남아 덜 올려다 둔다
      nearAim = camera.aspect < 0.8 ? NEAR.tallAim : NEAR.aim,
      aimY = THREE.MathUtils.lerp(nearAim, FAR.aim, back);
    camera.fov = FOV;
    camera.updateProjectionMatrix();
    camera.up.set(0, 1, 0);
    const eye = y - this.lean.y;
    camera.position.set(this.lean.x, eye, z);
    camera.lookAt(0, aimY, 0);
  }

  private listen() {
    const { canvas, canPlay } = this.parts;
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      this.press = { x: e.clientX, y: e.clientY };
      this.isAvatarHeld = this.isOnAvatar(e);
    };
    const up = (e: PointerEvent) => {
      const press = this.press;
      this.press = null;
      if (!press || !canPlay()) return;
      const dx = e.clientX - press.x,
        dy = e.clientY - press.y,
        moved = Math.hypot(dx, dy);
      if (moved < 8) this.tap(e);
    };
    const hover = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || this.parts.isStill) return;
      const at = this.placeOf(e);
      this.leanAim.x = at.x * LEAN;
      this.leanAim.y = -at.y * LEAN * 0.5;
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointermove", hover);
    this.undo.push(() => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointermove", hover);
    });
    const stopTurn = listenTurn(canvas, {
      canTurn: canPlay,
      onHold: () => {
        this.spin = 0;
      },
      onMove: (dx) => {
        this.on.onTurn();
        const by = dx * RING_PER_PX;
        if (this.isAvatarHeld) this.parts.avatar.rotation.y += dx * AVATAR_PER_PX;
        else this.ring.turn(by);
      },
      onRelease: (speed) => {
        const flung = speed * RING_PER_PX;
        if (this.isAvatarHeld) this.spin = speed * AVATAR_PER_PX;
        else this.ring.release(flung);
      },
    });
    this.undo.push(stopTurn);
  }

  // 누른 타일: 앞의 것이면 들어가고, 아니면 앞으로 부른다
  private tap(e: PointerEvent) {
    if (!this.camera) return;
    const at = this.placeOf(e);
    this.ray.setFromCamera(at, this.camera);
    const index = this.ring.hit(this.ray);
    if (index === null) return;
    if (index === this.ring.front) this.on.onOpen(index);
    else this.ring.call(index);
  }

  // 손이 아바타 위에 있나: 몸을 감싼 기둥에 광선이 걸리고, 그 앞을 타일이 가리지 않는다
  private isOnAvatar(e: PointerEvent): boolean {
    if (!this.camera) return false;
    const at = this.placeOf(e);
    this.ray.setFromCamera(at, this.camera);
    if (this.ring.hit(this.ray) !== null) return false;
    const min = new THREE.Vector3(-0.42, -0.8, -0.3),
      max = new THREE.Vector3(0.42, 0.85, 0.3),
      body = new THREE.Box3(min, max);
    return this.ray.ray.intersectsBox(body);
  }

  // 캔버스 안의 자리(-1..1)
  private placeOf(e: PointerEvent): THREE.Vector2 {
    const box = this.parts.canvas.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 2 - 1,
      y = -((e.clientY - box.top) / box.height) * 2 + 1;
    return new THREE.Vector2(x, y);
  }
}
