import type { LucideIcon } from 'lucide-react';
import type { HTMLAttributes, ReactNode } from 'react';

export const TONES = {
  blue: { tile: '#E4EEFE', ink: '#2A63E6' },
  violet: { tile: '#ECE9FE', ink: '#5B3FD9' },
  orange: { tile: '#FFEDE3', ink: '#EA5B1C' },
  green: { tile: '#E3F5EA', ink: '#178A4A' },
  slate: { tile: '#F0F1F4', ink: '#4B5160' },
} as const;

export type Tone = keyof typeof TONES;

const TONE_ORDER: Tone[] = ['blue', 'violet', 'orange', 'green'];

export function toneFor(seed: string): Tone {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return TONE_ORDER[hash % TONE_ORDER.length];
}

export function Panel({ className = '', children, ...rest }: HTMLAttributes<HTMLElement> & { children: ReactNode }) {
  return (
    <section
      {...rest}
      className={`rounded-[18px] border border-[#E7E8EC] bg-white shadow-[0_1px_2px_rgba(15,18,34,0.04)] ${className}`}
    >
      {children}
    </section>
  );
}

export function PanelHeading({
  title,
  description,
  action,
  id,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 id={id} className="m-0 text-[19px] font-extrabold tracking-[-0.02em] text-[#0F1222]">
          {title}
        </h2>
        {description ? <p className="mb-0 mt-1 text-[14px] text-[#6B7280]">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function IconTile({
  icon: Icon,
  tone = 'blue',
  size = 48,
  label,
}: {
  icon?: LucideIcon;
  tone?: Tone;
  size?: number;
  label?: string;
}) {
  const colors = TONES[tone];
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-[14px] font-extrabold"
      style={{ width: size, height: size, background: colors.tile, color: colors.ink, fontSize: size * 0.38 }}
    >
      {Icon ? <Icon size={Math.round(size * 0.46)} strokeWidth={1.9} /> : label}
    </span>
  );
}

export function Chip({
  children,
  tone = 'slate',
  className = '',
}: {
  children: ReactNode;
  tone?: Tone | 'success' | 'muted';
  className?: string;
}) {
  const styles: Record<string, string> = {
    slate: 'bg-[#F1F2F4] text-[#3F4554]',
    blue: 'bg-[#E7EAFD] text-[#1F2A9B]',
    violet: 'bg-[#F1EBFF] text-[#5B21B6]',
    orange: 'bg-[#FFEDE3] text-[#B4410F]',
    green: 'bg-[#E3F5EA] text-[#146C3B]',
    success: 'bg-[#E3F5EA] text-[#146C3B]',
    muted: 'bg-white text-[#6B7280] ring-1 ring-inset ring-[#E2E4E9]',
  };
  return (
    <span
      className={`inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12.5px] font-semibold ${styles[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function FilterPills<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ value: T; label: string; count?: number }>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label={label}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={[
              'inline-flex h-9 items-center gap-2 rounded-full border px-4 text-[14px] font-semibold transition',
              active
                ? 'border-transparent bg-[#E7EAFD] text-[#1F2A6B]'
                : 'border-[#E2E4E9] bg-white text-[#4B5160] hover:border-[#C9CDD6]',
            ].join(' ')}
          >
            {option.label}
            {typeof option.count === 'number' ? (
              <span className={active ? 'text-[#2846F5]' : 'text-[#9AA0AC]'}>{option.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function initialsOf(text: string): string {
  return (
    text
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || '?'
  );
}
