import { countNotes, freeCells } from "./board";
import type { Note, NoteKind } from "./board";
import {
  BATCH,
  BATCH_GAP,
  COLS,
  FIRST_BATCH_AT,
  FREE_BATCH_EVERY,
  FREE_WALL,
  GOAL,
  HOLD_EVERY,
  HOLD_UNTIL,
  LAST_BATCH_AT,
  LOW_WALL,
  START_NOTES,
} from "./rules";
import { random } from "./state";
import type { Round } from "./state";

// 벽에 포스트잇을 붙이는 일: 처음 절반은 벽에 있고, 나머지는 놀고 있을 때 두 장씩 더 붙는다.
// 때가 됐거나(늦어도 LAST_BATCH_AT 까지) 벽이 비어 가면 붙는다 — 잘 떼는 사람이 빈 벽 앞에서 기다리지 않는다

/** 때가 된 포스트잇을 붙인다. 목표가 있을 땐 정해진 장수만, 계속 놀 땐 끝없이 */
export function stickDue(round: Round) {
  if (round.isCleared && round.mode === "goal") return;
  const wall = countNotes(round.cells),
    isDue = round.time >= round.nextBatchAt;
  if (round.mode === "free") {
    if (!isDue) return;
    for (let i = 0; i < BATCH; i += 1) {
      const kind = pickKind(round);
      stick(round, kind, "batch");
    }
    round.nextBatchAt = round.time + (wall < FREE_WALL ? BATCH_GAP : FREE_BATCH_EVERY);
    return;
  }
  // 벽이 비어 가면 때를 기다리지 않는다
  const isBare = wall <= LOW_WALL && round.time - round.lastBatchAt >= BATCH_GAP;
  if (round.pending <= 0 || !(isDue || isBare)) return;
  // 아무리 빨리 비워도 묶음마다 가장 이른 때가 있다(마지막 묶음이 HOLD_UNTIL) — 30초 안에는 못 깬다
  const owed = round.pending / BATCH,
    batchesLeft = Math.ceil(owed),
    notBefore = HOLD_UNTIL - (batchesLeft - 1) * HOLD_EVERY;
  if (round.time < notBefore) return;
  const batches = (GOAL - START_NOTES) / BATCH,
    every = (LAST_BATCH_AT - FIRST_BATCH_AT) / (batches - 1);
  for (let i = 0; i < BATCH && round.pending > 0; i += 1) {
    const kind = round.deck[GOAL - round.pending];
    // 벽이 꽉 찼으면 다음 걸음에 다시 본다
    if (!stick(round, kind, "batch")) return;
    round.pending -= 1;
  }
  round.lastBatchAt = round.time;
  if (isDue) round.nextBatchAt += every;
}

/** 빈칸 하나에 붙인다. 빈칸이 없으면 false */
export function stick(round: Round, kind: NoteKind, why: "batch" | "redo"): boolean {
  const free = freeCells(round.cells, round.balls);
  if (free.length === 0) return false;
  const roll = random(round) * free.length,
    at = Math.floor(roll),
    cell = free[at],
    col = cell % COLS,
    row = (cell - col) / COLS;
  const note: Note = { id: round.nextId, col, row, kind, hp: kind === "urgent" ? 2 : 1 };
  round.nextId += 1;
  round.cells[cell] = note;
  round.events.push({ type: "stick", note, why });
  return true;
}

/* ─── 내부 ─────────────────────────── */

function pickKind(round: Round): NoteKind {
  const roll = random(round) * round.deck.length;
  return round.deck[Math.floor(roll)];
}
