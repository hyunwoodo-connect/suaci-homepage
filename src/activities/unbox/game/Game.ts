import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { ease } from "@/lib/avatar/motion";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { recordLine, recordText } from "@/lib/game-labels";

import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Cat, NOOKS } from "./cat";
import { toField, toWorld, TOP_Y } from "./field";
import { Goods } from "./goods";
import type { HeroAct } from "./hero";
import { Hero } from "./hero";
import { Hud } from "./hud";
import { Parcel } from "./parcel";
import type { Point } from "./path";
import { pointAt } from "./path";
import type { ProbeView } from "./probe";
import { openProbe } from "./probe";
import { Room } from "./room";
import type { Outcome } from "./round";
import { drag, isShortOfSticker, lift, press, startRound } from "./round";
import { Stage } from "./stage";
import { TapeArt } from "./tape";
import { GOAL } from "./tapes";
import { boxWord, OPENING, punchline, RING_TIP, RUSH_SLIP, slipWord, STICKER_SLIP } from "./words";

// 택배 왔다: 현관에 쌓인 택배 열 개를, 테이프를 따라 칼로 그어 뜯는다.
// 판정은 round 가 하고(상자 칸의 단위), 여기서는 손길을 상자 윗면의 자리로 옮겨 넘기고 무대의 것들에게 결과를 알린다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 몸짓이 한꺼번에 흐르지 않게(시계는 벽시계라 그대로 흐른다) */
const MAX_STEP = 0.05;
/** 손짓 시연: 긋는 시간(초) · 다 긋고 쉬는 시간(초) */
const DEMO_DRAW = 1.3,
  DEMO_REST = 0.7,
  DEMO_LAP = DEMO_DRAW + DEMO_REST;
/** 끝 연출: 물건을 앞에 두고 두 팔을 들고(SHOW_AT 초) 끝 화면이 뜨고, 그 뒤 SHOWN 초에 박스로 넘어간다 */
const SHOW_AT = 2.1,
  SHOWN_SECONDS = 2.4;
/** 깬 순간부터 이만큼(초)은 눌러도 넘어가지 않는다 — 마지막을 긋던 손이 다시 닿은 것은 넘기는 손짓이 아니다 */
const SKIP_FROM = 0.8;
/** 뜯고 꺼낸 것을 내밀어 보이는 동안(초) · 삐끗하고 손을 터는 동안(초) */
const CHEER_SECONDS = 1,
  OOPS_SECONDS = 0.55;
/** 빈 상자가 고양이 자리에 닿기까지(초) · 긋는 소리 사이(초) */
const FLING_SECONDS = 0.42,
  RIP_EVERY = 0.085;
/** 목표 없이 놀 때 문 옆에 늘 쌓여 있는 택배의 수 */
const ENDLESS_PILE = 4;
/** 대신 하는 손이 따라갈 길을 이만큼(상자 칸)마다 찍어 준다 */
const PROBE_EVERY = 6;

/** 무엇을 하는 중: 첫 손길 기다리기 · 뜯기 · 깨고 나서 */
type Phase = "ready" | "play" | "ending";

