import { countChanges, diffLines, toLines } from './diff';
import { changedPaths, headBranch, headFiles, headId, isConflicted, mergeBase, reachable, short, untracked } from './repo';
import type { Commit, Files, Line, Repo, Tone } from './types';

export const line = (text: string, tone: Tone = 'plain'): Line => ({ text, tone });
export const subject = (c: Commit) => c.message.split('\n')[0];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const PAD = '        ';

export function summary(before: Files, after: Files): string {
  let added = 0, removed = 0;
  const paths = changedPaths(before, after);
  for (const p of paths) {
    const c = countChanges(before[p] ?? '', after[p] ?? '');
    added += c.added; removed += c.removed;
  }
  const parts = [`${plural(paths.length, 'file')} changed`];
  if (added || !removed) parts.push(`${plural(added, 'insertion')}(+)`);
  if (removed || !added) parts.push(`${plural(removed, 'deletion')}(-)`);
  return ' ' + parts.join(', ');
}

export function modeLines(before: Files, after: Files): Line[] {
  return changedPaths(before, after).flatMap(p =>
    before[p] === undefined ? [line(` create mode 100644 ${p}`, 'dim')]
      : after[p] === undefined ? [line(` delete mode 100644 ${p}`, 'dim')] : []);
}

export function stat(before: Files, after: Files): Line[] {
  const paths = changedPaths(before, after);
  const w = Math.max(0, ...paths.map(p => p.length));
  return [
    ...paths.map(p => {
      const c = countChanges(before[p] ?? '', after[p] ?? '');
      return line(` ${p.padEnd(w)} | ${c.added + c.removed} ${'+'.repeat(c.added)}${'-'.repeat(c.removed)}`);
    }),
    line(summary(before, after)),
    ...modeLines(before, after),
  ];
}

export function commitLines(repo: Repo, c: Commit): Line[] {
  const before = c.parents[0] ? repo.commits[c.parents[0]].files : {};
  const where = headBranch(repo) ?? 'detached HEAD';
  const out = [line(`[${where}${c.parents.length ? '' : ' (root-commit)'} ${short(c.id)}] ${subject(c)}`, 'good')];
  if (c.parents.length < 2 && changedPaths(before, c.files).length)
    out.push(line(summary(before, c.files)), ...modeLines(before, c.files));
  return out;
}

export function diffOutput(before: Files, after: Files, only?: string[]): Line[] {
  return changedPaths(before, after).filter(p => !only || only.includes(p)).flatMap(p => {
    const a = before[p], b = after[p];
    const na = toLines(a ?? '').length, nb = toLines(b ?? '').length;
    const at = (n: number) => (n === 0 ? '0,0' : n === 1 ? '1' : `1,${n}`);
    return [
      line(`diff --git a/${p} b/${p}`, 'warn'),
      ...(a === undefined ? [line('new file mode 100644', 'dim')] : b === undefined ? [line('deleted file mode 100644', 'dim')] : []),
      line(`--- ${a === undefined ? '/dev/null' : 'a/' + p}`, 'dim'),
      line(`+++ ${b === undefined ? '/dev/null' : 'b/' + p}`, 'dim'),
      line(`@@ -${at(na)} +${at(nb)} @@`, 'hint'),
      ...diffLines(a ?? '', b ?? '').map(d => line(d.kind + d.text, d.kind === '+' ? 'good' : d.kind === '-' ? 'bad' : 'plain')),
    ];
  });
}

export function refsAt(repo: Repo, id: string): string[] {
  const here = headBranch(repo);
  const refs: string[] = [];
  if (repo.head.type === 'detached' && repo.head.id === id) refs.push('HEAD');
  for (const [b, at] of Object.entries(repo.branches)) if (at === id) {
    if (b === here) refs.unshift(`HEAD -> ${b}`); else refs.push(b);
  }
  for (const [t, at] of Object.entries(repo.tags)) if (at === id) refs.push(`tag: ${t}`);
  for (const [b, at] of Object.entries(repo.origin?.branches ?? {})) if (at === id) refs.push(`origin/${b}`);
  return refs;
}

