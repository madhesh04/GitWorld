import { GithubAuthProvider, getAdditionalUserInfo, deleteUser, onAuthStateChanged, reauthenticateWithPopup, signInWithPopup, signOut, type User } from 'firebase/auth';
import { deleteDoc, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { mergeProgress, parseProgress, serialize, type Progress } from '@/lib/game/progress';
import { auth, db } from './config';

export interface Account { uid: string; name: string; avatar: string; username: string }

const HANDLE = 'gw:handle:';
const toAccount = (u: User): Account => ({
  uid: u.uid, name: u.displayName || 'Traveler', avatar: u.photoURL ?? '', username: localStorage.getItem(HANDLE + u.uid) ?? '',
});

export const watchAccount = (cb: (a: Account | null) => void) => onAuthStateChanged(auth, u => cb(u ? toAccount(u) : null));

export async function signIn(): Promise<void> {
  const result = await signInWithPopup(auth, new GithubAuthProvider());
  // The handle is only available at sign-in; Firebase keeps just the numeric GitHub id.
  const handle = getAdditionalUserInfo(result)?.username;
  if (handle) localStorage.setItem(HANDLE + result.user.uid, handle);
}

/** Confirms with GitHub, then deletes the save and the account, in that order so no save is left without an owner. */
export async function eraseAccount(account: Account): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.uid !== account.uid) throw new Error('not signed in');
  await reauthenticateWithPopup(user, new GithubAuthProvider());
  await deleteDoc(doc(db, 'users', account.uid));
  localStorage.removeItem(HANDLE + account.uid);
  await deleteUser(user);
}

export const signOutAccount = () => signOut(auth);

/** Folds local progress into the cloud save and returns the combined result. */
export async function syncProgress(account: Account, local: Progress): Promise<Progress> {
  const ref = doc(db, 'users', account.uid);
  return runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const old = snap.data();
    const merged = mergeProgress(parseProgress(old), local);
    const fields = {
      ...serialize(merged),
      uid: account.uid, displayName: account.name, avatarUrl: account.avatar,
      ...(account.username ? { githubUsername: account.username } : {}),
      longestStreak: Math.max(Number(old?.longestStreak) || 0, merged.streakDays),
      lastActiveAt: serverTimestamp(),
    };
    if (snap.exists()) tx.update(ref, fields);
    else tx.set(ref, { ...fields, createdAt: serverTimestamp() });
    return merged;
  });
}
