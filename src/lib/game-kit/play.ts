import * as THREE from "three";

import type { GameHost, RunningGame } from "@/activities/game";
import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import { recordLine, recordText } from "@/lib/game-labels";

import type { Actor } from "./actor";
import { Bits } from "./bits";
import { add, style } from "./dom";
import { fetchCast } from "./fetch";
import { GameFrame, recordSeconds } from "./frame";
import { isForButton, isOnTop } from "./input";
import { onScreen, Pops } from "./pops";
import { toyMaterial } from "./solid";
import type { SoundSet } from "./sound";
import { Sounds } from "./sound";
import { INK, LIME, REDUCED_MOTION } from "./theme";
import { createRenderer } from "./view";

// 게임 하나의 뼈대: 아바타 받기 → 첫 손짓(시계) → 놀기 → 깸 → 끝 장면 → 끝 화면 → 틀에 넘기기.
// 규칙·무대·몸짓만 게임이 채운다

/** 게임마다 다른 것 */
export interface PlaySetup<Key extends string> {
  id: string;
  bundle: BundleAddress;
  models: Manifest;
  sounds: SoundSet<Key>;
  /** 하는 법 한 줄 */
  tip: string;
  /** 깬 뒤 끝 화면이 뜰 때까지 · 급한 손이 넘길 수 있을 때(초) */
  showAt: number;
  skipAt: number;
}

/** 손짓을 보여 주는 손 */
const HAND_ICON = `<svg viewBox="0 0 64 72" width="100%" height="100%" aria-hidden="true"><path d="M25 38V14a5.5 5.5 0 0111 0v15l12 2.6a7 7 0 015.5 8L51 56a9 9 0 01-9 7H32a10 10 0 01-7.6-3.6L13 45a4.4 4.4 0 016.6-5.8z" fill="${LIME}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/></svg>`;
/** 끝 화면에서 틀에 넘기기까지(초) */
const HAND_OVER = 2.2;
/** 한 장에 셈하는 가장 긴 시간(초) */
const LONGEST = 0.1;

/** 게임의 뼈대 */
export abstract class Play<Key extends string> implements RunningGame {
  protected readonly scene = new THREE.Scene();
  protected readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
  protected readonly sun = new THREE.DirectionalLight("#fff2de", 2.4);
  protected readonly air = new THREE.HemisphereLight("#ffffff", "#ffd9c2", 1.5);
  protected readonly toy = toyMaterial();
  protected readonly bits = new Bits();
  protected readonly sounds: Sounds<Key>;
  protected readonly frame: GameFrame;
  protected readonly pops: Pops;
  /** 목표의 수를 적는 자리 */
  protected readonly tally: HTMLElement;
  protected actor: Actor | null = null;
  protected isGoalOn = true;
  /** 깬 뒤 지난 시간(초). 노는 중이면 -1 */
  protected rested = -1;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly sizer: ResizeObserver;
  private startedAt: number | null = null;
  private raf = 0;
  private last = 0;
  private jolt = 0;
  private stopped = false;
  private isShown = false;
  private isHanded = false;
  private result: { note: string; title: string; extra: string } | null = null;
  private readonly spot = new THREE.Vector3();

  constructor(
    protected readonly canvas: HTMLCanvasElement,
    protected readonly host: GameHost,
    private readonly setup: PlaySetup<Key>,
  ) {
    this.renderer = createRenderer(canvas);
    this.sounds = new Sounds(setup.sounds);
    const parent = canvas.parentElement ?? document.body;
    this.frame = new GameFrame(parent, setup.tip, this.sounds.isMuted, {
      onLeave: () => host.onLeave(),
      onMute: (isMuted) => this.sounds.setMuted(isMuted),
    });
    this.tally = document.createElement("span");
    style(this.tally, { fontSize: "17px", fontWeight: "800", fontVariantNumeric: "tabular-nums" });
    this.tally.setAttribute("role", "status");
    this.frame.pill.prepend(this.tally);
    this.pops = new Pops(this.frame.root);
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    this.scene.add(this.air, sun, sun.target, this.bits.mesh);
    canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
    window.addEventListener("blur", this.onBlur);
    this.sizer = new ResizeObserver(() => this.resize());
  }

