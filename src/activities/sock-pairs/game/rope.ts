import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 줄다리기 중인 양말: 저쪽(숨을 곳의 입구·고양이의 입·내 발)에 한 끝이 물리고 발끝은 내 두 주먹에 쥐여 천처럼 늘어난다.
// 저쪽이 힘을 주면 가운데가 가늘어지고 곧게 팽팽해져 바르르 떨며 색이 짙어지고, 힘이 풀리면 도톰해져 아래로 처지고 출렁인다 — 이 모습이 당길 때를 알려 준다.
// 처져도 바닥이나 가구를 파고들지 않는다: 닿은 데는 그 위에 눕는다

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
/** 양말의 가운데 줄은 바닥에서 이만큼은 떠 있다(m) — 러그의 윗면(0.035) + 눕힌 양말의 두께 절반. 어느 점도 SKIN(러그 바로 위) 아래로는 안 내려간다 */
const FLOOR = 0.08,
  SKIN = 0.042;
/** 바닥에서 이 높이 안에 들면 눕기 시작한다(m) */
const LIE_WITHIN = 0.12;
const UP = new THREE.Vector3(0, 1, 0);

/** 양말이 넘어가는 네모난 가구(세계, m): 왼쪽·오른쪽 끝의 x, 뒤·앞 끝의 z, 윗면의 높이 */
export interface Block {
  left: number;
  right: number;
  back: number;
  front: number;
  top: number;
}
/** 가구 위에 얹힌 양말의 가운데 줄이 윗면에서 뜬 높이(m), 모서리 밖 이만큼까지는 윗면 높이로 나왔다가(EDGE) 이만큼에 걸쳐 내려온다(HANG) */
const OVER = 0.045,
  EDGE = 0.1,
  HANG = 0.3;

/** 이번 프레임의 모습: 덮개 뒤를 지나는 고리의 수 · 가운데가 가늘어지는 정도 · 도톰한 정도 · 떨림과 튕김의 크기 · 지금(초) */
interface Look {
  lead: number;
  narrow: number;
  puff: number;
  shiver: number;
  twang: number;
  time: number;
}

/** 늘어난 양말 */
export class Rope {
  readonly root = new THREE.Group();
  private readonly material = new THREE.MeshStandardMaterial({ roughness: 0.82 });
  private readonly geometry = new THREE.BufferGeometry();
  private readonly spots: THREE.BufferAttribute;
  private readonly near = new THREE.Vector3();
  private readonly far = new THREE.Vector3();
  private readonly face = new THREE.Vector3();
  /** 고리마다의 가운데 — 먼저 줄을 놓고(바닥에 얹고) 그 줄을 따라 단면을 두른다 */
  private readonly centers = Array.from({ length: RINGS + 1 }, () => new THREE.Vector3());
  private readonly tip = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly wide = new THREE.Vector3();
  private readonly thick = new THREE.Vector3();
  /** 헛당겨 팅 튕긴 때(초). 튕긴 적이 없으면 아주 옛날(무한대는 쓰지 않는다 — 셈이 NaN 이 된다) */
  private twangedAt = -60;
  /** 굵기의 비(1 = 그대로)와 가운데가 휘어 나가는 쪽(세계, m) */
  private slim = 1;
  private readonly bow = new THREE.Vector3();
  /** 양말이 넘어가는 가구. 없으면 null */
  block: Block | null = null;
  /** 고리마다 바닥 노릇을 하는 높이(m): 가구 위면 그 윗면 */
  private readonly floors = Array.from({ length: RINGS + 1 }, () => 0);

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

  /** 굵기의 비(1 = 그대로)와 가운데가 휘어 나가는 쪽(세계, m. 없으면 곧게)을 정한다 — 내 발에서 당기는 것은 가늘고, 다리에서 떨어져 앞 바깥으로 휘어 올라간다 */
  shape(slim: number, bow: THREE.Vector3 | null) {
    this.slim = slim;
    if (bow) this.bow.copy(bow);
    else this.bow.set(0, 0, 0);
  }

