import * as THREE from "three";

import { CORAL } from "./flavors";
import { SCOOP_RADIUS } from "./tower";

// 아바타가 머리에 이고 있는 커다란 와플콘. 원점은 콘 입구의 가운데이고 아래로 뾰족하다

/** 콘 입구에서 뾰족한 끝까지(m) */
export const CONE_LENGTH = 0.98;

/** 와플콘 */
export function createCone(): THREE.Group {
  const group = new THREE.Group();
  const map = waffleTexture();
  const waffle = new THREE.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 5,
    roughness: 0.7,
  });
  waffle.envMapIntensity = 0.35;
  const mouth = SCOOP_RADIUS * 0.95;
  const profile = [
    [0.02, -CONE_LENGTH],
    [0.075, -CONE_LENGTH + 0.02],
    [mouth * 0.9, -0.1],
    [mouth, 0.02],
    [mouth + 0.02, 0.045],
    [mouth, 0.06],
    [mouth - 0.05, 0.03],
    [mouth - 0.09, -0.1],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const shellShape = new THREE.LatheGeometry(profile, 48);
  wrapWaffle(shellShape);
  const shell = new THREE.Mesh(shellShape, waffle);
  // 손에 쥐는 자리의 종이
  const stripes = paperTexture();
  const paper = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.8 });
  paper.envMapIntensity = 0.3;
  paper.emissive.set("#ffffff");
  paper.emissiveMap = paper.map;
  paper.emissiveIntensity = 0.22;
  paper.side = THREE.DoubleSide;
  const wrapShape = new THREE.CylinderGeometry(0.262, 0.088, 0.55, 40, 1, true);
  const wrap = new THREE.Mesh(wrapShape, paper);
  wrap.position.y = -0.7;
  // 머리에 이는 똬리
  const ring = new THREE.MeshStandardMaterial({ color: "#ffd166", roughness: 0.6 });
  ring.envMapIntensity = 0.4;
  const padShape = new THREE.TorusGeometry(0.155, 0.075, 14, 32);
  const pad = new THREE.Mesh(padShape, ring);
  pad.rotation.x = Math.PI / 2;
  pad.position.y = -CONE_LENGTH + 0.03;
  for (const mesh of [shell, wrap, pad]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/* ─── 내부 ─────────────────────────── */

// 격자가 고르게 감기도록 높이로 펼친다(콘의 칸은 끝으로 갈수록 좁아진다)
function wrapWaffle(shape: THREE.LatheGeometry) {
  const { uv, position } = shape.attributes;
  for (let i = 0; i < uv.count; i += 1) {
    const around = uv.getX(i) * 2,
      up = position.getY(i) * 1.5;
    uv.setXY(i, around, up);
  }
}

function drawTexture(
  width: number,
  height: number,
  draw: (pen: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const pad = document.createElement("canvas");
  pad.width = width;
  pad.height = height;
  const pen = pad.getContext("2d");
  if (pen) draw(pen);
  const texture = new THREE.CanvasTexture(pad);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// 비스듬한 격자: 살은 노릇하고 칸은 그을렸다
function waffleTexture(): THREE.CanvasTexture {
  const size = 512,
    cell = 64;
  return drawTexture(size, size, (pen) => {
    pen.fillStyle = "#cf8a45";
    pen.fillRect(0, 0, size, size);
    for (const [shift, color, width] of [
      [5, "rgba(120,62,20,.55)", 20],
      [0, "#f0bd78", 15],
      [-3, "rgba(255,232,186,.75)", 4],
    ] as const) {
      pen.strokeStyle = color;
      pen.lineWidth = width;
      for (let x = -size; x < size * 2; x += cell) {
        const left = x + shift,
          right = left + size;
        pen.beginPath();
        pen.moveTo(left, 0);
        pen.lineTo(right, size);
        pen.moveTo(right, 0);
        pen.lineTo(left, size);
        pen.stroke();
      }
    }
  });
}

// 크림색 종이에 산호색 세로줄
function paperTexture(): THREE.CanvasTexture {
  return drawTexture(512, 64, (pen) => {
    pen.fillStyle = "#fffaf0";
    pen.fillRect(0, 0, 512, 64);
    pen.fillStyle = CORAL;
    for (let x = 0; x < 512; x += 64) pen.fillRect(x, 0, 32, 64);
  });
}
