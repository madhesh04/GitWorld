import { describe, expect, it } from 'vitest';
import { createWorld, currentFiles, currentRepo, exec, headId, history, type World } from '@/lib/git';
import { layout } from '@/lib/git/layout';
import { parseLine } from '@/lib/git/parse';

const play = (w: World, ...lines: string[]) => lines.reduce((x, l) => exec(x, l).world, w);
const text = (w: World, l: string) => exec(w, l).out.map(o => o.text).join('\n');

describe('parsing', () => {
  it('keeps quoted text together', () => {
    expect(parseLine(`git commit -m "feat: add 'hero' now"`)).toEqual({ ok: true, commands: [{ args: ['git', 'commit', '-m', "feat: add 'hero' now"] }] });
  });
  it('explains unclosed quotes, pipes and dangling operators', () => {
    for (const l of ['git commit -m "oops', 'git log | head', 'git init &&', '&& git init', 'echo hi >', 'git a; git b']) expect(parseLine(l).ok, l).toBe(false);
  });
  it('accepts the curly quotes phones insert', () => {
    const w = play(createWorld({ a: 'x\n' }), 'git init', 'git add .', 'git commit -m \u201chello there\u201d');
    expect(history(currentRepo(w)!, headId(currentRepo(w)!))[0].message).toBe('hello there');
  });
  it('stops an && chain at the first failure', () => {
    const w = play(createWorld(), 'git add nothing && git init');
    expect(currentRepo(w)).toBeNull();
  });
});

describe('friendly failures', () => {
  const w = createWorld({ a: 'x\n' }, ['git init']);
  it('suggests the command you meant', () => {
    expect(text(w, 'git comit')).toContain('did you mean "git commit"?');
    expect(text(w, 'commit -m "x"')).toContain('try "git commit');
  });
  it('is honest about real commands it lacks', () => { expect(text(w, 'git bisect')).toContain("doesn't support it yet"); });
  it('survives names that exist on every object', () => {
    for (const l of ['git constructor', 'constructor', 'git switch constructor', 'git branch __proto__', 'git merge toString', 'git add toString']) expect(exec(w, l).ok, l).toBe(false);
  });
  it('never throws on odd input', () => {
    const cmds = ['git', 'stash', 'pop', 'cherry-pick', 'revert', 'reflog', 'tag', 'pull', 'fetch', '-i', 'HEAD@{1}', '--rebase', '--no-rebase', '--skip', 'add', 'commit', 'merge', 'rebase', 'switch', 'reset', 'log', 'diff', 'push', 'branch', 'checkout', '-m', '-c', '--', '-', '.', '..', 'HEAD', 'HEAD~9', '^', '~', '""', '>', 'main', '--hard', '--continue', '--abort', '-d', 'clone', 'show', 'a/b.git', 'cd', 'rm', 'cat', '--amend'];
    let s = 7;
    const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
    let x = createWorld({ a: '1\n', b: '2\n' }, ['git init', 'git add .', 'git commit -m one', 'git switch -c two', 'echo z > a', 'git commit -am z']);
    for (let i = 0; i < 6000; i++) {
      const l = (r() < 0.8 ? 'git ' : '') + Array.from({ length: 1 + Math.floor(r() * 4) }, () => cmds[Math.floor(r() * cmds.length)]).join(' ');
      try { x = exec(x, l).world; layout(currentRepo(x) ?? currentRepo(createWorld({}, ['git init']))!); } catch (e) { throw new Error(`${l}: ${(e as Error).stack}`); }
    }
  });
});

describe('remotes', () => {
  const w = play(createWorld(), 'git clone https://github.com/gitworld/starter.git', 'cd starter');
  it('pushes, refuses rewritten history, and accepts it when forced', () => {
    const ahead = play(w, 'echo 1 > n.txt', 'git add .', 'git commit -m n');
    expect(text(ahead, 'git status')).toContain("ahead of 'origin/main' by 1 commit");
    const pushed = play(ahead, 'git push');
    const rewritten = play(pushed, 'git commit --amend -m better');
    expect(exec(rewritten, 'git push').ok).toBe(false);
    expect(exec(rewritten, 'git push --force-with-lease').ok).toBe(true);
  });
  it('clones are complete repositories', () => { expect(Object.keys(currentFiles(w))).toEqual(['README.md', 'map.txt', 'hero.js']); });
});

describe('log --graph', () => {
  it('draws a fork and a join', () => {
    const w = play(createWorld({ a: '1\n' }, ['git init', 'git add .', 'git commit -m one', 'git switch -c two', 'echo b > b', 'git add .', 'git commit -m two', 'git switch main', 'echo c > c', 'git add .', 'git commit -m three', 'git merge two']));
    expect(text(w, 'git log --oneline --graph').replace(/[0-9a-f]{7}/g, 'ID').split('\n')).toEqual([
      "*   ID (HEAD -> main) Merge branch 'two'", '|\\', '* | ID three', '| * ID (two) two', '|/', '* ID one',
    ]);
  });
});

describe('graph layout', () => {
  const w = createWorld({ a: '1\n' }, ['git init', 'git add .', 'git commit -m one', 'git switch -c two', 'echo b > b', 'git add .', 'git commit -m two', 'git switch main', 'echo c > c', 'git add .', 'git commit -m three']);
  const at = (x: World) => { const r = currentRepo(x)!; return { r, l: layout(r) }; };
  it('gives every commit its own cell and keeps main on lane 0', () => {
    for (const x of [w, play(w, 'git merge two'), play(w, 'git switch two', 'git rebase main')]) {
      const { r, l } = at(x);
      expect(new Set(l.nodes.map(n => `${n.col},${n.lane}`)).size).toBe(l.nodes.length);
      expect(l.nodes.find(n => n.id === r.branches.main)!.lane).toBe(0);
    }
  });
  it('shows replaced commits as ghosts linked to their replacements', () => {
    const { r, l } = at(play(w, 'git switch two', 'git rebase main'));
    const ghosts = l.nodes.filter(n => n.ghost).map(n => n.id);
    expect(ghosts).toHaveLength(1);
    expect(r.commits[r.branches.two].from).toBe(ghosts[0]);
  });
});
