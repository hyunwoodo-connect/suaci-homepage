# first-out(차 좀 뺄게요) 3D 다시 만들기 — 인계 (2026-12-28)

브랜치 `feat/first-out`, 커밋 `31ea3bd` 까지. 공통 브리프: `../.engineer-probe/refresh-3d-rebuild-brief.md` (맨 끝 "추가" 절 포함).

## 한 것

- 판정을 몸 쓰는 놀이로 옮겼다(`game/round.ts`·`rules.ts`): 한 주차장에서 월~금 닷새(최소 수 2·3·4·4·4). 차를 쓱 쓸면 아바타가 달려가 밀고, **민 차는 막히는 데까지 굴러간다**. 밀기 횟수 제한·판 다시 깔기는 없다. 막힌 쪽으로 밀면 엉덩방아(1.25초 묶임), 연달아 셋이면 전화("차 좀 빼 주세요", 2.4초부터 길어짐). 금요일은 길이 뚫린 순간 차가 굴러오고, 1.7초 안에 마주 밀면 붙잡는다.
- 판을 굴러가기 규칙으로 다시 캤다(`game/testing/mine.ts`, `pool.ts` 날마다 12개 + 깬 사람의 월요일 12개).
- 3D 화면: `stage.ts`(카메라는 화면 비율에 맞춰 물러선다) · `lot.ts`(바닥·벽·차단기·요일 표지·기둥) · `cars.ts`(눈 달린 차, 구르기·떨어져 놓이기·폴짝·번쩍) · `hero.ts`(아바타 몸짓 일곱) · `cat.ts`(고양이와 화살표) · `hud.ts`(요일·점·말풍선) · `grid.ts`(칸↔무대, 손짓 읽기, 서는 자리 — 테스트 있음) · `probe.ts`(읽기 창).
- 소리 9개와 배경 음악은 파이썬으로 합성해 ffmpeg 로 mp3 로 만들었다(`public/events/first-out/`). 목록 그림 `thumb.webp` 는 게임 화면에서 오렸다.
- 검사: format:check · lint · tsc · test(257 파일 2421개) · check:readability · build 통과.

## 남은 것 (중요한 것부터)

1. **힉스필드 3D 에셋을 쓰라는 오너 지시가 아직 안 들어갔다.** 지금 차·차단기·고양이는 전부 기본 도형 조립이다. `../.engineer-probe/hf-3d-catalog/README.md` 와 sheet-1~4.jpg 를 보고: 짝 동물은 목록의 안 쓴 것(양·거북·풍선 강아지 등)에서 고르고, 장난감 차 한 종류(+버스)와 차단기는 새로 만든다(그림 한 장 → `meshy_t2_5_image_to_3d`, 면 6000). 한도 12크레딧, **지금까지 쓴 크레딧 0**. 넣을 자리: `assets.ts` 의 `MODELS`, `Game.open()` 의 `onProp`, `cars.ts` 의 `buildCar`(받은 모델을 색만 바꿔 복제), `cat.ts` 의 `buildCat`.
2. 화면 아래 3할이 빈 땅이다(세로 화면은 폭에 맞춰져서). 받은 소품(주차 고깔·카트 따위)을 앞마당에 놓거나 카메라를 더 눕힌다.
3. 전화 받는 팔 자세(`hero.ts` 의 `CALL_ARM`)는 어림값이다 — 전화기가 귀 옆에 오는지 가까이서 보지 못했다.
4. 디렉터 채점을 받지 않았다. 소리는 귀로 들어 보지 못했다(합성 파일이 404 없이 실리는 것까지만).
5. 목표 그림 `gate.svg` 는 2D 때 것 그대로다.

## 함정

- check:readability: 호출 인자 안에 호출·삼항·계산식 금지. 먼저 const 로 뺀다.
- 판(pool)을 바꾸면 `round.test.ts` 의 "어떤 손이 얼마나 걸리나"가 같이 움직인다. `rules.ts` 의 PUSH_MS·FLOP_MS 를 바꿔도 그렇다(판을 캘 때도 같은 값을 쓴다).
- 가로 차의 눈동자는 만들 때 카메라 쪽으로 돌려 굽는다(`buildCar` 의 turn).
- `.playwright-mcp/` 는 남의 스크린샷 폴더다 — 커밋하지 않는다.

## 재는 법

- 손 모형: `pnpm exec vitest run src/activities/first-out`.
- 브라우저의 대신 하는 손: 개발 서버(3023)에서 `/refresh/first-out?probe` 를 열면 `window.__firstOut.read()` 가 차마다의 화면 자리·쓸 거리·풀이의 다음 밀기를 내준다. 스크립트 `../.engineer-probe/first-out-3d/hand.js` 를 Playwright MCP `browser_run_code_unsafe` 의 `filename` 으로 준다(맨 위 OPTS: mode expert|mash|wait|flop, 화면 크기, 스크린샷 때). 변형: `hand-run.js`·`hand-flop.js`·`hand-miss.js`·`hand-wide.js`·`hand-small.js`.
- 판 캐기: `testing/mine.ts` 의 `mine(날, 개수, 씨앗)` 을 vite-node 로 부른다.
