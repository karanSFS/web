'use client';

import { AuthShell } from '@/components/auth/AuthShell';
import { createClient } from '@/lib/supabase/client';
import { Alert, Button, Form, Input } from 'antd';
import Link from 'next/link';
import { useState } from 'react';

export default function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onFinish(values: { email: string }) {
    setLoading(true);
    setError(null);
    setInfo(null);
    const supabase = createClient();
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(values.email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    setLoading(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }
    setInfo('If that email is registered, a reset link is on its way.');
  }

  return (
    <AuthShell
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
