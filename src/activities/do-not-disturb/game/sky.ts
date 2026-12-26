import * as THREE from "three";

import { DUSK_LOW, DUSK_TOP, MOON, NIGHT_LOW, NIGHT_TOP, TOWN, TOWN_LIGHT } from "./palette";

// 창밖: 저녁 하늘이 밤하늘로 바뀌고, 건물들 뒤에서 초승달이 떠오른다. 달은 알림을 끈 만큼 올라와서
// 다 끄면 창 한가운데에서 환하게 켜진다 — '방해 금지'의 그 달이다

/** 달이 뜨기 시작하는 높이와 다 뜬 높이(창 가운데에서, m) */
const MOON_LOW = -0.5,
  MOON_HIGH = 0.3;
/** 건물들의 높이(m) */
const TOWN_HEIGHT = 0.46;

/** 창밖 풍경 */
export class Sky {
  readonly root = new THREE.Group();
  private readonly dusk: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly dark: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly town: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly moon: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>;
  private readonly halo: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly maps: THREE.CanvasTexture[] = [];
  private time = 0;

  constructor(width: number, height: number) {
    const pane = new THREE.PlaneGeometry(width, height);
    const duskMap = this.paint(8, 128, (pen) => fillSky(pen, DUSK_TOP, DUSK_LOW, 0)),
      darkMap = this.paint(128, 128, (pen) => fillSky(pen, NIGHT_TOP, NIGHT_LOW, 26)),
      townMap = this.paint(256, 128, fillTown),
      haloMap = this.paint(128, 128, fillHalo);
    const duskPaint = new THREE.MeshBasicMaterial({ map: duskMap });
    this.dusk = new THREE.Mesh(pane, duskPaint);
    this.dark = new THREE.Mesh(
      pane,
      new THREE.MeshBasicMaterial({ map: darkMap, transparent: true, opacity: 0 }),
    );
    this.dark.position.z = 0.002;
    const halo = new THREE.CircleGeometry(0.42, 32);
    this.halo = new THREE.Mesh(
      halo,
      new THREE.MeshBasicMaterial({
        map: haloMap,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.halo.position.z = 0.004;
    const moonShape = crescent(0.17),
      moonPaint = new THREE.MeshBasicMaterial({ color: MOON });
    this.moon = new THREE.Mesh(moonShape, moonPaint);
    this.moon.position.z = 0.006;
    const strip = new THREE.PlaneGeometry(width, TOWN_HEIGHT);
    this.town = new THREE.Mesh(
      strip,
      new THREE.MeshBasicMaterial({ map: townMap, transparent: true }),
    );
    // 창의 아래 가장자리에 붙인다
    const townY = (TOWN_HEIGHT - height) / 2;
    this.town.position.set(0, townY, 0.008);
    this.root.add(this.dusk, this.dark, this.halo, this.moon, this.town);
  }

  /** 한 프레임: night(0..1)만큼 밤이 깊고 달이 오른다. glow(0..1)면 달이 환해진다 */
  update(dt: number, night: number, glow: number) {
    this.time += dt;
    // 밤은 달보다 먼저 온다
    const dark = night * 1.5;
    this.dark.material.opacity = dark < 1 ? dark : 1;
    const height = MOON_LOW + (MOON_HIGH - MOON_LOW) * night;
    const beat = this.time * 2.4,
      breath = Math.sin(beat) * 0.03 * glow,
      size = 1 + 0.5 * glow + breath;
    this.moon.position.set(0.1, height, 0.006);
    this.moon.scale.setScalar(size);
    this.halo.position.set(0.1, height, 0.004);
    this.halo.scale.setScalar(size);
    this.halo.material.opacity = 0.25 * night + 0.6 * glow;
  }

  /** 치운다 */
  dispose() {
    for (const mesh of [this.dusk, this.dark, this.town, this.moon, this.halo]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const map of this.maps) map.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private paint(
    width: number,
    height: number,
    draw: (pen: CanvasRenderingContext2D) => void,
  ): THREE.CanvasTexture {
    const pad = document.createElement("canvas");
    pad.width = width;
    pad.height = height;
    const pen = pad.getContext("2d");
    if (pen) draw(pen);
    const map = new THREE.CanvasTexture(pad);
    map.colorSpace = THREE.SRGBColorSpace;
    this.maps.push(map);
    return map;
  }
}

/* ─── 내부 ─────────────────────────── */

// 초승달: 큰 원에서 옆으로 비킨 원을 파낸 모양
function crescent(radius: number): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  const outer = Math.PI * 0.62,
    inner = Math.PI * 0.7;
  const biteX = radius * 0.42,
    bite = radius * 0.86;
  shape.absarc(0, 0, radius, -outer, outer, true);
  shape.absarc(biteX, 0, bite, inner, -inner, false);
  const geometry = new THREE.ShapeGeometry(shape, 24);
  geometry.rotateZ(-0.5);
  return geometry;
}

function fillSky(pen: CanvasRenderingContext2D, top: string, low: string, stars: number) {
  const { width, height } = pen.canvas;
  const fade = pen.createLinearGradient(0, 0, 0, height);
  fade.addColorStop(0, top);
  fade.addColorStop(1, low);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = "#ffffff";
  for (let i = 0; i < stars; i += 1) {
    // 늘 같은 자리의 별(무작위가 아니라 무늬)
    const x = (i * 53) % width,
      y = (i * 37) % (height * 0.62),
      size = 1 + (i % 3) * 0.5;
    pen.globalAlpha = 0.5 + (i % 4) * 0.15;
    pen.fillRect(x, y, size, size);
  }
  pen.globalAlpha = 1;
}

// 건물들의 그림자와 불 켜진 창 몇 개
function fillTown(pen: CanvasRenderingContext2D) {
  const { width, height } = pen.canvas;
  const towers = [0.5, 0.82, 0.62, 0.95, 0.44, 0.7, 0.56, 0.88, 0.4, 0.66];
  const each = width / towers.length;
  towers.forEach((tall, i) => {
    const left = i * each,
      top = height * (1 - tall);
    pen.fillStyle = TOWN;
    // 옆 건물과의 틈이 보이지 않게 한 점 넓게
    const wide = each + 1,
      tallPx = height - top;
    pen.fillRect(left, top, wide, tallPx);
    pen.fillStyle = TOWN_LIGHT;
    for (let row = 0; row < 5; row += 1)
      for (let col = 0; col < 2; col += 1) {
        const isLit = (i * 7 + row * 3 + col * 5) % 4 === 0;
        const x = left + 6 + col * 10,
          y = top + 8 + row * 13;
        if (isLit) pen.fillRect(x, y, 5, 6);
      }
  });
}

function fillHalo(pen: CanvasRenderingContext2D) {
  const fade = pen.createRadialGradient(64, 64, 6, 64, 64, 64);
  fade.addColorStop(0, "rgba(255,240,170,1)");
  fade.addColorStop(1, "rgba(255,240,170,0)");
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 128, 128);
}
