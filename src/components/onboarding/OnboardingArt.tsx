'use client';

import { motion, useReducedMotion } from 'framer-motion';

function PaperPlane({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 12 34 0 22 28 16 16Z" fill="#F8FBFF" stroke="#D7E4FF" strokeWidth="0.6" />
      <path d="M16 16 34 0 22 28Z" fill="#D9E6FF" />
      <path d="M16 16 22 28 18 18Z" fill="#B9CDFF" />
    </g>
  );
}

export function SunsetScene({ className = '' }: { className?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={`relative overflow-hidden rounded-[22px] ${className}`} aria-hidden="true">
      <svg viewBox="0 0 520 560" className="h-full w-full" role="img">
        <defs>
          <linearGradient id="sunsetSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF8B78" />
            <stop offset="55%" stopColor="#FF9A7A" />
            <stop offset="100%" stopColor="#F7B48A" />
          </linearGradient>
          <linearGradient id="lakeGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F6D48A" />
            <stop offset="40%" stopColor="#7EB7E8" />
            <stop offset="100%" stopColor="#3E7FBE" />
          </linearGradient>
        </defs>
        <rect width="520" height="560" fill="url(#sunsetSky)" />
        <ellipse cx="150" cy="92" rx="78" ry="28" fill="#FFB3A0" opacity="0.7" />
        <ellipse cx="210" cy="108" rx="54" ry="20" fill="#FFC2B0" opacity="0.65" />
        <ellipse cx="400" cy="150" rx="70" ry="24" fill="#FFB39F" opacity="0.55" />
        <circle cx="268" cy="248" r="58" fill="#FFE7A0" />
        <circle cx="268" cy="248" r="44" fill="#FFD15A" />
        <path d="M0 300 70 214 118 262 176 176 236 250 292 168 356 246 424 188 486 248 520 214 V360 H0Z" fill="#A9B8F0" />
        <path d="M176 176 196 206 156 206Z" fill="#F4F7FF" opacity="0.9" />
        <path d="M292 168 312 198 272 198Z" fill="#F4F7FF" opacity="0.9" />
        <path d="M0 332 64 250 126 304 188 228 252 300 322 220 394 296 458 236 520 292 V390 H0Z" fill="#7D93DC" />
        <path d="M0 362 78 292 148 340 214 276 292 338 368 274 448 332 520 292 V410 H0Z" fill="#5C74C8" />
        <path d="M0 404 C80 372 150 418 250 392 C350 366 420 410 520 382 V560 H0Z" fill="#3E73B4" />
        <path d="M92 430 C150 408 230 412 292 436 C340 456 318 508 246 522 C164 536 92 500 78 462 C74 446 80 436 92 430Z" fill="url(#lakeGlow)" />
        <path d="M128 456 C168 448 214 452 252 468" stroke="#FFF4C8" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
        <path d="M120 478 C164 472 214 476 258 490" stroke="#F4FBFF" strokeWidth="3.5" strokeLinecap="round" opacity="0.75" />
        <path d="M132 498 C170 494 214 498 246 508" stroke="#D7EEFF" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
        <g fill="#1E3F78">
          <path d="M28 470 48 390 68 470Z" />
          <path d="M52 486 78 392 104 486Z" />
          <path d="M86 498 108 420 130 498Z" />
          <path d="M392 486 416 392 440 486Z" />
          <path d="M426 502 452 408 478 502Z" />
          <path d="M460 490 482 414 504 490Z" />
        </g>
        <g fill="#16345F">
          <path d="M18 500 40 430 62 500Z" />
          <path d="M70 512 96 424 122 512Z" />
          <path d="M404 512 430 428 456 512Z" />
          <path d="M446 520 474 434 502 520Z" />
        </g>
        <ellipse cx="70" cy="528" rx="78" ry="28" fill="#1B3E73" />
        <ellipse cx="450" cy="532" rx="86" ry="30" fill="#1B3E73" />
        <path
          d="M78 250 C120 250 126 286 160 270 C196 252 188 300 230 286"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeDasharray="6 7"
          strokeLinecap="round"
          opacity="0.9"
        />
        <motion.g
          animate={reduce ? undefined : { x: [0, 10, 0], y: [0, -8, 0] }}
          transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <PaperPlane x={352} y={108} scale={2.1} />
        </motion.g>
      </svg>
    </div>
  );
}

export function SunsetBanner({ className = '' }: { className?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={`relative overflow-hidden rounded-[22px] ${className}`} aria-hidden="true">
      <svg viewBox="0 0 1120 240" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="bannerSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF8A76" />
            <stop offset="100%" stopColor="#F6B08A" />
          </linearGradient>
          <linearGradient id="bannerLake" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F4D48C" />
            <stop offset="100%" stopColor="#4C88C4" />
          </linearGradient>
        </defs>
        <rect width="1120" height="240" fill="url(#bannerSky)" />
        <ellipse cx="220" cy="46" rx="90" ry="22" fill="#FFB5A4" opacity="0.7" />
        <ellipse cx="860" cy="52" rx="100" ry="22" fill="#FFB8A6" opacity="0.6" />
        <circle cx="560" cy="128" r="46" fill="#FFE08A" />
        <path d="M0 132 90 78 160 120 250 62 340 118 460 54 560 116 680 58 790 120 900 70 1020 124 1120 84 V180 H0Z" fill="#7E96E0" />
        <path d="M0 156 120 108 210 150 320 96 430 148 560 100 700 150 840 104 980 148 1120 112 V196 H0Z" fill="#5E78CC" />
        <path d="M0 188 C180 160 320 200 520 176 C740 150 900 196 1120 168 V240 H0Z" fill="#3E6EAE" />
        <path d="M390 188 C470 176 560 180 640 196 C700 210 690 232 560 236 C450 238 380 216 390 188Z" fill="url(#bannerLake)" />
        <path d="M455 206 C500 200 560 202 600 212" stroke="#FFF4C8" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
        <g fill="#1B3D74">
          <path d="M18 214 42 132 66 214Z" />
          <path d="M48 222 78 128 108 222Z" />
          <path d="M92 220 116 146 140 220Z" />
          <path d="M980 220 1008 134 1036 220Z" />
          <path d="M1024 226 1054 130 1084 226Z" />
          <path d="M1060 218 1084 148 1108 218Z" />
        </g>
        <path
          d="M250 92 C310 70 340 118 400 96 C470 72 500 120 560 98 C640 74 700 118 760 94"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeDasharray="6 7"
          opacity="0.9"
        />
        <motion.g
          animate={reduce ? undefined : { x: [0, 14, 0], y: [0, -7, 0] }}
          transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
        >
          <PaperPlane x={790} y={42} scale={1.8} />
        </motion.g>
      </svg>
    </div>
  );
}

