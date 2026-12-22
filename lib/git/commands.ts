import { hasMarkers, mergeTrees } from './diff';
import { commitLines, diffOutput, line, logOutput, stat, statusOutput, subject } from './output';
import { parseLine, straightenQuotes, type Command } from './parse';
import {
  addCommit, changedPaths, currentFiles, currentRepo, emptyRepo, hasTrackedChanges, headBranch, headFiles, headId,
  history, isAncestor, isConflicted, log, mergeBase, moveHead, reachable, resolve, setRepo, short, untracked,
  writeFile, writeFiles,
} from './repo';
import type { Files, Line, RebaseOp, Repo, Result, World } from './types';

/** Internal step result: a new repo, or a refusal that changes nothing. */
interface Step { repo: Repo; out: Line[]; ok: boolean }
const done = (repo: Repo, ...out: Line[]): Step => ({ repo, out, ok: true });
const fail = (repo: Repo, ...out: (string | Line)[]): Step => ({
  repo, ok: false, out: out.map(o => (typeof o === 'string' ? line(o, 'bad') : o)),
});
const hint = (t: string) => line(`hint: ${t}`, 'hint');

const flagsOf = (args: string[]) => args.filter(a => a.startsWith('-') && a !== '-' && a !== '--');
const wordsOf = (args: string[]) => args.filter(a => !a.startsWith('-') || a === '-');

function unknownFlag(repo: Repo, cmd: string, args: string[], allowed: string[]): Step | null {
  const bad = flagsOf(args).find(f => !allowed.includes(f));
  return bad ? fail(repo, `git ${cmd}: the option '${bad}' isn't supported in this terminal`) : null;
}

const validBranch = (n: string) => /^[A-Za-z0-9_][\w./-]*$/.test(n) && !/\.\.|\/\/|\/$|\.lock$|\.$/.test(n) && n !== 'HEAD';

// ─── Moving between commits ──────────────────────────────────────

/** Paths whose uncommitted changes a move to `target` would destroy. */
function blockers(repo: Repo, target: Files) {
  const head = headFiles(repo);
  const local: string[] = [], fresh: string[] = [];
  for (const p of changedPaths(head, target)) {
    if (repo.index[p] === target[p] && repo.work[p] === target[p]) continue;
    if (repo.index[p] === undefined && head[p] === undefined) {
      if (repo.work[p] !== undefined) fresh.push(p);
    } else if (repo.index[p] !== head[p] || repo.work[p] !== repo.index[p]) local.push(p);
  }
  return { local, fresh };
}

function refuse(repo: Repo, b: { local: string[]; fresh: string[] }, verb: 'checkout' | 'merge'): Step | null {
  const next = verb === 'checkout' ? 'switch branches' : 'merge';
  const pad = '        ';
  if (b.local.length) return fail(repo, `error: Your local changes to the following files would be overwritten by ${verb}:`,
    ...b.local.map(p => line(pad + p, 'bad')), `Please commit your changes or stash them before you ${next}.`, 'Aborting');
  if (b.fresh.length) return fail(repo, `error: The following untracked working tree files would be overwritten by ${verb}:`,
    ...b.fresh.map(p => line(pad + p, 'bad')), `Please move or remove them before you ${next}.`, 'Aborting');
  return null;
}

/** Applies the difference between HEAD and `target`, carrying unrelated local changes along. */
function carry(repo: Repo, target: Files): Repo {
  const index = { ...repo.index }, work = { ...repo.work };
  for (const p of changedPaths(headFiles(repo), target)) {
    if (target[p] === undefined) { delete index[p]; delete work[p]; } else index[p] = work[p] = target[p];
  }
  return { ...repo, index, work };
}

function switchTo(repo: Repo, head: Repo['head']): Step {
  const id = head.type === 'branch' ? repo.branches[head.name] : head.id;
  const target = repo.commits[id].files;
  const stop = refuse(repo, blockers(repo, target), 'checkout');
  if (stop) return stop;
  const moved: Repo = { ...carry(repo, target), head, previous: headBranch(repo) ?? repo.previous };
  return done({ ...moved, reflog: log(moved, 'checkout', id) });
}

const busy = (repo: Repo, cmd: string) => repo.op
  ? fail(repo, repo.op.kind === 'merge' ? `fatal: cannot ${cmd} while merging` : `fatal: cannot ${cmd} while rebasing`,
    hint(repo.op.kind === 'merge' ? 'finish with "git commit", or back out with "git merge --abort"' : 'finish with "git rebase --continue", or back out with "git rebase --abort"'))
  : null;

function checkoutBranch(repo: Repo, name: string, cmd: 'switch' | 'checkout'): Step {
  const target = name === '-' ? repo.previous : name;
  if (!target) return fail(repo, 'fatal: no previous branch to switch to');
  if (headBranch(repo) === target && headId(repo)) return done(repo, line(`Already on '${target}'`));
  if (Object.hasOwn(repo.branches, target)) {
    const s = switchTo(repo, { type: 'branch', name: target });
    return s.ok ? done(s.repo, line(`Switched to branch '${target}'`)) : s;
  }
  const remote = repo.origin?.branches[target];
  if (remote) {
    const s = switchTo({ ...repo, branches: { ...repo.branches, [target]: remote } }, { type: 'branch', name: target });
    return s.ok ? done(s.repo, line(`branch '${target}' set up to track 'origin/${target}'.`), line(`Switched to a new branch '${target}'`)) : { ...s, repo };
  }
  const id = resolve(repo, target);
  if (id && cmd === 'checkout') {
    const s = switchTo(repo, { type: 'detached', id });
    return s.ok ? done(s.repo, line(`Note: switching to '${target}'.`), line("You are in 'detached HEAD' state: new commits here belong to no branch.", 'warn'),
      hint('keep them with "git switch -c <new-branch>"'), line(`HEAD is now at ${short(id)} ${subject(repo.commits[id])}`)) : s;
  }
  if (id) return fail(repo, `fatal: a branch is expected, got commit '${target}'`, hint('to look around at a commit, use "git switch --detach <commit>"'));
  return fail(repo, cmd === 'switch' ? `fatal: invalid reference: ${target}` : `error: pathspec '${target}' did not match any file(s) known to git`,
    hint(`to create it, use "git switch -c ${target}"`));
}

