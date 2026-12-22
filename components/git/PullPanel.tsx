'use client';
import { useState } from 'react';
import { canMerge, currentRepo, mergePull, openPull, serverHistory, setRepo, subject, type Repo } from '@/lib/git';
import type { Challenge } from '@/lib/game/challenges';
import type { Sim } from './useSim';

/** The website half of Git: what the server has, and pull requests on it. */
export function PullPanel({ sim, review }: { sim: Sim; review?: Challenge['review'] }) {
  const [problem, setProblem] = useState<string | null>(null);
  const repo = currentRepo(sim.world);
  const o = repo?.origin;
  if (!repo || !o) return null;
  const branches = Object.keys(o.server).filter(b => b !== 'main');
  const act = (r: ReturnType<typeof openPull>, note: string) => {
    if (!r.ok) { setProblem(r.why); return; }
    setProblem(null);
    const next: Repo = r.repo;
    sim.adjust(w => setRepo(w, next), note);
  };
  const open = o.pulls.filter(p => !p.merged);
  const ready = branches.filter(b => !o.pulls.some(p => p.branch === b));

  return (
    <section className="pulls" aria-label="Pull requests on the server">
      <h3>On the server</h3>
      {!branches.length && !o.pulls.length && <p className="muted">Only main so far. Push a branch and it will appear here.</p>}
      {ready.map(b => (
        <div key={b} className="pull">
          <p><code>{b}</code> was pushed.</p>
          <button type="button" className="btn" onClick={() => act(openPull(repo, b, subject(serverHistory(repo, b)[0])), `You opened a pull request for ${b}.`)}>Open pull request</button>
        </div>
      ))}
      {open.map(p => {
        const verdict = review?.(repo, p.branch) ?? { ok: true, say: 'Looks good to me.' };
        const mergeable = canMerge(repo, p.branch);
        return (
          <div key={p.n} className="pull pull-open">
            <p><b>#{p.n} {p.title}</b><br /><span className="muted"><code>{p.branch}</code> into <code>main</code></span></p>
            <p aria-live="polite" className={verdict.ok ? 'pull-ok' : 'pull-ask'}>Reviewer: {verdict.say}</p>
            {!mergeable && <p className="pull-ask">This branch conflicts with main.</p>}
            <button type="button" className="btn" disabled={!verdict.ok || !mergeable} onClick={() => act(mergePull(repo, p.n), `Pull request #${p.n} was merged on the server.`)}>Merge pull request</button>
          </div>
        );
      })}
      {o.pulls.filter(p => p.merged).map(p => <p key={p.n} className="pull muted">#{p.n} {p.title}: merged</p>)}
      {problem && <p className="editor-warn" role="alert">{problem}</p>}
    </section>
  );
}
