import type { ReactNode } from 'react';

export type PageScene =
  | 'overview'
  | 'answers'
  | 'profile'
  | 'resume'
  | 'projects'
  | 'experience'
  | 'education'
  | 'knowledge'
  | 'settings'
  | 'login'
  | 'signup'
  | 'verify'
  | 'recover'
  | 'reset'
  | 'upload'
  | 'analyze'
  | 'review'
  | 'details'
  | 'finish';

function Trees({ x, y, fill }: { x: number; y: number; fill: string }) {
  return (
    <g fill={fill}>
      <path d={`M${x} ${y} ${x + 16} ${y - 52} ${x + 32} ${y}Z`} />
      <path d={`M${x + 22} ${y + 6} ${x + 42} ${y - 62} ${x + 62} ${y + 6}Z`} />
      <path d={`M${x + 48} ${y + 2} ${x + 64} ${y - 44} ${x + 80} ${y + 2}Z`} />
    </g>
  );
}

function Frame({
  id,
  sky,
  children,
  tall = false,
  label,
}: {
  id: string;
  sky: [string, string];
  children: ReactNode;
  tall?: boolean;
  label: string;
}) {
  const height = tall ? 560 : 180;
  return (
    <svg
      viewBox={`0 0 960 ${height}`}
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={label}
      className="block h-full w-full"
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={sky[0]} />
          <stop offset="100%" stopColor={sky[1]} />
        </linearGradient>
      </defs>
      <rect width="960" height={height} fill={`url(#${id}-sky)`} />
      {children}
    </svg>
  );
}

