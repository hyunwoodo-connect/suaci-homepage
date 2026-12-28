import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Socks } from "./socks";
import { FOOT_LINE, SOCK_LENGTH, TOE_REACH } from "./socks";

// 줄다리기 중인 양말: 저쪽(숨을 곳의 입구·고양이의 입·내 발)에 한 끝이 물리고 발끝은 내 두 손에 쥐여 고무줄처럼 늘어난다.
// 저쪽이 힘을 주면 가늘고 팽팽해져 바르르 떨며 색이 짙어지고, 힘이 풀리면 도톰해져 출렁인다 — 이 모습이 당길 때를 알려 준다

/** 양말의 넓은 면이 보는 쪽(화면) */
const FACE = new THREE.Vector3(0, 0.45, 0.9);
/** 이보다 짧으면 그리지 않는다(m) */
const SHORTEST = 0.08;

/** 늘어난 양말 */
export class Rope {
  readonly root = new THREE.Group();
  private readonly plane = new THREE.Plane();
  private readonly material = new THREE.MeshStandardMaterial({
    roughness: 0.82,
    side: THREE.DoubleSide,
    clippingPlanes: [this.plane],
  });
  private readonly mesh: THREE.Mesh;
  private readonly along = new THREE.Vector3();
  private readonly top = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly frame = new THREE.Matrix4();

  constructor(socks: Socks) {
    this.material.envMapIntensity = 0.35;
    this.mesh = socks.sock(this.material);
    this.root.add(this.mesh);
    this.root.visible = false;
  }

  /** 그 무늬로 갈아입는다 */
  wear(pattern: THREE.MeshStandardMaterial) {
    this.material.map = pattern.map;
    this.material.needsUpdate = true;
  }

  /** from(물린 끝)에서 to(내 손)까지 늘인다. tension: 저쪽의 힘(0..1), isLoose: 풀려서 출렁이는 중인가 */
  stretch(from: THREE.Vector3, to: THREE.Vector3, tension: number, isLoose: boolean, time: number) {
    const { along, top, side, mesh, root } = this;
    along.subVectors(to, from);
    const length = along.length();
    root.visible = length > SHORTEST;
    if (!root.visible) return;
    along.divideScalar(length);
    const lean = FACE.dot(along);
    top.copy(FACE).addScaledVector(along, -lean).normalize();
    side.crossVectors(along, top);
    this.frame.makeBasis(along, top, side);
    root.quaternion.setFromRotationMatrix(this.frame);
    root.position.copy(to);
    this.plane.setFromNormalAndCoplanarPoint(along, from);
    const still = REDUCED_MOTION ? 0 : 1,
      tip = TOE_REACH * SOCK_LENGTH,
      long = length / tip,
      shiverPhase = time * 52,
      shiver = Math.sin(shiverPhase) * 0.02 * tension * still,
      wobblePhase = time * 10,
      wobble = isLoose ? Math.sin(wobblePhase) * 0.16 * still : 0,
      // 늘어날수록, 팽팽할수록 가늘다
      thinned = long * 0.08,
      thin = Math.min(0.35, thinned),
      wide = (0.95 - thin - tension * 0.25) * (1 + wobble),
      lift = shiver + wobble * 0.12,
      line = -FOOT_LINE * SOCK_LENGTH * wide,
      shade = 1 - tension * 0.4;
    mesh.scale.set(long, 1, wide);
    mesh.position.set(-length, lift, line);
    this.material.color.setScalar(shade);
  }

  hide() {
    this.root.visible = false;
  }

  dispose() {
    this.root.removeFromParent();
    this.material.dispose();
  }
}