function createAndSwitch(repo: Repo, name: string | undefined, start: string | undefined, flag: string): Step {
  if (!name) return fail(repo, `error: option '${flag}' requires a branch name`);
  if (!validBranch(name)) return fail(repo, `fatal: '${name}' is not a valid branch name`);
  if (Object.hasOwn(repo.branches, name)) return fail(repo, `fatal: a branch named '${name}' already exists`);
  if (!headId(repo) && !start) return done({ ...repo, head: { type: 'branch', name } }, line(`Switched to a new branch '${name}'`));
  const id = start ? resolve(repo, start) : headId(repo);
  if (!id) return fail(repo, `fatal: '${start}' is not a commit`);
  const s = switchTo({ ...repo, branches: { ...repo.branches, [name]: id } }, { type: 'branch', name });
  return s.ok ? done(s.repo, line(`Switched to a new branch '${name}'`)) : { ...s, repo };
}

// ─── Commands ────────────────────────────────────────────────────

type Cmd = (repo: Repo, args: string[]) => Step;

/** Expands `.` and folder names against known paths. */
function match(paths: string[], spec: string): string[] {
  const s = spec.replace(/^\.\//, '').replace(/\/$/, '');
  if (s === '.' || s === '*' || s === '') return paths;
  return paths.filter(p => p === s || p.startsWith(s + '/'));
}

const add: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'add', args, ['-A', '--all', '-u']);
  if (bad) return bad;
  const all = flagsOf(args).length > 0;
  const specs = wordsOf(args);
  if (!all && !specs.length) return fail(repo, 'Nothing specified, nothing added.', hint("maybe you wanted to say 'git add .'?"));
  const known = [...new Set([...Object.keys(repo.work), ...Object.keys(repo.index), ...(repo.op?.conflicts ?? [])])];
  const picked = new Set<string>();
  for (const s of all && !specs.length ? ['.'] : specs) {
    const hits = match(known, s);
    if (!hits.length && s !== '.') return fail(repo, `fatal: pathspec '${s}' did not match any files`);
    hits.forEach(h => picked.add(h));
  }
  if (args.includes('-u')) for (const p of untracked(repo)) picked.delete(p);
  const index = { ...repo.index };
  for (const p of picked) if (repo.work[p] === undefined) delete index[p]; else index[p] = repo.work[p];
  const op = repo.op ? { ...repo.op, conflicts: repo.op.conflicts.filter(c => !picked.has(c)) } : null;
  const marked = [...picked].filter(p => isConflicted(repo, p) && hasMarkers(repo.work[p] ?? ''));
  return done({ ...repo, index, op }, ...marked.map(p => line(`warning: ${p} still contains conflict markers`, 'warn')));
};

function messageFrom(args: string[]): { messages: string[]; rest: string[]; missing: boolean } {
  const messages: string[] = [], rest: string[] = [];
  let missing = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-m' || a === '--message' || a === '-am') {
      if (a === '-am') rest.push('-a');
      if (args[i + 1] === undefined) missing = true; else messages.push(args[++i]);
    } else if (a.startsWith('--message=')) messages.push(a.slice(10));
    else rest.push(a);
  }
  return { messages, rest, missing };
}

const commit: Cmd = (repo, args) => {
  const { messages, rest, missing } = messageFrom(args);
  const bad = unknownFlag(repo, 'commit', rest, ['-a', '--all', '--amend', '--no-edit', '--allow-empty']);
  if (bad) return bad;
  if (missing) return fail(repo, "error: switch `m' requires a value");
  const stray = wordsOf(rest)[0];
  if (stray) return fail(repo, `error: pathspec '${stray}' did not match any file(s) known to git`, hint('put quotes around a message that contains spaces'));
  if (repo.op?.conflicts.length) return fail(repo, 'error: Committing is not possible because you have unmerged files.',
    hint("Fix them up in the work tree, and then use 'git add <file>'"), hint('as appropriate to mark resolution and make a commit.'), 'fatal: Exiting because of an unresolved conflict.');

  let r = repo;
  if (rest.includes('-a') || rest.includes('--all')) {
    const index = { ...repo.index };
    for (const p of Object.keys(index)) if (repo.work[p] === undefined) delete index[p]; else index[p] = repo.work[p];
    r = { ...repo, index };
  }
  const at = headId(r);
  const amend = rest.includes('--amend');
  let message = messages.join('\n\n').trim();
  if (messages.length && !message) return fail(repo, 'Aborting commit due to empty commit message.');

  if (amend) {
    if (!at) return fail(repo, 'fatal: You have nothing to amend.');
    if (r.op) return fail(repo, `fatal: You are in the middle of a ${r.op.kind} -- cannot amend.`);
    const old = r.commits[at];
    const a = addCommit(r, { parents: old.parents, message: message || old.message, files: r.index, from: at }, 'amend');
    return done(a.repo, ...commitLines(a.repo, a.commit));
  }
  if (!message && r.op?.kind === 'merge') message = mergeMessage(r, r.op.label);
  if (!message && r.op?.kind === 'rebase' && r.op.current) message = r.commits[r.op.current].message;
  if (!message) return fail(repo, 'error: this terminal has no commit message editor', hint('add a message: git commit -m "describe the change"'));
  if (r.op?.kind !== 'merge' && !changedPaths(headFiles(r), r.index).length && !rest.includes('--allow-empty'))
    return { ...fail(repo), out: statusOutput(repo) };

  const op = r.op;
  const parents = [...(at ? [at] : []), ...(op?.kind === 'merge' ? [op.theirs] : [])];
  const from = op?.kind === 'rebase' && op.current ? op.current : undefined;
  const a = addCommit(r, { parents, message, files: r.index, from }, op?.kind === 'merge' ? 'merge' : 'commit');
  const next: Repo = { ...a.repo, op: op?.kind === 'rebase' ? { ...op, current: '' } : null };
  return done(next, ...commitLines(next, a.commit));
};

const mergeMessage = (repo: Repo, label: string) => {
  const into = headBranch(repo);
  const what = label.startsWith('origin/') ? `remote-tracking branch '${label}'` : Object.hasOwn(repo.branches, label) ? `branch '${label}'` : `commit '${label}'`;
  return `Merge ${what}${into && into !== 'main' ? ` into ${into}` : ''}`;
};

