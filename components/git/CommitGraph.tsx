'use client';
import { motion, MotionConfig, AnimatePresence } from 'framer-motion';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Sprite } from '@/components/art/Sprite';
import { currentRepo, headBranch, headId, history, short, subject, type Repo, type World } from '@/lib/git';
import { layout } from '@/lib/git/layout';

const DX = 72, DY = 66, R = 13, PAD = 44;
const LANES = ['var(--gold)', 'var(--coral)', '#a5dc8f', '#e2b3f0', '#8fd8d0'];
const spring = { type: 'spring' as const, stiffness: 170, damping: 22 };

export function describe(repo: Repo): string {
  const here = headBranch(repo);
  const n = history(repo, headId(repo)).length;
  const branches = Object.entries(repo.branches).map(([b, id]) => `${b} points at "${subject(repo.commits[id])}"`);
  return n ? `You are on ${here ?? 'a detached commit'} with ${n} commit${n > 1 ? 's' : ''} in its history. ${branches.join('. ')}.` : 'This repository has no commits yet.';
}

export function CommitGraph({ world, compact = false }: { world: World; compact?: boolean }) {
  const repo = currentRepo(world);
  const [picked, setPicked] = useState<string | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const title = useId();
  const plan = useMemo(() => (repo ? layout(repo) : null), [repo]);

  const [room, setRoom] = useState(0);
  const has = !!plan?.cols;
  useEffect(() => {
    if (!frame.current) return;
    const watch = new ResizeObserver(([e]) => setRoom(e.contentRect.width));
    watch.observe(frame.current);
    return () => watch.disconnect();
  }, [has]);

  const head = repo ? headId(repo) : null;
  useEffect(() => {
    const el = frame.current;
    if (el) el.scrollTo({ left: el.scrollWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setPicked(null);
  }, [plan?.cols, head]);

  if (!repo || !plan) return (
    <div className="graph graph-empty"><p>No repository here yet. Its history will appear on this map.</p></div>
  );
  if (!plan.cols) return (
    <div className="graph graph-empty"><Sprite name="traveler" size={36} /><p>An empty repository. Your first commit starts the road.</p></div>
  );

  const here = headBranch(repo);
  const pos = Object.fromEntries(plan.nodes.map(n => [n.id, n]));
  const labels: Record<string, { name: string; kind: 'here' | 'local' | 'remote' }[]> = {};
  const label = (id: string, name: string, kind: 'here' | 'local' | 'remote') => { (labels[id] ??= []).push({ name, kind }); };
  for (const [b, id] of Object.entries(repo.branches)) if (b === here) label(id, b, 'here');
  for (const [b, id] of Object.entries(repo.branches)) if (b !== here) label(id, b, 'local');
  for (const [b, id] of Object.entries(repo.origin?.branches ?? {})) label(id, `origin/${b}`, 'remote');

  for (const [t, id] of Object.entries(repo.tags)) label(id, `tag ${t}`, 'remote');

  const stack = (lane: number) => Math.max(1, ...plan.nodes.filter(n => (lane ? n.lane > 0 : n.lane === 0)).map(n => labels[n.id]?.length ?? 0));
  const top = 24 + stack(0) * 24;
  const x = (col: number) => PAD + col * DX, y = (lane: number) => top + lane * DY;
  const width = x(plan.cols - 1) + PAD + 18, height = y(plan.lanes - 1) + 26 + (plan.lanes > 1 ? stack(1) * 24 : 8);
  // Small histories grow to use the space; long ones scroll at natural size.
  const zoom = compact ? 1 : Math.min(1.6, Math.max(1, room / width));
  const color = (lane: number) => LANES[lane % LANES.length];
  const curve = (ax: number, ay: number, bx: number, by: number) => {
    const m = ay === by ? (ax + bx) / 2 : Math.min(ax + DX * 0.6, (ax + bx) / 2 + 10);
    return `M ${ax} ${ay} C ${m} ${ay} ${m} ${by} ${ay === by ? bx : Math.min(bx, ax + DX)} ${by} L ${bx} ${by}`;
  };
  const shown = repo.commits[picked ?? head ?? ''] ?? null;

  return (
    <MotionConfig reducedMotion="user">
      <div className={`graph${compact ? ' graph-compact' : ''}`}>
        <div className="graph-frame" ref={frame} tabIndex={0} role="group" aria-label="Commit graph, scrolls sideways">
          <svg width={width * zoom} height={height * zoom} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={title}>
            <title id={title}>{describe(repo)}</title>
            <AnimatePresence>
              {plan.nodes.flatMap(n => repo.commits[n.id].parents.map((p, i) => {
                const a = pos[p];
                const d = curve(x(a.col), y(a.lane), x(n.col), y(n.lane));
                return (
                  <motion.path key={`${n.id}-${p}`} fill="none" strokeWidth={5} strokeLinecap="square"
                    stroke={color(i ? a.lane : n.lane)} strokeDasharray={n.ghost ? '4 9' : undefined}
                    initial={{ opacity: 0, d }} animate={{ opacity: n.ghost ? 0.28 : 1, d }} exit={{ opacity: 0 }} transition={spring} />
                );
              }))}
              {plan.nodes.map(n => {
                const c = repo.commits[n.id];
                const origin = pos[c.from ?? ''] ?? pos[c.parents[0]] ?? n;
                const isHead = n.id === head;
                return (
                  <motion.g key={n.id} className="graph-node" onClick={() => setPicked(n.id)} onPointerEnter={() => setPicked(n.id)}
                    initial={{ x: x(origin.col), y: y(origin.lane), scale: c.from ? 1 : 0, opacity: c.from ? 1 : 0 }}
                    animate={{ x: x(n.col), y: y(n.lane), scale: 1, opacity: n.ghost ? 0.35 : 1 }} exit={{ scale: 0, opacity: 0 }} transition={spring}>
                    <rect x={-R - 4} y={-R - 4} width={R * 2 + 8} height={R * 2 + 8} fill="transparent" />
                    <path d={`M${-R + 4} ${-R}H${R - 4}V${-R + 4}H${R}V${R - 4}H${R - 4}V${R}H${-R + 4}V${R - 4}H${-R}V${-R + 4}H${-R + 4}Z`}
                      fill={isHead ? 'var(--ink)' : n.ghost ? 'var(--panel)' : color(n.lane)} stroke={color(n.lane)} strokeWidth={3} strokeDasharray={n.ghost ? '3 3' : undefined} />
                    {c.parents.length > 1 && !isHead && <rect x={-4} y={-4} width={8} height={8} fill="var(--ink)" />}
                  </motion.g>
                );
              })}
            </AnimatePresence>
            {head && pos[head] && (
              <motion.g initial={false} animate={{ x: x(pos[head].col) - 10, y: y(pos[head].lane) - 10 }} transition={spring} pointerEvents="none">
                <Sprite name="traveler" size={20} />
              </motion.g>
            )}
            <AnimatePresence>
              {Object.entries(labels).flatMap(([id, list]) => list.map((l, i) => {
                const n = pos[id];
                const w = l.name.length * 7.4 + 14;
                const ly = n.lane === 0 ? y(0) - R - 27 - i * 24 : y(n.lane) + R + 7 + i * 24;
                const lx = Math.max(2, Math.min(x(n.col) - w / 2, width - w - 2));
                const tone = l.kind === 'remote' ? 'var(--muted)' : color(l.name === 'main' ? 0 : n.lane || Object.keys(repo.branches).indexOf(l.name));
                return (
                  <motion.g key={l.name} initial={{ x: lx, y: ly, opacity: 0 }} animate={{ x: lx, y: ly, opacity: 1 }} exit={{ opacity: 0 }} transition={spring} pointerEvents="none">
                    <rect width={w} height={20} fill={l.kind === 'here' ? tone : 'var(--ink)'} stroke={tone} strokeWidth={2} />
                    <text x={w / 2} y={14.5} textAnchor="middle" fill={l.kind === 'here' ? 'var(--ink)' : tone}>{l.name}</text>
                  </motion.g>
                );
              }))}
            </AnimatePresence>
          </svg>
        </div>
        {!compact && shown && (
          <p className="graph-note"><code>{short(shown.id)}</code> {subject(shown)}{plan.nodes.some(n => n.id === shown.id && n.ghost) && <em> (no branch points here any more)</em>}</p>
        )}
      </div>
    </MotionConfig>
  );
}
