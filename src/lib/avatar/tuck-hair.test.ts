import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { tuckHair, untuckHair } from "./tuck-hair";

const facesOf = (mesh: THREE.Mesh) => (mesh.geometry.index?.count ?? 0) / 3;

describe("tuckHair", () => {
  const setup = () => {
    const hat = new THREE.Group();
    hat.add(new THREE.Mesh(new THREE.SphereGeometry(1)));
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4)),
      tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4));
    tail.position.set(0, 0, -2);
    const hair = new THREE.Group();
    hair.add(inner, tail);
    return { hat, hair, inner, tail };
  };

  it("밖으로 나온 머리는 빠지고 안쪽은 남는다 → 벗으면 모두 돌아온다", () => {
    const { hat, hair, inner, tail } = setup();
    tuckHair(hair, hat);
    expect([facesOf(inner), facesOf(tail)]).toEqual([12, 0]);
    untuckHair(hair);
    expect([facesOf(inner), facesOf(tail)]).toEqual([12, 12]);
  });

  it("두 번 감춰도 원래 모양을 잃지 않는다", () => {
    const { hat, hair, tail } = setup();
    tuckHair(hair, hat);
    tuckHair(hair, hat);
    untuckHair(hair);
    expect(facesOf(tail)).toBe(12);
  });
});
