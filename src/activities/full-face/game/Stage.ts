import type { FaceData } from "./faceData";
import type { Reading, Target } from "./grade";
import type { OutlineDot } from "./guide";
import { drawGuide, outlineOf } from "./guide";
import type { Makeup } from "./Makeup";
import type { Painter, Style } from "./painter";
import { studioLight } from "./painter";
import { sheet } from "./paper";
import { spineOf } from "./targets";
import type { Preset, View } from "./view";
import { clampView, presetViews } from "./view";
import type { FaceArt } from "./zones";
import { GRADE_CELL, GRADE_H, GRADE_W, HALF_H, HALF_W, LAYER_W, isInZone } from "./zones";

// 얼굴이 보이는 무대. 한 손가락은 바르고, 두 손가락은 벌려서 키우고 끌어서 옮긴다.
// 화면 아래는 화장대가 덮으므로 얼굴은 그 위 칸에만 그린다

/** 무대가 알리는 것 */
export interface StageEvents {
  /** 획 하나가 끝났다(바른 양이 달라졌을 수 있다) */
  onStroke(): void;
  /** 처음으로 얼굴에 손을 댔다 */
  onFirstTouch(): void;
}

/** 화면 배율의 위(폰의 3배 화면은 층을 그리기에 너무 크다) */
const MAX_PIXEL_RATIO = 2;
/** 이만큼(px) 안 움직이고 뗐으면 톡 누른 것 */
const TAP_SLOP = 6;
/** 끝 사진에서 화장을 얼마나 더 또렷하게 찍나. 눈썹과 눈두덩은 자리가 작고 색이 옅어 작은 사진에서 묻힌다 — 그 자리만 더 올린다 */
const PHOTO_BOOST = 1.25,
  EYE_BOOST = 1.6;
/** 밑그림이 틀렸다고 깜빡이는 시간(ms) */
const BLINK_MS = 520;
/** 방금 바른 자리가 반짝이는 시간(ms)과 밝기 */
const SHINE_MS = 1000,
  SHINE_ALPHA = 0.5;
/** 한 가지를 다 발랐을 때: 그 자리가 환해지는 세기, 별이 피는 시간(ms)과 수, 별 하나의 크기(화면 px) */
const BLOOM_ALPHA = 0.7,
  BLOOM_MS = 1200,
  STAR_MS = 620,
  STARS = 14,
  STAR_SIZE = 9;
/** 채점 표 */
const GRID = { w: GRADE_W, h: GRADE_H, cell: GRADE_CELL };
/** 반짝이가 숨 쉬는 동안 다시 그리는 간격(ms) */
const TWINKLE_FRAME_MS = 70;
/** 돋보기: 지름(px)과 키우는 배율 */
const LOUPE = 112,
  LOUPE_ZOOM = 2;
/** 화면이 옮겨 가는 빠르기(프레임마다 남은 거리의 몇 분의 일) */
const GLIDE = 0.24;
/** 휠 한 칸에 키우는 정도 */
const WHEEL_ZOOM = 0.0015;
const FULL_TURN = Math.PI * 2,
  QUARTER_TURN = Math.PI / 2;
/** 완성 사진의 너비(px) */
const PHOTO_W = 900;

interface Finger {
  x: number;
  y: number;
}

interface Pinch {
  distance: number;
  width: number;
  anchorX: number;
  anchorY: number;
}

/** 얼굴 무대 */
export class Stage {
  /** 머리 모양과 렌즈 */
  style: Style = { hair: null, lens: null };
  /** 민낯 보기(누르고 있는 동안) */
  isBare = false;
  /** 잠그면 손가락을 받지 않는다(끝 화면) */
  isLocked = false;
  /** 지금 잡힌 자리(손으로 옮겼으면 free) */
  preset: Preset | "free" = "full";

