import { mergeTrees } from './diff';
import { commitLines, line, statusOutput, subject } from './output';
import {
  addCommit, changedPaths, hashId, headBranch, headFiles, headId, resolve, short, untracked,
} from './repo';
import {
  blockers, carry, conflictLine, discard, done, fail, hint, messageFrom, refuse, unknownFlag, validBranch, withConflicts, wordsOf, type Cmd, type Step,
} from './step';
import type { Files, Repo, StashEntry } from './types';

// ─── Copying and undoing single commits ──────────────────────────

/** `cherry-pick` applies a commit's change here. `revert` applies the opposite. */
const applyOne = (kind: 'cherry-pick' | 'revert', commit: Cmd): Cmd => (repo, args) => {
  const op = repo.op?.kind === kind ? repo.op : null;
  const control = ['--continue', '--abort', '--skip'].find(f => args.includes(f));
  if (control) {
    if (!op) return fail(repo, `error: no cherry-pick or revert in progress`, `fatal: ${kind} failed`);
    if (control !== '--continue') return done(discard({ ...repo, op: null }));
    if (op.conflicts.length) return fail(repo, ...op.conflicts.map(p => `error: ${p} still has conflicts`), hint('fix the file, stage it with "git add", then continue'));
    return commit(repo, []);
  }
  const bad = unknownFlag(repo, kind, args, ['--no-edit', '-x']);
  if (bad) return bad;
  if (repo.op) return fail(repo, `error: ${kind} is not possible while a ${repo.op.kind} is unfinished`, `fatal: ${kind} failed`);
  const names = wordsOf(args);
  if (names.length !== 1) return fail(repo, names.length ? `git ${kind}: this terminal takes one commit at a time` : `fatal: name a commit. Try: git ${kind} <commit>`);
  const id = resolve(repo, names[0]);
  if (!id) return fail(repo, `fatal: bad revision '${names[0]}'`);
  const at = headId(repo);
  if (!at) return fail(repo, 'fatal: your current branch has no commits yet');
  const c = repo.commits[id];
  if (c.parents.length > 1) return fail(repo, `error: commit ${id} is a merge but no -m option was given.`, `fatal: ${kind} failed`, hint('pick or undo the individual commits instead'));

  const parent = c.parents[0] ? repo.commits[c.parents[0]].files : {};
  const ours = headFiles(repo);
  const name = `${short(id)} (${subject(c)})`;
  const m = kind === 'cherry-pick'
    ? mergeTrees(parent, ours, c.files, 'HEAD', name)
    : mergeTrees(c.files, ours, parent, 'HEAD', `parent of ${name}`);
  const message = kind === 'cherry-pick' ? c.message : `${subject(c).startsWith('Revert "') ? `Reapply ${subject(c).slice(7)}` : `Revert "${subject(c)}"`}\n\nThis reverts commit ${id}.`;

  if (changedPaths(ours, repo.index).length) return fail(repo, `error: your local changes would be overwritten by ${kind}.`, hint('commit your changes or stash them to proceed.'), `fatal: ${kind} failed`);
  const stop = refuse(repo, blockers(repo, m.files), kind);
  if (stop) return stop;

  if (m.conflicts.length) return {
    ok: true,
    repo: { ...withConflicts(repo, m, ours), op: { kind, current: id, message, conflicts: m.conflicts.map(k => k.path) } },
    out: [...m.conflicts.flatMap(k => [line(`Auto-merging ${k.path}`), conflictLine(k, 'HEAD', name)]),
      line(`error: could not ${kind === 'revert' ? 'revert' : 'apply'} ${short(id)}... ${subject(c)}`, 'warn'),
      hint('fix the conflicts and stage the files with "git add",'), hint(`then run "git ${kind} --continue". To give up, "git ${kind} --abort".`)],
  };
  if (!changedPaths(ours, m.files).length) return kind === 'cherry-pick'
    ? { ok: false, keep: true, repo: { ...repo, op: { kind, current: id, message, conflicts: [] } }, out: [line('The previous cherry-pick is now empty: this branch already has that change.', 'bad'), hint('move on with "git cherry-pick --skip"')] }
    : { ...fail(repo), out: statusOutput(repo) };
  const a = addCommit(carry(repo, m.files), { parents: [at], message, files: m.files, from: kind === 'cherry-pick' ? id : undefined }, kind);
  return done(a.repo, ...commitLines(a.repo, a.commit));
};
export const cherryPick = (commit: Cmd) => applyOne('cherry-pick', commit);
export const revert = (commit: Cmd) => applyOne('revert', commit);

