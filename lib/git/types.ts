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
  conflicts: string[];
}

export interface RebaseOp {
  kind: 'rebase';
  onto: string;
  branch: string;
  origHead: string;
  current: string;
  todo: string[];
  conflicts: string[];
}

export interface ReflogEntry {
  /** Branch that was checked out, or null when detached. */
  branch: string | null;
  action: 'commit' | 'amend' | 'merge' | 'rebase' | 'reset' | 'checkout' | 'clone';
  id: string;
}

export interface Remote {
  url: string;
  branches: Record<string, string>;
}

export interface Repo {
  commits: Record<string, Commit>;
  branches: Record<string, string>;
  head: Head;
  index: Files;
  work: Files;
  op: MergeOp | RebaseOp | null;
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
}
