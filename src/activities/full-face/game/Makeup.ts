import type { Rgb } from "./color";
import { WHITE, hexToRgb, mixPaint, rgba } from "./color";
import type { FaceData } from "./faceData";
import type { Sheet } from "./paper";
import { sheet } from "./paper";
import { brushesOf, enoughOf } from "./brush";
import type { Flaw, Ledger, Reading, Target } from "./grade";
import {
  TONE_SHARE,
  copyLedger,
  flawOf,
  isApplied,
  newLedger,
  pour,
  read,
  spiltCells,
  stepScore,
  wipe,
} from "./grade";
import type { LayerName, Pigment, Product, ProductId, Tip } from "./products";
import { LAYERS, UNDER_EYE_SHARE } from "./products";
import { targetsFor } from "./targets";
import type { FaceArt, ZoneArt } from "./zones";
import {
  HALF_H,
  HALF_W,
  GRADE_CELL,
  GRADE_H,
  GRADE_W,
  HIT_ALPHA,
  LAYER_H,
  LAYER_W,
  SCALE,
} from "./zones";

// 얼굴 위의 화장: 층마다 종이 한 장. 붓은 도장(둥근 그러데이션)을 자리 그림으로 오려 층에 찍는다.
// 손을 떼면 방금 바른 자리만 피부에 스며들고(settle), 펴기는 지나온 자리의 색을 끌어다 얹는다(smudge)

/** 손에 든 것: 바르기 · 펴기 · 지우기 */
export type Tool = "apply" | "smudge" | "erase";

/** 붓 크기: 작게 · 보통 · 크게 */
export const SIZES = [0.5, 1, 1.8] as const;

/** 층이 스며드는 정도: [번지는 너비, 섞이는 양]. 없는 층(반짝이·선·속눈썹·글로스)은 번지지 않는다 */
const SETTLE: Partial<Record<LayerName, readonly [number, number]>> = {
  brow: [4, 0.6],
  base: [14, 0.8],
  cover: [9, 0.75],
  face: [34, 0.95],
  shade: [15, 0.9],
  light: [18, 0.9],
  eye: [4, 0.35],
  lip: [4, 0.45],
};
/** 펴기·지우기 붓의 반지름(840 기준) */
const SMUDGE_RADIUS = 20,
  ERASE_RADIUS = 18;
/** 펴기 한 번에 덜어 옮기는 양 */
const SMUDGE_SHARE = 0.34;
/** 되돌릴 수 있는 획 수(층 한 장씩 기억한다 — 메모리) */
const UNDO_DEPTH = 6;
/** 성긴 표(채점용) */
const GRID = { w: GRADE_W, h: GRADE_H, cell: GRADE_CELL };
/** 주문한 색과 이만큼(rgb 거리) 안이면 그 색으로 친다 */
const TONE_REACH = 70;
/** 접시에 담기는 방울 수 */
const DISH = 6;
/** 반짝이 알갱이의 색 */
const GRAIN: Rgb = [243, 221, 190];
const FULL_TURN = Math.PI * 2;
/** 스며들 때 한 번 줄여 두는 크기(층의 3분의 1) */
const THIRD_W = 350,
  THIRD_H = 467;
/** 화면에 올라오는 색은 장부에 적는 양보다 진하게 찍는다(층마다 몇 배) — 한 번 곱게 지나가도 화장이 눈에 보여야 한다 */
const VIVID: Partial<Record<LayerName, number>> = {
  cover: 1.2,
  shade: 3,
  face: 5.5,
  light: 3,
  brow: 3.4,
  eye: 4.2,
  lip: 2.4,
};
const ROUND: Tip = {},
  GRAIN_TIP: Tip = { hard: 1 };

interface Snapshot {
  layer: LayerName;
  paper: Sheet;
  /** 이 획이 건드릴 수 있는 장부들(획 전): 같은 층에 올라가는 제품 모두 */
  ledgers: [ProductId, Ledger][];
  has: Partial<Record<LayerName, boolean>>;
}

