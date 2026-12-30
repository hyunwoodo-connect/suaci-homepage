import * as THREE from "three";

import type { RoomSet, SetParts } from "@/lib/avatar/room";
import { listenTurn } from "@/lib/avatar/turn-drag";

import { Island } from "./island";
import { ISLES, PLAIN } from "./isles";

// refresh 맨 위의 내 섬: 떠 있는 섬에 내 아바타만 산다.
// 밀면 아바타가 돌고(손을 떼고 조금 뒤 다시 앞을 본다), 톡 누르면 폴짝 뛰며 다음 춤을 춘다. 페이지를 굴리면 카메라가 위로 물러난다

/** 화각과 카메라: 보통 자리, 페이지를 굴려 물러난 자리 */
const FOV = 40;
const NEAR = { y: 0.45, z: 5.2, aim: -0.42, tallAim: -0.34 },
  FAR = { y: 3.2, z: 6.2, aim: -0.4 };
/** 밀어 도는 각(라디안/px) */
const TURN_PER_PX = 0.011;
/** 손을 뗀 뒤 다시 앞을 보기까지 쉬는 시간(초)과 돌아오는 빠르기(초당) */
const REST_SECONDS = 2,
  RETURN_RATE = 2.4;
/** 마우스를 따라 카메라가 비켜서는 폭(m) */
const LEAN = 0.3;
/** 이보다 덜 움직였으면 톡 누른 것이다(px) */
const TAP_SLOP = 8;

/** 내 섬을 차린다(방의 set 에 넘긴다). 미는 손은 parts.onTurn 으로 알린다 */
export function myIsland(parts: SetParts): RoomSet {
  return new World(parts);
}

/* ─── 내부 ─────────────────────────── */

class World implements RoomSet {
  private readonly island: Island;
  private readonly ray = new THREE.Raycaster();
  private camera: THREE.PerspectiveCamera | null = null;
  private time = 0;
  private spin = 0;
  private rest = REST_SECONDS;
  private lean = { x: 0, y: 0 };
  private readonly leanAim = { x: 0, y: 0 };
  private press: { x: number; y: number } | null = null;
  private readonly undo: (() => void)[] = [];

  constructor(private readonly parts: SetParts) {
    const asked = new URLSearchParams(location.search).get("isle"),
      isle = ISLES.find((one) => one.id === asked) ?? PLAIN;
    this.island = new Island(isle);
    parts.scene.add(this.island.group);
    const keys = [...isle.things, ...isle.far].map((spot) => spot.key);
    parts.load([...new Set(keys)], (key, model) => this.island.place(key, model));
    this.listen();
  }

  step(dt: number, camera: THREE.PerspectiveCamera, isDressing: boolean) {
    this.camera = camera;
    if (!this.parts.isStill) this.time += dt;
    this.island.update(this.time);
    if (isDressing) return;
    this.turn(dt);
    this.aim(dt, camera);
  }

  dispose() {
    for (const stop of this.undo) stop();
    this.island.dispose();
  }

  // 민 만큼 돌다가 멎고, 잠깐 뒤 가까운 쪽으로 돌아 앞을 본다
  private turn(dt: number) {
    const avatar = this.parts.avatar;
    this.rest += dt;
    avatar.rotation.y += this.spin * dt;
    const calm = -3.2 * dt;
    this.spin *= Math.exp(calm);
    if (this.rest < REST_SECONDS) return;
    const full = Math.PI * 2,
      turns = avatar.rotation.y / full,
      rounds = Math.round(turns),
      gap = rounds * full - avatar.rotation.y,
      ease = -RETURN_RATE * dt;
    avatar.rotation.y += gap * (1 - Math.exp(ease));
  }

  // 페이지를 굴린 만큼 위로 물러나고, 마우스를 따라 조금 비켜선다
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
    // 세운 폰은 폭이 좁아 섬이 다 담기게 물러선다
    const isTall = camera.aspect < 0.8,
      near = isTall ? NEAR.z + 1.3 : NEAR.z,
      nearAim = isTall ? NEAR.tallAim : NEAR.aim;
    const y = THREE.MathUtils.lerp(NEAR.y, FAR.y, back),
      z = THREE.MathUtils.lerp(near, FAR.z, back),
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
    };
    const up = (e: PointerEvent) => {
      const press = this.press;
      this.press = null;
      if (!press || !canPlay()) return;
      const dx = e.clientX - press.x,
        dy = e.clientY - press.y,
        moved = Math.hypot(dx, dy);
      if (moved < TAP_SLOP && this.isOnAvatar(e)) this.parts.poke();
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
        this.parts.onTurn();
        this.rest = 0;
        this.parts.avatar.rotation.y += dx * TURN_PER_PX;
      },
      onRelease: (speed) => {
        this.spin = speed * TURN_PER_PX;
      },
    });
    this.undo.push(stopTurn);
  }

  // 손이 아바타 위에 있나: 몸을 감싼 상자에 광선이 걸린다
  private isOnAvatar(e: PointerEvent): boolean {
    if (!this.camera) return false;
    const at = this.placeOf(e);
    this.ray.setFromCamera(at, this.camera);
    const min = new THREE.Vector3(-0.5, -0.8, -0.3),
      max = new THREE.Vector3(0.5, 0.95, 0.3),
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
