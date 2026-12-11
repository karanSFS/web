'use client';

import { AuthShell } from '@/components/auth/AuthShell';
import { friendlyAuthError, markMailSent, maskEmail, remainingCooldown } from '@/lib/auth-email';
import { createClient } from '@/lib/supabase/client';
import { Alert, Button, Form, Input } from 'antd';
import { motion, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function VerifyEmailPage() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [email, setEmail] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    const stored = window.sessionStorage.getItem('draftly_verify_email') ?? '';
    setEmail(stored);
    const local = stored ? Math.ceil(remainingCooldown('signup', stored) / 1000) : 0;
    setSeconds(local || 60);
    void fetch('/api/auth/mail-gate')
      .then((response) => response.json())
      .then((body: { retryAfter?: number }) => {
        if (body.retryAfter) setSeconds(body.retryAfter);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);

  async function resend() {
    if (!email || seconds > 0 || busy) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    const gate = await fetch('/api/auth/mail-gate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, action: 'resend' }),
    });
    const gateBody = (await gate.json().catch(() => ({}))) as { error?: string; retryAfter?: number };
    if (!gate.ok) {
      setBusy(false);
      setSeconds(gateBody.retryAfter ?? 60);
      setError(gateBody.error ?? 'Please wait before requesting another email.');
      return;
    }
    const supabase = createClient();
    const { error: resendError } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    if (resendError) {
      setError(friendlyAuthError(resendError));
      return;
    }
    markMailSent('signup', email);
    setSeconds(60);
    setInfo('A new confirmation email is on its way.');
  }

  async function changeEmail(values: { email: string }) {
    const next = values.email.trim();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { error: updateError } = await supabase.auth.updateUser({ email: next });
      setBusy(false);
      if (updateError) {
        setError(friendlyAuthError(updateError));
        return;
      }
      window.sessionStorage.setItem('draftly_verify_email', next);
      setEmail(next);
      setChanging(false);
      setSeconds(60);
      setInfo('Check the new address for a confirmation email.');
      return;
    }
    setBusy(false);
    window.sessionStorage.setItem('draftly_verify_email', next);
    router.push(`/signup?email=${encodeURIComponent(next)}`);
  }

  return (
    <AuthShell
      scene="verify"
      title="Check your email"
      subtitle={email ? `We sent a confirmation link to ${maskEmail(email)}.` : 'Confirm your email to continue to onboarding.'}
      footer={
        <>
          Already confirmed?{' '}
          <Link href="/login" className="font-semibold text-[#2846F5] hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <div className="mb-6 flex justify-center">
        <motion.div
          aria-hidden="true"
          className="grid h-20 w-20 place-items-center rounded-[22px] bg-[#EEF2FF] text-[#2846F5]"
          animate={reduce ? undefined : { y: [0, -6, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        >
          <svg viewBox="0 0 48 48" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="2.2">
            <rect x="6" y="12" width="36" height="24" rx="4" />
            <path d="M8 14l16 12 16-12" />
          </svg>
        </motion.div>
      </div>
      {error ? <Alert type="error" showIcon className="mb-4" title={error} /> : null}
      {info ? <Alert type="success" showIcon className="mb-4" title={info} /> : null}
      <Button
        type="primary"
        block
        disabled={seconds > 0 || busy || !email}
        loading={busy}
        onClick={() => void resend()}
        className="disabled:!bg-[#2846F5] disabled:!text-white disabled:!opacity-100"
      >
        {seconds > 0 ? `Resend in ${seconds}s` : 'Resend confirmation email'}
      </Button>
      <button type="button" className="mt-4 w-full text-[14px] font-semibold text-[#2846F5]" onClick={() => setChanging((value) => !value)}>
        Change email
      </button>
      {changing ? (
        <Form layout="vertical" requiredMark={false} className="mt-4" onFinish={(values) => void changeEmail(values)}>
          <Form.Item
            label="New email address"
            name="email"
            rules={[
              { required: true, message: 'Email is required' },
              { type: 'email', message: 'Enter a valid email' },
            ]}
          >
            <Input autoComplete="email" placeholder="you@example.com" />
          </Form.Item>
          <Button htmlType="submit" block loading={busy}>
            Use this email
          </Button>
        </Form>
      ) : null}
    </AuthShell>
  );
}
