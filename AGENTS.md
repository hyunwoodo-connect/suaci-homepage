# AGENTS.md

사람과 코딩 에이전트가 같이 따르는 코드 규칙. 자주 안 바뀌는 기본만 둔다.

## Commands

| Command                  | Description           |
| ------------------------ | --------------------- |
| `pnpm install`           | Install dependencies  |
| `pnpm dev`               | Dev server            |
| `pnpm build`             | Production build      |
| `pnpm lint`              | ESLint                |
| `pnpm exec tsc --noEmit` | Type check (strict)   |
| `pnpm test`              | Vitest (jsdom)        |
| `pnpm format`            | Prettier — write      |
| `pnpm format:check`      | Prettier — check only |

**Done = `pnpm format:check` · `pnpm lint` · `pnpm exec tsc --noEmit` · `pnpm test` all pass.** CI runs the same on every PR.

Node version is pinned in `.nvmrc`. Env vars: copy `.env.example` to `.env.local`.

## Stack

Next.js (App Router) · React · TypeScript strict · Tailwind CSS v4 · next-intl · Vitest · pnpm. Path alias `@/*` → `./src/*`.

## Structure

- `src/components/store/` — the storefront (home, product, story, lookbook, refresh): a ticker on top, then one screen split in two — brand on the left (stays put), pictures on the right (scrolls). The frame (`StoreFrame`, in the locale layout) holds the ticker, wordmark, menu and foot links and is identical on every screen — never restyle it per screen (one exception, owner 2026-12-30: `/refresh` is a different space — a full-screen 3D sky with game-style panels and buttons; its rules are the `data-view="refresh"` and `.play-*` blocks at the end of `globals.css`, the player's island is `src/lib/refresh-world/` (one look per isle in `isles.ts`; which isle you live on is `look.isle`, earned by completing its set in `src/lib/avatar/sets.ts`); its words are common game terms in every language — GAME START, RETRY, CLEAR!, BEST, SHOP — or a picture (`PlayIcon`, `closet-icons.ts`) with a localized `aria-label`; full sentences only for errors and login); pages under `src/app/[locale]/` each render one `StoreView` that plugs in only the left text (`mid`) and the right pane. The document scrolls normally and the left side is pinned (layout lives in `globals.css` under `.store-shell`), so long content always goes in the right pane. Every `[locale]` page sits inside `StoreFrame` (locale layout): there are only two colours, set once in `globals.css` `:root` — `--paper` (lime background) and `--ink` (deep green text, icons, lines) — so `bg-paper`/`text-ink`/`border-line` follow; inverted blocks (buy button, ticker, current menu item) use `bg-ink text-paper`. Motion mechanics live in `globals.css` as `.store-*` classes; links between screens use `StoreLink` (plays the leave/enter movement). `BuyButton` is the only place a purchase starts. Inner pages (checkout, orders, account, legal, login) use `src/components/shell/PageShell`, which composes the same `StoreView` (big title left, content right). Which photo hangs where is decided in `store/scenes.ts`: third-party reference photos are never committed — they load from `NEXT_PUBLIC_REFERENCE_PHOTO_BASE` and carry a 'reference · replace before launch' tag (set on the preview and, by the owner's decision of 2026-12-09, on production too until real photos arrive); without it product photos fill in and the lookbook is closed.
- `src/activities/` — the activity registry (`index.ts`, `getActivity`) plus one module per activity. A play record's `activityId` picks the module. Two kinds: a free-standing activity that draws its own screens (`take-four/`, an `ActivityModule`), and a **game** that runs inside the shared game frame (`teum/`, a `GameModule` — the contract is `game.ts`, the list is `games.ts`, the guide is `docs/game-contract.md`). A new game is one folder plus one line in `games.ts` (`pnpm new:game <id>`); the registry builds its entrance. Modules never import each other; shared code goes up to `src/lib/` or `src/components/`.
- `src/lib/avatar/` — the avatar every activity shares: the look record on the device (`suaci.avatar`), the 3D body (rig, paint), the wardrobe and the dressing scene. Every item is one entry in `items.ts` (kind, rarity, names, isle, game, fit) — parts, prints, rarities, names and sets are derived from it, never listed again; saved ids never change; asset keys come from `asset-keys.ts`. An activity hands it its model source (`ModelSource`) and only wears the saved look — it never opens the closet (owner 2026-12-30); the avatar never imports an activity. Each body wears only its own things (owner 2027-01-01): an item only one body wears carries `body` in the item table (hair, and skirts worn at the waist), everything else is for both; `readLook` puts any look right for its body, so every screen follows; what each body last wore (`worn`) stays in the device record. Never name the bodies in words — show the doll picture (`components/avatar/BodyMark`). The avatar lives on the refresh screen (`/refresh`): `src/components/avatar/AvatarStage.tsx` stands it on top of the screen and opens the dressing scene in place (drawer at the bottom; on a PC screen a full-height panel on the right, `closet.ts`) — always, even when no game is open (owner 2026-12-22).
- `src/components/game/` — the game frame every game shares: `GameEntrance` (server; closed-phase copy) → `GameShell` (client) runs start (`GameIntro` — title, goal sentence, goal picture × count → box × N, start) → the game on a canvas → random boxes (`PrizeBoxes` — clear!, shake, pop, what came out, again/leave). On a PC screen (`pc:` — at least 1024×600) the start and end screens open into two columns and the in-game signs grow (`.game-tip`, `.game-pill`, `.game-corner` in `globals.css`); a game moves its tip or hand aside only when `isLyingPhone()` (`lib/game-kit/dom.ts`) — never just because the screen is wide. A game never renders these itself; it only reports progress, clear, finished and leave (`GameHost`). Game pictures are printed in the site's two colours by the `.game-duo` class, which needs one `DuoFilter` on the screen. The server owns rewards: `GameShell` opens a play when the game says its clock started (`onRound`) and reports the clear (`src/lib/play-session.ts`, `refreshApi`); points, box count and box contents come from the play record's rules, once per KST day. `src/lib/prize-box.ts` only keeps a guest's won items on the device so the closet unlocks before login; `src/lib/refresh-state.ts` holds the locked-item list and the member's points/owned items for every screen, and `src/components/refresh/` reads it on `/refresh`. That screen is the island plus **one tab** (`RefreshScreen`: PLAY · MATCH · QUEST · SHOP, kept in the address as `?tab=`): only the chosen tab is drawn, a new thing goes into one of the four tabs instead of being stacked below, and state that must outlive a tab (`useLucky`, `useToday`) is held by `RefreshScreen`, above the tabs; switching tabs never rebuilds the island. From 1200px (`split:` in `globals.css`) the island fills the left side and stays put while the tabs scroll on the right (`.play-split`). Its few words live in `src/lib/game-labels.ts` (game pages have no message catalog). Every word a visitor sees in a game is written in three languages with `src/lib/game-words.ts` (`say({ ko, en, ja })`; `goal.ts` uses a `Words` object). Judgements are common game terms (PERFECT, MISS, COMBO ×3); a sentence appears only in a character's speech bubble or as the one how-to line; no jokes, narration or verdict lines (owner 2026-12-30). Never draw or grant a reward on the device. Competition is the frame's job too: `src/lib/compete.ts` judges this record against the device's best (seconds, or score when the game sends `onClear({ seconds, score })`) and against the server's weekly standing; `useRivals` asks `refreshApi.ranking`/`myRank` (my rank plus the person just above and below) so the intro shows a record to beat and the end screen shows the new-best stamp, my rank and who I passed. Ranks, names and other people's records only ever come from the server. What people do together goes through `src/lib/api/together.ts`: **today's match** (`components/refresh/TodayMatch`, the MATCH tab — everyone plays the same one game that day; the top three stand on the `Podium` with place, name and record written on each step, and yesterday's first wears a crown) and **challenges** (`lib/challenge.ts`, `ChallengeButton` on the end screen → `/refresh/{slug}?vs={code}` → `DuelResult`; a friend plays without login, and if they then sign up they get a ticket, and so does the sender when the sender is a member — `acceptKeptChallenge` runs right after the guest plays move over). Per-game weekly rankings live only inside each game's frame (start and end screens). Several avatars in one picture are drawn by `components/avatar/Lineup` (`lib/avatar/lineup.ts`). Guests are not asked to log in before they clear their first game (`useHasCleared`).
- `src/lib/game-kit/` — parts every game reuses inside its canvas: the HUD frame (leave, sound, clock, tip, ending), the avatar as an actor, loading, sound, key guards, the two UI colours, and the 3D parts (`Play` skeleton, `RoundClock`, `Loop`, `BaseStage`, `Solid`, maths). See `docs/game-contract.md`.
- `src/lib/asset-kit/` — loading an asset bundle (manifest, model/texture loader) and the material prep that activities and the avatar share. `live/` holds the two manifests in use (`avatar`, `world`), written by `tools/assets/` — never edit them by hand; adding or changing an asset is described in `tools/assets/README.md`.
- `src/events/` — per-event content (`getEventContent(eventId)`): the parts of an event not yet on the backend record. The shared type (`EventContent`) holds only what every event has (`activityId`, `label`); each activity defines the extra content it reads (e.g. `TakeFourEventContent` in `take-four/eventContent.ts`) and the event module `satisfies` it — events depend on activities, not the reverse. Activities read event-specific text from here, never hard-code it.

## Boundaries

- All data access goes through `@/lib/api`. Pages and components never call `fetch` for app data directly.
- `src/types/` mirrors backend DTOs: `api.gen.d.ts` is generated by suaci-api (`yarn contract --sync` there, from the code that builds the responses) and the other files only alias those types under the names screens use. Never edit `api.gen.d.ts` or re-declare a DTO shape by hand — change the backend type and sync again.
- **Exception — activity-owned endpoints** (`/activities/{id}/…`): the client and its DTOs live inside that activity module (e.g. `take-four/wall/api.ts`), so the module stays self-contained. It imports only the public pieces from `@/lib/api` (`createFetcher`, `Envelope`, `ApiClientError`, `isNotFound`, `isRateLimited`, `selectApi`), never `@/lib/api/http/*` or other internals.
- Event and activity APIs pick their implementation with `selectApi` (backend URL set → live; no URL → mock in dev/test, empty in production — production never serves mock data). Mocks live in their own files (`lib/api/mock/events.ts`, `take-four/wall/mockApi.ts`). The commerce `api` always calls the backend at `NEXT_PUBLIC_API_BASE_URL` (no in-browser mock backend — local dev points at the dev stack; screen tests replace `@/lib/api` with `vi.mock`). `NEXT_PUBLIC_API_MODE` only says which adapters the backend runs: `mock` (dev stack — in-app mock consent and instant payment) or `http` (real Kakao·Naver·Toss).
- No auth library, DB access, or payment logic in this repo — that is the backend's job.
- Don't add code "for later" (YAGNI). Unused exports, methods, locales, and dependencies get deleted.

## Formatting

Prettier owns formatting (`.prettierrc.json`): 2 spaces, double quotes, semicolons, trailing commas, 100 columns. Don't hand-format; run `pnpm format`.

## Imports

Groups, separated by a blank line:

1. `"use client"` (first line, only if needed)
2. `react`, `react-dom`
3. Framework / third-party (`next/*`, `next-intl`)
4. Internal aliases (`@/...`)
5. Relative (`./`, `../`)

Type-only imports use `import type { ... }`.

## Components

- Function declarations: `export default function MyComponent()`. No arrow-function components.
- One primary component per file, as the default export. File-local sub-components go below it after:
  ```ts
  /* ─── 하위 컴포넌트 ─────────────────────────── */
  ```
  File-local non-component helpers (any file) go last, after `/* ─── 내부 ─────────────────────────── */`. Constants and exports stay above both markers.
- Props: `interface ComponentNameProps` above the component.
- Server Components by default. `"use client"` only for state, effects, event handlers, or browser APIs.
- Links and routers come from `@/i18n/navigation`, never `next/link`.
- No hardcoded user-facing copy in JSX — it goes in `src/messages/*.json`.
- **Exception — game pages `src/app/refresh/[slug]/` (`/refresh/{slug}`; the old `/events…` addresses redirect there in the middleware), and the code they render: `src/activities/**` and `src/events/**`.** They live outside `[locale]` on purpose (no locale prefix; one URL for QR codes and preview links). There, use `next/link` instead of `@/i18n/navigation`, and copy may be inline (in games always with `say({ ko, en, ja })`), come from `src/events/`, or come straight from the event record (`card`, `copy`) instead of `src/messages/*.json`. Preview tokens go through `validPreviewToken()` (`src/lib/event-access.ts`) before reaching the API, the same check the middleware uses. The refresh screen `/[locale]/refresh` follows the normal rules, except that its game cards link with `next/link` too (event URLs have no locale prefix). The dressing scene is drawn outside React, so its labels live in `src/lib/avatar/closet-labels.ts` (ko·en·ja), not in `src/messages`. `src/components/avatar/**` renders on a `[locale]` page and follows the normal rules.

## Naming

| What               | Convention                    | Example                  |
| ------------------ | ----------------------------- | ------------------------ |
| Component files    | PascalCase `.tsx`             | `BuyButton.tsx`          |
| Other files        | camelCase `.ts`               | `format.ts`              |
| `src/lib/` files   | kebab-case `.ts`              | `event-access.ts`        |
| Directories        | lowercase                     | `home/`, `lib/`          |
| Functions          | camelCase, verb first         | `formatKRW`, `handleBuy` |
| Hooks              | `use` prefix                  | `useBodyScrollLock`      |
| Exported constants | UPPER_SNAKE_CASE + `as const` | `PRODUCT`, `HOME_MEDIA`  |
| Interfaces / types | PascalCase, no `I` prefix     | `Order`, `Locale`        |
| Booleans           | `is` / `has` / `can` prefix   | `isOpen`, `hasAddress`   |
| localStorage keys  | dot-separated, `suaci.` first | `suaci.take-four.mine`   |

Activity-owned storage keys carry the activity id after `suaci.` (`suaci.take-four.*`) so activities never collide. Keys already on users' devices in production (the take four. IndexedDB `take-four`/`strips`/`last`) are never renamed.

## Types

- `interface` for object shapes and props; `type` for unions and aliases.
- Shared domain types live in `src/types/` and are re-exported from `src/types/index.ts`.
- No `any`. Use `unknown` and narrow.

## Styling

- Tailwind utility classes. Design tokens live in `src/app/globals.css` (`@theme inline`) — use tokens, not raw hex values.
- **Exception — take four. theme.** `src/activities/take-four/theme.ts` and the `--tf-*` variables it sets are scoped to that activity's `Screen` root, not the site. Raw hex values from the design are allowed in `theme.ts`; components inside the activity use `--tf-*` for palette colors (one-off shadow `rgba()` values from the design are fine).
- Mobile first: base classes for mobile, then `sm:` / `md:` / `lg:`.
- Conditional classes with template literals.

## Errors & async

- `async`/`await` by default. Inside `useEffect`, a `.then()` chain is fine (keeps `react-hooks` lint happy).
- The API layer throws `ApiClientError`. UI code catches it and shows a state — never let it crash a page.
- Use a bare `catch {}` when the error value isn't needed.
- Invalid route params → `notFound()`.

## Comments

Code says **what**. Comments say **why**.

- Write a comment when the reason isn't obvious from the code: a business rule, a workaround, an invariant, a non-obvious trade-off.
  ```ts
  // 재시도는 정확히 1회 — refresh까지 401이면 토큰을 비우고 그대로 던진다
  ```
- Exported functions, interfaces, and constants that aren't self-explanatory get a one-line JSDoc `/** ... */`. Korean is fine.
- Group long objects with `// ---- auth ----` style separators.
- TODOs carry a scope: `// TODO(배포): Stripe 결제 키로 교체`. No bare `// TODO`.
- `eslint-disable` must say why on the same line.
- Don't write:
  - comments that restate the code (`// 카운트 증가`)
  - commented-out code — delete it, git has it
  - history (`// v4에서 바뀜`, dates, "임시로 추가") — that belongs in the commit message

## Testing

- **Vitest + jsdom.** Test files sit next to the code: `format.ts` → `format.test.ts`.
- **What to test**: logic with branches — formatting, state machines, API clients, contexts. Not markup or styling.
- **Names**: `describe("<unit>")`, `it("<조건> → <기대 결과>")`. Korean is fine.
  ```ts
  describe("format", () => {
    it("formatKRW: 천단위 콤마 + ₩", () => {
      expect(formatKRW(38000)).toBe("₩38,000");
    });
  });
  ```
- One behavior per `it`. Arrange → act → assert.
- Test through the public API, not internals.
- Isolation: `src/test/setup.ts` clears `localStorage` before each test. Stub globals with `vi.stubGlobal` and restore with `vi.restoreAllMocks()`.
- No snapshot tests. No real network.
- Fixing a bug → add a failing test first, then fix.

## Commits

`type(scope): 요약` — `feat` · `fix` · `refactor` · `chore` · `docs` · `test` · `ci`. One logical change per commit.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
