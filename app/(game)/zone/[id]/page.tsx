import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ZoneView } from '@/components/game/ZoneView';
import { ZONES, zoneById } from '@/lib/game/curriculum';

type Props = { params: Promise<{ id: string }> };
export const generateStaticParams = () => ZONES.map(z => ({ id: z.id }));
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: zoneById((await params).id)?.name }; }

export default async function Page({ params }: Props) {
  const zone = zoneById((await params).id);
  if (!zone) notFound();
  return <ZoneView id={zone.id} />;
}
