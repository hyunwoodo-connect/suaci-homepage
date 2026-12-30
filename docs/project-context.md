# suaci — 프로젝트 컨텍스트 (2026-10-18 기준)

> 브랜드·비주얼·진행 상황. 코드 규칙은 `AGENTS.md`. claude.ai 프로젝트 지식으로 붙여 넣어도 된다.
>
> **⚠️ 브랜드 최신 기준 (2026-12-08 새 시안, 오너 확정):** **색은 둘뿐: 바탕 라임 #CAF15E · 글씨·아이콘·선 짙은 초록 #08341E** — 패키지 인쇄 키컬러(SUACI_LIME·SUACI_GREEN, 12/11 작업지시서)가 기준이다(2026-12-30 오너: "패키지 확정된 게 키컬러") (buy 버튼·흐르는 띠·현재 메뉴는 뒤집은 조합) · 제품 표기 **take 01 / facial relief serum mist, 향은 따로 lime & basil**(서랍 'take 01 확정본 (12.14)' — 'facial serum mist'·'lime & basil scent' 와 그전 이름들은 쓰지 않는다). 옛 값 #D2F074·#0B5C35(12/8 시안)·#A9FF39(10/27)는 쓰지 않는다. 틈은 2026-12-22 에 main 으로 들어왔다 — 게임 틀·꾸미기 판·3D 세계의 라임도 2026-12-30에 두 색으로 맞췄다(에셋에 구워진 색은 그대로).

## 일하는 규칙 (반드시)

- 답변은 **한국어**로.
- **이미지·영상 생성(크레딧 소모)은 바로 하지 않는다.** 먼저 계획·프롬프트·비용을 제안하고 확인("ㄱㄱ", "응", "해봐")을 받은 뒤 생성.
- 타사 브랜드 에셋을 우리 브랜드 이미지로 가공하지 않는다(리라벨·합성·얼굴 교체 금지). 레퍼런스는 그대로 두고 "reference · replace before launch" 태그를 붙인다.
- 실사풍 AI 모델 컷은 **시안용 자리 채움**. 출시 전 실사로 교체.
- 히어로 영상에 모션 블러·크로스페이드 등 효과를 넣지 않는다. 원본 하드컷 루프.
- 저장소 작업은 검증(`npx tsc --noEmit` · `pnpm lint` · `pnpm test`) 통과 후 완료 선언. 모바일 우선 확인. 오너가 "main에서 바로" 지시 → 브랜치 없이 main 커밋.

## 브랜드

