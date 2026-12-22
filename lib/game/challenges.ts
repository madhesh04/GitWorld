import { createWorld, hasMarkers, headBranch, history, isAncestor, isClean, serverFiles, serverHistory, type Repo, type World } from '@/lib/git';
import { playAll } from './steps';

export interface Goal { label: string; met: (w: World, ran: string[]) => boolean }

export interface Challenge {
  id: string;
  title: string;
  intro: string;
  xp: number;
  badge: string;
  hints: string[];
  world: () => World;
  goals: Goal[];
  /** Set when the challenge has a pull request. Says what the reviewer thinks of the pushed branch. */
  review?: (r: Repo, branch: string) => { ok: boolean; say: string };
}

export const repo = (w: World, path = '~/project'): Repo | null => w.folders[path]?.repo ?? null;
export const goal = (label: string, met: (r: Repo, w: World, ran: string[]) => boolean): Goal => ({
  label, met: (w, ran) => { const r = repo(w); return !!r && met(r, w, ran); },
});

/** Newest commit on a branch, or undefined when the branch is missing. */
export const tip = (r: Repo, b: string) => (Object.hasOwn(r.branches, b) ? r.commits[r.branches[b]] : undefined);
export const past = (r: Repo, b: string) => history(r, tip(r, b)?.id);
export const holds = (r: Repo, b: string, message: string) => past(r, b).some(c => c.message === message);
export const linear = (r: Repo, b: string) => past(r, b).every(c => c.parents.length < 2);

const harbor = (label: string, met: (r: Repo) => boolean): Goal => ({ label, met: w => { const r = repo(w, '~/harbor') ?? repo(w, '~/project/harbor'); return !!r?.origin && met(r); } });

export const BADGE_XP = 75;

