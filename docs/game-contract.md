# 게임 약속 — refresh 에 게임 하나 끼우기

refresh(`/refresh`)는 내 아바타와 게임들이 있는 곳이다. 게임은 **게임만** 한다. 시작 화면·랜덤박스·깬 기록·아바타 차림·나가는 길은 게임 틀이 한다.

## 5분 만에

```bash
pnpm new:game <id> "<이름>"   # src/activities/<id>/ 가 생기고 games.ts 에 한 줄이 더해진다
pnpm format
```

그다음 관리 툴(admin.takesuaci.com → 놀거리 → 새 놀거리)에서 기록을 만든다. `게임 ID`에 같은 `<id>`를 적는다. 끝이 없는 게임이면 `기간 없음`을 켠다. 공개 상태를 `미리보기`로 두면 미리보기 링크로만 열린다.

API 와 관리 툴의 코드는 고치지 않는다.

## 게임이 내놓는 것 (`src/activities/<id>/index.ts`)

`GameModule`(`src/activities/game.ts`) 하나.

| 칸          | 무엇                                                                                                      |
| ----------- | --------------------------------------------------------------------------------------------------------- |
| `id`        | 놀거리 기록의 게임 ID 와 같은 값. 영어 소문자·숫자·하이픈 2~32자                                          |
| `goal`      | 시작 화면의 목표 한 줄: 그림 · 이름 · 수 ("물풍선 8개를 모으면…")                                         |
| `thumbnail` | 목록의 그림(정사각 640, `public/events/<id>/cover.webp`). 아바타가 크게 보이는 실제 게임 화면을 잘라 쓴다 |
| `load()`    | 게임 코드를 따로 받아 `{ start }` 를 돌려준다. 무거운 것(three 등)은 여기서만 import 한다                 |

## 게임이 지킬 것 (`start(canvas, host)`)

1. **받는 동안** `host.onProgress(0..1)`. 첫 프레임을 그릴 준비가 되면 `1` — 그때 시작 단추가 열린다. 받다가 실패하면 `host.onFail()` — 틀이 불러오지 못했다고 알린다(조용히 삼키면 진행 막대가 멈춘 채로 남는다).
2. **시계를 켜는 순간** `host.onRound()`. 틀이 이때 서버에 판을 연다 — 서버도 여기서부터 시간을 재서 게임이 알린 시간과 대어 본다(3초 넘게 다르면 랭킹에 올리지 않고, 서버보다 긴 시간은 받지 않는다 — 그래서 벌로 시계에 시간을 더하는 게임은 `onClear` 에 그 합을 `penalty` 로 같이 싣는다). 시작 화면이 걷힌 때가 아니라 **손님이 실제로 놀기 시작한 때**에 부른다. 한 번 더 하면 또 부른다.
3. **깬 순간** `host.onClear({ seconds: recordSeconds(걸린 ms) })` — `onRound` 부터 걸린 시간. 초는 늘 `recordSeconds`(`lib/game-kit/frame`, 0.1초로 버림)를 거친다 — 직접 반올림하지 않는다(시계·끝 화면·결과 화면이 0.1초도 어긋나 보이지 않게). 서버가 보상(포인트·박스)을 정한다. 놀거리 규칙의 최소 시간보다 짧으면 받지 않는다. 한 번 더 해서 또 깨면 또 부른다.
4. **깬 뒤의 연출이 끝나면** `host.onFinished()`. 틀이 랜덤박스 화면을 게임 위에 얹는다.
5. **나가기를 누르면** `host.onLeave()`. 어디로 갈지는 틀이 정한다.
6. 돌려주는 것: `playAgain()`(목표를 처음으로), `keepPlaying()`(박스를 닫고 계속), `stop()`(만든 것·리스너·DOM 을 모두 치운다).

**그 판의 한 줄.** 깬 순간 `note` 를 같이 실으면(`host.onClear({ seconds, note: tallyLine({ misses: 5 }) })`) 틀이 마지막 화면(다시 하기가 있는 곳)의 기록 아래에 그대로 적는다. 그 판에서 잃은 것·아쉬운 것을 짧게 — 게임이 자기 끝 장면에서 보여 준 줄과 같은 말이면 된다.