  /** 헛당겼다: 양말이 팅 하고 튕긴다. time: 지금(초) */
  twang(time: number) {
    this.twangedAt = time;
  }

  /** hold(물린 끝)에서 to(내 두 주먹)까지 늘인다. tension: 저쪽의 힘(0..1), isLoose: 풀려서 출렁이는 중인가.
   *  via: 물린 끝이 덮개 뒤에 있을 때 거쳐 나오는 자리(덮개의 가장자리 뒤) — 거기까지는 곧게 가서 끝이 덮개 밖으로 보이지 않는다.
   *  ground·farGround: 처진 양말이 얹히는 높이(m) — 물린 쪽 3분의 1 과 내 쪽 3분의 1. 바닥이면 0, 가구 위를 지나면 그 윗면. 그 아래로는 처지지 않는다 */
  stretch(
    hold: THREE.Vector3,
    to: THREE.Vector3,
    tension: number,
    isLoose: boolean,
    time: number,
    via: THREE.Vector3 | null = null,
    ground = 0,
    farGround = 0,
  ) {
    const { tip, near, far, centers } = this;
    const from = via ?? hold,
      lead = via ? LEAD : 0,
      length = from.distanceTo(to);
    this.root.visible = length > SHORTEST;
    if (!this.root.visible) return;
    const still = REDUCED_MOTION ? 0 : 1,
      wobblePhase = time * 10,
      wobble = isLoose ? Math.sin(wobblePhase) * still : 0;
    // 발끝은 주먹을 지나 조금 더 나온다
    tip.subVectors(to, from).normalize().multiplyScalar(TIP).add(to);
    const runX = tip.x - from.x,
      runZ = tip.z - from.z,
      run = Math.hypot(runX, runZ),
      // 서 있는 양말(내 발에서 당기는 것)은 거의 처지지 않는다 — 누운 만큼만 처진다
      lie = run / length,
      level = Math.min(1, lie),
      // 풀리면 처지고, 팽팽하면 곧다
      slack = isLoose ? 0.4 + wobble * 0.06 : 0.14 * (1 - tension),
      drop = (length * slack * level * level) / 0.6,
      // 처져도 바닥(가구 위면 그 윗면) 아래로는 못 내려간다 — 닿으면 그 위에 눕는다
      lowest = ground + FLOOR,
      farLowest = farGround + FLOOR,
      third = 1 / 3,
      twoThirds = 2 / 3;
    near.lerpVectors(from, tip, third);
    far.lerpVectors(from, tip, twoThirds);
    const nearSag = near.y - drop * 0.4,
      farSag = far.y - drop * 1.2;
    near.y = Math.max(nearSag, lowest);
    far.y = Math.max(farSag, farLowest);
    near.add(this.bow);
    far.addScaledVector(this.bow, 0.7);
    for (let ring = 0; ring <= RINGS; ring += 1) {
      const past = (ring - lead) / (RINGS - lead),
        t = Math.max(0, past),
        rest = 1 - t,
        fromPart = rest * rest * rest,
        nearPart = 3 * rest * rest * t,
        farPart = 3 * rest * t * t,
        tipPart = t * t * t,
        center = centers[ring];
      center
        .set(0, 0, 0)
        .addScaledVector(from, fromPart)
        .addScaledVector(near, nearPart)
        .addScaledVector(far, farPart)
        .addScaledVector(tip, tipPart);
      center.y = Math.max(center.y, FLOOR);
      // 덮개 뒤: 물린 끝에서 가장자리까지 곧게
      const hidden = ring / lead;
      if (ring < lead) center.lerpVectors(hold, from, hidden);
      const isOut = ring >= lead,
        top = isOut ? this.topUnder(center) : 0,
        resting = top + OVER;
      this.floors[ring] = top;
      if (top > 0) center.y = Math.max(center.y, resting);
    }
    // 늘어날수록, 팽팽할수록 가운데가 가늘다. 풀리면 양말 너비 그대로 도톰하다(든 양말보다 넓어지지 않는다)
    const stretched = length * 0.18,
      thinned = 0.3 + stretched + tension * 0.4,
      narrow = isLoose ? 0.1 : Math.min(0.8, thinned),
      puff = isLoose ? 1.3 + wobble * 0.08 : 1,
      shade = 1 - tension * 0.4,
      // 헛당기면 0.35초 동안 크게 튕기다 잦아든다
      sinceTwang = time - this.twangedAt,
      twangLeft = 1 - sinceTwang / 0.35,
      twangFade = Math.max(0, twangLeft),
      twangPhase = sinceTwang * 70,
      twang = Math.sin(twangPhase) * 0.05 * twangFade * still,
      look: Look = { lead, narrow, puff, shiver: tension * still, twang, time };
    for (let ring = 0; ring <= RINGS; ring += 1) this.wrap(ring, look);
    this.spots.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.material.color.setScalar(shade);
  }

