import { Locked } from '@/components/game/Locked';

export default function NotFound() {
  return <Locked title="This road goes nowhere" body="There is no page at this address." href="/world" action="Go to the map" />;
}
