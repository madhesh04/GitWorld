import type { Metadata } from 'next';
import { ProfileView } from '@/components/game/ProfileView';

export const metadata: Metadata = { title: 'Your profile', robots: { index: false } };
export default function Page() { return <ProfileView />; }
