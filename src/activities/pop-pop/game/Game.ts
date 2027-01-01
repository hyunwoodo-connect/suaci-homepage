import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { buzz } from "@/lib/game-kit/haptic";
import { unit } from "@/lib/game-kit/maths";
import { Sounds } from "@/lib/game-kit/sound";
import { recordLine, recordText } from "@/lib/game-labels";
import { recordSeconds } from "@/lib/game-kit/frame";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { tallyLine } from "@/lib/game-words";

import { POP_POP_GOAL } from "../goal";
import type { SoundKey } from "./assets";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { CatView } from "./catView";
import { Controls } from "./controls";
import { Fx } from "./fx";
import { Guide } from "./guide";
import { Hero } from "./hero";
import { Hud } from "./hud";
import { DOME_HEIGHT, DOME_RADIUS, layOn } from "./layout";
import { Room } from "./room";
import type { Round, RoundEvent } from "./round";
import { HOLD, keepGoing, lift, startRound, step, touch, TURN } from "./round";
import type { Spot } from "./sheets";
import { bubbleAt, COLS, drawOrder, ROWS, SHEET_COUNT } from "./sheets";
import { SheetView } from "./sheetView";
import { Stage } from "./stage";
import { popPitch } from "./tune";

// 게임의 진행: 받기 → 첫 손길(시계 시작) → 문질러 터뜨리기 → 판 넘기기 … → 삼백서른세 개째에 남은 방울이 다 터지고 끝 화면.
// 판정은 round, 그리기는 sheetView·catView·hero·fx·stage, 글자는 hud 가 한다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 한꺼번에 터지지 않게 */
const MAX_STEP = 0.05;
/** 깬 뒤: 끝 화면이 뜨기까지·떠 있는 시간(초) */
const ENDING_AFTER = 2.1,
  ENDING_SECONDS = 1.8;
/** 작은 방울의 소리들 — 방울마다 다르게 난다 */
const POPS: readonly SoundKey[] = ["pop1", "pop2", "pop3"];
/** 테이프 밑을 문지를 때의 '안 떨어져' 소리 사이(초) */
const STUCK_EVERY = 0.4;
/** 키보드 손가락이 갈 수 있는 마지막 칸의 가운데 */
const LAST_COLUMN = COLS - 0.5,
  LAST_ROW = ROWS - 0.5;
/** 이만큼 이어 터뜨릴 때마다 아바타가 한마디 한다 */
const CHEER_EVERY = 15;

