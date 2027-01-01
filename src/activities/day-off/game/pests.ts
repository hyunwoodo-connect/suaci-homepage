import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { smooth, swing } from "@/lib/game-kit/maths";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Pest, PestKind } from "./course";
import { MID } from "./course";
import { hash } from "./motion";
import * as C from "./palette";
import { CHAT_LINES, chatFace, docsFace, inviteFace } from "./print";

// 회사에서 날아온 것들: 메신저 말풍선·서류 뭉치·회의 초대. 모두 네모지고 붉은 알림 딱지를 달았다(도장은 둥글다).
// 가까워지면 진동하는 전화처럼 부르르 떨어 미리 알린다. 부딪히거나 튕겨 나가면 빙글 돌며 날아간다

/** 한 번에 보이는 것의 수 */
const ROOM = 9;
const SIGHT = 32;
/** 이만큼 앞에서부터 떤다(m) */
const BUZZ_FROM = 11;
const FACING = -0.8;
/** 날아가는 시간(초) */
const FLING_SECONDS = 0.9;

/** 보이는 것 하나 */
interface View {
  group: THREE.Group;
  /** 종류마다의 몸(하나만 보인다) */
  bodies: Record<PestKind, THREE.Group>;
  chat: THREE.MeshBasicMaterial;
  badge: THREE.Mesh;
  /** 지금 그리는 것의 id(없으면 0) */
  id: number;
  /** 날아가는 중이면 그 뒤로 지난 시간(초), 아니면 -1 */
  flung: number;
  vx: number;
  vy: number;
}

