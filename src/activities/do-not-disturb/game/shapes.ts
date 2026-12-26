import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import type { Kind } from "./kinds";
import {
  BADGE,
  BONE,
  CALL,
  CARTON,
  CHAT,
  CRUST,
  CRUST_DARK,
  DOT,
  HEART,
  MAIL,
  MAIL_FLAP,
  MARK,
  MEET,
  MEET_BAND,
  TAPE,
} from "./palette";
import type { Triple } from "./solid";
import { join, part } from "./solid";

// 알림의 모양: 글이 아니라 실루엣으로 읽히는 매끈한 장난감. 하나가 한 덩어리(점마다 색)라 그리는 데 한 번이면 되고,
// 잘릴 때도 같은 덩어리를 두 번 그려 반씩 가린다. 일 알림에는 모두 오른쪽 위에 빨간 배지가 달린다

/** 알림의 모양을 한 번씩만 지어 둔다 */
export class Shapes {
  private readonly made: Record<Kind, THREE.BufferGeometry> = {
    chat: buildChat(),
    mail: buildMail(),
    call: buildCall(),
    meet: buildMeet(),
    chicken: buildChicken(),
    parcel: buildParcel(),
    heart: buildHeart(),
  };

  /** 그 알림의 모양 */
  of(kind: Kind): THREE.BufferGeometry {
    return this.made[kind];
  }

