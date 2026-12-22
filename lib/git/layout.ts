import { headId, reachable } from './repo';
import type { Repo } from './types';

export interface Node { id: string; col: number; lane: number; ghost: boolean }
export interface Layout { nodes: Node[]; cols: number; lanes: number; laneOf: Record<string, number> }

/** Places commits on a grid: columns by creation order, one lane per line of work. `main` is lane 0. */
export function layout(repo: Repo): Layout {
  const live = new Set([headId(repo), ...Object.values(repo.branches), ...Object.values(repo.origin?.branches ?? {}), ...Object.values(repo.tags), repo.op?.kind === 'merge' ? repo.op.theirs : null].flatMap(t => [...reachable(repo, t)]));
  const all = Object.values(repo.commits).sort((a, b) => a.seq - b.seq);
  const lane: Record<string, number> = {};
  const laneOf: Record<string, number> = {};
  let next = 0;

  const follow = (id: string | null | undefined) => {
    if (!id || lane[id] !== undefined) return;
    const mine = next++;
    for (let x: string | undefined = id; x && lane[x] === undefined; x = repo.commits[x].parents[0]) lane[x] = mine;
  };

  const trunk = Object.hasOwn(repo.branches, 'main') ? 'main' : Object.keys(repo.branches)[0];
  follow(repo.branches[trunk]);
  // Oldest line of work first, so lanes stay put as branches grow.
  const born = (b: string) => {
    let x: string | undefined = repo.branches[b], seq = Infinity;
    while (x && lane[x] === undefined) { seq = repo.commits[x].seq; x = repo.commits[x].parents[0]; }
    return seq;
  };
  Object.keys(repo.branches).map(b => [born(b), b] as const).sort((a, b) => a[0] - b[0]).forEach(([, b]) => follow(repo.branches[b]));
  follow(headId(repo));
  // Merged branches whose label is gone, then commits nothing points at any more.
  for (const c of [...all].reverse()) if (live.has(c.id)) follow(c.id);
  for (const c of [...all].reverse()) if (!live.has(c.id)) follow(c.id);

  for (const [b, id] of Object.entries(repo.branches)) laneOf[b] = lane[id];
  return {
    nodes: all.map((c, col) => ({ id: c.id, col, lane: lane[c.id], ghost: !live.has(c.id) })),
    cols: all.length, lanes: Math.max(1, next), laneOf,
  };
}
