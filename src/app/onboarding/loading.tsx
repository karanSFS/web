import { PageLoader, PageSkeleton } from '@/components/feedback/PageLoader';

export default function OnboardingLoading() {
  return (
    <div className="relative min-h-svh bg-[#FFFcf8]">
      <PageSkeleton variant="onboarding" />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#FFFcf8]/55">
        <PageLoader label="Opening onboarding" detail="Getting your resume setup ready." />
      </div>
    </div>
  );
}