  private readonly ctx: CanvasRenderingContext2D;
  private readonly loupe: HTMLCanvasElement;
  private readonly loupeCtx: CanvasRenderingContext2D;
  private readonly shinePaper = sheet(HALF_W, HALF_H);
  private guide: {
    dots: OutlineDot[];
    reading: Reading;
    spilt: { x: number; y: number }[];
    wash?: { paths: OutlineDot[][]; width: number };
  } | null = null;
  private shineAlpha = SHINE_ALPHA;
  private stars: { x: number; y: number; from: number; size: number }[] = [];
  private guideOf: Target | null = null;
  private blinkUntil = 0;
  private shineUntil = 0;
  private readonly fingers = new Map<number, Finger>();
  private readonly cleanups: (() => void)[] = [];
  private view: View = { x: 0, y: 0, w: LAYER_W, h: LAYER_W };
  private target: View = this.view;
  private trayHeight = 0;
  private headHeight = 0;
  private trayWidth = 0;
  private pixelRatio = 1;
  private pinch: Pinch | null = null;
  private stroke: { startX: number; startY: number; hasMoved: boolean } | null = null;
  private isDirty = true;
  private hasTouched = false;
  private lastTwinkle = 0;
  private frame = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    parent: HTMLElement,
    private readonly face: FaceData,
    private readonly art: FaceArt,
    private readonly makeup: Makeup,
    private readonly painter: Painter,
    private readonly on: StageEvents,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2d canvas unavailable");
    this.ctx = ctx;
    this.loupe = document.createElement("canvas");
    Object.assign(this.loupe.style, {
      position: "absolute",
      top: "calc(68px + env(safe-area-inset-top))",
      left: "12px",
      width: `${LOUPE}px`,
      height: `${LOUPE}px`,
      borderRadius: "50%",
      border: "3px solid #fff",
      boxShadow: "0 6px 20px rgba(0,0,0,.28)",
      pointerEvents: "none",
      display: "none",
    });
    parent.append(this.loupe);
    const loupeCtx = this.loupe.getContext("2d");
    if (!loupeCtx) throw new Error("2d canvas unavailable");
    this.loupeCtx = loupeCtx;
    this.listen();
    this.resize();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** 화장대가 차지한 자리(px)를 알린다 — 얼굴은 그 위(세운 폰)나 그 왼쪽(눕힌 폰)에만 그린다 */
  setTray(height: number, width: number) {
    this.trayHeight = height;
    this.trayWidth = width;
    this.resize();
  }

  /** 주문표가 무대 위쪽을 덮은 높이(px)를 알린다 — 한쪽 눈을 볼 때 눈썹이 그 밑에 깔리지 않게 */
  setHead(height: number) {
    this.headHeight = height;
    this.resize();
  }

  /** 얼굴을 그리는 칸의 너비(px) */
  get stageWidth(): number {
    const width = this.canvas.clientWidth - this.trayWidth;
    return Math.max(120, width);
  }

  /** 층 좌표의 점이 화면(무대)의 어디인가(px) */
  toScreen(x: number, y: number): { x: number; y: number } {
    const { view } = this,
      shareX = (x - view.x) / view.w,
      shareY = (y - view.y) / view.h;
    return { x: shareX * this.stageWidth, y: shareY * this.stageHeight };
  }

  /** 밑그림을 건다: 그 제품의 윤곽과 지금까지 채운 정도, 밖에 묻은 칸들. target 이 null 이면 걷는다.
   * look.wash(층 px)를 주면 점선 대신 그 굵기의 띠로 그리고(가는 자리), look.isOuterOnly 면 바깥 둘레만 그린다 */
  showGuide(
    target: Target | null,
    reading: Reading,
    spiltCells: readonly number[],
    look: { wash?: number; isOuterOnly?: boolean } = {},
  ) {
    if (!target) {
      this.guide = null;
      this.guideOf = null;
      this.isDirty = true;
      return;
    }
    const isSame = this.guideOf === target && this.guide !== null,
      dots =
        isSame && this.guide
          ? this.guide.dots
          : outlineOf(target, GRADE_CELL, look.isOuterOnly === true);
    const spilt = spiltCells.map((index) => {
      const column = index % GRADE_W,
        row = (index - column) / GRADE_W;
      return { x: (column + 0.5) * GRADE_CELL, y: (row + 0.5) * GRADE_CELL };
    });
    const old = isSame ? this.guide?.wash : undefined,
      wash = look.wash === undefined ? undefined : (old ?? washOf(target, look.wash));
    this.guideOf = target;
    this.guide = { dots, reading, spilt, wash };
    this.isDirty = true;
  }

