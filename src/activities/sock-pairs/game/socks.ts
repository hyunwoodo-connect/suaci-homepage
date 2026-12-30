import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { drawTexture } from "@/lib/game-kit/solid";

import type { SockKind } from "./kinds";
import { KIND_COLORS, PATTERN_SIZE, paintPattern } from "./patterns";

// 양말을 빚는 곳: 무늬마다의 재질, 납작하고 통통한 양말 한 짝, 돌돌 만 켤레 뭉치.
// 뭉치는 내 손에서 말려 어깨 너머 서랍 칸으로 크게 날아간다

/** 양말의 길이(m) — 멀리 있는 발끝의 무늬도 읽히게 진짜보다 크다 */
export const SOCK_LENGTH = 0.6;
/** 양말의 발끝까지(양말 가운데에서 +x 로)와 발의 가운데 줄(+z 로) — 길이에 대한 비 */
export const TOE_REACH = 0.56,
  FOOT_LINE = 0.27;
/** 서랍에 든 켤레 뭉치의 반지름(m) */
export const PAIR_RADIUS = 0.075;
/** 손에서 마는 시간과 서랍까지 날아가는 시간(ms), 날아가는 포물선의 높이(m) */
export const ROLL_MS = 220,
  THROW_MS = 460;
const THROW_LIFT = 1.2;
/** 앞코 띠가 덮는 둥근 끝의 각(라디안) */
const CAP_SWEEP = 1.7;
const QUARTER_TURN = Math.PI / 2;
/** 앞코·뒤꿈치 띠: 무늬가 없는 양말은 바탕을 이만큼 짙게 */
const TRIM_SHADE = 0.62;

/** 그 무늬 양말의 앞코·뒤꿈치 띠의 색: 무늬색(무늬가 없으면 짙은 바탕색) */
export function trimOf(kind: SockKind): THREE.Color {
  const [base, mark] = KIND_COLORS[kind],
    trim = new THREE.Color(mark);
  if (mark === base) trim.multiplyScalar(TRIM_SHADE);
  return trim;
}

/** 날아가는 뭉치 하나 */
interface Flier {
  mesh: THREE.Mesh;
  /** 떠나는 곳 — 내 손(움직인다)을 그대로 든다 */
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** 손을 떠난 자리 */
  start: THREE.Vector3;
  /** 손을 떠나는 때(ms) */
  since: number;
  onLand: () => void;
}

/** 양말 공방 */
export class Socks {
  readonly root = new THREE.Group();
  private fliers: Flier[] = [];
  private readonly sockGeometry = buildSock();
  private readonly capGeometry = buildCaps();
  private readonly bands: THREE.MeshStandardMaterial[] = [];
  private readonly pairGeometry = new THREE.SphereGeometry(PAIR_RADIUS, 14, 10);
  private readonly materials = new Map<SockKind, THREE.MeshStandardMaterial>();

  /** 그 무늬의 재질(양말과 서랍 속 뭉치가 같이 쓴다) */
  materialOf(kind: SockKind): THREE.MeshStandardMaterial {
    const known = this.materials.get(kind);
    if (known) return known;
    const map = drawTexture(PATTERN_SIZE, PATTERN_SIZE, (pen) => paintPattern(pen, kind));
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.82 });
    material.envMapIntensity = 0.35;
    this.materials.set(kind, material);
    return material;
  }

  /** 서랍에 넣을 켤레 뭉치 하나를 만든다 */
  pairBall(kind: SockKind): THREE.Mesh {
    const material = this.materialOf(kind),
      mesh = new THREE.Mesh(this.pairGeometry, material);
    mesh.castShadow = true;
    return mesh;
  }

  /** 바닥에 누운 양말 한 짝(발끝이 +x). 재질은 부르는 쪽이 갈아 끼우고, 앞코·뒤꿈치 띠의 색은 tint 로 맞춘다.
   *  clip: 숨은 양말을 자르는 면(띠도 같이 잘린다) */
  sock(material: THREE.Material, clip: THREE.Plane | null = null): THREE.Mesh {
    const mesh = new THREE.Mesh(this.sockGeometry, material),
      band = new THREE.MeshStandardMaterial({ roughness: 0.82, side: THREE.DoubleSide }),
      caps = new THREE.Mesh(this.capGeometry, band);
    band.envMapIntensity = 0.35;
    if (clip) band.clippingPlanes = [clip];
    band.clipShadows = true;
    this.bands.push(band);
    mesh.castShadow = true;
    caps.castShadow = true;
    mesh.add(caps);
    return mesh;
  }

  /** 그 양말의 앞코·뒤꿈치 띠를 그 무늬의 색으로 물들인다 */
  tint(sock: THREE.Mesh, kind: SockKind) {
    const [caps] = sock.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[],
      trim = trimOf(kind);
    caps?.material.color.copy(trim);
  }

  /** 켤레 뭉치를 from(내 손)에서 말다가 since 에 to(서랍 칸)로 던진다 */
  toss(kind: SockKind, from: THREE.Vector3, to: THREE.Vector3, since: number, onLand: () => void) {
    const mesh = this.pairBall(kind),
      goal = to.clone();
    this.root.add(mesh);
    const start = new THREE.Vector3();
    this.fliers.push({ mesh, from, to: goal, start, since, onLand });
  }

  /** 한 프레임 */
  update(now: number, dt: number) {
    const spin = ease(1, dt) * 14;
    this.fliers = this.fliers.filter((flier) => {
      const { mesh } = flier,
        rolled = 1 + (now - flier.since) / ROLL_MS,
        grown = THREE.MathUtils.clamp(rolled, 0, 1),
        along = (now - flier.since) / THROW_MS;
      mesh.rotation.x += spin;
      if (along <= 0) {
        // 아직 손안: 손을 따라다니며 커진다
        flier.start.copy(flier.from);
        mesh.position.copy(flier.from);
        const size = grown * 1.5;
        mesh.scale.setScalar(size);
        return true;
      }
      const flown = Math.min(1, along),
        swing = flown * Math.PI,
        arc = Math.sin(swing) * THROW_LIFT,
        shrunk = 1.5 - flown * 0.5;
      mesh.position.lerpVectors(flier.start, flier.to, flown);
      mesh.position.y += arc;
      mesh.scale.setScalar(shrunk);
      if (flown < 1) return true;
      mesh.removeFromParent();
      flier.onLand();
      return false;
    });
  }

  /** 날아가던 것을 다 치운다(새 판) */
  clear() {
    for (const flier of this.fliers) flier.mesh.removeFromParent();
    this.fliers = [];
  }

  dispose() {
    this.clear();
    this.root.removeFromParent();
    this.sockGeometry.dispose();
    this.capGeometry.dispose();
    for (const band of this.bands) band.dispose();
    this.pairGeometry.dispose();
    for (const material of this.materials.values()) {
      material.map?.dispose();
      material.dispose();
    }
  }
}

