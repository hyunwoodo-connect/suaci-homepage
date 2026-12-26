import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { FruitKey } from "./fruits";
import { LEAF_U, STEM_U, STRIP } from "./fruitSkins";

// 과일의 모양: 구를 품종마다 다르게 누르고 파고 볼록하게 한 뒤 꼭지와 잎을 붙여 한 덩어리로 만든다(품종 하나가 한 번에 그려지게).
// 판정은 원이라 몸은 반지름 1 의 구에서 크게 벗어나지 않는다. 꼭지는 +y 에 있다

/** 과일 한 종의 모양(반지름 1). fineness 를 줄이면 멀리 놓을 성긴 것이 된다. 돌려받은 쪽이 dispose 한다 */
export function fruitShape(key: FruitKey, fineness = 1): THREE.BufferGeometry {
  const { detail, bulge, extras } = SHAPES[key];
  const wanted = detail * fineness,
    around = Math.round(wanted);
  const flesh = SHAPES[key].isPair ? pair(bulge, around) : [body(bulge, around)];
  const parts = [...flesh, ...extras()];
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

/* ─── 내부 ─────────────────────────── */

/** 가운데에서 겉까지의 길이: polar 는 꼭지에서 잰 각(0..π), around 는 둘레의 각(-π..π, 0 이 앞) */
type Bulge = (polar: number, around: number) => number;

interface Shape {
  /** 둘레의 칸 수 */
  detail: number;
  bulge: Bulge;
  /** 몸이 꼭지로 이어진 두 알인가(체리) */
  isPair?: boolean;
  extras(): THREE.BufferGeometry[];
}

const bell = (x: number, width: number) => Math.exp(-(x * x) / (width * width));

const SHAPES: Record<FruitKey, Shape> = {
  blueberry: {
    detail: 20,
    bulge: (p) => 1 - 0.05 * Math.abs(Math.cos(p)) - 0.16 * bell(p, 0.3),
    extras: () => crown(),
  },
  cherry: {
    detail: 22,
    bulge: (p, a) => 1 - 0.24 * bell(p, 0.42) - 0.025 * bell(a, 0.3) * Math.sin(p),
    isPair: true,
    // 두 알의 꼭지가 위에서 만난다 — 멀리서도 사과와 윤곽이 갈린다
    extras: () => [
      stem([-0.36, 0.14, 0], [-0.34, 0.78, 0], [0.06, 1.08, 0], 0.05),
      stem([0.36, 0.06, 0], [0.4, 0.7, 0], [0.06, 1.08, 0], 0.05),
      leaf(0.5, [0.06, 1.04, 0], -0.2, 0.35),
    ],
  },
  tangerine: {
    detail: 26,
    bulge: (p) => 1 - 0.1 * Math.cos(p) ** 2 - 0.09 * bell(p, 0.35),
    extras: () => [
      ...calyx(0.2, 0.83),
      stem([0, 0.8, 0], [0, 0.9, 0], [0.03, 1.02, 0], 0.07),
      leaf(0.7, [0.04, 0.93, 0], 0.25, 0.3),
    ],
  },
  apple: {
    detail: 30,
    bulge: (p, a) => {
      const foot = p - Math.PI,
        five = a * 5;
      const taper = 1 + 0.03 * Math.cos(p) - 0.06 * bell(foot, 0.7),
        lobes = 0.03 * Math.cos(five) * bell(foot, 0.8);
      return taper + lobes - 0.34 * bell(p, 0.42) - 0.16 * bell(foot, 0.3);
    },
    extras: () => [
      stem([0, 0.62, 0], [0.02, 0.9, 0], [0.13, 1.16, 0], 0.05),
      leaf(0.6, [0.06, 1.0, 0], 0.35, 0.3),
    ],
  },
  peach: {
    detail: 32,
    bulge: (p, a) => {
      const foot = p - Math.PI,
        cleft = 0.1 * bell(a, 0.2) * Math.sin(p) ** 0.6,
        tip = 0.07 * bell(foot, 0.35);
      return 1 - cleft + tip - 0.2 * bell(p, 0.36);
    },
    extras: () => [
      stem([0, 0.76, 0], [0, 0.88, 0], [0.02, 0.98, 0], 0.07),
      leaf(0.78, [0.02, 0.9, 0], 0.1, 0.2),
      leaf(0.55, [-0.02, 0.9, 0], 0.2, 2.64),
    ],
  },
  melon: {
    detail: 40,
    bulge: (p, a) => {
      const five = a * 5,
        twice = p * 2;
      const groove = 0.035 * Math.cos(five) ** 6 * Math.sin(p);
      return 1 + 0.02 * Math.cos(twice) - groove - 0.06 * bell(p, 0.25);
    },
    extras: () => [stem([0, 0.9, 0], [0, 1.03, 0], [0.1, 1.16, 0], 0.07)],
  },
  lime: {
    detail: 44,
    bulge: (p) => 0.98 + 0.13 * bell(p, 0.3) + 0.17 * bell(p - Math.PI, 0.24),
    extras: () => calyx(0.1, 1.1),
  },
};

// 구를 bulge 대로 부풀린다. 법선은 이웃한 두 자리의 차이로 구해 이음새가 보이지 않는다
function body(bulge: Bulge, detail: number): THREE.BufferGeometry {
  const wanted = detail * 0.66,
    rows = Math.round(wanted);
  const geometry = new THREE.SphereGeometry(1, detail, rows);
  const { position, normal, uv } = geometry.attributes;
  const here = new THREE.Vector3(),
    down = new THREE.Vector3(),
    side = new THREE.Vector3();
  const place = (polar: number, around: number, out: THREE.Vector3) => {
    const r = bulge(polar, around),
      flat = r * Math.sin(polar);
    const x = flat * Math.sin(around),
      y = r * Math.cos(polar),
      z = flat * Math.cos(around);
    return out.set(x, y, z);
  };
  const nudge = 0.004,
    last = Math.PI - 0.001;
  for (let i = 0; i < position.count; i += 1) {
    const turn = uv.getX(i) - 0.5,
      around = turn * Math.PI * 2;
    const fall = (1 - uv.getY(i)) * Math.PI,
      polar = THREE.MathUtils.clamp(fall, 0.001, last),
      below = polar + nudge,
      beside = around + nudge;
    place(polar, around, here);
    place(below, around, down).sub(here);
    place(polar, beside, side).sub(here);
    down.cross(side).normalize();
    position.setXYZ(i, here.x, here.y, here.z);
    normal.setXYZ(i, down.x, down.y, down.z);
    const v = STRIP + (1 - STRIP) * uv.getY(i);
    uv.setY(i, v);
  }
  return geometry;
}

/** 두 알(체리)의 크기와 자리 — 판정의 원(반지름 1) 안에 든다 */
const PAIR_SIZE = 0.58,
  PAIR_LEFT: Spot = [-0.36, -0.3, 0.04],
  PAIR_RIGHT: Spot = [0.36, -0.38, -0.04];

// 같은 몸을 줄여 둘로 놓는다
function pair(bulge: Bulge, detail: number): THREE.BufferGeometry[] {
  return [PAIR_LEFT, PAIR_RIGHT].map((at) => {
    const berry = body(bulge, detail);
    berry.scale(PAIR_SIZE, PAIR_SIZE, PAIR_SIZE);
    return berry.translate(...at);
  });
}

type Spot = readonly [number, number, number];

function stem(from: Spot, bend: Spot, to: Spot, thick: number): THREE.BufferGeometry {
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(...from),
    new THREE.Vector3(...bend),
    new THREE.Vector3(...to),
  );
  const tube = new THREE.TubeGeometry(curve, 5, thick, 6);
  return flatColor(tube, STEM_U);
}