**최고 기록은 틀이 든다.** 게임은 `suaci.<id>.best` 같은 칸을 만들지 않는다. 이 놀거리에서 가장 빨랐던 초는 `host.best()`(깬 적이 없으면 `undefined`)로 읽는다 — `onClear` 가 이번 기록을 적으므로 **`onClear` 를 부르기 전에** 읽어 둔다. "깬 적 있는 사람"을 가릴 때도 `host.best() !== undefined`.

**끝 화면의 자리**(`frame.showEnding(note, title, fromY, extra)`): `note` = 그 판의 숫자 `tallyLine({ misses, combo })`(`lib/game-words` — "MISS 3 · COMBO ×5", 없으면 "PERFECT!"나 "CLEAR!"), `title` = 걸린 시간 `recordText(seconds)`(가장 크게), `extra` = 내 최고와 견준 줄 `recordLine(seconds, before) ?? ""`(둘 다 `lib/game-labels` — 처음이면 줄 없음, 더 빨랐으면 "내 최고 기록! 2.2초 줄였어요", 아니면 "내 최고 49.4초까지 2.6초"). 게임마다 "신기록!" 같은 자기 말을 만들지 않는다.

**점수로 겨루는 게임**은 깬 순간 점수를 같이 싣는다: `host.onClear({ seconds, score })`(`score` 는 0 이상의 정수, `seconds` 도 늘 같이 — 서버가 판의 시간을 대어 본다). 그러면 틀의 끝 화면이 초 대신 점수로 내 최고와 견주고("150점 올렸어요"), 이 기기의 최고 점수는 `host.bestScore()` 로 읽는다. 주간 랭킹에 점수로 오르려면 어드민의 놀거리 `게임 규칙`에서 줄 세우기를 `score` 로, 받는 가장 큰 점수(`scoreMax`)를 정한다 — API 코드는 고치지 않는다.

게임이 하지 않는 것: `localStorage` 에 기록 쓰기, 보상 뽑기, 주소 옮기기, 다른 게임 import. 여러 게임이 같이 쓸 코드는 `src/lib/`(아바타 `lib/avatar`, 에셋 받기 `lib/asset-kit`)로 올린다.

## 같이 쓰는 부품 (`src/lib/game-kit/`)

새로 만들기 전에 먼저 쓴다. 쓰는 본보기는 `src/activities/clock-out/game/`.

- `frame` — 나가기·소리 단추, 위 가운데 판(목표의 수·시계 — `setClock(seconds)`, 소수 한 자리), 조작 안내 한 줄, 끝 화면, `recordSeconds`. 게임만의 표시는 `frame.root` 에 더한다.
- `fetch`(`fetchCast`) — 내 아바타와 소품을 같이 받고 진행을 알린다. `actor` — 받은 아바타(몸짓은 게임이 `poseBone` 으로 준다).
- `sound` — 효과음과 이어 도는 배경 음악, 끄기 기억, 아이폰 무음 스위치. 소리 끄기는 refresh 에 하나다(`suaci.refresh.muted`, `Sounds` 가 알아서 읽고 쓴다) — 게임이 `suaci.<id>.muted` 를 따로 두지 않는다.
- `play`(`Play`) — 게임 하나의 뼈대(받기 → 첫 손짓 → 놀기 → 깸 → 끝 화면 → 틀에 넘기기). 새 3D 게임은 이것을 물려받아 규칙·무대·몸짓만 채운다. 끝 장면이 남다른 게임은 물려받지 않고 아래 부품을 골라 쓴다.
- `round-clock`(`RoundClock`) — 판의 시계. `start()` 가 `onRound` 를 부르고, `stop()` 이 기록과 끝 화면의 글(`seconds`·`before`·`title`·`extra`)을 준다. 내 최고를 `onClear` 보다 먼저 읽는 순서를 지켜 준다. `loop`(`Loop`) — 프레임 돌리기와 멈추기.
- `stage`(`BaseStage`) — 무대의 바탕: 캔버스 크기, 그림자(`shade`), 비친 빛(`reflect`), 세계의 자리를 화면의 자리로(`project`), 치우기. 빛의 색과 카메라는 게임이 정한다.
- `solid`(`Solid`) — 둥근 상자·알약·공을 색칠해 한 덩이로 굽는다. 모서리와 결은 게임이 정한다(`Cut`).
- `maths`(`clamp`·`unit`·`smooth`·`wrap`·`swing`) · `random`(`shuffled`·`pick`) — 셈과 섞기.
- `input` — 덮인 화면·단추에서 온 키를 거른다. `theme` — 두 색과 움직임 줄이기. `dom` — 인라인 스타일.