interface StampSpec {
  layer: LayerName;
  zone: ZoneArt;
  x: number;
  y: number;
  radius: number;
  color: Rgb;
  alpha: number;
  mode: GlobalCompositeOperation;
  tip: Tip;
  angle: number;
}

/** 얼굴 위의 화장 한 벌 */
export class Makeup {
  /** 층마다의 종이 */
  readonly layers: Record<LayerName, Sheet>;
  /** 한 번이라도 올라간 층(빈 층은 그리지 않는다) */
  has: Partial<Record<LayerName, boolean>> = {};
  /** 제품마다 찍은 도장 수 — '발랐다'와 한 줄 평을 여기서 센다. 눈·선은 왼쪽·오른쪽도 따로(eyeL…) */
  /** 주문받은 색(제품마다). 이 색에 가깝게 바른 붓질만 색을 맞춘 것으로 친다 */
  wanted: Partial<Record<ProductId, Rgb>> = {};
  /** 접시: 제품마다 담긴 색 */
  readonly dish = new Map<ProductId, Pigment[]>();
  product: Product;
  tool: Tool = "apply";
  /** SIZES 의 몇 번째인가 */
  sizeIndex = 1;

  private readonly brush = sheet(8, 8);
  private readonly kept = sheet(260, 260);
  private readonly small = sheet(LAYER_W, LAYER_H);
  /** 이번 획이 닿은 자리(반 크기) */
  private readonly touch = sheet(HALF_W, HALF_H);
  private readonly before = sheet(LAYER_W, LAYER_H);
  /** 제품마다의 장부: 어디에 얼마나 발랐나('발랐다'는 붓질 수가 아니라 이것으로 본다) */
  private readonly ledgers = new Map<ProductId, Ledger>();
  private readonly targets: ReturnType<typeof targetsFor>;
  private undoStack: Snapshot[] = [];
  private readonly spare: Sheet[] = [];
  private last: { x: number; y: number } | null = null;
  private angle = 0;
  private width = 1;
  private stamps = 0;
  private travelled = 0;

  constructor(
    private readonly face: FaceData,
    private readonly art: FaceArt,
    readonly products: readonly Product[],
  ) {
    const papers = LAYERS.map((name) => [name, sheet(LAYER_W, LAYER_H)] as const);
    this.layers = Object.fromEntries(papers) as Record<LayerName, Sheet>;
    this.product = products[0];
    const zones = { tables: art.fine, above: HIT_ALPHA },
      brushes = brushesOf(products);
    this.targets = targetsFor(face, zones, GRID, brushes);
    this.fillDish();
  }

  /** 붓 크기(배율) */
  get size(): number {
    return SIZES[this.sizeIndex];
  }

  /** 지금 든 붓의 반지름(층 좌표) */
  get radius(): number {
    const base = this.tool === "apply" ? this.product.radius : ERASE_RADIUS;
    return base * SCALE * this.size;
  }

  /** 지금 제품의 접시 색(섞인 것). 색이 없는 제품이거나 비었으면 null */
  get paint(): Rgb | null {
    const drops = this.dish.get(this.product.id) ?? [];
    const parts = drops.map((drop) => hexToRgb(drop.hex));
    return mixPaint(parts);
  }

  /** 되돌릴 획이 있나 */
  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  /** 그 제품을 지금까지 어떻게 발랐나 */
  reading(id: ProductId): Reading {
    const product = this.products.find((each) => each.id === id) ?? this.product,
      ledger = this.ledgerOf(id),
      enough = enoughOf(product);
    return read(ledger, this.targets[id], product.need, enough);
  }

  /** 그 제품의 밑그림 */
  target(id: ProductId): Target {
    return this.targets[id];
  }

  /** 그 제품이 밑그림 밖에 묻은 칸들(채점 표의 번호) */
  spilt(id: ProductId): number[] {
    const product = this.products.find((each) => each.id === id) ?? this.product,
      ledger = this.ledgerOf(id),
      enough = enoughOf(product);
    return spiltCells(ledger, this.targets[id], enough);
  }

