import * as THREE from "three";

import type { GameHost, RunningGame } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { isForButton, isOnTop } from "@/lib/game-kit/input";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Closet } from "./closet";
import { Hero, LET_GO, RESTED, slideShare } from "./hero";
import type { Demo } from "./hud";
import { Hud } from "./hud";
import { Things, Tower } from "./props";
import { recapNote, restLine } from "./recap";
import type { Round, RoundEvent } from "./rules";
import {
  begin,
  bumpsOf,
  FALL,
  keepGoing,
  lightAt,
  mixUp,
  newRound,
  REFOLD,
  stepRound,
  stowWait,
  strollX,
  TRIPS,
} from "./rules";
import { Stage } from "./stage";

// 빨래 끝: 판(rules)을 돌리고, 그 결과를 무대·탑·아바타·표시에 옮긴다

/** 손가락을 가만히 대고 있을 때의 걸음(0..1) — 위로 밀면 1 까지 빨라지고 아래로 당기면 선다 */
const CRUISE = 0.6;
/** 한 프레임이 이보다 길면 잘라 계산한다(초) — 탭을 다녀와도 탑이 순식간에 넘어가지 않게 */
const MAX_STEP = 0.05;
/** 손가락을 이만큼 옮기면 끝까지 민 것이다(px) */
const REACH = 64;
/** 깬 뒤(초): 누운 뒤 누워 쉬는 모습과 끝 한 줄을 가리지 않고 보여 주는 시간, 옷장 문이 닫히는 때.
 * 누르면 넘어간다 — 깬 적이 있는 사람은 SKIP_AFTER 뒤부터, 처음 깬 사람은 누운 뒤부터 */
const REST_HOLD = 3.7,
  SKIP_AFTER = 0.8,
  DOOR_SHUT = [0.5, 1.1] as const;
/** 넘어가기 직전의 삐걱 소리: 기욺이 한계의 60% 를 넘으면 이 간격(초)으로, 기울수록 잦고 높게 */
const CREAK = { every: 0.46, quicker: 0.22, low: 0.75, rise: 0.7 } as const;
/** 걸린 것에 따라 외치는 말: 걸렸을 때 · 살살 지나갔을 때 */
const CRY = { toy: "앗, 오리!", cat: "야옹이 비켜!", stroll: "지나가던 야옹이!" } as const,
  HUSH = { toy: "오리 조심", cat: "살금살금…", stroll: "살금살금…" } as const;
/** 엎었을 때의 말: 걸려서(또는 어두워서) 엎었으면 그 까닭을, 그냥 놓쳤으면 돌아가며 한마디 */
const TRIPPED = { toy: "오리…", cat: "고양이…", stroll: "고양이…", dark: "안 보여…" } as const,
  SIGH = ["아…", "와르르…", "또 개야 해…", "내 칼각…"] as const;
/** 첫 탑: 탑이 이만큼 기울면 손 시연이 반대로 미는 그림으로 바뀐다(rad) */
const DEMO_LEAN = 0.15;
/** 복도의 불이 바뀌는 빠르기(1/s): 깜빡일 때 · 움직임 줄이기에서 한 번에 바뀔 때 */
const LIGHT_EASE = { blink: 16, calm: 5 } as const;
/** 첫 방해물이 이만큼 앞에 오면(m) 아래로 당기는 손 시연을 보인다 */
const SLOW_DEMO = 2.6;
/** 마지막 탑: 문이 닫혀 가는 동안 카메라가 옷장이 보이는 자리로 물러나는 빠르기(1/s) */
const WATCH_EASE = 2.4;

// 카메라가 새 자리로 옮겨 가는 몫(0..1). 움직임 줄이기: 미끄러지지 않고 한 번에 그 자리로 간다(컷)
function camEase(step: number): number {
  if (REDUCED_MOTION) return 1;
  return Math.min(1, step);
}

