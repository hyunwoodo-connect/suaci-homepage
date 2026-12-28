import * as THREE from "three";

import type { GameHost } from "@/activities/game";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { recordLine, recordText } from "@/lib/game-labels";

import { PAYDAY_GOAL } from "../goal";
import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Controls } from "./controls";
import { farewell } from "./farewell";
import { Finale } from "./finale";
import { Sparks } from "./fx";
import { Hero } from "./hero";
import type { Tone } from "./hud";
import { Hud } from "./hud";
import { ItemsView } from "./items";
import { GOLD, MAGNET, NOTE } from "./palette";
import { quipFor } from "./quips";
import type { Round, RoundEvent } from "./round";
import {
  MAGNET_SECONDS,
  beginRound,
  keepGoing,
  startRound,
  stepRound,
  sweepBad,
  tempoLevel,
} from "./round";
import type { Kind } from "./rules";
import { BONUS_SECONDS, CATCH_Y, HERO_LIMIT } from "./rules";
import { Stage } from "./stage";
import { Vault } from "./vault";

// 게임의 진행: 받기 → 첫 손길(시계 시작, 떠 있던 동전이 들어간다) → 받고 피하기 → 백스무 개면 잔치, 그리고 카드값이 다 가져간다 → 끝 화면.
// 판정은 round, 그리기는 items·hero·vault·stage, 글자는 hud, 끝 장면은 finale 가 한다

/** 한 프레임은 길어도 이만큼(초) — 다른 탭에 다녀와도 떨어지던 것이 저금통을 건너뛰지 않게 */
const MAX_STEP = 0.05;
/** 손가락이 민 거리에 곱하는 값 — 엄지를 덜 움직여도 끝에서 끝까지 간다 */
const DRAG_GAIN = 1.3;
/** 키보드로 움직이는 빠르기(m/초) */
const KEY_SPEED = 5.2;
/** 시작 전에 손 그림을 따라 좌우로 오가는 폭(m)과 한 번 오가는 시간(초) */
const DEMO_SWAY = 0.42,
  DEMO_PERIOD = 1.8;
/** 이어 받을수록 오르는 음(반음) — 끝까지 오르면 위의 두 음을 오간다 */
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
/** 멈칫(초): 금화를 받았을 때·맞았을 때 */
const FREEZE_GOLD = 0.04,
  FREEZE_HIT = 0.075;
/** 빠르기가 이 단계 넘게 올랐다가 끊기면 알린다 */
const SLIP_FROM = 2;
/** 이만큼 이어 받을 때마다 알린다 */
const COMBO_SHOUT = 10;
/** 저금통 입구의 높이(m) — 반짝임이 튀는 자리 */
const MOUTH_Y = CATCH_Y + 0.05;
/** 보너스 띠가 떠 있는 시간(초) — 마지막 동전이 떨어질 때까지 */
const BONUS_SHOWN = BONUS_SECONDS + 0.6;

