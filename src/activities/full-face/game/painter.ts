import { hexToRgb, rgba } from "./color";
import type { FaceData } from "./faceData";
import type { Makeup } from "./Makeup";
import type { Sheet } from "./paper";
import { sheet } from "./paper";
import type { LayerName } from "./products";
import type { View } from "./view";
import type { FaceArt, ZoneArt } from "./zones";
import { HALF_H, HALF_W, LAYER_H, LAYER_W } from "./zones";

// 얼굴 한 장을 그린다: 민낯 위에 층을 바르는 순서대로 겹친다.
// 베이스 → 컨실러 → 렌즈 → 음영 → 볼 → 빛 → 눈썹 → 눈 → 입술(글로스가 맨 위) → 반짝이 → 선 → 속눈썹 → 머리

/** 칠하지 않고 고르는 것: 머리 모양과 렌즈 */
export interface Style {
  hair: HTMLImageElement | null;
  lens: Sheet | null;
}

/** 반짝이가 숨 쉬는 빠르기(ms) */
const TWINKLE_MS = 420;
const FULL_TURN = Math.PI * 2;
/** 렌즈 테두리(눈동자보다 살짝 크다)와 그 색 */
const LENS_REACH = 1.08,
  LENS_RIM = "rgba(24,14,12,.55)",
  LENS_RIM_END = "rgba(24,14,12,0)";

/** 쿠션을 바른 자리: 고르게 편 얼굴이 비치는 정도와, 환해지는 정도 */
const BASE_EVEN = 0.7,
  BASE_LIFT = 0.3;
/** 컨실러를 바른 자리: 같은 것 둘 */
const COVER_EVEN = 0.8,
  COVER_LIFT = 0.22;
/** 결을 펼 때 얼굴을 이만큼 줄였다 늘린다(잡티가 뭉개질 만큼, 이목구비는 남을 만큼) */
const SMOOTH_SHRINK = 7;

/** 그림 밖을 채울 때 늘이는 가장자리의 굵기(그림 px) */
const EDGE = 3;

/** 얼굴을 그리는 사람 */
export class Painter {
  private readonly scratch = sheet(LAYER_W, LAYER_H);
  private readonly sparkles: readonly [Sheet, Sheet];
  /** 결을 고르게 편 얼굴: 쿠션·컨실러를 바른 자리에 이것이 비친다(잡티와 그늘이 옅어진다) */
  private readonly smooth = sheet(LAYER_W, LAYER_H);
  private readonly backdrop: string;

  constructor(
    private readonly art: FaceArt,
    private readonly makeup: Makeup,
  ) {
    this.sparkles = [sparkleSheet(), sparkleSheet()];
    smoothInto(this.smooth, art.face);
    this.backdrop = topColor(art.face);
  }

  // 그림의 가장자리 한 줄씩을 바깥으로 늘여 그린다(그림이 화면을 덮는 자리에서는 아무것도 안 보인다)
  private stretchEdges(ctx: CanvasRenderingContext2D, scale: number, view: View) {
    const { face } = this.art,
      left = -view.x * scale,
      top = -view.y * scale,
      wide = LAYER_W * scale,
      tall = LAYER_H * scale,
      far = LAYER_W - EDGE,
      // 이음새가 비치지 않게 그림 밑으로 1px 겹친다
      right = left + wide - 1,
      above = top + 1,
      beside = left + 1;
    if (top > 0) ctx.drawImage(face, 0, 0, LAYER_W, EDGE, left, 0, wide, above);
    if (left <= 0) return;
    ctx.drawImage(face, 0, 0, EDGE, LAYER_H, 0, top, beside, tall);
    ctx.drawImage(face, far, 0, EDGE, LAYER_H, right, top, beside, tall);
    if (top <= 0) return;
    ctx.drawImage(face, 0, 0, EDGE, EDGE, 0, 0, beside, above);
    ctx.drawImage(face, far, 0, EDGE, EDGE, right, 0, beside, above);
  }