  /** 발랐나(곱게 발랐는지는 점수가 말한다) */
  isApplied(id: ProductId): boolean {
    const reading = this.reading(id);
    return isApplied(reading);
  }

  /** 그 제품을 얼마나 잘 발랐나(0~100) */
  score(id: ProductId): number {
    const reading = this.reading(id),
      hasTone = this.wanted[id] !== undefined;
    return stepScore(reading, hasTone);
  }

  /** 주문받은 색이 있는데 다른 색으로 발랐나 */
  isOffTone(id: ProductId): boolean {
    const reading = this.reading(id);
    return this.wanted[id] !== undefined && reading.isTouched && reading.tone < TONE_SHARE;
  }

  /** 그 제품에서 가장 아쉬웠던 것(흠잡을 데 없으면 null) */
  flaw(id: ProductId): Flaw {
    const reading = this.reading(id),
      hasTone = this.wanted[id] !== undefined;
    return flawOf(reading, hasTone);
  }

  /** 제품을 든다(바르기로 돌아간다) */
  pick(id: ProductId) {
    const found = this.products.find((product) => product.id === id);
    if (found) this.product = found;
    this.tool = "apply";
  }

  /** 접시에 한 방울(가득 차면 가장 먼저 담은 것이 빠진다) */
  drop(pigment: Pigment) {
    const drops = this.dish.get(this.product.id) ?? [];
    if (drops.length >= DISH) drops.shift();
    drops.push(pigment);
    this.dish.set(this.product.id, drops);
    this.tool = "apply";
  }

  /** 접시를 비우고 그 색 하나만 담는다 */
  only(pigment: Pigment) {
    this.dish.set(this.product.id, [pigment]);
    this.tool = "apply";
  }

  /** 획을 시작한다 — 되돌릴 수 있게 그 층을 기억해 둔다 */
  begin() {
    this.remember();
    this.last = null;
    this.width = 1;
    this.stamps = 0;
    this.travelled = 0;
    this.touch.ctx.clearRect(0, 0, LAYER_W, LAYER_H);
  }

  /** (x, y) 까지 긋는다(층 좌표) */
  strokeTo(x: number, y: number) {
    const from = this.last ?? { x, y },
      product = this.product,
      isApplying = this.tool === "apply";
    const radius = this.radius;
    const spacing = isApplying && product.grains ? 0.5 : 0.3,
      stepWanted = radius * spacing,
      step = Math.max(0.8, stepWanted);
    const dx = x - from.x,
      dy = y - from.y,
      length = Math.hypot(dx, dy),
      stampsWanted = length / step,
      rawCount = Math.round(stampsWanted),
      count = Math.max(1, rawCount);
    if (length > 1.5) this.angle = Math.atan2(dy, dx);
    // 펜은 천천히 그으면 굵고 빨리 빼면 가늘다. 첫 부분은 가늘게 들어간다
    const isPen = isApplying && product.isTapered === true;
    const speedWidth = 1.3 - length / (radius * 9),
      slowed = Math.min(1.2, speedWidth),
      wanted = isPen ? Math.max(0.4, slowed) : 1;
    const jitter = isApplying && product.scatter ? radius * product.scatter : 0;
    const settle = SETTLE[product.layer],
      reach = settle ? settle[0] * 1.5 : 0,
      touched = radius + reach;
    let previous = from;
    for (let i = 1; i <= count; i += 1) {
      const share = i / count,
        here = { x: from.x + (x - from.x) * share, y: from.y + (y - from.y) * share };
      this.width += (wanted - this.width) * 0.25;
      this.stamps += 1;
      this.travelled += length / count;
      const lead = 0.45 + this.stamps * 0.07,
        entering = Math.min(1, lead),
        scale = isPen ? this.width * entering : 1;
      this.markTouched(here.x, here.y, touched);
      if (this.tool === "erase") this.erase(here.x, here.y);
      else if (this.tool === "smudge") this.smudge(previous, here);
      else {
        const px = here.x + (Math.random() - 0.5) * jitter,
          py = here.y + (Math.random() - 0.5) * jitter;
        this.apply(px, py, scale);
      }
      previous = here;
    }
    this.last = { x, y };
  }