// ─── Stash ───────────────────────────────────────────────────────

const pickTracked = (repo: Repo): Files => Object.fromEntries(Object.entries(repo.work).filter(([p]) => repo.index[p] !== undefined));

function stashAt(repo: Repo, ref: string | undefined): number | null {
  const m = (ref ?? 'stash@{0}').match(/^(?:stash@\{)?(\d+)\}?$/);
  return m && Number(m[1]) < repo.stash.length ? Number(m[1]) : null;
}

function applyStash(repo: Repo, s: StashEntry): Step {
  if (repo.op) return fail(repo, `error: finish the ${repo.op.kind} first`);
  const m = mergeTrees(s.base, repo.index, s.work, 'Updated upstream', 'Stashed changes');
  const dirty = changedPaths(repo.index, m.files).filter(p => repo.work[p] !== repo.index[p]);
  if (dirty.length) {
    const fresh = dirty.filter(p => repo.index[p] === undefined);
    return refuse(repo, fresh.length ? { local: [], fresh } : { local: dirty, fresh: [] }, 'merge')!;
  }
  const taken = Object.keys(s.untracked).find(p => repo.work[p] !== undefined);
  if (taken) return fail(repo, `${taken} already exists, no checkout`, 'error: could not restore untracked files from stash');

  const work = { ...repo.work, ...s.untracked };
  for (const p of changedPaths(repo.index, m.files)) if (m.files[p] === undefined) delete work[p]; else work[p] = m.files[p];
  const out = m.conflicts.flatMap(k => [line(`Auto-merging ${k.path}`), conflictLine(k, 'Updated upstream', 'Stashed changes')]);
  const paths = m.conflicts.map(k => k.path);
  const index = { ...repo.index };
  for (const p of changedPaths(repo.index, m.files)) {
    if (paths.includes(p)) continue;
    // New files stay staged. Edits come back unstaged, unless a conflict interrupted the restore.
    if (m.files[p] !== undefined && (index[p] === undefined || paths.length)) index[p] = m.files[p];
    else if (paths.length) delete index[p];
  }
  const next: Repo = { ...repo, work, index, op: paths.length ? { kind: 'stash', entry: s, conflicts: paths } : null };
  return { ok: true, repo: next, out: [...out, ...statusOutput(next)] };
}