/** 택배 왔다 */
export class Game {
  private readonly stage: Stage;
  private readonly room = new Room();
  private readonly parcels = [new Parcel(), new Parcel(), new Parcel()];
  private readonly tapeArt = new TapeArt();
  private readonly goods = new Goods();
  private readonly cat = new Cat();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly sizer: ResizeObserver;
  private hero: Hero | null = null;
  private round = startRound(1);
  /** 지금 뜯는 상자(parcels 의 차례) */
  private live = 0;
  private phase: Phase = "ready";
  private phaseTime = 0;
  private isGoalOn = true;
  /** 처음 칼을 쥔 때(performance.now). 시계가 꺼져 있으면 null. 기록은 벽시계로 잰다 — 화면을 떠난 시간도 흐른다 */
  private startedAt: number | null = null;
  /** 누른 손가락이 마지막으로 있던 자리(상자 칸). 상자 윗면을 벗어난 손길이면 null */
  private lastAt: Point | null = null;
  private cheerFor = 0;
  private oopsFor = 0;
  private close = 0;
  private sinceRip = 0;
  private isEndingShown = false;
  /** "고리까지 가서 떼"를 이 판에 이미 말했나 — 한 번만 말한다 */
  private hasToldRing = false;
  private endNote = "";
  private endTitle = "";
  private endExtra = "";
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly knifeAt = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private closeProbe = () => {};

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const { scene } = this.stage,
      roots = this.parcels.map((parcel) => parcel.root);
    scene.add(this.room.root, this.tapeArt.root, this.goods.root, this.cat.root, ...roots);
    const parent = canvas.parentElement ?? document.body,
      { sounds } = this;
    this.hud = new Hud(parent, GOAL, sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => sounds.setMuted(isMuted),
    });
    // 긋는 동안 화면이 같이 밀리지 않게
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onUp);
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
  }

  /** 내 아바타를 받아 현관에 앉힌다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (key, scene) => this.goods.deliver(key, scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      this.hero = new Hero(actor);
      this.stage.scene.add(this.hero.root);
      this.fresh();
      this.resize();
      this.hud.frame.setClock(0);
      this.closeProbe = openProbe(() => this.view());
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("unbox", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 열 개를 처음부터 */
  playAgain() {
    this.isGoalOn = true;
    this.fresh();
    this.hud.frame.setClock(0);
    this.hud.frame.showTip(true);
  }

  /** 박스를 닫고 계속 논다: 목표도 시계도 없이 상자가 끝없이 온다 */
  keepPlaying() {
    this.isGoalOn = false;
    this.fresh();
    this.hud.frame.setClock(null);
    this.hud.frame.showTip(false);
    this.go("play");
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.closeProbe();
    const { canvas } = this;
    canvas.removeEventListener("pointerdown", this.onDown);
    canvas.removeEventListener("pointermove", this.onMove);
    canvas.removeEventListener("pointerup", this.onUp);
    canvas.removeEventListener("pointercancel", this.onUp);
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    for (const part of [this.room, this.tapeArt, this.goods, this.cat, ...this.parcels])
      part.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 새 판: 테이프가 놓이는 모양을 새로 뽑고 무대를 처음으로
  private fresh() {
    const pick = Math.random() * 0x7fffffff,
      seed = Math.floor(pick),
      // 목표 없이 계속 놀 때는 열 개를 뜯은 뒤의 상자부터 — 배우는 상자는 다시 나오지 않는다
      from = this.isGoalOn ? 0 : GOAL;
    this.round = startRound(seed, from);
    this.startedAt = null;
    this.lastAt = null;
    this.isEndingShown = false;
    this.hasToldRing = false;
    this.cheerFor = 0;
    this.oopsFor = 0;
    this.live = 0;
    this.parcels.forEach((parcel, index) => {
      parcel.place(false);
      parcel.root.visible = index === 0;
    });
    this.tapeArt.root.visible = true;
    this.tapeArt.lay(this.round.tape);
    this.goods.reset();
    this.cat.reset();
    this.hud.frame.clear();
    this.go("ready");
    this.greet();
  }

  // 첫 상자 앞의 한마디(목표를 세는 판만): 처음 칼을 쥘 때까지 떠 있다
  private greet() {
    this.hud.hush();
    if (this.phase !== "ready" || !this.isGoalOn || !this.hero) return;
    this.say(OPENING, true);
  }

  private go(phase: Phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  private resize() {
    this.stage.resize();
    const { clientWidth, clientHeight } = this.canvas;
    this.hud.stepAside(clientWidth > clientHeight);
    this.step(0);
    this.greet();
  }

  private readonly tick = (now: number) => {
    const elapsed = (now - this.last) / 1000,
      dt = Math.min(elapsed, MAX_STEP);
    this.last = now;
    this.step(dt);
    this.raf = requestAnimationFrame(this.tick);
  };

  // 한 프레임: 무대의 것들을 움직이고 그린다
  private step(dt: number) {
    const { round, hero, stage } = this;
    this.phaseTime += dt;
    this.cheerFor -= dt;
    this.oopsFor -= dt;
    this.sinceRip += dt;
    this.close *= 1 - ease(6, dt);
    if (this.phase === "ending") this.end();
    if (this.isGoalOn && this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    const opened = this.isGoalOn ? round.opened : round.opened - GOAL,
      waiting = this.isGoalOn ? GOAL - round.opened - 1 : ENDLESS_PILE,
      liveBox = this.parcels[this.live],
      tension = Math.max(this.close, round.haste);
    this.hud.setOpened(opened, this.isGoalOn);
    this.room.setWaiting(waiting);
    for (const parcel of this.parcels) parcel.update(dt);
    this.tapeArt.root.position.y = liveBox.root.position.y;
    this.tapeArt.update(dt, round.cut, round.haste);
    this.cat.update(dt);
    this.findKnife();
    if (hero) {
      hero.update({
        dt,
        act: this.actNow(),
        knife: this.knifeAt,
        isDown: round.knife !== null || this.isDemoDown(),
        tension,
      });
      this.goods.update(dt, hero.hands);
    }
    stage.update(dt, this.phase === "ending");
    stage.render();
  }

  // 사람의 몸짓: 칼을 쥐고 있으면 늘 긋는다 — 내밀어 보이기와 손 털기는 손을 뗀 동안만
  private actNow(): HeroAct {
    if (this.phase === "ending") return "flop";
    if (this.round.knife) return "cut";
    if (this.oopsFor > 0) return "oops";
    return this.cheerFor > 0 ? "cheer" : "cut";
  }

  // 칼의 자리(무대): 쥐고 있으면 칼, 아니면 뜯긴 데의 끝, 시작 전에는 시연하는 자리
  private findKnife() {
    const { round } = this,
      { line } = round.tape,
      along = this.phase === "ready" ? this.demoAlong() : round.cut,
      at = round.knife ?? pointAt(line, along),
      { x, z } = toWorld(at);
    this.knifeAt.set(x, TOP_Y, z);
  }

  private readonly onDown = (e: PointerEvent) => {
    if (this.phase === "ending") {
      this.skip();
      return;
    }
    const at = e.timeStamp / 1000;
    if (!this.hero || !press(this.round, e.pointerId, at)) return;
    this.lastAt = this.fieldAt(e);
    this.oopsFor = 0;
    this.cheerFor = 0;
    this.goods.release();
    if (this.canvas.hasPointerCapture?.(e.pointerId) === false)
      this.canvas.setPointerCapture(e.pointerId);
    if (this.phase === "ready") this.begin();
  };

  private readonly onMove = (e: PointerEvent) => {
    if (this.round.finger !== e.pointerId || this.phase !== "play") return;
    // 브라우저가 한 프레임에 묶어 준 움직임을 풀어서 본다 — 모서리를 돈 손의 길이 그대로 들어온다
    const packed = e.getCoalescedEvents?.() ?? [],
      moves = packed.length > 0 ? packed : [e];
    for (const move of moves) {
      const here = this.fieldAt(move),
        before = this.lastAt;
      this.lastAt = here;
      if (!here || !before) continue;
      // 손길이 온 때로 빠르기를 잰다 — 화면이 끊겨 늦게 받아도 손이 움직인 때 그대로다
      const at = move.timeStamp / 1000,
        dx = here.x - before.x,
        dy = here.y - before.y,
        out = drag(this.round, e.pointerId, dx, dy, at);
      this.react(out);
      if (out === "slip" || out === "open" || out === "clear") break;
    }
  };

  private readonly onUp = (e: PointerEvent) => {
    const { round } = this,
      { tape, cut } = round,
      isShort = round.knife !== null && isShortOfSticker(tape, cut),
      isHop = lift(round, e.pointerId);
    if (isHop) {
      this.sounds.play("hop");
      buzz(10);
      return;
    }
    if (!isShort || this.hasToldRing || this.phase !== "play") return;
    this.hasToldRing = true;
    this.say(RING_TIP);
  };

  // 손길이 가리키는 상자 윗면의 자리(상자 칸). 손가락이 간 만큼 칼이 가도록 화면이 아니라 윗면에서 잰다 —
  // 비스듬히 내려다봐도 보이는 테이프를 따라 그으면 칼이 테이프를 따라간다
  private fieldAt(e: PointerEvent): Point | null {
    const hit = this.stage.onTop(e.clientX, e.clientY);
    return hit ? toField(hit.x, hit.z) : null;
  }

  // 처음 칼을 쥐었다: 시계를 켠다
  private begin() {
    this.startedAt = performance.now();
    this.host.onRound();
    this.go("play");
    this.hud.frame.showTip(false);
    this.hud.hush();
  }

  // 판정의 결과에 무대가 답한다
  private react(out: Outcome) {
    const { round, sounds } = this;
    if (out === "close") this.close = 1;
    if ((out === "cut" || out === "close") && this.sinceRip > RIP_EVERY) {
      // 끝으로 갈수록 소리가 높아진다
      const pitch = 0.85 + (round.cut / round.tape.line.total) * 0.5;
      this.sinceRip = 0;
      sounds.play("rip", pitch);
    }
    if (out === "slip") {
      const said = { sticker: STICKER_SLIP, rush: RUSH_SLIP, edge: slipWord(round.slips) };
      this.oopsFor = OOPS_SECONDS;
      this.parcels[this.live].rattle();
      this.cat.startle();
      this.stage.bump(0.8);
      sounds.play("slip");
      buzz([30, 40, 30]);
      this.say(said[round.slipCause ?? "edge"]);
    }
    if (out === "open" || out === "clear") this.unpack(out === "clear" && this.isGoalOn);
  }

  // 상자 하나를 뜯었다: 빈 상자는 고양이에게 날아가고, 물건이 튀어나오고, 새 상자가 놓인다
  private unpack(isLast: boolean) {
    const { round, sounds } = this,
      slot = round.opened - 1,
      nook = NOOKS[slot % NOOKS.length],
      next = (this.live + 1) % this.parcels.length,
      word = this.isGoalOn ? boxWord(round.opened) : null;
    this.parcels[this.live].fling(nook);
    this.cat.moveTo(nook, FLING_SECONDS);
    this.goods.pop(slot);
    this.cheerFor = CHEER_SECONDS;
    this.live = next;
    this.parcels[next].place(true);
    this.parcels[next].root.visible = !isLast;
    this.tapeArt.root.visible = !isLast;
    this.tapeArt.lay(round.tape);
    // 같은 소리가 이어지니 상자마다 높이를 조금씩 바꾼다
    const openPitch = 0.9 + (slot % 5) * 0.06,
      meowPitch = 0.9 + (slot % 3) * 0.12,
      landsIn = FLING_SECONDS * 1000;
    sounds.play("open", openPitch);
    this.hud.frame.after(landsIn, () => sounds.play("meow", meowPitch));
    buzz(12);
    if (word) this.say(word);
    else this.hud.hush();
    if (isLast) this.finish();
  }

  // 사람 머리 위에 한마디
  private say(word: string, isStaying = false) {
    const { hero, canvas } = this;
    if (!hero) return;
    const at = this.stage.project(hero.headSpot),
      width = canvas.clientWidth,
      left = width * 0.3,
      right = width * 0.7,
      x = THREE.MathUtils.clamp(at.x, left, right),
      y = Math.max(96, at.y),
      maxWidth = width - 28;
    this.hud.say(word, { x, y, maxWidth }, isStaying);
  }

  // 깼다: 시계를 멈추고 알린다. 끝 화면에 쓸 글은 이때 정해 둔다(onClear 가 이번 기록을 적기 전에 내 최고를 읽는다)
  private finish() {
    const started = this.startedAt ?? performance.now(),
      elapsed = performance.now() - started,
      seconds = recordSeconds(elapsed),
      before = this.host.best();
    this.startedAt = null;
    this.go("ending");
    this.endNote = punchline(this.round.slips, this.round.slipsBy);
    this.endTitle = recordText(seconds);
    this.endExtra = recordLine(seconds, before) ?? "";
    this.hud.frame.setClock(seconds);
    this.hud.frame.after(CHEER_SECONDS * 600, () => this.goods.surround());
    this.sounds.play("win");
    buzz(80);
    this.host.onClear({ seconds });
  }

  // 끝 연출: 물건을 앞에 두고 두 팔을 들고 → 끝 화면 → 박스
  private end() {
    if (this.isEndingShown || this.phaseTime < SHOW_AT) return;
    this.isEndingShown = true;
    this.hud.hush();
    this.hud.frame.showEnding(this.endNote, this.endTitle, 46, this.endExtra);
    this.hud.frame.after(SHOWN_SECONDS * 1000, () => this.host.onFinished());
  }

  // 끝 연출을 눌러 넘긴다(끝 화면이 뜨기 전에만 — 끝 화면은 기록을 읽을 틈이라 그대로 둔다)
  private skip() {
    if (this.phaseTime < SKIP_FROM) return;
    this.phaseTime = Math.max(this.phaseTime, SHOW_AT);
  }

  // 시작 전의 손짓 시연: 사람이 첫 테이프 위로 칼을 처음부터 끝까지 가져가 보고, 잠깐 쉬고, 다시
  private demoAlong(): number {
    const { total } = this.round.tape.line,
      lap = this.phaseTime % DEMO_LAP,
      drawn = lap / DEMO_DRAW,
      ratio = Math.min(1, drawn),
      eased = ratio * ratio * (3 - 2 * ratio);
    return REDUCED_MOTION ? 0 : total * eased;
  }

  private isDemoDown(): boolean {
    return this.phase === "ready" && this.phaseTime % DEMO_LAP < DEMO_DRAW;
  }

  // 시험 창구가 읽어 가는 지금의 모습(읽기만 한다)
  private view(): ProbeView {
    const { round, stage } = this,
      { line, stickers, gentle } = round.tape,
      path: ProbeView["path"] = [];
    for (let along = 0; along <= line.total; along += PROBE_EVERY) {
      const spot = pointAt(line, along),
        { x, z } = toWorld(spot);
      this.spot.set(x, TOP_Y, z);
      const onScreen = stage.project(this.spot);
      path.push({ along, ...onScreen });
    }
    return {
      phase: this.phase,
      opened: round.opened,
      cut: round.cut,
      total: line.total,
      isHeld: round.knife !== null,
      slips: round.slips,
      stickers,
      gentle,
      path,
      knife: stage.project(this.knifeAt),
      handGap: this.hero?.gap ?? 0,
    };
  }
}

/* ─── 내부 ─────────────────────────── */

// 떨림(되는 기기만)
function buzz(pattern: number | number[]) {
  if (typeof navigator.vibrate === "function") navigator.vibrate(pattern);
}
