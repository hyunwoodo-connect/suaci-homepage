import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { unit } from "@/lib/game-kit/maths";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Blanket, Bump } from "./blanket";
import { hill, swing } from "./curve";
import type { Round, Thing } from "./round";
import { HOP_LAP, RISE_SECONDS, SNOOZE_SECONDS } from "./round";
import { SPOTS } from "./spots";
import { ringColor } from "./tells";
import type { Body, ThingKit } from "./thingKit";

// 솟는 것들을 그린다: 숨은 곳에서 튀어나오고, 울리는 동안 부르르 떨고, 눌리면 납작해졌다가 쓰러진다.
// 판정(round)에서 사라진 뒤에도 가는 모습까지는 여기 남는다

/** 어떻게 가나: 눌려서 꺼짐 · 스르르 숨음 · 사람 얼굴로 뛰어듦(고양이) */
type Exit = "squash" | "hide" | "pounce";

const EXIT_SECONDS: Record<Exit, number> = { squash: 0.5, hide: 0.3, pounce: 1.55 };
/** 화면에 크게 보이도록 카메라 쪽으로 젖힌다(라디안) */
const LEAN = -0.34;
/** 물건의 가운데 높이(m) — 누르는 자리와 고리가 여기 온다 */
const MIDDLE = 0.27;
/** 고양이가 얼굴까지 뛰는 시간, 한 번 밟는 시간(초)과 밟는 수 */
const LEAP_SECONDS = 0.36,
  STOMP_SECONDS = 0.27,
  STOMPS = 3;
/** 한 번 뛰는 높이(m) */
const HOP_HEIGHT = 0.6;
/** 도망가는 알람은 뛰기 이만큼(초) 전부터 움츠린다 — 어디로 튈지는 몰라도 언제 튈지는 보인다 */
const CROUCH_SECONDS = 0.18;
/** 창틀은 멀고 환해서 그 자리의 것은 조금 크게 그린다 */
const SILL_SIZE = 1.2;

interface View {
  thing: Thing;
  body: Body;
  waves: THREE.Sprite[];
  time: number;
  /** 솟은 정도와 그 빠르기(용수철) */
  out: number;
  outSpeed: number;
  /** 눌림(1 이 제 크기) */
  squash: number;
  /** 휴대폰이 뒤로 누운 정도(0..1) */
  flat: number;
  exit: Exit | null;
  exitTime: number;
  stomps: number;
  readonly middle: THREE.Vector3;
}

/** 이번 프레임에 알아야 할 것 */
export interface ThingsFrame {
  dt: number;
  time: number;
  blanket: Blanket;
  /** 사람의 얼굴 위(고양이가 뛰어드는 곳) */
  face: THREE.Vector3;
  /** 키보드로 고른 것 */
  chosen: number | null;
  /** 방이 밝은 정도(0 = 새벽, 1 = 아침) — 환해질수록 고리를 짙게 그린다 */
  day: number;
}

/** 솟는 것들 */
export class Things {
  readonly root = new THREE.Group();
  private readonly views = new Map<number, View>();
  private readonly cursor: THREE.Sprite;

  /** onStomp: 고양이가 얼굴을 밟을 때마다 */
  constructor(
    private readonly kit: ThingKit,
    private readonly onStomp: () => void,
  ) {
    this.cursor = new THREE.Sprite(kit.cursor);
    this.cursor.scale.setScalar(0.92);
    this.cursor.renderOrder = 20;
    this.cursor.visible = false;
    this.root.add(this.cursor);
  }

  /** 새로 솟은 것을 세운다 */
  add(thing: Thing) {
    const body = this.kit.build(thing.kind);
    const view: View = {
      thing,
      body,
      waves: [],
      time: 0,
      out: 0,
      outSpeed: 0,
      squash: 1,
      flat: 0,
      exit: null,
      exitTime: 0,
      stomps: 0,
      middle: new THREE.Vector3(),
    };
    // 움직임을 줄인 기기에서는 퍼지는 고리를 빼지만, 휴대폰이 다시 울릴 때를 알리는 고리 하나는 남긴다
    const calm = thing.kind === "phone" ? 1 : 0,
      lively = REDUCED_MOTION ? calm : 2,
      waveCount = thing.kind === "cat" ? 0 : lively;
    for (let i = 0; i < waveCount; i += 1) {
      const material = new THREE.SpriteMaterial({
        map: this.kit.wave,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      });
      const wave = new THREE.Sprite(material);
      wave.renderOrder = 8;
      view.waves.push(wave);
      this.root.add(wave);
    }
    this.root.add(body.root);
    this.views.set(thing.id, view);
  }