export const stash: Cmd = (repo, args) => {
  const [first, ...more] = args;
  const verb = !first || first.startsWith('-') ? 'push' : first;
  const rest = verb === first ? more : args;
  const words = wordsOf(rest);
  if (verb === 'list') return done(repo, ...repo.stash.map((s, i) => line(`stash@{${i}}: ${s.label}`)));
  if (verb === 'clear') return done({ ...repo, stash: [] });

  if (verb === 'push' || verb === 'save') {
    const { messages, rest: flags } = messageFrom(rest);
    const bad = unknownFlag(repo, 'stash', flags, ['-u', '--include-untracked']);
    if (bad) return bad;
    const at = headId(repo);
    if (!at) return fail(repo, 'You do not have the initial commit yet');
    if (repo.op?.conflicts.length) return fail(repo, ...repo.op.conflicts.map(p => `${p}: needs merge`));
    if (repo.op) return fail(repo, `error: finish the ${repo.op.kind} before you stash`);
    const base = headFiles(repo), work = pickTracked(repo);
    const extra = flags.length ? Object.fromEntries(untracked(repo).map(p => [p, repo.work[p]])) : {};
    if (!changedPaths(base, repo.index).length && !changedPaths(repo.index, work).length && !Object.keys(extra).length) return done(repo, line('No local changes to save'));
    const where = headBranch(repo) ?? '(no branch)';
    const label = messages.length ? `On ${where}: ${messages.join(' ')}` : `WIP on ${where}: ${short(at)} ${subject(repo.commits[at])}`;
    const entry: StashEntry = { id: hashId(JSON.stringify([label, work, extra, repo.stash.length])), label, base, index: repo.index, work, untracked: extra };
    const clean = discard(repo);
    for (const p of Object.keys(extra)) delete clean.work[p];
    return done({ ...clean, stash: [entry, ...repo.stash] }, line(`Saved working directory and index state ${label}`, 'good'));
  }

  if (!['pop', 'apply', 'drop', 'show'].includes(verb)) return fail(repo, `fatal: unknown stash command '${verb}'`, hint('try: git stash, git stash list, git stash pop'));
  const bad = unknownFlag(repo, `stash ${verb}`, rest, []);
  if (bad) return bad;
  if (!repo.stash.length) return fail(repo, 'No stash entries found.');
  const n = stashAt(repo, words[0]);
  if (n === null) return fail(repo, `error: ${words[0]} is not a valid reference`);
  const s = repo.stash[n];
  const without = repo.stash.filter((_, i) => i !== n);
  const dropped = line(`Dropped refs/stash@{${n}} (${s.id})`);
  if (verb === 'drop') return done({ ...repo, stash: without }, dropped);
  if (verb === 'show') return done(repo, ...changedPaths(s.base, s.work).map(p => line(` ${p}`)));
  const r = applyStash(repo, s);
  if (!r.ok) return verb === 'pop' ? { ...r, out: [...r.out, line('The stash entry is kept in case you need it again.')] } : r;
  if (verb === 'apply') return r;
  if (r.repo.op) return { ...r, out: [...r.out, line('The stash entry is kept in case you need it again.', 'warn')] };
  return { ...r, repo: { ...r.repo, stash: without }, out: [...r.out, dropped] };
};

// ─── Tags and reflog ─────────────────────────────────────────────

export const tag: Cmd = (repo, args) => {
  const { rest } = messageFrom(args);
  const bad = unknownFlag(repo, 'tag', rest, ['-a', '-d', '--delete', '-l', '--list']);
  if (bad) return bad;
  const [name, ref] = wordsOf(rest);
  if (!name) return done(repo, ...Object.keys(repo.tags).sort().map(t => line(t)));
  if (rest.includes('-d') || rest.includes('--delete')) {
    if (!Object.hasOwn(repo.tags, name)) return fail(repo, `error: tag '${name}' not found.`);
    const { [name]: gone, ...tags } = repo.tags;
    return done({ ...repo, tags }, line(`Deleted tag '${name}' (was ${short(gone)})`));
  }
  if (!validBranch(name)) return fail(repo, `fatal: '${name}' is not a valid tag name.`);
  if (Object.hasOwn(repo.tags, name)) return fail(repo, `fatal: tag '${name}' already exists`);
  const id = resolve(repo, ref ?? 'HEAD');
  if (!id) return fail(repo, `fatal: Failed to resolve '${ref ?? 'HEAD'}' as a valid ref.`);
  return done({ ...repo, tags: { ...repo.tags, [name]: id } });
};

const LABEL: Record<string, string> = { amend: 'commit (amend)', rebase: 'rebase' };

export const reflog: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'reflog', args, []);
  if (bad) return bad;
  return done(repo, ...[...repo.reflog].reverse().map((e, i) =>
    line(`${short(e.id)} HEAD@{${i}}: ${LABEL[e.action] ?? e.action}: ${e.note ?? subject(repo.commits[e.id])}`, 'warn')));
};

