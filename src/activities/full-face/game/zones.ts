import type { FaceData } from "./faceData";
import type { Sheet } from "./paper";
import { loadImage, sheet } from "./paper";
import type { ZoneName } from "./products";

// 바를 수 있는 자리 그림(알파가 자리다)과 얼굴 위에 얹는 그림들. 받은 그림에서 몇 장은 합쳐 만든다

/** 층 그림의 크기 */
export const LAYER_W = 1050;
/** 층 그림의 높이 */
export const LAYER_H = 1400;
/** 붓 크기를 적은 기준(840 너비)에서 층 그림으로 옮기는 배율 */
export const SCALE = LAYER_W / 840;
/** 반 크기 종이(자리 그림·닿은 자리) */
export const HALF_W = LAYER_W / 2;
/** 반 크기 종이의 높이 */
export const HALF_H = LAYER_H / 2;

/** 자리 그림 한 장(크기는 제각각이다 — 쓸 때 층 좌표를 그 그림의 좌표로 바꾼다) */
export type ZoneArt = HTMLImageElement | HTMLCanvasElement;

/** 얼굴 하나를 그리는 데 쓰는 그림 모두 */
export interface FaceArt {
  face: HTMLImageElement;
  zones: Record<ZoneName, ZoneArt>;
  /** 윗입술(한 톤 어둡게) */
  lipTop: ZoneArt;
  /** 입술의 물광 */
  gloss: ZoneArt;
  /** 속눈썹 그림 */
  lashArt: ZoneArt;
  /** 자리마다의 성긴 알파 표(10px 칸) — 누른 곳이 그 자리 안인지 본다 */
  hit: Record<ZoneName, Uint8Array>;
  /** 자리마다의 촘촘한 알파 표(5px 칸) — 밑그림과 채점이 쓴다(눈썹·아이라인처럼 가는 자리가 뭉개지지 않게) */
  fine: Record<ZoneName, Uint8Array>;
}

const FILES = [
  "face.jpg",
  "m-lip.png",
  "m-eye.png",
  "m-skin.png",
  "m-liner.png",
  "m-lash.png",
  "gloss.png",
  "lash.png",
  "m-brow.png",
] as const;

/** 성긴 표의 칸 수 */
/** 성긴 표 한 칸의 크기(층 px) */
export const HIT_CELL = 10;
/** 성긴 표의 가로 칸 수 */
export const HIT_W = LAYER_W / HIT_CELL;
/** 성긴 표의 세로 칸 수 */
export const HIT_H = LAYER_H / HIT_CELL;
/** 성긴 표의 칸 수 */
export const HIT_CELLS = HIT_W * HIT_H;
/** 채점 표 한 칸의 크기(층 px) */
export const GRADE_CELL = 5;
/** 채점 표의 가로 칸 수 */
export const GRADE_W = LAYER_W / GRADE_CELL;
/** 채점 표의 세로 칸 수 */
export const GRADE_H = LAYER_H / GRADE_CELL;
/** 이 알파보다 진해야 자리 안이다 */
export const HIT_ALPHA = 24;

/** 얼굴 그림들을 받아 자리 그림을 짓는다. onLoaded 는 한 장 받을 때마다(받은 수, 전체) */
export async function loadFaceArt(
  base: string,
  face: FaceData,
  onLoaded: (done: number, total: number) => void,
): Promise<FaceArt> {
  let done = 0;
  const jobs = FILES.map(async (file) => {
    const image = await loadImage(`${base}/${file}`);
    done += 1;
    onLoaded(done, FILES.length);
    return image;
  });
  const [picture, lip, eye, skin, liner, lash, gloss, lashArt, brow] = await Promise.all(jobs);
  const zones: Record<ZoneName, ZoneArt> = {
    lip,
    eye,
    skin,
    lash,
    brow,
    glow: merged([skin, eye]),
    lineZone: merged([eye, liner]),
    any: merged([skin, eye, lip, liner, lash]),
  };
  const lipTop = upperLip(face);
  const hit = tablesOf(zones, HIT_W, HIT_H),
    fine = tablesOf(zones, GRADE_W, GRADE_H);
  return { face: picture, zones, lipTop, gloss, lashArt, hit, fine };
}

/** 층 좌표 (x, y) 가 그 자리 안인가 */
export function isInZone(art: FaceArt, zone: ZoneName, x: number, y: number): boolean {
  const cellX = x / HIT_CELL,
    cellY = y / HIT_CELL,
    column = Math.floor(cellX),
    row = Math.floor(cellY);
  if (column < 0 || row < 0 || column >= HIT_W || row >= HIT_H) return false;
  return art.hit[zone][row * HIT_W + column] > HIT_ALPHA;
}

/* ─── 내부 ─────────────────────────── */

// 자리 그림 여럿을 반 크기 한 장에 겹친다
function merged(parts: readonly ZoneArt[]): HTMLCanvasElement {
  const half = sheet(HALF_W, HALF_H);
  for (const part of parts) half.ctx.drawImage(part, 0, 0, HALF_W, HALF_H);
  return half.canvas;
}

// 윗입술만 칠한 그림: 입술 둘레의 윗줄과, 두 입꼬리를 잇는 살짝 처진 선 사이
function upperLip(face: FaceData): HTMLCanvasElement {
  const half: Sheet = sheet(HALF_W, HALF_H),
    { ctx } = half;
  const at = (i: number) => ({ x: face.lip[i][0] / 2, y: face.lip[i][1] / 2 });
  const left = at(0),
    right = at(10);
  const lipHeight = face.lipBox[3] - face.lipBox[1];
  const midX = (left.x + right.x) / 2,
    sagY = (left.y + right.y) / 2 + lipHeight * 0.03;
  ctx.fillStyle = "#4A1626";
  ctx.beginPath();
  ctx.moveTo(right.x, right.y);
  for (let i = 11; i < 20; i += 1) {
    const point = at(i);
    ctx.lineTo(point.x, point.y);
  }
  ctx.lineTo(left.x, left.y);
  ctx.quadraticCurveTo(midX, sagY, right.x, right.y);
  ctx.fill();
  return half.canvas;
}

// 자리 그림마다 가로 w × 세로 h 칸의 알파 표
function tablesOf(
  zones: Record<ZoneName, ZoneArt>,
  w: number,
  h: number,
): Record<ZoneName, Uint8Array> {
  const small = sheet(w, h);
  const tableOf = (art: ZoneArt) => {
    small.ctx.clearRect(0, 0, w, h);
    small.ctx.drawImage(art, 0, 0, w, h);
    const { data } = small.ctx.getImageData(0, 0, w, h);
    const size = w * h,
      table = new Uint8Array(size);
    for (let i = 0; i < table.length; i += 1) table[i] = data[i * 4 + 3];
    return table;
  };
  return {
    lip: tableOf(zones.lip),
    eye: tableOf(zones.eye),
    skin: tableOf(zones.skin),
    lash: tableOf(zones.lash),
    brow: tableOf(zones.brow),
    glow: tableOf(zones.glow),
    lineZone: tableOf(zones.lineZone),
    any: tableOf(zones.any),
  };
}