// 잎: 가운데가 접힌 물방울꼴. 앞뒤가 다 보이게 두 겹이다
function leaf(length: number, at: Spot, lift: number, turn: number): THREE.BufferGeometry {
  const steps = 6;
  const points: number[] = [],
    index: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps,
      along = t * length,
      swell = t ** 0.75 * Math.PI,
      half = Math.sin(swell) * length * 0.26,
      droop = -0.35 * t * t * length;
    points.push(
      along,
      droop + half * 0.35,
      -half,
      along,
      droop,
      0,
      along,
      droop + half * 0.35,
      half,
    );
    if (i === steps) continue;
    const k = i * 3;
    for (const [a, b] of [
      [k, k + 1],
      [k + 1, k + 2],
    ]) {
      const c = a + 3,
        d = b + 3;
      index.push(a, b, c, b, d, c);
      index.push(a, c, b, b, c, d);
    }
  }
  // 두 겹이 같은 점을 쓰면 법선이 서로 지워진다 — 점을 나눠 갖는다
  const shared = new THREE.BufferGeometry();
  const spots = new THREE.Float32BufferAttribute(points, 3);
  shared.setAttribute("position", spots);
  shared.setIndex(index);
  const split = shared.toNonIndexed();
  shared.dispose();
  split.computeVertexNormals();
  const count = split.attributes.position.count;
  const pairs = count * 2,
    blank = new Float32Array(pairs),
    uv = new THREE.BufferAttribute(blank, 2);
  split.setAttribute("uv", uv);
  const order = Array.from({ length: count }, (_, i) => i);
  split.setIndex(order);
  split.rotateZ(lift);
  split.rotateY(turn);
  split.translate(...at);
  return flatColor(split, LEAF_U);
}

// 별꼴 꽃받침: 납작한 뿔 다섯
function calyx(size: number, height: number): THREE.BufferGeometry[] {
  return Array.from({ length: 5 }, (_, i) => {
    const wide = size * 0.42,
      long = size * 1.5,
      out = size * 0.6,
      turn = (i / 5) * Math.PI * 2;
    const petal = new THREE.ConeGeometry(wide, long, 4);
    petal.scale(1, 1, 0.45);
    petal.rotateZ(-1.82);
    petal.translate(out, height, 0);
    petal.rotateY(turn);
    return flatColor(petal, LEAF_U);
  });
}

// 블루베리의 왕관: 몸과 같은 색의 짧은 꽃잎이 둘러선다
function crown(): THREE.BufferGeometry[] {
  return Array.from({ length: 6 }, (_, i) => {
    const turn = (i / 6) * Math.PI * 2;
    const petal = new THREE.ConeGeometry(0.15, 0.32, 4);
    petal.scale(1, 1, 0.5);
    petal.rotateX(0.5);
    petal.translate(0, 0.93, 0.3);
    petal.rotateY(turn);
    return flatColor(petal, STEM_U);
  });
}

// 그림 맨 아랫줄의 한 색만 읽게 한다
function flatColor(geometry: THREE.BufferGeometry, u: number): THREE.BufferGeometry {
  const { uv } = geometry.attributes;
  const v = STRIP / 2;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, u, v);
  return geometry;
}
