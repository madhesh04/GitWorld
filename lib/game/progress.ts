import { BADGE_XP, CHALLENGES } from './challenges';
import { ALL_ITEMS, LESSONS, ZONES, challengeItem, lessonById } from './curriculum';
import { LEVELS, levelFor } from './levels';

export interface Progress {
  /** Best XP earned per completed lesson or challenge, in completion order. */
  scores: Record<string, number>;
  badges: string[];
  /** XP from before scores were kept per item. Never grows from play. */
  bonusXp: number;
  streakDays: number;
  /** Local calendar day of the last visit, YYYY-MM-DD. */
  streakDate: string;
  /** When each finished lesson should come back for practice. */
  review: Record<string, Card>;
}

/** `box` is how many times in a row it was remembered. Dates are YYYY-MM-DD. */
export interface Card { box: number; due: string; last: string }

export const EMPTY: Progress = { review: {}, scores: {}, badges: [], bonusXp: 0, streakDays: 0, streakDate: '' };

export interface Attempt { hints: number; mistakes: number }

export function challengeScore(id: string, a: Attempt) {
  const base = CHALLENGES[id].xp;
  const noHints = a.hints === 0, clean = a.mistakes === 0;
  const earned = Math.round(base * (noHints ? 1.5 : 1) * (clean ? 1.3 : 1));
  return { base, noHints, clean, badge: noHints ? BADGE_XP : 0, total: earned + (noHints ? BADGE_XP : 0) };
}

/** The most XP an item can pay, or 0 for an unknown one. */
function maxScore(item: string): number {
  const lesson = lessonById(item);
  if (lesson) return lesson.xp;
  const id = item.replace(/^challenge-/, '');
  return item.startsWith('challenge-') && Object.hasOwn(CHALLENGES, id) ? challengeScore(id, { hints: 0, mistakes: 0 }).total : 0;
}

export const totalXp = (p: Progress) => p.bonusXp + Object.values(p.scores).reduce((a, b) => a + b, 0);
export const isDone = (p: Progress, item: string) => Object.hasOwn(p.scores, item);
export const isZoneClear = (p: Progress, zone: string) => {
  const z = ZONES.find(x => x.id === zone);
  return !!z && z.lessons.every(l => isDone(p, l.id)) && isDone(p, challengeItem(zone));
};

/** Whether the player may open a zone, lesson or challenge. */
export function isUnlocked(p: Progress, zone: string, lesson?: string): boolean {
  if (zone === 'master') return isDone(p, 'challenge-master') || ZONES.every(z => isZoneClear(p, z.id));
  const at = ZONES.findIndex(z => z.id === zone);
  if (at < 0) return false;
  if (at > 0 && !isZoneClear(p, ZONES[at - 1].id)) return false;
  if (!lesson) return true;
  const lessons = ZONES[at].lessons;
  if (lesson === 'challenge') return lessons.every(l => isDone(p, l.id));
  const i = lessons.findIndex(l => l.id === lesson);
  return i >= 0 && (i === 0 || isDone(p, lesson) || isDone(p, lessons[i - 1].id));
}

/** Badges earned by reaching a state, rather than by one attempt. */
function stateBadges(p: Progress): string[] {
  const out: string[] = [];
  if (isDone(p, 'git-commit')) out.push('FIRST COMMIT');
  if (isZoneClear(p, 'init')) out.push('VALLEY CONQUEROR');
  if (isDone(p, 'challenge-master')) out.push('PURE INSTINCT');
  if (p.streakDays >= 2) out.push('ON FIRE');
  if (p.streakDays >= 3) out.push('UNSTOPPABLE');
  if (totalXp(p) >= LEVELS[LEVELS.length - 1].xp || ALL_ITEMS.every(i => isDone(p, i))) out.push('GIT GURU');
  return out;
}

const withBadges = (p: Progress, extra: string[] = []): Progress => {
  const badges = [...new Set([...p.badges, ...extra, ...stateBadges(p)])];
  return badges.length === p.badges.length ? p : { ...p, badges };
};

/** Records a result. XP only changes when it beats the best score so far. */
export function complete(p: Progress, item: string, attempt: Attempt = { hints: 0, mistakes: 0 }): Progress {
  const lesson = lessonById(item);
  const id = item.replace(/^challenge-/, '');
  const score = lesson ? lesson.xp : challengeScore(id, attempt).total;
  const best = Math.max(score, p.scores[item] ?? 0);
  const next = p.scores[item] === best ? p : { ...p, scores: { ...p.scores, [item]: best } };
  return withBadges(next, !lesson && attempt.hints === 0 ? [CHALLENGES[id].badge] : []);
}

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayBefore = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return day(new Date(y, m - 1, d - 1)); };