export function logOutput(repo: Repo, opts: { oneline: boolean; graph: boolean; all: boolean; max: number; from: string | null; without?: string | null }): Line[] {
  const ids = new Set<string>();
  const tips = opts.all ? [opts.from, ...Object.values(repo.branches), ...Object.values(repo.origin?.branches ?? {})] : [opts.from];
  for (const t of tips) for (const x of reachable(repo, t)) ids.add(x);
  for (const x of reachable(repo, opts.without)) ids.delete(x);
  const commits = [...ids].map(i => repo.commits[i]).sort((a, b) => b.seq - a.seq).slice(0, opts.max);
  const out: Line[] = [];
  let cols: string[] = [];

  for (const c of commits) {
    let at = cols.indexOf(c.id);
    if (at < 0) at = cols.push(c.id) - 1;
    const mark = opts.graph ? cols.map((_, i) => (i === at ? '*' : '|')).join(' ') + (c.parents.length > 1 && at === cols.length - 1 ? '   ' : ' ') : '';
    const refs = refsAt(repo, c.id);
    const deco = refs.length ? ` (${refs.join(', ')})` : '';
    if (opts.oneline) out.push(line(`${mark}${short(c.id)}${deco} ${subject(c)}`, 'warn'));
    else {
      out.push(line(`${mark}commit ${c.id}${deco}`, 'warn'));
      const rest = opts.graph ? cols.map(() => '|').join(' ') + ' ' : '';
      if (c.parents.length > 1) out.push(line(`${rest}Merge: ${c.parents.map(short).join(' ')}`));
      out.push(line(`${rest}Author: ${repo.config['user.name'] ?? 'Traveler'} <${repo.config['user.email'] ?? 'you@gitworld.dev'}>`));
      out.push(line(rest), ...c.message.split('\n').map(m => line(`${rest}    ${m}`)), line(rest));
    }
    if (!opts.graph) continue;
    cols.splice(at, 1, ...c.parents);
    if (c.parents.length > 1) out.push(line(cols.map((_, i) => (i < at + 1 ? '|' : i === at + 1 ? '\\' : '|')).join(' ').replace('| \\', '|\\'), 'dim'));
    for (let i = 0; i < cols.length; i++) {
      const j = cols.indexOf(cols[i], i + 1);
      if (j < 0) continue;
      out.push(line(cols.slice(0, j).map(() => '|').join(' ') + '/', 'dim'));
      cols = cols.filter((_, k) => k !== j);
      i--;
    }
  }
  return out;
}

const KIND = { M: 'modified:   ', A: 'new file:   ', D: 'deleted:    ' };

/** How each conflicted path is described, worked out from both sides. */
function conflictLabel(repo: Repo, path: string): string {
  const op = repo.op!;
  if (op.kind === 'stash') return op.entry.work[path] === undefined ? 'deleted by them: ' : repo.index[path] === undefined ? 'deleted by us:   ' : op.entry.base[path] === undefined ? 'both added:      ' : 'both modified:   ';
  const at = headId(repo)!;
  const picked = op.kind === 'merge' ? null : repo.commits[op.current];
  const before = picked?.parents[0] ? repo.commits[picked.parents[0]].files : {};
  // Undoing a commit moves from the commit back to its parent.
  const theirs = op.kind === 'merge' ? repo.commits[op.theirs].files : op.kind === 'revert' ? before : picked!.files;
  const common = op.kind === 'merge' ? mergeBase(repo, at, op.theirs) : null;
  const base = op.kind === 'merge' ? (common ? repo.commits[common].files : {}) : op.kind === 'revert' ? picked!.files : before;
  if (headFiles(repo)[path] === undefined) return 'deleted by us:   ';
  if (theirs[path] === undefined) return 'deleted by them: ';
  return base[path] === undefined ? 'both added:      ' : 'both modified:   ';
}

