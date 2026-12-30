import * as THREE from "three";

import type { GameHost, RunningGame } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";
import type { Actor } from "@/lib/game-kit/actor";
import { fetchCast } from "@/lib/game-kit/fetch";
import { recordSeconds } from "@/lib/game-kit/frame";
import { isForButton, isOnTop } from "@/lib/game-kit/input";
import { Sounds } from "@/lib/game-kit/sound";
import { say, tallyLine } from "@/lib/game-words";

import { BUNDLE, MODELS, SOUNDS } from "./assets";
import { Hero } from "./hero";
import type { HeroFrame } from "./hero";
import { Hud } from "./hud";
import { Pot } from "./pot";
import { Dial, Table } from "./props";
import type { Round, RoundEvent, Step, TwistKind } from "./rules";
import { addedOf, bandOf, begin, doneOf, keepGoing, newRound, stepRound, WARN } from "./rules";
import { Stage } from "./stage";

// 화면에 나가는 말
const SLURP_TEXT = say({ ko: "후루룩!", en: "Slurp!", ja: "ズズッ！" });

// 라면 물 올렸어: 판(rules)을 돌리고, 그 결과를 부엌·냄비·아바타·표시에 옮긴다

/** 한 프레임이 이보다 길면 잘라 계산한다(초) */
const MAX_STEP = 0.05;
/** 깬 뒤(초): 막이 덮이는 때 · 이보다 이른 손은 흘려보낸다(먹는 장면을 다 본다) · 끝 화면이 뜨는 때 · 틀에 넘기는 때 */
const CUT = 0.3,
  DEAF = 2.5,
  ENDING = 5,
  FINISH = 8;
/** 저녁상의 한 입(자리에 앉은 뒤, 초): 숙이기 시작 · 그릇 앞에 닿음 · 고개를 들기 시작 · 다 듦 · 면을 다 빨아들임 · 뒤로 기대기 시작 · 다 기댐.
 * 그 사이에 국물을 마신다: 그릇으로 손이 감(grab) · 받침(held) · 턱까지 듦(raised) · 다 기울임(tipped) · 내리기 시작(lower) · 상에 놓음(down) · 손을 뗌(free) */
const BITE = {
  from: 0.25,
  low: 0.55,
  lift: 0.7,
  up: 1.0,
  gone: 1.55,
  grab: 1.6,
  held: 1.85,
  raised: 2.25,
  tipped: 2.75,
  lower: 3.25,
  down: 3.65,
  free: 3.9,
  ease: 3.9,
  eased: 4.4,
} as const;
/** "크아": 그릇을 내려놓는 때부터 고개를 젖혔다가(초) 돌아온다 */
const AAH = { from: 3.55, top: 3.8, hold: 4.15, over: 4.6 } as const;
/** 시작 전 시연의 한 바퀴(초)와 그중 불을 맞추는 동안(초) — 나머지는 손을 떼고 쉰다.
 * 두 바퀴에 한 번은 over 부터 손을 떼지 않고 버텨 넘치는 모습까지 보여 준다 */
const DEMO = { lap: 5.4, tend: 3.9, over: 2.1 } as const;
/** 시연의 손: 끓는 높이가 이 아래면 누르고, 이 위면 뗀다(0 = 띠의 아래 끝, 1 = 테두리) */
const DEMO_PRESS = 0.35,
  DEMO_LET = 0.72;
