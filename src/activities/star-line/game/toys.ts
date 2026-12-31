import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import { BLUSH, EYE, TOY } from "./palette";
import type { ShapeId } from "./shapes";

// 별자리를 다 그리면 하늘에 뜨는 장난감. 별자리의 윤곽과 같은 물건이 눈을 달고 통통하게 떠오른다.
// 크기는 가로세로 1 쯤의 덩이 — 띄우는 쪽에서 별자리 크기에 맞춰 키운다

/** 그 별자리의 장난감 한 덩이(가운데가 원점, 얼굴이 +z) */
export function buildToy(id: ShapeId): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  BUILDERS[id](solid);
  const gloss = toyMaterial(0.38);
  // 밤하늘에서도 색이 죽지 않게 스스로 조금 빛난다
  gloss.emissive = new THREE.Color("#3a3a3a");
  const mesh = solid.mesh(gloss);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/* ─── 내부 ─────────────────────────── */

const QUARTER = Math.PI / 4,
  HALF = Math.PI / 2;

const BUILDERS: Readonly<Record<ShapeId, (solid: Solid) => void>> = {
  // 늦잠: 통통한 Z
  sleep(solid) {
    solid.box([0.8, 0.22, 0.26], TOY.lilac, { at: [0, 0.36, 0] }, 0.1);
    solid.box([0.95, 0.22, 0.26], TOY.lilac, { turn: [0, 0, 0.72] }, 0.1);
    solid.box([0.8, 0.22, 0.26], TOY.lilac, { at: [0, -0.36, 0] }, 0.1);
    face(solid, 0, 0.36, 0.14, 0.13);
  },
  // 이불: 볼록한 베개
  pillow(solid) {
    solid.box([1, 0.62, 0.34], TOY.cream, {}, 0.17);
    solid.box([0.12, 0.64, 0.36], BLUSH, { at: [-0.34, 0, 0] }, 0.06);
    solid.box([0.12, 0.64, 0.36], BLUSH, { at: [0.34, 0, 0] }, 0.06);
    face(solid, 0, 0.02, 0.19, 0.12);
  },
  // 치킨: 닭다리
  chicken(solid) {
    solid.ball(0.36, TOY.fried, { at: [0.12, 0.2, 0], size: [1, 1.1, 0.85] });
    solid.tube(0.13, 0.07, 0.5, TOY.bone, { at: [-0.2, -0.28, 0], turn: [0, 0, -0.6] });
    solid.ball(0.09, TOY.bone, { at: [-0.42, -0.46, 0] });
    solid.ball(0.09, TOY.bone, { at: [-0.28, -0.56, 0] });
    face(solid, 0.12, 0.24, 0.3, 0.13);
  },
  // 칼퇴: 불 켜진 집
  home(solid) {
    solid.box([0.8, 0.56, 0.5], TOY.cream, { at: [0, -0.2, 0] }, 0.06);
    const roof = new THREE.ConeGeometry(0.68, 0.46, 4);
    solid.add(roof, TOY.roof, { at: [0, 0.3, 0], turn: [0, QUARTER, 0] });
    solid.box([0.2, 0.28, 0.04], TOY.door, { at: [0, -0.34, 0.25] }, 0.03);
    face(solid, 0, -0.06, 0.27, 0.17);
  },
  // 라면: 그릇과 젓가락
  ramen(solid) {
    solid.tube(0.46, 0.26, 0.36, TOY.bowlRed, { at: [0, -0.16, 0] });
    solid.tube(0.42, 0.42, 0.06, TOY.noodle, { at: [0, 0.03, 0] });
    solid.ring(0.2, 0.05, TOY.noodle, { at: [0.08, 0.07, 0], turn: [1.3, 0, 0] });
    solid.tube(0.022, 0.022, 0.8, TOY.stick, { at: [0.2, 0.3, 0], turn: [0, 0, -0.55] });
    solid.tube(0.022, 0.022, 0.8, TOY.stick, { at: [0.3, 0.26, 0.06], turn: [0, 0, -0.7] });
    face(solid, -0.04, -0.16, 0.37, 0.14);
  },
  // 붕어빵
  fish(solid) {
    solid.ball(0.38, TOY.fish, { at: [-0.1, 0, 0], size: [1.25, 0.85, 0.6] });
    const tail = new THREE.ConeGeometry(0.3, 0.36, 4);
    solid.add(tail, TOY.fish, { at: [0.48, 0, 0], turn: [0, 0, HALF], size: [1, 1, 0.5] });
    solid.ring(0.12, 0.025, TOY.stick, { at: [0, 0, 0.2] });
    face(solid, -0.3, 0.06, 0.2, 0.09);
  },
  // 택배: 테이프 붙인 상자
  parcel(solid) {
    solid.box([0.8, 0.66, 0.6], TOY.box, {}, 0.05);
    solid.box([0.16, 0.68, 0.62], TOY.tape, {}, 0.03);
    face(solid, 0, -0.04, 0.31, 0.2);
  },
  // 월급: 왕관
  crown(solid) {
    solid.tube(0.42, 0.38, 0.3, TOY.gold, { at: [0, -0.18, 0] });
    for (let i = 0; i < 5; i += 1) {
      const turn = (i / 5) * Math.PI * 2,
        x = Math.sin(turn) * 0.36,
        z = Math.cos(turn) * 0.36;
      const spike = new THREE.ConeGeometry(0.13, 0.36, 10);
      solid.add(spike, TOY.gold, { at: [x, 0.14, z] });
      solid.ball(0.06, TOY.jewel, { at: [x, 0.34, z] });
    }
    face(solid, 0, -0.18, 0.4, 0.13);
  },
  // 맥주: 거품 넘치는 잔
  beer(solid) {
    solid.tube(0.3, 0.27, 0.66, TOY.beer, { at: [-0.08, -0.12, 0] });
    solid.ring(0.17, 0.05, TOY.glass, { at: [0.24, -0.12, 0] });
    const foam: readonly (readonly [number, number])[] = [
      [-0.26, 0.24],
      [-0.08, 0.32],
      [0.1, 0.24],
      [-0.16, 0.42],
      [0.02, 0.44],
    ];
    for (const [x, y] of foam) solid.ball(0.15, TOY.foam, { at: [x, y, 0.02] });
    face(solid, -0.08, -0.12, 0.3, 0.12);
  },
  // 달: 초승달
  moon(solid) {
    const sweep = Math.PI * 1.15,
      turn = HALF - 0.24,
      arc = new THREE.TorusGeometry(0.32, 0.15, 14, 28, sweep);
    solid.add(arc, TOY.gold, { at: [0.12, 0, 0], turn: [0, 0, turn] });
    face(solid, -0.2, 0.04, 0.14, 0.07);
  },
  // 알림: 말풍선이 뜬 폰
  phone(solid) {
    solid.box([0.54, 0.96, 0.14], TOY.lilac, {}, 0.07);
    solid.box([0.44, 0.78, 0.04], TOY.cream, { at: [0, 0, 0.07] }, 0.03);
    solid.ball(0.13, TOY.jewel, { at: [0.27, 0.46, 0.08] });
    face(solid, 0, 0.04, 0.1, 0.11);
  },
  // 최애: 하트
  heart(solid) {
    for (const side of [-1, 1]) {
      const x = side * 0.19,
        turn = side * 0.72;
      solid.box([0.42, 0.74, 0.32], TOY.jewel, { at: [x, 0.02, 0], turn: [0, 0, turn] }, 0.16);
    }
    face(solid, 0, 0.06, 0.17, 0.13);
  },
  // 아아: 빨대 꽂은 잔
  coffee(solid) {
    solid.tube(0.34, 0.25, 0.7, TOY.fried, { at: [0, -0.1, 0] });
    solid.tube(0.37, 0.37, 0.08, TOY.cream, { at: [0, 0.27, 0] });
    solid.tube(0.03, 0.03, 0.5, TOY.jewel, { at: [0.1, 0.44, 0], turn: [0, 0, -0.2] });
    face(solid, 0, -0.08, 0.31, 0.13);
  },
  // 우산
  umbrella(solid) {
    const around = Math.PI * 2,
      dome = new THREE.SphereGeometry(0.5, 20, 10, 0, around, 0, HALF);
    solid.add(dome, TOY.roof, { at: [0, 0.02, 0], size: [1, 0.9, 1] });
    solid.tube(0.5, 0.5, 0.04, TOY.cream, { at: [0, 0.02, 0] });
    solid.tube(0.03, 0.03, 0.5, TOY.stick, { at: [0, -0.22, 0] });
    solid.ring(0.08, 0.03, TOY.stick, { at: [-0.08, -0.46, 0] });
    face(solid, 0, 0.2, 0.46, 0.13);
  },
  // 고양이
  cat(solid) {
    solid.ball(0.42, TOY.cream, { size: [1.1, 0.92, 0.8] });
    for (const side of [-1, 1]) {
      const x = side * 0.28,
        lean = -side * 0.35,
        ear = new THREE.ConeGeometry(0.15, 0.28, 12);
      solid.add(ear, TOY.fried, { at: [x, 0.38, 0], turn: [0, 0, lean] });
    }
    face(solid, 0, 0.04, 0.32, 0.15);
  },
  // 막차: 버스
  bus(solid) {
    solid.box([0.96, 0.5, 0.42], TOY.beer, { at: [0, 0.04, 0] }, 0.1);
    solid.box([0.84, 0.16, 0.44], TOY.glass, { at: [0, 0.16, 0] }, 0.04);
    for (const x of [-0.28, 0.28])
      solid.tube(0.11, 0.11, 0.46, TOY.door, { at: [x, -0.22, 0], turn: [HALF, 0, 0] });
    face(solid, 0, -0.03, 0.22, 0.17);
  },
  // 생일: 초를 꽂은 두 단 케이크
  cake(solid) {
    solid.tube(0.46, 0.46, 0.3, TOY.cream, { at: [0, -0.26, 0] });
    solid.tube(0.3, 0.3, 0.26, BLUSH, { at: [0, 0.02, 0] });
    solid.tube(0.03, 0.03, 0.2, TOY.lilac, { at: [0, 0.24, 0] });
    solid.ball(0.055, TOY.gold, { at: [0, 0.39, 0], size: [1, 1.4, 1] });
    face(solid, 0, -0.24, 0.45, 0.14);
  },
  // 칭찬: 통통한 별
  star(solid) {
    solid.ball(0.28, TOY.gold, { size: [1, 1, 0.7] });
    for (let i = 0; i < 5; i += 1) {
      const turn = (-i / 5) * Math.PI * 2,
        x = -Math.sin(turn) * 0.3,
        y = Math.cos(turn) * 0.3,
        point = new THREE.ConeGeometry(0.17, 0.36, 12);
      solid.add(point, TOY.gold, { at: [x, y, 0], turn: [0, 0, turn], size: [1, 1, 0.7] });
    }
    face(solid, 0, 0, 0.2, 0.1);
  },
};

// 얼굴: 까만 눈 둘과 볼. (x, y) 가 두 눈의 가운데, z 는 얼굴이 놓이는 앞면, gap 은 눈 사이의 반
function face(solid: Solid, x: number, y: number, z: number, gap: number) {
  for (const side of [-1, 1]) {
    const eyeX = x + side * gap,
      glintX = eyeX + 0.015,
      glintY = y + 0.022,
      glintZ = z + 0.022,
      cheekX = x + side * (gap + 0.1),
      cheekY = y - 0.08;
    solid.ball(0.05, EYE, { at: [eyeX, y, z], size: [1, 1.2, 0.5] });
    solid.ball(0.017, "#ffffff", { at: [glintX, glintY, glintZ] });
    solid.ball(0.04, BLUSH, { at: [cheekX, cheekY, z], size: [1, 0.6, 0.3] });
  }
}
