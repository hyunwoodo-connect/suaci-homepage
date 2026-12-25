import * as THREE from "three";

import { BlockView } from "./block";
import { dateOn } from "./calendar";
import type { Day, Spot } from "./course";
import { DAYS_IN_WEEK, WEEKEND, stepOf } from "./course";
import { IslandView } from "./island";
import type { Kit } from "./kit";
import { printMonth, printPage, printWeekend } from "./print";

// 화면에 놓인 길: 지금 주와 앞뒤 주의 칸·섬, 그리고 바닥에 흩어진 문구와 커다란 달 이름. 멀어진 주는 치운다

/** 한 프레임에 칸들이 알아야 할 것 */
export interface RoadFrame {
  time: number;
  dt: number;
  /** 서 있는 칸과, 거기 실린 힘(0..1)·가라앉은 정도(0..1) */
  at: number;
  load: number;
  sunk: number;
}

/** 한 주의 모습 */
interface WeekView {
  root: THREE.Group;
  blocks: BlockView[];
  island: IslandView;
  prints: THREE.Texture[];
  materials: THREE.Material[];
}

/** 화면의 길 */
export class Road {
  readonly root = new THREE.Group();
  private readonly weeks = new Map<number, WeekView>();
  private monday: Date;

  constructor(
    private readonly kit: Kit,
    monday: Date,
  ) {
    this.monday = monday;
  }

  /** 모두 치우고 새 판의 첫 월요일로 */
  reset(monday: Date) {
    for (const week of [...this.weeks.keys()]) this.drop(week);
    this.monday = monday;
  }

  /** week 의 앞뒤 주만 남기고, 없는 주는 짓는다 */
  show(days: readonly Day[], week: number) {
    for (const known of [...this.weeks.keys()]) if (known < week - 1) this.drop(known);
    for (const next of [week, week + 1]) if (!this.weeks.has(next)) this.build(days, next);
  }

  /** 그 차례의 날짜 칸(주말 섬이면 null) */
  block(at: number): BlockView | null {
    const weekday = at % DAYS_IN_WEEK;
    return this.weekOf(at)?.blocks[weekday] ?? null;
  }

  /** 그 차례가 속한 주의 섬 */
  island(at: number): IslandView | null {
    return this.weekOf(at)?.island ?? null;
  }

  /** 그 차례의 윗면 높이(m) */
  topOf(at: number): number {
    const isWeekend = at % DAYS_IN_WEEK === WEEKEND;
    const view = isWeekend ? this.island(at) : this.block(at);
    return view?.top ?? 0;
  }

  /** 떨어져 돌아온 주의 날짜를 도로 붙인다 */
  mend(week: number) {
    for (const block of this.weeks.get(week)?.blocks ?? []) block.restore();
  }

  update({ time, dt, at, load, sunk }: RoadFrame) {
    for (const [week, view] of this.weeks) {
      const first = week * DAYS_IN_WEEK;
      view.blocks.forEach((block, i) => {
        const isHere = first + i === at;
        const pressed = isHere ? load : 0,
          lowered = isHere ? sunk : 0;
        block.update(time, dt, pressed, lowered);
      });
      const pressed = first + WEEKEND === at ? load : 0;
      view.island.update(dt, pressed);
    }
  }

  dispose() {
    for (const week of [...this.weeks.keys()]) this.drop(week);
  }

  /* ─── 내부 ─────────────────────────── */

  private weekOf(at: number): WeekView | undefined {
    const weeks = at / DAYS_IN_WEEK,
      week = Math.floor(weeks);
    return this.weeks.get(week);
  }

  private build(days: readonly Day[], week: number) {
    const first = week * DAYS_IN_WEEK;
    const root = new THREE.Group();
    const blocks = days.slice(first, first + WEEKEND).map((day) => {
      const date = dateOn(this.monday, week, day.weekday);
      const print = printPage(day.kind, day.weekday, date);
      return new BlockView(this.kit, day, print);
    });
    for (const block of blocks) root.add(block.root);
    const weekend = days[first + WEEKEND],
      after = days[first + DAYS_IN_WEEK];
    const saturday = dateOn(this.monday, week, 5),
      sunday = dateOn(this.monday, week, 6);
    const exit = stepOf(after.way);
    const island = new IslandView(this.kit, weekend, exit, {
      blank: printWeekend(saturday, sunday, false),
      colored: printWeekend(saturday, sunday, true),
    });
    root.add(island.root);
    const view: WeekView = { root, blocks, island, prints: [], materials: [] };
    this.scatter(view, days, week);
    this.root.add(root);
    this.weeks.set(week, view);
  }