const conflictLine = (c: { path: string; kind: string }, ours: string, theirs: string) =>
  c.kind === 'both-modified' ? line(`CONFLICT (content): Merge conflict in ${c.path}`, 'bad')
    : c.kind === 'both-added' ? line(`CONFLICT (add/add): Merge conflict in ${c.path}`, 'bad')
      : c.kind === 'deleted-by-us' ? line(`CONFLICT (modify/delete): ${c.path} deleted in ${ours} and modified in ${theirs}.`, 'bad')
        : line(`CONFLICT (modify/delete): ${c.path} deleted in ${theirs} and modified in ${ours}.`, 'bad');

const merge: Cmd = (repo, args) => {
  if (args.includes('--abort')) {
    if (repo.op?.kind !== 'merge') return fail(repo, 'fatal: There is no merge to abort (MERGE_HEAD missing).');
    return done(discard({ ...repo, op: null }));
  }
  if (args.includes('--continue')) return repo.op?.kind === 'merge' ? commit(repo, []) : fail(repo, 'fatal: There is no merge in progress (MERGE_HEAD missing).');
  const { messages, rest } = messageFrom(args);
  const bad = unknownFlag(repo, 'merge', rest, ['--no-ff', '--ff-only', '--no-edit', '--ff']);
  if (bad) return bad;
  if (repo.op) return fail(repo, repo.op.kind === 'merge' ? 'error: Merging is not possible because you have unmerged files.' : 'fatal: cannot merge while rebasing', hint('finish or abort the current operation first'));
  const names = wordsOf(rest);
  if (names.length !== 1) return fail(repo, names.length ? 'merge: this terminal merges one branch at a time' : 'fatal: No branch named to merge. Try: git merge <branch>');
  const name = names[0];
  const theirs = resolve(repo, name);
  if (!theirs) return fail(repo, `merge: ${name} - not something we can merge`);
  const ours = headId(repo);
  const target = repo.commits[theirs].files;
  if (!ours) return done({ ...moveHead(repo, theirs), index: target, work: { ...repo.work, ...target } });
  if (isAncestor(repo, theirs, ours)) return done(repo, line('Already up to date.'));

  if (isAncestor(repo, ours, theirs) && !rest.includes('--no-ff')) {
    const stop = refuse(repo, blockers(repo, target), 'merge');
    if (stop) return stop;
    const before = headFiles(repo);
    const moved = moveHead(carry(repo, target), theirs);
    return done({ ...moved, reflog: log(moved, 'merge', theirs) }, line(`Updating ${short(ours)}..${short(theirs)}`), line('Fast-forward', 'good'), ...stat(before, target));
  }
  if (rest.includes('--ff-only')) return fail(repo, 'fatal: Not possible to fast-forward, aborting.');

  const base = mergeBase(repo, ours, theirs);
  if (!base) return fail(repo, 'fatal: refusing to merge unrelated histories');
  const oursFiles = headFiles(repo);
  const stagedPaths = changedPaths(oursFiles, repo.index);
  const m = mergeTrees(repo.commits[base].files, oursFiles, target, 'HEAD', name);
  const touched = blockers(repo, m.files);
  const stop = refuse(repo, { local: [...new Set([...stagedPaths, ...touched.local])].sort(), fresh: touched.fresh }, 'merge');
  if (stop) return stop;

  const both = changedPaths(repo.commits[base].files, oursFiles).filter(p => changedPaths(repo.commits[base].files, target).includes(p) && oursFiles[p] !== target[p] && oursFiles[p] !== undefined && target[p] !== undefined);
  const auto = both.map(p => line(`Auto-merging ${p}`));
  const merged = carry(repo, m.files);
  if (m.conflicts.length) {
    const index = { ...merged.index };
    for (const c of m.conflicts) if (oursFiles[c.path] === undefined) delete index[c.path]; else index[c.path] = oursFiles[c.path];
    return {
      ok: true,
      repo: { ...merged, index, op: { kind: 'merge', theirs, label: name, conflicts: m.conflicts.map(c => c.path) } },
      out: [...auto, ...m.conflicts.map(c => conflictLine(c, 'HEAD', name)), line('Automatic merge failed; fix conflicts and then commit the result.', 'warn')],
    };
  }
  const a = addCommit(merged, { parents: [ours, theirs], message: messages.join('\n\n') || mergeMessage(repo, name), files: m.files }, 'merge');
  return done(a.repo, ...auto, line("Merge made by the 'ort' strategy.", 'good'), ...stat(oursFiles, m.files));
};

/** Resets files to HEAD, keeping untracked ones. */
function discard(repo: Repo): Repo {
  const files = headFiles(repo);
  const work = { ...repo.work };
  for (const p of Object.keys(work)) if (repo.index[p] !== undefined) delete work[p];
  return { ...repo, index: files, work: { ...work, ...files } };
}

function replay(repo: Repo, op: RebaseOp, out: Line[]): Step {
  let r = repo;
  const todo = [...op.todo];
  while (todo.length) {
    const id = todo.shift()!;
    const c = r.commits[id];
    const parent = c.parents[0] ? r.commits[c.parents[0]].files : {};
    const ours = headFiles(r);
    const label = `${short(id)} (${subject(c)})`;
    const m = mergeTrees(parent, ours, c.files, 'HEAD', label);
    if (m.conflicts.length) {
      const next = carry(r, m.files);
      const index = { ...next.index };
      for (const k of m.conflicts) if (ours[k.path] === undefined) delete index[k.path]; else index[k.path] = ours[k.path];
      return {
        ok: true,
        repo: { ...next, index, op: { ...op, current: id, todo, conflicts: m.conflicts.map(k => k.path) } },
        out: [...out, ...m.conflicts.flatMap(k => [line(`Auto-merging ${k.path}`), conflictLine(k, 'HEAD', label)]),
          line(`error: could not apply ${short(id)}... ${subject(c)}`, 'warn'),
          hint('Resolve all conflicts, mark them with "git add <file>",'), hint('then run "git rebase --continue".'),
          hint('To go back to where you started, run "git rebase --abort".')],
      };
    }
    if (!changedPaths(ours, m.files).length) {
      const wasEmpty = !changedPaths(parent, c.files).length;
      if (!wasEmpty) {
        out.push(line(`dropping ${short(id)} ${subject(c)} -- patch contents already upstream`, 'dim'));
        continue;
      }
    }
    r = addCommit(carry(r, m.files), { parents: [headId(r)!], message: c.message, files: m.files, from: id }, 'rebase').repo;
  }
  const tip = headId(r)!;
  const landed: Repo = {
    ...r, op: null,
    ...(op.branch ? { branches: { ...r.branches, [op.branch]: tip }, head: { type: 'branch' as const, name: op.branch } } : {}),
  };
  return done({ ...landed, reflog: log(landed, 'rebase', tip) }, ...out, line(`Successfully rebased and updated ${op.branch ? `refs/heads/${op.branch}` : 'detached HEAD'}.`, 'good'));
}

