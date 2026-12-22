export interface Level { level: number; title: string; xp: number }

export const LEVELS: Level[] = [
  { level: 1, title: 'Repo Newbie', xp: 0 },
  { level: 2, title: 'Code Squire', xp: 200 },
  { level: 3, title: 'Commit Forger', xp: 500 },
  { level: 4, title: 'Branch Ranger', xp: 900 },
  { level: 5, title: 'Merge Master', xp: 1400 },
  { level: 6, title: 'Rebase Sage', xp: 1900 },
  { level: 7, title: 'Git Veteran', xp: 2500 },
  { level: 8, title: 'Commit Legend', xp: 3100 },
  { level: 9, title: 'Fork Overlord', xp: 3800 },
  { level: 10, title: 'Git Deity', xp: 4500 },
];

export function levelFor(xp: number) {
  const at = LEVELS.findLastIndex(l => xp >= l.xp);
  const now = LEVELS[Math.max(0, at)];
  const next = LEVELS[at + 1] ?? null;
  return { ...now, next, progress: next ? (xp - now.xp) / (next.xp - now.xp) : 1 };
}
