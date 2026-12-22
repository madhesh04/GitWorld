import type { Metadata } from 'next';
import Link from 'next/link';
import { Footer } from '@/components/game/Footer';

export const metadata: Metadata = { title: 'Privacy' };

export default function Page() {
  return (
    <main className="page lesson">
      <h1>What GitWorld stores</h1>
      <p>The short version: your progress, and enough to show your name next to it.</p>
      <h2>If you play as a guest</h2>
      <p>Your progress is kept in this browser and is not sent to us. Clearing your browser data removes it, and so does <strong>Start over</strong> on your <Link href="/profile">profile</Link>.</p>
      <h2>If you sign in with GitHub</h2>
      <p>We store your GitHub display name, username and picture address, along with your progress: lessons, scores, badges, day streak, practice dates and when you last played. Only you can read your save through the site. It is kept in Google Firebase, which also handles the sign-in and receives your email address from GitHub as part of it.</p>
      <p>Accounts created before December 2026 may also have an email address in their save, from an earlier version. The game does not use it.</p>
      <p>We cannot see your repositories. GitWorld asks GitHub only for your public profile and email address, and the terminal in the game is a simulation that never touches GitHub.</p>
      <h2>Visits</h2>
      <p>We use Vercel Web Analytics to count page views. It does not use cookies.</p>
      <h2>Deleting your data</h2>
      <p>Open your <Link href="/profile">profile</Link> and choose <strong>Delete my account</strong>. Your save and your account are removed straight away. We ask you to confirm with GitHub first, so nobody else can do it from an open tab.</p>
      <p>Questions or problems: <a href="https://github.com/madhesh04/GitWorld/issues">open an issue on GitHub</a>. Issues are public, so leave out anything private.</p>
      <Footer />
    </main>
  );
}