export function FolderArt() {
  const reduce = useReducedMotion();
  return (
    <div className="relative mx-auto h-[118px] w-[150px]" aria-hidden="true">
      <motion.div
        className="absolute left-8 top-1 h-[72px] w-[58px] rounded-[8px] bg-white shadow-sm ring-1 ring-[#E4E8F2]"
        animate={reduce ? undefined : { y: [0, -6, 0], rotate: [-8, -6, -8] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
      >
        <span className="mt-3 ml-2 block h-1.5 w-8 rounded bg-[#D7DDF0]" />
        <span className="mt-1.5 ml-2 block h-1.5 w-10 rounded bg-[#E4E8F4]" />
        <span className="mt-1.5 ml-2 block h-1.5 w-7 rounded bg-[#E4E8F4]" />
      </motion.div>
      <motion.div
        className="absolute right-6 top-0 h-[74px] w-[58px] rounded-[8px] bg-white shadow-sm ring-1 ring-[#E4E8F2]"
        animate={reduce ? undefined : { y: [0, -8, 0], rotate: [8, 10, 8] }}
        transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        <span className="mt-3 ml-2 block h-1.5 w-8 rounded bg-[#D7DDF0]" />
        <span className="mt-1.5 ml-2 block h-1.5 w-10 rounded bg-[#E4E8F4]" />
      </motion.div>
      <div className="absolute bottom-2 left-3 h-[62px] w-[124px] rounded-[12px] bg-[#2F6BFF] shadow-[0_10px_20px_rgba(47,107,255,0.22)]" />
      <div className="absolute bottom-[54px] left-5 h-5 w-12 rounded-t-[8px] bg-[#4C82FF]" />
      <span className="absolute left-1 top-4 text-[16px] text-[#F5C542]">✦</span>
      <span className="absolute right-2 top-6 text-[12px] text-[#F5C542]">✦</span>
    </div>
  );
}

export function ScanArt() {
  const reduce = useReducedMotion();
  return (
    <div className="relative mx-auto mt-2 h-[168px] w-[210px]" aria-hidden="true">
      <motion.div
        className="absolute left-6 top-3 h-[138px] w-[112px] rotate-[-8deg] rounded-[12px] bg-white shadow-md ring-1 ring-[#E6EAF4]"
        animate={reduce ? undefined : { y: [0, -5, 0] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute right-8 top-2 h-[142px] w-[118px] rotate-[6deg] rounded-[12px] bg-[#F7F9FF] shadow-md ring-1 ring-[#E6EAF4]"
        animate={reduce ? undefined : { y: [0, -7, 0] }}
        transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <span className="absolute left-4 top-5 h-7 w-7 rounded-full bg-[#D9E3FF]" />
        <span className="absolute left-14 top-6 h-2 w-12 rounded bg-[#D5DDF0]" />
        <span className="absolute left-14 top-11 h-2 w-9 rounded bg-[#E2E7F4]" />
        <span className="absolute left-4 top-[72px] h-2 w-[86px] rounded bg-[#E2E7F4]" />
        <span className="absolute left-4 top-[86px] h-2 w-[74px] rounded bg-[#E8ECF6]" />
        <span className="absolute left-4 top-[100px] h-2 w-[80px] rounded bg-[#E8ECF6]" />
      </motion.div>
      <motion.div
        className="absolute left-4 right-4 h-[3px] rounded-full bg-[#3B82F6] shadow-[0_0_16px_rgba(59,130,246,0.85)]"
        initial={{ top: '46%' }}
        animate={reduce ? { top: '48%' } : { top: ['22%', '74%', '22%'] }}
        transition={{ duration: 2.4, repeat: reduce ? 0 : Infinity, ease: 'easeInOut' }}
      />
      <span className="absolute left-2 top-2 text-[14px] text-[#F5C542]">✦</span>
      <span className="absolute right-3 bottom-4 text-[12px] text-[#F5C542]">✦</span>
    </div>
  );
}

export function SunriseMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 40" className="h-[30px] w-[46px] shrink-0" fill="none">
      <path d="M18 30a14 14 0 0 1 28 0Z" fill="#F97352" />
      <g stroke="#F97352" strokeWidth="4" strokeLinecap="round">
        <path d="M32 4v6" />
        <path d="M15 11l4 4" />
        <path d="M49 11l-4 4" />
        <path d="M2 30h10" />
        <path d="M52 30h10" />
      </g>
    </svg>
  );
}
