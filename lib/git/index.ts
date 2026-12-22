import { exec } from './commands';
import { currentFiles, writeFiles } from './repo';
import type { Files, World } from './types';

export { applyPlan, exec, HELP } from './commands';
export { hasMarkers } from './diff';
export { subject } from './output';
export { canMerge, mergePull, openPull, serverCommit, serverFiles, serverHistory } from './remote';
export * from './repo';
export type * from './types';

/** A world with one plain folder, then setup applied in order: commands to run, or files to write. */
export function createWorld(files: Files = {}, setup: (string | Files)[] = [], cwd = '~/project'): World {
  let w: World = { cwd, folders: { '~': { files: {}, repo: null }, [cwd]: { files, repo: null } } };
  for (const s of setup) {
    if (typeof s !== 'string') { w = writeFiles(w, { ...currentFiles(w), ...s }); continue; }
    const r = exec(w, s);
    if (!r.ok) throw new Error(`setup failed: ${s}\n${r.out.map(o => o.text).join('\n')}`);
    w = r.world;
  }
  return w;
}
