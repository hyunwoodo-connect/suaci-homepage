import { Controls } from "./controls";
import { Crank } from "./crank";
import type { Point } from "./geometry";
import { gapOf } from "./maths";
import type { Round } from "./round";
import { canGrab, dragTo, grabAt, release, shooCat, spin } from "./round";
import { CAT_REACH, CAT_X, CAT_Y } from "./rules";
import type { Stage } from "./stage";

// 손이 하는 일: 누른 자리의 구슬을 집어 끌고, 이어폰을 빙빙 감는다. 화면의 자리(px)를 판 위의 자리로 바꿔 판정에 넘긴다

/** 집은 구슬은 손가락보다 이만큼 위에 보인다(px) — 집자마자, 이 시간에 걸쳐 띄운다. 손가락에 가려지지 않게 */
const FINGER_LIFT = 60,
  LIFT_SECONDS = 0.1;
/** 이만큼도 안 움직이고(px) 이 시간 안에(초) 뗀 것은 톡 건드린 것이다 — 구슬을 제자리에 돌려놓는다 */
const TAP_SLOP = 6,
  TAP_SECONDS = 0.25;
/** 화살표 키로 구슬을 옮기는 빠르기(m/초) · 키를 누르고 있을 때 감기는 빠르기(바퀴/초) */
const KEY_SPEED = 1.1,
  KEY_WIND = 2.5;
/** 손이 알아야 하는 것 */
export interface HandsHost {
  /** 지금의 판 */
  round(): Round;
  /** 손길이 왔다. 판을 만져도 되면 true(끝 연출 중이면 넘긴다) */
  touch(): boolean;
  /** 구슬을 집었다(처음 집을 때 시계가 켜진다) */
  grabbed(): void;
}

/** 손 */
export class Hands {
  /** 마지막으로 누른 판 위의 자리 — 빈 곳을 눌렀을 때 거기에 답한다 */
  readonly spot: Point = { x: 0, y: 0 };
  private readonly controls: Controls;
  /** 누르고 있는 자리(px)와 처음 누른 자리 */
  private readonly finger = { x: 0, y: 0, downX: 0, downY: 0, isDown: false, isTouch: false };
  /** 구슬을 집은 뒤 흐른 시간(구슬을 손가락 위로 띄우는 정도). 음수면 손가락으로 든 것이 없다 */
  private dragged = -1;
  /** 누른 채로 조금이라도 끌었나 */
  private hasMoved = false;
  /** 아직 집을 수 없을 때 눌렀다 — 누르고 있으면 집을 수 있게 되자마자 집는다 */
  private isWaiting = false;
  private readonly crank = new Crank();
  /** 키보드로 집을 다음 구슬 */
  private keyBead = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly stage: Stage,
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
    this.isWaiting = false;
    this.keyBead = 0;
  }

  /** 한 프레임: 손가락과 키가 가리키는 대로 든 구슬을 끌고, 이어폰을 감는다 */
  steer(dt: number) {
    const { finger, controls } = this,
      round = this.host.round();
    const turns = KEY_WIND * dt;
    if (round.phase === "wind" && controls.isKeyHeld) spin(round, turns);
    if (finger.isDown && this.isWaiting && canGrab(round)) this.grab(round);
    if (round.held < 0) return;
    const bead = round.beads[round.held];
    if (finger.isDown && this.dragged >= 0) {
      this.dragged += dt;
      const aimY = finger.y - this.rise();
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
    this.hasMoved = false;
    this.isWaiting = false;
    this.crank.press(x, y);
    if (round.phase === "wind" || !this.stage.toBoard(x, y, this.spot)) return;
    // 내민 고양이 발을 누르면 쫓겨난다
    const isOnPaw = gapOf(this.spot.x, this.spot.y, CAT_X, CAT_Y) < CAT_REACH;
    if (isOnPaw && shooCat(round)) return;
    if (canGrab(round)) this.grab(round);
    else this.isWaiting = round.phase === "snap" || round.phase === "deal";
  }

  // 손가락이 있는 자리의 구슬을 집는다
  private grab(round: Round) {
    const { finger } = this;
    this.isWaiting = false;
    if (!this.stage.toBoard(finger.x, finger.y, this.spot)) return;
    if (grabAt(round, this.spot.x, this.spot.y) < 0) return;
    this.dragged = 0;
    this.host.grabbed();
  }

  // 든 구슬을 손가락 위로 띄우는 높이(px). 마우스는 가리지 않으니 띄우지 않는다.
  // 화면 맨 아래에서는 띄울 자리가 없다 — 바닥에 가까울수록 덜 띄워서 판의 앞쪽 끝에도 놓을 수 있게 한다
  private rise(): number {
    const { finger } = this;
    if (!finger.isTouch) return 0;
    const progress = this.dragged / LIFT_SECONDS,
      eased = Math.min(1, progress),
      room = this.stage.height - finger.y,
      most = Math.max(0, room);
    return Math.min(FINGER_LIFT, most) * eased;
  }

  private drag(x: number, y: number) {
    const { finger } = this;
    if (!finger.isDown) return;
    finger.x = x;
    finger.y = y;
    const round = this.host.round();
    if (round.phase === "wind") {
      const turns = this.crank.drag(x, y);
      spin(round, turns);
    }
    if (gapOf(x, y, finger.downX, finger.downY) > TAP_SLOP) this.hasMoved = true;
  }

  private lift() {
    const { finger } = this,
      round = this.host.round();
    finger.isDown = false;
    this.isWaiting = false;
    const held = round.held >= 0 ? round.beads[round.held] : null;
    // 톡 건드리기만 한 구슬은 (띄우느라 올라간 만큼) 제자리로 돌려놓는다
    const isTap = this.dragged >= 0 && this.dragged < TAP_SECONDS && !this.hasMoved;
    if (held && isTap) dragTo(round, held.fromX, held.fromY);
    this.dragged = -1;
    release(round);
  }

  // 스페이스: 든 구슬을 놓거나 다음 구슬을 집는다
  private pick() {
    if (!this.host.touch()) return;
    const round = this.host.round();
    if (shooCat(round) || !canGrab(round)) return;
    if (round.held >= 0) {
      release(round);
      return;
    }
    for (let tries = 0; tries < round.beads.length; tries += 1) {
      const bead = round.beads[this.keyBead % round.beads.length];
      this.keyBead += 1;
      if (bead.isPinned) continue;
      if (grabAt(round, bead.x, bead.y) >= 0) this.host.grabbed();
      return;
    }
  }
}