  /** 눌렸거나 갈 때가 됐다 */
  leave(thing: Thing, exit: Exit) {
    const view = this.views.get(thing.id);
    if (!view) return;
    view.exit = exit;
    view.exitTime = 0;
  }

  /** 휴대폰을 한 번 껐다: 뒤로 벌렁 눕는다 */
  snooze(thing: Thing) {
    const view = this.views.get(thing.id);
    if (!view) return;
    view.squash = 0.55;
    this.kit.lightScreen(view.body, false);
  }

  /** 다시 울린다 */
  again(thing: Thing) {
    const view = this.views.get(thing.id);
    if (!view) return;
    view.squash = 1.35;
    this.kit.lightScreen(view.body, true);
  }

  /** 아직 안 울리는 휴대폰을 또 눌렀다: 살짝 눌렸다 돌아온다 */
  nudge(thing: Thing) {
    const view = this.views.get(thing.id);
    if (view) view.squash = 0.72;
  }

  /** 모두 숨는다 */
  hideAll() {
    for (const view of this.views.values()) this.leave(view.thing, "hide");
  }

  /** 고양이가 얼굴을 밟는 중인가 */
  isStomping(): boolean {
    return [...this.views.values()].some((view) => view.exit === "pounce");
  }

  /** 물건의 가운데(세계 좌표) */
  middleOf(id: number): THREE.Vector3 | null {
    return this.views.get(id)?.middle ?? null;
  }

  /** 이불을 밑에서 미는 것들을 bumps 에 더한다: 솟는 순간 크게 부풀고, 나오면 그 밑만 조금 도톰하다 */
  addBumps(bumps: Bump[]) {
    for (const { thing, body, out, exit } of this.views.values()) {
      if (SPOTS[thing.spot].kind !== "blanket" || exit === "pounce") continue;
      const { x, z } = body.root.position;
      const pushed = unit(out),
        pushing = hill(pushed);
      const top = 0.79 + 0.3 * pushing + 0.05 * out;
      if (thing.hop >= 1) bumps.push({ x, z, radius: 0.12, top });
    }
  }

  update(frame: ThingsFrame) {
    this.cursor.visible = false;
    for (const [id, view] of this.views) {
      view.time += frame.dt;
      if (view.exit) view.exitTime += frame.dt;
      if (view.exit && view.exitTime > EXIT_SECONDS[view.exit]) {
        this.drop(id, view);
        continue;
      }
      this.place(view, frame);
      this.spread(view, frame.day);
      if (id !== frame.chosen || view.exit) continue;
      this.cursor.visible = true;
      this.cursor.position.copy(view.middle);
    }
  }

  /** 가는 중인 것까지 바로 치운다 */
  clear() {
    for (const [id, view] of this.views) this.drop(id, view);
  }

  /** 판정에 남아 있는데 아직 세우지 않은 것을 세운다(판의 처음) */
  sync(round: Round) {
    for (const thing of round.things) if (!this.views.has(thing.id)) this.add(thing);
  }

  /* ─── 내부 ─────────────────────────── */

  private drop(id: number, view: View) {
    view.body.root.removeFromParent();
    for (const wave of view.waves) {
      wave.removeFromParent();
      wave.material.dispose();
    }
    this.views.delete(id);
  }

