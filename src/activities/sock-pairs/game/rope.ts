import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 줄다리기 중인 양말: 저쪽(숨을 곳의 입구·고양이의 입·내 발)에 한 끝이 물리고 발끝은 내 두 주먹에 쥐여 천처럼 늘어난다.
// 저쪽이 힘을 주면 가운데가 가늘어지고 곧게 팽팽해져 바르르 떨며 색이 짙어지고, 힘이 풀리면 도톰해져 아래로 처지고 출렁인다 — 이 모습이 당길 때를 알려 준다

/** 양말의 넓은 면이 보는 쪽(화면) */
const FACE = new THREE.Vector3(0, 0.45, 0.9).normalize();
/** 이보다 짧으면 그리지 않는다(m) */
const SHORTEST = 0.08;
/** 길이 쪽·둘레 쪽으로 나눈 수 */
const RINGS = 20,
  AROUND = 10;
/** 양말의 반폭(m)과 두께의 비, 주먹 밖으로 삐져나온 발끝의 길이(m) */
const HALF_WIDE = 0.1,
  FLAT = 0.42,
  TIP = 0.09;
/** 덮개 뒤를 지나는 데 쓰는 고리의 수 */
const LEAD = 4;
/** 바닥에서 이만큼은 떠 있다(m) */
const FLOOR = 0.05;

/** 늘어난 양말 */
export class Rope {
  readonly root = new THREE.Group();
  private readonly material = new THREE.MeshStandardMaterial({ roughness: 0.82 });
  private readonly geometry = new THREE.BufferGeometry();
  private readonly spots: THREE.BufferAttribute;
  private readonly bend = new THREE.Vector3();
  private readonly tip = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly wide = new THREE.Vector3();
  private readonly thick = new THREE.Vector3();
  /** 헛당겨 팅 튕긴 때(초). 튕긴 적이 없으면 아주 옛날 */
  private twangedAt = -Infinity;

  constructor() {
    this.material.envMapIntensity = 0.35;
    const count = (RINGS + 1) * (AROUND + 1),
      spotSize = count * 3,
      uvSize = count * 2,
      spots = new Float32Array(spotSize),
      uvs = new Float32Array(uvSize),
      index: number[] = [];
    for (let ring = 0; ring <= RINGS; ring += 1) {
      for (let step = 0; step <= AROUND; step += 1) {
        const id = ring * (AROUND + 1) + step,
          angle = (step / AROUND) * Math.PI * 2,
          // 무늬 그림에서 발(뒤꿈치에서 발끝까지)이 그려진 자리를 입힌다
          across = 0.26 + Math.cos(angle) * 0.17;
        uvs[id * 2] = 0.22 + (ring / RINGS) * 0.7;
        uvs[id * 2 + 1] = across;
        if (ring === RINGS || step === AROUND) continue;
        const next = id + AROUND + 1,
          beside = id + 1,
          across2 = next + 1;
        index.push(id, next, beside, beside, next, across2);
      }
    }
    this.spots = new THREE.BufferAttribute(spots, 3);
    this.geometry.setAttribute("position", this.spots);
    const uv = new THREE.BufferAttribute(uvs, 2);
    this.geometry.setAttribute("uv", uv);
    this.geometry.setIndex(index);
    const mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.castShadow = true;
    // 점을 프레임마다 옮긴다 — 화면 밖 판정을 하지 않는다
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.root.visible = false;
  }

  /** 그 무늬로 갈아입는다 */
  wear(pattern: THREE.MeshStandardMaterial) {
    this.material.map = pattern.map;
    this.material.needsUpdate = true;
  }

  /** 헛당겼다: 양말이 팅 하고 튕긴다. time: 지금(초) */
  twang(time: number) {
    this.twangedAt = time;
  }