  /** 톡 누른 것: 제품마다 정해진 수만큼 한 자리에 찍는다 */
  tap(x: number, y: number) {
    this.strokeTo(x, y);
    if (this.tool !== "apply") return;
    const extra = (this.product.tap ?? 2) - 1;
    for (let i = 0; i < extra; i += 1) this.strokeTo(x, y);
  }

  /** 획을 끝낸다: 펜은 가던 쪽으로 꼬리를 빼고, 바른 자리는 피부에 스며든다 */
  end() {
    const product = this.product,
      last = this.last;
    if (this.tool === "apply" && product.isTapered && last && this.stamps > 6) {
      const radius = this.radius,
        steps = 6;
      for (let i = 1; i <= steps; i += 1) {
        const reach = radius * 0.32 * i,
          thin = this.width * (1 - i / (steps + 1));
        const x = last.x + Math.cos(this.angle) * reach,
          y = last.y + Math.sin(this.angle) * reach;
        this.apply(x, y, thin);
      }
    }
    if (this.tool !== "erase") this.settle(product.layer);
    this.last = null;
  }

  /** 시작만 하고 그리지 않은 획을 물린다(두 손가락으로 바뀌었을 때) */
  cancel() {
    this.last = null;
    this.undo();
  }

  /** 마지막 획을 되돌린다 */
  undo() {
    const snapshot = this.undoStack.pop();
    if (!snapshot) return;
    const { ctx } = this.layers[snapshot.layer];
    ctx.globalCompositeOperation = "copy";
    ctx.globalAlpha = 1;
    ctx.drawImage(snapshot.paper.canvas, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    this.has = snapshot.has;
    for (const [id, ledger] of snapshot.ledgers) this.ledgers.set(id, ledger);
    this.spare.push(snapshot.paper);
  }

  /** 그 제품만 다시 바르게 비운다: 그 층과 장부를 지우고 붓을 쥐여 준다(되돌리기로 무를 수 있다) */
  redo(id: ProductId) {
    this.pick(id);
    this.remember();
    const layer = this.product.layer;
    this.layers[layer].ctx.clearRect(0, 0, LAYER_W, LAYER_H);
    this.has = { ...this.has, [layer]: false };
    for (const product of this.sharing(layer)) {
      const blank = newLedger(GRID);
      this.ledgers.set(product.id, blank);
    }
  }

  /** 민낯으로: 모든 층을 지우고 접시를 처음대로 */
  reset() {
    for (const name of LAYERS) this.layers[name].ctx.clearRect(0, 0, LAYER_W, LAYER_H);
    this.has = {};
    this.ledgers.clear();
    this.wanted = {};
    for (const snapshot of this.undoStack) this.spare.push(snapshot.paper);
    this.undoStack = [];
    this.tool = "apply";
    this.sizeIndex = 1;
    this.product = this.products[0];
    this.fillDish();
  }

  /* ─── 내부 ─────────────────────────── */

  private ledgerOf(id: ProductId): Ledger {
    const known = this.ledgers.get(id);
    if (known) return known;
    const made = newLedger(GRID);
    this.ledgers.set(id, made);
    return made;
  }

  // 같은 층에 올라가는 제품들(지우개는 그 층을 통째로 지우므로 장부도 같이 지운다)
  private sharing(layer: LayerName): Product[] {
    return this.products.filter((product) => product.layer === layer);
  }

  private fillDish() {
    this.dish.clear();
    for (const product of this.products) {
      const first = product.pigments[product.first],
        drops = first ? [first] : [];
      this.dish.set(product.id, drops);
    }
  }

  private remember() {
    // 큰 종이를 획마다 새로 만들면 폰의 캔버스 메모리가 금방 찬다 — 쓰고 난 종이를 돌려 쓴다
    const layer = this.product.layer,
      paper = this.spare.pop() ?? sheet(LAYER_W, LAYER_H);
    paper.ctx.globalCompositeOperation = "copy";
    paper.ctx.drawImage(this.layers[layer].canvas, 0, 0);
    const has = { ...this.has };
    const ledgers = this.sharing(layer).map((product): [ProductId, Ledger] => {
      const ledger = this.ledgerOf(product.id);
      return [product.id, copyLedger(ledger)];
    });
    this.undoStack.push({ layer, paper, ledgers, has });
    if (this.undoStack.length <= UNDO_DEPTH) return;
    const oldest = this.undoStack.shift();
    if (oldest) this.spare.push(oldest.paper);
  }

  // 제품 도장 하나. 같은 층에 반투명으로 얹으므로 먼저 바른 색과 얼굴 위에서 섞인다
  private apply(x: number, y: number, scale: number) {
    const product = this.product,
      radius = product.radius * SCALE * this.size,
      zone = this.art.zones[product.zone];
    const hasColors = product.pigments.length > 0,
      paint = this.paint;
    if (hasColors && !paint) return;
    const color = paint ?? WHITE;
    const side = x < LAYER_W / 2 ? "L" : "R";
    let amount = 1;
    if (product.grains) {
      for (let i = 0; i < product.grains; i += 1) this.grain(x, y, radius);
    } else {
      const tip = product.tip ?? ROUND,
        angle = tip.isFollowing ? this.angle : 0;
      const worn = product.fade ? 1 - this.travelled / (radius * product.fade) : 1,
        left = Math.max(0.05, worn);
      let alpha = product.flow * left;
      if (product.id === "eye") {
        const eye = this.face.eyes[side === "L" ? 0 : 1],
          lowerLid = eye.center[1] + eye.width * 0.08;
        if (y > lowerLid) alpha *= UNDER_EYE_SHARE;
      }
      amount = alpha;
      const vivid = alpha * (VIVID[product.layer] ?? 1),
        seen = Math.min(1, vivid);
      const spec: StampSpec = {
        layer: product.layer,
        zone,
        x,
        y,
        radius: radius * scale,
        color,
        alpha: seen,
        mode: "source-over",
        tip,
        angle,
      };
      this.stamp(spec);
    }
    this.has[product.layer] = true;
    // 장부에는 붓이 지나간 대로 적는다. 자리 그림 밖이라 색이 안 올라가도 밑그림 밖을 문지른 것은 문지른 것이다
    const wanted = this.wanted[product.id],
      isToned = !wanted || isClose(color, wanted),
      ledger = this.ledgerOf(product.id),
      reach = radius * scale;
    pour(ledger, GRID, { x, y, radius: reach, amount, isToned });
  }

  // 반짝이 한 알: 붓 자리 안 아무 데나, 가끔 큰 알
  private grain(x: number, y: number, radius: number) {
    const turn = Math.random() * Math.PI * 2,
      spot = Math.random(),
      away = Math.sqrt(spot) * radius;
    const isBig = Math.random() < 0.06,
      fine = 0.3 + Math.random() * 0.4,
      size = (isBig ? 1.3 : fine) * SCALE;
    const spec: StampSpec = {
      layer: "glitter",
      zone: this.art.zones.any,
      x: x + Math.cos(turn) * away,
      y: y + Math.sin(turn) * away,
      radius: size,
      color: GRAIN,
      alpha: 0.9,
      mode: "source-over",
      tip: GRAIN_TIP,
      angle: 0,
    };
    this.stamp(spec);
  }

  // 지우기는 지금 든 제품의 층만 건드린다
  private erase(x: number, y: number) {
    const radius = ERASE_RADIUS * SCALE * this.size;
    // 지운 만큼 바른 양도 준다(다 지우고도 '발랐다'로 남지 않게)
    for (const product of this.sharing(this.product.layer)) {
      const ledger = this.ledgerOf(product.id);
      wipe(ledger, GRID, { x, y, radius });
    }
    const spec: StampSpec = {
      layer: this.product.layer,
      zone: this.art.zones.any,
      x,
      y,
      radius,
      color: WHITE,
      alpha: 0.4,
      mode: "destination-out",
      tip: ROUND,
      angle: 0,
    };
    this.stamp(spec);
  }

  // 펴기: 지금 자리의 색을 조금 덜고, 지나온 자리의 조각을 끌어다 얹는다. 두 색의 경계를 문지르면 섞인다
  private smudge(from: { x: number; y: number }, to: { x: number; y: number }) {
    const radius = SMUDGE_RADIUS * SCALE * this.size,
      diameter = radius * 2,
      size = Math.ceil(diameter),
      fromX = from.x - radius,
      fromY = from.y - radius,
      toX = to.x - radius,
      toY = to.y - radius,
      layer = this.layers[this.product.layer],
      ctx = this.clearBrush(size);
    ctx.drawImage(layer.canvas, fromX, fromY, size, size, 0, 0, size, size);
    const fall = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
    fall.addColorStop(0, `rgba(0,0,0,${SMUDGE_SHARE})`);
    fall.addColorStop(0.5, `rgba(0,0,0,${SMUDGE_SHARE * 0.55})`);
    fall.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = fall;
    ctx.fillRect(0, 0, size, size);
    this.cutToZone(ctx, this.art.zones[this.product.zone], toX, toY, size);
    this.kept.ctx.clearRect(0, 0, size, size);
    this.kept.ctx.drawImage(this.brush.canvas, 0, 0, size, size, 0, 0, size, size);
    const lift: StampSpec = {
      layer: this.product.layer,
      zone: this.art.zones.any,
      x: to.x,
      y: to.y,
      radius,
      color: WHITE,
      alpha: SMUDGE_SHARE,
      mode: "destination-out",
      tip: ROUND,
      angle: 0,
    };
    this.stamp(lift);
    layer.ctx.globalCompositeOperation = "lighter";
    layer.ctx.drawImage(this.kept.canvas, 0, 0, size, size, toX, toY, size, size);
    layer.ctx.globalCompositeOperation = "source-over";
  }

  // 붓 도장 하나를 자리 그림으로 오려 층에 찍는다
  private stamp(spec: StampSpec) {
    const { radius, color, alpha, tip } = spec;
    const diameter = radius * 2,
      size = Math.ceil(diameter),
      ctx = this.clearBrush(size),
      hard = tip.hard ?? 0,
      left = spec.x - radius,
      top = spec.y - radius;
    ctx.translate(radius, radius);
    if (spec.angle) ctx.rotate(spec.angle);
    if (tip.flat) ctx.scale(1, tip.flat);
    const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    const core = rgba(color, alpha),
      shoulderAlpha = alpha * (0.55 + hard * 0.45),
      shoulderAt = 0.5 + hard * 0.42,
      shoulder = rgba(color, shoulderAlpha),
      edge = rgba(color, 0);
    fill.addColorStop(0, core);
    fill.addColorStop(shoulderAt, shoulder);
    fill.addColorStop(1, edge);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, FULL_TURN);
    ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-in";
    this.cutToZone(ctx, spec.zone, left, top, size);
    const target = this.layers[spec.layer].ctx;
    target.globalCompositeOperation = spec.mode;
    target.drawImage(this.brush.canvas, 0, 0, size, size, left, top, size, size);
    target.globalCompositeOperation = "source-over";
  }