const rebase: Cmd = (repo, args) => {
  const op = repo.op?.kind === 'rebase' ? repo.op : null;
  const control = ['--continue', '--abort', '--skip'].find(f => args.includes(f));
  if (control) {
    if (!op) return fail(repo, 'fatal: No rebase in progress?');
    if (control === '--abort') {
      const back = discard({ ...repo, op: null });
      const s = switchTo(op.branch ? { ...back, branches: { ...back.branches, [op.branch]: op.origHead } } : back,
        op.branch ? { type: 'branch', name: op.branch } : { type: 'detached', id: op.origHead });
      return done({ ...s.repo, previous: repo.previous });
    }
    if (control === '--skip') return replay(discard({ ...repo, op: null }), op, []);
    if (op.conflicts.length) return fail(repo, ...op.conflicts.map(p => `${p}: needs merge`), 'You must edit all merge conflicts and then', 'mark them as resolved using git add');
    let r: Repo = repo;
    const out: Line[] = [];
    if (op.current && changedPaths(headFiles(r), r.index).length) {
      const c = commit(r, []);
      if (!c.ok) return c;
      r = c.repo; out.push(...c.out);
    }
    if (changedPaths(r.index, r.work).some(p => r.index[p] !== undefined)) return fail(repo, 'error: you have unstaged changes', hint('stage them with "git add <file>" first'));
    return replay({ ...r, op: null }, op, out);
  }
  if (args.some(a => a === '-i' || a === '--interactive')) return fail(repo, "Interactive rebase is real, but this terminal can't open its editor yet.");
  const bad = unknownFlag(repo, 'rebase', args, []);
  if (bad) return bad;
  if (repo.op) return fail(repo, `fatal: a ${repo.op.kind} is already in progress`, hint('finish or abort it first'));
  const names = wordsOf(args);
  if (!names.length) return fail(repo, 'fatal: tell rebase which branch to move onto. Try: git rebase main');
  if (names[1]) {
    const s = checkoutBranch(repo, names[1], 'switch');
    return s.ok ? rebase(s.repo, [names[0]]) : s;
  }
  const onto = resolve(repo, names[0]);
  if (!onto) return fail(repo, `fatal: invalid upstream '${names[0]}'`);
  const at = headId(repo);
  if (!at) return fail(repo, 'fatal: your current branch has no commits yet');
  if (hasTrackedChanges(repo)) return fail(repo, changedPaths(repo.index, repo.work).some(p => repo.index[p] !== undefined)
    ? 'error: cannot rebase: You have unstaged changes.' : 'error: cannot rebase: Your index contains uncommitted changes.', 'error: Please commit or stash them.');

  const upstream = reachable(repo, onto);
  const mine = history(repo, at).filter(c => !upstream.has(c.id)).reverse();
  const branch = headBranch(repo) ?? '';
  if (upstream.size && isAncestor(repo, onto, at) && mine.every(c => c.parents.length < 2)) return done(repo, line(branch ? `Current branch ${branch} is up to date.` : 'HEAD is up to date.'));
  if (!mergeBase(repo, onto, at) && !mine.length) return fail(repo, 'fatal: no common history');

  const stop = refuse(repo, { local: [], fresh: blockers(repo, repo.commits[onto].files).fresh }, 'checkout');
  if (stop) return stop;
  const start: Repo = { ...carry(repo, repo.commits[onto].files), head: { type: 'detached', id: onto } };
  return replay(start, { kind: 'rebase', onto, branch, origHead: at, current: '', todo: mine.filter(c => c.parents.length < 2).map(c => c.id), conflicts: [] }, []);
};

const branchCmd: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'branch', args, ['-a', '--all', '--list', '-l', '-d', '-D', '--delete', '-m', '-M', '--show-current', '-v', '-r']);
  if (bad) return bad;
  const names = wordsOf(args), has = (...f: string[]) => f.some(x => args.includes(x));
  const here = headBranch(repo);
  if (has('--show-current')) return done(repo, ...(here ? [line(here)] : []));
  if (has('-d', '-D', '--delete')) {
    if (!names.length) return fail(repo, 'fatal: branch name required');
    let r = repo;
    const out: Line[] = [];
    for (const n of names) {
      if (!Object.hasOwn(r.branches, n)) return fail(repo, `error: branch '${n}' not found`);
      if (n === here || (r.op?.kind === 'rebase' && r.op.branch === n)) return fail(repo, `error: cannot delete branch '${n}' used by worktree`, hint('switch to another branch first'));
      if (!has('-D') && !isAncestor(r, r.branches[n], headId(r)!)) return fail(repo, `error: the branch '${n}' is not fully merged`, hint(`to throw its commits away anyway, run 'git branch -D ${n}'`));
      const { [n]: gone, ...branches } = r.branches;
      r = { ...r, branches };
      out.push(line(`Deleted branch ${n} (was ${short(gone)}).`));
    }
    return done(r, ...out);
  }
  if (has('-m', '-M')) {
    const [from, to] = names.length > 1 ? names : [here, names[0]];
    if (!from || !to) return fail(repo, 'fatal: branch name required');
    if (!validBranch(to)) return fail(repo, `fatal: '${to}' is not a valid branch name`);
    if (Object.hasOwn(repo.branches, to) && from !== to) return fail(repo, `fatal: a branch named '${to}' already exists`);
    const head: Repo['head'] = from === here ? { type: 'branch', name: to } : repo.head;
    if (!Object.hasOwn(repo.branches, from)) return from === here ? done({ ...repo, head }) : fail(repo, `error: branch '${from}' not found`);
    return done({ ...repo, head, branches: Object.fromEntries(Object.entries(repo.branches).map(([k, v]) => [k === from ? to : k, v])) });
  }
  if (!names.length || has('--list', '-l')) {
    const local = Object.keys(repo.branches).sort();
    const tip = (id: string) => (has('-v') ? ` ${short(id)} ${subject(repo.commits[id])}` : '');
    return done(repo,
      ...(repo.head.type === 'detached' ? [line(`* (HEAD detached at ${short(repo.head.id)})`, 'good')] : []),
      ...(has('-r') ? [] : local.map(b => line(`${b === here ? '*' : ' '} ${b}${tip(repo.branches[b])}`, b === here ? 'good' : 'plain'))),
      ...(has('-a', '--all', '-r') ? Object.keys(repo.origin?.branches ?? {}).map(b => line(`  remotes/origin/${b}`, 'bad')) : []));
  }
  const [name, start] = names;
  if (!validBranch(name)) return fail(repo, `fatal: '${name}' is not a valid branch name`);
  if (Object.hasOwn(repo.branches, name)) return fail(repo, `fatal: a branch named '${name}' already exists`);
  const id = start ? resolve(repo, start) : headId(repo);
  if (!id) return fail(repo, `fatal: not a valid object name: '${start ?? here}'`, ...(start ? [] : [hint('a branch needs a commit to point at: make your first commit')]));
  return done({ ...repo, branches: { ...repo.branches, [name]: id } });
};

