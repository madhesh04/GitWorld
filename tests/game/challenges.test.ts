import { describe, expect, it } from 'vitest';
import { exec } from '@/lib/git';
import { CHALLENGES, goalsMet, isWon, subcommands } from '@/lib/game/challenges';

function attempt(id: string, lines: string[]) {
  const c = CHALLENGES[id];
  let w = c.world();
  const ran: string[] = [];
  for (const l of lines) { const r = exec(w, l); w = r.world; if (r.ok) ran.push(...subcommands(l)); }
  return { won: isWon(c, w, ran), goals: c.goals.map((g, i) => `${goalsMet(c, w, ran)[i] ? '✓' : '✗'} ${g.label}`) };
}

const URL = 'https://github.com/gitworld/starter.git';
const fix = ['echo "Banner: both" > banner.txt', 'git add banner.txt'];

const WINS: Record<string, string[][]> = {
  init: [['git init', 'cd ..', `git clone ${URL}`], ['cd ..', `git clone ${URL} village`, 'git init project'], ['git init && cd .. && git clone git@github.com:gitworld/starter.git']],
  stage: [['git status', 'git add hero.js'], ['git add .', 'git restore --staged notes.txt', 'git status -s'], ['git add -A && git reset notes.txt', 'git status']],
  forge: [['git add hero.js', 'git commit -m "feat: add hero"'], ['git add .', 'git rm --cached .env', "git commit -m 'feat: add hero'"], ['git add hero.js', 'git commit -m oops', 'git commit --amend -m "feat: add hero"'], ['git add .', 'git commit -m "feat: add hero"', 'git rm --cached .env', 'git commit --amend --no-edit']],
  branch: [['git switch -c feature-quest', 'echo x > x.txt', 'git add .', 'git commit -m x'], ['git branch feature-quest', 'git checkout feature-quest', 'echo x >> main.js', 'git commit -am x'], ['git checkout -b feature-quest', 'git commit --allow-empty -m x']],
  merge: [['git merge feature-quest', ...fix, 'git commit'], ['git merge feature-quest', 'git checkout --theirs banner.txt', 'git add .', 'git commit -m done'], ['git switch feature-quest', 'git merge main', ...fix, 'git commit', 'git switch main', 'git merge feature-quest'], ['git switch feature-quest', 'git rebase main', ...fix, 'git rebase --continue', 'git switch main', 'git merge feature-quest']],
  rebase: [['git rebase main'], ['git switch main', 'git rebase main feature-quest']],
  master: [['git init', 'git add hero.js', 'git commit -m a', 'git switch -c release', 'git add boss.js', 'git commit -m b', 'git switch main', 'git merge release'], ['git init', 'git add hero.js', 'git commit -m a', 'git branch release', 'git checkout release', 'git add .', 'git commit -m b', 'git checkout main', 'git merge --no-ff release -m done']],
};

const LOSSES: Record<string, string[][]> = {
  init: [['git clone'], ['git init'], ['git init', `git clone ${URL}`], ['git init', 'cd ..', 'git clone https://github.com/other/thing.git']],
  stage: [['git add hero.js'], ['git status', 'git add .'], ['git status']],
  forge: [['git add .', 'git commit -m "feat: add hero"'], ['git add hero.js', 'git commit -m "add hero"'], ['git add notes.txt', 'git commit -m "feat: add hero"']],
  branch: [['git checkout feature-quest'], ['git switch -c feature-quest'], ['echo x > x', 'git add .', 'git commit -m x', 'git switch -c feature-quest']],
  merge: [['banana merge feature-quest'], ['git merge feature-quest'], ['git merge feature-quest', 'git add .', 'git commit'], ['git merge feature-quest', ...fix], ['git branch -D feature-quest'], ['git switch feature-quest']],
  rebase: [['please rebase main'], ['git merge main'], ['git reset --hard main'], ['git switch main', 'git merge feature-quest'], ['git branch -D main']],
  master: [['git add .', 'git commit -m x', 'merge release'], ['git init', 'git add .', 'git commit -m x', 'git branch release', 'git merge release'], ['git init', 'git add hero.js', 'git commit -m a', 'git add boss.js', 'git commit -m b', 'git branch release']],
};

describe.each(Object.keys(CHALLENGES))('%s', id => {
  it('is not already won', () => { expect(attempt(id, []).won).toBe(false); });
  it.each(WINS[id].map(l => [l]))('accepts %j', l => { const r = attempt(id, l); expect(r.won, r.goals.join('\n')).toBe(true); });
  it.each(LOSSES[id].map(l => [l]))('rejects %j', l => { expect(attempt(id, l).won).toBe(false); });
  it('starts with at least one goal open and none broken', () => { expect(goalsMet(CHALLENGES[id], CHALLENGES[id].world())).toContain(false); });
});