export const CHALLENGES: Record<string, Challenge> = {
  init: {
    id: 'init', title: 'Found a village', xp: 100, badge: 'INITIATOR',
    intro: 'Turn this folder into a repository. Then leave it and clone the starter village from `https://github.com/gitworld/starter.git`.',
    hints: ['`git init` turns the folder you are in into a repository.', '`cd ..` takes you up one folder, out of the project.', '`git clone https://github.com/gitworld/starter.git` copies the village next to your project.'],
    world: () => createWorld({ 'README.md': '# My village\n' }),
    goals: [
      goal('The project folder is a repository', () => true),
      { label: 'The starter village is cloned', met: w => Object.values(w.folders).some(f => /(^|[/:])gitworld\/starter(\.git)?\/?$/.test(f.repo?.origin?.url ?? '')) },
      { label: 'The clone sits outside your own repository', met: w => {
        const clone = Object.entries(w.folders).find(([, f]) => f.repo?.origin)?.[0];
        return !!clone && !clone.startsWith('~/project/');
      } },
    ],
  },
  stage: {
    id: 'stage', title: 'Pack for the road', xp: 100, badge: 'STAGER',
    intro: 'Two files are waiting. Look at the state of the repository, then stage `hero.js` and leave `notes.txt` behind.',
    hints: ['`git status` lists what Git sees.', '`git add hero.js` stages one file. If you staged too much, `git restore --staged <file>` takes it back out.'],
    world: () => createWorld({ 'README.md': '# The plains\n' }, ['git init', 'git add .', 'git commit -m "docs: add readme"', { 'hero.js': "export const hero = 'traveler';\n", 'notes.txt': 'private: buy arrows\n' }]),
    goals: [
      { label: 'You checked the state of the repository', met: (_, ran) => ran.includes('status') },
      goal('hero.js is staged', r => r.index['hero.js'] !== undefined),
      goal('notes.txt is not', r => r.index['notes.txt'] === undefined),
    ],
  },
  forge: {
    id: 'forge', title: 'Forge your first commit', xp: 125, badge: 'BLACKSMITH',
    intro: 'Commit `hero.js` with the message `feat: add hero`. There is a password in `.env`: it must never enter history.',
    hints: ['`git status` shows all three untracked files.', 'Stage only the hero: `git add hero.js`.', '`git commit -m "feat: add hero"` saves the snapshot. Wrong message? `git commit --amend -m "..."` replaces it.'],
    world: () => createWorld({ 'hero.js': "export const hero = 'traveler';\n", 'notes.txt': 'private: buy arrows\n', '.env': 'FORGE_PASSWORD=ember\n' }, ['git init']),
    goals: [
      goal('hero.js is in a commit', r => past(r, headBranch(r) ?? '').some(c => c.files['hero.js'] !== undefined)),
      goal('Its message is "feat: add hero"', r => {
        const adds = past(r, headBranch(r) ?? '').filter(c => c.files['hero.js'] !== undefined).at(-1);
        return adds?.message === 'feat: add hero';
      }),
      goal('.env is not in history', r => history(r, tip(r, headBranch(r) ?? '')?.id).length > 0 && past(r, headBranch(r) ?? '').every(c => c.files['.env'] === undefined)),
    ],
  },
  branch: {
    id: 'branch', title: 'Take the other path', xp: 150, badge: 'RANGER',
    intro: 'Create a branch called `feature-quest`, move onto it, and commit something there. `main` must stay where it is.',
    hints: ['`git switch -c feature-quest` creates a branch and moves onto it.', 'Change something: `echo "a lantern" > lantern.txt`, then `git add lantern.txt`.', '`git commit -m "feat: light the path"` moves only the branch you are on.'],
    world: () => createWorld({ 'main.js': "start('forest');\n" }, ['git init', 'git add .', 'git commit -m "feat: enter the forest"']),
    goals: [
      goal('feature-quest exists', r => !!tip(r, 'feature-quest')),
      goal('You are on it', r => headBranch(r) === 'feature-quest'),
      goal('It has a new commit', r => {
        const t = tip(r, 'feature-quest'), m = tip(r, 'main');
        return !!t && !!m && t.id !== m.id && isAncestor(r, m.id, t.id);
      }),
      goal('main has not moved', r => tip(r, 'main')?.message === 'feat: enter the forest'),
    ],
  },
  merge: {
    id: 'merge', title: 'Unite the banners', xp: 175, badge: 'DIPLOMAT',
    intro: 'Two camps painted the same banner. Merge `feature-quest` into `main`, settle the conflict in `banner.txt`, and finish the merge.',
    hints: ['You are on `main`, so `git merge feature-quest` brings the other camp in.', 'Open the file with `edit banner.txt`. Choose a side, or write a new line, and remove the `<<<<<<<`, `=======` and `>>>>>>>` markers.', '`git add banner.txt` marks it settled, then `git commit` completes the merge.'],
    world: () => createWorld({ 'banner.txt': 'The gate is open.\nBanner: plain\nGuards: two\n' }, [
      'git init', 'git add .', 'git commit -m "feat: raise the gate"',
      'git switch -c feature-quest', { 'banner.txt': 'The gate is open.\nBanner: crimson\nGuards: two\n' }, 'git commit -am "feat: paint the banner crimson"', { 'torch.txt': 'lit\n' }, 'git add .', 'git commit -m "feat: light a torch"',
      'git switch main', { 'banner.txt': 'The gate is open.\nBanner: gold\nGuards: two\n' }, 'git commit -am "feat: paint the banner gold"',
    ]),
    goals: [
      goal("main holds both camps' work", r => ['feat: paint the banner gold', 'feat: paint the banner crimson', 'feat: light a torch'].every(m => holds(r, 'main', m))),
      goal('No conflict markers in banner.txt', r => {
        const t = tip(r, 'main')?.files['banner.txt'];
        return !!t && !hasMarkers(t) && !hasMarkers(r.work['banner.txt'] ?? '') && !r.op && holds(r, 'main', 'feat: paint the banner crimson');
      }),
      goal('Everything is committed', r => isClean(r) && headBranch(r) === 'main' && holds(r, 'main', 'feat: paint the banner crimson')),
    ],
  },
  rebase: {
    id: 'rebase', title: 'The clean path', xp: 200, badge: 'SAGE',
    intro: '`main` moved on while you worked. Rebase `feature-quest` so your two commits sit on top of it, in one straight line.',
    hints: ['You are already on `feature-quest`. `git log --oneline --graph --all` shows the fork.', '`git rebase main` lifts your commits and replays them on top of `main`.'],
    world: () => createWorld({ 'main.js': "enter('temple');\n" }, [
      'git init', 'git add .', 'git commit -m "feat: enter the temple"',
      'git switch -c feature-quest', { 'incense.txt': 'cedar\n' }, 'git add .', 'git commit -m "feat: burn incense"', { 'bell.txt': 'bronze\n' }, 'git add .', 'git commit -m "feat: ring the bell"',
      'git switch main', { 'steps.txt': 'swept\n' }, 'git add .', 'git commit -m "chore: sweep the steps"', 'git switch feature-quest',
    ]),
    goals: [
      goal('feature-quest sits on top of main', r => {
        const m = tip(r, 'main'), f = tip(r, 'feature-quest');
        return !!m && !!f && holds(r, 'main', 'chore: sweep the steps') && isAncestor(r, m.id, f.id);
      }),
      goal('Both of your commits survived', r => holds(r, 'feature-quest', 'feat: burn incense') && holds(r, 'feature-quest', 'feat: ring the bell')),
      goal('History is one straight line', r => holds(r, 'feature-quest', 'chore: sweep the steps') && linear(r, 'feature-quest')),
      goal('No rebase left unfinished', r => isClean(r) && holds(r, 'feature-quest', 'chore: sweep the steps')),
    ],
  },
  remote: {
    id: 'remote', title: 'Ship it together', xp: 225, badge: 'HARBORMASTER',
    intro: 'Take one change all the way. On a branch called `harbor-bell`, add `bell.txt` and push it. Open a pull request, answer the reviewer, merge it, then bring your own `main` up to date.',
    hints: ['`git switch -c harbor-bell`, then create `bell.txt` with `echo "bronze" > bell.txt`, add it and commit it.', '`git push -u origin harbor-bell` sends the branch to the server. The pull request button appears once the server has it.', 'The reviewer wants a second commit on the same branch. Commit it and `git push` again: the pull request updates itself.', 'After merging, your `main` is behind. `git switch main`, then `git pull`.'],
    world: () => playAll(createWorld(), [{ run: 'git clone https://github.com/gitworld/harbor.git' }, { run: 'cd harbor' }]),
    review: (r, b) => {
      const f = serverFiles(r, b);
      if (f['bell.txt'] === undefined) return { ok: false, say: "I don't see bell.txt on this branch yet." };
      if (!/bell/i.test(f['README.md'] ?? '')) return { ok: false, say: 'Nice bell. Please mention it in README.md too, so people know it is there.' };
      return { ok: true, say: 'That reads well. Approved.' };
    },
    goals: [
      harbor('harbor-bell is on the server', r => !!r.origin!.server['harbor-bell'] || r.origin!.pulls.some(p => p.branch === 'harbor-bell')),
      harbor('A pull request is open for it', r => r.origin!.pulls.some(p => p.branch === 'harbor-bell')),
      harbor('The reviewer approved and it is merged', r => r.origin!.pulls.some(p => p.branch === 'harbor-bell' && p.merged) && /bell/i.test(serverFiles(r, 'main')['README.md'] ?? '')),
      harbor('Your own main has it too', r => r.origin!.pulls.some(p => p.merged) && r.branches.main === serverHistory(r, 'main')[0]?.id),
    ],
  },
  rescue: {
    id: 'rescue', title: 'The bad release', xp: 250, badge: 'LIGHTKEEPER',
    intro: 'The commit "feat: add a whirlpool" sank three ships, and everyone already has it. Undo it on `main` without rewriting history. Then take only "fix: relight the lamp" from the `hotfix` branch. Your half-written lines in `logbook.txt` must survive, uncommitted.',
    hints: ['Your unfinished edit is in the way. `git stash` puts it aside.', '`git log --oneline` shows the commit id. `git revert <id>` adds a commit that undoes it.', '`git log --oneline hotfix` lists that branch. `git cherry-pick <id>` copies one commit.', '`git stash pop` brings your edit back.'],
    world: () => createWorld({ 'lamp.txt': 'dark\n', 'logbook.txt': 'Day 1: calm\n\nCrew: four\n' }, [
      'git init', 'git add .', 'git commit -m "feat: build the lighthouse"',
      'git switch -c hotfix', { 'lamp.txt': 'lit\n' }, 'git commit -am "fix: relight the lamp"', { 'mirror.txt': 'cracked, do not ship\n' }, 'git add .', 'git commit -m "wip: half a mirror"',
      'git switch main', { 'whirlpool.txt': 'spinning\n', 'logbook.txt': 'Day 1: whirlpool added\n\nCrew: four\n' }, 'git add .', 'git commit -m "feat: add a whirlpool"',
      { 'stairs.txt': '199 steps\n' }, 'git add .', 'git commit -m "feat: carve the stairs"',
      { 'logbook.txt': 'Day 1: whirlpool added\n\nCrew: four\nDay 2: fog, and\n' },
    ]),
    goals: [
      goal('The whirlpool is gone from main', r => holds(r, 'main', 'feat: carve the stairs') && tip(r, 'main')!.files['whirlpool.txt'] === undefined),
      goal('History still shows it was there', r => holds(r, 'main', 'feat: add a whirlpool') && holds(r, 'main', 'feat: carve the stairs') && tip(r, 'main')!.files['whirlpool.txt'] === undefined),
      goal('The lamp fix is on main, without the broken mirror', r => {
        const f = tip(r, 'main')?.files;
        return !!f && f['lamp.txt'] === 'lit\n' && f['mirror.txt'] === undefined;
      }),
      goal('Your logbook edit is back, uncommitted', r => !r.op && headBranch(r) === 'main' && r.stash.length === 0 && /Day 2: fog/.test(r.work['logbook.txt'] ?? '') && !hasMarkers(r.work['logbook.txt'] ?? '')
        && !/Day 2: fog/.test(tip(r, 'main')?.files['logbook.txt'] ?? '') && tip(r, 'main')!.files['whirlpool.txt'] === undefined),
    ],
  },
  master: {
    id: 'master', title: 'The master trial', xp: 500, badge: 'OVERLORD',
    intro: 'No repository, no help. Start one, commit `hero.js` on `main`, commit `boss.js` on a branch called `release`, then bring `release` back into `main`.',
    hints: ['Start with `git init`, then stage and commit only `hero.js`.', '`git switch -c release`, then add and commit `boss.js` there.', '`git switch main`, then `git merge release`.'],
    world: () => createWorld({ 'hero.js': "export const hero = 'traveler';\n", 'boss.js': "export const boss = 'merge conflict';\n" }),
    goals: [
      goal('A repository exists', () => true),
      goal('hero.js was committed before boss.js', r => past(r, 'main').some(c => c.files['hero.js'] !== undefined && c.files['boss.js'] === undefined)),
      goal('boss.js was committed on release', r => r.reflog.some(e => e.branch === 'release' && (e.action === 'commit' || e.action === 'amend')
        && r.commits[e.id].files['boss.js'] !== undefined && r.commits[r.commits[e.id].parents[0]]?.files['boss.js'] === undefined)),
      goal('main contains release', r => {
        const m = tip(r, 'main'), f = tip(r, 'release');
        return !!m && !!f && isAncestor(r, f.id, m.id) && m.files['boss.js'] !== undefined && m.files['hero.js'] !== undefined;
      }),
      goal('You are back on main with nothing uncommitted', r => headBranch(r) === 'main' && isClean(r) && !!tip(r, 'main') && !!tip(r, 'release')),
    ],
  },
};

export const goalsMet = (c: Challenge, w: World, ran: string[] = []) => c.goals.map(g => g.met(w, ran));
export const isWon = (c: Challenge, w: World, ran: string[] = []) => goalsMet(c, w, ran).every(Boolean);

/** Git subcommands in a line, for the few goals about looking rather than changing. */
export const subcommands = (line: string) => [...line.matchAll(/(?:^|&&)\s*git\s+([a-z-]+)/g)].map(m => m[1]);
