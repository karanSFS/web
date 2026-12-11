import { PageLoader, PageSkeleton } from '@/components/feedback/PageLoader';

export default function AuthLoading() {
  return (
    <div className="relative min-h-svh bg-[#F8F8F6]">
      <PageSkeleton variant="auth" />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-transparent">
        <PageLoader label="Opening Draftly" detail="Checking your session." />
      </div>
    </div>
  );
}
