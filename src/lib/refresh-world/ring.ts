import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// 섬 둘레를 도는 게임 고리: 게임마다 두툼한 타일 하나. 밀면 돌고, 놓으면 가장 가까운 타일이 앞에 와서 선다.
// 앞의 타일은 커지고 뒤로 갈수록 위로 떠올라 섬 너머로 보인다

/** 고리에 거는 게임 하나 */
export interface RingGame {
  /** 타일 그림 주소(없으면 빈 타일) */
  picture: string | null;
  /** 깬 게임인가(타일 테두리에 도장 색이 돈다) */
  isDone: boolean;
}

/** 고리의 반지름, 타일 한 변과 두께(m) */
const RADIUS = 2.25,
  TILE = 0.56,
  THICK = 0.1;
/** 앞 타일의 높이와, 뒤로 가며 떠오르는 높이 */
const FRONT_Y = -0.92,
  BACK_RISE = 1.5;
/** 타일 사이가 이보다 벌어지지 않게(라디안) — 게임이 몇 개뿐이어도 앞에 모여 선다 */
const MAX_STEP = 0.42;
/** 앞에 온 타일이 커지는 배수 */
const FRONT_SCALE = 1.42;
/** 타일 옆면 색: 아직(흰색)과 깬 것(짙은 초록) */
const EDGE = 0xffffff,
  EDGE_DONE = 0x08341e;
/** 흰 바탕 그림에 입히는 타일 바탕색들(차례로 돌려 쓴다) */
const TINTS = [0xffd9ea, 0xd8ecff, 0xfff0b8, 0xe2dcff, 0xd3f5e3, 0xffdcc4] as const;
/** 그림의 네 귀가 모두 이보다 밝으면 흰 바탕으로 본다(0..255) */
const PAPER_WHITE = 238;
/** 놓은 뒤 제자리를 찾아가는 빠르기 */
const SETTLE = 7;

/** 게임 고리 */
export class GameRing {
  readonly group = new THREE.Group();
  /** 앞에 온 게임의 차례 */
  front = 0;
  private readonly tiles: THREE.Mesh[] = [];
  private readonly step: number;
  private angle = 0;
  private aim = 0;
  private isHeld = false;
  private readonly geometry = new RoundedBoxGeometry(TILE, TILE, THICK, 4, 0.05);
  private readonly loader = new THREE.TextureLoader();

  constructor(
    private readonly games: readonly RingGame[],
    private readonly onFront: (index: number) => void,
  ) {
    const even = (Math.PI * 2) / Math.max(1, games.length);
    this.step = Math.min(MAX_STEP, even);
    games.forEach((game, i) => this.addTile(game, TINTS[i % TINTS.length]));
  }

  /** 손으로 돌린다(라디안) */
  turn(by: number) {
    this.isHeld = true;
    this.angle += by;
    this.aim = this.angle;
  }

  /** 손을 뗐다: 밀던 빠르기(라디안/초)만큼 더 가서 가장 가까운 타일에 선다 */
  release(speed: number) {
    // 돌리지 않고 뗐으면(톡 누름) 방금 부른 타일로 가던 길을 그대로 간다
    if (!this.isHeld) return;
    this.isHeld = false;
    const reach = this.angle + speed * 0.28;
    const steps = -reach / this.step,
      index = Math.round(steps);
    this.aim = -index * this.step;
    this.keepInside();
  }

  /** 옆 타일로(+1 다음, -1 앞) */
  go(by: number) {
    this.aim -= by * this.step;
    this.isHeld = false;
    this.keepInside();
  }

  /** 그 타일을 앞으로 부른다 — 가까운 쪽으로 돈다 */
  call(index: number) {
    const count = this.games.length;
    // 도는 중이면 아직 앞에 온 타일이 아니라 가고 있는 타일에서 센다
    const steps = -this.aim / this.step,
      raw = Math.round(steps),
      bound = ((raw % count) + count) % count;
    let by = index - bound;
    if (this.isClosed) {
      if (by > count / 2) by -= count;
      if (by < -count / 2) by += count;
    }
    this.go(by);
  }

