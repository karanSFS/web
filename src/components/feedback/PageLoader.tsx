import { Logo } from '@/components/brand/Logo';

export function Skeleton({ className = '' }: { className?: string }) {
  return <span className={`draftly-skeleton block rounded-[12px] ${className}`} aria-hidden="true" />;
}

export function PageLoader({
  label = 'Preparing your workspace',
  detail = 'This only takes a moment.',
}: {
  label?: string;
  detail?: string;
}) {
  return (
    <div className="draftly-page-loader flex min-h-[70svh] items-center justify-center px-4 py-10" role="status" aria-live="polite" aria-busy="true">
      <div className="w-full max-w-[360px] rounded-[24px] border border-[#E7E8EC] bg-white/90 px-6 py-8 text-center shadow-[0_18px_50px_rgba(15,18,34,0.08)] backdrop-blur">
        <div className="relative mx-auto grid h-[88px] w-[88px] place-items-center">
          <span className="draftly-loader-ring absolute inset-0 rounded-full" />
          <span className="draftly-loader-ring draftly-loader-ring-late absolute inset-[8px] rounded-full" />
          <span className="relative grid h-12 w-12 place-items-center rounded-[16px] bg-[#EEF2FF]">
            <Logo variant="icon" size={28} />
          </span>
        </div>
        <p className="mb-0 mt-5 text-[16px] font-extrabold tracking-[-0.02em] text-[#0F1222]">{label}</p>
        <p className="mb-0 mt-1 text-[13.5px] text-[#6B7280]">{detail}</p>
        <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-[#EEF0F6]">
          <span className="draftly-loader-bar block h-full w-1/2 rounded-full bg-[#2846F5]" />
        </div>
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function PageSkeleton({ variant = 'dashboard' }: { variant?: 'dashboard' | 'onboarding' | 'auth' | 'profile' }) {
  if (variant === 'onboarding') {
    return (
      <div className="min-h-svh bg-[#FFFcf8] px-4 pt-5" aria-busy="true" aria-live="polite">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-36" />
        </div>
        <div className="mx-auto mt-6 flex max-w-[520px] items-center justify-between gap-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-8 w-8 rounded-full" />
          ))}
        </div>
        <div className="mx-auto mt-8 grid max-w-[1180px] items-start gap-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
          <Skeleton className="min-h-[240px] rounded-[22px] lg:min-h-[460px]" />
          <div className="rounded-[20px] border border-[#E7E8EC] bg-white p-5">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="mt-3 h-4 w-full max-w-[420px]" />
            <Skeleton className="mt-2 h-4 w-3/4" />
            <Skeleton className="mt-6 h-36 w-full rounded-[18px]" />
            <div className="mt-5 space-y-3">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-44" />
            </div>
            <Skeleton className="mt-6 h-11 w-36 rounded-[12px]" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'auth') {
    return (
      <div className="min-h-svh bg-[#F8F8F6] px-4 py-8" aria-busy="true">
        <div className="mx-auto grid max-w-[1100px] gap-8 lg:grid-cols-2">
          <div className="mx-auto w-full max-w-[400px] pt-10">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="mt-10 h-9 w-64" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-8 h-12 w-full rounded-[12px]" />
            <Skeleton className="mt-4 h-12 w-full rounded-[12px]" />
            <Skeleton className="mt-4 h-12 w-full rounded-[12px]" />
          </div>
          <Skeleton className="hidden min-h-[520px] rounded-[28px] lg:block" />
        </div>
      </div>
    );
  }

  if (variant === 'profile') {
    return (
      <div className="space-y-4" aria-busy="true" aria-live="polite">
        <Skeleton className="h-9 w-48" />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-[18px] border border-[#E7E8EC] bg-white p-5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="mt-4 h-11 w-full" />
            <Skeleton className="mt-3 h-11 w-full" />
            <Skeleton className="mt-3 h-24 w-full" />
          </div>
          <div className="rounded-[18px] border border-[#E7E8EC] bg-white p-5">
            <Skeleton className="h-5 w-28" />
            <div className="mt-4 flex flex-wrap gap-2">
              {Array.from({ length: 8 }).map((_, index) => (
                <Skeleton key={index} className="h-8 w-20 rounded-full" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Skeleton className="h-9 w-64 max-w-full" />
          <Skeleton className="mt-2 h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="hidden h-11 w-32 rounded-[12px] sm:block" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-24 rounded-[18px]" />
        <Skeleton className="h-24 rounded-[18px]" />
        <Skeleton className="h-24 rounded-[18px]" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]">
        <div className="rounded-[18px] border border-[#E7E8EC] bg-white p-4">
          <Skeleton className="h-5 w-28" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-14 w-full rounded-[14px]" />
            ))}
          </div>
        </div>
        <div className="rounded-[18px] border border-[#E7E8EC] bg-white p-5">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="mt-4 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-5/6" />
          <Skeleton className="mt-2 h-4 w-2/3" />
          <Skeleton className="mt-6 h-40 w-full rounded-[16px]" />
        </div>
      </div>
    </div>
  );
}

export function InlineLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[#2846F5]" role="status">
      <span className="draftly-inline-spinner h-4 w-4 rounded-full border-2 border-[#2846F5] border-t-transparent" />
      {label}
    </span>
  );
}
