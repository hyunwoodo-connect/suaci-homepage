import * as THREE from "three";

import { drawTexture, Solid, toyMaterial } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { createRenderer } from "@/lib/game-kit/view";
import { say } from "@/lib/game-words";

import { FLOORS } from "../goal";
import { FLOOR, HOME_Y } from "./rules";

// 무대: 해 질 녘의 아파트 한 동. 오를수록 노을이 지고 창에 불이 켜지고 별이 뜬다

/** 건물의 폭(m) */
const WALL = 3.9;
/** 카메라: 벽에서 떨어진 거리, 보는 데가 몸보다 위인 만큼, 눈이 보는 데보다 위인 만큼(m) */
const CAMERA = { away: 9.2, lead: 1.25, wideLead: 0.2, rise: 0.9 } as const;
/** 하늘빛의 차례: 높이의 몫마다 위쪽·아래쪽 색과 해의 세기 */
const SKY = [
  { at: 0, top: "#ff9f7a", low: "#ffe0a3", sun: 2.5, air: 1.5 },
  { at: 0.35, top: "#c07ad6", low: "#ffab9a", sun: 2.1, air: 1.35 },
  { at: 0.7, top: "#4a4bb8", low: "#c78be0", sun: 1.5, air: 1.2 },
  { at: 1, top: "#1c2260", low: "#5a57b5", sun: 1.2, air: 1.15 },
] as const;
const PAINTS = ["#ffc9a8", "#ffb3b8", "#e7b6ea", "#bdb6f2", "#a9b9f5"] as const;

/** 벽에 알전구가 걸린 층 */
const LIT_FROM = Array.from({ length: 9 }, (_, i) => FLOORS - 9 + i);

type Draw = (pen: CanvasRenderingContext2D) => void;
const WARM = "#ffe08a",
  SHADE = "#c98a4a";

function fill(pen: CanvasRenderingContext2D, color: string) {
  pen.fillStyle = color;
  pen.fillRect(0, 0, 140, 208);
}

function blob(pen: CanvasRenderingContext2D, x: number, y: number, wide: number, tall: number) {
  pen.beginPath();
  const round = Math.PI * 2;
  pen.ellipse(x, y, wide, tall, 0, 0, round);
  pen.fill();
}

/** 창 안의 모습(140×208): 불 꺼진 집 · 불 켜진 집 · 고양이 · 화분 · 커튼 · 텔레비전 보는 사람 · 스탠드 */
const ROOMS: readonly Draw[] = [
  (pen) => {
    fill(pen, "#7f8fc9");
    pen.fillStyle = "#93a2d8";
    pen.beginPath();
    pen.moveTo(20, 208);
    pen.lineTo(90, 0);
    pen.lineTo(128, 0);
    pen.lineTo(58, 208);
    pen.fill();
  },
  (pen) => fill(pen, WARM),
  (pen) => {
    fill(pen, WARM);
    pen.fillStyle = "#5a4038";
    blob(pen, 70, 186, 34, 44);
    blob(pen, 70, 132, 25, 22);
    for (const side of [-1, 1]) {
      pen.beginPath();
      const outer = 70 + side * 24;
      pen.moveTo(outer, 128);
      const tip = 70 + side * 20;
      pen.lineTo(tip, 98);
      const inner = 70 + side * 4;
      pen.lineTo(inner, 114);
      pen.fill();
    }
    pen.fillStyle = WARM;
    blob(pen, 61, 131, 4, 5);
    blob(pen, 79, 131, 4, 5);
  },
  (pen) => {
    fill(pen, WARM);
    pen.fillStyle = "#58a869";
    for (const [x, y] of [
      [70, 116],
      [48, 136],
      [92, 136],
      [58, 98],
      [84, 100],
    ])
      blob(pen, x, y, 19, 24);
    pen.fillStyle = "#d9774f";
    pen.fillRect(46, 160, 48, 48);
  },
  (pen) => {
    fill(pen, WARM);
    pen.fillStyle = "#ff9d8a";
    pen.fillRect(0, 0, 44, 208);
    pen.fillRect(96, 0, 44, 208);
    pen.fillStyle = "#f08676";
    for (const x of [12, 30, 106, 124]) pen.fillRect(x, 0, 6, 208);
  },
  (pen) => {
    fill(pen, "#9fd6ff");
    pen.fillStyle = "#3f4a78";
    blob(pen, 70, 132, 26, 28);
    pen.beginPath();
    pen.roundRect(30, 156, 80, 70, 24);
    pen.fill();
  },
  (pen) => {
    fill(pen, "#ffeab0");
    pen.fillStyle = SHADE;
    pen.fillRect(66, 110, 8, 98);
    pen.fillStyle = "#ff9d6a";
    pen.beginPath();
    pen.moveTo(48, 66);
    pen.lineTo(92, 66);
    pen.lineTo(112, 118);
    pen.lineTo(28, 118);
    pen.fill();
  },
];

