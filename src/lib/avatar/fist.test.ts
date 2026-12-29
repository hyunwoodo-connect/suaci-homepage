import * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { FistShape } from "./fist";
import { fistDepth, toFist } from "./fist";

const shape: FistShape = {
  center: new THREE.Vector3(1, 2, 3),
  axis: new THREE.Vector3(0, 0, 1),
  long: 0.04,
  wide: 0.05,
};

// 달걀꼴의 식에 넣은 값(겉이면 1)
function level(at: THREE.Vector3): number {
  const d = at.clone().sub(shape.center),
    along = d.dot(shape.axis),
    around = d.addScaledVector(shape.axis, -along).length();
  return (along / shape.long) ** 2 + (around / shape.wide) ** 2;
}

describe("toFist", () => {
  it("어느 점이든 주먹 겉으로 옮긴다 — 멀리 나간 손가락도 속에 있던 점도", () => {
    const out = new THREE.Vector3(),
      normal = new THREE.Vector3();
    const points = [
      new THREE.Vector3(1.2, 2.1, 3.05),
      new THREE.Vector3(1.001, 2.002, 2.999),
      new THREE.Vector3(0.9, 1.7, 3.3),
    ];
    for (const p of points) {
      toFist(p, shape, out, normal);
      expect(level(out)).toBeCloseTo(1, 6);
      expect(normal.length()).toBeCloseTo(1, 6);
    }
  });

  it("가운데에서 본 방향은 그대로다", () => {
    const p = new THREE.Vector3(1.3, 2.4, 3.1),
      out = new THREE.Vector3(),
      normal = new THREE.Vector3();
    toFist(p, shape, out, normal);
    const before = p.clone().sub(shape.center).normalize(),
      after = out.clone().sub(shape.center).normalize();
    expect(after.distanceTo(before)).toBeLessThan(1e-6);
  });

  it("축 끝은 long, 둘레는 wide 만큼 나가고 바깥을 본다", () => {
    const out = new THREE.Vector3(),
      normal = new THREE.Vector3();
    const tip = new THREE.Vector3(1, 2, 9);
    toFist(tip, shape, out, normal);
    expect(out.z).toBeCloseTo(3.04, 6);
    expect(normal.z).toBeCloseTo(1, 6);
    const flank = new THREE.Vector3(7, 2, 3);
    toFist(flank, shape, out, normal);
    expect(out.x).toBeCloseTo(1.05, 6);
    expect(normal.x).toBeCloseTo(1, 6);
  });

  it("가운데와 겹친 점은 팔이 뻗는 쪽 끝으로 간다", () => {
    const out = new THREE.Vector3(),
      normal = new THREE.Vector3();
    toFist(shape.center, shape, out, normal);
    expect(out.z).toBeCloseTo(3.04, 6);
  });
});

describe("fistDepth", () => {
  it("바깥을 보는 면은 겉에 둔다", () => {
    expect(fistDepth(1)).toBe(1);
    expect(fistDepth(0.35)).toBe(1);
  });

  it("가운데를 보는 면은 속으로 넣는다", () => {
    expect(fistDepth(-1)).toBeCloseTo(0.88, 6);
    expect(fistDepth(-0.1)).toBeCloseTo(0.88, 6);
  });

  it("그 사이는 끊기지 않고 넘어간다", () => {
    const low = fistDepth(0),
      high = fistDepth(0.2);
    expect(low).toBeGreaterThan(0.88);
    expect(high).toBeGreaterThan(low);
    expect(high).toBeLessThan(1);
  });
});