/** 시연에서 막대가 다 차는 데 드는 시간(초) */
const DEMO_FILL = 2.5;
/** 연타: 앞의 손길에서 이 안(ms)에 다시 닿으면 이어진 연타로 본다 */
const STREAK = 500;
/** 단계가 바뀔 때의 한마디 */
const LINES: Readonly<Record<Step, string>> = {
  boil: say({ ko: "센 불로 물을 끓여요", en: "Boil the water", ja: "強火でお湯をわかす" }),
  noodle: say({
    ko: "면! 불을 줄여요",
    en: "Noodles in! Lower the heat",
    ja: "麺投入！火を弱めて",
  }),
  soup: say({
    ko: "스프! 넘치지 않게",
    en: "Seasoning in! Don't boil over",
    ja: "スープ！ふきこぼれ注意",
  }),
  egg: say({ ko: "달걀! 약한 불로", en: "Egg in! Keep it low", ja: "卵！弱火で" }),
};
/** 고비를 알릴 때와 닥쳤을 때의 한마디 */
const TWIST_LINES: Readonly<Record<TwistKind, readonly [string, string]>> = {
  dumpling: [
    say({ ko: "만두 추가!", en: "Dumplings in!", ja: "ギョーザ追加！" }),
    say({
      ko: "식어요! 불을 올려요",
      en: "It's cooling! Turn it up",
      ja: "冷めてきた！火を強めて",
    }),
  ],
  phone: [
    say({ ko: "전화다!", en: "Phone!", ja: "電話だ！" }),
    say({ ko: "불이 세졌어요!", en: "The flame jumped!", ja: "火が強くなった！" }),
  ],
};

/** 냄비에 옮길 끓음: 열, 거품, 끓는 높이, 띠 안인가, 띠가 반짝이는 정도 */
interface Boil {
  heat: number;
  foam: number;
  level: number;
  isRight: boolean;
  twinkle: number;
}

