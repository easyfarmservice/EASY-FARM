import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Weekly Streak & Rewards | Easy Farm Loyalty Program',
  description: 'Earn Easy Coins and unlock bonus harvest rewards by maintaining your weekly Sunday vegetable delivery streak with Easy Farm.',
};

export default function WeeklyStreakLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
