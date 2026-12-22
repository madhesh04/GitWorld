'use client';
import { useCallback, useRef, useState } from 'react';
import { applyPlan, exec, writeFile, type Line, type Pick, type Plan, type World } from '@/lib/git';
import { subcommands } from '@/lib/game/challenges';

export interface Entry { prompt?: string; cwd?: string; lines: Line[] }

export interface Sim {
  world: World;
  log: Entry[];
  /** Git subcommands that succeeded, in order. */
  ran: string[];
  mistakes: number;
  /** Failed commands since the last one that worked. */
  stuck: number;
  lastLine: string;
  editing: string | null;
  /** An interactive rebase waiting for choices. */
  plan: Plan | null;
  settle: (items: Pick[] | null) => void;
  run: (line: string) => { world: World; ok: boolean };
  /** Changes the world without a typed command, for story events. */
  adjust: (change: (w: World) => World, note?: string) => void;
  save: (path: string, text: string) => void;
  edit: (path: string | null) => void;
  reset: () => void;
}

export function useSim(initial: () => World, greeting: Line[] = []): Sim {
  const first = () => ({ world: initial(), log: greeting.length ? [{ lines: greeting }] : [] as Entry[], ran: [] as string[], mistakes: 0, stuck: 0, lastLine: '', plan: null as Plan | null, editing: null as string | null });
  const [state, setState] = useState(first);
  // Commands can arrive faster than renders (guided steps), so the latest state lives in a ref.
  const now = useRef(state);
  const put = useCallback((next: typeof state) => { now.current = next; setState(next); }, []);

  const run = useCallback((input: string) => {
    const s = now.current;
    const r = exec(s.world, input);
    const entry: Entry = { prompt: input, cwd: s.world.cwd, lines: r.out };
    put({
      world: r.world,
      log: r.clear ? [] : [...s.log, entry].slice(-150),
      ran: r.ok ? [...s.ran, ...subcommands(input)] : s.ran,
      mistakes: s.mistakes + (r.ok ? 0 : 1),
      stuck: r.ok ? 0 : s.stuck + 1,
      lastLine: input,
      plan: r.plan ?? null,
      editing: r.edit ?? s.editing,
    });
    return { world: r.world, ok: r.ok };
  }, [put]);

  const adjust = useCallback((change: (w: World) => World, note?: string) => {
    const s = now.current;
    put({ ...s, world: change(s.world), log: note ? [...s.log, { lines: [{ text: note, tone: 'hint' }] }] : s.log });
  }, [put]);

  const save = useCallback((path: string, text: string) => {
    const s = now.current;
    const body = text === '' || text.endsWith('\n') ? text : text + '\n';
    put({ ...s, world: writeFile(s.world, path, body), editing: null, log: [...s.log, { lines: [{ text: `Saved ${path}`, tone: 'good' }] }] });
  }, [put]);

  const settle = useCallback((items: Pick[] | null) => {
    const s = now.current;
    if (!s.plan) return;
    if (!items) { put({ ...s, plan: null, log: [...s.log, { lines: [{ text: 'Rebase cancelled. Nothing changed.', tone: 'dim' }] }] }); return; }
    const r = applyPlan(s.world, { ...s.plan, items });
    put({ ...s, world: r.world, plan: null, log: [...s.log, { lines: r.out }], mistakes: s.mistakes + (r.ok ? 0 : 1), stuck: r.ok ? 0 : s.stuck + 1 });
  }, [put]);

  const edit = useCallback((editing: string | null) => put({ ...now.current, editing }), [put]);
  const reset = useCallback(() => put(first()), [put]);
  return { ...state, run, adjust, save, settle, edit, reset };
}
