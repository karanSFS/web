'use client';

import { AuthShell } from '@/components/auth/AuthShell';
import { friendlyAuthError, markMailSent, remainingCooldown } from '@/lib/auth-email';
import { createClient } from '@/lib/supabase/client';
import { Alert, Button, Form, Input } from 'antd';
import Link from 'next/link';
import { useState } from 'react';

export default function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onFinish(values: { email: string }) {
    const email = values.email.trim();
    const wait = remainingCooldown('recover', email);
    if (wait > 0) {
      setError(`Please wait ${Math.ceil(wait / 1000)} seconds before requesting another reset email.`);
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    const gate = await fetch('/api/auth/mail-gate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, action: 'recover' }),
    });
    const gateBody = (await gate.json().catch(() => ({}))) as { error?: string };
    if (!gate.ok) {
      setLoading(false);
      setError(gateBody.error ?? 'Please wait before requesting another reset email.');
      return;
    }
    const supabase = createClient();
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    setLoading(false);
    if (resetError) {
      setError(friendlyAuthError(resetError));
      return;
    }
    markMailSent('recover', email);
    setInfo('If that email is registered, a reset link is on its way.');
  }

  return (
    <AuthShell
      scene="recover"
      title="Reset password"
      subtitle="Enter your account email and we will send a reset link."
      footer={
        <>
          Remembered it?{' '}
          <Link href="/login" className="font-semibold text-[#2846F5] hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {error ? <Alert type="error" showIcon className="mb-5" title={error} /> : null}
      {info ? <Alert type="success" showIcon className="mb-5" title={info} /> : null}
      <Form layout="vertical" requiredMark={false} onFinish={onFinish}>
        <Form.Item
          label="Email address"
          name="email"
          rules={[
            { required: true, message: 'Email is required' },
            { type: 'email', message: 'Enter a valid email' },
          ]}
        >
          <Input autoComplete="email" placeholder="you@example.com" />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={loading} className="!mt-1">
          Send reset link
        </Button>
      </Form>
    </AuthShell>
  );
}
