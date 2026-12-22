import { TopBar } from '@/components/game/TopBar';

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return <><TopBar />{children}</>;
}
