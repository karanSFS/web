export default function OnboardingLoading() {
  return (
    <div className="min-h-svh bg-[#FFFcf8] px-4 pt-5">
      <div className="mx-auto flex max-w-[1180px] items-center justify-between">
        <div className="h-8 w-28 animate-pulse rounded bg-[#EEF0F4]" />
        <div className="h-8 w-36 animate-pulse rounded bg-[#EEF0F4]" />
      </div>
      <div className="mx-auto mt-6 h-10 max-w-[520px] animate-pulse rounded-full bg-[#EEF0F4]" />
      <div className="mx-auto mt-8 grid max-w-[1180px] gap-6 lg:grid-cols-2">
        <div className="min-h-[280px] animate-pulse rounded-[22px] bg-[#F3E4DC]" />
        <div className="min-h-[280px] animate-pulse rounded-[18px] bg-[#F4F6FF]" />
      </div>
    </div>
  );
}
