'use client';
import { motion, LayoutGroup, MotionConfig } from 'framer-motion';
import { useId } from 'react';
import { changedPaths, currentFiles, currentRepo, headFiles, isConflicted, untracked, type World } from '@/lib/git';

/** Where each file stands: changed, staged or committed. Chips travel between lanes. */
export function FileLanes({ world, onOpen }: { world: World; onOpen?: (path: string) => void }) {
  const group = useId();
  const repo = currentRepo(world);
  const conflicts = repo?.op?.conflicts ?? [];
  const staged = repo ? changedPaths(headFiles(repo), repo.index).filter(p => !isConflicted(repo, p)) : [];
  const changed = repo ? [...conflicts, ...changedPaths(repo.index, repo.work).filter(p => repo.index[p] !== undefined && !conflicts.includes(p)), ...untracked(repo)] : Object.keys(currentFiles(world));
  const safe = repo ? Object.keys(headFiles(repo)).filter(p => !staged.includes(p) && !changed.includes(p)) : [];
  const lanes = [
    { name: repo ? 'Changed' : 'Files here', files: changed, empty: 'nothing new' },
    { name: 'Staged', files: staged, empty: 'nothing staged' },
    { name: 'Committed', files: safe, empty: 'nothing yet' },
  ];
  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={group}>
        <div className="lanes">
          {lanes.map(l => (
            <section key={l.name}>
              <h3>{l.name}</h3>
              <ul>
                {l.files.map(p => {
                  const deleted = !!repo && repo.work[p] === undefined;
                  const cls = `file${conflicts.includes(p) ? ' file-conflict' : ''}`;
                  const twice = staged.includes(p) && changed.includes(p);
                  const text = <>{p}{deleted && ' (deleted)'}{conflicts.includes(p) && ' (conflict)'}</>;
                  return (
                    <motion.li key={p} layoutId={twice ? undefined : p} transition={{ type: 'spring', stiffness: 260, damping: 28 }}>
                      {onOpen && !deleted ? <button type="button" className={cls} onClick={() => onOpen(p)} title={`Open ${p}`}>{text}</button> : <span className={cls}>{text}</span>}
                    </motion.li>
                  );
                })}
                {!l.files.length && <li className="lane-empty">{l.empty}</li>}
              </ul>
            </section>
          ))}
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
}
