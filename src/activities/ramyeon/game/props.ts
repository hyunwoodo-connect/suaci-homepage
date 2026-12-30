import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import type { Step } from "./rules";
import { DIAL, PACK, PHONE, POT, SUPPER } from "./stage";

// 소품: 가스레인지 앞면의 불 다이얼, 냄비로 날아드는 재료, 전화, 다 끓인 그릇과 후루룩 올라오는 면.
// 아바타의 손에 쥐여 주는 것은 없다 — 손은 손가락이 보이는 그대로 편 채로 둔다

const DOWN = new THREE.Vector3(0, -1, 0);
/** 그릇의 크기(1 = 반지름 13cm) — 세 그릇이 좁은 화면에 나란히 들어온다 */
const BOWL = 0.85;
/** 들고 마시는 그릇은 이만큼 커진다 — 입과 턱을 가려야 마시는 것으로 읽힌다 */
export const BOWL_HELD = 1.28;
/** 저녁상: 먹을 때 상을 앞으로 당기는 거리, 상 가운데에서 앉는 자리까지(m) */
export const SUPPER_PULL = 0.45;
/** 상 가운데에서 앉는 자리까지(m) */
export const SEAT_BACK = 0.53;
/** 저녁상에서 먹는 그릇을 사람 쪽으로 당기는 거리, 옆의 두 그릇을 비켜 놓는 거리(m) — 그 사이에 편 두 손을 얹는다 */
export const BOWL_NEAR = 0.11;
const BOWL_GAP = 0.27,
  BOWL_ASIDE = 0.31,
  BOWL_FAR = 0.14;
/** 후루룩 올라오는 면 가닥의 수 */
const STRANDS = 5;
/** 면이 나오는 입술 사이: 입의 자리에서 위로 · 얼굴 쪽으로(m) */
const LIPS = { up: 0.034, back: 0.012 } as const;
/** 저녁상의 김: 작고 옅은 둥근 뭉치 몇 개가 그릇 바로 위에서 조금만 오르다 사라진다(얼굴과 가슴 앞을 지나지 않는다).
 * 뭉치의 수 · 반지름 · 오르는 높이 · 뭉치 사이(m) · 가장 짙을 때의 불투명도 */
const PUFF = { count: 3, size: 0.017, rise: 0.07, apart: 0.055, most: 0.34 } as const;
/** 다이얼이 도는 폭(rad): 약한 불 · 센 불 */
const DIAL_WEAK = 0.95,
  DIAL_STRONG = -0.95;

/** 불 다이얼: 가스레인지 앞면에 붙어 혼자 돈다(누르면 센 불 쪽으로) */
export class Dial {
  readonly root: THREE.Mesh;
  private readonly material = toyMaterial();

  constructor() {
    this.root = new Solid()
      .tube(0.062, 0.07, 0.04, "#fff4e0", { turn: [1.5708, 0, 0] })
      .box([0.022, 0.07, 0.018], "#ff5a3c", { at: [0, 0.028, 0.022] }, 0.006)
      .mesh(this.material);
    this.root.position.set(DIAL.x, DIAL.y, DIAL.z);
  }

  /** fire: 불의 세기(0 = 약한 불, 1 = 센 불) */
  turn(fire: number) {
    this.root.rotation.z = DIAL_WEAK + (DIAL_STRONG - DIAL_WEAK) * fire;
  }

  dispose() {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}

type Drop = Exclude<Step, "boil"> | "dumpling";

// 만두: 통통한 반달 몸에, 등마루를 따라 꼬집어 붙인 주름이 줄지어 있다
function buildDumpling(): Solid {
  const dumpling = new Solid().ball(0.06, "#fbe9c8", { size: [1.3, 0.72, 0.74] });
  for (let fold = -3; fold <= 3; fold += 1) {
    const x = fold * 0.017,
      y = 0.04 - fold * fold * 0.0032,
      lean = fold * -0.22;
    dumpling.ball(0.014, "#f0d3a2", { at: [x, y, 0], size: [0.75, 1, 1.5], turn: [0, 0, lean] });
  }
  return dumpling;
}

/** 냄비로 날아드는 재료, 전화, 다 끓인 그릇들 */
export class Table {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial();
  private readonly drops: Record<Drop, THREE.Mesh>;
  private readonly bowls: THREE.Mesh[] = [];
  private readonly supper = new THREE.Group();
  private readonly cushion: THREE.Mesh;
  private readonly strands: THREE.Mesh;
  private readonly wisps: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  private isSupper = false;
  private nearZ = 0;
  private carried = 0;
  private readonly bowlAt = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private readonly lips = new THREE.Vector3();
  private readonly screen: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private flying: THREE.Mesh | null = null;
  private flight = 1;
  private pace = 1;
  private shown = 0;
  private pop = 1;
  private ring = 0;
  private time = 0;

