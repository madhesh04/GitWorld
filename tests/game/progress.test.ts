import { describe, expect, it } from 'vitest';
import { ALL_ITEMS, LESSONS, ZONES } from '@/lib/game/curriculum';
import { LEVELS, levelFor } from '@/lib/game/levels';
import { EMPTY, challengeScore, complete, isUnlocked, mergeProgress, dueLessons, parseProgress, recall, serialize, totalXp, visit, type Attempt } from '@/lib/game/progress';

const all = (a: Attempt) => ALL_ITEMS.reduce((p, i) => complete(p, i, a), EMPTY);

describe('XP', () => {
  it('pays lessons what the zone page advertises', () => {
    expect(LESSONS.reduce((a, l) => a + l.xp, 0)).toBe(4700);
    expect(totalXp(complete(EMPTY, 'git-init'))).toBe(150);
  });
  it('scores a challenge by hints and mistakes', () => {
    expect(challengeScore('init', { hints: 0, mistakes: 0 }).total).toBe(270);
    expect(challengeScore('init', { hints: 0, mistakes: 2 }).total).toBe(225);
    expect(challengeScore('init', { hints: 1, mistakes: 0 }).total).toBe(130);
    expect(challengeScore('init', { hints: 1, mistakes: 1 }).total).toBe(100);
  });
  it('pays once, and a better replay only adds the difference', () => {
    const poor = complete(EMPTY, 'challenge-init', { hints: 2, mistakes: 4 });
    expect(totalXp(complete(poor, 'challenge-init', { hints: 2, mistakes: 4 }))).toBe(100);
    const good = complete(poor, 'challenge-init', { hints: 0, mistakes: 0 });
    expect(totalXp(good)).toBe(270);
    expect(totalXp(complete(good, 'challenge-init', { hints: 9, mistakes: 9 }))).toBe(270);
  });
  it('makes the top level reachable even with every hint', () => {
    expect(totalXp(all({ hints: 5, mistakes: 5 }))).toBe(6525);
    expect(levelFor(totalXp(all({ hints: 5, mistakes: 5 }))).level).toBe(10);
  });
  it('fills the level bar from 0 to 1 in every level', () => {
    for (const l of LEVELS) expect(levelFor(l.xp).progress).toBe(l.level === 10 ? 1 : 0);
    expect(levelFor(1950).progress).toBeGreaterThan(0);
  });
});

describe('unlocking', () => {
  it('opens lessons in order, then the challenge, then the next zone', () => {
    let p = EMPTY;
    expect(isUnlocked(p, 'init', 'install-git')).toBe(true);
    expect(isUnlocked(p, 'init', 'what-is-git')).toBe(false);
    for (const l of ZONES[0].lessons) p = complete(p, l.id);
    expect(isUnlocked(p, 'init', 'challenge')).toBe(true);
    expect(isUnlocked(p, 'stage')).toBe(false);
    p = complete(p, 'challenge-init');
    expect(isUnlocked(p, 'stage')).toBe(true);
    expect(isUnlocked(p, 'master')).toBe(false);
    expect(isUnlocked(p, 'nowhere')).toBe(false);
    expect(isUnlocked(all({ hints: 0, mistakes: 0 }), 'master')).toBe(true);
  });
});

