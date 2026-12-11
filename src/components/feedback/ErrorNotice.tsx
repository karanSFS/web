import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

export function ErrorNotice({
  title = 'Something needs attention',
  message,
  action,
  className = '',
}: {
  title?: string;
  message: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`draftly-error-notice flex items-start gap-3 rounded-[16px] border border-[#F3C6CF] bg-[#FFF6F7] px-4 py-3.5 text-left shadow-[0_8px_24px_rgba(190,18,60,0.06)] ${className}`}
    >
      <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-[12px] bg-[#FFE4E9] text-[#BE123C]">
        <CircleAlert size={18} strokeWidth={2.1} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-[14.5px] font-extrabold tracking-[-0.01em] text-[#9F1239]">{title}</p>
        <p className="mb-0 mt-1 text-[13.5px] leading-relaxed text-[#6B2A3A]">{message}</p>
        {action ? <div className="mt-3 flex flex-wrap items-center gap-2">{action}</div> : null}
      </div>
    </div>
  );
}
