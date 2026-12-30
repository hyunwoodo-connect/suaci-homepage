import type { Locks } from "@/lib/avatar/outfit";
import type { Words } from "@/lib/game-words";

// 게임이 지킬 약속. 게임은 캔버스를 받아 돌고, 깼다·다 보여 줬다·나간다만 알린다 —
// 시작 화면·랜덤박스·깬 기록·아바타 차림은 게임 틀(components/game/GameShell)이 한다. 풀어 쓴 글은 docs/game-contract.md

/** 게임의 목표: 해낼 것의 그림·읽는 이름과 그 수(예: 물풍선 6개). 시작 화면이 그린다 */
export interface GameGoal {
  picture: string;
  name: Words;
  count: number;
}

/** 게임 틀이 게임에 건네는 것 */
export interface GameHost {
  /** 게임을 받는 동안(0..1). 첫 프레임을 그리기 직전에 1 — 그때 시작 단추가 열린다 */
  onProgress(ratio: number): void;
  /** 받다가 실패해 시작할 수 없다 — 틀이 불러오지 못했다고 알린다 */
  onFail(): void;
  /** 아직 받지 못한 옷(지금). 게임 안에서 옷장을 여는 게임이 그 칸을 잠그는 데 쓴다 */
  locks(): Locks;
  /** 이 놀거리에서 지금까지 가장 빨랐던 기록(초). 깬 적이 없으면 undefined — 끝 화면의 기록 비교에 쓴다(게임이 기기에 따로 적지 않는다) */
  best(): number | undefined;
  /** 이 놀거리에서 지금까지 가장 높았던 점수. 점수를 알린 적이 없으면 undefined — 점수로 겨루는 게임이 best() 대신 쓴다 */
  bestScore(): number | undefined;
  /** 판의 시계가 돌기 시작했다 — 틀이 이때 서버에 판을 연다(서버도 여기서부터 잰다). 한 번 더 하면 또 알린다 */
  onRound(): void;
  /**
   * 깼다(onRound 부터 걸린 시간). 한 번 더 해서 또 깨면 또 알린다.
   * 점수로 겨루는 게임은 score(0 이상의 정수)를 같이 싣는다 — 그러면 끝 화면과 랭킹이 초 대신 점수로 견준다(놀거리 규칙의 rank 가 score 여야 랭킹에 오른다)
   * penalty 는 seconds 안에 게임 규칙이 벌로 더한 시간(초) — 시계에 벌을 더하는 게임은 꼭 싣는다. 서버는 실제 흐른 시간과 대기 때문에 이것이 없으면 그 판을 받지 않는다
   * note 는 그 판에 있었던 일 한 줄(`tallyLine` — "MISS 3") — 틀이 마지막 화면의 기록 아래에 그대로 적는다(다시 하고 싶게 만드는 아쉬움)
   */
  onClear(result: { seconds: number; score?: number; penalty?: number; note?: string }): void;
  /** 깬 뒤의 연출까지 다 보여 줬다 — 틀이 이때 랜덤박스를 얹는다 */
  onFinished(): void;
  /** 나가기를 눌렀다 — 어디로 나갈지는 틀이 정한다 */
  onLeave(): void;
}

/** 돌고 있는 게임에 틀이 시키는 것 */
export interface RunningGame {
  /** 한 번 더: 목표가 처음으로 돌아간다 */
  playAgain(): void;
  /** 박스를 닫고 계속 논다(목표 없이) */
  keepPlaying(): void;
  /** 멈추고 그리던 것·리스너·DOM 을 치운다 */
  stop(): void;
}

/** 게임 하나. 폴더 하나(`src/activities/<id>/`)가 이것을 내놓고 `games.ts` 에 한 줄 더하면 틀에 끼워진다 */
export interface GameModule {
  /** 놀거리 기록의 `activityId` 와 같은 값 */
  id: string;
  /** 목록의 섬네일(정사각, public 경로) */
  thumbnail?: string;
  goal: GameGoal;
  /** 게임 코드를 따로 받는다(목록 화면의 묶음에 섞이지 않게). 받은 것의 start 가 캔버스에서 게임을 돌린다 */
  load(): Promise<{ start(canvas: HTMLCanvasElement, host: GameHost): RunningGame }>;
}