  /** 광선에 걸린 타일의 차례. 없으면 null */
  hit(ray: THREE.Raycaster): number | null {
    const hits = ray.intersectObjects(this.tiles, false);
    return hits.length > 0 ? this.tiles.indexOf(hits[0].object as THREE.Mesh) : null;
  }

  update(dt: number, time: number) {
    if (this.tiles.length === 0) return;
    if (!this.isHeld) {
      const ease = -SETTLE * dt;
      this.angle += (this.aim - this.angle) * (1 - Math.exp(ease));
    }
    this.tiles.forEach((tile, i) => this.place(tile, i, time));
    this.noteFront();
  }

  dispose() {
    this.geometry.dispose();
    for (const tile of this.tiles) {
      for (const m of tile.material as (THREE.MeshStandardMaterial | THREE.MeshBasicMaterial)[]) {
        m.map?.dispose();
        m.dispose();
      }
    }
    this.group.removeFromParent();
  }

  // 타일이 한 바퀴를 채우나(적으면 부채꼴이라 끝이 있다)
  private get isClosed(): boolean {
    return this.step < MAX_STEP;
  }

  private keepInside() {
    if (this.isClosed) return;
    const last = -(this.games.length - 1) * this.step;
    const kept = Math.max(last, this.aim);
    this.aim = Math.min(0, kept);
  }

  private place(tile: THREE.Mesh, i: number, time: number) {
    const turn = i * this.step + this.angle,
      near = Math.cos(turn),
      side = Math.sin(turn);
    const off = Math.atan2(side, near),
      close = 1 - Math.abs(off) / this.step,
      lead = Math.max(0, close);
    const phase = time * 1.4 + i * 1.7,
      bob = Math.sin(phase) * 0.03;
    const rise = ((1 - near) / 2) * BACK_RISE;
    const x = side * RADIUS,
      y = FRONT_Y + rise + bob + lead * 0.12,
      z = near * RADIUS;
    tile.position.set(x, y, z);
    // 고리를 따라 살짝 비틀려 두께가 보인다. 앞에 오면 똑바로 선다
    tile.rotation.y = side * 0.55;
    tile.rotation.x = -0.12;
    const scale = 1 + lead * (FRONT_SCALE - 1);
    tile.scale.setScalar(scale);
  }

  private noteFront() {
    const count = this.games.length,
      steps = -this.angle / this.step,
      raw = Math.round(steps),
      index = ((raw % count) + count) % count;
    if (index === this.front) return;
    this.front = index;
    this.onFront(index);
  }

  private addTile(game: RingGame, tint: number) {
    const edge = new THREE.MeshStandardMaterial({
      color: game.isDone ? EDGE_DONE : EDGE,
      roughness: 0.35,
    });
    // 그림은 빛을 받지 않는다 — 무대의 밝은 빛에 색이 날아가지 않게
    const face = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    if (game.picture) {
      this.loader.load(game.picture, (map) => {
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 4;
        face.map = map;
        if (hasWhitePaper(map.image as HTMLImageElement)) face.color.set(tint);
        face.needsUpdate = true;
      });
    }
    // 상자의 여섯 면: 옆 넷, 앞(그림), 뒤
    const tile = new THREE.Mesh(this.geometry, [edge, edge, edge, edge, face, edge]);
    this.tiles.push(tile);
    this.group.add(tile);
  }
}

/* ─── 내부 ─────────────────────────── */

// 네 귀가 모두 흰 그림인가(오려 낸 물건 하나가 흰 바탕에 놓인 그림)
function hasWhitePaper(image: HTMLImageElement): boolean {
  const pad = document.createElement("canvas");
  pad.width = 8;
  pad.height = 8;
  const pen = pad.getContext("2d");
  if (!pen) return false;
  pen.drawImage(image, 0, 0, 8, 8);
  const { data } = pen.getImageData(0, 0, 8, 8);
  return [0, 7, 56, 63].every((at) => {
    const first = at * 4;
    const [red, green, blue] = data.slice(first);
    return Math.min(red, green, blue) > PAPER_WHITE;
  });
}