/** 회사에서 날아온 것들 */
export class Pests {
  readonly root = new THREE.Group();
  private readonly views: View[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly lines: THREE.Texture[];
  private readonly disposables: (THREE.BufferGeometry | THREE.Material)[] = [];

  constructor() {
    this.lines = CHAT_LINES.map(chatFace);
    const docs = docsFace(),
      invite = inviteFace();
    this.textures.push(...this.lines, docs, invite);
    const shapes = {
      chat: bubbleShape(),
      docs: stackShape(),
      invite: cardShape(),
    };
    const badgeShape = new THREE.SphereGeometry(0.2, 14, 10),
      red = new THREE.MeshLambertMaterial({ color: C.ALERT, emissive: C.ALERT, emissiveIntensity: 0.5 }), // prettier-ignore
      shell = new THREE.MeshLambertMaterial({ color: "#f4f6ff", emissive: "#8f9cc8", emissiveIntensity: 0.25 }), // prettier-ignore
      paper = new THREE.MeshLambertMaterial({ color: C.PAPER, emissive: "#9a9484", emissiveIntensity: 0.2 }), // prettier-ignore
      rim = new THREE.MeshBasicMaterial({ color: "#2b3350", side: THREE.BackSide }),
      face = new THREE.PlaneGeometry(1, 1),
      docsFront = new THREE.MeshBasicMaterial({ map: docs, transparent: true }),
      inviteFront = new THREE.MeshBasicMaterial({ map: invite });
    this.disposables.push(badgeShape, red, shell, paper, rim, face, docsFront, inviteFront);
    this.disposables.push(shapes.chat, shapes.docs, shapes.invite);
    for (let i = 0; i < ROOM; i += 1) {
      const chatFront = new THREE.MeshBasicMaterial({ map: this.lines[0], transparent: true });
      this.disposables.push(chatFront);
      const bodies: Record<PestKind, THREE.Group> = {
        chat: body(shapes.chat, shell, rim, face, chatFront, 1.5, 0.88, 0.2, 0.06),
        docs: body(shapes.docs, paper, rim, face, docsFront, 0.92, 1.15, 0.2, 0),
        invite: body(shapes.invite, shell, rim, face, inviteFront, 1.06, 1.06, 0.155, 0),
      };
      const group = new THREE.Group(),
        badge = new THREE.Mesh(badgeShape, red);
      badge.position.set(0.62, 0.5, 0.18);
      group.add(bodies.chat, bodies.docs, bodies.invite, badge);
      group.visible = false;
      this.root.add(group);
      this.views.push({ group, bodies, chat: chatFront, badge, id: 0, flung: -1, vx: 0, vy: 0 });
    }
  }

  /** 길 위의 것들을 비행기(x) 둘레에 그린다. shift: 길의 자리에 더해 세계의 자리로 옮기는 만큼(m) */
  update(pests: readonly Pest[], x: number, shift: number, time: number, dt: number) {
    for (const view of this.views) {
      if (view.flung >= 0) this.fly(view, dt);
      else view.group.visible = false;
    }
    for (const pest of pests) {
      const ahead = pest.x - x;
      if (ahead < -8) continue;
      if (ahead > SIGHT) break;
      const view = this.viewOf(pest);
      if (!view) continue;
      const fromEdge = (SIGHT - ahead) / 4,
        fromBuzz = (BUZZ_FROM - ahead) / 5,
        grown = smooth(fromEdge),
        phase = hash(pest.id) * 6.28,
        near = ahead > -1 ? smooth(fromBuzz) : 0,
        shake = swing(time, 58) * 0.07 * near,
        buzz = REDUCED_MOTION ? 0 : shake,
        bob = swing(time, 1.9, phase) * 0.08,
        sway = swing(time, 1.4, phase) * 0.08,
        at = pest.x + shift + buzz,
        height = pest.y + bob,
        lean = sway + buzz * 1.4;
      view.group.visible = true;
      view.group.position.set(at, height, 0);
      view.group.rotation.set(0, FACING, lean);
      view.group.scale.setScalar(grown);
      // 알림 딱지는 가까울수록 크게 뛴다 — 흔들림을 끈 기기에서도 보이는 예고
      const beat = 0.5 + swing(time, 11) * 0.5,
        pulse = 1 + beat * 0.7 * near;
      view.badge.scale.setScalar(pulse);
    }
  }

  /** 그것이 (vx, vy)쪽으로 튕겨 날아간다 */
  fling(pest: Pest, shift: number, vx: number, vy: number) {
    const view = this.views.find((it) => it.id === pest.id) ?? this.claim(pest);
    if (!view) return;
    const at = pest.x + shift;
    view.group.position.set(at, pest.y, 0);
    view.group.visible = true;
    Object.assign(view, { flung: 0, vx, vy, id: 0 });
  }

  /** 떠 있는 것 모두 사방으로 날려 보낸다(다 모은 순간) */
  scatter(pests: readonly Pest[], x: number, shift: number) {
    for (const pest of pests) {
      if (pest.x < x - 8 || pest.x > x + SIGHT) continue;
      const up = pest.y > MID ? 1 : -1,
        vx = 6 + hash(pest.id) * 8,
        next = pest.id + 1,
        vy = up * (5 + hash(next) * 4);
      this.fling(pest, shift, vx, vy);
    }
  }

  /** 모두 거둔다(새 판) */
  reset() {
    for (const view of this.views) {
      view.id = 0;
      view.flung = -1;
      view.group.visible = false;
    }
  }

  /** 치운다 */
  dispose() {
    for (const texture of this.textures) texture.dispose();
    for (const it of this.disposables) it.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private viewOf(pest: Pest): View | null {
    const known = this.views.find((view) => view.id === pest.id && view.flung < 0);
    return known ?? this.claim(pest);
  }

  // 쉬는 것 하나를 그 종류로 꾸민다
  private claim(pest: Pest): View | null {
    const view = this.views.find((it) => it.flung < 0 && !it.group.visible);
    if (!view) return null;
    view.id = pest.id;
    for (const kind of Object.keys(view.bodies) as PestKind[])
      view.bodies[kind].visible = kind === pest.kind;
    if (pest.kind === "chat") view.chat.map = this.lines[pest.id % this.lines.length];
    return view;
  }

  private fly(view: View, dt: number) {
    view.flung += dt;
    const left = 1 - view.flung / FLING_SECONDS;
    if (left <= 0) {
      view.flung = -1;
      view.group.visible = false;
      return;
    }
    view.vy -= 9 * dt;
    view.group.position.x += view.vx * dt;
    view.group.position.y += view.vy * dt;
    view.group.rotation.z += 13 * dt;
    const shrunk = Math.sqrt(left);
    view.group.scale.setScalar(shrunk);
  }
}

/* ─── 내부 ─────────────────────────── */

// 통통한 몸 하나와 그 앞면의 그림
function body(
  shape: THREE.BufferGeometry,
  skin: THREE.Material,
  rim: THREE.Material,
  plane: THREE.BufferGeometry,
  front: THREE.Material,
  width: number,
  height: number,
  depth: number,
  lift: number,
): THREE.Group {
  const group = new THREE.Group(),
    solid = new THREE.Mesh(shape, skin),
    // 짙은 테두리: 뒤집은 면을 조금 키워 겹친다 — 흰 구름 위에서도 윤곽이 선다
    outline = new THREE.Mesh(shape, rim),
    picture = new THREE.Mesh(plane, front);
  const ahead = depth + 0.012,
    inset = 0.9;
  picture.scale.set(width, height, 1).multiplyScalar(inset);
  picture.scale.z = 1;
  picture.position.set(0, lift, ahead);
  outline.scale.setScalar(1.07);
  group.add(outline, solid, picture);
  return group;
}

function rounded(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape(),
    right = width / 2,
    top = height / 2,
    left = -right,
    bottom = -top,
    // 모서리가 시작되는 자리
    innerRight = right - radius,
    innerLeft = left + radius,
    innerTop = top - radius,
    innerBottom = bottom + radius;
  shape.moveTo(innerLeft, bottom);
  shape.lineTo(innerRight, bottom);
  shape.quadraticCurveTo(right, bottom, right, innerBottom);
  shape.lineTo(right, innerTop);
  shape.quadraticCurveTo(right, top, innerRight, top);
  shape.lineTo(innerLeft, top);
  shape.quadraticCurveTo(left, top, left, innerTop);
  shape.lineTo(left, innerBottom);
  shape.quadraticCurveTo(left, bottom, innerLeft, bottom);
  return shape;
}

function puffy(shape: THREE.Shape, depth: number): THREE.BufferGeometry {
  const solid = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.05,
    bevelThickness: 0.05,
    bevelSegments: 2,
    curveSegments: 5,
  });
  const back = -depth / 2;
  solid.translate(0, 0, back);
  return solid;
}

