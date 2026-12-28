# unbox(택배 왔다) — 인계 (2026-12-28, 둘째 에이전트)

## 지금

- 3D 무대·아바타로 한 판이 끝까지 돈다. 검사(format·lint·tsc·check:readability·unbox 테스트 84·build) 통과.
- 상자에서 나오는 물건 10개는 힉스필드에 있던 모델(11월 풍선 장난감)이다: 찻주전자·도넛·시계·마카롱·스케이트보드·컵케이크·가방·팽이·꽃다발·풍선 강아지. 4천 면·384px webp·meshopt 로 줄여 하나 56~81KB(`public/events/unbox/*.glb`, 목록은 `assets.ts` `MODELS`, 차례와 눈 자리는 `goods.ts` `KINDS`). 크레딧 0.
- 소리 일곱(rip·slip·open·hop·meow·win·bgm)은 직접 합성했다(파이썬 numpy → ffmpeg mp3). 귀로 들어 보지는 못했다 — 크기(-2~-3dB 최고)와 길이만 확인.
- 카메라를 물려 머리가 다 보인다(`stage.ts` AIM·BOX_SHARE). 끝 장면은 눕지 않고 두 팔을 들고 들썩이며, 물건 열 개가 무릎 앞에 두 줄로 모인다(`hero.ts` flop, `goods.ts` FRONT_ROWS, `stage.ts` FAR_AIM).
- 뜯으면 물건을 두 손으로 가슴 앞에 내밀어 보인다(`hero.ts` SHOW) — 전에는 얼굴을 가렸다.
- 살살 구간 한계 165→135칸/초(`gentle.ts`). 잘하는 손: 모형 30초 넘음(테스트가 지킨다), 브라우저 32.6초·삐끗 0. 느린 손(삐끗 2): 57.3초.
- 목록 그림 `thumb.webp`, 목표 그림 `box.webp` 는 게임 화면에서 오렸다.

## 남은 것

1. 소리를 사람 귀로 듣고 고르기(특히 meow·bgm). 만드는 스크립트는 저장소에 없다 — 다시 만들려면 새로 짠다.
2. 가로 화면(844×390): 무대가 작게 보이고, 시작 말풍선이 얼굴을 덮는다(`Game.ts` say 의 y 96).
3. 머리 장식이 아주 큰 아바타는 머리 꼭대기가 시계 알약에 닿는다.
4. 디렉터 채점.

## 함정

- 아바타 팔이 짧아 상자 앞쪽까지 손이 안 닿는다 → 자루가 긴 칼(`hero.ts` findSpots). 손과 칼끝의 거리는 probe 의 `handGap`.
- 날개를 조금이라도 들면 테이프가 날개 밑에 가려진다.
- 끝 화면(공용 틀)은 라임 판이 화면을 덮는다 — 3D 끝 장면은 그 전 2.1초(`SHOW_AT`)뿐이다.
- 받은 모델은 얼굴이 +x 를 본다(`goods.ts` FACE). 찻잔(56e082)과 풍선 강아지 일부는 텍스처가 회색·탁하게 온다 — 찻잔은 그래서 뺐다.

## 재는 법

- 모형: `pnpm exec vitest run src/activities/unbox`.
- 화면: `http://localhost:3024/refresh/unbox?probe` → `window.__unbox.read()`. 한 판 도는 스크립트는 `/Users/dohyeon-u/Documents/github/suaci/.playwright-mcp/unbox-3d/` 의 `play-n.js`(390, 잘하는 손), `play-b.js`(360×640), `play-c.js`(844×390), `play-d.js`(느린 손·삐끗 장면).