const switchCmd: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'switch', args, ['-c', '--create', '--detach', '-d']);
  if (bad) return bad;
  const stop = busy(repo, 'switch branch');
  if (stop) return stop;
  const names = wordsOf(args);
  if (args.includes('-c') || args.includes('--create')) return createAndSwitch(repo, names[0], names[1], '-c');
  if (!names.length) return fail(repo, 'fatal: missing branch or commit argument');
  return checkoutBranch(repo, names[0], args.includes('--detach') || args.includes('-d') ? 'checkout' : 'switch');
};

const checkout: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'checkout', args, ['-b', '--ours', '--theirs']);
  if (bad) return bad;
  const names = wordsOf(args);
  if (args.includes('-b')) return busy(repo, 'switch branch') ?? createAndSwitch(repo, names[0], names[1], '-b');
  if (!names.length) return fail(repo, 'fatal: tell checkout which branch or file you want');
  const side = args.includes('--ours') ? 'ours' : args.includes('--theirs') ? 'theirs' : null;
  if (side) {
    const theirs = repo.op?.kind === 'merge' ? repo.op.theirs : repo.op?.current;
    const work = { ...repo.work };
    for (const p of names) {
      if (!isConflicted(repo, p) || !theirs) return fail(repo, `error: path '${p}' is not in conflict`);
      const text = side === 'ours' ? headFiles(repo)[p] : repo.commits[theirs].files[p];
      if (text === undefined) return fail(repo, `error: path '${p}' does not have ${side === 'ours' ? 'our' : 'their'} version`);
      work[p] = text;
    }
    return done({ ...repo, work }, line(`Updated ${names.length} path${names.length > 1 ? 's' : ''} from the index`));
  }
  const isRef = names[0] === '-' || names[0] === headBranch(repo) || !!resolve(repo, names[0]) || !!repo.origin?.branches[names[0]];
  if (args.includes('--') || (!isRef && match(Object.keys(repo.index), names[0]).length)) return restore(repo, names);
  return busy(repo, 'switch branch') ?? checkoutBranch(repo, names[0], 'checkout');
};

const restore: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'restore', args, ['--staged', '-S', '--worktree', '-W']);
  if (bad) return bad;
  const specs = wordsOf(args);
  if (!specs.length) return fail(repo, 'fatal: you must specify path(s) to restore');
  const staged = args.includes('--staged') || args.includes('-S');
  const both = staged && (args.includes('--worktree') || args.includes('-W'));
  const head = headFiles(repo);
  const known = [...new Set([...Object.keys(repo.index), ...(staged ? Object.keys(head) : [])])];
  const index = { ...repo.index }, work = { ...repo.work };
  for (const s of specs) {
    const hits = match(known, s);
    if (!hits.length) return fail(repo, `error: pathspec '${s}' did not match any file(s) known to git`);
    for (const p of hits) {
      if (!staged && isConflicted(repo, p)) return fail(repo, `error: path '${p}' is unmerged`);
      if (staged) { if (head[p] === undefined) delete index[p]; else index[p] = head[p]; }
      if (!staged || both) { if (index[p] === undefined) delete work[p]; else work[p] = index[p]; }
    }
  }
  return done({ ...repo, index, work });
};

const reset: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'reset', args, ['--soft', '--mixed', '--hard']);
  if (bad) return bad;
  const mode = flagsOf(args)[0] ?? '--mixed';
  const names = wordsOf(args);
  const at = headId(repo);
  const known = [...Object.keys(repo.index), ...Object.keys(headFiles(repo))];
  if (names.length && (args.includes('--') || !resolve(repo, names[0])) && names.every(n => match(known, n).length)) {
    const s = restore(repo, ['--staged', ...names]);
    return s.ok ? done(s.repo, ...changedAfterReset(s.repo)) : s;
  }
  const id = names[0] ? resolve(repo, names[0]) : at;
  if (names[0] && !id) return fail(repo, `fatal: ambiguous argument '${names[0]}': unknown revision or path not in the working tree.`);
  if (!id) return done({ ...repo, index: {} });
  if (repo.op && mode === '--soft') return fail(repo, 'fatal: Cannot do a soft reset in the middle of a merge.');
  const target = repo.commits[id].files;
  const op = repo.op?.kind === 'rebase' ? { ...repo.op, conflicts: [] } : null;
  let r = moveHead({ ...repo, op }, id);
  if (mode !== '--soft') r = { ...r, index: target };
  if (mode === '--hard') {
    const work = { ...repo.work };
    for (const p of [...Object.keys(repo.index), ...repo.op?.conflicts ?? []]) delete work[p];
    r = { ...r, work: { ...work, ...target } };
  }
  r = { ...r, reflog: log(r, 'reset', id) };
  return done(r, ...(mode === '--hard' ? [line(`HEAD is now at ${short(id)} ${subject(repo.commits[id])}`)] : mode === '--mixed' ? changedAfterReset(r) : []));
};

