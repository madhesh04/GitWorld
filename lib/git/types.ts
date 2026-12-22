/** File path to file content. Content is stored with its trailing newline. */
export type Files = Record<string, string>;

export interface Commit {
  id: string;
  parents: string[];
  message: string;
  files: Files;
  /** Creation order across the repository. Drives log order and graph columns. */
  seq: number;
  /** The commit this one replaced (amend, rebase). */
  from?: string;
}

export type Head =
  | { type: 'branch'; name: string }
  | { type: 'detached'; id: string };

export interface MergeOp {
  kind: 'merge';
  theirs: string;
  label: string;
  message?: string;
  conflicts: string[];
}

export interface RebaseOp {
  kind: 'rebase';
  onto: string;
  branch: string;
  origHead: string;
  current: string;
  /** What is being done with `current`. */
  action: PickAction;
  message?: string;
  todo: Pick[];
  conflicts: string[];
}

export type PickAction = 'pick' | 'reword' | 'squash' | 'fixup' | 'drop';
export interface Pick { action: PickAction; id: string; message?: string }

/** One commit being copied (cherry-pick) or undone (revert), stopped on a conflict. */
export interface PickOp {
  kind: 'cherry-pick' | 'revert';
  current: string;
  message: string;
  conflicts: string[];
}

/** A stash that conflicted while being applied. */
export interface StashOp { kind: 'stash'; entry: StashEntry; conflicts: string[] }

export type Op = MergeOp | RebaseOp | PickOp | StashOp;

export interface StashEntry { id: string; label: string; base: Files; index: Files; work: Files; untracked: Files }

export interface ReflogEntry {
  /** Branch that was checked out, or null when detached. */
  branch: string | null;
  action: 'commit' | 'amend' | 'merge' | 'rebase' | 'reset' | 'checkout' | 'clone' | 'cherry-pick' | 'revert' | 'pull';
  id: string;
  note?: string;
}

export interface Pull { n: number; branch: string; title: string; merged: boolean }

export interface Remote {
  url: string;
  /** Remote-tracking branches: what this repository last saw. */
  branches: Record<string, string>;
  /** Where the branches really are on the server. */
  server: Record<string, string>;
  /** Commits on the server that have not been fetched yet. */
  hidden: Record<string, Commit>;
  pulls: Pull[];
}

export interface Repo {
  commits: Record<string, Commit>;
  branches: Record<string, string>;
  head: Head;
  index: Files;
  work: Files;
  op: Op | null;
  stash: StashEntry[];
  tags: Record<string, string>;
  config: Record<string, string>;
  origin: Remote | null;
  reflog: ReflogEntry[];
  /** Branch checked out before this one, for `git switch -`. */
  previous?: string;
  seq: number;
}

/** A plain folder has files but no repository. */
export interface Folder {
  files: Files;
  repo: Repo | null;
}

export interface World {
  cwd: string;
  folders: Record<string, Folder>;
}

export type Tone = 'plain' | 'dim' | 'good' | 'bad' | 'warn' | 'hint';

export interface Line {
  text: string;
  tone: Tone;
}

export interface Result {
  world: World;
  out: Line[];
  ok: boolean;
  clear?: boolean;
  /** Path the player asked to open in the editor. */
  edit?: string;
  /** Commits waiting for the interactive rebase editor. */
  plan?: Plan;
}

export interface Plan { onto: string; items: Pick[] }