/** 게임 하나 */
export class Game implements RunningGame {
  private readonly stage: Stage;
  private readonly hud: Hud;
  private readonly tower = new Tower();
  private readonly things = new Things();
  private readonly closet = new Closet();
  private readonly slot = new THREE.Vector3();
  private readonly sizer: ResizeObserver;
  private hero: Hero | null = null;
  /** 받은 아바타 — 나갈 때 그 자원을 치운다 */
  private cast: { dispose(): void } | null = null;
  private round: Round = newRound();
  private raf = 0;
  private last = 0;
  private stopped = false;
  /** 손: 누른 자리(px)와 지금 미는 정도. 키보드는 따로 센다 */
  private anchor: number | null = null;
  private finger: number | null = null;
  private drag = 0;
  private top: number | null = null;
  private gas = 0;
  private keyGas: number | null = null;
  private keys = 0;
  private startedAt: number | null = null;
  private isGoalOn = true;
  private stumble = 0;
  private stumbleSide = 0;
  private pan = 0;
  private readonly sounds = new Sounds(SOUNDS);
  private isDoorShut = false;
  private laid = 0;
  private cheer = 0;
  private isEndingShown = false;
  private isFinished = false;
  private ending: { line: string; title: string; extra: string; isFirst: boolean } | null = null;
  /** 첫 탑에서 위로 밀어 빨리 걸어 봤는가(손 시연을 거둔다) */
  private hasSped = false;
  private light = 1;
  private rest = 0;
  private door = 1;
  private watch = 0;
  private creakIn = 0;
  private isRustled = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.stage.scene.add(this.tower.root, this.things.root, this.closet.root);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.frame.setClock(0);
    canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
    window.addEventListener("blur", this.dropKeys);
    this.sizer = new ResizeObserver(() => this.stage.resize());
    this.sizer.observe(canvas);
    // 개발 빌드에서만: 자동으로 해 보는 도구가 판을 읽는다
    if (process.env.NODE_ENV !== "production")
      Object.assign(window, {
        __laundry: () => ({ ...this.round }),
        __laundryJump: (patch: Partial<Round>) => Object.assign(this.round, patch),
      });
  }

  /** 아바타를 받아 첫 화면을 세운다 */
  async open() {
    try {
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (_key, scene) => this.things.wearCats(scene),
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      this.cast = actor;
      this.hero = new Hero(actor);
      this.stage.scene.add(actor.root);
      this.restart();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("laundry", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  playAgain() {
    this.hud.clear();
    this.isGoalOn = true;
    this.hud.frame.setClock(0);
    this.restart();
  }

  keepPlaying() {
    this.hud.clear();
    this.isGoalOn = false;
    this.hud.frame.setClock(null);
    this.hud.setTrip(null);
    this.dropKeys();
    this.resetScene();
    keepGoing(this.round);
    this.layTrip(true);
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("pointercancel", this.onUp);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
    window.removeEventListener("blur", this.dropKeys);
    this.sounds.dispose();
    this.cast?.dispose();
    this.hud.frame.dispose();
    this.tower.dispose();
    this.things.dispose();
    this.closet.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private restart() {
    const mirror = Math.random() < 0.5 ? -1 : 1,
      shift = Math.random() * 0.9 - 0.45;
    const mix = mixUp(Math.random);
    this.round = newRound(mirror, shift, mix);
    this.startedAt = null;
    this.dropKeys();
    this.resetScene();
    this.hud.setTrip(0);
    // 시작 글은 손 시연의 한 줄 하나뿐이다(틀의 안내 한 줄은 겹치므로 감춘다)
    this.hud.frame.showTip(false);
    this.layTrip(true);
  }

  private resetScene() {
    this.pan = 0;
    this.cheer = 0;
    this.isDoorShut = false;
    this.stumble = 0;
    this.isEndingShown = false;
    this.isFinished = false;
    this.ending = null;
    this.hasSped = false;
    this.light = 1;
    this.rest = 0;
    this.door = 1;
    this.watch = 0;
    this.creakIn = 0;
  }

  // 이번 탑을 든다: 바구니에 담고 길에 놓인 것을 놓는다. isFresh: 선반을 비운다
  private layTrip(isFresh = false) {
    this.tower.take(this.round.trip, isFresh);
    this.laid = this.round.trip;
    this.pan = 0;
    const bumps = bumpsOf(this.round);
    this.things.lay(bumps);
  }

  // 걷는 빠르기(0..1): 손을 떼면 선다
  private get drive(): number {
    if (this.keyGas !== null) return this.keyGas;
    if (this.anchor !== null) return this.gas;
    return this.keys !== 0 ? CRUISE : 0;
  }

  private get push(): number {
    const sum = this.drag + this.keys;
    return THREE.MathUtils.clamp(sum, -1, 1);
  }

  private readonly onDown = (e: PointerEvent) => {
    // 첫 손가락만 센다(둘째 손가락이 닿아도 기준점이 바뀌지 않는다)
    if (!isOnTop(this.canvas) || this.finger !== null) return;
    if (this.round.phase === "done") this.skip();
    this.finger = e.pointerId;
    this.anchor = e.clientX;
    this.top = e.clientY;
    this.drag = 0;
    this.gas = CRUISE;
    this.touch();
  };

  private readonly onMove = (e: PointerEvent) => {
    if (this.anchor === null || e.pointerId !== this.finger) return;
    const moved = (e.clientX - this.anchor) / REACH;
    this.drag = THREE.MathUtils.clamp(moved, -1, 1);
    // 위로 밀면 빨리 걷고, 아래로 당기면 선다
    const from = this.top ?? e.clientY,
      lifted = (from - e.clientY) / REACH,
      room = lifted > 0 ? 1 - CRUISE : CRUISE,
      gas = CRUISE + lifted * room;
    this.gas = THREE.MathUtils.clamp(gas, 0, 1);
    // 끝까지 민 뒤 더 가면 누른 자리가 따라온다 — 되돌릴 때 바로 먹게
    if (Math.abs(moved) > 1) this.anchor = e.clientX - Math.sign(moved) * REACH;
  };

  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.finger) return;
    this.finger = null;
    this.anchor = null;
    this.drag = 0;
  };

  // 창을 떠나면 keyup 이 오지 않는다 — 누른 채 남은 키가 손가락 조작을 막지 않게 놓는다
  private readonly dropKeys = () => {
    this.keys = 0;
    this.keyGas = null;
  };

  private readonly onKey = (e: KeyboardEvent) => {
    const isUp = e.type === "keyup";
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      // 떼는 것은 어디서 떼든 받는다(단추 위에서 떼도 붙들리지 않게)
      if (isUp) {
        this.keyGas = null;
        return;
      }
      if (!isOnTop(this.canvas) || isForButton(e)) return;
      e.preventDefault();
      this.keyGas = e.key === "ArrowUp" ? 1 : 0;
      this.touch();
      return;
    }
    const side = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (side === 0) return;
    if (isUp) {
      if (this.keys === side) this.keys = 0;
      return;
    }
    if (!isOnTop(this.canvas) || isForButton(e)) return;
    e.preventDefault();
    this.keys = side;
    this.touch();
  };

  // 첫 손길: 시계를 켠다
  private touch() {
    if (this.round.phase !== "ready") return;
    begin(this.round);
    this.hud.frame.showTip(false);
    if (!this.isGoalOn) return;
    this.startedAt = performance.now();
    this.host.onRound();
  }

  private readonly tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    let left = Math.min(0.25, elapsed);
    while (left > 0) {
      const dt = Math.min(MAX_STEP, left);
      left -= dt;
      const events = stepRound(this.round, dt, this.push, this.drive);
      for (const event of events) this.react(event);
    }
    const dt = Math.min(0.1, elapsed);
    this.draw(dt);
  };

  private react(event: RoundEvent) {
    const { round, hud } = this;
    if (event.type === "bump") {
      this.stumble = 1;
      this.stumbleSide = -event.side;
      this.things.hit(event, round.dist);
      hud.shout(CRY[event.kind], 800);
      const voice = event.kind === "toy" ? "oops" : "meow";
      const pitch1 = this.pitch();
      this.sounds.play(voice, pitch1);
    }
    if (event.type === "dodge") {
      // 달려서 지나칠 때 길 가운데 앉은 고양이는 펄쩍 비킨다(어슬렁 비켜서는 다리에 닿는다)
      const isSoft = !(event.isQuick && event.kind === "cat");
      this.things.hit(event, round.dist, isSoft);
      const quick = event.kind === "stroll" ? "휙! 고양이 뒤로" : "휙! 칼각 통과",
        hush = event.isQuick ? quick : HUSH[event.kind];
      hud.shout(hush, 700);
      const swish = event.isQuick ? 1.25 : 0.85;
      this.sounds.play("whoosh", swish);
    }
    if (event.type === "rug") {
      this.stage.rugGlow.material.opacity = REDUCED_MOTION ? 0.5 : 1;
      hud.shout("러그까지 왔다", 900);
      const pitch2 = this.pitch();
      this.sounds.play("chime", pitch2);
    }
    if (event.type === "spill") {
      this.tower.scatter(round.lean);
      this.things.shoo(round.dist);
      this.isRustled = false;
      const nth = (round.spills - 1) % SIGH.length,
        said = event.cause ? TRIPPED[event.cause] : SIGH[nth];
      hud.shout(said, 1100);
      const pitch3 = this.pitch();
      this.sounds.play("spill", pitch3);
    }
    if (event.type === "refolded") {
      const bumps = bumpsOf(round);
      this.things.lay(bumps, round.dist);
    }
    if (event.type === "door") {
      hud.shout("옷장 문이 닫힌다!", 1300);
      this.sounds.play("creak", 0.55);
    }
    if (event.type === "arrive") {
      const made = event.isClean ? "칼각 그대로!" : "넣었다!",
        cheer = event.isLate ? "문 좀 열어 줘…" : made,
        shown = event.isLate ? 1700 : 900;
      hud.shout(cheer, shown);
      const tone = 0.9 + event.trip * 0.06;
      this.sounds.play("shelf", tone);
    }
    if (event.type === "next")
      hud.cut(() => {
        this.layTrip();
        hud.setTrip(round.trip);
      });
    if (event.type === "clear") this.finish();
  }

  // 깬 순간: 기록을 알린다
  private finish() {
    if (!this.isGoalOn) {
      // 목표 없이 노는 중에는 마지막 탑을 끝없이 다시 든다
      keepGoing(this.round);
      this.hud.cut(() => this.layTrip(true));
      return;
    }
    const started = this.startedAt ?? performance.now(),
      elapsed = performance.now() - started,
      seconds = recordSeconds(elapsed);
    this.startedAt = null;
    this.hud.frame.setClock(seconds);
    const before = this.host.best();
    const note = recapNote(this.round),
      line = restLine(this.round),
      title = recordText(seconds),
      extra = recordLine(seconds, before) ?? "";
    this.host.onClear({ seconds, note });
    this.ending = { line, title, extra, isFirst: before === undefined };
    this.sounds.play("win");
  }

  private draw(dt: number) {
    const { round, stage, hud, tower, hero } = this;
    if (!hero) return;
    if (this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      hud.frame.setClock(seconds);
    }
    const calmer = this.stumble - dt * 2.6;
    this.stumble = Math.max(0, calmer);
    const glow = stage.rugGlow.material;
    const dimmer = glow.opacity - dt * 1.4;
    glow.opacity = Math.max(0, dimmer);
    const isHolding = (this.anchor !== null || this.keys !== 0) && round.phase !== "done",
      shownPush = isHolding ? this.push : null;
    hud.setPush(shownPush, this.drive);
    const { phase, since, lean, dist, pace, zest } = round;
    // 손 시연: 손을 대기 전부터 무엇을 할지 그림으로 보인다(꾹 대고, 기울면 반대로). 첫 탑이 기울기 시작하면 기운 반대쪽을 가리키고,
    // 밀어 본 뒤에는 위로 밀어 보라고 한다
    const isReady = phase === "ready" && this.isGoalOn,
      isFirst = round.trip === 0 && phase === "walk" && this.isGoalOn,
      isWaiting = isFirst && !round.hasPushed,
      pushSide: Demo = lean > 0 ? "left" : "right",
      firstMove: Demo = Math.abs(lean) > DEMO_LEAN ? pushSide : "hold";
    if (isFirst && round.hasPushed && this.drive > 0.9) this.hasSped = true;
    // 첫 방해물 앞에서 한 번: 아래로 당겨 살살 지나가는 손을 보인다
    const ahead = bumpsOf(round)[0],
      gap = ahead ? ahead.at - dist : 0,
      isNearFirst = round.trip === 1 && round.passed === 0 && gap > 0 && gap < SLOW_DEMO,
      slowDown: Demo | null = isNearFirst && phase === "walk" && this.isGoalOn ? "down" : null,
      speedUp: Demo | null = isFirst && !this.hasSped ? "up" : slowDown,
      taught = isWaiting ? firstMove : speedUp,
      demo = isReady ? "hold" : taught;
    hud.showDemo(demo);
    // 불이 나가는 탑: 복도의 불이 깜빡 나간다 — 길에 놓인 것은 반짝임으로 보인다
    // 움직임 줄이기: 깜빡이지 않고 한 번에 천천히 어두워지고 한 번에 밝아진다
    const lit = lightAt(round, REDUCED_MOTION),
      bright = phase === "walk" || phase === "spill" ? lit : 1,
      lightRate = REDUCED_MOTION ? LIGHT_EASE.calm : LIGHT_EASE.blink,
      lightStep = dt * lightRate,
      lightEase = Math.min(1, lightStep);
    this.light += (bright - this.light) * lightEase;
    stage.dim(this.light);
    const isAtCloset = phase === "stow" || phase === "done",
      panTo = isAtCloset ? 1 : 0,
      panStep = dt * 6,
      panEase = camEase(panStep);
    this.pan += (panTo - this.pan) * panEase;
    const shelfY = tower.slot(round.trip, this.slot).y;
    // 문이 닫힌 뒤에 닿았으면 문이 다시 열릴 때까지 바구니를 든 채 기다린다
    const wait = stowWait(round),
      waited = since - wait,
      stowed = Math.max(0, waited),
      acted = phase === "stow" ? stowed : since;
    hero.update({
      dt,
      dist,
      pace,
      lean,
      phase,
      since: phase === "done" ? this.cheer : acted,
      stumble: this.stumble,
      stumbleSide: this.stumbleSide,
      zest,
      shelfY,
    });
    // 다 넣고 손을 뗀 뒤에는 바구니가 그 자리 바닥에 내려앉아 있다
    if (phase === "done" && this.cheer >= LET_GO) tower.settle(dt);
    else tower.hang(hero.left, hero.right);
    const tilt = Math.abs(lean) / FALL,
      over = (tilt - 0.6) / 0.4,
      alarm = Math.max(0, over);
    if (phase === "spill") {
      tower.fly(dt);
      const refold = (since - 0.6) / (REFOLD - 0.95);
      if (refold > 0) tower.gather(refold);
      if (refold > 0 && !this.isRustled) {
        this.isRustled = true;
        const pitch4 = this.pitch();
        this.sounds.play("rustle", pitch4);
      }
    } else if (phase === "stow") {
      const share = slideShare(stowed);
      tower.stow(share);
    } else if (phase !== "done" && this.laid === round.trip) {
      // 움직임 줄이기: 넘어가기 직전에도 탑이 떨지 않는다
      const shiver = REDUCED_MOTION ? 0 : alarm;
      tower.carry(lean, round.time, shiver);
    }
    const creaky = phase === "walk" ? alarm : 0;
    this.creak(dt, creaky);
    this.swingDoor(dt);
    // 다 넣은 뒤에는 길의 장난감을 치운다(쉬는 장면에서 다리 사이로 비치지 않게)
    this.things.root.visible = phase !== "done";
    const catX = strollX(round);
    this.things.update(dt, round.time, catX);
    const dark = 1 - this.light;
    const glintTime = REDUCED_MOTION ? 0 : round.time;
    this.things.glint(dark, glintTime);
    const jolt = REDUCED_MOTION ? 0 : this.stumble * this.stumbleSide * 0.05;
    // 다 넣은 뒤에는 아바타를 화면 가운데로 잡고, 누우면 위에서 내려다본다
    const restTo = phase === "done" ? 1 : 0,
      restStep = dt * 3.2,
      restEase = camEase(restStep);
    this.rest += (restTo - this.rest) * restEase;
    // 마지막 탑: 문이 닫혀 가는 동안에는 옷장과 문짝이 보이는 자리에서 본다
    const isWatching = round.trip === TRIPS - 1 && phase === "walk" && round.door < 1,
      watchTo = isWatching ? 1 : 0,
      watchStep = dt * WATCH_EASE,
      watchEase = camEase(watchStep);
    this.watch += (watchTo - this.watch) * watchEase;
    const heroX = hero.root.position.x;
    stage.follow(dist, jolt, this.pan, {
      rest: this.rest,
      heroX,
      watch: this.watch,
      flat: hero.flat,
      down: hero.down,
    });
    stage.render();
    if (phase === "done") this.end(dt);
  }

  // 같은 소리가 이어져도 지루하지 않게 음높이를 조금씩 바꾼다
  private pitch(): number {
    return 0.92 + Math.random() * 0.2;
  }

  // 넘어가기 직전(alarm 0..1)에는 바구니가 삐걱거린다: 기울수록 잦고 높게
  private creak(dt: number, alarm: number) {
    if (alarm <= 0) {
      this.creakIn = 0;
      return;
    }
    this.creakIn -= dt;
    if (this.creakIn > 0) return;
    this.creakIn = CREAK.every - alarm * CREAK.quicker;
    const wobble = Math.random() * 0.08,
      rate = CREAK.low + alarm * CREAK.rise + wobble;
    this.sounds.play("creak", rate);
  }

  // 옷장 문: 마지막 탑에서는 판정대로 닫혀 가고(늦으면 다시 열린다), 다 넣은 뒤에는 쿵 닫힌다
  private swingDoor(dt: number) {
    const { round, hud } = this;
    const { phase } = round;
    const isLast = round.trip === TRIPS - 1 && phase !== "done",
      shut = THREE.MathUtils.smoothstep(this.cheer, DOOR_SHUT[0], DOOR_SHUT[1]),
      ended = 1 - shut,
      wanted = isLast ? round.door : ended,
      step = dt * 12,
      ease = Math.min(1, step);
    const before = this.door;
    this.door += (wanted - this.door) * ease;
    this.closet.swing(this.door);
    const isClosing = isLast && phase === "walk" && round.door < 1,
      shown = isClosing ? round.door : null;
    hud.setDoor(shown);
    const isShutNow = this.door < 0.04 && before >= 0.04;
    if (isShutNow && phase !== "done") {
      this.sounds.play("door");
      hud.shout("문이 닫혔다…", 1200);
    }
    if (shut >= 1 && !this.isDoorShut) {
      this.isDoorShut = true;
      this.sounds.play("door");
    }
  }

  // 끝 연출 넘기기: 누르면 바로 틀에 넘긴다(처음 깬 판은 눕는 것까지는 본다)
  private skip() {
    if (!this.ending || this.isFinished) return;
    const from = this.ending.isFirst ? RESTED + 0.4 : SKIP_AFTER;
    if (this.cheer < from) return;
    const over = RESTED + REST_HOLD;
    this.cheer = Math.max(this.cheer, over);
  }

  // 깬 뒤: 바구니를 내려놓고 빈손 기지개 → 벌렁 누워 쉼(웃긴 한 줄과 기록, 화면을 덮지 않는다) → 틀에 넘긴다
  private end(dt: number) {
    this.cheer += dt;
    if (!this.isEndingShown && this.cheer > RESTED && this.ending) {
      this.isEndingShown = true;
      const { line, title, extra } = this.ending;
      this.hud.showRest(line, title, extra);
    }
    if (this.isFinished || !this.ending || this.cheer < RESTED + REST_HOLD) return;
    this.isFinished = true;
    this.host.onFinished();
  }
}
