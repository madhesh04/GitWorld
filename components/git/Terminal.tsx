'use client';
import { useEffect, useRef, useState } from 'react';
import { currentFiles, currentRepo, headBranch, short } from '@/lib/git';
import type { Sim } from './useSim';

const COMMANDS = ['add', 'branch', 'checkout', 'cherry-pick', 'clone', 'commit', 'diff', 'fetch', 'help', 'init', 'log', 'merge', 'pull', 'push', 'rebase', 'reflog', 'reset', 'restore', 'revert', 'show', 'stash', 'status', 'switch', 'tag'];

function completions(sim: Sim, input: string): string[] {
  const words = input.split(/\s+/);
  const last = words[words.length - 1];
  if (words[0] === 'git' && words.length === 2) return COMMANDS.filter(c => c.startsWith(last));
  if (words.length < 2) return ['git', 'ls', 'cat', 'cd', 'edit', 'clear', 'help', 'touch', 'rm', 'echo'].filter(c => c.startsWith(last));
  const repo = currentRepo(sim.world);
  const dirs = Object.keys(sim.world.folders).filter(f => f.startsWith(sim.world.cwd + '/')).map(f => f.slice(sim.world.cwd.length + 1));
  const names = words[0] === 'cd' ? ['..', ...dirs] : [...Object.keys(repo?.branches ?? {}), ...Object.keys(currentFiles(sim.world))];
  return names.filter(n => n.startsWith(last));
}

export function Terminal({ sim, onRun, placeholder = 'type a command', autoFocus = false, label = 'Terminal' }: {
  sim: Sim; onRun?: (line: string) => void; placeholder?: string; autoFocus?: boolean; label?: string;
}) {
  const [input, setInput] = useState('');
  const [past, setPast] = useState<string[]>([]);
  const [at, setAt] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [sim.log]);
  // Focusing on touch devices would throw the keyboard up over the page.
  useEffect(() => { if (autoFocus && matchMedia('(pointer: fine)').matches) field.current?.focus({ preventScroll: true }); }, [autoFocus]);

  const repo = currentRepo(sim.world);
  const where = repo ? headBranch(repo) ?? (repo.head.type === 'detached' ? short(repo.head.id) : '') : '';

  const submit = () => {
    const line = input.trim();
    if (!line) return;
    setPast(p => [line, ...p.filter(x => x !== line)].slice(0, 50));
    setAt(-1); setInput('');
    if (onRun) onRun(line); else sim.run(line);
  };

  const recall = (n: number) => { setAt(n); setInput(n < 0 ? '' : past[n]); };

  return (
    <section className="terminal" aria-label={label} onClick={() => { if (!getSelection()?.toString()) field.current?.focus({ preventScroll: true }); }}>
      <div className="terminal-log" ref={box} role="log" aria-live="polite" tabIndex={0}>
        {sim.log.map((e, i) => (
          <div key={i} className="terminal-entry">
            {e.prompt !== undefined && <div className="terminal-cmd"><span className="terminal-cwd">{e.cwd}</span> $ {e.prompt}</div>}
            {e.lines.map((l, j) => <div key={j} className={`tone-${l.tone}`}>{l.text || '\u00a0'}</div>)}
          </div>
        ))}
      </div>
      <form className="terminal-input" onSubmit={e => { e.preventDefault(); submit(); }}>
        <span className="terminal-cwd" aria-hidden>{sim.world.cwd}</span>
        {where && <span className="terminal-branch">{where}</span>}
        <span aria-hidden>$</span>
        <input
          ref={field} value={input} onChange={e => setInput(e.target.value)} placeholder={placeholder}
          aria-label="Command" spellCheck={false} autoComplete="off" autoCapitalize="none" autoCorrect="off" enterKeyHint="send"
          onKeyDown={e => {
            if (e.key === 'ArrowUp' && past.length) { e.preventDefault(); recall(Math.min(at + 1, past.length - 1)); }
            else if (e.key === 'ArrowDown' && at >= 0) { e.preventDefault(); recall(at - 1); }
            else if (e.key === 'Tab' && !e.shiftKey && input.trim()) {
              const hits = completions(sim, input);
              if (hits.length === 1) { e.preventDefault(); setInput(input.replace(/\S*$/, hits[0]) + ' '); }
            }
          }}
        />
        <button type="submit" className="terminal-send" disabled={!input.trim()}>Run</button>
      </form>
    </section>
  );
}
