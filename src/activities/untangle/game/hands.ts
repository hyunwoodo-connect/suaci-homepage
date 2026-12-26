import type { Coil } from "./coil";
import { Controls } from "./controls";
import type { Point } from "./geometry";
import { gapOf } from "./maths";
import type { Round } from "./round";
import { dragTo, grabAt, release, spin } from "./round";
import type { Stage } from "./stage";

// 손이 하는 일: 누른 자리의 구슬을 집어 끌고, 이어폰을 빙빙 감는다. 화면의 자리(px)를 판 위의 자리로 바꿔 판정에 넘긴다

/** 끄는 구슬은 손가락보다 이만큼 위에 보인다(px) — 손가락에 가려지지 않게. 이만큼 끈 뒤부터, 이 시간에 걸쳐 띄운다 */
const FINGER_LIFT = 46,
  LIFT_AFTER = 6,
  LIFT_SECONDS = 0.12;
/** 화살표 키로 구슬을 옮기는 빠르기(m/초) · 키를 누르고 있을 때 감기는 빠르기(바퀴/초) */
const KEY_SPEED = 1.1,
  KEY_WIND = 2;
/** 감는 손짓으로 치지 않는 가운데 둘레(px) — 가운데에서는 각이 마구 뛴다 */
const HUB_DEAD = 18;

/** 손이 알아야 하는 것 */
export interface HandsHost {
  /** 지금의 판 */
  round(): Round;
  /** 손길이 왔다. 판을 만져도 되면 true(첫 손길이면 시계를 켜고, 끝 연출 중이면 넘긴다) */
  touch(): boolean;
}

/** 손 */
export class Hands {
  /** 마지막으로 누른 판 위의 자리 — 빈 곳을 눌렀을 때 거기에 답한다 */
  readonly spot: Point = { x: 0, y: 0 };
  private readonly controls: Controls;
  /** 누르고 있는 자리(px)와 처음 누른 자리 */
  private readonly finger = { x: 0, y: 0, downX: 0, downY: 0, isDown: false, isTouch: false };
  /** 끌기 시작한 뒤 흐른 시간(구슬을 손가락 위로 띄우는 정도). 음수면 아직 끌지 않았다 */
  private dragged = -1;
  private lastAngle: number | null = null;
  /** 키보드로 집을 다음 구슬 */
  private keyBead = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly stage: Stage,
    private readonly coil: Coil,
    private readonly host: HandsHost,
  ) {
    this.controls = new Controls(canvas, {
      onPress: (x, y, isTouch) => this.press(x, y, isTouch),
      onDrag: (x, y) => this.drag(x, y),
      onLift: () => this.lift(),
      onPick: () => this.pick(),
    });
  }

  /** 새 판: 누르던 것을 잊는다 */
  reset() {
    this.finger.isDown = false;
    this.dragged = -1;
    this.lastAngle = null;
    this.keyBead = 0;
  }

  /** 한 프레임: 손가락과 키가 가리키는 대로 든 구슬을 끌고, 이어폰을 감는다 */
  steer(dt: number) {
    const { finger, controls } = this,
      round = this.host.round();
    const turns = KEY_WIND * dt;
    if (round.phase === "wind" && controls.isKeyHeld) spin(round, turns);
    if (round.held < 0) return;
    const bead = round.beads[round.held];
    if (finger.isDown && this.dragged >= 0) {
      this.dragged += dt;
      // 손가락으로 끌 때는 구슬을 손가락 위로 띄운다(마우스는 가리지 않으니 그대로)
      const progress = this.dragged / LIFT_SECONDS,
        eased = Math.min(1, progress),
        rise = finger.isTouch ? FINGER_LIFT * eased : 0,
        aimY = finger.y - rise;
      if (this.stage.toBoard(finger.x, aimY, this.spot)) dragTo(round, this.spot.x, this.spot.y);
      return;
    }
    const stepX = controls.pushX * KEY_SPEED * dt,
      stepY = controls.pushY * KEY_SPEED * dt;
    const toX = bead.goalX + stepX,
      toY = bead.goalY + stepY;
    if (stepX !== 0 || stepY !== 0) dragTo(round, toX, toY);
  }

  dispose() {
    this.controls.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private press(x: number, y: number, isTouch: boolean) {
    if (!this.host.touch()) return;
    const { finger } = this,
      round = this.host.round();
    Object.assign(finger, { x, y, downX: x, downY: y, isDown: true, isTouch });
    this.dragged = -1;
    this.lastAngle = null;
    if (round.phase === "wind") {
      this.crank(x, y);
      return;
    }
    if (!this.stage.toBoard(x, y, this.spot)) return;
    grabAt(round, this.spot.x, this.spot.y);
  }

  private drag(x: number, y: number) {
    const { finger } = this;
    if (!finger.isDown) return;
    finger.x = x;
    finger.y = y;
    if (this.host.round().phase === "wind") this.crank(x, y);
    const moved = gapOf(x, y, finger.downX, finger.downY);
    if (this.dragged < 0 && moved > LIFT_AFTER) this.dragged = 0;
  }

  private lift() {
    this.finger.isDown = false;
    this.lastAngle = null;
    const round = this.host.round();
    release(round);
  }

  // 스페이스: 든 구슬을 놓거나 다음 구슬을 집는다
  private pick() {
    if (!this.host.touch()) return;
    const round = this.host.round();
    if (round.phase !== "play") return;
    if (round.held >= 0) {
      release(round);
      return;
    }
    for (let tries = 0; tries < round.beads.length; tries += 1) {
      const bead = round.beads[this.keyBead % round.beads.length];
      this.keyBead += 1;
      if (bead.isPinned) continue;
      grabAt(round, bead.x, bead.y);
      return;
    }
  }

  // 감는 손짓: 고리의 가운데를 두고 돈 각만큼 감긴다(어느 쪽으로 돌려도 된다)
  private crank(x: number, y: number) {
    const { hub } = this.coil,
      center = this.stage.project(hub.x, hub.y, hub.z);
    const dx = x - center.x,
      dy = y - center.y;
    const reach = Math.hypot(dx, dy);
    if (reach < HUB_DEAD) {
      this.lastAngle = null;
      return;
    }
    const angle = Math.atan2(dy, dx),
      before = this.lastAngle;
    this.lastAngle = angle;
    if (before === null) return;
    const raw = angle - before,
      sin = Math.sin(raw),
      cos = Math.cos(raw),
      wrapped = Math.atan2(sin, cos),
      size = Math.abs(wrapped),
      turned = Math.min(1, size),
      turns = turned / (Math.PI * 2),
      round = this.host.round();
    spin(round, turns);
  }
}