/** 뽁뽁이 */
export class Game {
  readonly stage: Stage;
  private readonly firstOrder = drawOrder(Math.random);
  round: Round = startRound(POP_POP_GOAL.count, 1, this.firstOrder);
  private readonly room = new Room();
  private readonly sheet = new SheetView();
  private readonly cat = new CatView();
  private readonly fx = new Fx();
  private readonly guide = new Guide();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly controls: Controls;
  private hero: Hero | null = null;
  /** 시계를 켠 때 */
  private startedAt: number | null = null;
  private recap = { seconds: 0, scolds: 0, flows: 0 };
  /** 깬 뒤 지난 시간(깨기 전에는 null) */
  private wonFor: number | null = null;
  private bestBefore: number | undefined;
  private stuckAt = 0;
  private isEndingShown = false;
  private isFinished = false;
  /** 키보드의 손가락 */
  private cursor: Spot = { u: COLS / 2 - 0.5, v: ROWS - 1.5 };
  private isKeyboard = false;
  private isKeyDown = false;
  private lastPop = 0;
  private teased = -1;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;
  private readonly spot = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.stage.scene.add(this.room.ground, this.cat.root);
    this.stage.board.add(this.room.slab);
    this.stage.mat.add(this.sheet.root, this.fx.root);
    this.room.arrange(this.stage.plan);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, POP_POP_GOAL.count, SHEET_COUNT, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.frame.setClock(0);
    this.controls = new Controls(canvas, {
      onRub: (x, y) => this.rub(x, y),
      onLift: () => this.react(lift(this.round)),
      onNudge: (du, dv) => this.nudge(du, dv),
      onKeyPress: (isDown) => this.pressKey(isDown),
    });
    // 문지르는 손가락이 화면을 굴리거나 글자를 고르지 않게
    canvas.style.touchAction = "none";
    canvas.style.userSelect = "none";
    canvas.style.setProperty("-webkit-touch-callout", "none");
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      this.room.arrange(this.stage.plan);
      if (this.hero) this.draw(0);
    });
    this.sizer.observe(canvas);
  }

  /** 아바타를 받아 첫 화면을 세운다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: () => {},
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      const hero = new Hero(actor);
      this.hero = hero;
      this.stage.scene.add(hero.root);
      this.restart();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("pop-pop", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 첫 판부터 */
  playAgain() {
    this.hud.clear();
    this.hud.setGoalShown(true);
    this.hud.frame.setClock(0);
    this.restart();
  }

  /** 박스를 닫고 계속 논다: 목표 없이 판이 이어진다 */
  keepPlaying() {
    this.hud.clear();
    this.hud.setGoalShown(false);
    this.hud.frame.setClock(null);
    this.wonFor = null;
    keepGoing(this.round);
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.controls.dispose();
    this.canvas.style.touchAction = "";
    this.canvas.style.userSelect = "";
    this.canvas.style.removeProperty("-webkit-touch-callout");
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.sheet.dispose();
    this.cat.dispose();
    this.fx.dispose();
    this.room.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly tick = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(MAX_STEP, elapsed);
    this.update(dt);
    this.draw(dt);
  };

  private restart() {
    const roll = Math.random() * 1e9,
      seed = Math.trunc(roll);
    const order = drawOrder(Math.random);
    this.round = startRound(POP_POP_GOAL.count, seed, order);
    this.startedAt = null;
    this.recap = { seconds: 0, scolds: 0, flows: 0 };
    this.wonFor = null;
    this.isEndingShown = false;
    this.isFinished = false;
    this.isKeyDown = false;
    this.teased = -1;
    this.room.reset();
    this.fx.clear();
    this.hero?.reset();
    this.sheet.lay(this.round, true);
    this.hud.setCount(0, false);
    this.hud.setSheet(0);
  }

  private rub(clientX: number, clientY: number) {
    const spot = this.stage.spotAt(clientX, clientY);
    if (!spot) return;
    this.isKeyboard = false;
    const events = touch(this.round, spot);
    this.react(events);
  }

  // 화살표는 화면에서 본 방향이다 — 가로 화면에서는 판이 돌아가 있어 칸의 축이 바뀐다
  private nudge(right: number, down: number) {
    const du = this.stage.isWide ? -down : right,
      dv = this.stage.isWide ? right : down;
    const u = this.cursor.u + du,
      v = this.cursor.v + dv;
    this.cursor.u = THREE.MathUtils.clamp(u, 0.5, LAST_COLUMN);
    this.cursor.v = THREE.MathUtils.clamp(v, 0.5, LAST_ROW);
    this.isKeyboard = true;
    if (!this.isKeyDown) return;
    const events = touch(this.round, this.cursor);
    this.react(events);
  }

  private pressKey(isDown: boolean) {
    this.isKeyboard = true;
    this.isKeyDown = isDown;
    const events = isDown ? touch(this.round, this.cursor) : lift(this.round);
    this.react(events);
  }

  private update(dt: number) {
    const events = step(this.round, dt);
    this.react(events);
    if (this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    if (this.wonFor !== null) {
      this.wonFor += dt;
      this.end(this.wonFor);
    }
  }

  private draw(dt: number) {
    const { hero, round, stage } = this;
    if (!hero) return;
    this.sheet.update(round, dt);
    this.cat.update(round.prowler, stage.mat, this.room.boxTop, dt);
    this.fx.update(dt);
    const { finger } = round;
    const side = finger ? (finger.u - COLS / 2) / (COLS / 2) : 0,
      far = finger ? finger.v / ROWS : 0.5;
    hero.update({
      dt,
      lookSide: THREE.MathUtils.clamp(side, -1, 1),
      lookFar: unit(far),
      hold: round.hold ? round.hold.time / HOLD : 0,
      turn: round.mode === "turn" ? 1 - round.turnFor / TURN : -1,
      isWon: round.mode === "done",
      seat: stage.plan.seat,
    });
    const { seat } = stage.plan;
    const mouthX = seat.x + 0.22;
    this.spot.set(mouthX, 0.9, seat.z);
    const mouth = stage.projectRoom(this.spot);
    this.hud.update(mouth);
    const napper = round.prowler?.mode === "nap" ? round.prowler : null;
    const snore = napper ? this.pxOf(napper, 0.13) : null;
    this.hud.showSnore(snore);
    this.showGuide(dt);
    const cursor = this.isKeyboard ? this.cursor : null;
    this.sheet.setCursor(cursor, this.isKeyDown);
    stage.update(dt);
    stage.render();
  }

  // 판 위의 자리(칸)를 화면의 자리(px)로. lift: 판에서 띄운 높이(m)
  private pxOf(spot: Spot, raised: number) {
    layOn(this.spot, spot, raised);
    return this.stage.project(this.spot);
  }

  private showGuide(dt: number) {
    const hint = this.wonFor === null ? this.guide.update(this.round, dt) : null;
    const tip = hint ? hint.tip : null,
      spot = hint ? hint.spot : null,
      hand = spot ? this.pxOf(spot, DOME_HEIGHT) : null,
      isDown = hint ? hint.isDown : false;
    this.hud.setTip(tip);
    this.hud.showHand(hand, isDown);
    const under = spot ? bubbleAt(this.round, spot) : null,
      bigId = under?.isBig ? under.id : -1,
      press = hint ? hint.press : 0;
    // 손이 큰 방울을 누르는 동안 그 방울이 정말로 눌리고 고리가 조여 든다
    this.sheet.rehearse(bigId, press);
    if (!spot) return;
    // 손이 지나가는 방울은 살짝 눌렸다 돌아온다 — 문지르면 어떻게 되는지 보이게
    const id = under && !under.isBig ? under.id : -1;
    if (id >= 0 && id !== this.teased) this.sheet.tease(id);
    this.teased = id;
  }

  private react(events: readonly RoundEvent[]) {
    for (const event of events) this.reactTo(event);
  }

  private reactTo(event: RoundEvent) {
    const { round, sheet, sounds, hud } = this;
    if (event.type === "start") {
      this.startedAt = performance.now();
      this.host.onRound();
    }
    if (event.type === "press") {
      sheet.press(event.id);
      if (!event.isByCat) this.guide.learn("rub");
    }
    if (event.type === "squeeze") this.ring("squeak", 0.12);
    if (event.type === "release") sheet.spring(event.id);
    if (event.type === "spring") event.ids.forEach((id) => sheet.spring(id));
    if (event.type === "pop") this.popped(event);
    if (event.type === "stuck") this.stuck(event.tape);
    if (event.type === "restick") this.floatOn("!", round.tapes[event.tape].tab);
    if (event.type === "ripped") {
      sheet.ripTape(event.tape);
      this.ring("rip", 0.1);
      this.guide.learn("tape");
      this.hero?.bounce(1.6);
      hud.shout("NICE!");
      buzz(14);
    }
    if (event.type === "scold") this.scolded(event.lost);
    if (event.type === "settle") this.ring("meow", 0.08);
    if (event.type === "done") sounds.play("whoosh", 1);
    if (event.type === "sheet") {
      const spent = sheet.tint.clone();
      this.room.stack(spent);
      sheet.lay(round, false);
      hud.setSheet(round.sheet);
    }
    if (event.type === "clear") this.clear();
  }

  // 테이프 밑을 문질렀다: 테이프가 부르르 떨고 끈적 소리가 난다. 끝을 잡는 손도 다시 보여 준다
  private stuck(tape: number) {
    this.sheet.shakeTape(tape);
    this.guide.remind("tape");
    const now = performance.now() / 1000;
    if (now - this.stuckAt < STUCK_EVERY) return;
    this.stuckAt = now;
    this.sounds.play("squeak", 0.62);
    buzz(12);
  }

  private popped(event: Extract<RoundEvent, { type: "pop" }>) {
    const { round, sheet, sounds, hud, stage } = this;
    sheet.pop(event.id);
    const at = sheet.placeOf(event.id, this.spot),
      size = event.isBig ? DOME_RADIUS * 2 : DOME_RADIUS;
    this.fx.pop(at, size, sheet.tint, false);
    // 이어 터지면 가락이 오르내린다. 같은 소리가 되풀이되지 않게 방울마다 다른 소리를 조금씩 흔든다
    const pitch = popPitch(event.chain) * (0.98 + Math.random() * 0.04);
    const skip = Math.random() < 0.5 ? 1 : 2;
    this.lastPop = (this.lastPop + skip) % POPS.length;
    if (event.isBig) this.ring("big", 0.06);
    else sounds.play(POPS[this.lastPop], pitch);
    const power = event.isBig ? 2.4 : 1,
      rumble = event.isBig ? 26 : 7;
    this.hero?.bounce(power);
    buzz(rumble);
    if (event.isBig) {
      this.guide.learn("big");
      this.shake(0.55);
      if (!REDUCED_MOTION) stage.zoom(1);
      const where = stage.project(at);
      hud.float("POP!", where);
    }
    if (event.isBonus) return;
    hud.setCount(round.count, true);
    if (event.chain % CHEER_EVERY === 0) hud.shout(`POP ×${event.chain}`);
  }

  private scolded(lost: readonly number[]) {
    const { round, sheet, sounds, hud } = this;
    this.ring("hiss", 0.08);
    this.guide.learn("cat");
    this.hero?.startle();
    this.shake(0.7);
    buzz(40);
    hud.shout("SHH!", 900);
    if (lost.length === 0) return;
    lost.forEach((id) => sheet.spring(id));
    sounds.play("puff", 1);
    hud.setCount(round.count, false, true);
    const cat = this.cat.place;
    const above = cat.y + 0.16;
    this.spot.set(cat.x, above, cat.z);
    const where = this.stage.projectRoom(this.spot);
    hud.float(`-${lost.length}`, where);
  }

  // 판 위의 그 자리에 글자를 띄운다
  private floatOn(text: string, spot: Spot) {
    const where = this.pxOf(spot, 0.05);
    this.hud.float(text, where);
  }

  // 같은 소리가 되풀이되지 않게 빠르기를 조금 흔들어 낸다(±spread)
  private ring(key: SoundKey, spread: number) {
    const rate = 1 + (Math.random() * 2 - 1) * spread;
    this.sounds.play(key, rate);
  }

  private shake(power: number) {
    if (!REDUCED_MOTION) this.stage.bump(power);
  }

  private clear() {
    const now = performance.now(),
      elapsed = now - (this.startedAt ?? now);
    this.startedAt = null;
    // 이번 기록을 적기 전의 내 최고 — onClear 가 부르면 바뀐다
    this.bestBefore = this.host.best();
    this.recap = {
      seconds: recordSeconds(elapsed),
      scolds: this.round.scolds,
      flows: this.round.flows,
    };
    this.hud.frame.setClock(this.recap.seconds);
    this.host.onClear({ seconds: this.recap.seconds });
    this.sounds.play("win");
    this.spot.set(0, 0.2, 0);
    this.fx.shower(this.spot, 0.9);
    this.hud.shout("CLEAR!", 1600);
    this.wonFor = 0;
  }

  private end(seconds: number) {
    if (!this.isEndingShown && seconds > ENDING_AFTER) {
      this.isEndingShown = true;
      const note = tallyLine({ misses: this.recap.scolds }),
        title = recordText(this.recap.seconds),
        extra = recordLine(this.recap.seconds, this.bestBefore) ?? "";
      this.hud.frame.showEnding(note, title, 30, extra);
    }
    if (this.isFinished || seconds < ENDING_AFTER + ENDING_SECONDS) return;
    this.isFinished = true;
    this.host.onFinished();
  }
}
