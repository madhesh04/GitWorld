import { applyPlan, currentFiles, currentRepo, exec, serverCommit, setRepo, writeFiles, type Files, type Line, type PickAction, type World } from '@/lib/git';

/** One scripted move in a demo or a worked solution. */
export interface Move {
  run?: string;
  write?: Files;
  /** What a teammate pushes to the server. */
  mate?: { branch: string; message: string; files: Files };
  /** Choices for the interactive rebase that `run` opens, oldest commit first. */
  plan?: PickAction[];
}

export function play(world: World, m: Move): { world: World; out: Line[]; ok: boolean } {
  let w = world;
  if (m.write) w = writeFiles(w, { ...currentFiles(w), ...m.write });
  const repo = currentRepo(w);
  if (m.mate && repo?.origin) w = setRepo(w, serverCommit(repo, m.mate.branch, m.mate.message, m.mate.files, 'main'));
  if (!m.run) return { world: w, out: [], ok: true };
  const r = exec(w, m.run);
  if (!r.plan || !m.plan) return r;
  return applyPlan(r.world, { onto: r.plan.onto, items: r.plan.items.map((p, i) => ({ ...p, action: m.plan![i] ?? 'pick' })) });
}

export const playAll = (world: World, moves: Move[]) => moves.reduce((w, m) => play(w, m).world, world);