  private place(view: View, { dt, time, blanket, face }: ThingsFrame) {
    const { thing, body, exit } = view;
    const { root } = body;
    // 솟기: 용수철이라 조금 지나쳤다가 앉는다
    const wanted = exit === "hide" ? 0 : 1;
    const stiff = 90 / RISE_SECONDS;
    view.outSpeed += ((wanted - view.out) * stiff - view.outSpeed * 17) * dt;
    view.out += view.outSpeed * dt;
    view.squash += (1 - view.squash) * ease(13, dt);
    const isDown = thing.state === "snooze";
    view.flat += (Number(isDown) - view.flat) * ease(14, dt);

    const spot = SPOTS[thing.spot],
      from = SPOTS[thing.hopFrom];
    const [x, y, z] = spot.at,
      [fromX, fromY, fromZ] = thing.hop < 1 ? from.at : spot.from;
    const share = thing.hop < 1 ? thing.hop : view.out;
    let px = fromX + (x - fromX) * share,
      py = fromY + (y - fromY) * share,
      pz = fromZ + (z - fromZ) * share;
    if (spot.kind === "blanket") {
      const height = blanket.heightAt(px, pz) - 0.05;
      const arc = hill(thing.hop) * HOP_HEIGHT;
      py = thing.hop < 1 ? height + arc : height - (1 - view.out) * 0.6;
    }

    const isRinging = !exit && thing.kind !== "cat" && thing.state !== "snooze";
    const shiver = isRinging ? swing(time, 62, 1, thing.id) : 0;
    const beat = isRinging ? 1 + swing(time, 19, 0.06, thing.id) : 1;
    const crouch = isRinging && isAboutToHop(thing) ? 0.76 : 1;
    let wide = 2 - view.squash * crouch,
      tall = view.squash * beat * crouch,
      size = spot.kind === "sill" ? SILL_SIZE : 1,
      tip = 0;
    if (exit === "squash") {
      const t = view.exitTime / EXIT_SECONDS.squash;
      const early = t * 2.4,
        press = unit(early),
        pressed = hill(press);
      tall = 1 - 0.62 * pressed;
      wide = 1 + 0.42 * pressed;
      const late = (t - 0.42) / 0.58,
        going = Math.max(0, late);
      size *= 1 - going * going;
      tip = going * 1.4 * (thing.id % 2 === 0 ? 1 : -1);
      py -= going * 0.12;
    }
    const lean = LEAN - view.flat * 1.05,
      roll = shiver * 0.09 + tip;
    root.rotation.set(lean, 0, roll);
    if (exit === "pounce") {
      const at = this.pounce(view, px, py, pz, face);
      px = at.x;
      py = at.y;
      pz = at.z;
      tall = at.squash;
      wide = 2 - at.squash;
      size = at.size;
    }
    if (thing.kind === "cat" && !exit) root.rotation.z = swing(time, 2.6, 0.05, thing.id);
    const x1 = px + shiver * 0.008,
      across = wide * size,
      upward = Math.max(0.05, tall) * size,
      middleY = py + MIDDLE * size,
      middleZ = pz + 0.05;
    root.position.set(x1, py, pz);
    root.scale.set(across, upward, across);
    view.middle.set(px, middleY, middleZ);
    if (body.hammer) body.hammer.rotation.z = shiver * 0.7;
    body.legs.forEach((leg, i) => {
      const turn = i * Math.PI,
        step = thing.hop < 1 ? swing(thing.hop, 9, 1, turn) : 0;
      leg.rotation.x = step * 0.9 + shiver * 0.12;
    });
  }

  // 고양이가 얼굴로 뛰어들어 세 번 꾹꾹 밟고 옆으로 내려간다
  private readonly leap = { x: 0, y: 0, z: 0, squash: 1, size: 1 };
  private pounce(view: View, x: number, y: number, z: number, face: THREE.Vector3) {
    const { leap } = this,
      t = view.exitTime;
    const share = t / LEAP_SECONDS,
      flying = unit(share),
      landed = t - LEAP_SECONDS;
    const stomp = Math.max(0, landed) / STOMP_SECONDS,
      steps = landed > 0 ? Math.floor(stomp) + 1 : 0,
      count = Math.min(STOMPS, steps);
    if (count > view.stomps) {
      view.stomps = count;
      this.onStomp();
    }
    const isStomping = landed > 0 && stomp < STOMPS;
    const step = stomp % 1,
      bounce = isStomping ? hill(step) * 0.16 : 0;
    const after = stomp - STOMPS,
      away = Math.max(0, after);
    leap.x = x + (face.x - x) * flying + away * 0.9;
    leap.y = y + (face.y - y) * flying + hill(flying) * 0.75 + bounce - away * 0.4;
    leap.z = z + (face.z - z) * flying + away * 0.2;
    leap.squash = isStomping ? 0.8 + bounce * 1.8 : 1.08;
    const left = 1 - away * 0.9;
    leap.size = Math.max(0.01, left);
    return leap;
  }

  // 소리가 퍼지는 고리. 한 번 끈 휴대폰에는 다시 울릴 때로 조여 드는 고리 하나
  private spread(view: View, day: number) {
    const { thing, waves, middle, exit } = view;
    const isRinging = !exit && thing.state === "ring" && thing.hop >= 1 && !REDUCED_MOTION,
      isWaiting = !exit && thing.state === "snooze";
    waves.forEach((wave, i) => {
      wave.visible = isRinging || (isWaiting && i === 0);
      if (!wave.visible) return;
      const waited = thing.time / SNOOZE_SECONDS,
        phase = isWaiting ? waited : (view.time * 1.7 + i * 0.5) % 1;
      wave.position.copy(middle);
      const size = isWaiting ? 1.5 - phase * 0.9 : 0.5 + phase * 0.75;
      wave.scale.setScalar(size);
      wave.material.opacity = isWaiting ? 0.25 + phase * 0.7 : (1 - phase) * (0.75 + day * 0.2);
      ringColor(thing.kind, day, wave.material.color);
    });
  }
}

/* ─── 내부 ─────────────────────────── */

function isAboutToHop(thing: Thing): boolean {
  if (thing.kind !== "runner" || thing.hop < 1) return false;
  const sat = thing.time % HOP_LAP;
  return HOP_LAP - sat < CROUCH_SECONDS;
}