  constructor() {
    this.drops = {
      noodle: new Solid().box([0.16, 0.05, 0.16], "#ffe08a", {}, 0.02).mesh(this.material),
      // 스프 봉지: 속이 찬 도톰한 봉지(납작한 판으로 두면 날아갈 때 빈 틀처럼 보인다)
      soup: new Solid()
        .ball(0.06, "#ff5a3c", { size: [0.85, 0.34, 1.1] })
        .box([0.105, 0.012, 0.012], "#d93a22", { at: [0, 0, 0.066] }, 0.004)
        .box([0.105, 0.012, 0.012], "#d93a22", { at: [0, 0, -0.066] }, 0.004)
        .ball(0.03, "#fff2a8", { at: [0, 0.013, 0], size: [1, 0.3, 0.7] })
        .mesh(this.material),
      egg: new Solid().ball(0.055, "#fff4e0", { size: [1, 1.25, 1] }).mesh(this.material),
      dumpling: buildDumpling().mesh(this.material),
    };
    for (const drop of Object.values(this.drops)) {
      drop.visible = false;
      this.root.add(drop);
    }
    for (let index = 0; index < 3; index += 1) {
      const bowl = new Solid()
        .tube(0.13, 0.07, 0.09, "#ffffff", { at: [0, 0.045, 0] })
        .tube(0.118, 0.118, 0.012, "#ff7a3c", { at: [0, 0.086, 0] })
        .ring(0.06, 0.012, "#ffe08a", { at: [0, 0.094, 0], turn: [1.5708, 0, 0] })
        .ball(0.03, "#ffb52e", { at: [0.02, 0.1, 0.01], size: [1, 0.5, 1] })
        .mesh(this.material);
      const x = (index - 1) * BOWL_GAP;
      bowl.position.set(x, SUPPER.y, 0);
      bowl.visible = false;
      this.bowls.push(bowl);
      this.supper.add(bowl);
    }
    const board = new Solid()
      .box([1.3, 0.05, 0.5], "#d9a273", { at: [0, 0.3, 0] }, 0.03)
      .box([1.1, 0.28, 0.36], "#c48a5c", { at: [0, 0.14, 0] }, 0.03)
      .mesh(this.material);
    this.cushion = new Solid()
      .ball(0.34, "#ff9aa2", { at: [0, 0.03, -SEAT_BACK], size: [1, 0.42, 1] })
      .mesh(this.material);
    this.cushion.visible = false;
    this.supper.add(board, this.cushion);
    this.supper.position.z = SUPPER.z;
    this.root.add(this.supper);
    this.strands = this.buildStrands();
    this.strands.visible = false;
    this.root.add(this.strands);
    this.buildWisps();
    const glass = new THREE.BoxGeometry(0.084, 0.004, 0.16),
      light = new THREE.MeshBasicMaterial({ color: "#46566a" });
    this.screen = new THREE.Mesh(glass, light);
    const glassY = PHONE.y + 0.012;
    this.screen.position.set(PHONE.x, glassY, PHONE.z);
    this.root.add(this.screen);
  }

  /** 재료가 봉지 쪽에서 냄비로 날아든다. seconds 뒤에 빠진다 */
  toss(drop: Drop, seconds: number) {
    if (this.flying) this.flying.visible = false;
    this.flying = this.drops[drop];
    this.flying.visible = true;
    this.flight = 0;
    this.pace = 1 / seconds;
  }

