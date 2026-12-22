import type { Metadata } from 'next';
import { SandboxView } from '@/components/game/SandboxView';

export const metadata: Metadata = { title: 'Sandbox', description: 'A free Git terminal with a live commit graph. Try any command and see what it does.' };
export default function Page() { return <SandboxView />; }