/* ─── 내부 ─────────────────────────── */

// 앞코와 뒤꿈치의 색 띠: 양말 모양에서 발끝의 둥근 끝과 뒤꿈치 모퉁이만 떼어 양말보다 살짝 도톰하게 민다 — 양말 위에 덧씌운 띠로 보인다
function buildCaps(): THREE.BufferGeometry {
  const toe: THREE.Vector2[] = [],
    heel: THREE.Vector2[] = [];
  for (let step = 0; step <= 8; step += 1) {
    const along = step / 8,
      angle = (along - 0.5) * CAP_SWEEP,
      toeX = 0.8 + Math.cos(angle) * 0.23,
      toeY = 0.23 + Math.sin(angle) * 0.23,
      // 뒤꿈치: 양말 모양의 그 모퉁이 곡선을 따라간다
      t = 0.12 + along * 0.6,
      rest = 1 - t,
      heelX = rest * rest * 0.26 + t * t * 0.03,
      heelY = t * t * 0.3,
      toePoint = new THREE.Vector2(toeX, toeY),
      heelPoint = new THREE.Vector2(heelX, heelY);
    toe.push(toePoint);
    heel.push(heelPoint);
  }
  const shapes = [new THREE.Shape(toe), new THREE.Shape(heel)],
    geometry = new THREE.ExtrudeGeometry(shapes, {
      depth: 0.1,
      bevelEnabled: true,
      bevelSize: 0.078,
      bevelThickness: 0.098,
      bevelSegments: 3,
    });
  geometry.translate(-0.5, -0.5, 0.09);
  geometry.rotateX(-QUARTER_TURN);
  geometry.scale(SOCK_LENGTH, SOCK_LENGTH, SOCK_LENGTH);
  return geometry;
}

// 통통한 양말: 양말 모양을 두껍게 밀어 올리고 가장자리를 둥글린 뒤 바닥에 눕힌다. 무늬는 위에서 본 그대로 입힌다
function buildSock(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.08, 1);
  shape.lineTo(0.5, 1);
  shape.lineTo(0.52, 0.56);
  shape.quadraticCurveTo(0.54, 0.46, 0.66, 0.46);
  shape.lineTo(0.8, 0.46);
  shape.absarc(0.8, 0.23, 0.23, QUARTER_TURN, -QUARTER_TURN, true);
  shape.lineTo(0.26, 0);
  shape.quadraticCurveTo(0, 0, 0.03, 0.3);
  shape.lineTo(0.08, 1);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelSize: 0.07,
    bevelThickness: 0.09,
    bevelSegments: 3,
    curveSegments: 8,
  });
  const position = geometry.attributes.position,
    uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    const u = (position.getX(i) + 0.07) / 1.17,
      v = (position.getY(i) + 0.07) / 1.14;
    uv.setXY(i, u, v);
  }
  geometry.translate(-0.5, -0.5, 0.09);
  geometry.rotateX(-QUARTER_TURN);
  geometry.scale(SOCK_LENGTH, SOCK_LENGTH, SOCK_LENGTH);
  return geometry;
}
