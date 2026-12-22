import type { Metadata } from 'next';
import { WorldMap } from '@/components/game/WorldMap';

export const metadata: Metadata = { title: 'World map' };
export default function Page() { return <WorldMap />; }