  // 그 자리 밑에 있는 가구의 윗면 높이(없으면 0). 모서리를 지나면 둥글게 내려온다
  private topUnder(at: THREE.Vector3): number {
    const { block } = this;
    if (!block) return 0;
    const outLeft = block.left - at.x,
      outRight = at.x - block.right,
      outBack = block.back - at.z,
      outFront = at.z - block.front,
      outX = Math.max(0, outLeft, outRight),
      outZ = Math.max(0, outBack, outFront),
      gap = Math.hypot(outX, outZ),
      past = (gap - EDGE) / HANG,
      fall = THREE.MathUtils.clamp(past, 0, 1);
    return block.top * (1 - fall * fall);
  }

  // 고리 하나를 두른다: 가운데 줄을 따라 납작하고 둥근 단면. 바닥에 닿은 데는 바닥에 눕히고, 두 끝은 둥글게 닫는다
  private wrap(ring: number, look: Look) {
    const { at, along, wide, thick, face, centers } = this,
      { lead, narrow, puff, twang, time } = look;
    const prev = ring - 1,
      next = ring + 1,
      before = Math.max(0, prev),
      after = Math.min(RINGS, next),
      whole = ring / RINGS,
      past = (ring - lead) / (RINGS - lead),
      t = Math.max(0, past),
      rest = 1 - t;
    at.copy(centers[ring]);
    along.subVectors(centers[after], centers[before]).normalize();
    // 바닥 가까이에서는 넓은 면이 위를 본다(모로 서서 바닥을 파고들지 않는다)
    const base = this.floors[ring],
      lain = base > 0 ? base + OVER : FLOOR,
      height = (at.y - lain) / LIE_WITHIN,
      skin = base > 0 ? base + 0.012 : SKIN,
      standing = THREE.MathUtils.clamp(height, 0, 1);
    face.copy(UP).lerp(FACE, standing);
    wide.crossVectors(face, along);
    if (wide.lengthSq() < 1e-4) wide.set(1, 0, 0);
    wide.normalize();
    thick.crossVectors(along, wide);
    const turn = t * Math.PI,
      swell = Math.sin(turn),
      // 물린 끝과 발끝은 둥글게 닫힌다(반원)
      mouthPart = whole / 0.07,
      toePart = rest / 0.1,
      open = Math.min(1, mouthPart, toePart),
      shut = 1 - open,
      roundness = 1 - shut * shut,
      closed = Math.sqrt(roundness),
      half = HALF_WIDE * this.slim * (1 - narrow * swell) * closed,
      deep = half * FLAT * puff + 0.012 * closed,
      shiverPhase = time * 52 + t * 9,
      shiver = Math.sin(shiverPhase) * 0.012 * look.shiver * swell,
      shake = shiver + twang * swell;
    at.addScaledVector(thick, shake);
    for (let step = 0; step <= AROUND; step += 1) {
      const id = ring * (AROUND + 1) + step,
        angle = (step / AROUND) * Math.PI * 2,
        x = Math.cos(angle) * half,
        y = Math.sin(angle) * deep,
        px = at.x + wide.x * x + thick.x * y,
        high = at.y + wide.y * x + thick.y * y,
        py = Math.max(high, skin),
        pz = at.z + wide.z * x + thick.z * y;
      this.spots.setXYZ(id, px, py, pz);
    }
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