function BannerScene({ scene }: { scene: PageScene }) {
  if (scene === 'profile') {
    return (
      <Frame id="profile" sky={['#F7C7B8', '#F8E2D4']} label="Profile landscape with a quiet meadow">
        <circle cx="760" cy="78" r="34" fill="#F6D27A" />
        <path d="M0 108 C140 78 250 118 390 92 C530 66 680 112 960 84 V180 H0Z" fill="#C9B6F2" />
        <path d="M0 132 C160 108 300 142 470 118 C640 96 780 136 960 112 V180 H0Z" fill="#8E78D8" />
        <path d="M0 154 C180 140 340 164 520 148 C700 132 820 160 960 146 V180 H0Z" fill="#5C4CB0" />
        <Trees x={36} y={168} fill="#2C2468" />
        <Trees x={840} y={168} fill="#2C2468" />
        <path d="M430 168 C470 150 510 150 548 168" stroke="#F6F3FF" strokeWidth="4" strokeLinecap="round" />
      </Frame>
    );
  }

  if (scene === 'resume') {
    return (
      <Frame id="resume" sky={['#FFB39A', '#F7D2B4']} label="Resume landscape with a document">
        <circle cx="180" cy="70" r="30" fill="#FFE08A" />
        <path d="M0 100 L120 62 L210 96 L320 54 L450 98 L580 58 L720 100 L860 64 L960 92 V180 H0Z" fill="#8EA0EA" />
        <path d="M0 128 L150 96 L280 130 L430 90 L590 128 L760 94 L960 124 V180 H0Z" fill="#5C74C8" />
        <path d="M0 156 C200 140 360 166 560 148 C740 132 860 160 960 146 V180 H0Z" fill="#3E5FA8" />
        <g transform="translate(620 42)">
          <rect width="92" height="112" rx="10" fill="#FFFFFF" />
          <rect x="16" y="18" width="42" height="8" rx="4" fill="#C9D4F5" />
          <rect x="16" y="36" width="60" height="6" rx="3" fill="#E2E7F6" />
          <rect x="16" y="50" width="54" height="6" rx="3" fill="#E2E7F6" />
          <rect x="16" y="64" width="48" height="6" rx="3" fill="#E2E7F6" />
          <rect x="16" y="84" width="36" height="8" rx="4" fill="#2846F5" />
        </g>
        <Trees x={28} y={170} fill="#1B3D74" />
      </Frame>
    );
  }

  if (scene === 'projects') {
    return (
      <Frame id="projects" sky={['#F6B7C8', '#F8D9C8']} label="Projects landscape with stacked panels">
        <circle cx="820" cy="64" r="28" fill="#FFD36A" />
        <path d="M0 112 C150 84 280 120 430 90 C590 60 760 116 960 86 V180 H0Z" fill="#9AA8EE" />
        <path d="M0 138 C180 116 340 146 520 122 C700 100 820 140 960 118 V180 H0Z" fill="#6A7AD4" />
        <path d="M0 160 C190 146 380 168 560 152 C740 136 860 164 960 150 V180 H0Z" fill="#4456B4" />
        <g>
          <rect x="120" y="78" width="110" height="70" rx="12" fill="#FFFFFF" opacity="0.92" />
          <rect x="148" y="62" width="110" height="70" rx="12" fill="#EEF2FF" />
          <rect x="176" y="48" width="110" height="70" rx="12" fill="#FFFFFF" />
          <rect x="194" y="66" width="54" height="8" rx="4" fill="#2846F5" />
          <rect x="194" y="82" width="72" height="6" rx="3" fill="#D5DCF4" />
        </g>
        <Trees x={820} y={170} fill="#24306E" />
      </Frame>
    );
  }

  if (scene === 'experience') {
    return (
      <Frame id="experience" sky={['#FF9F86', '#F6C7A4']} label="Experience landscape with a winding path">
        <circle cx="700" cy="72" r="32" fill="#FFD978" />
        <path d="M0 104 L140 58 L230 98 L360 50 L500 100 L640 56 L780 98 L960 62 V180 H0Z" fill="#8B9BE4" />
        <path d="M0 132 L160 98 L300 134 L460 92 L640 132 L820 96 L960 126 V180 H0Z" fill="#5D70C4" />
        <path d="M0 156 C210 140 380 166 560 148 C740 132 860 160 960 146 V180 H0Z" fill="#3D549E" />
        <path d="M80 176 C180 150 240 168 320 148 C410 126 470 160 560 140 C650 120 720 156 860 138" fill="none" stroke="#F6E7C4" strokeWidth="8" strokeLinecap="round" />
        <Trees x={40} y={172} fill="#1C3468" />
        <Trees x={840} y={172} fill="#1C3468" />
      </Frame>
    );
  }

  if (scene === 'education') {
    return (
      <Frame id="education" sky={['#B9D4F2', '#E7F1FA']} label="Education landscape with a campus building">
        <circle cx="140" cy="58" r="26" fill="#FFE39A" />
        <path d="M0 108 C160 84 300 120 470 94 C640 70 800 114 960 90 V180 H0Z" fill="#8FB4DC" />
        <path d="M0 136 C180 116 340 144 530 122 C710 102 830 138 960 118 V180 H0Z" fill="#5E88B8" />
        <path d="M0 158 C190 146 370 166 560 150 C740 136 860 162 960 148 V180 H0Z" fill="#3E6894" />
        <g transform="translate(560 58)">
          <rect x="18" y="36" width="150" height="70" rx="6" fill="#FFFFFF" />
          <path d="M8 38 L93 8 L178 38Z" fill="#2846F5" />
          <rect x="42" y="58" width="18" height="28" rx="3" fill="#D7E4F8" />
          <rect x="78" y="58" width="18" height="28" rx="3" fill="#D7E4F8" />
          <rect x="114" y="58" width="18" height="28" rx="3" fill="#D7E4F8" />
          <rect x="84" y="78" width="20" height="28" fill="#1F3AE0" />
        </g>
        <Trees x={36} y={170} fill="#244868" />
      </Frame>
    );
  }

  if (scene === 'knowledge') {
    return (
      <Frame id="knowledge" sky={['#D7C8F6', '#F3EAFB']} label="Knowledge landscape with an open book">
        <circle cx="800" cy="60" r="26" fill="#F6D27A" />
        <path d="M0 110 C150 86 290 120 450 94 C620 68 790 114 960 88 V180 H0Z" fill="#B7A6E8" />
        <path d="M0 136 C180 116 340 144 530 122 C710 102 830 140 960 118 V180 H0Z" fill="#8A74CC" />
        <path d="M0 158 C190 146 370 166 560 150 C740 136 860 162 960 148 V180 H0Z" fill="#5C489E" />
        <g transform="translate(150 62)">
          <path d="M0 28 C40 8 80 8 110 28 V86 C80 68 40 68 0 86Z" fill="#FFFFFF" />
          <path d="M110 28 C140 8 180 8 220 28 V86 C180 68 140 68 110 86Z" fill="#F7F4FF" />
          <path d="M110 28 V86" stroke="#6D4AFF" strokeWidth="3" />
          <path d="M22 44 H86" stroke="#D5CCF2" strokeWidth="4" strokeLinecap="round" />
          <path d="M22 56 H78" stroke="#E4DDF6" strokeWidth="4" strokeLinecap="round" />
          <path d="M132 44 H196" stroke="#D5CCF2" strokeWidth="4" strokeLinecap="round" />
        </g>
        <Trees x={820} y={170} fill="#322864" />
      </Frame>
    );
  }

  if (scene === 'settings') {
    return (
      <Frame id="settings" sky={['#6E7FBF', '#C9B7D8']} label="Settings landscape at dusk">
        <circle cx="780" cy="52" r="22" fill="#F4E7C2" />
        <circle cx="790" cy="46" r="16" fill="#6E7FBF" />
        <path d="M0 108 C160 86 300 118 470 92 C640 68 800 112 960 88 V180 H0Z" fill="#7C86C4" />
        <path d="M0 134 C180 114 340 142 530 120 C710 100 830 136 960 116 V180 H0Z" fill="#545E9C" />
        <path d="M0 158 C190 146 370 166 560 150 C740 136 860 162 960 148 V180 H0Z" fill="#343C72" />
        <g transform="translate(140 78)" fill="#F7F4FF">
          <circle cx="28" cy="28" r="16" fill="none" stroke="#F7F4FF" strokeWidth="6" />
          <path d="M28 4 V12 M28 44 V52 M4 28 H12 M44 28 H52 M10 10 L16 16 M40 40 L46 46 M46 10 L40 16 M16 40 L10 46" stroke="#F7F4FF" strokeWidth="4" strokeLinecap="round" />
        </g>
        <Trees x={36} y={170} fill="#22284E" />
        <Trees x={840} y={170} fill="#22284E" />
      </Frame>
    );
  }

  if (scene === 'answers') {
    return (
      <Frame id="answers" sky={['#FFC2A8', '#F8E0CC']} label="Answer library landscape with a paper plane">
        <circle cx="640" cy="86" r="30" fill="#FFE08A" />
        <path d="M0 108 C140 82 260 116 400 90 C560 62 720 114 960 86 V180 H0Z" fill="#A7B4F0" />
        <path d="M0 132 C170 112 320 142 500 118 C680 96 800 136 960 114 V180 H0Z" fill="#6D80D8" />
        <path d="M0 156 C180 144 360 164 540 148 C720 132 840 160 960 146 V180 H0Z" fill="#4458B0" />
        <path d="M180 70 C240 54 280 86 340 68" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="6 7" />
        <g transform="translate(350 42)">
          <path d="M0 16 L46 0 L30 36 L22 22Z" fill="#F8FBFF" />
          <path d="M22 22 L46 0 L30 36Z" fill="#D5E2FF" />
        </g>
        <Trees x={36} y={168} fill="#24306E" />
        <Trees x={840} y={168} fill="#24306E" />
      </Frame>
    );
  }

  return (
    <Frame id="overview" sky={['#F7B09A', '#FBE0C8']} label="Overview landscape at sunrise">
      <circle cx="720" cy="92" r="36" fill="#FFD36A" />
      <path d="M0 108 C130 80 250 112 390 86 C540 58 700 110 960 82 V180 H0Z" fill="#A9B6F7" />
      <path d="M0 132 C160 110 300 140 480 116 C660 94 790 134 960 112 V180 H0Z" fill="#6F84F3" />
      <path d="M0 154 C180 140 340 162 520 146 C700 130 820 158 960 144 V180 H0Z" fill="#3B52E2" />
      <Trees x={28} y={168} fill="#1A2678" />
      <Trees x={840} y={168} fill="#1A2678" />
    </Frame>
  );
}

