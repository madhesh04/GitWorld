'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BADGES, Sprite, titleCase, type SpriteName } from '@/components/art/Sprite';
import { levelFor } from '@/lib/game/levels';
import { EMPTY, complete, isDone, mergeProgress, parseProgress, recall, serialize, totalXp, visit, type Attempt, type Progress } from '@/lib/game/progress';
import type { Account } from '@/lib/firebase/account';

export const canSignIn = !!process.env.NEXT_PUBLIC_FIREBASE_API_KEY && !!process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

/** guest: this browser only. saved/saving/failed: the cloud copy. */
export type SaveState = 'guest' | 'saving' | 'saved' | 'failed';

interface Game {
  progress: Progress;
  account: Account | null;
  save: SaveState;
  /** False until saved progress has loaded, so pages don't flash a locked state. */
  ready: boolean;
  finish: (item: string, attempt?: Attempt, quiet?: boolean) => void;
  /** Files a practice result for a lesson. */
  practise: (lesson: string, remembered: boolean) => void;
  /** Wipes this browser's guest progress. */
  resetGuest: () => void;
  /** Deletes the account and its save. Returns a problem to show, or null. */
  deleteAccount: () => Promise<string | null>;
  signIn: () => Promise<string | null>;
  signOut: () => Promise<void>;
  retrySave: () => void;
}

const Context = createContext<Game | null>(null);
export function useGame(): Game {
  const g = useContext(Context);
  if (!g) throw new Error('useGame must be used inside GameProvider');
  return g;
}

const GUEST = 'gw:guest';
const backup = (uid: string) => `gw:unsynced:${uid}`;
const read = (key: string): Progress => {
  try { return parseProgress(JSON.parse(localStorage.getItem(key) ?? 'null')); } catch { return EMPTY; }
};
const write = (key: string, p: Progress) => {
  // Storage can be full or blocked; play continues and only persistence is lost.
  try { localStorage.setItem(key, JSON.stringify(serialize(p))); } catch {}
};
const drop = (key: string) => { try { localStorage.removeItem(key); } catch {} };

