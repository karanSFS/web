'use client';

import { GoogleButton } from '@/components/auth/AuthShell';
import { useGoogleSignIn } from '@/components/auth/useGoogleSignIn';
import { createClient } from '@/lib/supabase/client';
import { Alert, Button, Form, Input } from 'antd';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function SignupForm({ google }: { google: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const googleSignIn = useGoogleSignIn('/overview', setError);

  async function onFinish(values: { fullName: string; email: string; password: string }) {
    setLoading(true);
    setError(null);
    setInfo(null);
    const supabase = createClient();
    const { data, error: signError } = await supabase.auth.signUp({
      email: values.email.trim(),
      password: values.password,
      options: {
        data: {
          full_name: values.fullName.trim(),
          first_name: values.fullName.trim().split(/\s+/)[0] || '',
        },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setLoading(false);
    if (signError) {
      const rateLimited =
        signError.code === 'over_email_send_rate_limit' ||
        /email rate limit exceeded/i.test(signError.message);
      setError(
        rateLimited
          ? 'Too many confirmation emails were sent recently. Wait about an hour, then create the account again.'
          : signError.message,
      );
      return;
    }
    if (data.session) {
      router.push('/overview');
      router.refresh();
      return;
    }
    setInfo('Check your email to confirm, then sign in.');
  }

  return (
    <>
      {error ? <Alert type="error" showIcon className="mb-5" title={error} /> : null}
      {info ? <Alert type="success" showIcon className="mb-5" title={info} /> : null}
      {google ? <GoogleButton onClick={() => void googleSignIn.start()} loading={googleSignIn.loading} /> : null}
      <Form name="signup" layout="vertical" requiredMark={false} onFinish={onFinish}>
        <Form.Item label="Full name" name="fullName" rules={[{ required: true, message: 'Name is required' }]}>
          <Input autoComplete="name" placeholder="Your full name" />
        </Form.Item>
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
        <Form.Item
          label="Password"
          name="password"
          extra="Use at least 8 characters."
          rules={[
            { required: true, message: 'Password is required' },
            { min: 8, message: 'Use at least 8 characters' },
          ]}
        >
          <Input.Password autoComplete="new-password" placeholder="Create a password" />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={loading} className="!mt-1">
          Create account
        </Button>
      </Form>
    </>
  );
}