const changedAfterReset = (r: Repo): Line[] => {
  const p = changedPaths(r.index, r.work).filter(x => r.index[x] !== undefined);
  return p.length ? [line('Unstaged changes after reset:'), ...p.map(x => line(`${r.work[x] === undefined ? 'D' : 'M'}       ${x}`))] : [];
};

const rm: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'rm', args, ['--cached', '-r', '-f']);
  if (bad) return bad;
  const specs = wordsOf(args);
  if (!specs.length) return fail(repo, 'fatal: No pathspec was given. Which files should I remove?');
  const index = { ...repo.index }, work = { ...repo.work }, out: Line[] = [];
  for (const s of specs) {
    const hits = match(Object.keys(repo.index), s);
    if (!hits.length) return fail(repo, `fatal: pathspec '${s}' did not match any files`);
    for (const p of hits) {
      if (!args.includes('--cached') && !args.includes('-f') && (repo.index[p] !== headFiles(repo)[p] || repo.work[p] !== repo.index[p]))
        return fail(repo, `error: the following file has changes staged in the index: ${p}`, hint('use --cached to keep the file, or -f to force removal'));
      delete index[p];
      if (!args.includes('--cached')) delete work[p];
      out.push(line(`rm '${p}'`));
    }
  }
  return done({ ...repo, index, work }, ...out);
};

const status: Cmd = (repo, args) =>
  unknownFlag(repo, 'status', args, ['-s', '--short', '-b']) ?? done(repo, ...statusOutput(repo, args.includes('-s') || args.includes('--short')));

const diff: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'diff', args, ['--staged', '--cached']);
  if (bad) return bad;
  const names = wordsOf(args).flatMap(n => n.split('..').filter(Boolean));
  const refs = names.filter(n => resolve(repo, n)), paths = names.filter(n => !resolve(repo, n));
  const known = [...Object.keys(repo.work), ...Object.keys(repo.index), ...Object.keys(headFiles(repo))];
  const missing = paths.find(p => !match(known, p).length);
  if (missing) return fail(repo, `fatal: ambiguous argument '${missing}': unknown revision or path not in the working tree.`);
  const only = paths.length ? paths.flatMap(p => match(known, p)) : undefined;
  const tracked = Object.fromEntries(Object.entries(repo.work).filter(([p]) => repo.index[p] !== undefined || isConflicted(repo, p)));
  const files = (ref: string) => repo.commits[resolve(repo, ref)!].files;
  const staged = args.includes('--staged') || args.includes('--cached');
  const [a, b] = refs.length > 1 ? [files(refs[0]), files(refs[1])] : refs.length ? [files(refs[0]), staged ? repo.index : tracked]
    : staged ? [headFiles(repo), repo.index] : [repo.index, tracked];
  return done(repo, ...diffOutput(a, b, only));
};

const logCmd: Cmd = (repo, args) => {
  let max = Infinity;
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const m = args[i].match(/^-(?:n)?(\d+)$/);
    if (m) max = Number(m[1]);
    else if (args[i] === '-n') max = Number(args[++i]) || Infinity;
    else rest.push(args[i]);
  }
  const bad = unknownFlag(repo, 'log', rest, ['--oneline', '--graph', '--all', '--decorate']);
  if (bad) return bad;
  const ref = wordsOf(rest)[0];
  const from = ref ? resolve(repo, ref) : headId(repo);
  if (ref && !from) return fail(repo, `fatal: ambiguous argument '${ref}': unknown revision or path not in the working tree.`);
  if (!from) return fail(repo, `fatal: your current branch '${headBranch(repo)}' does not have any commits yet`);
  return done(repo, ...logOutput(repo, { oneline: rest.includes('--oneline'), graph: rest.includes('--graph'), all: rest.includes('--all'), max, from }));
};

const show: Cmd = (repo, args) => {
  const id = resolve(repo, wordsOf(args)[0] ?? 'HEAD');
  if (!id) return fail(repo, `fatal: bad revision '${args[0] ?? 'HEAD'}'`);
  const c = repo.commits[id];
  return done(repo, ...logOutput(repo, { oneline: false, graph: false, all: false, max: 1, from: id }), ...diffOutput(c.parents[0] ? repo.commits[c.parents[0]].files : {}, c.files));
};

const config: Cmd = (repo, args) => {
  const words = args.filter(a => !['--global', '--local', '--get', '--list', '-l', 'set', 'get'].includes(a));
  if (args.includes('--list') || args.includes('-l')) return done(repo, ...Object.entries(repo.config).map(([k, v]) => line(`${k}=${v}`)));
  const [key, value] = words;
  if (!key) return fail(repo, 'usage: git config [--global] <name> <value>');
  if (!key.includes('.')) return fail(repo, `error: key does not contain a section: ${key}`);
  if (value === undefined) return repo.config[key] === undefined ? fail(repo) : done(repo, line(repo.config[key]));
  return done({ ...repo, config: { ...repo.config, [key]: value } });
};

const remote: Cmd = (repo, args) => {
  const [verb, name, url] = wordsOf(args);
  if (!verb) return done(repo, ...(repo.origin ? (args.includes('-v') ? [line(`origin  ${repo.origin.url} (fetch)`), line(`origin  ${repo.origin.url} (push)`)] : [line('origin')]) : []));
  if (verb === 'add') {
    if (name && name !== 'origin') return fail(repo, "this terminal supports one remote, named 'origin'");
    if (!name || !url) return fail(repo, 'usage: git remote add origin <url>');
    if (repo.origin) return fail(repo, 'error: remote origin already exists.');
    return done({ ...repo, origin: { url, branches: {} } });
  }
  if ((verb === 'remove' || verb === 'rm') && name) return repo.origin && name === 'origin' ? done({ ...repo, origin: null }) : fail(repo, `error: No such remote: '${name}'`);
  return fail(repo, `error: unknown subcommand: ${verb}`);
};