describe('saves', () => {
  it('combines two saves the same way in either order, losing nothing', () => {
    const a = complete(complete(EMPTY, 'install-git'), 'challenge-init', { hints: 1, mistakes: 0 });
    const b = complete(complete(EMPTY, 'what-is-git'), 'challenge-init', { hints: 0, mistakes: 0 });
    const norm = (p: ReturnType<typeof mergeProgress>) => ({ ...p, badges: [...p.badges].sort() });
    expect(norm(mergeProgress(a, b))).toEqual(norm(mergeProgress(b, a)));
    expect(totalXp(mergeProgress(a, b))).toBe(100 + 125 + 270);
    expect(mergeProgress(a, a)).toEqual(a);
  });
  it('never lowers an earlier player, and lets them keep earning', () => {
    const old = parseProgress({ xp: 900, completedLessons: ['install-git', 'challenge-init'], earnedBadges: ['INITIATOR'], streakDays: 4, streakLastDate: 'Tue Dec 22 2026' });
    expect(totalXp(old)).toBe(900);
    expect(old.streakDate).toBe('2026-12-22');
    expect(totalXp(complete(old, 'what-is-git'))).toBe(1025);
    expect(totalXp(parseProgress({ xp: 0, completedLessons: ['install-git', 'what-is-git'] }))).toBe(225);
  });
  it('keeps a cloud streak going when today started as a guest', () => {
    const cloud = { ...EMPTY, streakDays: 5, streakDate: '2026-12-31' }, guest = { ...EMPTY, streakDays: 1, streakDate: '2027-01-01' };
    expect(mergeProgress(cloud, guest).streakDays).toBe(6);
    expect(mergeProgress(guest, cloud).streakDays).toBe(6);
    expect(mergeProgress({ ...cloud, streakDate: '2026-12-29' }, guest).streakDays).toBe(1);
  });
  it('survives a round trip', () => { const p = visit(all({ hints: 0, mistakes: 1 })); expect(parseProgress(JSON.parse(JSON.stringify(serialize(p))))).toEqual(p); });
  it('reads damaged data as valid progress', () => {
    for (const bad of [null, 'x', 5, [], { scores: 'no' }, { scores: { 'install-git': 'NaN', ghost: 9e9, constructor: 5 } }, { xp: NaN, completedLessons: { a: 1 }, streakLastDate: 'never' }]) {
      const p = parseProgress(bad);
      expect(Number.isFinite(totalXp(p))).toBe(true);
      expect(p.scores.ghost).toBeUndefined();
    }
    expect(parseProgress({ scores: { 'install-git': 9e9 } }).scores['install-git']).toBe(100);
  });
});

describe('streaks', () => {
  it('counts consecutive days, including across daylight-saving changes', () => {
    let p = visit(EMPTY, new Date(2026, 2, 7, 23, 50));
    p = visit(p, new Date(2026, 2, 8, 23, 50));
    p = visit(p, new Date(2026, 2, 9, 0, 10));
    expect(p.streakDays).toBe(3);
    expect(p.badges).toContain('UNSTOPPABLE');
    expect(visit(p, new Date(2026, 2, 9, 20)).streakDays).toBe(3);
    expect(visit(p, new Date(2026, 2, 12)).streakDays).toBe(1);
  });
});

describe('practice', () => {
  const at = (d: number) => new Date(2026, 11, d, 12);
  it('comes back after growing gaps, and tomorrow after a miss', () => {
    let p = complete(EMPTY, 'git-init');
    expect(dueLessons(p, at(1))).toEqual(['git-init']);
    p = recall(p, 'git-init', true, at(1));
    expect(dueLessons(p, at(1))).toEqual([]);
    expect(p.review['git-init'].due).toBe('2026-12-02');
    p = recall(p, 'git-init', true, at(2));
    expect(p.review['git-init'].due).toBe('2026-12-05');
    p = recall(p, 'git-init', false, at(5));
    expect(p.review['git-init']).toEqual({ box: 0, last: '2026-12-05', due: '2026-12-06' });
  });
  it('pays no XP and only covers finished lessons', () => {
    const p = recall(complete(EMPTY, 'git-init'), 'git-init', true);
    expect(totalXp(p)).toBe(150);
    expect(dueLessons(EMPTY)).toEqual([]);
  });
  it('keeps the newest result when saves are combined, in either order', () => {
    const old = recall(complete(EMPTY, 'git-init'), 'git-init', true, at(1)), fresh = recall(old, 'git-init', false, at(3));
    expect(mergeProgress(old, fresh).review).toEqual(fresh.review);
    expect(mergeProgress(fresh, old).review).toEqual(fresh.review);
  });
  it('ignores damaged practice data', () => { expect(parseProgress({ review: { 'git-init': null, x: { box: 1 }, 'git-add': { box: 99, due: 'soon', last: '2026-01-01' } } }).review).toEqual({}); });
});
