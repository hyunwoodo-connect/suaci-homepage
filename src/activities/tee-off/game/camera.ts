import * as THREE from "three";

import { clamp, smooth } from "@/lib/game-kit/maths";

import type { Course } from "./course";
import { BALL } from "./ground";
import { pace, share } from "./measure";

// 내려다보는 눈: 홀 하나(공과 구멍과 튕길 벽)를 화면에 꽉 채우고, 공이 나가면 따라가고, 끝에는 구멍 속으로 들어간다

/** 내려다보는 각 */
const PITCH = 0.92;
/** 공이 늘 들어 있어야 하는 화면의 몫: 옆 · 아래 · 위쪽 표시가 차지하는 높이(px) */
const KEEP = { side: 0.97, bottom: -0.95, bar: 60 } as const;
/** 거리와 자리를 맞춰 보는 번수 */
const ROUNDS = 14;

/** 눈이 보는 자리와 거리 · 내려다보는 각 · 눕힌 폰에서 옆에 선 정도(0 또는 1) */
interface View {
  x: number;
  y: number;
  z: number;
  far: number;
  pitch: number;
  side: number;
}

/** 이 게임의 눈 */
export class Lens {
  /** 눕힌 폰: 코스를 왼쪽에서 오른쪽으로 눕혀 본다 */
  isWide = false;
  /** 바라보는 자리 · 거리 */
  readonly eye = { x: 0, z: 0, far: 12 };
  /** 이 홀을 다 담는 자리 · 거리 */
  readonly goal = { x: 0, z: 0, far: 12 };
  /** 이 홀이 뒤로 밀린 z */
  private offset = 0;
  private readonly ray = new THREE.Vector3();

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
  ) {}

  fit(aspect: number) {
    this.isWide = aspect > 1;
    this.camera.fov = this.isWide ? 26 : 34;
    this.camera.updateProjectionMatrix();
  }

  /** 이 홀 전체가 화면에 들어오는 거리와 자리를 셈한다 */
  frame(course: Course, offset: number) {
    this.offset = offset;
    const { half, wide } = this.reach(),
      sin = Math.sin(PITCH),
      cos = Math.cos(PITCH),
      corners = cornersOf(course),
      // 위쪽 시계와 아래쪽 안내가 가리는 몫을 뺀다
      top = this.isWide ? 0.68 : 0.8,
      bottom = this.isWide ? -0.82 : -0.84,
      side = this.isWide ? 0.9 : 0.97,
      end = corners[2][2];
    let cx = 0,
      cy = end / 2,
      far = 14;
    for (let round = 0; round < ROUNDS; round += 1) {
      let left = 9,
        right = -9,
        up = -9,
        down = 9;
      for (const [x, h, y] of corners) {
        // 화면의 오른쪽·깊이 쪽 축
        const u = this.isWide ? y - cy : x - cx,
          v = this.isWide ? -(x - cx) : y - cy,
          depth = far + v * cos - h * sin,
          sx = u / (depth * wide),
          sy = (v * sin + h * cos) / (depth * half);
        left = Math.min(left, sx);
        right = Math.max(right, sx);
        up = Math.max(up, sy);
        down = Math.min(down, sy);
      }
      const across = (right - left) / (side * 2),
        tall = (up - down) / (top - bottom),
        midU = ((left + right) / 2) * far * wide,
        midV = (((up + down) / 2 - (top + bottom) / 2) * far * half) / sin;
      far *= Math.max(across, tall);
      if (this.isWide) {
        cy += midU;
        cx -= midV;
      } else {
        cx += midU;
        cy += midV;
      }
    }
    const z = offset - cy;
    Object.assign(this.goal, { x: cx, z, far });
  }

  /** 옮겨 가지 않고 바로 그 자리를 본다 */
  snap() {
    Object.assign(this.eye, this.goal);
  }

  /** 이 홀로 다가간다. aside: 옆 물에 빠진 공을 따라가는 만큼(m) */
  follow(aside: number, dt: number) {
    const { eye, goal } = this,
      step = pace(4.2, dt);
    eye.x += (goal.x + aside - eye.x) * step;
    eye.z += (goal.z - eye.z) * step;
    eye.far += (goal.far - eye.far) * step;
  }

  /** 공이 화면 밖이나 위쪽 표시 뒤로 나가려 하면 그만큼 눈을 옮긴다 */
  keep(at: THREE.Vector3, small: number) {
    const { eye, isWide } = this,
      { half, wide } = this.reach(),
      sin = Math.sin(PITCH),
      cos = Math.cos(PITCH),
      top = 1 - (KEEP.bar * 2) / (this.canvas.clientHeight || 1),
      r = BALL * small * 1.12;
    for (let round = 0; round < 4; round += 1) {
      const u = isWide ? eye.z - at.z : at.x - eye.x,
        v = isWide ? eye.x - at.x : eye.z - at.z,
        depth = eye.far + v * cos - at.y * sin,
        across = depth * wide * KEEP.side - r,
        high = v * sin + at.y * cos,
        ceiling = depth * half * top - r,
        ground = depth * half * KEEP.bottom + r,
        moveU = u - clamp(u, -across, across),
        moveV = (high - clamp(high, ground, ceiling)) / sin;
      if (isWide) {
        eye.z -= moveU;
        eye.x -= moveV;
      } else {
        eye.x += moveU;
        eye.z -= moveV;
      }
    }
  }

  /** 노는 동안의 눈. 본 자리를 돌려준다(해가 따라온다) */
  watch(): THREE.Vector3 {
    const view = this.view();
    return this.place(view);
  }

  /** 구멍 속으로 빨려 들어간다. along: 들어간 몫(0..1) */
  dive([cupX, , cupZ]: readonly [number, number, number], along: number): THREE.Vector3 {
    const view = this.view(),
      gone = smooth(along);
    view.x += (cupX - view.x) * gone;
    view.z += (cupZ - view.z) * gone;
    view.far += (1.4 - view.far) * gone * gone;
    view.pitch += (Math.PI / 2 - 0.05 - view.pitch) * gone;
    return this.place(view);
  }

  /** 쿠션 굴 안. t: 들어온 뒤의 시간(초) */
  nest(den: THREE.Vector3, t: number): THREE.Vector3 {
    const coming = share(t, 0.5, 2),
      near = smooth(coming),
      far = this.isWide ? 11 - near * 2 : 15 - near * 4.4;
    return this.place({
      x: den.x,
      y: den.y + 0.7,
      z: den.z + 0.15,
      far,
      pitch: 0.95 + near * 0.12,
      side: 0,
    });
  }

  /** 이 홀의 평면 (x, y) → 화면 px */
  onPage(x: number, y: number): { x: number; y: number } {
    const z = this.offset - y;
    this.ray.set(x, 0, z).project(this.camera);
    return {
      x: (this.ray.x * 0.5 + 0.5) * this.canvas.clientWidth,
      y: (0.5 - this.ray.y * 0.5) * this.canvas.clientHeight,
    };
  }

  /** 화면 px → 이 홀의 평면 */
  onGround(px: number, py: number): { x: number; y: number } {
    const nx = (px / this.canvas.clientWidth) * 2 - 1,
      ny = 1 - (py / this.canvas.clientHeight) * 2,
      { position } = this.camera;
    this.ray.set(nx, ny, 0.5).unproject(this.camera).sub(position);
    const far = -position.y / this.ray.y;
    return {
      x: position.x + this.ray.x * far,
      y: this.offset - (position.z + this.ray.z * far),
    };
  }

  /* ─── 내부 ─────────────────────────── */

  // 1m 앞에서 화면의 반이 담는 높이와 폭(m)
  private reach(): { half: number; wide: number } {
    const view = (this.camera.fov * Math.PI) / 360,
      half = Math.tan(view);
    return { half, wide: half * (this.camera.aspect || 0.5) };
  }

  private view(): View {
    return { ...this.eye, y: 0, pitch: PITCH, side: this.isWide ? 1 : 0 };
  }

  private place({ x, y, z, far, pitch, side }: View): THREE.Vector3 {
    const flat = Math.cos(pitch) * far,
      fromX = x + side * flat,
      fromY = y + Math.sin(pitch) * far,
      fromZ = z + (1 - side) * flat;
    this.camera.position.set(fromX, fromY, fromZ);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(x, y, z);
    this.camera.updateMatrixWorld();
    return this.ray.set(x, y, z);
  }
}

/* ─── 내부 ─────────────────────────── */

// 화면에 꼭 들어야 하는 점들(x, 높이, y): 바닥의 네 귀퉁이와, 공이 다가오면 들리는 깃발의 끝
function cornersOf({ floor, cup }: Course): [number, number, number][] {
  const xs = floor.map(([x]) => x),
    low = Math.min(...xs) - 0.3,
    high = Math.max(...xs) + 0.3,
    end = Math.max(cup[1] + 1.5, ...floor.map(([, y]) => y)) + 0.25;
  return [
    [low, 0, -1.4],
    [high, 0, -1.4],
    [low, 0, end],
    [high, 0, end],
    [cup[0], 2.5, cup[1]],
  ];
}