const push: Cmd = (repo, args) => {
  const bad = unknownFlag(repo, 'push', args, ['-u', '--set-upstream', '-f', '--force', '--force-with-lease']);
  if (bad) return bad;
  if (!repo.origin) return fail(repo, 'fatal: No configured push destination.', hint('connect one with "git remote add origin <url>"'));
  const [name, ref] = wordsOf(args);
  if (name && name !== 'origin') return fail(repo, `fatal: '${name}' does not appear to be a git repository`);
  const branch = ref ?? headBranch(repo);
  const id = branch ? repo.branches[branch] : undefined;
  if (!branch || !id) return fail(repo, `error: src refspec ${branch ?? 'HEAD'} does not match any`);
  const old = repo.origin.branches[branch];
  if (!old && !name && !args.includes('-u')) return fail(repo, `fatal: The current branch ${branch} has no upstream branch.`, hint(`to push it, use: git push --set-upstream origin ${branch}`));
  if (old === id) return done(repo, line('Everything up-to-date'));
  const force = args.some(a => a === '-f' || a.startsWith('--force'));
  const ff = !old || isAncestor(repo, old, id);
  if (!ff && !force) return fail(repo, `To ${repo.origin.url}`, ` ! [rejected]        ${branch} -> ${branch} (non-fast-forward)`, `error: failed to push some refs to '${repo.origin.url}'`,
    hint('the remote has commits your branch no longer contains'), hint('after a rebase, "git push --force-with-lease" replaces them'));
  const r: Repo = { ...repo, origin: { ...repo.origin, branches: { ...repo.origin.branches, [branch]: id } } };
  return done(r, line(`To ${repo.origin.url}`), line(!old ? ` * [new branch]      ${branch} -> ${branch}` : ` ${ff ? ' ' : '+'} ${short(old)}${ff ? '..' : '...'}${short(id)}  ${branch} -> ${branch}${ff ? '' : ' (forced update)'}`, ff ? 'good' : 'warn'));
};

const pull: Cmd = repo => {
  const b = headBranch(repo);
  if (!b || !repo.origin?.branches[b]) return fail(repo, 'There is no tracking information for the current branch.');
  return merge(repo, [`origin/${b}`]);
};

const GIT: Record<string, Cmd> = {
  add, commit, merge, rebase, branch: branchCmd, switch: switchCmd, checkout, restore, reset, rm, status, diff,
  log: logCmd, show, config, remote, push, pull,
  fetch: repo => (repo.origin ? done(repo) : fail(repo, 'fatal: No remote repository specified.')),
};

const REAL_BUT_MISSING = ['stash', 'tag', 'cherry-pick', 'revert', 'reflog', 'bisect', 'blame', 'mv', 'clean', 'worktree', 'submodule', 'grep', 'gc', 'fsck'];

export const HELP: [string, string][] = [
  ['git init', 'start a repository here'],
  ['git clone <url>', 'copy a repository'],
  ['git status', 'see what changed'],
  ['git add <file>', 'stage a file'],
  ['git restore [--staged] <file>', 'undo a change, or unstage it'],
  ['git diff [--staged]', 'see changes line by line'],
  ['git commit -m "message"', 'save a snapshot'],
  ['git log --oneline --graph', 'see history'],
  ['git branch / git switch [-c] <name>', 'list, create and change branches'],
  ['git merge <branch>', 'join a branch into this one'],
  ['git rebase <branch>', 'replay this branch on another'],
  ['git reset [--hard] <commit>', 'move this branch'],
  ['git push', 'send commits to origin'],
  ['ls, cat, cd, touch, rm, echo "text" > file', 'work with files'],
  ['edit <file>', 'open a file in the editor'],
  ['clear', 'clear the screen'],
];

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// ─── World-level commands ────────────────────────────────────────

const good = (world: World, ...out: Line[]): Result => ({ world, out, ok: true });
const no = (world: World, ...out: (string | Line)[]): Result => ({ world, ok: false, out: out.map(o => (typeof o === 'string' ? line(o, 'bad') : o)) });

