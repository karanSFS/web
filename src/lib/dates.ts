function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const d = parts ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])) : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatMonth(value: string | null | undefined): string {
  if (!value) return '';
  const d = parseDate(value);
  if (!d) return value;
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function dateRange(
  start: string | null | undefined,
  end: string | null | undefined,
  current?: boolean,
): string {
  const a = formatMonth(start);
  const b = current ? 'Present' : formatMonth(end);
  if (!a && !b) return '';
  return [a, b].filter(Boolean).join(' – ');
}

export function duration(
  start: string | null | undefined,
  end: string | null | undefined,
  current?: boolean,
  now: Date = new Date(),
): string {
  const from = parseDate(start);
  const to = current ? now : parseDate(end);
  if (!from || !to || to < from) return '';
  const months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth()) + 1;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [];
  if (years) parts.push(`${years} yr${years === 1 ? '' : 's'}`);
  if (rest) parts.push(`${rest} mo${rest === 1 ? '' : 's'}`);
  return parts.join(' ');
}