/** 빛과 카메라와 건물 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly sun = new THREE.DirectionalLight("#fff0d8", 2.5);
  private readonly air = new THREE.HemisphereLight("#ffffff", "#ffd9c2", 1.5);
  private readonly top = new THREE.Color();
  private readonly low = new THREE.Color();
  private readonly mix = new THREE.Color();
  private readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly stars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly clouds: THREE.Mesh[] = [];
  private readonly litter: { dispose(): void }[] = [];
  private lookY = 1.2;
  private jolt = 0;
  private close = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = createRenderer(canvas);
    const { sun } = this,
      box = sun.shadow.camera;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    box.left = -3.4;
    box.right = 3.4;
    box.top = 5.4;
    box.bottom = -5.4;
    box.far = 24;
    this.dome = this.sky();
    this.stars = this.starfield();
    this.scene.add(this.air, sun, sun.target, this.dome, this.stars);
    this.building();
    this.street();
    this.rooftop();
    this.resize();
  }

  resize() {
    const width = this.canvas.clientWidth,
      height = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // 세운 화면은 건물의 폭에, 눕힌 화면은 위아래로 디딜 것 서너 개에 맞춘다
    const slope = 2.12 / CAMERA.away / this.camera.aspect,
      half = Math.atan(slope),
      tall = half * 2 * THREE.MathUtils.RAD2DEG;
    const capped = Math.min(56, tall);
    this.camera.fov = Math.max(34, capped);
    this.camera.updateProjectionMatrix();
  }

  /** 화면의 1px 이 벽 앞에서 몇 m 인가 */
  get metersPerPixel(): number {
    const half = (this.camera.fov * THREE.MathUtils.DEG2RAD) / 2,
      tall = Math.tan(half) * CAMERA.away * 2,
      height = Math.max(1, this.canvas.clientHeight);
    return tall / height;
  }

  // 눕힌 화면은 위아래가 좁아 몸을 가운데 가까이 둔다
  private get lead(): number {
    return this.camera.aspect > 1 ? CAMERA.wideLead : CAMERA.lead;
  }

  /** 화면이 짧게 흔들린다 */
  bump(power: number) {
    if (!REDUCED_MOTION) this.jolt = Math.max(this.jolt, power);
  }

  /** 카메라를 y 로 바로 옮긴다(새 판) */
  jumpTo(y: number) {
    this.lookY = y + this.lead;
    this.close = 0;
  }

  /** 몸(y)을 따라간다. isResting: 다 올라와 누웠다 — 가까이 다가간다 */
  follow(y: number, dt: number, time: number, isResting: boolean) {
    const wanted = y + (isResting ? 0.95 : this.lead),
      // 떨어질 때는 빨리, 오를 때는 부드럽게 따라간다
      isFalling = wanted < this.lookY - 1.6,
      slow = isFalling ? 7 : 4.2,
      // 눕힌 화면은 위아래가 좁아 바짝 따라간다 — 높이 뛰어도 머리가 표시줄에 가리지 않는다
      rate = this.camera.aspect > 1 ? 12 : slow;
    const lookFade = -rate * dt,
      lookRate = 1 - Math.exp(lookFade);
    this.lookY += (wanted - this.lookY) * lookRate;
    const near = isResting ? 1 : 0;
    const closeFade = -2.4 * dt,
      closeRate = 1 - Math.exp(closeFade);
    this.close += (near - this.close) * closeRate;
    const calmFade = -9 * dt,
      calm = Math.exp(calmFade);
    this.jolt *= calm;
    const shakePhase = time * 70,
      shake = Math.sin(shakePhase) * this.jolt * 0.06,
      away = CAMERA.away - this.close * 1.7,
      rise = CAMERA.rise + this.close * 0.5;
    const eyeY = this.lookY + rise;
    this.camera.position.set(shake, eyeY, away);
    const lookX = shake * 0.5;
    this.camera.lookAt(lookX, this.lookY, 0);
    const { sun } = this;
    const sunY = this.lookY + 6.5;
    sun.position.set(3.2, sunY, 8);
    sun.target.position.set(0, this.lookY, 0);
    this.paintSky(y);
    this.dome.position.y = this.lookY;
    this.stars.position.y = this.lookY;
    for (const [i, cloud] of this.clouds.entries()) {
      const drift = time * (0.12 + i * 0.02) + i * 3.1;
      cloud.position.x = ((drift + 9) % 18) - 9;
    }
  }

  /** 세계의 자리를 화면의 px 로 */
  project(spot: THREE.Vector3): { x: number; y: number } {
    const at = spot.clone().project(this.camera);
    return {
      x: (at.x * 0.5 + 0.5) * this.canvas.clientWidth,
      y: (0.5 - at.y * 0.5) * this.canvas.clientHeight,
    };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    for (const each of this.litter) each.dispose();
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /* ─── 내부 ─────────────────────────── */

  /** 불러온 모델을 세우고, 나갈 때 같이 치운다 */
  adopt(model: THREE.Group) {
    this.scene.add(model);
    model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      this.keep(node.geometry as THREE.BufferGeometry);
      const skins: THREE.Material[] = [node.material].flat();
      for (const skin of skins) {
        this.keep(skin);
        if (skin instanceof THREE.MeshStandardMaterial && skin.map) this.keep(skin.map);
      }
    });
  }

  private keep<T extends { dispose(): void }>(each: T): T {
    this.litter.push(each);
    return each;
  }

  // 높이에 맞는 하늘빛
  private paintSky(y: number) {
    const climbed = y / HOME_Y,
      share = THREE.MathUtils.clamp(climbed, 0, 1),
      next = SKY.findIndex((each) => each.at >= share),
      to = SKY[Math.max(1, next)],
      nth = Math.max(1, next),
      before = nth - 1,
      from = SKY[before],
      along = (share - from.at) / (to.at - from.at);
    const above = this.mix.set(to.top);
    this.top.set(from.top).lerp(above, along);
    const below = this.mix.set(to.low);
    this.low.set(from.low).lerp(below, along);
    this.sun.intensity = THREE.MathUtils.lerp(from.sun, to.sun, along);
    this.air.intensity = THREE.MathUtils.lerp(from.air, to.air, along);
    this.stars.material.opacity = THREE.MathUtils.smoothstep(share, 0.5, 0.85);
  }

  private sky(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
    const ball = new THREE.SphereGeometry(60, 24, 16),
      shape = this.keep(ball),
      material = this.keep(
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          depthWrite: false,
          uniforms: { top: { value: this.top }, low: { value: this.low } },
          vertexShader:
            "varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
          fragmentShader:
            "uniform vec3 top; uniform vec3 low; varying float h; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(-0.25, 0.4, h)), 1.0); \n#include <colorspace_fragment>\n }",
        }),
      );
    return new THREE.Mesh(shape, material);
  }

  private starfield(): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
    const spots: number[] = [];
    for (let i = 0; i < 160; i += 1) {
      const x = (Math.random() * 2 - 1) * 34,
        y = Math.random() * 46 - 16;
      spots.push(x, y, -34);
    }
    const empty = new THREE.BufferGeometry(),
      shape = this.keep(empty),
      places = new THREE.Float32BufferAttribute(spots, 3);
    shape.setAttribute("position", places);
    const material = this.keep(
      new THREE.PointsMaterial({ color: "#fff6c8", size: 0.32, transparent: true, opacity: 0 }),
    );
    return new THREE.Points(shape, material);
  }

  // 층마다 같은 벽 한 칸을 되풀이하고 색만 다섯 층마다 바꾼다. 창은 따로 — 위로 갈수록 불 켜진 집이 많다
  private building() {
    const plaster = toyMaterial(0.7),
      toy = this.keep(plaster),
      half = FLOOR / 2,
      trim = WALL + 0.06,
      wall = new Solid()
        .box([WALL, FLOOR, 0.5], "#ffffff", { at: [0, half, -0.25] }, 0.01)
        .box([trim, 0.1, 0.56], "#f3e9ee", { at: [0, 0.02, -0.25] }, 0.02),
      frames = [-1.25, 0, 1.25];
    for (const x of frames) {
      wall.box([0.86, 1.2, 0.08], "#ffffff", { at: [x, 1.22, 0.01] }, 0.03);
      wall.box([0.96, 0.08, 0.16], "#ffffff", { at: [x, 0.6, 0.04] }, 0.02);
    }
    const piece = wall.mesh(toy);
    this.keep(piece.geometry);
    const floors = FLOORS,
      walls = new THREE.InstancedMesh(piece.geometry, toy, floors),
      sheet = new THREE.PlaneGeometry(0.7, 1.04),
      pane = this.keep(sheet),
      rooms = ROOMS.map((draw) => {
        const picture = drawTexture(140, 208, draw),
          map = this.keep(picture),
          paint = new THREE.MeshBasicMaterial({ map }),
          glass = this.keep(paint);
        const most = floors * frames.length,
          windows = new THREE.InstancedMesh(pane, glass, most);
        return this.keep(windows);
      }),
      spot = new THREE.Object3D();
    for (const room of rooms) room.count = 0;
    for (let floor = 0; floor < floors; floor += 1) {
      const base = floor * FLOOR;
      spot.position.set(0, base, 0);
      spot.updateMatrix();
      walls.setMatrixAt(floor, spot.matrix);
      const fives = floor / 5,
        band = Math.floor(fives) % PAINTS.length;
      this.mix.set(PAINTS[band]);
      walls.setColorAt(floor, this.mix);
      for (const [i, x] of frames.entries()) {
        // 오를수록 불 켜진 집이 많다. 이웃은 네 집에 하나쯤 보인다
        const lit = 0.3 + (floor / floors) * 0.5,
          isLit = Math.random() < lit,
          isHome = Math.random() < 0.45,
          who = 2 + ((floor * 3 + i * 2) % (ROOMS.length - 2)),
          room = rooms[!isLit ? 0 : isHome ? who : 1];
        const paneY = floor * FLOOR + 1.22;
        spot.position.set(x, paneY, 0.056);
        spot.updateMatrix();
        room.setMatrixAt(room.count, spot.matrix);
        room.count += 1;
      }
    }
    walls.receiveShadow = true;
    // 인스턴스는 한 층 크기로 가려진다고 여겨 사라지지 않게
    walls.frustumCulled = false;
    for (const room of rooms) room.frustumCulled = false;
    this.keep(walls);
    this.scene.add(walls, ...rooms);
  }

  // 옥상 위의 하늘: 큰 달과 줄에 매단 알전구
  private rooftop() {
    const circle = new THREE.CircleGeometry(2.6, 48),
      disc = this.keep(circle),
      light = new THREE.MeshBasicMaterial({ color: "#fff3b8" }),
      shine = this.keep(light),
      moon = new THREE.Mesh(disc, shine),
      drop = new THREE.SphereGeometry(0.055, 12, 8),
      bulb = this.keep(drop),
      warm = new THREE.MeshBasicMaterial({ color: "#ffe9a0" }),
      glow = this.keep(warm),
      count = 11,
      rows = LIT_FROM.map((floor) => floor * FLOOR + 1.98),
      every = count * (rows.length + 1),
      strings = new THREE.InstancedMesh(bulb, glow, every),
      bulbs = this.keep(strings),
      spot = new THREE.Object3D();
    const moonY = HOME_Y + 5.6;
    moon.position.set(3.2, moonY, -20);
    for (let i = 0; i < count; i += 1) {
      const along = i / (count - 1),
        x = (along * 2 - 1) * 1.85,
        sagPhase = along * Math.PI,
        dip = Math.sin(sagPhase) * 0.42;
      const bulbY = HOME_Y + 2.25 - dip;
      spot.position.set(x, bulbY, -0.3);
      spot.updateMatrix();
      bulbs.setMatrixAt(i, spot.matrix);
      // 옥탑방이 가까워지면 벽에도 알전구가 걸린다
      for (const [row, y] of rows.entries()) {
        const wallY = y - dip * 0.6;
        spot.position.set(x, wallY, 0.12);
        spot.updateMatrix();
        const at = (row + 1) * count + i;
        bulbs.setMatrixAt(at, spot.matrix);
      }
    }
    bulbs.frustumCulled = false;
    this.scene.add(moon, bulbs);
  }

  // 땅과 고장 난 엘리베이터, 뒤의 동네와 구름
  private street() {
    const plaster = toyMaterial(0.7),
      toy = this.keep(plaster),
      ground = new Solid()
        .box([40, 0.4, 14], "#8fd08a", { at: [0, -0.42, 0] }, 0.05)
        .box([4.4, 0.42, 5], "#ffe9c9", { at: [0, -0.4, 2.4] }, 0.05)
        .box([1.3, 1.75, 0.12], "#8d9aa8", { at: [0, 0.87, 0.06] }, 0.03)
        .box([0.53, 1.6, 0.08], "#cfd8e0", { at: [-0.285, 0.82, 0.12] }, 0.02)
        .box([0.53, 1.6, 0.08], "#cfd8e0", { at: [0.285, 0.82, 0.12] }, 0.02);
    for (const [x, tall, color] of [
      [-5.5, 7, "#f7a8a0"],
      [5.8, 10, "#c9a6e8"],
      [-9, 12, "#a9b6f0"],
      [9.6, 6, "#ffc48a"],
      [-3.6, 4.2, "#ffd79a"],
      [3.9, 3.4, "#9fd6e8"],
    ] as const) {
      const middle = tall / 2 - 0.3;
      ground.box([2.6, tall, 2], color, { at: [x, middle, -7] }, 0.1);
    }
    const mesh = ground.mesh(toy);
    this.keep(mesh.geometry);
    const notice = drawTexture(512, 192, (pen) => {
      pen.fillStyle = "#ffd23f";
      pen.fillRect(0, 0, 512, 192);
      pen.fillStyle = "#2b2b33";
      for (let x = -40; x < 540; x += 64) {
        pen.beginPath();
        pen.moveTo(x, 0);
        const right = x + 32;
        pen.lineTo(right, 0);
        const foot = x + 8;
        pen.lineTo(foot, 28);
        const left = x - 24;
        pen.lineTo(left, 28);
        pen.fill();
      }
      pen.font = "800 72px 'Pretendard Variable', Pretendard, 'Pretendard JP', sans-serif";
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      const words = say({ ko: "점검 중", en: "OUT OF ORDER", ja: "点検中" });
      pen.fillText(words, 256, 116, 470);
    });
    this.keep(notice);
    const print = new THREE.MeshBasicMaterial({ map: notice }),
      paper = this.keep(print),
      card = new THREE.PlaneGeometry(1.2, 0.45),
      sheet = this.keep(card),
      plate = new THREE.Mesh(sheet, paper);
    plate.position.set(0, 1.12, 0.18);
    plate.rotation.z = -0.06;
    this.scene.add(mesh, plate);
    const cotton = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 }),
      fluff = this.keep(cotton);
    for (let i = 0; i < 9; i += 1) {
      const puff = new Solid()
          .ball(0.6, "#ffffff", { size: [1.5, 0.7, 0.8] })
          .ball(0.45, "#ffffff", { at: [0.7, -0.05, 0], size: [1.2, 0.7, 0.8] })
          .ball(0.42, "#ffffff", { at: [-0.7, -0.08, 0], size: [1.2, 0.7, 0.8] })
          .mesh(fluff),
        high = 8 + i * 10.5;
      puff.castShadow = false;
      puff.position.set(0, high, -4.5);
      this.keep(puff.geometry);
      this.clouds.push(puff);
      this.scene.add(puff);
    }
  }
}