function PanelScene({ scene }: { scene: PageScene }) {
  if (scene === 'signup') {
    return (
      <Frame id="signup" sky={['#FFD0B8', '#F8E6D4']} tall label="Signup landscape with a morning path">
        <circle cx="360" cy="180" r="52" fill="#FFE08A" />
        <path d="M0 280 L140 190 L230 250 L360 160 L490 250 L640 170 L780 250 L960 190 V400 H0Z" fill="#A9B8F0" />
        <path d="M0 330 L160 250 L300 320 L460 240 L640 320 L820 250 L960 310 V430 H0Z" fill="#7D93DC" />
        <path d="M0 400 C180 360 340 420 520 380 C700 340 820 410 960 370 V560 H0Z" fill="#4E78B4" />
        <path d="M420 540 C460 460 500 430 560 390 C620 350 640 300 700 270" fill="none" stroke="#F6E7C4" strokeWidth="14" strokeLinecap="round" />
        <Trees x={40} y={520} fill="#1B3D74" />
        <Trees x={780} y={520} fill="#1B3D74" />
      </Frame>
    );
  }

  if (scene === 'verify') {
    return (
      <Frame id="verify" sky={['#C9D8F8', '#F4F0FF']} tall label="Verification landscape with an envelope">
        <circle cx="700" cy="150" r="42" fill="#FFE7A0" />
        <path d="M0 270 L150 190 L250 250 L390 170 L530 250 L700 180 L840 250 L960 200 V400 H0Z" fill="#A8B8EC" />
        <path d="M0 330 L170 260 L320 330 L500 250 L690 330 L860 260 L960 310 V440 H0Z" fill="#7C8ED4" />
        <path d="M0 400 C190 360 360 420 540 380 C720 340 840 410 960 370 V560 H0Z" fill="#5168B0" />
        <g transform="translate(330 250)">
          <rect width="220" height="140" rx="16" fill="#FFFFFF" />
          <path d="M8 16 L110 86 L212 16" fill="none" stroke="#2846F5" strokeWidth="8" strokeLinejoin="round" />
          <path d="M8 124 L78 74" stroke="#C9D4F5" strokeWidth="6" />
          <path d="M212 124 L142 74" stroke="#C9D4F5" strokeWidth="6" />
        </g>
        <Trees x={48} y={520} fill="#24306E" />
      </Frame>
    );
  }

  if (scene === 'recover') {
    return (
      <Frame id="recover" sky={['#F6B7A4', '#E7D4C8']} tall label="Password recovery landscape at dusk">
        <circle cx="250" cy="170" r="46" fill="#F6C978" />
        <path d="M0 280 L130 200 L230 260 L370 170 L510 260 L670 180 L820 260 L960 200 V400 H0Z" fill="#9AA4DC" />
        <path d="M0 340 L160 270 L310 340 L490 260 L680 340 L850 270 L960 320 V450 H0Z" fill="#6C78B8" />
        <path d="M0 410 C180 370 350 430 530 390 C710 350 830 420 960 380 V560 H0Z" fill="#46548E" />
        <g transform="translate(560 300)" fill="none" stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round">
          <rect x="20" y="50" width="90" height="70" rx="12" fill="#FFFFFF" stroke="none" />
          <path d="M40 50 V36 A25 25 0 0 1 90 36 V50" />
        </g>
        <Trees x={40} y={520} fill="#243054" />
        <Trees x={780} y={520} fill="#243054" />
      </Frame>
    );
  }

  if (scene === 'reset') {
    return (
      <Frame id="reset" sky={['#B7E0D4', '#F4F7F2']} tall label="Password reset landscape with a new key">
        <circle cx="720" cy="160" r="44" fill="#FFE08A" />
        <path d="M0 275 L140 195 L240 255 L380 165 L520 255 L680 175 L830 255 L960 195 V400 H0Z" fill="#8FCBBE" />
        <path d="M0 335 L160 265 L310 335 L490 255 L680 335 L850 265 L960 315 V445 H0Z" fill="#5EA898" />
        <path d="M0 405 C180 365 350 425 530 385 C710 345 830 415 960 375 V560 H0Z" fill="#3D7C72" />
        <g transform="translate(180 300)">
          <circle cx="46" cy="46" r="28" fill="none" stroke="#FFFFFF" strokeWidth="12" />
          <path d="M70 58 L150 98" stroke="#FFFFFF" strokeWidth="12" strokeLinecap="round" />
          <path d="M122 84 L138 72" stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round" />
          <path d="M140 96 L156 84" stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round" />
        </g>
        <Trees x={760} y={520} fill="#1E4A44" />
      </Frame>
    );
  }

  if (scene === 'analyze') {
    return (
      <Frame id="analyze" sky={['#9EC4F2', '#E4F0FB']} tall label="Resume reading landscape with a scanning document">
        <circle cx="220" cy="150" r="40" fill="#FFE7A0" />
        <path d="M0 270 L140 190 L240 250 L380 160 L520 250 L680 170 L830 250 L960 190 V400 H0Z" fill="#8FB0E4" />
        <path d="M0 330 L160 260 L310 330 L490 250 L680 330 L850 260 L960 310 V440 H0Z" fill="#5E84C4" />
        <path d="M0 400 C180 360 350 420 530 380 C710 340 830 410 960 370 V560 H0Z" fill="#3C629C" />
        <g transform="translate(330 210)">
          <rect width="180" height="230" rx="16" fill="#FFFFFF" />
          <rect x="28" y="32" width="70" height="12" rx="6" fill="#C9D4F5" />
          <rect x="28" y="60" width="120" height="8" rx="4" fill="#E2E7F6" />
          <rect x="28" y="80" width="108" height="8" rx="4" fill="#E2E7F6" />
          <rect x="28" y="100" width="116" height="8" rx="4" fill="#E2E7F6" />
          <rect x="18" y="128" width="144" height="6" rx="3" fill="#2846F5" />
        </g>
        <Trees x={40} y={520} fill="#1B3D74" />
      </Frame>
    );
  }

  if (scene === 'details') {
    return (
      <Frame id="details" sky={['#F8C9A8', '#F8E8D4']} tall label="Details landscape with a notebook">
        <circle cx="700" cy="160" r="46" fill="#FFD978" />
        <path d="M0 275 L140 195 L240 255 L380 165 L520 255 L680 175 L830 255 L960 195 V400 H0Z" fill="#C4B4EE" />
        <path d="M0 335 L160 265 L310 335 L490 255 L680 335 L850 265 L960 315 V445 H0Z" fill="#8E7AD4" />
        <path d="M0 405 C180 365 350 425 530 385 C710 345 830 415 960 375 V560 H0Z" fill="#5C4CB0" />
        <g transform="translate(150 250)">
          <rect width="150" height="190" rx="14" fill="#FFFFFF" />
          <rect x="18" y="28" width="80" height="10" rx="5" fill="#6D4AFF" />
          <rect x="18" y="54" width="110" height="8" rx="4" fill="#E4DFF8" />
          <rect x="18" y="74" width="96" height="8" rx="4" fill="#E4DFF8" />
          <rect x="18" y="94" width="104" height="8" rx="4" fill="#E4DFF8" />
          <circle cx="118" cy="150" r="16" fill="#22C55E" />
        </g>
        <Trees x={760} y={520} fill="#2C2468" />
      </Frame>
    );
  }

  if (scene === 'review') {
    return (
      <Frame id="review" sky={['#FFB8A0', '#F8DCC4']} label="Review landscape with checked details">
        <circle cx="200" cy="70" r="28" fill="#FFE08A" />
        <path d="M0 104 L130 64 L220 98 L350 56 L490 100 L640 60 L790 100 L960 68 V180 H0Z" fill="#9AA8EA" />
        <path d="M0 130 L150 98 L290 132 L450 94 L620 132 L800 98 L960 126 V180 H0Z" fill="#6778CC" />
        <path d="M0 156 C190 142 370 164 560 148 C740 132 860 160 960 146 V180 H0Z" fill="#4258A8" />
        <g transform="translate(680 46)">
          <rect width="120" height="86" rx="14" fill="#FFFFFF" />
          <circle cx="28" cy="30" r="10" fill="#22C55E" />
          <rect x="48" y="26" width="54" height="8" rx="4" fill="#D5DCF4" />
          <circle cx="28" cy="56" r="10" fill="#22C55E" />
          <rect x="48" y="52" width="46" height="8" rx="4" fill="#D5DCF4" />
        </g>
        <Trees x={28} y={170} fill="#1B3D74" />
      </Frame>
    );
  }

  if (scene === 'finish') {
    return (
      <Frame id="finish" sky={['#FF9A82', '#F6C4A0']} label="Completion landscape with a paper plane">
        <circle cx="480" cy="92" r="34" fill="#FFD36A" />
        <path d="M0 108 L110 68 L190 102 L300 56 L420 102 L540 60 L670 102 L800 64 L960 98 V180 H0Z" fill="#8EA0EA" />
        <path d="M0 132 L140 100 L270 134 L420 96 L580 134 L740 100 L900 132 L960 112 V180 H0Z" fill="#5C74C8" />
        <path d="M0 156 C180 142 340 166 520 148 C700 132 820 160 960 146 V180 H0Z" fill="#3E6EAE" />
        <path d="M390 150 C450 138 530 142 590 156 C630 166 620 176 500 178 C430 178 390 164 390 150Z" fill="#7EB7E8" />
        <path d="M250 78 C320 58 370 96 440 76 C510 56 560 94 630 74" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="6 7" />
        <g transform="translate(700 36)">
          <path d="M0 14 L42 0 L28 32 L20 20Z" fill="#F8FBFF" />
          <path d="M20 20 L42 0 L28 32Z" fill="#D5E2FF" />
        </g>
        <Trees x={24} y={170} fill="#1B3D74" />
        <Trees x={840} y={170} fill="#1B3D74" />
      </Frame>
    );
  }

  if (scene === 'login') {
    return (
      <Frame id="login" sky={['#FF8B78', '#F7B48A']} tall label="Login landscape at sunset">
        <circle cx="620" cy="230" r="58" fill="#FFE7A0" />
        <circle cx="620" cy="230" r="44" fill="#FFD15A" />
        <path d="M0 300 L130 214 L220 262 L340 176 L470 250 L610 168 L760 246 L900 188 L960 214 V390 H0Z" fill="#A9B8F0" />
        <path d="M0 350 L140 270 L270 330 L420 246 L590 330 L760 250 L920 330 L960 300 V420 H0Z" fill="#7D93DC" />
        <path d="M0 420 C180 380 340 440 520 400 C700 360 820 430 960 390 V560 H0Z" fill="#3E73B4" />
        <path d="M160 470 C230 448 330 454 400 486 C450 510 420 548 330 556 C230 564 160 524 150 490Z" fill="#7EB7E8" />
        <Trees x={36} y={520} fill="#1B3D74" />
        <Trees x={800} y={524} fill="#1B3D74" />
      </Frame>
    );
  }

  return (
    <Frame id="upload" sky={['#FF8B78', '#F7B48A']} tall label="Upload landscape with mountains and a paper plane">
      <circle cx="500" cy="220" r="54" fill="#FFE7A0" />
      <path d="M0 300 L120 214 L210 262 L330 176 L460 250 L600 168 L740 246 L880 188 L960 214 V390 H0Z" fill="#A9B8F0" />
      <path d="M0 350 L130 278 L260 336 L410 252 L570 334 L740 256 L900 328 L960 300 V420 H0Z" fill="#6E86D4" />
      <path d="M0 420 C180 380 340 440 520 400 C700 360 820 430 960 390 V560 H0Z" fill="#3E6EAE" />
      <path d="M140 250 C190 250 200 286 240 270" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeDasharray="6 7" />
      <g transform="translate(680 120)">
        <path d="M0 18 L52 0 L34 40 L24 24Z" fill="#F8FBFF" />
        <path d="M24 24 L52 0 L34 40Z" fill="#D5E2FF" />
      </g>
      <Trees x={40} y={520} fill="#1B3D74" />
      <Trees x={790} y={524} fill="#1B3D74" />
    </Frame>
  );
}

export function PageArt({
  scene,
  variant = 'banner',
  className = '',
}: {
  scene: PageScene;
  variant?: 'banner' | 'panel';
  className?: string;
}) {
  const panel = variant === 'panel' || ['login', 'signup', 'verify', 'recover', 'reset', 'upload', 'analyze', 'details'].includes(scene);
  return (
    <div className={`h-full overflow-hidden ${variant === 'panel' ? 'rounded-[22px]' : 'rounded-[16px]'} ${className}`} aria-hidden="true">
      {panel && variant === 'panel' ? <PanelScene scene={scene} /> : <BannerScene scene={scene} />}
    </div>
  );
}
