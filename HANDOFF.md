# unbox(택배 왔다) 3D 다시 만들기 — 인계 (2026-12-28)

## 한 것
- 판정 고침: "살살" 구간의 빠르기를 뜯긴 길이가 아니라 **손이 간 길이까지만** 센다(`round.ts` `hasteOf`). 모서리를 안쪽으로 질러 돌면 뜯긴 데가 손보다 앞서 뛰어, 한계 아래로 그어도 삐끗하던 것이 원인이었다. 테스트 둘(`round.test.ts` "억울한 삐끗이 없다", "…130% 는 삐끗한다") — 고치기 전 코드에서는 앞의 것이 실패한다.
- 살살 구간을 6~8번 상자에도 넣음(`tapes.ts`, `FRAGILE_FROM = 5`). 잘하는 손(모형) 26.8~27.0초, 브라우저의 대신 하는 손 28.9~29.4초·삐끗 0.
- 화면을 three.js 무대로: `stage`(카메라·빛·화면→상자 윗면), `room`(현관), `parcel`(상자·날개), `tape`(테이프·틈·빗금 막대·딱지·고리), `goods`(눈 달린 물건 10), `cat`(도형 고양이), `hero`(무릎 꿇은 아바타, 오른팔은 칼 자리를 보고 푼다), `probe`, `Game`. 2D 파일(paint·layout·fx)은 지웠다.
- 손길은 화면 px 이 아니라 **상자 윗면에 쏜 자리의 차이**(상자 칸)로 판정에 넘긴다 — 비스듬히 봐도 보이는 테이프를 따라 그으면 칼이 따라간다.

## 남은 것 (차례대로)
1. `pnpm check:readability` — unbox 에서 87건("중첩 호출": 인자 안의 계산식·호출). 값을 const 로 빼면 된다. 나머지 검사(format·lint·tsc·test)는 통과.
2. 오너 추가 지시: 상자에서 나오는 물건 10개는 힉스필드에 있는 3D 모델에서 고른다 — `.engineer-probe/hf-3d-catalog/README.md`(찻잔·가방·꽃다발·시계·컵케이크·풍선 강아지 등, 12/25~26 의 15개는 빼고). `goods.ts` 의 도형 물건을 glb 로 바꾸고 `assets.ts` 의 `MODELS` 에 올린다(`fetchCast` 의 `onProp`). 크기 줄이기 필요. 한도 12크레딧, 아직 0 씀.
3. 소리 파일이 없다(`public/events/unbox/{rip,slip,open,hop,meow,win,bgm}.mp3` — 지금은 404 로 조용히 넘어간다). 코드는 부르고 있다.
4. 끝 장면 구도: 사람이 발을 우리 쪽으로 누워 얼굴이 안 보이고 화면 아래 절반이 빈다. 물건이 사람을 둘러싸게(`goods.ts` CIRCLE_*), 카메라(`stage.ts` FAR_*)를 다시 잡는다.
5. 고양이가 세운 폰에서 보이는지 확인 못 함(`cat.ts` NOOKS 를 옮긴 뒤 안 봄). 쌓인 택배(`room.ts` PILE)도 화면 안에 있는지.
6. 뜯는 순간(날개 벌어짐·물건 튀어나옴·번쩍 들기), 삐끗(손 털기)의 화면을 아직 눈으로 안 봄. 360×640·844×390 도 안 봄.
7. `thumb.webp`·목표 그림(지금 `box.svg`), `index.ts` 의 thumbnail.
8. 디렉터 채점.

## 함정
- 아바타 팔이 짧아 상자 앞쪽까지 손이 안 닿는다 → 자루가 긴 칼을 쥐게 하고, 자루를 손바닥까지 늘인다(`hero.ts` findSpots). 손과 칼끝의 거리는 probe 의 `handGap`.
- 날개를 조금이라도 들면 테이프가 날개 밑에 가려진다(그래서 뜯는 동안 날개는 닫혀 있다).
- 끝 화면(공용 틀)은 라임 판이 화면을 덮는다 — 3D 끝 장면은 그 전 2.1초(`SHOW_AT`)뿐이다.

## 재는 법
- 모형: `pnpm exec vitest run src/activities/unbox`.
- 화면: `http://localhost:3024/refresh/unbox?probe` → `window.__unbox.read()` 가 테이프 길의 화면 좌표(`path`), 뜯긴 길이, 스티커·살살 구간을 준다(읽기만). 한 판 도는 스크립트: `/Users/dohyeon-u/Documents/github/suaci/.playwright-mcp/unbox-3d/play.js`(Playwright MCP `browser_run_code_unsafe` 의 filename, 맨 위 CFG 로 크기·빠르기·tag).
