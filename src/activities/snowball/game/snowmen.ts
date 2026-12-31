import * as THREE from "three";

import { Solid } from "@/lib/game-kit/solid";

import { LIVELY } from "./math";
import type { Round } from "./round";
import { RING } from "./round";
import { Snowball, SUNK } from "./snowball";
import type { Town } from "./town";
import { Veil } from "./veil";

// 눈사람 셋과 자리의 표시: 빛나는 원, 바라는 크기의 비치는 공. 다 서면 얼굴이 생기고 통통 튄다

const BRIGHT = "#caf15e",
  COAL = "#33363f",
  QUARTER = Math.PI / 2;
/** 끝에 곁으로 모일 때 옆으로 벌어지는 거리(m) */
const BESIDE = 1.5;
const LOOKS = [
  { scarf: "#ff6f91", hat: "beanie" },
  { scarf: "#4db8ff", hat: "bucket" },
  { scarf: "#caf15e", hat: "top" },
] as const;
type Hat = (typeof LOOKS)[number]["hat"];

interface Man {
  root: THREE.Group;
  balls: Snowball[];
  sizes: number[];
  veil: Veil;
  /** 다 선 뒤 지난 시간. 아직이면 -1 */
  since: number;
}

/** 눈사람들 */
export class Snowmen {
  readonly root = new THREE.Group();
  private men: Man[] = [];
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly ghost: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(
    private readonly toy: THREE.Material,
    private readonly snow: THREE.Material,
  ) {
    const hoop = new THREE.RingGeometry(0.88, 1, 48);
    hoop.rotateX(-QUARTER);
    const edge = shine(0.95),
      veil = shine(0.2),
      jelly = shine(0.4);
    this.ring = new THREE.Mesh(hoop, edge);
    const tube = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true);
    tube.translate(0, 0.5, 0);
    this.glow = new THREE.Mesh(tube, veil);
    const ball = new THREE.SphereGeometry(1, 28, 20);
    this.ghost = new THREE.Mesh(ball, jelly);
    this.root.add(this.ring, this.glow, this.ghost);
  }

  /** 새 동네의 자리 */
  lay(town: Town) {
    for (const man of this.men) this.take(man);
    this.men = town.sites.map((site) => {
      const root = new THREE.Group();
      root.position.set(site.x, 0, site.z);
      this.root.add(root);
      const veil = new Veil([this.toy, this.snow], root.position, 1.1, 2.9),
        man: Man = { root, balls: [], sizes: [], veil, since: -1 };
      if (site.ready > 0) {
        const body = new Snowball(this.toy, this.snow);
        this.join(man, body, site.ready);
      }
      return man;
    });
  }

  /** 눈사람이 놓이는 가운데 높이 */
  seat(i: number, r: number): number {
    const [body] = this.men[i].sizes;
    return body ? body * 2 - SUNK + r * 0.74 : r - SUNK;
  }

  /** 굴려 온 눈덩이가 자리에 얹혔다 */
  put(i: number, ball: Snowball, r: number) {
    const man = this.men[i];
    this.join(man, ball, r);
    if (man.sizes.length < 2) return;
    this.dress(man, i);
    man.since = 0;
  }

  update(dt: number, time: number, round: Round, isOver: boolean) {
    const { ball } = round;
    for (const man of this.men) {
      // 끝 장면에서는 아무것도 비치지 않는다
      const z = isOver ? 99 : ball.z;
      man.veil.update(dt, ball.x, z, ball.r);
      if (man.since < 0) continue;
      man.since += dt;
      // 다 서면 통통 튀고, 그 뒤로는 살랑인다
      const settled = -man.since * 3,
        fade = Math.exp(settled),
        phase = man.since * 15,
        squash = Math.sin(phase) * 0.14 * fade * LIVELY,
        swayPhase = time * 1.6 + man.root.position.x,
        sway = Math.sin(swayPhase) * 0.025 * LIVELY,
        wide = 1 + squash,
        tall = 1 - squash;
      man.root.scale.set(wide, tall, wide);
      man.root.rotation.z = sway;
    }
    const isShown = !isOver && !round.leap;
    for (const one of [this.ring, this.glow, this.ghost]) one.visible = isShown;
    if (!isShown) return;
    const { site, wish, size } = round,
      isReady = size === 0,
      [body] = round.built[Math.min(2, round.stage)],
      at = Math.min(2, round.stage),
      beat = time * (isReady ? 7 : 2.4),
      pulse = 1 + Math.sin(beat) * (isReady ? 0.07 : 0.025) * LIVELY,
      high = isReady ? 2.6 : 0.5,
      wide = (body ? body + 0.42 : RING) * pulse,
      bobPhase = time * 2.6,
      y = this.seat(at, wish.r) + Math.sin(bobPhase) * 0.05 * LIVELY;
    this.ring.position.set(site.x, 0.05, site.z);
    this.ring.scale.set(wide, 1, wide);
    this.glow.position.set(site.x, 0, site.z);
    this.glow.scale.set(wide, high, wide);
    this.glow.material.opacity = isReady ? 0.34 : 0.1;
    this.ghost.position.set(site.x, y, site.z);
    this.ghost.scale.setScalar(wish.r);
    this.ghost.material.opacity = isReady ? 0.62 : 0.3;
  }

  /** 끝: 먼저 선 둘이 마지막 눈사람 곁으로 통통 뛰어온다. t: 부르고 지난 시간(초) */
  gather(t: number) {
    if (t < 0) return;
    const last = this.men[2],
      home = last.root.position;
    for (const [i, man] of this.men.slice(0, 2).entries()) {
      const side = i === 0 ? -1 : 1,
        late = (t - i * 0.18) / 1.7,
        gone = THREE.MathUtils.clamp(late, 0, 1),
        [body] = man.sizes,
        // 좁은 화면에 셋이 다 들어오게 가운데 뒤로 반쯤 겹쳐 선다
        apart = body + last.sizes[0] + 0.14,
        squared = apart * apart - BESIDE * BESIDE,
        // 몸통이 아주 작으면 겹칠 일이 없으니 나란히 선다
        room = Math.max(0, squared),
        behind = Math.sqrt(room),
        x = home.x + side * (BESIDE + (1 - gone) * 3.6),
        hops = gone * Math.PI * 4,
        wave = Math.sin(hops),
        y = gone < 1 ? Math.abs(wave) * 0.55 * LIVELY : 0,
        z = home.z - behind;
      man.root.position.set(x, y, z);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  private take(man: Man) {
    man.root.removeFromParent();
    man.veil.dispose();
    man.root.traverse((each) => {
      if (each instanceof THREE.Mesh) each.geometry.dispose();
    });
  }

  private join(man: Man, ball: Snowball, r: number) {
    const [body] = man.sizes,
      y = body ? body * 2 - SUNK + r * 0.74 : r - SUNK;
    if (body) ball.clearFront();
    ball.put(0, y, 0, r);
    man.root.add(ball.root);
    this.repaint(man);
    man.balls.push(ball);
    man.sizes.push(r);
  }

  // 이 눈사람만의 재질로 바꿔 칠한다
  private repaint(man: Man) {
    const [toy, snow] = man.veil.paints;
    man.root.traverse((each) => {
      if (!(each instanceof THREE.Mesh)) return;
      if (each.material === this.toy) each.material = toy;
      if (each.material === this.snow) each.material = snow;
    });
  }

  // 얼굴·목도리·모자는 머리 크기로, 단추·나뭇가지 팔은 몸통 크기로 키워 붙인다
  private dress(man: Man, i: number) {
    const [body, head] = man.sizes,
      { scarf, hat } = LOOKS[i],
      low = body - SUNK,
      face = faceShape(scarf, hat).mesh(this.toy),
      front = bodyShape(scarf).mesh(this.toy);
    face.scale.setScalar(head);
    face.position.y = low + body + head * 0.74;
    front.scale.setScalar(body);
    front.position.y = low;
    man.root.add(face, front);
    this.repaint(man);
  }
}

/* ─── 내부 ─────────────────────────── */

// 반지름 1 인 머리에 붙는 것: 눈·코·볼·입·목도리·모자
function faceShape(scarf: string, hat: Hat): Solid {
  const solid = new Solid(),
    nose = new THREE.ConeGeometry(0.13, 0.62, 12);
  solid
    .ball(0.12, COAL, { at: [0.36, 0.2, 0.92] })
    .ball(0.12, COAL, { at: [-0.36, 0.2, 0.92] })
    .add(nose, "#ff8a3d", { at: [0, 0, 1.22], turn: [QUARTER, 0, 0] })
    .ball(0.13, "#ffb3c4", { at: [0.56, -0.12, 0.8] })
    .ball(0.13, "#ffb3c4", { at: [-0.56, -0.12, 0.8] })
    .ring(0.78, 0.17, scarf, { at: [0, -0.72, 0], turn: [QUARTER, 0, 0] });
  for (let k = -2; k <= 2; k += 1) {
    const angle = k * 0.2,
      bend = angle * 2.4,
      x = Math.sin(angle) * 0.9,
      y = -0.22 - Math.cos(bend) * 0.14,
      z = Math.cos(angle) * 0.93;
    solid.ball(0.05, COAL, { at: [x, y, z] });
  }
  if (hat === "beanie")
    solid
      .ball(0.72, "#ff6f91", { at: [0, 0.7, 0], size: [1, 0.72, 1] })
      .ring(0.66, 0.13, "#ffffff", { at: [0, 0.68, 0], turn: [QUARTER, 0, 0] })
      .ball(0.18, "#ffffff", { at: [0, 1.28, 0] });
  else if (hat === "bucket")
    solid
      .tube(0.42, 0.6, 0.72, "#4db8ff", { at: [0, 1.02, 0] })
      .ring(0.6, 0.06, "#2f8fd6", { at: [0, 0.7, 0], turn: [QUARTER, 0, 0] });
  else
    solid
      .tube(0.86, 0.86, 0.1, "#1f5a3c", { at: [0, 0.76, 0] })
      .tube(0.54, 0.54, 0.74, "#1f5a3c", { at: [0, 1.12, 0] })
      .tube(0.56, 0.56, 0.16, "#caf15e", { at: [0, 0.9, 0] });
  return solid;
}

// 반지름 1 인 몸통에 붙는 것: 단추·목도리 자락·나뭇가지 팔
function bodyShape(scarf: string): Solid {
  const solid = new Solid()
    .ball(0.09, COAL, { at: [0, 0.42, 0.907] })
    .ball(0.09, COAL, { at: [0, 0.02, 1] })
    .box([0.2, 0.52, 0.09], scarf, { at: [0.28, 0.62, 0.84], turn: [-0.55, 0.3, 0.1] });
  for (const side of [-1, 1]) {
    const x = side * 0.94,
      tip = side * 1.11,
      lean = side * -0.95,
      twist = side * -0.2;
    solid
      .tube(0.028, 0.045, 0.5, "#8a5a36", { at: [x, 0.5, 0], turn: [0, 0, lean] })
      .tube(0.018, 0.024, 0.18, "#8a5a36", { at: [tip, 0.66, 0], turn: [0, 0, twist] });
  }
  return solid;
}

function shine(opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: BRIGHT,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