function folderPath(cwd: string, to: string): string {
  if (to === '~' || to === '') return '~';
  let parts = to.startsWith('~/') ? ['~'] : cwd.split('/');
  for (const p of to.replace(/^~\//, '').split('/')) {
    if (p === '..') parts = parts.length > 1 ? parts.slice(0, -1) : parts;
    else if (p && p !== '.') parts.push(p);
  }
  return parts.join('/');
}

const subfolders = (w: World) => Object.keys(w.folders).filter(f => f.startsWith(w.cwd + '/') && !f.slice(w.cwd.length + 1).includes('/')).map(f => f.slice(w.cwd.length + 1)).sort();

function init(w: World, args: string[]): Result {
  const words = args.filter((a, i) => !a.startsWith('-') && args[i - 1] !== '-b');
  const path = words[0] ? folderPath(w.cwd, words[0]) : w.cwd;
  const folder = w.folders[path] ?? { files: {}, repo: null };
  if (folder.repo) return good(w, line(`Reinitialized existing Git repository in ${path}/.git/`));
  const repo = emptyRepo(folder.files);
  const b = args.indexOf('-b');
  if (b >= 0 && args[b + 1] && validBranch(args[b + 1])) repo.head = { type: 'branch', name: args[b + 1] };
  return good({ ...w, folders: { ...w.folders, [path]: { files: {}, repo } } }, line(`Initialized empty Git repository in ${path}/.git/`, 'good'));
}

function clone(w: World, args: string[]): Result {
  const [url, dir] = wordsOf(args);
  if (!url) return no(w, 'fatal: You must specify a repository to clone.');
  if (!/[/:]/.test(url)) return no(w, `fatal: repository '${url}' does not exist`, hint('a repository address looks like https://github.com/gitworld/starter.git'));
  const name = dir ?? url.replace(/\/+$/, '').split(/[/:]/).pop()!.replace(/\.git$/, '');
  if (!name) return no(w, `fatal: repository '${url}' does not exist`);
  const path = folderPath(w.cwd, name);
  if (w.folders[path]) return no(w, `fatal: destination path '${name}' already exists and is not an empty directory.`);
  let repo = emptyRepo();
  let files: Files = {};
  for (const [message, change] of [
    ['Initial commit', { 'README.md': `# ${name}\n` }],
    ['Add the map', { 'map.txt': 'north: mountains\nsouth: temple\n' }],
    ['Add a hero', { 'hero.js': "export const hero = 'traveler';\n" }],
  ] as [string, Files][]) {
    files = { ...files, ...change };
    repo = addCommit(repo, { parents: headId(repo) ? [headId(repo)!] : [], message, files }, 'clone').repo;
  }
  repo = { ...repo, index: files, work: files, origin: { url, branches: { main: headId(repo)! } } };
  return good({ ...w, folders: { ...w.folders, [path]: { files: {}, repo } } },
    line(`Cloning into '${name}'...`), line('remote: Counting objects: 9, done.', 'dim'), line('Receiving objects: 100% (9/9), done.', 'good'));
}

function git(w: World, args: string[]): Result {
  const [cmd, ...rest] = args;
  if (!cmd || cmd === 'help' || cmd === '--help') return good(w, ...HELP.map(([c, d]) => line(`${c.padEnd(44)}${d}`, 'hint')));
  if (cmd === '--version' || cmd === 'version') return good(w, line('git version 2.43.0 (GitWorld simulator)'));
  if (cmd === 'init') return init(w, rest);
  if (cmd === 'clone') return clone(w, rest);
  const run = Object.hasOwn(GIT, cmd) ? GIT[cmd] : null;
  if (!run) {
    if (REAL_BUT_MISSING.includes(cmd)) return no(w, `'git ${cmd}' is a real Git command, but this terminal doesn't support it yet.`);
    const near = [...Object.keys(GIT), 'init', 'clone'].map(k => [distance(cmd, k), k] as const).sort((a, b) => a[0] - b[0])[0];
    return no(w, `git: '${cmd}' is not a git command. See 'git help'.`, ...(near[0] <= 2 ? [hint(`did you mean "git ${near[1]}"?`)] : []));
  }
  const repo = currentRepo(w);
  if (!repo) {
    if (cmd === 'config') return good(w);
    return no(w, 'fatal: not a git repository (or any of the parent directories): .git', hint(w.folders[w.cwd] && Object.keys(w.folders).some(f => f.startsWith(w.cwd + '/')) ? 'go into a folder with "cd <name>", or start a repository with "git init"' : 'start one here with "git init"'));
  }
  const s = run(repo, rest);
  return { world: s.ok ? setRepo(w, s.repo) : w, out: s.out, ok: s.ok };
}

function runCommand(w: World, { args, redirect }: Command): Result {
  const [cmd, ...rest] = args;
  const files = currentFiles(w);
  if (redirect && cmd !== 'echo') return no(w, "this terminal can only send 'echo' output to a file");
  switch (cmd) {
    case 'git': return git(w, rest);
    case 'help': return git(w, []);
    case 'clear': return { ...good(w), clear: true };
    case 'pwd': return good(w, line(w.cwd));
    case 'ls': {
      const names = [...new Set(Object.keys(files).map(f => f.split('/')[0] + (f.includes('/') ? '/' : '')))]
        .filter(f => !f.startsWith('.') || rest.some(a => /^-\w*a/.test(a)));
      const dirs = subfolders(w).map(d => d + '/');
      if (currentRepo(w) && rest.some(a => /^-\w*a/.test(a))) dirs.unshift('.git/');
      return good(w, ...(names.length + dirs.length ? [line([...dirs, ...names.sort()].join('  '))] : []));
    }
    case 'cd': {
      const to = folderPath(w.cwd, rest[0] ?? '~');
      return w.folders[to] ? good({ ...w, cwd: to }) : no(w, `cd: no such folder: ${rest[0]}`);
    }
    case 'cat': {
      if (!rest[0]) return no(w, 'cat: which file?');
      const missing = rest.find(p => files[p] === undefined);
      if (missing) return no(w, `cat: ${missing}: No such file`);
      return good(w, ...rest.flatMap(p => files[p].replace(/\n$/, '').split('\n').map(t => line(t))));
    }
    case 'touch':
      if (!rest[0]) return no(w, 'touch: which file?');
      return good(writeFiles(w, { ...files, ...Object.fromEntries(rest.filter(p => files[p] === undefined).map(p => [p, ''])) }));
    case 'rm': {
      const paths = wordsOf(rest);
      const missing = paths.find(p => files[p] === undefined);
      if (!paths.length || missing) return no(w, missing ? `rm: ${missing}: No such file` : 'rm: which file?');
      return good(writeFiles(w, Object.fromEntries(Object.entries(files).filter(([p]) => !paths.includes(p)))));
    }
    case 'echo': {
      const text = rest.join(' ');
      if (!redirect) return good(w, line(text));
      if (/^\/|^~|(^|\/)\.\.?(\/|$)|^\.git(\/|$)/.test(redirect.path)) return no(w, `can't write to ${redirect.path}`);
      return good(writeFile(w, redirect.path, (redirect.append ? files[redirect.path] ?? '' : '') + text + '\n'));
    }
    case 'edit': case 'nano': case 'vim': case 'vi': case 'code':
      if (!rest[0]) return no(w, `${cmd}: which file?`);
      if (files[rest[0]] === undefined) return no(w, `${cmd}: ${rest[0]}: No such file`, hint(`create it with "touch ${rest[0]}"`));
      return { ...good(w), edit: rest[0] };
    default:
      return no(w, `${cmd}: command not found`, hint(Object.hasOwn(GIT, cmd) || cmd === 'init' || cmd === 'clone' ? `Git commands start with "git": try "git ${args.join(' ')}"` : 'type "help" to see what works here'));
  }
}

/** Runs one line of input. Never mutates `world`. */
export function exec(world: World, input: string): Result {
  const parsed = parseLine(straightenQuotes(input));
  if (!parsed.ok) return no(world, parsed.error);
  let result: Result = good(world);
  for (const c of parsed.commands) {
    if (!c.args.length) return no(result.world, 'nothing to run');
    const r = runCommand(result.world, c);
    result = { ...r, out: [...result.out, ...r.out], clear: result.clear || r.clear };
    if (!r.ok) break;
  }
  return result;
}