- 브랜드 **suaci** (워드마크 소문자). 코스메틱 D2C, 개발자 도현우 + 파트너.
- 제품 **테이크 01 페이셜 릴리프 세럼 미스트** (영문 take 01 / facial relief serum mist, 향 표기는 따로 lime & basil — 이름에 붙이지 않는다), **중량 100 g / 3.52 oz., 단일 SKU**. 이름·설명·사용방법·주의사항·제조업자(㈜에스엘씨)·제조국은 **서랍 '⭐ take 01 확정본 (12.14)'의 표시 문구**를 그대로 쓴다(`messages` 의 `store.*`, `constants/product-notice.ts`). 판매가 ₩19,900(출시 초기, 정가 ₩24,900 — 오너 2026-12-07. 화면에는 판매가만). (옛 'brume no.1'·'라임바질 페이셜 세럼 미스트'·'페이셜 세럼 미스트'·100 ml 표기는 쓰지 않는다.)
- 슬로건 **take suaci** — 마침표를 붙이지 않는다(오너 2026-12-09, 단상자 옆면도 `take suaci`). (take a break → take suaci) 브랜드 성격: **유쾌한 리프레쉬**. 명상·힐링·진정 톤 아님.
- 브랜드 스토리 한 줄: "for the days your mind gets sensitive before your skin does." 본문: "people, pings, all day long. some days it's not your skin that needs a break first. / suaci is a quick, playful refresh. not silence, not meditation. just a spray, a little laugh, and back to your day."
- 사이트 언어 **한국어(기본, 2026-10-26 #93) + 영어 + 일본어**. 영문 카피 **전부 소문자**. 미니멀 카피.
- 금지 표현: 치료/효과/개선, 기능성 암시. "no sting" 류 문구는 출시 전 표현 가능 여부 확인 필요.

## 비주얼

- 사이트의 모든 화면이 라임 바탕에 짙은 초록 글씨다 — 위에 흐르는 띠, 왼쪽 브랜드(서 있음)·오른쪽 사진이나 내용(스크롤). 주문서·주문·계정·약관·로그인 같은 안쪽 화면도 같은 틀(왼쪽에 큰 제목, 오른쪽에 내용)이다.
- 색: **바탕 `paper #CAF15E`(라임) · 글씨·아이콘·선 `ink #08341E`(짙은 초록)** 둘뿐이고 값은 `globals.css` 의 `:root` 한 곳(CSS 밖에서 쓰는 같은 값은 `constants/site.ts` 의 `BRAND_COLORS`). 뒤집는 곳(buy 버튼·흐르는 띠·현재 메뉴·완료 뱃지)은 `bg-ink text-paper`. 보조 단계(`ink-soft`·`grey`·`edge`·`line`·`studio`)는 그 둘을 섞은 값이고, 둘 밖의 색은 에러 글자 `alert #A51D12` 하나다. 화면에 색 값을 직접 적지 않는다 — 예외는 사진 위 흰 라벨·흰 바탕 제품컷의 여백, 카카오·네이버 공식 버튼, take four 의 자기 팔레트, React 밖에서 그리는 게임 화면(꾸미기 판·게임 안 표시 — 같은 두 색을 값으로 적는다).
- 폰트(브랜드 기준 Geist·Pretendard, 2026-11-04): Geist 는 next/font(`src/lib/fonts.ts`, [locale] 전용 — 이벤트 레이아웃은 자기 파일에서 따로 부른다. 같은 호출을 두 레이아웃에 두면 글꼴 CSS 가 합쳐져 홈이 이벤트 글꼴 조각을 미리 받는다). 한글은 Pretendard, 일본어 화면은 Pretendard JP — 둘 다 jsdelivr 동적 조각판(`src/constants/fonts.ts`). 언어별 한중일 글꼴은 `--font-cjk` 변수(globals.css). 일본어는 `palt`. 소문자 본문엔 자간 금지.
- 로고: 스토어의 워드마크는 그림이 아니라 글자다(`StoreNav` 의 `.store-logo`, 글씨색 ink). 그림 파일은 사이트 잠금 화면만 쓴다(`public/brand/logo-ink.svg`, 짙은 초록). 옛 검정·흰 SVG 와 손글씨 대문자 로고는 지웠다.
- 파비콘·아이콘은 워드마크의 `s`를 라임 바탕에 ink로(`src/app/favicon.ico`·`apple-icon.png`, 매니페스트 `public/brand/icon-{192,512}.png`). 공유 미리보기(OG)는 라임 바탕 위 짙은 초록 워드마크 + 아래 짙은 초록 띠(`src/app/opengraph-image.png`).
- 모델: 20대 중후반 동아시아 여성, 밝고 행복한 표정(무표정 X), 포즈 반복 X. 히어로 모델(라임 니트 카디건) 컷을 레퍼런스로 유지.
- 배경색은 스튜디오 그레이로 통일. 라임이 매번 등장하는 건 지양, 라임 **색**을 쓰는 쪽.

## 스토어 화면 (2026-12 시안 "반반 화면")

맨 위 흐르는 띠(_take suaci — 제품 표기_, 위로 스크롤하면 거꾸로) → 화면을 둘로: 왼쪽은 워드마크·언어(ko/en/ja)·계정·메뉴(take 01 · story · lookbook · refresh — 오너 12/22: 이벤트 탭은 refresh 가 됐다)·가운데 글·아래 링크, 오른쪽은 사진이나 내용. **틀은 모든 화면에서 똑같다**(오너 12/8: 헤더가 화면마다 바뀌면 산만하다 — 좌우 반반·같은 워드마크·같은 가로 메뉴). 문서가 보통처럼 스크롤되고 넓은 화면에서는 왼쪽이 제자리에 붙어 있다(왼쪽은 스크롤되지 않는다). 화면을 옮기면 틀은 그대로 서 있고 왼쪽 가운데 글과 오른쪽 칸만 바뀐다 — 새 내용은 늘 아래에서 올라온다. 폰은 한 줄로 쌓는다(메뉴는 사진 위 막으로 펼침).

- `/` 홈: 큰 'take 01' · 제품 표기 · 100 g · 가격 · **buy**, 오른쪽에 제품 사진이 아래에서 밀고 올라오며 돈다. 처음 열면 인트로(ta/ke/sua/ci 네 칸, 방문당 한 번).
- `/take-01` 제품(2026-12-09 오너: 더 간결하게): 왼쪽은 **홈과 같은 글**(이름 · 향·용량·값 한 줄 · 배송비)에 수량 + buy 와 반품 제한 고지(붙어 있다)만 둔다 — 가격표의 선, 한 줄 소개, 작은 사진은 왼쪽에 두지 않는다. 작은 사진은 큰 사진에 붙는다(`Thumbs` — 넓은 화면은 사진 위 왼쪽 아래의 작은 판, 폰은 사진 바로 아래 한 줄). 사진 아래(`TakeDetails`)는 한 줄 소개 → 사용법·전성분·배송 안내(접이 칸) → 상품정보제공 고시(접지 않는다 — 계약 전에 보여야 한다. 대신 칸마다 선을 긋지 않고 간격으로만 나눈다). **폰은 사진 → 이름·가격·buy → 긴 내용 순서**(`globals.css` 의 `data-view="take"` 규칙)이고, buy 줄이 화면 밖에 있는 동안 아래에 구매 띠가 붙는다(`BuyButton` 의 `hasPhoneBar` — 넓은 화면은 왼쪽이 늘 보여 필요 없다).
- **폰은 넓은 화면과 다른 디자인이다(2026-12-09 오너: 좁은 화면이 비좁아 보이면 안 된다)**:
  - 위 줄은 얇은 한 줄(57px) — 작은 로고 왼쪽, 언어·계정·메뉴 오른쪽. 큰 가운데 로고는 폰에 두지 않는다. 언어는 지금 언어만 보이는 고르기 하나(`StoreNav` 의 `LocaleSelect` — 진짜 select 를 투명하게 덮는다).
  - 제품 사진은 옆으로 넘긴다(`Reel` 의 `isSwipeOnPhone`, `globals.css` 의 `.store-reel[data-swipe]`). 작은 사진 줄은 사진 **바로 아래**에 붙인다(`Thumbs`) — 고르는 곳과 보는 곳이 떨어지면 안 된다. 사진 위에 장 수(1 / 7).
  - 홈의 첫 화면은 위 줄 + 사진 + 제품·buy 로 꽉 채우고, 맨 아래 안내는 그 아래에 둔다. 맨 아래는 짧게: 링크는 한 줄로 흐르고, 사업자 정보는 글처럼 이어 붙인다(법정 표시라 접지 않는다 — 전자상거래법 시행규칙 제7조).
  - 기본 세팅(`app/layout.tsx` 의 viewport·metadata, `globals.css` 맨 위): **확대하지 않는다**(maximum-scale=1 + `touch-action: pan-x pan-y` — 아이폰은 뒤의 것으로 막힌다. 입력칸 글자는 16px 아래로 내리지 않는다), 옆으로 밀리지 않는다(`overflow-x: clip` — hidden 으로 바꾸면 넓은 화면의 붙어 있는 조각이 깨질 수 있다), 글자 자동 확대·누름 번쩍임·어두운 화면 색 뒤집기·숫자의 전화번호 자동 링크를 끈다, 노치 자리(`viewport-fit=cover` + `env(safe-area-inset-*)`), 홈 화면 추가(`appleWebApp`), 자동 채움·깜박이는 막대의 색.
  - 움직임: 화면을 옮기면 새 내용이 아래에서 살짝 오르고, 메뉴는 위에서 펼쳐지며 칸이 차례로 오른다. 큰 칸(룩북 사진·이벤트 띠·제품의 긴 내용)은 스크롤로 들어올 때 오른다. 가운데 글(.store-mid)은 옮기지 않는다(안에 화면에 붙는 구매 띠가 있다).
- 2026-12-09 디자인 리뷰(Impeccable) 반영 — 지킬 것: ① 작은 보조 글자는 `text-grey`(바탕 대비 7.4:1), 입력칸·칩·체크박스 테두리는 `border-edge`(4.7:1), 칸을 가르는 장식 선만 `border-line`. ② `globals.css` 에 직접 쓰는 색은 범위 변수(`var(--ink)`·`var(--grey)`…)로 — `var(--color-ink)` 는 `:root` 에서 계산된 값이라 스토어 안에서도 검정이 된다. ③ 체크박스·라디오는 `.store` 규칙이 직접 그린다(브라우저 기본 흰 상자 금지). ④ buy 는 왼쪽 글의 폭을 채운다(`isWide`). ⑤ 로그인·재구매 시트는 넓은 화면에서 왼쪽 칸 아래에 붙는다(buy 가 있는 쪽). ⑥ 폰 메뉴는 꽉 찬 바탕(뒤 화면이 비치지 않게).
- `/story`: 왼쪽에 큰 첫 문장, 오른쪽에 사진과 글 세 줄·슬로건. `/lookbook`·`/lookbook/NN`: 룩북(오른쪽 절반의 두 줄 격자 / 컷별 가로 넘김 — 사진이 있을 때만). `/refresh`: 잠깐 쉬러 오는 곳(오너 12/22) — **쇼핑 화면과 아예 다른 공간이다(오너 12/30)** — 이 화면만 반반 틀을 풀고 화면 가득 하늘이 된다. 맨 위는 **MY ISLAND**(`lib/refresh-world`): 떠 있는 섬에 내 아바타가 산다 — 게임은 섬에 올리지 않는다(오너 12/30). **쉬는 방법마다 섬이 하나씩 있다**(오너 12/30 "컨셉이 있고 설계가 있이"): 휴가·캔디·달밤·구름, 섬마다 한 벌(옷 다섯 칸, `lib/avatar/sets.ts`)이 있고 다 모으면 그 섬으로 이사한다(MOVE IN — 하늘·땅·소품·아바타의 춤이 통째로 바뀐다, 섬의 모습은 `refresh-world/isles.ts`). 처음에는 누구나 흰 옷에 까만 단발로 라임 섬에서 시작하고, 뒤에 다음 섬의 표지가 떠 있다 — 모을수록 다가온다. 처음 섬에는 소품을 두지 않는다. 아바타는 땅을 딛고 서서 춤춘다(`lib/avatar/dance.ts` — 톡 누르면 뛰며 다음 춤, 밀면 돈다). CUSTOMIZE 를 누르면 그 자리에서 옷장이 열린다: 아래 판은 섬마다의 한 벌(SET — 모은 칸과 그림자 칸, TRY 는 잠긴 벌도 그 섬에 선 채로 입어 본다)이고, 아바타 양옆의 장비 칸을 누르면 아래 서랍이 그 칸의 옷으로 바뀌고, 고르면 그 옷을 보여 주는 몸짓과 조각이 터진다. 잠긴 옷은 입어만 볼 수 있다. 옷을 고른다고 아바타를 돌리지 않는다. 옷장은 여기에만 있다 — 놀이(틈) 안에는 두지 않는다(오너 12/30). 단추는 눌리면 쑥 들어가는 두툼한 젤리, 칸은 떠 있는 흰 판(`globals.css` 의 `.play-*` — 사이트의 각진 Button 을 여기 쓰지 않는다). **말은 게임에서 두루 쓰는 말이나 그림으로(오너 12/30)**: GAME START·RETRY·DAILY QUEST·CLEAR!·BEST·NEW RECORD!·SHOP·WEEKLY RANKING, 꾸미기·이름 바꾸기·옷장 탭은 그림. 문장은 오류와 로그인 안내에만 짧게(게임 틀의 말은 `lib/game-labels.ts`). 옷에는 등급(기본·레어·에픽·전설)이 있고 표는 `lib/avatar/rarity.ts` 하나다: 전설을 걸치면 별가루가 돌고, 랭킹의 이름 옆에 에픽 이상이 걸린다. 무엇이 잠겼고 얼마나 드물게 나오고 값이 얼마인지는 서버(관리 툴)의 것이다. 아래로는: 내 아바타 → 내 포인트(또르르 오른다)와 랭킹에 보일 이름(손님은 로그인 안내) → **DAILY QUEST**(누구에게나 같은 오늘의 세 판, 다 깨면 상자: 바로 열면 STOP, 한 등급을 걸면 GO. 연 날마다 도장, 일곱 개면 에픽부터 — 하루 걸러도 안 없어진다. 서버가 답하지 않으면 전처럼 한 판을 권한다) → **LUCKY CAPSULE**(뽑기권이나 100P 로 돌린다. 화면의 확률은 서버가 뽑는 값 그대로이고 LEGEND 확정까지 남은 수를 늘 보인다. 돈으로는 돌릴 수 없고, 아깝게 놓친 척하는 연출을 넣지 않는다) → 스티커북(CLEAR 6 / 23, 차오르는 막대, 깬 게임이 둥근 스티커와 기록으로 모인다) → 아직 안 깬 게임(그림 칸, 폰 두 칸·넓은 화면 네 칸) → 이번 주 랭킹(게임을 골라 한 판만, 내 줄은 뒤집은 색) → 포인트로 받는 옷(모은 것에는 도장). **색은 내용물이 들인다**: 게임 목록 그림(모두 **실제 게임 화면**을 잘라 쓴 `cover.webp` — 게임과 상관없는 그림을 만들어 붙이지 않는다, 오너 12/30)·옷 그림·선물 상자·아바타는 원래 색 그대로 건다(refresh 화면만 — 게임 틀 안은 여전히 두 색으로 찍는다). 깬 기록은 기기의 것이라 서버가 그릴 때는 모두 '아직'이고 화면이 뜬 뒤에 스티커가 붙는다(`components/refresh/GameLobby`). 끝 화면은 아직 안 깬 다음 게임을 권한다(`lib/next-game` — 로비의 오늘의 한 판도 여기서 고른다). 친구 섬은 `/island/{코드}`(공유 단추가 만든 링크): 친구의 섬과 아바타·이번 주 기록을 보고 보물 세 자리 중 하나를 판다(하루 세 섬, 섬 주인도 포인트를 받는다). 게임 하나는 `/refresh/{주소}`(언어 접두사 없음)에서 게임 틀(시작 화면 → 게임 → 랜덤박스) 안에 돈다. 옛 `/events…` 주소는 미들웨어가 넘긴다. 탭은 `IS_REFRESH_MENU_VISIBLE`(`constants/site.ts`)로 숨길 수 있다. 게임을 더하는 법은 `docs/game-contract.md`. 있는 게임: 틈(`teum`), 퇴근할게요(`clock-out` — 누르면 걷고 떼면 상자에 숨어 5층에서 1층까지, 빨리 깬 순), 월요일 건너뛰기(`skip-monday` — 꾹 눌렀다 떼어 달력을 건너뛴다), 5분만 더(`five-more` — 울리기 전에 알람을 끈다), 산책 갈 사람?(`walkies` — 강아지에게 끌려가는 세 줄 달리기), 한 스쿱 더(`one-scoop` — 아이스크림 쌓기), 라임이 될 때까지(`till-lime` — 과일 떨어뜨려 합치기), 할 일 다 부숴(`to-do` — 벽돌깨기), 월급 사수(`payday` — 끌어서 동전 받기), 구겨서 던져(`toss-it` — 휴지통에 던지기), 뽁뽁이(`pop-pop` — 문질러 터뜨리기), 방해 금지(`do-not-disturb` — 알림을 그어서 끄기), 버릴 건 버려(`sort-it` — 분리수거), 연차 냈어요(`day-off` — 종이비행기), 꼬인 하루(`untangle` — 엉킨 줄 풀기), 풀메 하고 갈게요(`full-face` — 민낯의 손님에게 주문받은 화장품 일곱 가지를 밑그림 따라 100초 안에 발라 주고 사진을 찍는다. 하나만 남으면 재촉해 40초를 주고, 덜 바른 것도 칠한 만큼 점수를 준다. 점수를 다툰다), 차 좀 뺄게요(`first-out` — 퇴근길 주차장에서 막은 차를 끌어 밀어 빈 칸에 세운다), 청소는 얘가 해요(`robo-vac` — 로봇청소기 위에 서서 타고 먼지 50개를 먹는다), 택배 왔다(`unbox` — 테이프를 따라 그어 상자 10개를 뜯는다), 별 보러 갈래(`star-line` — 옥상에서 별을 이어 별자리 8개. 끊기면 기록에 +5초 — 벌로 붙인 시간은 `onClear` 의 `penalty` 로 서버에 따로 알린다), 빨래 끝(`laundry` — 갠 빨래 바구니를 안고 기우는 반대로 밀어 세우며 옷장까지 다섯 번), 라면 물 올렸어(`ramyeon` — 누르면 센 불, 떼면 약한 불. 넘치지도 식지도 않게 라면 세 그릇을 끓인다), 양말 한 짝 어디 갔어(`sock-pairs` — 방 곳곳에 낀 양말을 풀릴 때 확 당겨 열두 켤레를 맞춘다). 그 밖의 게임은 모두 빨리 깬 순.
- **buy 가 유일한 구매 시작점** — (로그인 시트 →) 재구매 시트 → 결제창. 시트·주문서·결제는 전과 같다.
- 사진: 화면마다 거는 사진은 `store/scenes` 가 정한다. 제품 사진 일곱 장(`PRODUCT_PHOTOS`, `public/image/v8/take-01-{hero,spray,with-box,flatlay,boxes,front-back,box}.jpg` — 오너 12/9 저녁의 에셋 묶음 `suaci_take01_에셋_전체/1_이미지`, 용기 라벨이 12/9 판이라 확정본과 글자가 다르다 — 실물 사진이 오면 모두 바꾼다)만 저장소에 있다. 흰 바탕의 두 장(front-back·box)은 잘리지 않게 칸에 통째로 넣는다(`isWhole`). 사진 파일은 에셋 묶음의 원본에서 한 번만 만들고(PNG → JPEG 품질 95·4:4:4, JPEG 는 그대로 — 여러 번 압축하면 병의 색 번짐이 얼룩진다) 화면에는 품질 92 로 낸다(`Photo` · `next.config.ts` 의 `images.qualities`). 시안의 생활 사진은 남의 참고용이라 저장소(공개)에 두지 않는다 — `NEXT_PUBLIC_REFERENCE_PHOTO_BASE`(따로 올려 둔 주소)로 불러와 'reference · replace before launch' 딱지를 붙여 보인다. **운영에도 일단 올린다(오너 2026-12-09)** — 운영 미디어 버킷 `events/site/reference-1208/`(미리 보기는 dev 버킷 `events/preview/redesign-1208/`), Amplify 가지마다 그 변수. 값을 빼면 제품 사진으로 채우고 **룩북(`/lookbook`, 12컷 격자 + 컷별 가로 넘김)은 닫힌다**. 진짜 사진이 오면 `scenes` 의 목록만 바꾼다.
- 사업자 정보(전자상거래법)·이용약관·개인정보처리방침은 모든 스토어 화면의 사진 아래(폰은 맨 아래).

## 저장소 `suaci-official` 상태

- Next.js 16 · React 19 · Tailwind v4 · next-intl · pnpm. AWS Amplify 호스팅(main 푸시 시 자동 배포), GitHub `hyunwoodo-connect/suaci-homepage`.
- 라우팅 `ko`(기본, 접두사 없음 — 2026-10-26 #93) + `en` + `ja`. 카탈로그 키 일치는 `src/messages/messages.test.ts`가 지킨다.
- 라우트: `/` · `/take-01` · `/story` · `/lookbook`(사진이 있을 때만) · `/refresh` · `/refresh/[slug]` · `/island/[code]` · `/checkout` · `/orders` · `/orders/[id]` · `/account` · `/account/addresses` · `/login` · `/signup` · `/password/*` · `/legal/[slug]`(terms·privacy·refund·business, 백엔드 `GET /legal/{slug}` 마크다운을 react-markdown으로, 원시 HTML 차단) · `/legal/[slug]/[version]`(개정 이력). 정책 본문은 코드에 없고 관리 툴(admin.takesuaci.com)에서 판(버전)으로 고친다. 상품목록·브랜드·장바구니는 없다(단일 SKU). `@/lib/api` seam은 지금 쓰는 메서드만 둔다(YAGNI).
- 컴포넌트 `src/components/store/`: StoreFrame·Ticker(언어 레이아웃 — 모든 화면의 틀), StoreView(좌우 배치)·StoreNav·StoreFoot·StoreLegal·StoreLink(화면 전환), scenes·Photo·Reel·Thumbs(사진), LookbookGrid·LookMid·LookScroller, BuyButton(구매), Intro, 화면별 글(HomeMid·TakeMid·StoryPane). 안쪽 화면은 `shell/PageShell`(같은 StoreView 에 제목과 내용을 꽂는다). 색은 `.store` 범위의 `--paper`·`--ink`(globals.css) — `bg-paper`·`text-ink` 가 그 값을 따른다. 상수 `constants/product.ts`·`store.ts`.
- 에셋: `public/image/v8/`(제품 사진 7장, 1년 캐시 `customHttp.yml` immutable — 바꿀 땐 같은 이름으로 덮지 말고 새 이름·새 폴더), `public/brand/`(하루).
- 공용 조각 — 새로 만들기 전에 먼저 쓴다: 입력칸 `ui/InputField`(ref 도 받는다), 붉은 오류 한 줄 `ui/ErrorText`, 시트의 열고 닫기(스크롤 잠금·뒤로가기·Esc·초점) `hooks/useSheet`, 결제 준비(결제 수단·판매 막힘·테스트 결제 알림·배송 메모) `pay/usePaySetup`, 주문 화면의 상자·제목·품목 줄 `orders/orderLayout`, 큰 제목 `.store-title`.
- 기능별 세부(결제·로그인·소셜·어댑터 모드·제품 사진 자리·출시 전 구매 차단·비밀번호 칸·회원 탈퇴·화면 공통·구매 흐름과 주문·클레임)는 `docs/site-notes.md`. 늘 싣지 않는다 — 고칠 기능 이름으로 `grep -n` 해서 그 줄만 읽는다.
- 2026-12-08 새 시안으로 스토어 화면 교체(브랜치 `feat/redesign-split`) — 옛 v5 홈(히어로 영상·무드 갤러리·하단 사기 바)은 지웠다.

## 디자인 캔버스

- claude.ai Design 아티팩트 "suaci Web"(Main 1440 / Tablet / Mobile / Buy sheet / Color system 보드)는 옛 v5 디자인이다 — 지금 사이트와 다르다. 지금 기준은 이 문서와 코드.

## 도구

- 이미지 생성: Higgsfield `gpt_image_2_5`(high, 2k, 2.75cr). 모델 일관성은 히어로 컷 job을 `image_references`로.
- 영상: 어도비 Firefly로 뽑은 테이크 사용 중. 힉스필드 대안은 Kling 3.0 Pro(5초 약 8.75cr). Seedance 2.5는 비쌈.
- 루프 처리: 원본 그대로 하드컷. 첫/끝 프레임 차이가 작아 이음새 거의 안 보임.

## 남은 일

- 생활 사진(홈·스토리·룩북) — 지금은 남의 참고용 사진이 딱지를 달고 나간다. 진짜 사진이 오면 `scenes` 의 목록을 바꾸고 그 변수를 뺀다
- 틈의 3D 세계 안 에셋(모델·그림)에 구워진 옛 라임 — 코드에 적힌 색은 키컬러로 맞췄다
- refresh 4단계(응모권·구매 혜택) — 돈·고객에 닿아 오너 확인 뒤. 포인트·박스·주간 랭킹·포인트로 옷 받기는 서버가 한다(설계 `suaci-api/docs/superpowers/specs/2026-12-22-refresh-zone-design.md`)
- 사용기한(포장엔 '용기 하단'·'단상자 하단' — 입고 뒤 실제 날짜로)
- 일본어 카피 다듬기, 엔화 표기 정책, 特定商取引法 페이지(2차 일본)