  /** 밑그림을 깜빡인다(밖에 묻혔거나 엉뚱한 데를 눌렀다) */
  blink() {
    this.blinkUntil = performance.now() + BLINK_MS;
    this.isDirty = true;
  }

  /** 방금 바른 자리를 잠깐 반짝인다(자국이 옅은 제품이 발린 것을 알아보게). touched 는 이번 획이 닿은 자리(반 크기) */
  shine(touched: HTMLCanvasElement) {
    const { ctx } = this.shinePaper,
      zone = this.art.zones[this.makeup.product.zone];
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(touched, 0, 0, HALF_W, HALF_H);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(zone, 0, 0, HALF_W, HALF_H);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, HALF_W, HALF_H);
    ctx.globalCompositeOperation = "source-over";
    this.shineAlpha = SHINE_ALPHA;
    this.shineUntil = performance.now() + SHINE_MS;
    this.isDirty = true;
  }

  /** 한 가지를 다 발랐다: 그 자리 전체가 환해졌다 가라앉고 별이 핀다 */
  bloom(target: Target) {
    const { ctx } = this.shinePaper,
      half = GRADE_CELL / 2,
      cells: number[] = [];
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, HALF_W, HALF_H);
    ctx.fillStyle = "#fff";
    // 칸마다 겹치는 동그라미로 찍어 가장자리의 계단을 누그러뜨린다
    ctx.beginPath();
    target.cells.forEach((value, index) => {
      if (value === 0) return;
      const column = index % GRADE_W,
        row = (index - column) / GRADE_W,
        x = (column + 0.5) * half,
        y = (row + 0.5) * half,
        edge = x + half;
      ctx.moveTo(edge, y);
      ctx.arc(x, y, half, 0, FULL_TURN);
      cells.push(index);
    });
    ctx.fill();
    const now = performance.now();
    this.stars = Array.from({ length: Math.min(STARS, cells.length) }, (_star, nth) => {
      const roll = Math.random() * cells.length,
        pick = Math.floor(roll),
        index = cells[pick],
        column = index % GRADE_W,
        row = (index - column) / GRADE_W;
      return {
        x: (column + 0.5) * GRADE_CELL,
        y: (row + 0.5) * GRADE_CELL,
        from: now + (nth / STARS) * (BLOOM_MS - STAR_MS),
        size: STAR_SIZE * (0.6 + Math.random() * 0.8),
      };
    });
    this.shineAlpha = BLOOM_ALPHA;
    this.shineUntil = now + BLOOM_MS;
    this.isDirty = true;
  }

  /** 미리 잡아 둔 자리로 옮겨 간다 */
  goTo(preset: Preset) {
    this.preset = preset;
    this.target = presetViews(this.face, this.aspect, this.head)[preset];
    this.isDirty = true;
  }

  /** 지금 긋는 중인가 — 그동안은 화장대의 단추를 받지 않는다 */
  get isPainting(): boolean {
    return this.stroke !== null;
  }

  /** 새 판: 다음 첫 손길을 다시 알린다 */
  rearm() {
    this.hasTouched = false;
  }

  /** 다시 그리게 한다 */
  refresh() {
    this.isDirty = true;
  }

  /** 완성 사진: 얼굴 전체를 조명 아래에서(isBare 면 민낯 그대로) */
  photo(isBare: boolean): HTMLCanvasElement {
    const aspect = 4 / 3,
      height = PHOTO_W * aspect,
      paper = sheet(PHOTO_W, height),
      view = presetViews(this.face, aspect).full,
      now = performance.now();
    this.painter.draw(paper.ctx, PHOTO_W, height, view, this.style, isBare, now);
    if (isBare) return paper.canvas;
    // 사진발: 민낯과 달라진 만큼을 더 또렷하게 찍는다(작은 사진에서도 화장이 보이게)
    const bare = sheet(PHOTO_W, height);
    this.painter.draw(bare.ctx, PHOTO_W, height, view, this.style, true, now);
    const made = paper.ctx.getImageData(0, 0, PHOTO_W, height),
      plain = bare.ctx.getImageData(0, 0, PHOTO_W, height),
      eyes = this.eyeArea(view, height);
    deepen(made.data, plain.data, eyes);
    paper.ctx.putImageData(made, 0, 0);
    bare.canvas.width = 0;
    studioLight(paper.ctx, PHOTO_W, height);
    return paper.canvas;
  }

  /** 치운다 */
  dispose() {
    cancelAnimationFrame(this.frame);
    for (const cleanup of this.cleanups) cleanup();
    this.loupe.remove();
  }

  /* ─── 내부 ─────────────────────────── */

  // 사진에서 눈썹과 눈 자리가 어디인가(픽셀마다 알파)
  private eyeArea(view: View, height: number): Uint8ClampedArray {
    const mask = sheet(PHOTO_W, height),
      { zones } = this.art;
    for (const zone of [zones.brow, zones.eye]) {
      const scale = zone.width / LAYER_W,
        x = view.x * scale,
        y = view.y * scale,
        w = view.w * scale,
        h = view.h * scale;
      mask.ctx.drawImage(zone, x, y, w, h, 0, 0, PHOTO_W, height);
    }
    const { data } = mask.ctx.getImageData(0, 0, PHOTO_W, height);
    mask.canvas.width = 0;
    return data;
  }

  private get stageHeight(): number {
    const height = this.canvas.clientHeight - this.trayHeight;
    return Math.max(120, height);
  }

  private get head(): number {
    return this.headHeight / this.stageHeight;
  }

  private get aspect(): number {
    return this.stageHeight / this.stageWidth;
  }

  private listen() {
    const { canvas } = this;
    const bind = <K extends keyof HTMLElementEventMap>(
      type: K,
      run: (event: HTMLElementEventMap[K]) => void,
      options?: AddEventListenerOptions,
    ) => {
      canvas.addEventListener(type, run, options);
      this.cleanups.push(() => canvas.removeEventListener(type, run));
    };
    bind("pointerdown", this.down);
    bind("pointermove", this.move);
    bind("pointerup", this.up);
    bind("pointercancel", this.cancel);
    bind("wheel", this.wheel, { passive: false });
    const resize = () => this.resize();
    window.addEventListener("resize", resize);
    this.cleanups.push(() => window.removeEventListener("resize", resize));
  }

  private resize() {
    const { canvas } = this,
      ratio = window.devicePixelRatio || 1;
    this.pixelRatio = Math.min(MAX_PIXEL_RATIO, ratio);
    const wide = canvas.clientWidth * this.pixelRatio,
      tall = canvas.clientHeight * this.pixelRatio;
    canvas.width = Math.round(wide);
    canvas.height = Math.round(tall);
    this.loupe.width = LOUPE * this.pixelRatio;
    this.loupe.height = LOUPE * this.pixelRatio;
    const views = presetViews(this.face, this.aspect, this.head);
    const next =
      this.preset === "free"
        ? clampView(this.view.x, this.view.y, this.view.w, this.aspect)
        : views[this.preset];
    this.view = next;
    this.target = next;
    this.isDirty = true;
  }

  // 화면의 점 → 층 좌표
  private toLayer(event: PointerEvent | WheelEvent): Finger {
    const box = this.canvas.getBoundingClientRect(),
      shareX = (event.clientX - box.left) / this.stageWidth,
      shareY = (event.clientY - box.top) / this.stageHeight;
    return { x: this.view.x + shareX * this.view.w, y: this.view.y + shareY * this.view.h };
  }

  private readonly down = (event: PointerEvent) => {
    if (this.isLocked) return;
    this.canvas.setPointerCapture(event.pointerId);
    this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.fingers.size === 2) {
      // 두 번째 손가락이 닿았다: 방금 시작한 획은 물리고 화면을 잡는다
      if (this.stroke) {
        this.makeup.cancel();
        this.stroke = null;
        this.showLoupe(false);
        this.isDirty = true;
        this.on.onStroke();
      }
      this.startPinch();
      return;
    }
    if (this.fingers.size > 2) return;
    const spot = this.toLayer(event);
    if (!this.hasTouched) {
      this.hasTouched = true;
      this.on.onFirstTouch();
    }
    const { product, tool } = this.makeup;
    if (tool === "apply" && !isInZone(this.art, product.zone, spot.x, spot.y)) this.blink();
    this.makeup.begin();
    this.stroke = { startX: event.clientX, startY: event.clientY, hasMoved: false };
    this.showLoupe(true);
    this.drawLoupe(spot);
  };

  private readonly move = (event: PointerEvent) => {
    const finger = this.fingers.get(event.pointerId);
    if (!finger) return;
    finger.x = event.clientX;
    finger.y = event.clientY;
    if (this.pinch && this.fingers.size >= 2) {
      this.followPinch();
      return;
    }
    const stroke = this.stroke;
    if (!stroke || this.isLocked) return;
    const dx = event.clientX - stroke.startX,
      dy = event.clientY - stroke.startY,
      travelled = Math.hypot(dx, dy);
    if (!stroke.hasMoved && travelled < TAP_SLOP) return;
    stroke.hasMoved = true;
    // 브라우저가 한 프레임에 묶어 준 점들을 다 긋는다(빠른 손이 각지지 않게)
    const batch = event.getCoalescedEvents?.() ?? [],
      points = batch.length > 0 ? batch : [event];
    let last = this.toLayer(event);
    for (const point of points) {
      last = this.toLayer(point);
      this.makeup.strokeTo(last.x, last.y);
    }
    this.drawLoupe(last);
    this.isDirty = true;
  };

  private readonly up = (event: PointerEvent) => {
    if (!this.fingers.delete(event.pointerId)) return;
    if (this.fingers.size < 2) this.pinch = null;
    const stroke = this.stroke;
    if (!stroke || this.fingers.size > 0) return;
    if (!stroke.hasMoved) {
      const spot = this.toLayer(event);
      this.makeup.tap(spot.x, spot.y);
    }
    this.makeup.end();
    this.stroke = null;
    this.showLoupe(false);
    this.isDirty = true;
    this.on.onStroke();
  };

  // 브라우저가 손가락을 거둬 갔다(손바닥·시스템 손짓): 하던 획은 물린다
  private readonly cancel = (event: PointerEvent) => {
    if (!this.fingers.delete(event.pointerId)) return;
    if (this.fingers.size < 2) this.pinch = null;
    if (!this.stroke) return;
    this.makeup.cancel();
    this.stroke = null;
    this.showLoupe(false);
    this.isDirty = true;
    this.on.onStroke();
  };

  private readonly wheel = (event: WheelEvent) => {
    if (this.isLocked) return;
    event.preventDefault();
    const spot = this.toLayer(event),
      shareX = (spot.x - this.view.x) / this.view.w,
      shareY = (spot.y - this.view.y) / this.view.h,
      turn = event.deltaY * WHEEL_ZOOM,
      grow = Math.exp(turn),
      width = this.view.w * grow;
    this.freeView(spot, shareX, shareY, width);
  };

  private startPinch() {
    const [first, second] = [...this.fingers.values()];
    const middle = this.middleOf(first, second),
      dx = first.x - second.x,
      dy = first.y - second.y;
    this.pinch = {
      distance: Math.hypot(dx, dy),
      width: this.view.w,
      anchorX: this.view.x + middle.shareX * this.view.w,
      anchorY: this.view.y + middle.shareY * this.view.h,
    };
  }

  private followPinch() {
    const pinch = this.pinch;
    if (!pinch) return;
    const [first, second] = [...this.fingers.values()];
    const middle = this.middleOf(first, second),
      dx = first.x - second.x,
      dy = first.y - second.y,
      distance = Math.hypot(dx, dy),
      spread = Math.max(1, distance),
      width = (pinch.width * pinch.distance) / spread,
      anchor = { x: pinch.anchorX, y: pinch.anchorY };
    this.freeView(anchor, middle.shareX, middle.shareY, width);
  }

  // 두 손가락의 가운데가 무대의 어디쯤인가(0~1)
  private middleOf(first: Finger, second: Finger): { shareX: number; shareY: number } {
    const box = this.canvas.getBoundingClientRect(),
      x = (first.x + second.x) / 2 - box.left,
      y = (first.y + second.y) / 2 - box.top;
    return { shareX: x / this.stageWidth, shareY: y / this.stageHeight };
  }

  // 층의 점 anchor 가 무대의 (shareX, shareY) 에 오게, 너비 width 로 본다
  private freeView(anchor: Finger, shareX: number, shareY: number, width: number) {
    const sized = clampView(0, 0, width, this.aspect),
      left = anchor.x - shareX * sized.w,
      top = anchor.y - shareY * sized.h;
    this.view = clampView(left, top, sized.w, this.aspect);
    this.target = this.view;
    this.preset = "free";
    this.isDirty = true;
  }

  private showLoupe(isShown: boolean) {
    this.loupe.style.display = isShown ? "block" : "none";
  }

  // 돋보기: 손가락에 가려진 자리를 키워 보여 준다. 손가락이 그 밑에 오면 반대쪽 구석으로 비킨다
  private drawLoupe(spot: Finger) {
    const { loupeCtx: ctx, view } = this,
      size = this.loupe.width,
      shareX = (spot.x - view.x) / view.w,
      isLeft = shareX > 0.5;
    this.loupe.style.left = isLeft ? "12px" : "";
    this.loupe.style.right = isLeft ? "" : `${this.trayWidth + 12}px`;
    const span = (view.w * LOUPE) / this.stageWidth / LOUPE_ZOOM,
      half = span / 2,
      around: View = { x: spot.x - half, y: spot.y - half, w: span, h: span },
      now = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.painter.draw(ctx, size, size, around, this.style, false, now);
    const center = size / 2,
      ring = (this.makeup.radius / span) * size;
    ctx.strokeStyle = "rgba(255,255,255,.9)";
    ctx.lineWidth = 2 * this.pixelRatio;
    ctx.beginPath();
    ctx.arc(center, center, ring, 0, FULL_TURN);
    ctx.stroke();
  }

  private readonly tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    this.glide();
    const isTwinkling =
        this.makeup.has.glitter === true && now - this.lastTwinkle > TWINKLE_FRAME_MS,
      isLit = now < this.blinkUntil || now < this.shineUntil || this.stars.length > 0;
    if (!this.isDirty && !isTwinkling && !isLit) return;
    this.isDirty = false;
    this.lastTwinkle = now;
    this.draw(now);
  };

  // 미리 잡아 둔 자리로 부드럽게 옮겨 간다
  private glide() {
    const { view, target } = this;
    if (view === target) return;
    const dx = target.x - view.x,
      dy = target.y - view.y,
      dw = target.w - view.w,
      gap = Math.abs(dx) + Math.abs(dy) + Math.abs(dw);
    if (gap < 0.5) {
      this.view = target;
    } else {
      const step = (from: number, to: number) => from + (to - from) * GLIDE;
      const w = step(view.w, target.w);
      this.view = { x: step(view.x, target.x), y: step(view.y, target.y), w, h: w * this.aspect };
    }
    this.isDirty = true;
  }

  private draw(now: number) {
    const { ctx, view } = this,
      wide = this.stageWidth * this.pixelRatio,
      width = Math.round(wide),
      tall = this.stageHeight * this.pixelRatio,
      height = Math.round(tall);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.painter.draw(ctx, width, height, view, this.style, this.isBare, now);
    if (this.isBare) return;
    const shine = (this.shineUntil - now) / SHINE_MS;
    if (shine > 0) {
      // 반짝: 켜졌다가 스르르 꺼진다
      const swell = shine * Math.PI;
      ctx.globalAlpha = this.shineAlpha * Math.sin(swell);
      ctx.globalCompositeOperation = "soft-light";
      this.putHalf(this.shinePaper.canvas, width, height);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha *= 0.5;
      this.putHalf(this.shinePaper.canvas, width, height);
      ctx.globalAlpha = 1;
    }
    this.drawStars(now, width);
    const guide = this.guide;
    if (!guide || this.makeup.tool === "smudge") return;
    const left = (this.blinkUntil - now) / BLINK_MS,
      turn = left * Math.PI * 2,
      wave = Math.sin(turn),
      blink = left > 0 ? Math.abs(wave) : 0;
    // 눕힌 폰에서는 얼굴 칸 오른쪽이 화장대다 — 밑그림이 그 위로 넘어가지 않게 얼굴 칸으로 오린다
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    drawGuide(ctx, view, width, this.pixelRatio, { ...guide, blink });
    ctx.restore();
  }

  // 다 바른 자리에 피는 별: 커졌다 작아지며 살짝 돈다
  private drawStars(now: number, width: number) {
    const { ctx, view } = this,
      scale = width / view.w;
    this.stars = this.stars.filter((star) => now < star.from + STAR_MS);
    ctx.fillStyle = "#fff";
    ctx.shadowColor = "rgba(255,240,200,.9)";
    ctx.shadowBlur = 6 * this.pixelRatio;
    for (const star of this.stars) {
      const age = (now - star.from) / STAR_MS;
      if (age < 0) continue;
      const swell = age * Math.PI,
        size = star.size * this.pixelRatio * Math.sin(swell),
        thin = size * 0.22,
        x = (star.x - view.x) * scale,
        y = (star.y - view.y) * scale,
        turn = age * 0.9;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      ctx.beginPath();
      for (let point = 0; point < 4; point += 1) {
        ctx.lineTo(0, -size);
        ctx.lineTo(thin, -thin);
        ctx.rotate(QUARTER_TURN);
      }
      ctx.fill();
      ctx.restore();
    }
    ctx.shadowBlur = 0;
  }

  // 반 크기 종이에서 지금 보는 자리를 화면에 옮긴다
  private putHalf(paper: HTMLCanvasElement, width: number, height: number) {
    const { ctx, view } = this,
      x = view.x / 2,
      y = view.y / 2,
      w = view.w / 2,
      h = view.h / 2;
    ctx.drawImage(paper, x, y, w, h, 0, 0, width, height);
  }
}

