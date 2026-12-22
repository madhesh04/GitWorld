# GitWorld Phase 1 Implementation Plan

> Executed natively in one session (superpowers:executing-plans), task by task.

**Goal:** Real Git simulation with a live commit graph, playable from the landing page, with fair progression and a new pixel world.

**Architecture:** A pure TypeScript simulator (`lib/git`) knows nothing about React. Game rules (`lib/game`) are pure functions over simulator state and progress records. Components render those two and own no rules.

**Tech stack:** Next.js 16, React 19, TypeScript, Firebase, framer-motion; Vitest and Playwright added for tests.

**Spec:** `docs/superpowers/specs/2026-12-22-gitworld-stunner-design.md`

## Global constraints
- No text under 12px; no sideways scroll at 360px; reduced-motion honoured.
- A challenge completes only on repository state, never on command text.
- Item XP: lessons use the zone-page values (total 3,375). Challenge = base ×1.5 (no hints) ×1.3 (no failed commands), +75 when no hints.
- Level 10 at 4,500 XP. Thresholds live only in `lib/game/levels.ts`.
- Without Firebase keys the app runs as guest.

## Decisions that refine the spec
- No separate event list from the simulator. Commits carry `from` (the commit they replaced), and the graph animates from state changes. Same visible result, one less thing to keep in sync.
- Repositories keep a reflog, so a goal can tell *where* a commit was made after a fast-forward.
- `Progress` saves are a merge (union of completions, best score per item) inside a Firestore transaction, so two devices or a guest sign-in cannot lose work.
- Earlier players: completed items are scored, and any XP above that is kept as `bonusXp`.

## Visual direction
"Old Forest", chosen by Madhesh from four options after a first version in indigo: cream-framed dialogue windows on deep green. Branch colours carry meaning everywhere: `main` lantern gold, first branch coral, then leaf green and lilac. Jersey 15 for headings, Atkinson Hyperlegible for reading, JetBrains Mono for the terminal. Sentence case. The bold elements are the map and the graph; everything else stays quiet.

## Review focus
1. Quoted messages with spaces, unbalanced quotes, `&&` chains: parsed, or a clear error.
2. Corrupt or older-shape saved data in the browser: loads as valid progress, never crashes.
3. Merge or rebase started with uncommitted changes: refused like real Git, no work lost.
4. Reload in the middle of a success screen: the completion is already saved.
5. An unknown zone or lesson URL: a not-found page, not another lesson's content.

## Tasks

### Task 1: Dependencies and test tooling
Files: `package.json`, `vitest.config.mts`, `playwright.config.ts`, `.github/workflows/ci.yml`
- [x] Upgrade Next.js to 16.5.3, run `npm audit fix`, build passes
- [x] Add Vitest and `@playwright/test`; scripts `test`, `test:e2e`, `typecheck`

### Task 2: Simulator
Files: `lib/git/{types,parse,diff,repo,commands,index}.ts`; tests `tests/git/*.test.ts`
Produces: `exec(world: World, line: string): Result` with `Result {world, out: Line[], ok: boolean, clear?: boolean, edit?: string}`; `createWorld(spec)`; `currentRepo(world)`; `isAncestor(repo, a, b)`; `reachable(repo, id)`
- [x] Unit tests for parsing, three-way merge, each command's refusal cases
- [x] `tests/git/real-git.test.ts`: identical scripts through simulator and real `git` compare history shape, branches, file contents and status text; includes random histories

### Task 3: Challenges and progression
Files: `lib/game/{challenges,levels,progress,curriculum}.ts`; tests `tests/game/*.test.ts`
Produces: `CHALLENGES: Record<string, Challenge>`; `goalsMet(ch, world)`; `Progress`; `complete()`, `mergeProgress()`, `migrate()`, `parseProgress()`, `totalXp()`, `isUnlocked()`
- [x] Two valid routes pass per challenge; the known false wins fail
- [x] XP is paid once; level 10 reachable at minimum scores; merge is order-independent

### Task 4: Graph, terminal, challenge screen
Files: `lib/git/layout.ts`, `components/git/{CommitGraph,Terminal,FileLanes,FileEditor,useSim}.tsx`, challenge page
- [x] Layout tests: no two commits overlap; `main` is always lane 0
- [x] Conflict editor resolves a merge by hand

### Task 5: Saves, guest play, sign-in
Files: `components/gamification/GameStateProvider.tsx`, `lib/firebase/*`, `firestore.rules`, remove `proxy.ts`, `.env.example`
- [x] Guest progress survives reload; sign-in merges; save failures are visible to the player

### Task 6: Landing, map, zone, lesson, profile, art
Files: `app/**`, `components/art/{sprites,scenery}`, `lib/content/lessons.ts`, `app/globals.css`
- [x] Each screen reviewed by screenshot at 1280 and 360
- [x] Init Valley and Merge Battlegrounds lessons rewritten with playable graphs

### Task 7: End-to-end check and docs
- [x] Playwright: landing demo → Init Valley → reload with progress kept; no overflow at 360px on every screen
- [x] README corrected; unused files removed