## 틀이 하는 것

- 시작 화면 `components/game/GameIntro` — 이름, 목표, 시작.
- 랜덤박스 `components/game/PrizeBoxes` — 포인트·박스 수·박스 속은 어드민의 놀거리 기록 `게임 규칙`에 적고 **서버가 뽑는다**(하루 첫 판에만). 틀은 서버의 답(`lib/play-session`)을 보여 줄 뿐이라 게임 코드에는 보상이 없다. 손님이 받은 것은 그 기기의 식별값에 묶여 있다가 로그인하면 계정으로 옮겨진다. **게임마다 그 게임에서만 나오는 옷이 한 벌 있다** — 새 게임을 열 때는 옷장 무늬 하나(`src/lib/avatar/outfit.ts` 의 `PRINTS`, 이름은 `closet-labels.ts`, 그림은 아바타 묶음의 `avatar/prints`)를 더하고, 그 옷을 잠긴 옷 목록(받는 곳 = 게임 이름)과 그 게임의 박스 풀에 넣는다. 같은 옷을 여러 게임에 넣으면 금방 바닥난다.
- 깬 기록 `lib/play-record` — 목록의 "깼어요" 표시.
- 경쟁 `lib/compete`(판정) · `components/game/useRivals`(서버 값) — 시작 화면에 내 최고와 넘을 기록(이번 주 내 바로 위 사람, 순위가 없으면 1위), 끝 화면에 내 최고와 견준 말(깼으면 "내 최고 기록!" 도장)과 이번 주 내 순위·바로 위아래 사람·"○○님을 넘었어요". 순위와 남의 이름·기록은 서버(`GET /me/ranking`·`GET /events/{slug}/ranking`)가 준 값만 쓴다. 손님은 이 기기의 내 최고만 견주고 순위는 로그인하면 오른다고 알린다. 게임은 할 일이 없다 — 깬 기록만 제대로 알리면 된다.
- 틀 전체 `components/game/GameShell`, 입구 `components/game/GameEntrance`(열리기 전·끝난 뒤의 문구).

## 색과 글

**화면에 나가는 말은 모두 세 언어다**(`lib/game-words` 의 `say({ ko, en, ja })`, `goal.ts` 는 `Words`). 3D 물건에 찍힌 글씨와 읽어 주는 이름(`aria-label`)도 같다. 판정은 게임에서 두루 쓰는 말만 쓴다(PERFECT · MISS · COMBO ×3 · CLOSE!). 문장은 두 자리에만 둔다: 인물의 말풍선(짧은 말 한마디)과 하는 법 한 줄. 재치 있는 한 줄 평, 해설, 농담은 쓰지 않는다(오너 2026-12-30 — "AI 같은 텍스트").

사이트의 두 색만 쓴다: 바탕 라임 `#CAF15E`, 글씨 짙은 초록 `#08341E`(패키지 인쇄 키컬러). 게임 세계(3D) 안은 게임의 것이지만, 그 위에 얹는 글자·단추·판은 두 색으로 그린다. 틀의 글자는 `lib/game-labels.ts`.

## 확인

`pnpm exec tsc --noEmit` · `pnpm lint` · `pnpm test` — `activities/games.test.ts` 가 id 모양과 겹침을, `components/game/GameShell.test.tsx` 가 틀과 게임 사이의 약속을 지킨다. 화면은 `pnpm dev` 로 띄워 `/refresh/<주소>` 에서 폰 크기로 본다.
