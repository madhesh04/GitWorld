# GitWorld: real Git, live graph

Status: approved; Phase 1 built · 2026-12-22

## Intent

GitWorld should first work as a **portfolio showcase**, then as a tool that
**really teaches Git**. The order is Madhesh's decision. Everything marked
*(call)* is the author's proposal and open to correction.

The two audiences share one foundation. A reviewer is impressed when typing a
command visibly changes a repository; a learner learns from the same thing.

## Goals

- Within 60 seconds of landing, with no login, a visitor types Git commands and
  watches a commit graph branch and merge.
- A challenge completes if and only if the repository reaches the goal state,
  by any valid route.
- Every XP number shown is the number paid, and it is paid once.
- Every screen works at 360px wide and by keyboard.

## Non-goals

- Leaderboard: meaningless while XP is written by the browser.
- Sound and music.
- A complete Git clone. Unsupported commands say so plainly.
- Server-side anti-cheat.

## Anti-goals

- Effects that hide a fake simulation.
- Claims that aren't true. "10,000+ developers connected" is removed.
- Existing players losing progress.

## Approaches

| Approach | For | Against |
|---|---|---|
| **A. Own simulator (picked, call)** | Small; every step can be animated; supports rebase and conflicts; error text can teach | We must prove it behaves like Git |
| B. `isomorphic-git` in the browser | Real Git objects | No rebase command (checked v1.45.16), so Rebase Temple would be hand-built anyway; about 229 KB minified; needs a virtual file system |
| C. Keep the fake terminal, fix the checks, animate scripted graphs | Fastest | Only the scripted path works; a curious reviewer breaks it in a minute |

A's weakness is answered by testing: the same command scripts run through the
simulator and through real `git`, and the resulting history, branches and file
states are compared.

## Phase 1: Showcase

### 1. Git simulator
Pure logic, no UI. Repository state in, command in; new state, output and a list
of events (commit created, branch moved, commits replayed) out.

- Models: working files, staging area, commits with parents, branches, HEAD
  (including detached), merge/rebase in progress, and simulated remotes.
- Commands: `init`, `clone`, `config`, `status`, `add`, `restore`, `reset`,
  `diff`, `commit` (`-m`, `--amend`), `log` (`--oneline`, `--graph`), `branch`
  (`-d`), `checkout` (`-b`), `switch` (`-c`), `merge` (`--abort`), `rebase`
  (`--continue`, `--abort`), `push`, plus `ls`, `cat`, `help`, `clear`.
- Conflicts are real: markers appear in the file and a small in-game editor
  resolves them.
- Commit IDs are deterministic so tests and replays are stable.
- `rebase -i` waits for Phase 2.

### 2. Live commit graph
- Sits beside the terminal; above it on phones.
- Animates simulator events: nodes appear, branch labels slide, merges join,
  rebased commits lift and replay while the originals fade.
- Shows working / staging / committed file lanes.
- Has a text equivalent for screen readers and honours reduced-motion.

### 3. Challenges
- All seven are redefined as a starting repository plus a checklist of goal
  states, which ticks off live.
- The current objectives remain, except that Merge gains a genuine conflict and
  Rebase starts from diverged branches.
- Init's `init` and `clone` are both required, in separate folders.

### 4. Landing page and guest play
- `/` becomes a playable page: terminal, graph and a guided
  commit → branch → merge sequence.
- Buttons: **Start playing** (guest), **Try a battle** (the Merge challenge in
  practice mode, no rewards), **Sign in with GitHub to save**.
- Guests save to the browser. On sign-in, guest progress is combined with the
  cloud save, never overwritten or cleared.
- The forgeable `session` cookie check is removed. Lesson pages are not secret;
  locks are a game rule, enforced on each page from the player's progress.

### 5. Progression
- XP derives from the best result recorded per lesson or challenge, so replays
  can improve a score but never farm it.
- The higher, zone-page lesson values win (3,375 XP across 24 lessons); today the
  lesson page shows different, lower numbers.
- Multipliers stay: no hints ×1.5, first try ×1.3. "First try" comes to mean no
  failed commands; today it only repeats "no hints".
- Existing level thresholds stay, in one place. Completing everything with every
  hint gives at least 4,725 XP, so level 10 (4,500) is always reachable.
- Existing players keep the higher of their current XP and the recalculated XP.
- Badge pop-ups show XP only when XP is awarded.

### 6. Look
- World map: one continuous pixel landscape with six distinct terrains and a
  winding path, replacing circles on a line.
- Original pixel sprites for zones, badges and guide, drawn in code *(call)*, so
  there is no asset licensing and they stay sharp at any size.
- Pixel font for headings only; no text below 12px; scanlines toned down.
- **Init Valley and Merge Battlegrounds** get the full treatment: scenery,
  richer lessons and embedded graphs. Other zones get the new map art and shared
  layout.

### 7. Safety and upkeep
- Upgrade Next.js past the critical advisory; clear other fixable advisories.
- Add Firestore rules to the repo: players touch only their own record, with
  valid fields and ranges. This limits damage; it does not stop self-cheating.
  Madhesh deploys them.
- Add `.env.example`, correct the README, remove unused components, and add
  tests that run on every push.
- Without Firebase keys the app runs in guest mode instead of failing.

## Phase 2: Learners
- Deepen the remaining four zones: each lesson gets a why, a runnable example in
  the simulator, a common mistake and a quick check.
- A lesson completes by doing its task, not by scrolling.
- Mistake-aware hints based on repository state.
- Interactive rebase, `reflog` recovery, and a remotes/pull-request zone.
- Spaced review of commands a player got wrong.

Phase 2 gets its own short design once Phase 1 is live.

## Build order
1. Simulator with comparison tests
2. Graph and challenge screen
3. Progression, guest play and saves
4. Landing page
5. Map, art, mobile and the two showcase zones
6. Safety and upkeep (the Next.js upgrade goes first, on its own)

## Done means
- Comparison tests pass against real `git`.
- For every challenge: at least two valid routes pass, and the known false wins
  (`banana merge feature-quest`, switching to a missing branch, Master Trial
  without `init`) fail.
- A browser test plays landing → Init Valley → reload with progress kept.
- No sideways scrolling at 360px on any screen.

## Constraints
- Keep Next.js, React, TypeScript and Firebase.
- GitHub sign-in and cloud saves can't be verified in the build environment
  without Firebase keys; Madhesh checks those on a preview deployment.

## Left to the builder
File layout, graph layout algorithm, animation timing, exact palette, sprite
details and lesson wording.
