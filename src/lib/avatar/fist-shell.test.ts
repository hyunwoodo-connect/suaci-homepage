import * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { FistShape } from "./fist";
import { fistShell } from "./fist-shell";

const shape: FistShape = {
  center: new THREE.Vector3(1, 2, 3),
  axis: new THREE.Vector3(0.6, 0, 0.8),
  long: 0.04,
  wide: 0.05,
};

const shell = fistShell(shape, 12, 8),
  count = shell.positions.length / 3;

function pointAt(values: number[], i: number): THREE.Vector3 {
  return new THREE.Vector3().fromArray(values, i * 3);
}

describe("fistShell", () => {
  it("모든 점이 달걀꼴의 겉에 있다", () => {
    for (let i = 0; i < count; i++) {
      const d = pointAt(shell.positions, i).sub(shape.center),
        along = d.dot(shape.axis),
        around = d.addScaledVector(shape.axis, -along).length(),
        level = (along / shape.long) ** 2 + (around / shape.wide) ** 2;
      expect(level).toBeCloseTo(1, 5);
    }
  });

  it("점마다 바깥 방향은 길이 1 이고 가운데에서 멀어지는 쪽이다", () => {
    for (let i = 0; i < count; i++) {
      const normal = pointAt(shell.normals, i),
        fromCenter = pointAt(shell.positions, i).sub(shape.center);
      expect(normal.length()).toBeCloseTo(1, 5);
      expect(normal.dot(fromCenter)).toBeGreaterThan(0);
    }
  });

  it("세모는 있는 점만 쓰고, 바깥에서 볼 때 시계 반대 방향으로 돈다", () => {
    const edge = new THREE.Vector3(),
      other = new THREE.Vector3();
    let faces = 0;
    for (let t = 0; t < shell.corners.length; t += 3) {
      const [a, b, c] = shell.corners.slice(t, t + 3);
      expect(Math.max(a, b, c)).toBeLessThan(count);
      const p = pointAt(shell.positions, a);
      edge.copy(pointAt(shell.positions, b)).sub(p);
      other.copy(pointAt(shell.positions, c)).sub(p);
      const face = edge.cross(other);
      // 양 끝(극)의 세모는 넓이가 없다
      if (face.length() < 1e-12) continue;
      faces += 1;
      expect(face.dot(p.sub(shape.center))).toBeGreaterThan(0);
    }
    // 12 × 8 칸에 세모 둘씩, 양 끝 줄은 하나씩만 넓이가 있다
    expect(faces).toBe(12 * 8 * 2 - 12 * 2);
  });

  it("축이 x 쪽이어도 만든다", () => {
    const along = { ...shape, axis: new THREE.Vector3(1, 0, 0) },
      made = fistShell(along, 6, 4);
    expect(made.positions.every(Number.isFinite)).toBe(true);
    expect(made.positions).toHaveLength(6 * 5 * 3);
  });
});