/** 월급 사수 */
export class Game {
  readonly stage: Stage;
  round: Round = newRound();
  private readonly vault = new Vault();
  private readonly items = new ItemsView();
  private readonly sparks = new Sparks();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly hud: Hud;
  private readonly controls: Controls;
  private readonly finale: Finale;
  private hero: Hero | null = null;
  /** 가고 싶은 가로 자리(m) */
  private wanted = 0;
  /** 시계를 켠 때 */
  private startedAt: number | null = null;
  private freeze = 0;
  private time = 0;
  /** 화면에 보인 빠르기 단계 */
  private tempo = 0;
  /** 이 판을 깨기 전에도 깬 적이 있나 — 그런 사람은 끝 장면을 눌러 넘길 수 있다 */
  private hasSeenEnding = false;
  private raf = 0;
  private last = 0;
  private stopped = false;
  private readonly sizer: ResizeObserver;
  private readonly gold = new THREE.Color(GOLD);
  private readonly mint = new THREE.Color(NOTE);
  private readonly blue = new THREE.Color(MAGNET);

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    this.stage.scene.add(this.vault.root, this.items.root, this.sparks.mesh);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, PAYDAY_GOAL.count, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.frame.setClock(0);
    this.finale = new Finale({
      items: this.items,
      hud: this.hud,
      sounds: this.sounds,
      stage: this.stage,
      say: (text, tone) => this.say(text, tone),
      onFinished: () => host.onFinished(),
    });
    this.controls = new Controls(canvas, {
      onTouch: () => this.touch(),
      onDrag: (px) => this.steer(this.wanted + px * this.stage.metersPerPixel * DRAG_GAIN),
      onAim: (px) => this.steer((px - canvas.clientWidth / 2) * this.stage.metersPerPixel),
    });
    this.sizer = new ResizeObserver(() => {
      this.stage.resize();
      this.hud.layout(canvas.clientWidth > canvas.clientHeight);
      if (this.hero) this.draw(0);
    });
    this.sizer.observe(canvas);
  }

  /** 저금통과 아바타를 받아 첫 화면을 세운다 */
  async open() {
    try {
      let piggy: THREE.Group | null = null;
      const actor = await fetchCast({
        bundle: BUNDLE,
        models: MODELS,
        locks: () => this.host.locks(),
        onProp: (_key, scene) => {
          piggy = scene;
        },
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      const hero = new Hero(actor);
      if (piggy) hero.piggy.adopt(piggy);
      this.hero = hero;
      this.stage.scene.add(hero.root, hero.piggy.root);
      this.restart();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("payday", err);
      if (!this.stopped) this.host.onFail();
    }
  }

  /** 한 번 더: 빈 저금통부터 */
  playAgain() {
    this.hud.clear();
    this.hud.setGoalShown(true);
    this.hud.frame.setClock(0);
    this.restart();
  }

  /** 박스를 닫고 계속 논다: 털린 저금통으로 목표 없이 */
  keepPlaying() {
    this.hud.clear();
    this.hud.setGoalShown(false);
    this.hud.frame.setClock(null);
    this.hud.setCount(0);
    this.finale.reset();
    this.items.reset();
    keepGoing(this.round);
    this.wanted = this.round.heroX;
  }

  /** 멈추고 만든 것을 모두 치운다 */
  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.controls.dispose();
    this.hud.dispose();
    this.sounds.dispose();
    this.hero?.dispose();
    this.items.dispose();
    this.sparks.dispose();
    this.vault.dispose();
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
    this.round = newRound();
    this.startedAt = null;
    this.wanted = 0;
    this.freeze = 0;
    this.finale.reset();
    this.items.reset();
    this.sparks.reset();
    this.hero?.jump(0);
    this.hero?.piggy.setFill(0);
    this.hud.setCount(0);
    this.hud.showGuide(true);
    this.hud.frame.showTip(true);
  }

  // 닿은 순간: 저금통이 움찔하고(닿자마자 화면이 답한다), 첫 손길이면 시계가 돈다
  private touch() {
    const { round } = this;
    if (this.finale.isOn) {
      // 처음 보는 사람은 끝까지 본다(이 게임의 농담이 거기 있다)
      if (this.hasSeenEnding) this.finale.skip();
      return;
    }
    this.hero?.piggy.gulp(0.45);
    if (round.mode !== "wait") return;
    this.wanted = round.heroX;
    beginRound(round);
    this.hud.showGuide(false);
    this.startedAt = performance.now();
    this.host.onRound();
  }

  private steer(x: number) {
    if (this.round.mode !== "play") return;
    const inField = Math.min(HERO_LIMIT, x);
    this.wanted = Math.max(-HERO_LIMIT, inField);
  }

  private update(dt: number) {
    const { round } = this;
    this.time += dt;
    if (round.mode === "wait") {
      const phase = (this.time * Math.PI * 2) / DEMO_PERIOD,
        sway = Math.sin(phase) * DEMO_SWAY;
      this.wanted = REDUCED_MOTION ? 0 : sway;
    } else {
      const pushed = this.wanted + this.controls.push * KEY_SPEED * dt;
      this.steer(pushed);
    }
    this.freeze = this.freeze > dt ? this.freeze - dt : 0;
    const step = this.freeze > 0 ? 0 : dt;
    const events = stepRound(round, this.wanted, step);
    for (const event of events) this.react(event);
    this.showTempo();
    if (this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      this.hud.frame.setClock(seconds);
    }
    this.finale.update(dt, round.heroX);
    this.hud.frame.showTip(round.mode === "wait" || (round.goal !== null && round.time < 3.5));
  }

  private draw(dt: number) {
    const { hero, round, stage } = this;
    if (!hero) return;
    const still = this.freeze > 0 ? 0 : dt;
    hero.update({
      dt: still,
      x: round.heroX,
      isDazed: round.daze > 0,
      isCheering: this.finale.isCheering,
      flip: this.finale.flip,
      shake: this.finale.shake,
      laugh: this.finale.laugh,
    });
    const filled = round.goal === null ? 0 : round.count / round.goal;
    if (round.mode !== "done" && round.goal !== null) hero.piggy.setFill(filled);
    if (this.finale.isDrained) hero.piggy.setFill(0);
    this.items.update(round, round.heroX, still);
    this.sparks.update(dt);
    // 문은 보너스 타임과 잔치 때만 금빛이다 — 털리는 순간 도로 식는다
    const isGolden = this.finale.isOn ? this.finale.isCheering : round.isBonus;
    this.vault.update(isGolden, dt);
    stage.update(dt);
    stage.render();
  }

  private react(event: RoundEvent) {
    const { hud, items, round, sounds } = this;
    if (event.type === "catch") this.caught(event.kind, event.x, event.combo);
    if (event.type === "hit") this.struck(event.kind, event.x, event.lost);
    // 맞아서 휘청이는 중에 스친 것까지 말하면 말풍선이 겹친다
    if (event.type === "graze" && round.daze <= 0) {
      this.playVaried("whoosh");
      this.say("휴", "good");
    }
    if (event.type === "floor") items.land(event.kind, event.x);
    if (event.type === "gift") this.say("금화 온다", "good");
    if (event.type === "magnetOff") hud.hideBanner();
    if (event.type === "bonusOn") {
      sounds.play("bonus");
      hud.showBanner("상여금 떴다", BONUS_SHOWN);
    }
    if (event.type === "bonusOff" && round.magnet <= 0) hud.hideBanner();
    if (event.type === "clear") this.clear();
  }

  // 빠르기 눈금을 맞춘다. 꽤 빨라졌다가 끊기면(맞아서가 아니라 놓쳐서) 왜 느려졌는지 말해 준다
  private showTempo() {
    const { hud, round } = this;
    const level = round.mode === "play" ? tempoLevel(round.combo) : 0,
      before = this.tempo;
    this.tempo = level;
    hud.setTempo(level);
    if (level > 0 || before < SLIP_FROM || round.mode !== "play" || round.daze > 0) return;
    this.sounds.play("whoosh", 0.6);
    this.say("놓쳤다", "bad");
  }

  private caught(kind: Kind, x: number, combo: number) {
    const { hero, hud, round, sounds, sparks, stage } = this;
    const mouth = MOUTH_Y;
    hud.setCount(round.count, "up");
    const step =
        SCALE[Math.min(combo, SCALE.length) - 1] + (combo > SCALE.length ? (combo % 2) * 2 : 0),
      note = 2 ** (step / 12) * 0.84;
    if (kind === "coin") {
      sounds.play("coin", note);
      hero?.bear(0.55);
      sparks.burst(x, mouth, 4, this.gold);
    }
    if (kind === "gold") {
      this.playVaried("gold");
      sounds.play("coin", note);
      hero?.bear(1.5);
      sparks.burst(x, mouth, 16, this.gold, 1.7);
      this.say("+5", "good");
      this.hold(FREEZE_GOLD);
      if (!REDUCED_MOTION) stage.zoom(1);
      buzz(12);
    }
    if (kind === "note") {
      this.playVaried("note");
      sounds.play("coin", note);
      hero?.bear(0.8);
      sparks.burst(x, mouth, 8, this.mint, 1.2);
      this.say("+3", "good");
    }
    if (kind === "magnet") {
      sounds.play("magnet");
      hero?.bear(1);
      sparks.burst(x, mouth, 12, this.blue, 1.4);
      hud.showBanner("돈이 붙는다", MAGNET_SECONDS);
    }
    if (combo % COMBO_SHOUT === 0 && kind === "coin") this.say(`${combo} 연속`, "good");
  }

  private struck(kind: Kind, x: number, lost: number) {
    const { hero, hud, items, round, stage } = this;
    this.playVaried("hit");
    this.playVaried("oink");
    hero?.flinch();
    items.slap(kind, x);
    const nth = round.hits - 1,
      quip = quipFor(kind, nth);
    // 잃을 동전이 없으면 말만 한다
    const line = lost > 0 ? `${quip} −${lost}` : quip,
      change = lost > 0 ? "down" : "none";
    this.say(line, "bad");
    hud.setCount(round.count, change);
    this.hold(FREEZE_HIT);
    if (!REDUCED_MOTION) stage.bump(1);
    buzz(45);
  }

  private clear() {
    const { hud, round, sounds, sparks } = this;
    const now = performance.now(),
      elapsed = now - (this.startedAt ?? now);
    this.startedAt = null;
    const seconds = recordSeconds(elapsed);
    hud.frame.setClock(seconds);
    hud.hideBanner();
    // 이번 기록을 적기(onClear) 전에 읽어야 '전의 최고'다
    const before = this.host.best();
    this.hasSeenEnding = before !== undefined;
    this.host.onClear({ seconds });
    this.sweep();
    sounds.play("win");
    sparks.burst(round.heroX, MOUTH_Y, 40, this.gold, 2.4);
    if (!REDUCED_MOTION) this.stage.zoom(1);
    buzz(60);
    const note = farewell({ hits: round.hits, best: round.best }),
      title = recordText(seconds),
      extra = recordLine(seconds, before) ?? "";
    this.finale.start(round.count, { note, title, extra });
  }

  // 깬 순간 공중에 남은 고지서·카드·봉투는 바람에 쓸리듯 옆으로 날아가 사라진다(잔치 위에 멈춰 떠 있지 않게)
  private sweep() {
    for (const item of sweepBad(this.round)) {
      const side = item.x >= this.round.heroX ? 1 : -1,
        speed = { x: side * (3 + Math.random() * 2), y: 3.5 };
      this.items.toss(item.kind, { x: item.x, y: item.y }, speed, {
        life: 0.7,
        size: 1,
        spin: side * 7,
      });
    }
  }

  // 받는 사람의 머리 위에 짧은 말을 띄운다
  private say(text: string, tone: Tone) {
    const top = this.hero?.top ?? CATCH_Y;
    const above = top + 0.12;
    const at = this.stage.project(this.round.heroX, above);
    this.hud.say(text, at.x, at.y, tone);
  }

  // 같은 소리가 되풀이되지 않게 높이를 조금씩 흔든다
  private playVaried(key: "whoosh" | "gold" | "note" | "hit" | "oink") {
    const pitch = 0.93 + Math.random() * 0.17;
    this.sounds.play(key, pitch);
  }

  private hold(seconds: number) {
    if (!REDUCED_MOTION) this.freeze = Math.max(this.freeze, seconds);
  }
}

/* ─── 내부 ─────────────────────────── */

// 판마다 다른 길
function newRound(): Round {
  const dice = Math.random() * 0xffffffff,
    seed = Math.floor(dice);
  return startRound(PAYDAY_GOAL.count, seed);
}

// 되는 기기에서만 짧게 떤다
function buzz(ms: number) {
  try {
    navigator.vibrate?.(ms);
  } catch {}
}
