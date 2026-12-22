import { describe, expect, it } from 'vitest';
import { exec } from '@/lib/git';
import { Pair } from './pair';

const start = () => new Pair().run('git init', 'echo one > a.txt', 'git add a.txt', 'git commit -m "c1"');
const three = () => start().run('echo b > b.txt', 'git add .', 'git commit -m "c2"', 'echo c > c.txt', 'git add .', 'git commit -m "c3"', 'echo d > d.txt', 'git add .', 'git commit -m "c4"');

describe('stash matches real git', () => {
  it('puts edits aside and brings them back', () => {
    start().run('git stash', 'echo two > a.txt', 'echo n > n.txt', 'git stash', 'git stash pop', 'git add .', 'echo three > a.txt', 'git stash', 'git stash list', 'git stash pop', 'git stash pop', 'git stash -u', 'git stash apply', 'git stash drop', 'git stash drop');
  });
  it('moves work to another branch', () => { start().run('echo two > a.txt', 'git stash push -m "half done"', 'git switch -c fix', 'echo f > f.txt', 'git add .', 'git commit -m "f"', 'git stash pop', 'git commit -am "moved"'); });
  it('refuses to overwrite edits, and keeps the stash on conflict', () => {
    start().run('echo two > a.txt', 'git stash', 'echo local > a.txt', 'git stash pop', 'git commit -am "local"', 'git stash pop', 'echo fixed > a.txt', 'git add a.txt', 'git commit -m "settled"', 'git stash drop');
  });
  it('removed files', () => { start().run('git rm a.txt', 'git stash', 'git stash pop'); });
});

describe('cherry-pick and revert match real git', () => {
  it('copies a commit', () => { three().run('git switch -c side HEAD~3', 'git cherry-pick main~1', 'git cherry-pick --skip', 'git cherry-pick nothing', 'git cherry-pick main'); });
  it('undoes a commit', () => { three().run('git revert --no-edit HEAD~1', 'git revert --no-edit HEAD', 'git revert --no-edit HEAD~4'); });
  it('stops on conflicts', () => {
    start().run('git switch -c side', 'echo red > a.txt', 'git commit -am "red"', 'git switch main', 'echo blue > a.txt', 'git commit -am "blue"', 'git cherry-pick side', 'git cherry-pick --abort', 'git cherry-pick side', 'git switch side', 'echo both > a.txt', 'git add a.txt', 'git cherry-pick --continue',
      'git revert --no-edit HEAD~1', 'git revert --abort', 'git revert --no-edit HEAD~1', 'echo done > a.txt', 'git add .', 'git revert --continue');
  });
  it('refuses over uncommitted work', () => { three().run('git switch -c side HEAD~2', 'echo x > b.txt', 'git add .', 'git cherry-pick main', 'git reset --hard', 'echo x > c.txt', 'git cherry-pick main~1'); });
});

describe('interactive rebase matches real git', () => {
  it('drops, reorders, squashes and folds', () => {
    three().plan('HEAD~3', ['pick', 'drop', 'pick']);
    three().plan('HEAD~3', ['pick', 'pick', 'pick'], [2, 0, 1]);
    three().plan('HEAD~3', ['pick', 'squash', 'pick']).run('git log');
    three().plan('HEAD~3', ['pick', 'fixup', 'fixup']);
    three().plan('HEAD~2', ['pick', 'pick']);
  });
  it('rewords', () => { three().plan('HEAD~2', ['reword', 'pick'], [0, 1], 'better words'); });
  it('stops on conflicts and continues', () => {
    const p = start().run('echo two > a.txt', 'git commit -am "two"', 'echo three > a.txt', 'git commit -am "three"');
    p.plan('HEAD~2', ['pick', 'pick'], [1, 0]).run('echo 3 > a.txt', 'git add .', 'git rebase --continue', 'echo 2 > a.txt', 'git add .', 'git rebase --continue');
    start().run('echo two > a.txt', 'git commit -am "two"', 'echo three > a.txt', 'git commit -am "three"').plan('HEAD~2', ['drop', 'pick']).run('git rebase --abort');
  });
});

describe('tags and HEAD@{n} match real git', () => {
  it('recovers a commit after a hard reset', () => { three().run('git tag v1', 'git tag v1', 'git reset --hard HEAD~2', 'git reset --hard HEAD@{1}', 'git reset --hard HEAD~1', 'git switch -c saved v1', 'git tag -d v1', 'git tag -d v1'); });
});

describe('working with a teammate matches real git', () => {
  it('fetch, then pull', () => { start().serve().mate('main', 'm.txt', 'hi', 'mate 1').run('git status', 'git fetch', 'git status', 'git pull', 'git pull'); });
  it('a rejected push, joined by merge', () => { start().serve().mate('main', 'm.txt', 'hi', 'mate 1').run('echo x > x.txt', 'git add .', 'git commit -m "mine"', 'git push', 'git pull', 'git pull --no-rebase', 'git push'); });
  it('a rejected push, replayed by rebase', () => { start().serve().mate('main', 'm.txt', 'hi', 'mate 1').run('echo x > x.txt', 'git add .', 'git commit -m "mine"', 'git push', 'git pull --rebase', 'git push'); });
  it('a pull that conflicts', () => { start().serve().mate('main', 'a.txt', 'theirs', 'mate 1').run('echo mine > a.txt', 'git commit -am "mine"', 'git pull --no-rebase', 'echo both > a.txt', 'git add .', 'git commit --no-edit', 'git push'); });
  it('force-with-lease protects work you have not seen', () => {
    start().run('echo b > b.txt', 'git add .', 'git commit -m "c2"').serve().mate('main', 'm.txt', 'hi', 'mate 1').run('git commit --amend -m "c2 better"', 'git push', 'git push --force-with-lease', 'git fetch', 'git push', 'git push --force-with-lease');
  });
  it('branches from others', () => { start().serve().mate('topic', 't.txt', 'hi', 'topic work').run('git switch topic', 'git fetch', 'git switch topic', 'echo more > t2.txt', 'git add .', 'git commit -m "help"', 'git push', 'git switch main', 'git push origin --delete topic', 'git push origin --delete topic'); });
  it('names the way out of a rejected push', () => {
    const p = start().serve().mate('main', 'm.txt', 'hi', 'mate 1').run('git commit --allow-empty -m "mine"');
    expect(exec(p.world, 'git push').out.map(o => o.text).join('\n')).toContain('git pull');
  });
});