  /** 아바타와 소품을 받아 첫 화면을 세운다 */
  async open() {
    const { bundle, models, id } = this.setup;
    try {
      const actor = await fetchCast({
        bundle,
        models,
        locks: () => this.host.locks(),
        onProp: (key, scene) => {
          if (!this.stopped) this.prop(key, scene);
        },
        onProgress: (ratio) => this.host.onProgress(ratio),
        isStopped: () => this.stopped,
      });
      if (!actor) return;
      this.actor = actor;
      this.scene.add(actor.root);
      this.build(actor);
      this.sizer.observe(this.canvas);
      this.resize();
      this.restart();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
      this.host.onProgress(1);
    } catch (err) {
      console.error(id, err);
      if (!this.stopped) this.host.onFail();
    }
  }

  playAgain() {
    this.isGoalOn = true;
    this.restart();
  }

  keepPlaying() {
    this.isGoalOn = false;
    this.restart();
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
    window.removeEventListener("blur", this.onBlur);
    this.sounds.dispose();
    this.actor?.dispose();
    this.frame.dispose();
    this.bits.dispose();
    this.sweep();
    this.toy.dispose();
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /* ─── 게임이 채우는 것 ──────────────── */

  /** 아바타가 왔다: 무대를 세운다 */
  protected abstract build(actor: Actor): void;
  /** 소품 모델 하나가 왔다 */
  protected prop(_key: string, _scene: THREE.Group) {}
  /** 새 판 */
  protected abstract reset(): void;
  /** 화면의 가로세로 비가 바뀌었다: 카메라를 맞춘다 */
  protected abstract fit(aspect: number): void;
  /** 한 장. rested: 깬 뒤 지난 시간(노는 중이면 -1) */
  protected abstract step(dt: number, time: number): void;
  protected press(_e: PointerEvent) {}
  protected move(_e: PointerEvent) {}
  protected release(_e: PointerEvent) {}
  /** 키. 이 게임의 키면 true */
  protected key(_name: string, _isDown: boolean, _isRepeat: boolean): boolean {
    return false;
  }
  protected blur() {}

  /* ─── 게임이 부르는 것 ──────────────── */

  protected get isStarted(): boolean {
    return this.startedAt !== null;
  }

  /** 첫 손짓: 시계를 켠다 */
  protected begin() {
    if (this.startedAt !== null || this.rested >= 0) return;
    this.startedAt = performance.now();
    if (this.isGoalOn) this.host.onRound();
  }

  /** 깼다: 시계를 멈추고 기록을 알린다 */
  protected clear(note: string) {
    this.rested = 0;
    if (!this.isGoalOn) return;
    const passed = performance.now() - (this.startedAt ?? performance.now()),
      seconds = recordSeconds(passed),
      before = this.host.best();
    this.result = { note, title: recordText(seconds), extra: recordLine(seconds, before) ?? "" };
    this.frame.setClock(seconds);
    this.host.onClear({ seconds, note });
  }

  /** 세계의 자리 위에 판정을 띄운다 */
  protected call(text: string, x: number, y: number, z: number, isLoud = false) {
    this.spot.set(x, y, z);
    const at = onScreen(this.spot, this.camera, this.canvas);
    this.pops.show(text, at.x, at.y, isLoud);
  }

  protected setTally(text: string) {
    const shown = this.isGoalOn ? text : "";
    if (this.tally.textContent === shown) return;
    this.tally.textContent = shown;
    this.tally.style.display = shown ? "" : "none";
  }

  /** 화면이 짧게 흔들린다 */
  protected shake(power: number) {
    if (!REDUCED_MOTION) this.jolt = Math.max(this.jolt, power);
  }

  /** 그림자를 드리우는 네모(m): 빛의 가운데에서 좌우·위아래로 */
  protected shade(wide: number, tall: number, far = 26) {
    const box = this.sun.shadow.camera;
    box.left = -wide;
    box.right = wide;
    box.top = tall;
    box.bottom = -tall;
    box.far = far;
    box.updateProjectionMatrix();
  }

  /** 화면을 덮는 손 그림. 움직임은 게임이 준다 */
  protected hand(size = 54): HTMLElement {
    const guide = add(this.frame.root, "div", {
      position: "absolute",
      left: "50%",
      bottom: "calc(min(150px, 26dvh) + env(safe-area-inset-bottom))",
      width: `${size}px`,
      height: `${size * 1.12}px`,
      marginLeft: `${-size / 2}px`,
    });
    guide.innerHTML = HAND_ICON;
    return guide;
  }

  /* ─── 내부 ─────────────────────────── */

  private restart() {
    this.frame.clear();
    this.startedAt = null;
    this.rested = -1;
    this.result = null;
    this.isShown = false;
    this.isHanded = false;
    this.jolt = 0;
    const start = this.isGoalOn ? 0 : null;
    this.frame.setClock(start);
    this.tally.textContent = null;
    this.frame.showTip(true);
    this.reset();
  }

  private resize() {
    const width = this.canvas.clientWidth,
      height = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.fit(this.camera.aspect);
    this.camera.updateProjectionMatrix();
  }

  /** 끝 장면에서 손을 댄 자리 */
  private tapAt: { x: number; y: number } | null = null;

  private readonly onDown = (e: PointerEvent) => {
    if (!isOnTop(this.canvas)) return;
    if (this.rested >= 0) {
      this.tapAt = { x: e.clientX, y: e.clientY };
      return;
    }
    this.press(e);
  };

  private readonly onMove = (e: PointerEvent) => {
    if (this.rested < 0) this.move(e);
  };

  private readonly onUp = (e: PointerEvent) => {
    const { tapAt } = this;
    this.tapAt = null;
    // 놀던 손의 밀기는 넘기지 않는다 — 톡 누른 것만 넘긴다
    const dx = tapAt ? e.clientX - tapAt.x : Infinity,
      dy = tapAt ? e.clientY - tapAt.y : Infinity,
      moved = Math.hypot(dx, dy);
    if (this.rested >= 0 && moved < 10) this.skip();
    this.release(e);
  };

  private readonly onBlur = () => this.blur();

  private readonly onKey = (e: KeyboardEvent) => {
    const isDown = e.type === "keydown";
    if (isDown && (!isOnTop(this.canvas) || isForButton(e) || this.rested >= 0)) return;
    if (this.key(e.key, isDown, e.repeat) && isDown) e.preventDefault();
  };

  // 급한 손은 끝 장면을 넘긴다 — 깬 직후의 손에는 넘어가지 않는다
  private skip() {
    if (!this.result || this.rested < this.setup.skipAt || this.isShown) return;
    this.rested = this.setup.showAt;
  }

  private readonly tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const passed = (now - this.last) / 1000,
      dt = Math.min(LONGEST, passed),
      time = now / 1000;
    this.last = now;
    if (this.rested >= 0) this.finish(dt);
    this.step(dt, time);
    this.bits.update(dt);
    if (this.isGoalOn && this.startedAt !== null && this.rested < 0) {
      const passed = performance.now() - this.startedAt,
        seconds = recordSeconds(passed);
      this.frame.setClock(seconds);
    }
    const fade = -9 * dt;
    this.jolt *= Math.exp(fade);
    const phase = time * 70,
      shake = Math.sin(phase) * this.jolt * 0.05;
    this.camera.position.x += shake;
    this.renderer.render(this.scene, this.camera);
    this.camera.position.x -= shake;
  };

  private finish(dt: number) {
    const { showAt } = this.setup;
    this.rested += dt;
    if (!this.result) {
      // 목표 없이 놀 때는 쉬었다가 다시 시작한다
      if (this.rested > showAt + 1) this.restart();
      return;
    }
    if (this.rested >= showAt && !this.isShown) {
      this.isShown = true;
      const { note, title, extra } = this.result;
      this.frame.showEnding(note, title, 52, extra);
    }
    if (this.rested >= showAt + HAND_OVER && !this.isHanded) {
      this.isHanded = true;
      this.host.onFinished();
    }
  }

  // 무대에 남은 도형·재질·그림을 모두 치운다
  private sweep() {
    const { background } = this.scene;
    if (background instanceof THREE.Texture) background.dispose();
    this.scene.traverse((each) => {
      if (!(each instanceof THREE.Mesh || each instanceof THREE.Points)) return;
      each.geometry.dispose();
      const paints: THREE.Material[] = Array.isArray(each.material)
        ? each.material
        : [each.material];
      for (const paint of paints) {
        for (const value of Object.values(paint))
          if (value instanceof THREE.Texture) value.dispose();
        paint.dispose();
      }
    });
  }
}
