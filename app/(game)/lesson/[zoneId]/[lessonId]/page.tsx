import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LessonView } from '@/components/game/LessonView';
import { ZONES, lessonById, zoneById } from '@/lib/game/curriculum';

type Props = { params: Promise<{ zoneId: string; lessonId: string }> };
export const generateStaticParams = () => ZONES.flatMap(z => z.lessons.map(l => ({ zoneId: z.id, lessonId: l.id })));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = lessonById((await params).lessonId);
  return l ? { title: l.title, description: l.sub } : {};
}

export default async function Page({ params }: Props) {
  const { zoneId, lessonId } = await params;
  const zone = zoneById(zoneId), lesson = zone?.lessons.find(l => l.id === lessonId);
  if (!zone || !lesson) notFound();
  return <LessonView key={lesson.id} zoneId={zone.id} lessonId={lesson.id} />;
}