  /** view 가 보는 자리를 ctx 의 (0, 0, width, height) 에 그린다. isBare 면 민낯만 */
  draw(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    view: View,
    style: Style,
    isBare: boolean,
    now: number,
  ) {
    const put = (image: CanvasImageSource, mode: GlobalCompositeOperation, alpha: number) => {
      ctx.globalCompositeOperation = mode;
      ctx.globalAlpha = alpha;
      ctx.drawImage(image, view.x, view.y, view.w, view.h, 0, 0, width, height);
    };
    const { layers, has } = this.makeup;
    const lay = (name: LayerName, mode: GlobalCompositeOperation, alpha: number) =>
      put(layers[name].canvas, mode, alpha);
    // 보는 칸이 그림 밖으로 나가면(물러나 잡은 자리) 남는 칸은 그림 가장자리를 늘여 잇는다 — 한 색으로만 채우면 사진의 네모난 끝이 보인다
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.backdrop;
    ctx.fillRect(0, 0, width, height);
    const scale = width / view.w;
    this.stretchEdges(ctx, scale, view);
    put(this.art.face, "source-over", 1);
    if (!isBare) {
      // 쿠션: 바른 자리의 결이 고르게 펴지고 톤이 한 단계 환해진다 — 색만 옅게 얹으면 발랐는지 모른다
      if (has.base) {
        const even = this.cut([[this.smooth.canvas, 1]], "base");
        put(even, "source-over", BASE_EVEN);
        lay("base", "source-over", 0.3);
        lay("base", "soft-light", 0.3);
        lay("base", "screen", BASE_LIFT);
      }
      // 컨실러: 눈 밑 그늘이 펴지고 밝아진다
      if (has.cover) {
        const even = this.cut([[this.smooth.canvas, 1]], "cover");
        put(even, "source-over", COVER_EVEN);
        lay("cover", "source-over", 0.72);
        lay("cover", "screen", COVER_LIFT);
      }
      if (style.lens) {
        put(style.lens.canvas, "multiply", 0.7);
        put(style.lens.canvas, "source-over", 0.5);
      }
      // 음영은 색을 얹지 않고 피부를 한 톤 어둡게만 한다
      if (has.shade) lay("shade", "multiply", 0.78);
      if (has.face) {
        lay("face", "multiply", 0.72);
        lay("face", "color", 0.16);
        lay("face", "source-over", 0.12);
      }
      if (has.light) {
        const pearl = this.cut([[this.sparkles[1].canvas, 1]], "light");
        lay("light", "soft-light", 0.9);
        lay("light", "screen", 0.26);
        put(pearl, "lighter", 0.3);
      }
      if (has.brow) {
        lay("brow", "multiply", 0.75);
        lay("brow", "source-over", 0.3);
      }
      if (has.eye) {
        lay("eye", "multiply", 0.75);
        lay("eye", "color", 0.45);
        lay("eye", "source-over", 0.15);
      }
      if (has.lip) {
        lay("lip", "multiply", 0.5);
        lay("lip", "color", 0.75);
        lay("lip", "source-over", 0.18);
        const upper = this.cut([[this.art.lipTop, 1]], "lip");
        put(upper, "multiply", 0.05);
      }
      if (has.gloss) {
        const shine = this.cut([[this.art.gloss, 1]], "gloss");
        put(shine, "screen", 0.5);
      }
      if (has.glitter) {
        const phase = now / TWINKLE_MS,
          beat = 0.5 + 0.5 * Math.sin(phase),
          first = 0.3 + 0.7 * beat,
          second = 0.3 + 0.7 * (1 - beat);
        lay("glitter", "soft-light", 0.5);
        lay("glitter", "screen", 0.16);
        const twinkle = this.cut(
          [
            [this.sparkles[0].canvas, first],
            [this.sparkles[1].canvas, second],
          ],
          "glitter",
        );
        put(twinkle, "lighter", 0.5);
      }
      if (has.ink) {
        lay("ink", "multiply", 0.9);
        lay("ink", "source-over", 0.7);
      }
      if (has.lash) {
        const lashes = this.cut([[this.art.lashArt, 1]], "lash");
        put(lashes, "source-over", 1);
        put(lashes, "multiply", 0.4);
      }
      // 머리 모양은 맨 위: 앞머리가 화장을 덮는다
      if (style.hair) put(style.hair, "source-over", 1);
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  /* ─── 내부 ─────────────────────────── */

  // 그림들을 겹쳐 그 층이 칠해진 자리만 남긴다(속눈썹 그림·물광·반짝임)
  private cut(parts: readonly (readonly [ZoneArt, number])[], layer: LayerName): HTMLCanvasElement {
    const { canvas, ctx } = this.scratch;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, LAYER_W, LAYER_H);
    for (const [image, alpha] of parts) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(image, 0, 0, LAYER_W, LAYER_H);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(this.makeup.layers[layer].canvas, 0, 0);
    return canvas;
  }
}

/** 렌즈 한 쌍을 그린 종이: 눈동자 둘레에 색을 두르고, 눈꺼풀 밖으로 나가지 않게 눈 모양으로 오린다 */
export function lensSheet(face: FaceData, hex: string): Sheet {
  const paper = sheet(LAYER_W, LAYER_H),
    { ctx } = paper,
    color = hexToRgb(hex);
  const clear = rgba(color, 0),
    soft = rgba(color, 0.38),
    full = rgba(color, 0.6);
  face.iris.forEach(([cx, cy, radius], index) => {
    const reach = radius * LENS_REACH,
      inner = reach * 0.3;
    ctx.save();
    ctx.beginPath();
    for (const [x, y] of face.eyes[index === 0 ? 0 : 1].ring) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.clip();
    const fill = ctx.createRadialGradient(cx, cy, inner, cx, cy, reach);
    fill.addColorStop(0, clear);
    fill.addColorStop(0.45, soft);
    fill.addColorStop(0.78, full);
    fill.addColorStop(0.9, LENS_RIM);
    fill.addColorStop(1, LENS_RIM_END);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy, reach, 0, FULL_TURN);
    ctx.fill();
    ctx.restore();
  });
  return paper;
}

