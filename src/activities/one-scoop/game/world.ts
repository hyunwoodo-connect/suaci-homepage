import * as THREE from "three";

import { Breeze } from "./breeze";
import { Crumbs } from "./crumbs";
import { Disher } from "./disher";
import { FLAVORS, flavorAt } from "./flavors";
import { Flock } from "./flock";
import { Roof } from "./roof";
import { CEILING, Shop } from "./shop";
import { Sky } from "./sky";
import type { Splat } from "./spills";
import { Spills } from "./spills";
import type { Tower } from "./tower";
import { SCOOP_RADIUS, scooperX, topX } from "./tower";
import { TowerView } from "./towerView";

// 게임의 세계: 가게·지붕·하늘·비둘기·스쿠퍼·탑과 튀는 것들을 한데 모아, 판정(Tower)이 시키는 대로 움직인다

/** 스쿠퍼의 꼭대기가 원점보다 높은 만큼(m) — 천장에 부딪히는 자리 */
const DISHER_TALL = 1.25;
/** 스쿱이 준비되기 이만큼 전에 스쿠퍼가 돌아온다(초). 비껴 얹어 오래 기다릴 때는 더 일찍 와서 스쿱 뜨는 모습을 보여 준다 */
const RETURN_BEFORE = 0.72,
  RETURN_SLOW = 1.8;
/** 돌아온 스쿠퍼의 스쿱은 준비되기 이만큼 전(초)에 다 찬다 */
const FULL_BEFORE = 0.12;
/** 깬 순간의 스프링클 */
const CONFETTI = ["#f79ab4", "#ffc35c", "#a8e4cc", "#9c92e2", "#fff3e0", "#f7728a"];

/** 게임의 세계 */
export class World {
  readonly root = new THREE.Group();
  readonly tower = new TowerView();
  readonly disher = new Disher();
  readonly crumbs = new Crumbs();
  readonly flock = new Flock();
  readonly spills: Spills;
  private readonly sky: Sky;
  private readonly shop: Shop;
  private readonly roof = new Roof();
  private readonly breeze = new Breeze();
  private hoverY = 0;
  private disherX = 0;
  private readonly spot = new THREE.Vector3();

  /** onSplat: 흘린 스쿱이 바닥이나 머리에 닿을 때 · onCrash: 천장을 뚫을 때 */
  constructor(
    onSplat: (splat: Splat) => void,
    private readonly onCrash: () => void,
  ) {
    const { material } = this.tower;
    this.sky = new Sky(material);
    this.shop = new Shop(material);
    this.spills = new Spills((splat) => {
      this.splash(splat);
      onSplat(splat);
    });
    this.root.add(this.sky.root, this.shop.root, this.roof.root, this.flock.root);
    this.root.add(this.tower.root, this.disher.root, this.spills.root, this.crumbs.mesh);
    this.root.add(this.breeze.mesh);
  }

  /** 꼭대기 스쿱의 맨 위 */
  topOf(tower: Tower): THREE.Vector3 {
    const size = tower.layers.at(-1)?.size ?? 1;
    const y = this.tower.topY(tower) + SCOOP_RADIUS * 0.96 * size,
      x = topX(tower);
    return this.spot.set(x, y, 0);
  }

  /** 스쿠퍼에 들린 스쿱의 가운데 */
  heldAt(tower: Tower): THREE.Vector3 {
    const x = scooperX(tower),
      y = this.tower.hoverY(tower);
    return this.spot.set(x, y, 0);
  }

  /** 새 판 */
  reset(tower: Tower) {
    this.tower.reset();
    this.spills.reset();
    this.crumbs.reset();
    this.flock.reset();
    this.shop.reset();
    this.disher.lift = 1;
    this.hoverY = this.tower.hoverY(tower);
    this.disherX = scooperX(tower);
  }

  /** 스쿱이 얹혔다 */
  land(tower: Tower, isSnap: boolean, combo: number) {
    const power = isSnap ? 1 : 0.75;
    this.tower.press(tower, power);
    const seam = this.topOf(tower);
    seam.y -= SCOOP_RADIUS * 1.35;
    seam.z = 0.12;
    const last = tower.layers.at(-1);
    const flavor = FLAVORS[flavorAt(last?.id ?? 1)];
    this.crumbs.burst(seam, {
      count: 9,
      colors: [flavor.base],
      size: 0.036,
      out: 1.5,
      up: 1.5,
      seconds: 0.5,
    });
    if (!isSnap) return;
    const extra = combo * 2;
    const glints = 10 + Math.min(14, extra);
    this.crumbs.burst(seam, {
      count: glints,
      colors: ["#fff8dc", "#ffd166", "#ffffff"],
      size: 0.02,
      out: 2.7,
      up: 0.7,
      seconds: 0.45,
      long: 3.2,
      weight: 0.1,
    });
  }