  // 길 양옆에 문구를 흩어 놓는다. 길은 좌우로 꺾이므로 늘 그 칸의 바깥쪽에 둔다 — 안쪽은 다음 칸에 가린다
  private scatter(view: WeekView, days: readonly Day[], week: number) {
    const { kit } = this;
    const first = week * DAYS_IN_WEEK;
    // out: 바깥쪽으로 · near: 화면 아래쪽으로 민 거리(m). 화면 오른쪽은 (+x, -z), 아래쪽은 (+x, +z)
    const beside = (weekday: number, out: number, near: number): Spot => {
      const day = days[first + weekday];
      const { way } = weekday === 0 ? days[first + 2] : day;
      const across = (way === "right" ? out : -out) * Math.SQRT1_2,
        down = near * Math.SQRT1_2;
      return { x: day.x + across + down, z: day.z - across + down };
    };
    const put = (shape: THREE.BufferGeometry, at: Spot, turn: number) => {
      const mesh = new THREE.Mesh(shape, kit.toy);
      mesh.position.set(at.x, 0, at.z);
      mesh.rotation.y = turn;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      view.root.add(mesh);
    };
    // 연필은 앞 주의 파라솔 뒤로 겹쳐 보이지 않게 수요일이 아니라 목요일 곁에 둔다(첫 주는 앞이 비어 있다)
    const pencilDay = week === 0 ? 2 : 3,
      otherDay = 5 - pencilDay;
    const mugAt = beside(0, 1.5, 0.7),
      pencilAt = beside(pencilDay, 1.9, 0.4),
      clipAt = beside(1, 1.7, 0.9),
      otherAt = beside(otherDay, 1.8, 0.6),
      pinAt = beside(4, 1.6, 0.9);
    const spin = week * 1.7;
    // 연필은 길어서 길과 나란히(화면의 위아래로) 눕힌다
    const pencilTurn = -Math.PI / 4 + (week % 2 === 0 ? 0.3 : 2.9),
      clipTurn = 2.3 + spin,
      otherTurn = 0.7 - spin;
    const clip = kit.clips[week % kit.clips.length],
      otherClip = kit.clips[(week + 1) % kit.clips.length],
      pin = kit.pins[week % kit.pins.length];
    put(kit.mug, mugAt, 0.5);
    put(kit.pencil, pencilAt, pencilTurn);
    put(clip, clipAt, clipTurn);
    put(otherClip, otherAt, otherTurn);
    put(pin, pinAt, spin);
    const monthAt = beside(0, -0.7, 2.9);
    this.printMonthOn(view, monthAt, week);
  }

  private printMonthOn(view: WeekView, at: Spot, week: number) {
    const { month } = dateOn(this.monday, week, 0);
    const print = printMonth(month);
    const material = new THREE.MeshLambertMaterial({
      map: print,
      transparent: true,
      depthWrite: false,
    });
    const sheet = new THREE.Mesh(this.kit.page, material);
    sheet.position.set(at.x, 0.006, at.z);
    sheet.scale.set(4.4, 1, 2.2);
    sheet.receiveShadow = true;
    // 주말의 해는 달 이름 위에 덧찍힌다
    sheet.renderOrder = -1;
    view.root.add(sheet);
    view.prints.push(print);
    view.materials.push(material);
  }

  private drop(week: number) {
    const view = this.weeks.get(week);
    if (!view) return;
    for (const block of view.blocks) block.dispose();
    view.island.dispose();
    for (const thing of [...view.prints, ...view.materials]) thing.dispose();
    view.root.removeFromParent();
    this.weeks.delete(week);
  }
}
