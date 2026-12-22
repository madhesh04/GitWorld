import type { Files } from './types';

export function toLines(text: string): string[] {
  if (text === '') return [];
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

const fromLines = (lines: string[]) => (lines.length ? lines.join('\n') + '\n' : '');

/** Index pairs of a longest common subsequence. */
function lcs(a: string[], b: string[]): [number, number][] {
  const w = b.length + 1;
  const t = new Uint32Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      t[i * w + j] = a[i] === b[j]
        ? t[(i + 1) * w + j + 1] + 1
        : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  const pairs: [number, number][] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) pairs.push([i++, j++]);
    else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++;
    else j++;
  }
  return pairs;
}

export interface DiffLine { kind: ' ' | '+' | '-'; text: string }

export function diffLines(before: string, after: string): DiffLine[] {
  const a = toLines(before), b = toLines(after);
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  for (const [x, y] of [...lcs(a, b), [a.length, b.length] as [number, number]]) {
    while (i < x) out.push({ kind: '-', text: a[i++] });
    while (j < y) out.push({ kind: '+', text: b[j++] });
    if (x < a.length) { out.push({ kind: ' ', text: a[x] }); i++; j++; }
  }
  return out;
}

export function countChanges(before: string, after: string) {
  const d = diffLines(before, after);
  return {
    added: d.filter(l => l.kind === '+').length,
    removed: d.filter(l => l.kind === '-').length,
  };
}

interface Hunk { start: number; end: number; lines: string[] }

function hunks(base: string[], side: string[]): Hunk[] {
  const out: Hunk[] = [];
  let i = 0, j = 0;
  for (const [x, y] of [...lcs(base, side), [base.length, side.length] as [number, number]]) {
    if (i < x || j < y) out.push({ start: i, end: x, lines: side.slice(j, y) });
    i = x + 1; j = y + 1;
  }
  return out;
}

export interface TextMerge { text: string; conflict: boolean }

/** Line-based three-way merge. Hunks that overlap or touch conflict, as in Git. */
export function mergeText(base: string, ours: string, theirs: string, oursLabel: string, theirsLabel: string): TextMerge {
  const b = toLines(base);
  const ho = hunks(b, toLines(ours));
  const ht = hunks(b, toLines(theirs));
  const out: string[] = [];
  let conflict = false;
  let pos = 0, i = 0, j = 0;

  const side = (hs: Hunk[], start: number, end: number) => {
    const r: string[] = [];
    let p = start;
    for (const h of hs) { r.push(...b.slice(p, h.start), ...h.lines); p = h.end; }
    r.push(...b.slice(p, end));
    return r;
  };

  while (i < ho.length || j < ht.length) {
    const start = Math.min(ho[i]?.start ?? Infinity, ht[j]?.start ?? Infinity);
    let end = start;
    const i0 = i, j0 = j;
    for (let grew = true; grew;) {
      grew = false;
      while (i < ho.length && ho[i].start <= end) { end = Math.max(end, ho[i++].end); grew = true; }
      while (j < ht.length && ht[j].start <= end) { end = Math.max(end, ht[j++].end); grew = true; }
    }
    out.push(...b.slice(pos, start));
    pos = end;
    const o = side(ho.slice(i0, i), start, end);
    const t = side(ht.slice(j0, j), start, end);
    if (j === j0) out.push(...o);
    else if (i === i0) out.push(...t);
    else if (o.join('\n') === t.join('\n') && o.length === t.length) out.push(...o);
    else {
      // Lines both sides share at the edges are not part of the disagreement.
      let head = 0;
      while (head < o.length && head < t.length && o[head] === t[head]) head++;
      let tail = 0;
      while (tail < o.length - head && tail < t.length - head && o[o.length - 1 - tail] === t[t.length - 1 - tail]) tail++;
      conflict = true;
      out.push(
        ...o.slice(0, head),
        `<<<<<<< ${oursLabel}`, ...o.slice(head, o.length - tail),
        '=======', ...t.slice(head, t.length - tail),
        `>>>>>>> ${theirsLabel}`,
        ...o.slice(o.length - tail),
      );
    }
  }
  out.push(...b.slice(pos));
  return { text: fromLines(out), conflict };
}

export type ConflictKind = 'both-modified' | 'both-added' | 'deleted-by-us' | 'deleted-by-them';

export interface TreeMerge {
  files: Files;
  conflicts: { path: string; kind: ConflictKind }[];
}

export function mergeTrees(base: Files, ours: Files, theirs: Files, oursLabel: string, theirsLabel: string): TreeMerge {
  const files: Files = {};
  const conflicts: TreeMerge['conflicts'] = [];
  for (const path of [...new Set([...Object.keys(ours), ...Object.keys(theirs)])].sort()) {
    const b = base[path], o = ours[path], t = theirs[path];
    if (o === t || t === b) { if (o !== undefined) files[path] = o; continue; }
    if (o === b) { if (t !== undefined) files[path] = t; continue; }
    if (o === undefined) { files[path] = t; conflicts.push({ path, kind: 'deleted-by-us' }); continue; }
    if (t === undefined) { files[path] = o; conflicts.push({ path, kind: 'deleted-by-them' }); continue; }
    const m = mergeText(b ?? '', o, t, oursLabel, theirsLabel);
    files[path] = m.text;
    if (m.conflict) conflicts.push({ path, kind: b === undefined ? 'both-added' : 'both-modified' });
  }
  return { files, conflicts };
}

export const hasMarkers = (text: string) => /^(<{7} |={7}$|>{7} )/m.test(text);