export function statusOutput(repo: Repo, shortForm = false): Line[] {
  const head = headFiles(repo);
  const kind = (a: Files, b: Files, p: string) => (a[p] === undefined ? 'A' : b[p] === undefined ? 'D' : 'M') as keyof typeof KIND;
  const conflicts = (repo.op?.conflicts ?? []).slice().sort();
  const staged = changedPaths(head, repo.index).filter(p => !isConflicted(repo, p));
  const unstaged = changedPaths(repo.index, repo.work).filter(p => repo.index[p] !== undefined && !isConflicted(repo, p));
  const fresh = untracked(repo);

  if (shortForm) {
    const tracked = [...new Set([...staged, ...unstaged, ...conflicts])].sort();
    return [
      ...tracked.map(p => conflicts.includes(p) ? line(`UU ${p}`, 'bad')
        : line(`${staged.includes(p) ? kind(head, repo.index, p) : ' '}${unstaged.includes(p) ? kind(repo.index, repo.work, p) : ' '} ${p}`, unstaged.includes(p) ? 'bad' : 'good')),
      ...fresh.map(p => line(`?? ${p}`, 'bad')),
    ];
  }

  const out: Line[] = [];
  const at = headId(repo);
  const branch = headBranch(repo);
  if (repo.op?.kind === 'rebase') {
    out.push(line(`rebase in progress; onto ${short(repo.op.onto)}`, 'warn'));
    out.push(line(`You are currently rebasing branch '${repo.op.branch}' on '${short(repo.op.onto)}'.`));
    out.push(line(conflicts.length ? '  (fix conflicts and then run "git rebase --continue")' : '  (all conflicts fixed: run "git rebase --continue")', 'dim'));
    out.push(line('  (use "git rebase --abort" to check out the original branch)', 'dim'), line(''));
  } else {
    const left = repo.reflog.findLast(e => e.action === 'checkout')?.id;
    out.push(line(branch ? `On branch ${branch}` : `HEAD detached ${left && left !== at ? `from ${short(left)}` : `at ${short(at!)}`}`));
  }
  const upstream = branch ? repo.origin?.branches[branch] : undefined;
  if (upstream && at) {
    const mine = reachable(repo, at), theirs = reachable(repo, upstream);
    const ahead = [...mine].filter(x => !theirs.has(x)).length;
    const behind = [...theirs].filter(x => !mine.has(x)).length;
    if (!ahead && !behind) out.push(line(`Your branch is up to date with 'origin/${branch}'.`));
    else if (!behind) out.push(line(`Your branch is ahead of 'origin/${branch}' by ${plural(ahead, 'commit')}.`), line('  (use "git push" to publish your local commits)', 'dim'));
    else if (!ahead) out.push(line(`Your branch is behind 'origin/${branch}' by ${plural(behind, 'commit')}, and can be fast-forwarded.`), line('  (use "git pull" to update your local branch)', 'dim'));
    else out.push(line(`Your branch and 'origin/${branch}' have diverged,`), line(`and have ${ahead} and ${behind} different commits each, respectively.`), line('  (use "git pull" if you want to integrate the remote branch with yours)', 'dim'));
    out.push(line(''));
  }
  if (repo.op?.kind === 'merge') {
    if (conflicts.length) out.push(line('You have unmerged paths.', 'warn'), line('  (fix conflicts and run "git commit")', 'dim'), line('  (use "git merge --abort" to abort the merge)', 'dim'));
    else out.push(line('All conflicts fixed but you are still merging.'), line('  (use "git commit" to conclude merge)', 'dim'));
    out.push(line(''));
  }
  if (repo.op?.kind === 'cherry-pick' || repo.op?.kind === 'revert') {
    const k = repo.op.kind;
    out.push(line(`You are currently ${k === 'revert' ? 'reverting' : 'cherry-picking'} commit ${short(repo.op.current)}.`, 'warn'),
      line(conflicts.length ? `  (fix conflicts and run "git ${k} --continue")` : `  (all conflicts fixed: run "git ${k} --continue")`, 'dim'),
      line(`  (use "git ${k} --skip" to skip this patch)`, 'dim'), line(`  (use "git ${k} --abort" to cancel the ${k} operation)`, 'dim'), line(''));
  }
  if (!at) out.push(line(''), line('No commits yet'), line(''));

  if (staged.length) {
    out.push(line('Changes to be committed:'));
    if (!repo.op || repo.op.kind === 'rebase' || repo.op.kind === 'stash' || repo.op.kind === 'revert') out.push(line(at ? '  (use "git restore --staged <file>..." to unstage)' : '  (use "git rm --cached <file>..." to unstage)', 'dim'));
    out.push(...staged.map(p => line(PAD + KIND[kind(head, repo.index, p)] + p, 'good')), line(''));
  }
  if (conflicts.length) {
    const labels = conflicts.map(p => conflictLabel(repo, p));
    const removal = labels.some(l => l.startsWith('deleted'));
    out.push(line('Unmerged paths:'), ...(repo.op!.kind !== 'stash' && repo.op!.kind !== 'revert' ? [] : [line('  (use "git restore --staged <file>..." to unstage)', 'dim')]),
      line(removal ? '  (use "git add/rm <file>..." as appropriate to mark resolution)' : '  (use "git add <file>..." to mark resolution)', 'dim'),
      ...conflicts.map((p, i) => line(PAD + labels[i] + p, 'bad')), line(''));
  }
  if (unstaged.length) {
    const del = unstaged.some(p => repo.work[p] === undefined);
    out.push(line('Changes not staged for commit:'),
      line(`  (use "git add${del ? '/rm' : ''} <file>..." to update what will be committed)`, 'dim'),
      line('  (use "git restore <file>..." to discard changes in working directory)', 'dim'),
      ...unstaged.map(p => line(PAD + KIND[kind(repo.index, repo.work, p)] + p, 'bad')), line(''));
  }
  if (fresh.length) {
    out.push(line('Untracked files:'), line('  (use "git add <file>..." to include in what will be committed)', 'dim'),
      ...fresh.map(p => line(PAD + p, 'bad')), line(''));
  }
  if (!staged.length) {
    if (unstaged.length || conflicts.length) out.push(line('no changes added to commit (use "git add" and/or "git commit -a")'));
    else if (fresh.length) out.push(line('nothing added to commit but untracked files present (use "git add" to track)'));
    else if (!repo.op) out.push(line(at ? 'nothing to commit, working tree clean' : 'nothing to commit (create/copy files and use "git add" to track)'));
  }
  while (out.length && out[out.length - 1].text === '') out.pop();
  return out;
}