  /** from(물린 끝)에서 to(내 두 주먹)까지 늘인다. tension: 저쪽의 힘(0..1), isLoose: 풀려서 출렁이는 중인가.
   *  via: 물린 끝이 덮개 뒤에 있을 때 거쳐 나오는 자리(덮개의 가장자리 뒤) — 거기까지는 곧게 가서 끝이 덮개 밖으로 보이지 않는다 */
  stretch(
    hold: THREE.Vector3,
    to: THREE.Vector3,
    tension: number,
    isLoose: boolean,
    time: number,
    via: THREE.Vector3 | null = null,
  ) {
    const { bend, tip, at, along, wide, thick } = this;
    const from = via ?? hold,
      lead = via ? LEAD : 0,
      length = from.distanceTo(to);
    this.root.visible = length > SHORTEST;
    if (!this.root.visible) return;
    const still = REDUCED_MOTION ? 0 : 1,
      wobblePhase = time * 10,
      wobble = isLoose ? Math.sin(wobblePhase) * still : 0,
      // 풀리면 처지고, 팽팽하면 곧다
      slack = isLoose ? 0.3 + wobble * 0.07 : 0.14 * (1 - tension),
      sag = length * slack,
      // 늘어날수록, 팽팽할수록 가운데가 가늘다
      stretched = length * 0.18,
      thinned = 0.3 + stretched + tension * 0.4,
      narrow = Math.min(0.8, thinned),
      plump = isLoose ? 1.3 + wobble * 0.08 : 1,
      shade = 1 - tension * 0.4,
      // 헛당기면 0.35초 동안 크게 튕기다 잦아든다
      sinceTwang = time - this.twangedAt,
      twangLeft = 1 - sinceTwang / 0.35,
      twangFade = Math.max(0, twangLeft),
      twangPhase = sinceTwang * 70,
      twang = Math.sin(twangPhase) * 0.05 * twangFade * still;
    // 발끝은 주먹을 지나 조금 더 나온다
    tip.subVectors(to, from).normalize().multiplyScalar(TIP).add(to);
    bend.addVectors(from, tip).multiplyScalar(0.5);
    bend.y -= sag * 2;
    const low = FLOOR * 3,
      lowest = Math.min(from.y, to.y, low) - sag;
    bend.y = Math.max(bend.y, lowest);
    // 풀리면 가운데가 바닥에 닿도록 축 처진다 — 멈춘 그림에서도 팽팽한 것과 갈린다
    const ends = (from.y + tip.y) / 2,
      onFloor = FLOOR * 2 - ends;
    if (isLoose) bend.y = Math.min(bend.y, onFloor);
    for (let ring = 0; ring <= RINGS; ring += 1) {
      const whole = ring / RINGS,
        past = (ring - lead) / (RINGS - lead),
        t = Math.max(0, past),
        rest = 1 - t,
        fromPart = rest * rest,
        bendPart = 2 * rest * t,
        tipPart = t * t;
      at.set(0, 0, 0)
        .addScaledVector(from, fromPart)
        .addScaledVector(bend, bendPart)
        .addScaledVector(tip, tipPart);
      at.y = Math.max(at.y, FLOOR);
      along.subVectors(bend, from).multiplyScalar(rest);
      wide.subVectors(tip, bend).multiplyScalar(t);
      along.add(wide).normalize();
      if (ring < lead) {
        // 덮개 뒤: 물린 끝에서 가장자리까지 곧게
        const hidden = ring / lead;
        at.lerpVectors(hold, from, hidden);
        along.subVectors(from, hold).normalize();
      }
      wide.crossVectors(FACE, along);
      if (wide.lengthSq() < 1e-4) wide.set(1, 0, 0);
      wide.normalize();
      thick.crossVectors(along, wide);
      const turn = t * Math.PI,
        swell = Math.sin(turn),
        // 물린 끝과 발끝은 둥글게 오므라든다
        mouthPart = whole / 0.07,
        toePart = rest / 0.1,
        open = Math.min(1, mouthPart, toePart),
        closed = Math.sqrt(open),
        half = HALF_WIDE * plump * (1 - narrow * swell) * closed,
        deep = half * FLAT + 0.012 * closed,
        shiverPhase = time * 52 + t * 9,
        shiver = Math.sin(shiverPhase) * 0.012 * tension * swell * still;
      const shake = shiver + twang * swell;
      at.addScaledVector(thick, shake);
      for (let step = 0; step <= AROUND; step += 1) {
        const id = ring * (AROUND + 1) + step,
          angle = (step / AROUND) * Math.PI * 2,
          x = Math.cos(angle) * half,
          y = Math.sin(angle) * deep,
          px = at.x + wide.x * x + thick.x * y,
          py = at.y + wide.y * x + thick.y * y,
          pz = at.z + wide.z * x + thick.z * y;
        this.spots.setXYZ(id, px, py, pz);
      }
    }
    this.spots.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.material.color.setScalar(shade);
  }

  hide() {
    this.root.visible = false;
  }

  dispose() {
    this.root.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
