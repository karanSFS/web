'use client';

import type { PageScene } from '@/components/art/PageArt';
import { Logo } from '@/components/brand/Logo';
import { ConfigProvider, type ThemeConfig } from 'antd';
import { motion } from 'framer-motion';
import Link from 'next/link';
import type { ReactNode } from 'react';

const AUTH_FORM_THEME: ThemeConfig = {
  components: {
    Form: { labelFontSize: 14.5, verticalLabelPadding: '0 0 7px', itemMarginBottom: 20 },
    Input: { controlHeight: 46, borderRadius: 10, colorBorder: '#D0D3DA', fontSize: 15 },
    Button: { controlHeight: 48, borderRadius: 10, fontSize: 15.5 },
  },
};

const AUTH_ART: Partial<Record<PageScene, string>> = {
  login: '/auth/sunset.jpg',
  signup: '/auth/signup.jpg',
  verify: '/auth/verify.jpg',
  recover: '/auth/recover.jpg',
  reset: '/auth/reset.jpg',
};

function SunriseMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 40"
      className="h-[30px] w-[48px] shrink-0 sm:h-[34px] sm:w-[54px]"
      fill="none"
    >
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

export function AuthShell({
  children,
  title,
  subtitle,
  footer,
  scene = 'login',
  formSide,
}: {
  children: ReactNode;
  title: string;
  subtitle: string;
  footer?: ReactNode;
  scene?: PageScene;
  formSide?: 'left' | 'right';
}) {
  const side = formSide ?? (scene === 'login' ? 'right' : 'left');
  const formRight = side === 'right';
  const art = AUTH_ART[scene] ?? AUTH_ART.login ?? '/auth/sunset.jpg';

  return (
    <div className="min-h-svh bg-[#F8F8F6] p-3 sm:p-4 lg:p-5">
      <div
        className={`mx-auto grid min-h-[calc(100svh-24px)] max-w-[1320px] sm:min-h-[calc(100svh-32px)] lg:min-h-[calc(100svh-40px)] lg:gap-8 ${
          formRight
            ? 'lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]'
            : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)]'
        }`}
      >
        <section className={`flex flex-col px-3 pt-3 sm:px-6 lg:px-8 lg:pt-4 ${formRight ? 'lg:order-2' : 'lg:order-1'}`}>
          <Link href="/" aria-label="Draftly home" className="w-fit">
            <Logo size={32} />
          </Link>

          <motion.main
            className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-center gap-3">
              <SunriseMark />
              <h1 className="m-0 text-[30px] font-extrabold leading-[1.1] tracking-[-0.035em] text-[#0F1222] sm:text-[34px]">
                {title}
              </h1>
            </div>
            <p className="mb-0 mt-3 text-[16px] leading-relaxed text-[#6B7280]">{subtitle}</p>
            <div className="mt-8">
              <ConfigProvider theme={AUTH_FORM_THEME}>{children}</ConfigProvider>
            </div>
            {footer ? <div className="mt-7 text-center text-[14.5px] text-[#4B5160]">{footer}</div> : null}
          </motion.main>
        </section>

        <aside
          aria-hidden="true"
          className={`relative hidden min-h-[640px] overflow-hidden rounded-[28px] lg:block ${formRight ? 'lg:order-1' : 'lg:order-2'}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={art} alt="" className="absolute inset-0 h-full w-full object-cover" />
        </aside>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.46a5.52 5.52 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.28a12 12 0 0 0 0 10.78l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.6 4.59 1.8l3.44-3.44A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.28 6.61l4.01 3.1C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  );
}

export function GoogleButton({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={loading}
        className="flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-[10px] border border-[#D0D3DA] bg-white text-[15px] font-semibold text-[#0F1222] transition-colors hover:border-[#2846F5] hover:bg-[#F7F8FF] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#2846F5]/30 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <GoogleMark />
        {loading ? 'Opening Google…' : 'Continue with Google'}
      </button>
      <div className="my-6 flex items-center gap-4 text-[14px] text-[#6B7280]" role="separator" aria-label="or">
        <span className="h-px flex-1 bg-[#E2E4E9]" />
        or
        <span className="h-px flex-1 bg-[#E2E4E9]" />
      </div>
    </>
  );
}