  /** 전화가 seconds 초 동안 울린다(화면이 켜지고 떤다) */
  buzz(seconds: number) {
    this.ring = seconds;
  }

  /** 다 끓인 그릇 수를 맞춘다. 새로 놓인 그릇은 통 튀며 나온다 */
  setBowls(count: number) {
    if (count > this.shown) this.pop = 0;
    this.shown = count;
    this.bowls.forEach((bowl, index) => (bowl.visible = index < count));
  }

  /** 가운데 그릇을 먹는 사람 앞으로 당기고 옆의 두 그릇은 비켜 놓는다(저녁상) · 제자리로 */
  serve(isNear: boolean) {
    const aside = isNear ? BOWL_ASIDE : BOWL_GAP;
    const far = isNear ? BOWL_FAR : 0;
    this.bowls[0].position.set(-aside, SUPPER.y, far);
    this.nearZ = isNear ? -BOWL_NEAR : 0;
    this.bowls[1].position.z = this.nearZ;
    this.bowls[2].position.set(aside, SUPPER.y, far);
  }

  /** 먹는 그릇이 두 손을 따라간다. at: 손이 받친 자리(세계, 그릇 바닥의 가운데), tip: 기울인 각, share: 손에 들린 정도(0 = 상 위 제자리) */
  carry(at: THREE.Vector3, tip: number, share: number) {
    const { lerp } = THREE.MathUtils,
      bowl = this.bowls[1],
      z = at.z - this.supper.position.z;
    this.carried = share;
    bowl.position.x = lerp(0, at.x, share);
    bowl.position.y = lerp(SUPPER.y, at.y, share);
    bowl.position.z = lerp(this.nearZ, z, share);
    bowl.rotation.x = tip * share;
  }

  /** 면이 그릇에서 입(mouth, 세계)으로 올라온다. left: 아직 안 빨려 든 몫(1 = 그릇까지 닿는다, 0 = 다 먹었다) */
  slurp(mouth: THREE.Vector3, left: number) {
    // 거의 다 빨려 든 조각은 감춘다(짧은 토막이 턱 앞에 떠 보인다)
    this.strands.visible = left > 0.3;
    if (!this.strands.visible) return;
    this.bowls[1].getWorldPosition(this.bowlAt);
    this.bowlAt.y += 0.07;
    // 입술 사이에서 시작한다(입보다 아래에서 시작하면 턱 앞에 떠 보인다)
    this.lips.copy(mouth);
    this.lips.y += LIPS.up;
    this.lips.z -= LIPS.back;
    this.way.copy(this.bowlAt).sub(this.lips);
    const long = this.way.length() * left;
    this.way.normalize();
    this.strands.position.copy(this.lips);
    this.strands.quaternion.setFromUnitVectors(DOWN, this.way);
    // 가닥들이 후루룩 떨린다
    const quiverPhase = this.time * 26,
      quiver = 1 + Math.sin(quiverPhase) * 0.22;
    this.strands.scale.set(quiver, long, 1);
  }

  /** 저녁상을 차린다: 상을 앞으로 당기고 방석을 편다 · 제자리로 */
  setSupper(isOn: boolean) {
    this.supper.position.z = isOn ? SUPPER.z + SUPPER_PULL : SUPPER.z;
    this.cushion.visible = isOn;
    this.isSupper = isOn;
    this.screen.visible = !isOn;
    if (!isOn) this.serve(false);
  }

  update(dt: number) {
    this.time += dt;
    this.fly(dt);
    const grown = this.pop + dt * 4;
    this.pop = Math.min(1, grown);
    const popArc = this.pop * Math.PI,
      swing = Math.sin(popArc) * 0.35,
      popped = (this.pop + swing) * BOWL,
      newest = this.bowls[this.shown - 1];
    this.bowls.forEach((bowl) => bowl.scale.setScalar(BOWL));
    if (newest) newest.scale.setScalar(popped);
    if (this.carried > 0) {
      const held = BOWL * (1 + (BOWL_HELD - 1) * this.carried);
      this.bowls[1].scale.setScalar(held);
    }
    const left = this.ring - dt;
    this.ring = Math.max(0, left);
    const isRinging = this.ring > 0,
      shiverPhase = this.time * 70,
      shiver = isRinging ? Math.sin(shiverPhase) * 0.012 : 0,
      glow = isRinging ? "#caf15e" : "#46566a";
    this.screen.material.color.set(glow);
    this.screen.position.x = PHONE.x + shiver;
    this.waft();
  }

