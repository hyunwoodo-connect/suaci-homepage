import * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { SkinPixels } from "./fist-cloth";
import {
  growPoints,
  paintFistSkin,
  pinFistSkin,
  setTriangles,
  splitMixedTriangles,
} from "./fist-skin";

// 점 넷(0·1 손목, 2·3 주먹)과 세모 둘: 섞인 세모 [0,1,2] · 주먹만 쓰는 세모는 없음 · 섞인 세모 [1,2,3]
function strip() {
  const geometry = new THREE.BufferGeometry(),
    places = [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0],
    spots = [0, 0, 1, 0, 0, 1, 1, 1];
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(spots, 2));
  geometry.setIndex([0, 1, 2, 1, 2, 3]);
  return new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
}

// 왼쪽 절반은 어둡고 오른쪽 절반은 밝은 그림
const pixels: SkinPixels = (() => {
  const size = 4,
    data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const light = i % size < 2 ? 60 : 220;
    data.set([light, light, light, 255], i * 4);
  }
  return { data, size, isFlipped: false };
})();

describe("splitMixedTriangles", () => {
  it("섞인 세모의 주먹 점만 베낀 점으로 바꾼다 — 같은 점은 한 번만 베낀다", () => {
    const corners = [0, 1, 2, 1, 2, 3, 2, 3, 4, 0, 1, 5],
      firm = new Set([2, 3, 4]),
      copyOf = splitMixedTriangles(corners, firm, 10);
    expect(corners).toEqual([0, 1, 10, 1, 10, 11, 2, 3, 4, 0, 1, 5]);
    expect([...copyOf]).toEqual([
      [2, 10],
      [3, 11],
    ]);
  });

  it("주먹의 점이 없으면 아무것도 바꾸지 않는다", () => {
    const corners = [0, 1, 2];
    expect(splitMixedTriangles(corners, new Set(), 3).size).toBe(0);
    expect(corners).toEqual([0, 1, 2]);
  });
});

describe("growPoints", () => {
  it("한 줄에 섞여 담긴 값도 따로 떨어진 줄로 옮기고, 새 점은 원래 점의 값을 받는다", () => {
    const geometry = new THREE.BufferGeometry(),
      mixed = new THREE.InterleavedBuffer(new Float32Array([1, 2, 3, 9, 8, 4, 5, 6, 7, 6]), 5);
    geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(mixed, 3, 0));
    geometry.setAttribute("uv", new THREE.InterleavedBufferAttribute(mixed, 2, 3));
    growPoints(geometry, 3, [[1, 2]]);
    const { position, uv } = geometry.attributes;
    expect(position).toBeInstanceOf(THREE.BufferAttribute);
    expect([...position.array]).toEqual([1, 2, 3, 4, 5, 6, 4, 5, 6]);
    expect([...uv.array]).toEqual([9, 8, 7, 6, 7, 6]);
  });
});

describe("setTriangles", () => {
  it("점이 많으면 큰 칸으로 담는다", () => {
    const geometry = new THREE.BufferGeometry();
    setTriangles(geometry, [0, 1, 2], 3);
    expect(geometry.index?.array).toBeInstanceOf(Uint16Array);
    setTriangles(geometry, [0, 1, 70000], 70001);
    expect(geometry.index?.array).toBeInstanceOf(Uint32Array);
    expect(geometry.index?.getX(2)).toBe(70000);
  });

  it("재질을 나눠 그리는 메시면 늘어난 세모를 마지막 묶음에 넣는다", () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    geometry.addGroup(0, 3, 0);
    geometry.addGroup(3, 3, 1);
    setTriangles(geometry, [0, 1, 2, 2, 1, 3, 3, 1, 0], 4);
    expect(geometry.groups.map((group) => group.count)).toEqual([3, 6]);
  });
});

describe("pinFistSkin", () => {
  it("그림이 없으면 메시를 건드리지 않는다", () => {
    const mesh = strip();
    expect(pinFistSkin(mesh, new Set([2, 3]), null)).toBeNull();
    expect(mesh.geometry.attributes.position.count).toBe(4);
  });

  it("섞인 세모를 위해 주먹 점을 베끼고, 베낀 점은 원래 그림 자리를 지킨다", () => {
    const mesh = strip(),
      pinned = pinFistSkin(mesh, new Set([2, 3]), pixels);
    expect(pinned?.copies).toEqual([
      [2, 4],
      [3, 5],
    ]);
    const { position, uv } = mesh.geometry.attributes;
    expect(position.count).toBe(6);
    expect([...mesh.geometry.index!.array]).toEqual([0, 1, 4, 1, 4, 5]);
    expect([uv.getX(5), uv.getY(5)]).toEqual([1, 1]);
    expect([position.getX(5), position.getY(5)]).toEqual([1, 1]);
  });

  it("쥐면 주먹 점은 한 자리(깨끗한 살색)를 읽고, 펴면 원래 자리로 돌아온다", () => {
    const mesh = strip(),
      pinned = pinFistSkin(mesh, new Set([2, 3]), pixels);
    if (!pinned) throw new Error("no skin");
    const uv = mesh.geometry.attributes.uv;
    // 점 2 는 어두운 쪽(u 0), 점 3 은 밝은 쪽(u 1) — 밝기 차례의 0.7 자리는 둘 중 어두운 쪽이다
    expect([pinned.skin.u, pinned.skin.v]).toEqual([0, 1]);
    paintFistSkin(mesh, pinned.skin, true);
    expect([uv.getX(2), uv.getY(2), uv.getX(3), uv.getY(3)]).toEqual([0, 1, 0, 1]);
    expect([uv.getX(5), uv.getY(5)]).toEqual([1, 1]);
    paintFistSkin(mesh, pinned.skin, false);
    expect([uv.getX(2), uv.getY(2), uv.getX(3), uv.getY(3)]).toEqual([0, 1, 1, 1]);
  });
});
