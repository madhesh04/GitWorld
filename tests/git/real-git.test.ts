import { describe, it } from 'vitest';
import { Pair } from './pair';

const start = (p = new Pair()) => p.run('git init', 'echo one > a.txt', 'git add a.txt', 'git commit -m "c1"');

describe('matches real git', () => {
  it('first repository, staging and unstaging', () => {
    new Pair().run('git status', 'echo hi > a.txt', 'git init', 'git status', 'git add nope.txt', 'git add a.txt', 'echo more >> a.txt', 'git commit -m "c1"',
      'git commit -m "nothing staged"', 'git add .', 'git restore --staged a.txt', 'git restore a.txt', 'git commit -m "clean"', 'rm a.txt', 'git add a.txt', 'git reset',
      'git restore a.txt', 'touch b.txt', 'git add -A', 'git commit -am "c2"', 'git reset --soft HEAD~1', 'git reset', 'git add b.txt', 'git reset --hard');
  });
  it('amend', () => { start().run('echo two > b.txt', 'git add b.txt', 'git commit --amend -m "c1 again"', 'git commit --amend --no-edit'); });
  it('branches', () => {
    start().run('git branch feat', 'git branch feat', 'git switch nope', 'git checkout nope', 'git switch feat', 'git switch -c feat', 'git checkout -b other', 'echo x > x.txt', 'git add x.txt', 'git commit -m "x"',
      'git switch main', 'git branch -d other', 'git branch -D other', 'git branch -d main', 'git branch -m trunk', 'git switch -', 'git switch -');
  });
  it('carries or protects local changes when switching', () => {
    start().run('git switch -c feat', 'echo two > a.txt', 'git commit -am "c2"', 'echo n > n.txt', 'git switch main', 'echo dirty > a.txt', 'git switch feat', 'git restore a.txt', 'git switch feat',
      'echo b > b.txt', 'git add b.txt', 'git switch main', 'git commit -m "b"', 'git switch feat', 'echo mine > b.txt', 'git switch main');
  });
  it('fast-forward, true merge and no-op merge', () => {
    start().run('git switch -c feat', 'echo f > f.txt', 'git add .', 'git commit -m "f"', 'git switch main', 'git merge feat', 'git merge feat', 'git switch feat', 'echo g > g.txt', 'git add .', 'git commit -m "g"',
      'git switch main', 'echo m > m.txt', 'git add .', 'git commit -m "m"', 'git merge --ff-only feat', 'git merge feat', 'git merge ghost', 'git branch -d feat');
  });
  it('merge conflict: abort, then resolve', () => {
    start().run('git switch -c feat', 'echo red > a.txt', 'git commit -am "red"', 'git switch main', 'echo blue > a.txt', 'git commit -am "blue"', 'git merge feat', 'git commit -m "too soon"', 'git switch feat', 'git merge --abort',
      'git merge --abort', 'git merge feat', 'echo purple > a.txt', 'git add a.txt', 'git commit --no-edit');
  });
  it('refuses to merge over uncommitted work', () => {
    start().run('git switch -c feat', 'echo red > a.txt', 'echo n > n.txt', 'git add .', 'git commit -m "red"', 'git switch main', 'echo dirty > a.txt', 'git merge feat', 'git restore a.txt', 'echo mine > n.txt', 'git merge feat', 'rm n.txt', 'git merge feat');
  });
  it('modify/delete conflict', () => {
    start().run('echo k > k.txt', 'git add .', 'git commit -m "k"', 'git switch -c feat', 'git rm a.txt', 'git commit -m "gone"', 'git switch main', 'echo new > a.txt', 'git commit -am "new"', 'git merge feat', 'git add a.txt', 'git commit --no-edit');
  });
  it('rebase, clean and conflicting', () => {
    start().run('git switch -c feat', 'echo f > f.txt', 'git add .', 'git commit -m "f"', 'echo g > g.txt', 'git add .', 'git commit -m "g"', 'git rebase main', 'git switch main', 'echo m > m.txt', 'git add .', 'git commit -m "m"', 'git switch feat',
      'echo dirty > f.txt', 'git rebase main', 'git restore f.txt', 'git rebase main', 'git switch main', 'git merge feat',
      'git switch -c hot', 'echo hot > a.txt', 'git commit -am "hot"', 'echo h > h.txt', 'git add .', 'git commit -m "h"', 'git switch main', 'echo cold > a.txt', 'git commit -am "cold"', 'git switch hot',
      'git rebase main', 'git rebase --abort', 'git rebase main', 'echo warm > a.txt', 'git add a.txt', 'git rebase --continue');
  });
  it('rebase drops a change that is already upstream, and can fast-forward', () => {
    start().run('git switch -c feat', 'echo same > s.txt', 'git add .', 'git commit -m "s on feat"', 'git switch main', 'echo same > s.txt', 'git add .', 'git commit -m "s on main"', 'git switch feat', 'git rebase main', 'git switch main', 'echo z > z.txt', 'git add .', 'git commit -m "z"', 'git switch feat', 'git rebase main');
  });
  it('detached HEAD', () => { start().run('echo b > b.txt', 'git add .', 'git commit -m "b"', 'git switch --detach HEAD~1', 'echo d > d.txt', 'git add .', 'git commit -m "d"', 'git switch -c saved', 'git switch main'); });
});