  dispose() {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.screen.material.dispose();
    for (const wisp of this.wisps) wisp.material.dispose();
    this.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 후루룩 올라오는 면: 원점이 입이고 -y 로 1m 늘어져 있다(길이는 그때그때 맞춘다). 가닥마다 다르게 휜다
  private buildStrands(): THREE.Mesh {
    const strands = new Solid();
    for (let index = 0; index < STRANDS; index += 1) {
      const points: THREE.Vector3[] = [],
        side = index - (STRANDS - 1) / 2,
        swing = 0.012 + (index % 3) * 0.006;
      for (let knot = 0; knot <= 8; knot += 1) {
        const along = knot / 8,
          curl = along * (5 + index * 1.3) + index * 1.7,
          // 입에서는 모이고 그릇 쪽으로 갈수록 벌어지며 구불거린다
          spread = side * (0.006 + along * 0.012),
          twist = curl * 0.8,
          x = spread + Math.sin(curl) * swing * along,
          z = Math.cos(twist) * swing * along * 0.8;
        const point = new THREE.Vector3(x, -along, z);
        points.push(point);
      }
      const curve = new THREE.CatmullRomCurve3(points),
        tube = new THREE.TubeGeometry(curve, 24, 0.0065, 6);
      strands.add(tube, "#ffe08a", {});
    }
    return strands.mesh(this.material);
  }

  // 그릇에서 오르는 김(저녁상에서만 보인다): 둥근 뭉치
  private buildWisps() {
    const ball = new THREE.SphereGeometry(1, 14, 10);
    for (let index = 0; index < PUFF.count; index += 1) {
      const paint = new THREE.MeshStandardMaterial({
          color: "#ffffff",
          roughness: 1,
          transparent: true,
          depthWrite: false,
        }),
        wisp = new THREE.Mesh(ball, paint);
      wisp.visible = false;
      wisp.castShadow = false;
      this.wisps.push(wisp);
      this.root.add(wisp);
    }
  }

  // 김이 먹는 그릇 위로 조금 오르다 사라진다
  private waft() {
    this.bowls[1].getWorldPosition(this.bowlAt);
    const middle = (PUFF.count - 1) / 2;
    this.wisps.forEach((wisp, index) => {
      const drift = (this.time * 0.5 + index / PUFF.count) % 1,
        swayPhase = this.time * 1.6 + index * 2.1,
        x = this.bowlAt.x + (index - middle) * PUFF.apart + Math.sin(swayPhase) * 0.008,
        y = this.bowlAt.y + 0.1 + drift * PUFF.rise,
        size = PUFF.size * (0.7 + drift * 0.7),
        arc = drift * Math.PI;
      // 그릇을 손에 든 동안은 김을 거둔다(얼굴 앞에 걸리지 않게)
      wisp.visible = this.isSupper && this.carried < 0.05;
      wisp.position.set(x, y, this.bowlAt.z);
      wisp.scale.setScalar(size);
      wisp.material.opacity = Math.sin(arc) * PUFF.most;
    });
  }

  private fly(dt: number) {
    const drop = this.flying;
    if (!drop) return;
    this.flight += dt * this.pace;
    const share = Math.min(1, this.flight),
      bend = share * Math.PI,
      arc = Math.sin(bend) * 0.3,
      land = POT.y + 0.16,
      x = PACK.x + (POT.x - PACK.x) * share,
      y = PACK.y + 0.1 + (land - PACK.y - 0.1) * share + arc,
      // 팔에 걸치지 않게 카메라 쪽으로 휘어 날아온다
      z = PACK.z + (POT.z - PACK.z) * share + arc * 0.5,
      spin = share * 5;
    drop.position.set(x, y, z);
    drop.rotation.set(spin, spin, 0);
    if (share < 1) return;
    drop.visible = false;
    this.flying = null;
  }
}
