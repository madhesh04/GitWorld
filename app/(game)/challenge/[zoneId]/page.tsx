import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChallengeView } from '@/components/game/ChallengeView';
import { CHALLENGES } from '@/lib/game/challenges';

type Props = { params: Promise<{ zoneId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const find = (id: string) => (Object.hasOwn(CHALLENGES, id) ? CHALLENGES[id] : null);
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: find((await params).zoneId)?.title }; }

export default async function Page({ params, searchParams }: Props) {
  const { zoneId } = await params;
  if (!find(zoneId)) notFound();
  return <ChallengeView id={zoneId} practice={(await searchParams).practice !== undefined} />;
}