/** 게임 하나 */
export class Game implements RunningGame {
  private readonly stage: Stage;
  private readonly hud: Hud;
  private readonly pot = new Pot();
  private readonly table = new Table();
  private readonly dial = new Dial();
  private readonly sounds = new Sounds(SOUNDS);
  private readonly sizer: ResizeObserver;
  private hero: Hero | null = null;
  private cast: Actor | null = null;
  private round: Round = newRound();
  private raf = 0;
  private last = 0;
  private stopped = false;
  private isDown = false;
  private finger: number | null = null;
  private startedAt: number | null = null;
  private isGoalOn = true;
  private mess: "spill" | "cold" | null = null;
  private glance = 0;
  private demo = 0;
  private demoFill = 0;
  private isDemoDown = false;
  private simmer = 0;
  private cheer = 0;
  private isSeated = false;
  private isEndingShown = false;
  private isFinished = false;
  private tappedAt = 0;
  private isCarried = false;
  private pin: number | null = null;
  private ending: { note: string; title: string; extra: string } | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: GameHost,
  ) {
    this.stage = new Stage(canvas);
    const { scene } = this.stage;
    scene.add(this.pot.root, this.table.root, this.dial.root);
    const parent = canvas.parentElement ?? document.body;
    this.hud = new Hud(parent, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.hud.frame.setClock(0);
    canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
    window.addEventListener("blur", this.onBlur);
    this.sizer = new ResizeObserver(() => this.stage.resize());
    this.sizer.observe(canvas);
    // 개발 빌드에서만: 자동으로 해 보는 도구가 판과 지금의 띠를 읽는다(상태를 억지로 만들 때는 판을 직접 고친다)
    if (process.env.NODE_ENV !== "production")
      Object.assign(window, {
        __ramyeon: () => ({ ...this.round, band: bandOf(this.round), cheer: this.cheer }),
        __ramyeonPeek: (eye: number[], look: number[]) => this.stage.peek(eye, look),
        __ramyeonRound: () => this.round,
        __ramyeonHero: () => this.hero,
        __ramyeonEnd: (at: number | null) => {
          this.pin = at;
        },
      });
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
      this.cast = actor;
      this.hero = new Hero(actor);
      this.stage.scene.add(actor.root);
      this.restart();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error("ramyeon", err);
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
    this.hud.setBowl(null);
    this.resetEnding();
    this.hud.showGuide(false);
    keepGoing(this.round);
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("pointercancel", this.onUp);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
    window.removeEventListener("blur", this.onBlur);
    this.hud.frame.dispose();
    this.sounds.dispose();
    this.pot.dispose();
    this.dial.dispose();
    this.table.dispose();
    this.cast?.dispose();
    this.stage.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private restart() {
    this.round = newRound();
    this.startedAt = null;
    this.isDown = false;
    this.finger = null;
    this.mess = null;
    this.glance = 0;
    this.demoFill = 0;
    this.resetEnding();
    this.table.setBowls(0);
    this.hud.setBowl(0);
    this.hud.frame.showTip(true);
    this.hud.showGuide(true);
  }

  private resetEnding() {
    this.cheer = 0;
    this.isEndingShown = false;
    this.isFinished = false;
    this.ending = null;
    this.seat(false);
  }

  // 저녁상에 앉힌다 · 냄비 앞으로 돌려보낸다
  private seat(isSeated: boolean) {
    this.isSeated = isSeated;
    this.stage.sit(isSeated, true);
    this.pot.root.visible = !isSeated;
    this.dial.root.visible = !isSeated;
    this.table.setSupper(isSeated);
    this.hud.showGoal(!isSeated);
  }

  // 그릇이 상에 놓이며 "크아"
  private sigh(before: number) {
    const mark = CUT + 0.17 + AAH.from;
    if (before < mark && this.cheer >= mark && this.isSeated) this.hud.say("♨", 1000);
  }

  // 누름: 첫 손가락만 센다(둘째 손가락이 닿아도 불은 그대로다)
  private readonly onDown = (e: PointerEvent) => {
    if (!isOnTop(this.canvas) || this.finger !== null) return;
    const now = performance.now(),
      gap = now - this.tappedAt;
    this.tappedAt = now;
    if (this.round.phase === "done") return this.hurry(gap);
    this.finger = e.pointerId;
    this.press(true);
  };

  // 뗌: 깬 뒤의 연타는 마지막으로 손을 뗀 때부터 잰다(오래 누르고 있던 손도 이어진 손길이다)
  private readonly onUp = (e: PointerEvent) => {
    this.tappedAt = performance.now();
    if (e.pointerId !== this.finger) return;
    this.finger = null;
    this.press(false);
  };

  private readonly onKey = (e: KeyboardEvent) => {
    if (e.code !== "Space") return;
    if (e.type === "keyup") {
      this.tappedAt = performance.now();
      if (this.finger === null) this.press(false);
      return;
    }
    // 시작 화면이나 상자가 덮고 있거나 단추를 누르는 중이면 게임의 것이 아니다
    if (!isOnTop(this.canvas) || isForButton(e)) return;
    e.preventDefault();
    if (e.repeat) return;
    const now = performance.now(),
      gap = now - this.tappedAt;
    this.tappedAt = now;
    if (this.round.phase === "done") return this.hurry(gap);
    this.press(true);
  };

  // 누른 채 창을 떠나면 뗀 소식이 오지 않는다 — 불이 센 채로 남지 않게 뗀 것으로 친다
  private readonly onBlur = () => {
    this.finger = null;
    this.press(false);
  };

  private press(isDown: boolean) {
    this.isDown = isDown;
    if (!isDown || this.round.phase !== "ready") return;
    begin(this.round);
    this.hud.frame.showTip(false);
    this.hud.showGuide(false);
    this.hud.say(LINES.boil, 1200);
    if (!this.isGoalOn) return;
    this.startedAt = performance.now();
    this.host.onRound();
  }

  private readonly tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const since = (now - this.last) / 1000,
      elapsed = Math.max(0, since);
    this.last = now;
    let left = Math.min(0.25, elapsed);
    while (left > 0) {
      const dt = Math.min(MAX_STEP, left);
      left -= dt;
      const events = stepRound(this.round, dt, this.isDown);
      for (const event of events) this.react(event);
    }
    const dt = Math.min(0.1, elapsed);
    this.draw(dt);
  };

  private react(event: RoundEvent) {
    const { hud, round } = this;
    if (event.type === "step") {
      if (event.step !== "boil") this.table.toss(event.step, 0.4);
      this.sounds.play("drop");
      hud.say(LINES[event.step], 1300);
    }
    if (event.type === "warn") this.warn(event.kind);
    if (event.type === "twist") {
      hud.say(TWIST_LINES[event.kind][1], 1200);
      if (event.kind === "dumpling") this.sounds.play("drop", 0.8);
      if (event.kind === "phone") this.hero?.flinch();
    }
    if (event.type === "spill") {
      this.mess = "spill";
      this.stage.jolt();
      this.hero?.flinch();
      this.sounds.play("spill");
      hud.say("OVERFLOW!", 1200);
    }
    if (event.type === "cold") {
      this.mess = "cold";
      this.hero?.flinch();
      this.sounds.play("cold");
      hud.say("TOO COLD!", 1200);
    }
    if (event.type === "back") this.mess = null;
    if (event.type === "bowl") {
      const line = event.isClean ? "PERFECT!" : "NICE!";
      hud.say(line, 1100);
      this.sounds.play("bowl");
      const made = event.bowl + 1;
      this.table.setBowls(made);
    }
    if (event.type === "next") {
      if (this.isGoalOn) hud.setBowl(round.bowl);
      hud.say(LINES.boil, 1100);
    }
    if (event.type === "clear") this.finish();
  }

  // 고비를 알린다: 만두는 날아오는 것이 곧 예고이고, 전화는 울리며 고개가 돌아간다
  private warn(kind: TwistKind) {
    this.hud.say(TWIST_LINES[kind][0], 1000);
    if (kind === "dumpling") this.table.toss("dumpling", WARN);
    if (kind !== "phone") return;
    this.sounds.play("buzz");
    this.table.buzz(WARN);
    this.glance = WARN + 0.25;
  }

  // 깬 순간: 기록을 알린다
  private finish() {
    if (!this.isGoalOn) {
      keepGoing(this.round);
      return;
    }
    const started = this.startedAt ?? performance.now(),
      elapsed = performance.now() - started,
      seconds = recordSeconds(elapsed);
    this.startedAt = null;
    this.isCarried = true;
    this.sounds.play("win");
    this.hud.frame.setClock(seconds);
    this.hud.setDone(1);
    const before = this.host.best();
    const { spills, colds } = this.round,
      misses = spills + colds,
      note = tallyLine({ misses });
    this.host.onClear({ seconds, note });
    this.ending = { note, title: recordText(seconds), extra: recordLine(seconds, before) ?? "" };
  }

  private draw(dt: number) {
    const { round, stage, hud, hero } = this;
    if (!hero) return;
    if (this.startedAt !== null) {
      const seconds = (performance.now() - this.startedAt) / 1000;
      hud.frame.setClock(seconds);
    }
    // 시작 전: 손 그림이 눌렀다 뗐다 하며 거품을 초록 띠에 붙들고, 그러는 동안 띠가 반짝이고 막대가 찬다
    const isWaiting = round.phase === "ready",
      boil = isWaiting ? this.rehearse(dt) : this.boiling(),
      isShowing = isWaiting && this.isDemoDown,
      isDown = isWaiting ? isShowing : this.isDown;
    if (isWaiting) hud.pressGuide(isShowing);
    const isDone = round.phase === "done",
      isServing = round.phase === "serve" || (isDone && !this.isSeated),
      left = this.glance - dt;
    this.glance = Math.max(0, left);
    const cooking: HeroFrame["mood"] = isServing ? "serve" : (this.mess ?? "cook"),
      mood = this.isSeated ? "eat" : cooking,
      chew = this.chew();
    hero.update({
      dt,
      isDown,
      isRight: boil.isRight,
      foam: boil.foam,
      isGlancing: this.glance > 0,
      mood,
      ...chew,
    });
    this.table.carry(hero.bowlAt, hero.bowlTip, hero.carry);
    const isOff = isServing || this.isSeated,
      flame = isOff ? 0 : hero.fire,
      // 다 식어 수습하는 동안은 냄비가 식은 빛 그대로다(판의 식음 값은 그때 0 으로 돌아가 있다)
      chill = this.mess === "cold" ? 1 : round.chill,
      added = addedOf(round);
    this.pot.update({
      dt,
      time: performance.now() / 1000,
      heat: boil.heat,
      foam: boil.foam,
      chill,
      level: boil.level,
      isRight: boil.isRight,
      hasNoodle: added.includes("noodle"),
      hasSoup: added.includes("soup"),
      hasEgg: added.includes("egg"),
      fire: flame,
      isSpilt: this.mess === "spill",
      twinkle: boil.twinkle,
      isServing: isOff,
    });
    this.dial.turn(flame);
    this.table.update(dt);
    this.table.slurp(hero.mouthAt, chew.left);
    this.bubble(dt, boil.heat);
    const cooked = isWaiting ? this.demoFill : doneOf(round),
      done = isServing ? 1 : cooked;
    hud.setDone(done);
    stage.render(dt, round.time);
    if (isDone) this.end(dt);
  }

  // 지금 냄비: 열, 거품, 끓는 높이(0 = 알맞은 띠의 아래 끝, 1 = 테두리)
  private boiling(): Boil {
    const { round } = this,
      band = bandOf(round),
      room = band.high - band.low,
      level = (round.heat - band.low) / room;
    return { heat: round.heat, foam: round.foam, level, isRight: round.isRight, twinkle: 0 };
  }

  // 시작 전의 시연(판은 아직 안 돈다): 손이 눌렀다 뗐다 하며 물을 띠 안에 붙든다 → 띠가 반짝이고 막대가 찬다 →
  // 다 차면 손을 떼고 쉰다(물이 띠 아래로 꺼지고 막대가 비워진다). 글 없이 "띠에 맞추면 막대가 찬다"를 보여 준다.
  // 두 바퀴에 한 번은 손을 떼지 않아 물이 테두리를 넘고 거품이 흘러내린다 — "너무 오래 누르면 넘친다"
  private rehearse(dt: number): Boil {
    const clock = performance.now() / 1000,
      beat = clock % DEMO.lap,
      laps = clock / DEMO.lap,
      lap = Math.floor(laps),
      isTending = beat < DEMO.tend,
      isGreedy = lap % 2 === 1 && isTending && beat > DEMO.over,
      before = this.demo * 1.5 - 0.4;
    if (isGreedy) this.isDemoDown = true;
    else if (!isTending || before > DEMO_LET) this.isDemoDown = false;
    else if (before < DEMO_PRESS) this.isDemoDown = true;
    const goal = this.isDemoDown ? 1 : 0,
      step = dt * 1.5,
      share = Math.min(1, step);
    this.demo += (goal - this.demo) * share;
    const level = this.demo * 1.5 - 0.4,
      isRight = level >= 0 && level <= 1,
      filled = this.demoFill + dt / DEMO_FILL,
      drained = this.demoFill - dt * 3,
      fill = isRight ? filled : drained;
    this.demoFill = THREE.MathUtils.clamp(fill, 0, 1);
    // 테두리에 닿으면 거품이 부풀어 흘러내린다(손을 떼지 않은 바퀴에서만 닿는다)
    const spare = (level - 0.82) / 0.2,
      foam = THREE.MathUtils.clamp(spare, 0, 1),
      twinkle = isRight ? 0.45 + this.demoFill * 0.55 : 0,
      heat = 0.3 + this.demo * 0.6;
    return { heat, foam, level, isRight, twinkle };
  }

  // 보글보글: 뜨거울수록 잦고 높다
  private bubble(dt: number, heat: number) {
    const isCooking = this.round.phase === "cook" || this.round.phase === "mess";
    if (!isCooking || heat < 0.3) return;
    this.simmer += dt * (1.5 + heat * 7);
    if (this.simmer < 1) return;
    this.simmer = 0;
    const pitch = 0.65 + heat * 0.9 + Math.random() * 0.12;
    this.sounds.play("bubble", pitch);
  }

  // 저녁상의 한 입: 얼굴을 그릇으로 숙이고(dip), 면을 물고 들어 올리고, 후루룩 빨아들인다(left 가 준다).
  // 이어서 두 손으로 그릇을 받쳐(hold) 턱까지 들고(lift) 기울여(tip) 국물을 마신 뒤 내려놓으며 "크아"(aah),
  // 그러고는 뒤로 기대어 풀어진다(rest) — 든 얼굴이 숙인 얼굴보다 훨씬 오래 보인다
  private chew(): Pick<HeroFrame, "dip" | "rest" | "hold" | "lift" | "tip" | "aah"> & {
    left: number;
  } {
    if (!this.isSeated) return { dip: 0, left: 0, rest: 0, hold: 0, lift: 0, tip: 0, aah: 0 };
    const { smoothstep, clamp } = THREE.MathUtils,
      at = this.cheer - CUT - 0.17,
      down = (at - BITE.from) / (BITE.low - BITE.from),
      up = 1 - (at - BITE.lift) / (BITE.up - BITE.lift),
      bowed = Math.min(1, down, up),
      low = Math.max(0, bowed),
      dip = smoothstep(low, 0, 1),
      eaten = (at - BITE.up) / (BITE.gone - BITE.up),
      strand = 1 - clamp(eaten, 0, 1),
      left = at < BITE.low ? 0 : strand,
      rest = smoothstep(at, BITE.ease, BITE.eased),
      untip = BITE.lower + 0.25,
      hold = smoothstep(at, BITE.grab, BITE.held) - smoothstep(at, BITE.down, BITE.free),
      lift = smoothstep(at, BITE.held, BITE.raised) - smoothstep(at, BITE.lower, BITE.down),
      tip = smoothstep(at, BITE.raised, BITE.tipped) - smoothstep(at, BITE.lower, untip),
      aah = smoothstep(at, AAH.from, AAH.top) - smoothstep(at, AAH.hold, AAH.over);
    return { dip, left, rest, hold, lift, tip, aah };
  }

  // 깬 뒤: 막이 덮였다 걷히면 저녁상 → 후루룩 → 끝 화면 → 틀에 넘긴다
  private end(dt: number) {
    const before = this.cheer,
      next = before + dt;
    // 개발 빌드의 확인 도구가 끝 장면을 그 시각에 붙들어 둘 수 있다
    this.cheer = this.pin === null ? next : Math.min(next, this.pin);
    this.sigh(before);
    if (before < CUT && this.cheer >= CUT)
      this.hud.cut(() => {
        if (this.round.phase !== "done") return;
        this.seat(true);
        this.table.serve(true);
        this.hud.say(SLURP_TEXT, 1500);
      });
    if (!this.isEndingShown && this.cheer > ENDING && this.ending) {
      this.isEndingShown = true;
      const { note, title, extra } = this.ending;
      this.hud.frame.showEnding(note, title, 30, extra);
    }
    if (this.isFinished || this.cheer < FINISH) return;
    this.isFinished = true;
    this.host.onFinished();
  }

  // 급한 손: 깬 직후의 손과 깨기 전부터 이어진 연타는 흘려보낸다(손을 한 번 쉬었다가 다시 댄 것만 센다).
  // 그 뒤의 손은 끝 화면으로, 한 번 더 누르면 틀로 넘긴다. gap: 앞의 손길에서 흐른 시간(ms)
  private hurry(gap: number) {
    if (this.isCarried && gap < STREAK) return;
    this.isCarried = false;
    if (this.cheer < DEAF) return;
    const next = this.isEndingShown ? FINISH : ENDING;
    this.cheer = Math.max(this.cheer, next);
  }
}
