import * as THREE from "three";

import { smooth, swing } from "@/lib/game-kit/maths";
import { drawTexture, Solid } from "@/lib/game-kit/solid";
import { INK } from "@/lib/game-kit/theme";

import type { Spot } from "./course";
import type { Passer } from "./flag";
import { Flag } from "./flag";
import { pace, QUARTER, ROUND, share } from "./measure";
import type { Ground } from "./ground";
import { BALL, CUP, gripOf, LIFT, RAIL, shoulder } from "./ground";
import { chevrons, stampMark } from "./prints";

// 홀 하나: 연못에 뜬 장난감 코스. 규칙의 코스(course)를 그대로 읽어 세운다.
// 평면의 (x, y) 는 세계의 (x, -y) 이고, 섬마다 뒤로 밀린 만큼(root.position.z) 떨어져 있다

/** 섬마다 다른 잔디·난간의 색 */
const COATS = [
  { turf: "#a9dd6a", stripe: "#b9e87c", rail: "#ff8fb0" },
  { turf: "#8ed9b4", stripe: "#9fe5c2", rail: "#ffd166" },
  { turf: "#c9b6f2", stripe: "#d6c6f8", rail: "#ff9f7a" },
  { turf: "#ffc2d1", stripe: "#ffd0dc", rail: "#3fb58a" },
  { turf: "#ffe08a", stripe: "#ffe9a8", rail: "#8d7ae6" },
  { turf: "#a5daf5", stripe: "#b7e4fa", rail: "#ff8fb0" },
  { turf: "#ffcba4", stripe: "#ffd7b8", rail: "#57c5a5" },
  { turf: "#8ed9b4", stripe: "#9fe5c2", rail: "#ff8a8a" },
  { turf: "#a9dd6a", stripe: "#b9e87c", rail: "#ffd166" },
] as const;
const CREAM = "#fff4e2",
  WOOD = "#e9b583",
  DARK = "#4a4458";
/** 난간의 높이(m) */
const RAIL_TALL = 0.36;
/** 떨어지는 난간이 먼저 떠는 시간(초) */
const RATTLE = 0.18;
/** 떨어지기로 한 난간이 물에 닿는 때(초) */
export const PLOP = 0.55;
/** 홀 하나의 그림 */
export class Island {
  readonly root = new THREE.Group();
  readonly flag: Flag;
  private readonly drawers: THREE.Mesh[] = [];
  private readonly chairs: THREE.Mesh[] = [];
  private readonly stamps: THREE.Mesh[] = [];
  private readonly stampPaints: THREE.Material[] = [];
  private readonly belts: { map: THREE.Texture; speed: number }[] = [];
  /** 떨어질 난간들과, 떨어지기 시작한 뒤의 시간(초, 아직이면 -1) */
  private readonly loose: { rail: THREE.Mesh; x: number; z: number; turn: number }[] = [];
  private fallen = -1;
  /** 도장마다 지금 보이는 들린 몫 · 공의 어깨에 얹혀 떠 있는 높이(m) */
  private readonly lifts: number[] = [];
  private readonly slacks: number[] = [];

  constructor(
    public ground: Ground,
    toy: THREE.Material,
    readonly number: number,
  ) {
    const { course } = ground,
      coat = COATS[(number - 1) % COATS.length];
    const land = this.land(coat),
      furniture = this.furniture(toy, coat.rail),
      hollow = this.hollow();
    this.root.add(...land, furniture, ...hollow);
    this.flag = new Flag(toy, number, coat.rail, course.cup);
    this.root.add(this.flag.root);
    this.movers(toy);
  }

  /** 난간이 덜컹하고 물로 떨어진다. 떨어진 변에는 물가의 점선이 나타난다 */
  drop() {
    const { drops = [] } = this.ground.course;
    this.fallen = 0;
    const shore = this.shore(drops);
    this.root.add(shore);
  }