/* ─── 파일 안 도움 함수 ─────────────────────────── */

// 가는 자리의 한가운데를 지나는 길(쪽마다)과, 길의 점마다 속한 조각
function washOf(target: Target, width: number): { paths: OutlineDot[][]; width: number } {
  const paths = spineOf(target, GRID, width * 1.3).map((path) =>
    path.map(([x, y]): OutlineDot => {
      const across = x / GRADE_CELL,
        down = y / GRADE_CELL,
        column = Math.floor(across),
        row = Math.floor(down),
        part = target.part[row * GRADE_W + column] - 1;
      return { x, y, part: Math.max(0, part) };
    }),
  );
  return { paths, width };
}

// 화장한 그림에서 민낯과 다른 만큼을 벌린다(색 값은 0~255 로 알아서 잘린다). eyes 의 알파가 진한 곳은 더 벌린다
function deepen(made: Uint8ClampedArray, plain: Uint8ClampedArray, eyes: Uint8ClampedArray) {
  const extra = EYE_BOOST - PHOTO_BOOST;
  for (let index = 0; index < made.length; index += 4) {
    const boost = PHOTO_BOOST + (extra * eyes[index + 3]) / 255;
    for (let channel = 0; channel < 3; channel += 1) {
      const at = index + channel,
        change = made[at] - plain[at];
      made[at] = plain[at] + change * boost;
    }
  }
}
