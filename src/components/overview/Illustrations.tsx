type GreetingIconProps = { period: 'morning' | 'afternoon' | 'evening' | null };

export function GreetingIcon({ period }: GreetingIconProps) {
  if (period === 'evening') {
    return (
      <svg width="58" height="44" viewBox="0 0 58 44" fill="none" aria-hidden="true" className="shrink-0">
        <path
          d="M34 6a16 16 0 1 0 14 22.5A13 13 0 0 1 34 6Z"
          fill="#7C3AED"
        />
        <path d="M12 9v6M9 12h6" stroke="#A78BFA" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M50 4v4M48 6h4" stroke="#C4B5FD" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width="62" height="44" viewBox="0 0 62 44" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M17 36a14 14 0 0 1 28 0Z" fill="#FF6B3D" />
      <g stroke="#FF6B3D" strokeWidth="3.4" strokeLinecap="round">
        <path d="M31 4v8" />
        <path d="M13.5 11.5l5 5" />
        <path d="M48.5 11.5l-5 5" />
        <path d="M2.5 30h8" />
        <path d="M51.5 30h8" />
        <path d="M14 41h34" />
      </g>
    </svg>
  );
}

function pine(x: number, base: number, h: number) {
  const tiers = [0, 0.28, 0.52];
  return tiers
    .map((offset, index) => {
      const top = base - h + offset * h;
      const half = h * (0.14 + index * 0.06);
      const bottom = top + h * 0.48;
      return `M${x} ${top} L${x - half} ${bottom} L${x + half} ${bottom} Z`;
    })
    .join(' ')
    .concat(` M${x - 1.5} ${base - h * 0.06} h3 v${h * 0.08} h-3 Z`);
}

export function LandscapeBanner({ className = '' }: { className?: string }) {
  const trees: Array<[number, number, number]> = [
    [28, 160, 34],
    [52, 160, 52],
    [74, 160, 40],
    [96, 160, 30],
    [704, 160, 42],
    [730, 160, 58],
    [756, 160, 36],
    [780, 160, 46],
  ];

  return (
    <svg
      viewBox="0 0 800 160"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Decorative mountain landscape at sunset"
      className={`block h-full w-full ${className}`}
    >
      <defs>
        <linearGradient id="draftly-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F49A8C" />
          <stop offset="55%" stopColor="#F8B6A0" />
          <stop offset="100%" stopColor="#FCD7BC" />
        </linearGradient>
        <linearGradient id="draftly-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDE58A" />
          <stop offset="100%" stopColor="#FBCB5C" />
        </linearGradient>
      </defs>
      <rect width="800" height="160" fill="url(#draftly-sky)" />
      <g fill="#FFFFFF" opacity="0.28">
        <ellipse cx="120" cy="26" rx="70" ry="9" />
        <ellipse cx="190" cy="40" rx="44" ry="6" />
        <ellipse cx="470" cy="20" rx="90" ry="8" />
        <ellipse cx="690" cy="34" rx="60" ry="7" />
      </g>
      <circle cx="590" cy="112" r="50" fill="url(#draftly-sun)" />
      <path
        d="M0 112 C70 86 130 92 196 104 C262 78 326 68 404 94 C470 74 540 84 610 102 C680 82 740 86 800 96 L800 160 L0 160 Z"
        fill="#A9B6F7"
      />
      <path
        d="M0 128 C60 108 122 104 184 120 C248 100 304 104 366 124 C432 106 500 110 566 128 C640 108 720 106 800 120 L800 160 L0 160 Z"
        fill="#6F84F3"
      />
      <path
        d="M0 144 C90 126 172 130 262 144 C342 130 424 128 504 145 C584 132 684 128 800 140 L800 160 L0 160 Z"
        fill="#3B52E2"
      />
      <path d={trees.map(([x, base, h]) => pine(x, base, h)).join(' ')} fill="#1A2678" />
    </svg>
  );
}