  /** clock: 이 홀의 시간, near: 공에서 구멍까지의 거리, ball: 깃발이 비켜야 하는 공, thick: 도장 밑에 깔린 것의 두께(m). isOver: 공이 이미 들어갔다. spot: 바닥 위에 있는 공의 자리(규칙의 자) */
  update(
    clock: number,
    near: number,
    ball: Passer,
    dt: number,
    time: number,
    { thick = 0, isOver = false, spot }: { thick?: number; isOver?: boolean; spot?: Spot } = {},
  ) {
    const { ground } = this;
    for (const [i, drawer] of this.drawers.entries())
      drawer.position.x = spot ? ground.drawerBy(i, clock, spot) : ground.drawer(i, clock).x;
    for (const [i, chair] of this.chairs.entries()) chair.rotation.y = ground.chair(i, clock);
    for (const [i, stamp] of this.stamps.entries()) {
      const ruled = ground.stamp(i, clock),
        // 공이 들어간 홀의 도장은 올라가기만 한다: 빠지는 공을 누르지 않는다
        lift = isOver ? Math.max(ruled.lift, this.lifts[i]) : ruled.lift,
        warn = isOver ? 0 : ruled.warn,
        { at, r } = ground.course.stamps![i],
        [x] = at,
        high = 0.02 + lift * LIFT + warn * lift * 0.22;
      this.lifts[i] = lift;
      const [ballX, ballY] = spot ?? [Infinity, 0],
        offX = ballX - x,
        offY = ballY - at[1],
        off = Math.hypot(offX, offY) - r,
        // 막 닿은 공에는 안 얹힌다: 옆에서 부딪혔을 뿐이다
        propped = off < BALL - 0.02 ? shoulder(off) + 0.02 : 0,
        was = this.slacks[i] ?? 0,
        settling = isOver ? was : was - dt * 9,
        lacking = propped - high,
        slack = Math.max(0, settling, lacking),
        held = high + slack;
      this.slacks[i] = slack;
      stamp.position.y = Math.max(thick, held);
      const shaken = lift < 1 ? 0 : warn;
      stamp.position.x = x + swing(clock, 70) * shaken * 0.045;
      // 다 들려 쉬는 동안에는 비쳐서 뒤의 구멍과 밑의 얼굴이 보인다. 떨기 시작하면 도로 진해진다
      const paint = this.stampPaints[i],
        isDropping = warn >= 1 && lift < 0.99,
        shown = lift < 0.15 || isDropping ? 1 : warn < 0.05 ? 0.2 : 0.45,
        fading = pace(16, dt);
      paint.opacity += (shown - paint.opacity) * fading;
      paint.depthWrite = paint.opacity > 0.9;
      const pressed = lift < 0.05 ? 0.86 : 1;
      stamp.scale.set(1, pressed, 1);
    }
    for (const { map, speed } of this.belts) map.offset.y = -((time * speed) % 1);
    if (this.fallen >= 0) this.topple(dt, time);
    this.flag.update(near, ball, this.root.position.z, dt, time);
  }

  /* ─── 내부 ─────────────────────────── */

  // 난간이 덜컹 떨고, 바깥으로 넘어지며 물에 떨어진다
  private topple(dt: number, time: number) {
    this.fallen += dt;
    const falling = this.fallen - RATTLE,
      gone = Math.max(0, falling),
      shaking = gone > 0 ? 0 : swing(time, 90) * 0.04,
      pushed = share(gone, 0, 0.3),
      out = smooth(pushed) * 0.75 + shaking,
      // 나무판 밖으로 나간 뒤에야 떨어진다
      high = RAIL_TALL / 2 - 0.04 + gone * 1.1 - gone * gone * 7;
    for (const { rail, x, z, turn } of this.loose) {
      const farX = x + Math.sin(turn) * out,
        farZ = z + Math.cos(turn) * out,
        rolled = gone * 4;
      rail.position.set(farX, high, farZ);
      rail.rotation.set(rolled, turn, 0, "YXZ");
      rail.visible = this.fallen < 1.1;
    }
  }