  /** 아직 스쿱이 없는데 눌렀다: 꼭대기 스쿱이 움찔하며 부스러기를 조금 흘린다 */
  poke(tower: Tower) {
    const top = tower.layers.at(-1);
    if (!top) return;
    this.tower.nudge(tower);
    const seam = this.topOf(tower);
    seam.z = 0.3;
    this.crumbs.burst(seam, {
      count: 5,
      colors: [FLAVORS[flavorAt(top.id)].base],
      size: 0.03,
      out: 1.1,
      up: 1.6,
      seconds: 0.4,
    });
  }

  /** 깼다: 체리를 얹고 스프링클을 뿌린다 */
  celebrate(tower: Tower) {
    this.tower.crown();
    const top = this.topOf(tower);
    top.y += 0.3;
    this.crumbs.burst(top, {
      count: 110,
      colors: CONFETTI,
      size: 0.045,
      out: 2.4,
      up: 5.4,
      seconds: 2.4,
      long: 2.6,
      weight: 0.55,
    });
  }

  /** 한 프레임 */
  update(tower: Tower, look: { camera: THREE.Camera; headX: number; view: number }, dt: number) {
    const isWon = tower.mode === "done";
    this.tower.setView(look.view);
    this.tower.update(tower, dt);
    this.moveDisher(tower, dt);
    const isNear = this.disher.lift < 0.45 && this.hoverY + DISHER_TALL > CEILING;
    if (isNear && !this.shop.isBroken) this.crash();
    this.spills.update(look.headX, dt);
    this.crumbs.update(dt);
    this.shop.update(dt);
    this.roof.update(tower.wind, dt);
    const top = this.topOf(tower);
    this.breeze.update(tower.wind, top.y, dt);
    this.flock.update(top, dt);
    this.sky.update(look.camera, isWon, dt);
  }

  dispose() {
    this.tower.dispose();
    this.disher.dispose();
    this.crumbs.dispose();
    this.flock.dispose();
    this.sky.dispose();
    this.shop.dispose();
    this.roof.dispose();
    this.breeze.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 떨어뜨리면 위로 물러나 새 스쿱을 떠 오고, 준비될 즈음 다음 자리로 내려온다
  private moveDisher(tower: Tower, dt: number) {
    const back = tower.combo > 0 ? RETURN_BEFORE : RETURN_SLOW;
    const isAway = tower.mode !== "play" || tower.drop !== null || tower.refill > back;
    const { disher } = this;
    if (disher.lift > 0.9 || !isAway) {
      this.disherX = scooperX(tower);
      this.hoverY = this.tower.hoverY(tower);
    }
    const isHolding = tower.drop === null && (!isAway || disher.lift > 0.9);
    // 기다리는 동안 스쿱이 차오른다
    const empty = (tower.refill - FULL_BEFORE) / (back - FULL_BEFORE),
      left = THREE.MathUtils.clamp(empty, 0, 1),
      filled = 1 - left * left;
    if (isHolding && tower.mode === "play") this.tower.prepare(tower, disher.hand, filled);
    const thick = tower.combo * 0.04;
    const size = 1 + Math.min(0.2, thick);
    disher.update({
      x: this.disherX,
      y: this.hoverY,
      isHolding,
      size,
      isAway,
      hurry: tower.combo,
      dt,
    });
  }

  private crash() {
    this.shop.breakCeiling();
    const hole = new THREE.Vector3(this.disherX, CEILING, 0.4);
    this.crumbs.burst(hole, {
      count: 40,
      colors: ["#fff3e6", "#f3cdbb", "#ff7a6b"],
      size: 0.06,
      out: 2.6,
      up: 3,
      seconds: 1,
      long: 1.4,
    });
    this.onCrash();
  }

  private splash({ at, color, isOnHead }: Splat) {
    this.crumbs.burst(at, {
      count: isOnHead ? 14 : 18,
      colors: [color],
      size: 0.05,
      out: 2,
      up: 2.3,
      seconds: 0.6,
    });
  }
}