  /** 치운다 */
  dispose() {
    for (const geometry of Object.values(this.made)) geometry.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

function badge(x: number, y: number): THREE.BufferGeometry {
  const ball = new THREE.SphereGeometry(0.078, 16, 12);
  return part(ball, BADGE, { at: [x, y, 0.02] });
}

// 단체방 말풍선: 꼬리 달린 둥근 상자에 점 셋
function buildChat(): THREE.BufferGeometry {
  const body = new RoundedBoxGeometry(0.46, 0.34, 0.17, 4, 0.085),
    tail = new THREE.ConeGeometry(0.075, 0.17, 4);
  const parts = [
    part(body, CHAT),
    part(tail, CHAT, { at: [-0.13, -0.2, 0], turn: [0, 0.78, 2.7] }),
    badge(0.21, 0.16),
  ];
  for (const x of [-0.11, 0, 0.11])
    for (const z of [-0.085, 0.085]) {
      const dot = new THREE.SphereGeometry(0.036, 12, 8);
      const flat = part(dot, DOT, { at: [x, 0, z], size: [1, 1, 0.45] });
      parts.push(flat);
    }
  return join(parts);
}

// 메일: 봉투와 세모 뚜껑
function buildMail(): THREE.BufferGeometry {
  const body = new RoundedBoxGeometry(0.48, 0.33, 0.12, 4, 0.05);
  const outline = new THREE.Shape();
  outline.moveTo(-0.215, 0.14);
  outline.lineTo(0.215, 0.14);
  outline.lineTo(0, -0.045);
  outline.closePath();
  const parts = [part(body, MAIL), badge(0.23, 0.16)];
  for (const z of [0.055, -0.08]) {
    const flap = new THREE.ExtrudeGeometry(outline, { depth: 0.025, bevelEnabled: false });
    const lid = part(flap, MAIL_FLAP, { at: [0, 0, z] });
    parts.push(lid);
  }
  return join(parts);
}

// 전화: 둥글게 휜 손잡이의 두 끝에 귀·입 쪽 덩어리
function buildCall(): THREE.BufferGeometry {
  const lean: Triple = [0, 0, -0.62],
    turn = new THREE.Euler(...lean);
  const grip = new THREE.TorusGeometry(0.165, 0.05, 10, 20, Math.PI);
  const parts = [part(grip, CALL, { at: [0, -0.04, 0], turn: lean })];
  for (const side of [-1, 1]) {
    const end = new RoundedBoxGeometry(0.15, 0.13, 0.15, 3, 0.05);
    const x = side * 0.165,
      spot = new THREE.Vector3(x, -0.075, 0).applyEuler(turn);
    const lump = part(end, CALL, { at: [spot.x, spot.y, 0], turn: lean });
    parts.push(lump);
  }
  const dot = badge(0.2, 0.17);
  parts.push(dot);
  return join(parts);
}

// 회의 달력: 위에 띠와 고리 둘, 아래에 칸
function buildMeet(): THREE.BufferGeometry {
  const body = new RoundedBoxGeometry(0.4, 0.42, 0.12, 4, 0.05),
    band = new RoundedBoxGeometry(0.405, 0.135, 0.125, 3, 0.045);
  const parts = [part(body, MEET), part(band, MEET_BAND, { at: [0, 0.145, 0] }), badge(0.2, 0.2)];
  for (const x of [-0.1, 0.1]) {
    const ring = new THREE.CylinderGeometry(0.022, 0.022, 0.1, 10);
    const loop = part(ring, MARK, { at: [x, 0.215, 0] });
    parts.push(loop);
  }
  for (const y of [0.01, -0.1])
    for (const x of [-0.11, 0, 0.11]) {
      const cell = new THREE.BoxGeometry(0.07, 0.065, 0.13);
      const day = part(cell, MARK, { at: [x, y, 0] });
      parts.push(day);
    }
  return join(parts);
}

// 치킨 다리: 울퉁불퉁한 튀김옷에 뼈
function buildChicken(): THREE.BufferGeometry {
  const profile = [
    [0.001, -0.17],
    [0.08, -0.15],
    [0.14, -0.07],
    [0.16, 0.03],
    [0.13, 0.11],
    [0.075, 0.17],
    [0.04, 0.2],
    [0.001, 0.2],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const meat = new THREE.LatheGeometry(profile, 18);
  crumble(meat);
  const lean: Triple = [0, 0, -0.7];
  const turn = new THREE.Euler(...lean);
  const stick = new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10);
  const stickAt = new THREE.Vector3(0, 0.25, 0).applyEuler(turn);
  const parts = [
    part(meat, CRUST, { turn: lean }),
    part(stick, BONE, { at: [stickAt.x, stickAt.y, 0], turn: lean }),
  ];
  for (const side of [-1, 1]) {
    const knob = new THREE.SphereGeometry(0.046, 12, 10);
    const x = side * 0.036,
      knobAt = new THREE.Vector3(x, 0.34, 0).applyEuler(turn);
    const end = part(knob, BONE, { at: [knobAt.x, knobAt.y, 0] });
    parts.push(end);
  }
  const whole = join(parts);
  shadeCrust(whole);
  whole.translate(-0.07, -0.05, 0);
  whole.computeBoundingSphere();
  return whole;
}

// 튀김옷의 울퉁불퉁함(점마다 조금씩 부풀린다 — 같은 자리의 점은 같은 만큼)
function crumble(geometry: THREE.BufferGeometry) {
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const across = x * 61 + y * 47,
      along = z * 53 - y * 39,
      puff = 1 + Math.sin(across) * Math.cos(along) * 0.09;
    const wideX = x * puff,
      wideZ = z * puff;
    position.setXYZ(i, wideX, y, wideZ);
  }
  geometry.computeVertexNormals();
}

// 튀김옷에 진한 얼룩을 섞는다
function shadeCrust(geometry: THREE.BufferGeometry) {
  const position = geometry.attributes.position,
    color = geometry.attributes.color;
  const light = new THREE.Color(CRUST),
    dark = new THREE.Color(CRUST_DARK),
    mixed = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const off = color.getX(i) - light.r;
    if (Math.abs(off) > 0.01) continue;
    const across = position.getX(i) * 70,
      along = position.getY(i) * 64,
      wave = Math.sin(across) * Math.sin(along),
      share = wave > 0 ? wave : 0;
    mixed.copy(light).lerp(dark, share);
    color.setXYZ(i, mixed.r, mixed.g, mixed.b);
  }
}

// 택배 상자: 테이프가 한 바퀴
function buildParcel(): THREE.BufferGeometry {
  const body = new RoundedBoxGeometry(0.37, 0.33, 0.37, 3, 0.03),
    tape = new THREE.BoxGeometry(0.1, 0.336, 0.376),
    label = new THREE.BoxGeometry(0.11, 0.08, 0.376);
  return join([
    part(body, CARTON, { turn: [0.25, 0.5, 0] }),
    part(tape, TAPE, { turn: [0.25, 0.5, 0] }),
    part(label, MARK, { at: [0.1, -0.07, 0], turn: [0.25, 0.5, 0], size: [1, 1, 1.004] }),
  ]);
}

// 하트: 통통하게 부풀린 하트
function buildHeart(): THREE.BufferGeometry {
  const outline = new THREE.Shape();
  outline.moveTo(0, -0.17);
  outline.bezierCurveTo(-0.3, 0.02, -0.2, 0.26, 0, 0.1);
  outline.bezierCurveTo(0.2, 0.26, 0.3, 0.02, 0, -0.17);
  const heart = new THREE.ExtrudeGeometry(outline, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.045,
    bevelSegments: 5,
    curveSegments: 16,
  });
  const plump = part(heart, HEART, { at: [0, -0.01, -0.03] });
  return join([plump]);
}