/** 완성 사진의 조명: 얼굴 가운데에 따뜻한 빛, 가장자리는 어둡게, 대비를 조금 올린다 */
export function studioLight(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const centerX = width * 0.5,
    glowY = height * 0.44,
    midY = height * 0.46,
    lowY = height * 0.5;
  const glowIn = width * 0.08,
    glowOut = width * 0.62,
    darkIn = width * 0.42,
    darkOut = width * 0.95;
  const glow = ctx.createRadialGradient(centerX, glowY, glowIn, centerX, midY, glowOut);
  glow.addColorStop(0, "rgba(255,236,214,.5)");
  glow.addColorStop(0.6, "rgba(255,236,214,.12)");
  glow.addColorStop(1, "rgba(255,236,214,0)");
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = 1;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  const dark = ctx.createRadialGradient(centerX, midY, darkIn, centerX, lowY, darkOut);
  dark.addColorStop(0, "rgba(40,22,18,0)");
  dark.addColorStop(1, "rgba(40,22,18,.42)");
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = 0.22;
  ctx.drawImage(ctx.canvas, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
}

/* ─── 내부 ─────────────────────────── */

// 그림 맨 윗줄을 한 점으로 줄여 얻은 색
function topColor(face: CanvasImageSource): string {
  const dot = sheet(1, 1);
  dot.ctx.drawImage(face, 0, 0, LAYER_W, 4, 0, 0, 1, 1);
  const [red, green, blue] = dot.ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${red},${green},${blue})`;
}

// 얼굴을 작게 줄였다 다시 늘려 결을 편다(canvas 의 filter 는 사파리에 없다)
function smoothInto(paper: Sheet, face: CanvasImageSource) {
  const wide = LAYER_W / SMOOTH_SHRINK,
    tall = LAYER_H / SMOOTH_SHRINK,
    width = Math.round(wide),
    height = Math.round(tall),
    small = sheet(width, height);
  small.ctx.imageSmoothingQuality = "high";
  small.ctx.drawImage(face, 0, 0, small.canvas.width, small.canvas.height);
  paper.ctx.imageSmoothingQuality = "high";
  paper.ctx.drawImage(small.canvas, 0, 0, LAYER_W, LAYER_H);
  small.canvas.width = 0;
}

// 반짝임 한 장: 흰 점을 흩뿌린다(두 장을 번갈아 밝혀 숨 쉬게 한다)
function sparkleSheet(): Sheet {
  const paper = sheet(HALF_W, HALF_H),
    { ctx } = paper;
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 5200; i += 1) {
    const x = Math.random() * HALF_W,
      y = Math.random() * HALF_H,
      size = Math.random() < 0.08 ? 1.6 : 0.8;
    ctx.globalAlpha = 0.35 + Math.random() * 0.65;
    ctx.fillRect(x, y, size, size);
  }
  return paper;
}
