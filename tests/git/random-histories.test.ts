import { describe, it } from 'vitest';
import { currentFiles } from '@/lib/git';
import { Pair } from './pair';

/** Set BATCH=2, 3, ... to try fresh sets of random histories. */
const BATCH = Number(process.env.BATCH ?? 1);

function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

describe('matches real git on random histories', () => {
  for (let seed = 24 * (BATCH - 1) + 1; seed <= 24 * BATCH; seed++) it(`seed ${seed}`, () => {
    const r = rng(seed), pick = <T,>(x: T[]) => x[Math.floor(r() * x.length)];
    const p = new Pair();
    let k = 0;
    const text = (f: string) => {
      const lines = (currentFiles(p.world)[f] ?? '').split('\n').filter(l => l && !/^[<=>]{7}/.test(l));
      const at = Math.floor(r() * (lines.length + 1));
      lines.splice(at, r() < 0.5 ? 1 : 0, `line${++k}`);
      if (r() < 0.4) lines.splice(Math.floor(r() * (lines.length + 1)), 0, `line${++k}`);
      return `printf '${lines.join('\\n')}\\n' > ${f}`;
    };
    // `printf` is outside the simulator, so edits are applied to both sides directly.
    const edit = (f: string) => {
      const c = text(f);
      p.sh(c);
      const body = c.slice(8, c.lastIndexOf("'")).replaceAll('\\n', '\n');
      const folder = p.world.folders[p.world.cwd];
      p.world = { ...p.world, folders: { ...p.world.folders, [p.world.cwd]: folder.repo ? { ...folder, repo: { ...folder.repo, work: { ...folder.repo.work, [f]: body } } } : { ...folder, files: { ...folder.files, [f]: body } } } };
      p.trail.push(c);
    };
    p.run('git init'); edit('a.txt'); edit('b.txt'); edit('a.txt'); edit('a.txt'); p.run('git add .', `git commit -m "m${++k}"`);
    for (let i = 0; i < 22; i++) {
      const branches = Object.keys(p.repo.branches);
      if (p.repo.op) {
        const abort = r() < 0.25, kind = p.repo.op.kind;
        if (abort) { p.run(`git ${kind} --abort`); continue; }
        for (const f of p.repo.op.conflicts) edit(f);
        p.run('git add .', kind === 'merge' ? `git commit -m "m${++k}"` : 'git rebase --continue');
        continue;
      }
      const x = r();
      if (x < 0.4) { edit(pick(['a.txt', 'b.txt', 'c.txt'])); if (r() < 0.8) p.run('git add .', `git commit -m "m${++k}"`); }
      else if (x < 0.55 && branches.length < 4) p.run(`git switch -c b${++k}`);
      else if (x < 0.72) p.run(`git switch ${pick(branches)}`);
      else if (x < 0.9) {
        const b = pick(branches);
        // Real Git merges multiple merge bases recursively; the game never builds such histories.
        if (p.sh(`git merge-base --all HEAD ${b}`).text.split('\n').length === 1) p.run(`git merge -m "m${++k}" ${b}`);
      } else {
        const b = pick(branches);
        const merges = p.sh(`git log --merges --format=%h ${b}..HEAD`).text;
        if (!merges) p.run(`git rebase ${b}`);
      }
    }
  });
});
