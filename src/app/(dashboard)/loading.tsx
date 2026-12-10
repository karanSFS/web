export default function DashboardLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div className="h-10 w-80 max-w-full animate-pulse rounded-[12px] bg-[#ECEDEF]" />
      <div className="h-6 w-40 animate-pulse rounded-[10px] bg-[#ECEDEF]" />
      <div className="grid gap-5 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
        <div className="h-[420px] animate-pulse rounded-[18px] bg-[#ECEDEF]" />
        <div className="h-[420px] animate-pulse rounded-[18px] bg-[#ECEDEF]" />
      </div>
    </div>
  );
}