  private land({ turf, stripe }: { turf: string; stripe: string }): THREE.Object3D[] {
    const { floor, cup, open = [] } = this.ground.course,
      shape = outline(floor),
      hole = new THREE.Path();
    hole.absarc(cup[0], cup[1], CUP, 0, ROUND, true);
    shape.holes.push(hole);
    const top = new THREE.ShapeGeometry(shape, 48);
    top.rotateX(-QUARTER);
    const at = top.attributes.position,
      size = at.count * 2,
      uv = new Float32Array(size);
    for (let i = 0; i < at.count; i += 1) {
      uv[i * 2] = at.getX(i) / 1.6;
      uv[i * 2 + 1] = at.getZ(i) / 1.6;
    }
    const weave = new THREE.BufferAttribute(uv, 2);
    top.setAttribute("uv", weave);
    const map = drawTexture(64, 128, (pen) => {
      pen.fillStyle = turf;
      pen.fillRect(0, 0, 64, 128);
      pen.fillStyle = stripe;
      pen.fillRect(0, 0, 64, 64);
    });
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    const grass = new THREE.MeshStandardMaterial({ map, roughness: 0.9 }),
      lawn = new THREE.Mesh(top, grass);
    lawn.receiveShadow = true;
    // 밑판: 난간이 있는 데까지 넓은 크림색 나무판
    const slab = new THREE.ExtrudeGeometry(shape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelSize: 0.16,
      bevelThickness: 0.08,
      bevelSegments: 3,
      curveSegments: 40,
    });
    slab.rotateX(-QUARTER);
    slab.translate(0, -0.44, 0);
    const wood = new THREE.Mesh(
      slab,
      new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.7 }),
    );
    wood.receiveShadow = true;
    const shore = this.shore(open);
    return [lawn, wood, shore];
  }

  // 난간이 없는 변에는 붉은 점선을 그어 물가를 알린다
  private shore(edges: readonly number[]): THREE.Group {
    const { floor } = this.ground.course,
      foam = new THREE.Group();
    for (const i of edges) {
      const a = floor[i],
        b = floor[(i + 1) % floor.length],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        long = Math.hypot(dx, dy),
        halves = long / 0.5,
        fitting = Math.round(halves),
        count = Math.max(2, fitting),
        dashLong = (long / count) * 0.55;
      const dash = new THREE.PlaneGeometry(dashLong, 0.12);
      dash.rotateX(-QUARTER);
      const dashes = new THREE.InstancedMesh(
          dash,
          new THREE.MeshBasicMaterial({ color: "#ff6b6b" }),
          count,
        ),
        spot = new THREE.Object3D();
      spot.rotation.y = Math.atan2(dy, dx);
      for (let k = 0; k < count; k += 1) {
        const along = (k + 0.5) / count,
          x = a[0] + dx * along,
          z = -(a[1] + dy * along);
        spot.position.set(x, 0.012, z);
        spot.updateMatrix();
        dashes.setMatrixAt(k, spot.matrix);
      }
      foam.add(dashes);
    }
    return foam;
  }

  private hollow(): THREE.Object3D[] {
    const [x, y] = this.ground.course.cup,
      lip = CUP - 0.02,
      edge = CUP + 0.1,
      floor = new THREE.Mesh(
        new THREE.CircleGeometry(CUP, 32).rotateX(-QUARTER),
        new THREE.MeshBasicMaterial({ color: "#1d1728" }),
      ),
      rim = new THREE.Mesh(
        new THREE.RingGeometry(lip, edge, 48).rotateX(-QUARTER),
        new THREE.MeshBasicMaterial({ color: "#ffffff" }),
      );
    floor.position.set(x, -0.42, -y);
    rim.position.set(x, 0.012, -y);
    return [floor, rim];
  }

  // 서 있는 것은 한 덩이로 굽는다
  private furniture(toy: THREE.Material, rail: string): THREE.Mesh {
    const { floor, open = [], books = [], mugs = [], shreds = [], drops = [] } = this.ground.course,
      made = new Solid({ corner: 3, radius: 0.06, sides: 28, ball: [20, 14] });
    for (const [i, a] of floor.entries()) {
      if (open.includes(i)) continue;
      const isFalling = drops.includes(i),
        b = floor[(i + 1) % floor.length],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        long = Math.hypot(dx, dy) + RAIL * 2,
        turn = Math.atan2(dy, dx),
        size = [long, RAIL_TALL, RAIL * 2] as const,
        x = (a[0] + b[0]) / 2,
        y = RAIL_TALL / 2 - 0.04,
        z = -(a[1] + b[1]) / 2;
      if (!isFalling) {
        made.box(size, rail, { at: [x, y, z], turn: [0, turn, 0] }, 0.11);
        continue;
      }
      const falling = new Solid({ corner: 3, radius: 0.06, sides: 28, ball: [20, 14] })
        .box(size, rail, {}, 0.11)
        .mesh(toy);
      falling.position.set(x, y, z);
      falling.rotation.y = turn;
      this.loose.push({ rail: falling, x, z, turn });
      this.root.add(falling);
    }
    const covers = ["#5b8def", "#ff7d6e", "#3fb58a", "#f2b632"];
    for (const [i, { at, size, turn = 0 }] of books.entries())
      for (let k = 0; k < 2; k += 1) {
        // 두 권씩 쌓는다: 표지 · 책장 · 표지
        const y = 0.02 + k * 0.3,
          cover = covers[(i * 2 + k + this.number) % 4],
          twist = turn,
          // 튕기는 벽의 둥근 모서리 안에 들게 조금 작게 그린다
          wide = size[0] - 0.04,
          deep = size[1] - 0.04,
          pagesWide = wide - 0.1,
          pagesDeep = deep - 0.08;
        const place = (up: number) => ({
          at: [at[0], y + up, -at[1]] as const,
          turn: [0, twist, 0] as const,
        });
        const under = place(0.025),
          inside = place(0.15),
          over = place(0.275);
        made.box([wide, 0.05, deep], cover, under, 0.02);
        made.box([pagesWide, 0.2, pagesDeep], "#fffaf0", inside, 0.01);
        made.box([wide, 0.05, deep], cover, over, 0.02);
      }
    for (const [i, { at, r }] of mugs.entries()) {
      const color = covers[(i + this.number + 1) % 4],
        [x] = at,
        z = -at[1],
        foot = r * 0.92,
        coffee = r * 0.86,
        rim = r - 0.05,
        [tip] = gripOf(at, r),
        handle = tip + (tip > x ? -0.12 : 0.12);
      made
        .tube(r, foot, 0.85, color, { at: [x, 0.42, z] })
        .tube(coffee, coffee, 0.02, "#6b4530", { at: [x, 0.845, z] })
        .ring(rim, 0.05, "#ffffff", { at: [x, 0.85, z], turn: [QUARTER, 0, 0] })
        .ring(0.14, 0.055, color, { at: [handle, 0.45, z] });
    }
    for (const { at, half } of shreds) this.confetti(made, at, half);
    return made.mesh(toy);
  }

  // 파쇄 종이: 꼬불꼬불한 띠를 더미로 흩뿌린다(씨앗 없이 금빛 각으로 고르게)
  private confetti(made: Solid, at: Spot, half: Spot) {
    made.ball(1, "#fff8ea", {
      at: [at[0], -0.02, -at[1]],
      size: [half[0], 0.1, half[1]],
    });
    const papers = ["#ffffff", "#fff1d6", "#ffffff", "#ffd9e2", "#dff1ff"];
    for (let i = 0; i < 90; i += 1) {
      const turn = i * 2.39996,
        part = (i + 0.5) / 90,
        far = Math.sqrt(part),
        x = at[0] + Math.cos(turn) * far * half[0] * 0.98,
        y = at[1] + Math.sin(turn) * far * half[1] * 0.98,
        high = 0.06 + (1 - far * far) * 0.06,
        pitch = swing(i, 7) * 0.3,
        yaw = turn * 3,
        rolled = swing(i, 5, QUARTER) * 0.2;
      made.box(
        [0.44, 0.025, 0.07],
        papers[i % papers.length],
        { at: [x, high, -y], turn: [pitch, yaw, rolled] },
        0.01,
      );
    }
  }

  private movers(toy: THREE.Material) {
    const { drawers = [], chairs = [], stamps = [], belts = [] } = this.ground.course;
    for (const { at, half, sway } of drawers) {
      // 모서리까지 튕기는 벽(둥근 끝) 안에 든다
      const long = half * 2 + 0.4,
        face = long - 0.24,
        papers = long - 0.24,
        swept = sway * 2 + long,
        reach = Math.min(4.3, swept),
        body = new Solid({ corner: 3, radius: 0.08, sides: 20, ball: [16, 10] })
          .box([long, 0.72, 0.44], WOOD, { at: [0, 0.4, 0] }, 0.12)
          .box([face, 0.46, 0.04], "#f6cda0", { at: [0, 0.4, 0.215] }, 0.02)
          .box([papers, 0.04, 0.3], "#fffaf0", { at: [0, 0.755, 0] }, 0.015)
          .ball(0.11, "#ff7d6e", { at: [0, 0.42, 0.215], size: [1, 1, 0.35] })
          .mesh(toy);
      body.position.z = -at[1];
      this.drawers.push(body);
      const track = new THREE.Mesh(
        new THREE.PlaneGeometry(reach, 0.2).rotateX(-QUARTER),
        new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.16 }),
      );
      track.position.set(at[0], 0.008, -at[1]);
      this.root.add(body, track);
    }
    for (const { at, arm, arms } of chairs) {
      const legLong = arm + 0.1;
      const made = new Solid({ corner: 3, radius: 0.08, sides: 24, ball: [16, 12] })
        .tube(0.08, 0.11, 0.95, DARK, { at: [0, 0.6, 0] })
        // 앉는 판은 공의 어깨 위에 있다: 다리에 닿은 공이 판을 뚫지 않는다
        .tube(0.34, 0.26, 0.14, "#ff7d9c", { at: [0, 1.17, 0] })
        .ball(0.33, "#ff9db4", { at: [0, 1.23, 0], size: [1, 0.26, 1] })
        .box([0.56, 0.5, 0.13], "#ff7d9c", { at: [0, 1.56, -0.25] }, 0.06);
      for (let k = 0; k < arms; k += 1) {
        const angle = (k / arms) * Math.PI * 2,
          x = Math.cos(angle) * arm,
          z = -Math.sin(angle) * arm,
          midX = x / 2,
          midZ = z / 2;
        made
          .box([legLong, 0.16, 0.26], DARK, { at: [midX, 0.3, midZ], turn: [0, angle, 0] }, 0.07)
          .ball(0.18, "#ffd23f", { at: [x, 0.2, z] });
      }
      const chair = made.mesh(toy);
      chair.position.set(at[0], 0, -at[1]);
      this.chairs.push(chair);
      const inner = arm + 0.1,
        outer = arm + 0.17;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(inner, outer, 48).rotateX(-QUARTER),
        new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.16 }),
      );
      ring.position.set(at[0], 0.008, -at[1]);
      this.root.add(chair, ring);
    }
    for (const { at, r } of stamps) {
      const upper = r * 0.96,
        neck = r * 0.24,
        waist = r * 0.5,
        knob = r * 0.42,
        wide = r * 2,
        seal = stampMark(),
        paint = toy.clone();
      paint.transparent = true;
      this.stampPaints.push(paint);
      const stamp = new Solid({ corner: 3, radius: 0.06, sides: 36, ball: [20, 14] })
        .tube(r, r, 0.12, "#e5484d", { at: [0, 0.06, 0] })
        .tube(upper, r, 0.26, WOOD, { at: [0, 0.25, 0] })
        .tube(neck, waist, 0.26, WOOD, { at: [0, 0.5, 0] })
        .ball(knob, "#d99a63", { at: [0, 0.76, 0], size: [1, 0.7, 1] })
        .mesh(paint);
      stamp.position.set(at[0], LIFT, -at[1]);
      this.stamps.push(stamp);
      const mark = new THREE.Mesh(
        new THREE.PlaneGeometry(wide, wide).rotateX(-QUARTER),
        new THREE.MeshBasicMaterial({ map: seal, transparent: true }),
      );
      mark.position.set(at[0], 0.01, -at[1]);
      this.root.add(stamp, mark);
    }
    for (const { at, half, push } of belts) {
      const force = Math.hypot(...push),
        speed = force * 0.28,
        map = chevrons();
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;
      // 깔개는 미는 자리와 같은 네모이고, 화살표만 미는 쪽으로 돈다
      const wide = half[0] * 2,
        long = half[1] * 2,
        mat = new THREE.PlaneGeometry(wide, long),
        corner = mat.attributes.position,
        weave = mat.attributes.uv,
        wayX = push[0] / force,
        wayY = push[1] / force,
        // 화살표가 가장자리에서 잘리지 않게 폭에 딱 떨어지는 줄 수로 놓는다
        sideways = wide * wayY,
        endways = long * wayX,
        span = Math.abs(sideways) + Math.abs(endways),
        columns = span / 1.1,
        fitting = Math.round(columns),
        lanes = Math.max(1, fitting);
      for (let i = 0; i < corner.count; i += 1) {
        const x = corner.getX(i),
          y = corner.getY(i),
          across = ((x * wayY - y * wayX) / span + 0.5) * lanes,
          along = (x * wayX + y * wayY) / 0.8;
        weave.setXY(i, across, along);
      }
      const belt = new THREE.Mesh(
        mat.rotateX(-QUARTER),
        new THREE.MeshStandardMaterial({ map, roughness: 0.8 }),
      );
      belt.receiveShadow = true;
      belt.position.set(at[0], 0.014, -at[1]);
      this.belts.push({ map, speed });
      this.root.add(belt);
    }
  }
}

/* ─── 내부 ─────────────────────────── */

function outline(floor: readonly Spot[]): THREE.Shape {
  const shape = new THREE.Shape();
  for (const [i, [x, y]] of floor.entries()) {
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}