/** Combines two saves without losing anything from either. */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const scores = { ...a.scores };
  for (const [k, v] of Object.entries(b.scores)) scores[k] = Math.max(v, scores[k] ?? 0);
  const [older, newer] = [a, b].sort((x, y) => x.streakDate.localeCompare(y.streakDate) || x.streakDays - y.streakDays);
  // A save that stopped yesterday continues into one that started today.
  const streakDays = older.streakDate && dayBefore(newer.streakDate) === older.streakDate ? Math.max(newer.streakDays, older.streakDays + 1) : newer.streakDays;
  const review = { ...a.review };
  for (const [k, v] of Object.entries(b.review)) {
    const w = review[k];
    if (!w || v.last > w.last || (v.last === w.last && v.box < w.box)) review[k] = v;
  }
  return withBadges({
    review, scores, badges: [...new Set([...a.badges, ...b.badges])],
    bonusXp: Math.max(a.bonusXp, b.bonusXp), streakDays, streakDate: newer.streakDate,
  });
}

const GAPS = [1, 3, 7, 16, 35];
const later = (iso: string, days: number) => { const [y, m, d] = iso.split('-').map(Number); return day(new Date(y, m - 1, d + days)); };

/** Files a practice result. A miss comes back tomorrow; each success waits longer. */
export function recall(p: Progress, lesson: string, remembered: boolean, now = new Date()): Progress {
  const today = day(now), old = p.review[lesson];
  const box = remembered ? Math.min((old?.box ?? 0) + 1, GAPS.length) : 0;
  return { ...p, review: { ...p.review, [lesson]: { box, last: today, due: later(today, remembered ? GAPS[box - 1] : 1) } } };
}

/** Finished lessons due for practice, longest overdue first. */
export function dueLessons(p: Progress, now = new Date()): string[] {
  const today = day(now);
  return LESSONS.filter(l => isDone(p, l.id) && (p.review[l.id]?.due ?? '') <= today)
    .sort((a, b) => (p.review[a.id]?.due ?? '').localeCompare(p.review[b.id]?.due ?? '')).map(l => l.id);
}

export function visit(p: Progress, now = new Date()): Progress {
  const today = day(now);
  if (p.streakDate === today) return p;
  return withBadges({ ...p, streakDays: p.streakDate === dayBefore(today) ? p.streakDays + 1 : 1, streakDate: today });
}

const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
const count = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);

/** Reads saved data of any age or shape. Anything unusable is dropped, never thrown. */
export function parseProgress(raw: unknown): Progress {
  if (!raw || typeof raw !== 'object') return EMPTY;
  const d = raw as Record<string, unknown>;
  const badges = strings(d.earnedBadges ?? d.badges);
  const scores: Record<string, number> = {};
  if (d.scores && typeof d.scores === 'object') {
    for (const [k, v] of Object.entries(d.scores)) if (maxScore(k)) scores[k] = Math.min(count(v), maxScore(k));
  }
  // Saves from before per-item scores listed completions and one XP total.
  for (const item of strings(d.completedLessons)) {
    if (Object.hasOwn(scores, item) || !maxScore(item)) continue;
    const c = CHALLENGES[item.replace(/^challenge-/, '')];
    scores[item] = c && !badges.includes(c.badge) ? c.xp : maxScore(item);
  }
  const known = Object.values(scores).reduce((a, b) => a + b, 0);
  const bonusXp = d.bonusXp === undefined ? Math.max(0, count(d.xp) - known) : count(d.bonusXp);
  const date = typeof d.streakLastDate === 'string' ? d.streakLastDate : typeof d.streakDate === 'string' ? d.streakDate : '';
  const parsed = date && !/^\d{4}-\d\d-\d\d$/.test(date) ? new Date(date) : null;
  const review: Progress['review'] = {};
  const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x);
  if (d.review && typeof d.review === 'object') for (const [k, v] of Object.entries(d.review as Record<string, Card | null>)) {
    if (lessonById(k) && v && isDay(v.due) && isDay(v.last)) review[k] = { box: Math.min(count(v.box), GAPS.length), due: v.due, last: v.last };
  }
  return withBadges({
    review, scores, badges, bonusXp, streakDays: count(d.streakDays),
    streakDate: parsed ? (Number.isNaN(parsed.getTime()) ? '' : day(parsed)) : date,
  });
}

/** Database form. Keeps the older field names so existing records stay readable. */
export const serialize = (p: Progress) => ({
  xp: totalXp(p), level: levelFor(totalXp(p)).level, scores: p.scores, bonusXp: p.bonusXp, review: p.review,
  completedLessons: Object.keys(p.scores), earnedBadges: p.badges, streakDays: p.streakDays, streakLastDate: p.streakDate,
});