  // 붓 종이를 비워 돌려준다(작으면 키운다)
  private clearBrush(size: number): CanvasRenderingContext2D {
    const { canvas, ctx } = this.brush;
    if (canvas.width < size) {
      canvas.width = size;
      canvas.height = size;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    return ctx;
  }

  // 자리 그림은 크기가 제각각이라(메모리) 층 좌표를 그 그림의 좌표로 바꿔서 오린다. ctx 의 합성 방식은 부른 쪽이 정한다
  private cutToZone(
    ctx: CanvasRenderingContext2D,
    zone: ZoneArt,
    x: number,
    y: number,
    size: number,
  ) {
    const ratio = zone.width / LAYER_W,
      sx = x * ratio,
      sy = y * ratio,
      span = size * ratio;
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(zone, sx, sy, span, span, 0, 0, size, size);
  }

  private markTouched(x: number, y: number, radius: number) {
    const { ctx } = this.touch,
      reach = radius * 1.25,
      cx = x / 2,
      cy = y / 2,
      inner = reach * 0.45,
      span = reach * 2;
    const fall = ctx.createRadialGradient(cx, cy, inner, cx, cy, reach);
    fall.addColorStop(0, "#fff");
    fall.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = fall;
    const left = cx - reach,
      top = cy - reach;
    ctx.fillRect(left, top, span, span);
  }

  // 손을 떼면 방금 바른 자리만 스며든다. 층 전체를 다시 흐리면 먼저 그린 콧대 선과 빛이 덧바를 때마다 지워진다
  private settle(name: LayerName) {
    const setting = SETTLE[name];
    if (!setting) return;
    const layer = this.layers[name],
      { ctx } = layer,
      before = this.before.ctx,
      small = this.small.ctx;
    // 닿지 않은 자리는 그대로 남길 것
    before.globalCompositeOperation = "copy";
    before.globalAlpha = 1;
    before.drawImage(layer.canvas, 0, 0);
    before.globalCompositeOperation = "destination-out";
    before.drawImage(this.touch.canvas, 0, 0, LAYER_W, LAYER_H);
    before.globalCompositeOperation = "source-over";
    // 작게 줄였다 키우면 번진다
    const sizeShare = Math.min(1.3, this.size),
      spreadWanted = setting[0] * sizeShare,
      spread = Math.max(3, spreadWanted),
      mixing = setting[1];
    const tinyWide = LAYER_W / spread,
      tinyTall = LAYER_H / spread,
      tinyW = Math.ceil(tinyWide),
      tinyH = Math.ceil(tinyTall),
      thirdW = THIRD_W,
      thirdH = THIRD_H,
      tinyX = thirdW + 1,
      clearW = tinyW + 2,
      clearH = tinyH + 2;
    small.globalCompositeOperation = "source-over";
    small.globalAlpha = 1;
    small.imageSmoothingQuality = "high";
    small.clearRect(0, 0, LAYER_W, LAYER_H);
    small.drawImage(layer.canvas, 0, 0, thirdW, thirdH);
    small.clearRect(thirdW, 0, clearW, clearH);
    small.drawImage(this.small.canvas, 0, 0, thirdW, thirdH, tinyX, 0, tinyW, tinyH);
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(0,0,0,${mixing})`;
    ctx.fillRect(0, 0, LAYER_W, LAYER_H);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = mixing;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.small.canvas, tinyX, 0, tinyW, tinyH, 0, 0, LAYER_W, LAYER_H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-in";
    if (name === "lip") ctx.drawImage(this.art.zones.lip, 0, 0, LAYER_W, LAYER_H);
    ctx.drawImage(this.touch.canvas, 0, 0, LAYER_W, LAYER_H);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(this.before.canvas, 0, 0);
    ctx.globalCompositeOperation = "source-over";
  }
}

/* ─── 내부 ─────────────────────────── */

// 주문한 색에 가까운가(접시에서 섞은 색도 가까우면 친다)
function isClose(color: Rgb, wanted: Rgb): boolean {
  const red = color[0] - wanted[0],
    green = color[1] - wanted[1],
    blue = color[2] - wanted[2],
    far = Math.hypot(red, green, blue);
  return far <= TONE_REACH;
}
