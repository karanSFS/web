import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Set up your profile · Draftly',
};

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-svh bg-[#FFFcf8]">{children}</div>;
}
