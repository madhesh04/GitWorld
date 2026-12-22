'use client';
import { useEffect, useRef, useState } from 'react';
import { currentRepo, short, subject, type Pick, type PickAction, type Plan, type World } from '@/lib/git';

const CHOICES: [PickAction, string][] = [
  ['pick', 'Keep it'], ['reword', 'Change its message'], ['squash', 'Combine with the one above, keep both messages'],
  ['fixup', 'Combine with the one above, drop this message'], ['drop', 'Remove it'],
];

/** The list `git rebase -i` opens, with a control per commit instead of a text file. */
export function RebaseEditor({ world, plan, onDone }: { world: World; plan: Plan; onDone: (items: Pick[] | null) => void }) {
  const [items, setItems] = useState(plan.items);
  const dialog = useRef<HTMLDialogElement>(null);
  const answered = useRef(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const repo = currentRepo(world)!;
  const set = (i: number, change: Partial<Pick>) => setItems(items.map((p, j) => (j === i ? { ...p, ...change } : p)));
  const move = (i: number, by: number) => { const next = [...items]; [next[i], next[i + by]] = [next[i + by], next[i]]; setItems(next); };
  const kept = items.filter(p => p.action !== 'drop');
  const problem = kept[0] && (kept[0].action === 'squash' || kept[0].action === 'fixup') ? 'The first commit has nothing above it to combine with.'
    : items.some(p => p.action === 'reword' && !p.message?.trim()) ? 'A reworded commit needs a message.' : null;
  const finish = (r: Pick[] | null) => { answered.current = true; onDone(r); };

  return (
    <dialog ref={dialog} className="window editor" aria-labelledby="plan-title" onClose={() => { if (!answered.current) finish(null); }}>
      <h2 id="plan-title">Choose what happens to each commit</h2>
      <p className="muted">Oldest at the top. Git replays the list from top to bottom.</p>
      <ol className="plan">
        {items.map((p, i) => {
          const name = subject(repo.commits[p.id]);
          return (
            <li key={p.id} className={p.action === 'drop' ? 'dropped' : ''}>
              <div className="plan-line">
                <select value={p.action} aria-label={`What to do with ${name}`} onChange={e => { const action = e.target.value as PickAction; set(i, { action, message: action === 'reword' ? repo.commits[p.id].message : undefined }); }}>
                  {CHOICES.map(([a, d]) => <option key={a} value={a}>{a}: {d}</option>)}
                </select>
                <span className="plan-move">
                  <button type="button" className="btn btn-quiet" disabled={i === 0} aria-label={`Move ${name} up`} onClick={() => move(i, -1)}>Up</button>
                  <button type="button" className="btn btn-quiet" disabled={i === items.length - 1} aria-label={`Move ${name} down`} onClick={() => move(i, 1)}>Down</button>
                </span>
              </div>
              <p><code>{short(p.id)}</code> {name}</p>
              {p.action === 'reword' && <input value={p.message ?? ''} aria-label={`New message for ${name}`} onChange={e => set(i, { message: e.target.value })} />}
            </li>
          );
        })}
      </ol>
      {problem && <p className="editor-warn">{problem}</p>}
      <div className="row row-end">
        <button type="button" className="btn btn-quiet" onClick={() => finish(null)}>Cancel</button>
        <button type="button" className="btn" disabled={!!problem} onClick={() => finish(items)}>Start rebase</button>
      </div>
    </dialog>
  );
}