interface Toast { id: number; sprite: SpriteName; title: string; body: string }

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [progress, setProgress] = useState(EMPTY);
  const [account, setAccount] = useState<Account | null>(null);
  const [save, setSave] = useState<SaveState>('guest');
  const [ready, setReady] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const now = useRef({ progress: EMPTY, account: null as Account | null });
  const nextToast = useRef(0);

  const put = useCallback((p: Progress) => { now.current.progress = p; setProgress(p); }, []);

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = nextToast.current++;
    setToasts(l => [...l, { ...t, id }].slice(-4));
    setTimeout(() => setToasts(l => l.filter(x => x.id !== id)), 5000);
  }, []);

  /** Sends progress to the cloud. The local copy stays until the server confirms. */
  const push = useCallback(async () => {
    const who = now.current.account;
    if (!who) return;
    write(backup(who.uid), now.current.progress);
    setSave('saving');
    try {
      const { syncProgress } = await import('@/lib/firebase/account');
      const sent = now.current.progress;
      const merged = await syncProgress(who, sent);
      if (now.current.account?.uid !== who.uid) return;
      const upToDate = now.current.progress === sent;
      put(mergeProgress(merged, now.current.progress));
      if (upToDate) { drop(backup(who.uid)); setSave('saved'); }
    } catch (e) {
      console.error('Cloud save failed', e);
      if (now.current.account?.uid === who.uid) setSave('failed');
    }
  }, [put]);

  const persist = useCallback(() => {
    if (now.current.account) void push(); else write(GUEST, now.current.progress);
  }, [push]);

  useEffect(() => {
    const asGuest = () => {
      now.current.account = null;
      setAccount(null); setSave('guest');
      put(visit(read(GUEST)));
      write(GUEST, now.current.progress);
      setReady(true);
    };
    if (!canSignIn) { asGuest(); return; }
    let stop = () => {}, gone = false;
    import('@/lib/firebase/account').then(({ watchAccount, syncProgress }) => {
      if (gone) return;
      stop = watchAccount(async who => {
        if (!who) return asGuest();
        now.current.account = who;
        setAccount(who); setSave('saving');
        const local = mergeProgress(read(GUEST), read(backup(who.uid)));
        put(visit(local));
        try {
          const merged = await syncProgress(who, now.current.progress);
          if (now.current.account?.uid !== who.uid) return;
          put(visit(mergeProgress(merged, now.current.progress)));
          drop(GUEST); drop(backup(who.uid));
          setSave('saved');
        } catch (e) {
          console.error('Cloud load failed', e);
          if (now.current.account?.uid !== who.uid) return;
          write(backup(who.uid), now.current.progress);
          setSave('failed');
        }
        setReady(true);
      });
    }).catch(e => { console.error('Sign-in unavailable', e); asGuest(); });
    return () => { gone = true; stop(); };
  }, [put]);

  useEffect(() => {
    const again = () => { if (save === 'failed') void push(); };
    addEventListener('online', again);
    return () => removeEventListener('online', again);
  }, [save, push]);

  const finish = useCallback((item: string, attempt?: Attempt, quiet = false) => {
    const before = now.current.progress;
    const after = complete(before, item, attempt);
    if (after === before) return;
    put(after);
    persist();
    if (quiet) return;
    const gained = totalXp(after) - totalXp(before);
    const level = levelFor(totalXp(after));
    if (gained) toast({ sprite: 'star', title: `+${gained} XP`, body: 'Lesson complete' });
    if (level.level > levelFor(totalXp(before)).level) toast({ sprite: 'master', title: `Level ${level.level}`, body: level.title });
    for (const b of after.badges.filter(x => !before.badges.includes(x))) toast({ sprite: BADGES[b]?.sprite ?? 'star', title: titleCase(b), body: 'New badge' });
  }, [persist, put, toast]);

  const practise = useCallback((lesson: string, remembered: boolean) => {
    if (!isDone(now.current.progress, lesson)) return;
    put(recall(now.current.progress, lesson, remembered));
    persist();
  }, [persist, put]);

  const resetGuest = useCallback(() => {
    if (now.current.account) return;
    drop(GUEST);
    put(visit(EMPTY));
    write(GUEST, now.current.progress);
  }, [put]);

  const deleteAccount = useCallback(async () => {
    const who = now.current.account;
    if (!who) return null;
    try {
      const { eraseAccount } = await import('@/lib/firebase/account');
      await eraseAccount(who);
      drop(backup(who.uid)); drop(GUEST);
      return null;
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'Nothing was deleted: the GitHub window was closed before you confirmed.';
      console.error('Delete failed', e);
      if (code === 'permission-denied') return 'Your save could not be deleted, so nothing was removed. Please report this on GitHub so we can delete it for you.';
      return 'The deletion did not finish. Check your connection and try again.';
    }
  }, []);

  const signIn = useCallback(async () => {
    try {
      await (await import('@/lib/firebase/account')).signIn();
      return null;
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
      console.error('Sign-in failed', e);
      return code === 'auth/popup-blocked' ? 'Your browser blocked the sign-in window. Allow pop-ups for this site, then try again.' : 'GitHub sign-in did not go through. Check your connection and try again.';
    }
  }, []);

  const signOut = useCallback(async () => { await (await import('@/lib/firebase/account')).signOutAccount(); }, []);

  const value = useMemo(() => ({ progress, account, save, ready, finish, practise, resetGuest, deleteAccount, signIn, signOut, retrySave: () => void push() }), [progress, account, save, ready, finish, practise, resetGuest, deleteAccount, signIn, signOut, push]);
  return (
    <Context.Provider value={value}>
      {children}
      <div className="toasts" role="status">
        {toasts.map(t => <div key={t.id} className="window toast"><Sprite name={t.sprite} size={36} /><div><b>{t.title}</b><span>{t.body}</span></div></div>)}
      </div>
    </Context.Provider>
  );
}
