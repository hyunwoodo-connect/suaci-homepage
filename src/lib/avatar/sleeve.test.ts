import * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { ArmSegment } from "./sleeve";
import { distanceToSegment, isSleevePoint } from "./sleeve";

const a = new THREE.Vector3(0, 0, 0),
  b = new THREE.Vector3(0, 0, 2);

describe("distanceToSegment", () => {
  it("마디 옆의 점은 마디까지 곧게 잰다", () => {
    const p = new THREE.Vector3(3, 4, 1);
    expect(distanceToSegment(p, a, b)).toBeCloseTo(5, 6);
  });

  it("마디 끝을 지난 점은 끝까지 잰다", () => {
    const p = new THREE.Vector3(0, 3, 6);
    expect(distanceToSegment(p, a, b)).toBeCloseTo(5, 6);
    const q = new THREE.Vector3(0, 0, -1);
    expect(distanceToSegment(q, a, b)).toBeCloseTo(1, 6);
  });

  it("길이가 없는 마디는 그 점까지 잰다", () => {
    const p = new THREE.Vector3(0, 2, 0);
    expect(distanceToSegment(p, a, a)).toBeCloseTo(2, 6);
  });
});

describe("isSleevePoint", () => {
  const elbow = new THREE.Vector3(0, -1, 3),
    segments: ArmSegment[] = [
      [a, b],
      [b, elbow],
    ];

  it("어느 마디에서든 reach 안이면 소매다", () => {
    const nearUpper = new THREE.Vector3(0.05, 0, 1),
      nearFore = new THREE.Vector3(0, -0.5, 2.55);
    expect(isSleevePoint(nearUpper, segments, 0.1)).toBe(true);
    expect(isSleevePoint(nearFore, segments, 0.1)).toBe(true);
  });

  it("마디에서 먼 점(치마 자락)은 소매가 아니다", () => {
    const skirt = new THREE.Vector3(0.5, -1, 0.5);
    expect(isSleevePoint(skirt, segments, 0.1)).toBe(false);
  });

  it("팔 마디가 없으면 소매는 없다", () => {
    expect(isSleevePoint(a, [], 0.1)).toBe(false);
  });
});