// 말풍선: 둥근 네모와 아래 왼쪽의 꼬리
function bubbleShape(): THREE.BufferGeometry {
  const main = rounded(1.5, 0.88, 0.3),
    tail = new THREE.Shape();
  tail.moveTo(-0.5, -0.36);
  tail.lineTo(-0.62, -0.74);
  tail.lineTo(-0.12, -0.4);
  const parts = [puffy(main, 0.3), puffy(tail, 0.3)],
    merged = mergeGeometries(parts);
  merged.translate(0, 0.06, 0);
  return merged;
}

// 서류 뭉치: 조금씩 어긋나게 쌓인 종이 넉 장
function stackShape(): THREE.BufferGeometry {
  const sheets = [0, 1, 2, 3].map((i) => {
    const outline = rounded(0.92, 1.15, 0.05),
      sheet = puffy(outline, 0.05),
      askew = i - 1.5,
      turn = askew * 0.09,
      aside = askew * 0.04,
      depth = -0.21 + i * 0.09;
    sheet.rotateZ(turn);
    sheet.translate(aside, 0, depth);
    return sheet;
  });
  // 맨 윗장만 바로 놓는다 — 그 위에 앞면의 그림이 온다
  const outline = rounded(0.92, 1.15, 0.05),
    top = puffy(outline, 0.05);
  top.translate(0, 0, 0.12);
  const parts = [...sheets, top];
  return mergeGeometries(parts);
}

// 초대장: 둥근 네모 한 장
function cardShape(): THREE.BufferGeometry {
  const outline = rounded(1.06, 1.06, 0.14);
  return puffy(outline, 0.2);
}
