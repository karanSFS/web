'use client';

import { GoogleButton } from '@/components/auth/AuthShell';
import { useGoogleSignIn } from '@/components/auth/useGoogleSignIn';
import { createClient } from '@/lib/supabase/client';
import { Alert, Button, Form, Input } from 'antd';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

export function LoginForm({ google }: { google: boolean }) {
  const router = useRouter();
  const search = useSearchParams();
  const requested = search.get('next') || '/overview';
  const next = requested.startsWith('/') && !requested.startsWith('//') ? requested : '/overview';
  const [error, setError] = useState<string | null>(
    search.get('error') === 'auth_callback' ? 'That sign-in link did not work. Try again.' : null,
  );
  const deleted = search.get('deleted') === '1';
  const [loading, setLoading] = useState(false);
  const googleSignIn = useGoogleSignIn(next, setError);

  async function onFinish(values: { email: string; password: string }) {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error: signError } = await supabase.auth.signInWithPassword({
      email: values.email.trim(),
      password: values.password,
    });
    setLoading(false);
    if (signError) {
      setError(signError.message);
      return;
    }
    router.push(next);
    router.refresh();
  }

  return (
    <>
      {deleted ? (
        <Alert type="success" showIcon className="mb-5" title="Your account has been successfully deleted." />
      ) : null}
      {error ? <Alert type="error" showIcon className="mb-5" title={error} /> : null}
      {google ? <GoogleButton onClick={() => void googleSignIn.start()} loading={googleSignIn.loading} /> : null}
      <Form name="login" layout="vertical" requiredMark={false} onFinish={onFinish}>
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
        <div className="mb-[7px] flex items-center justify-between">
          <label htmlFor="login_password" className="text-[14.5px] font-semibold text-[#0F1222]">
            Password
          </label>
          <Link href="/forgot-password" className="text-[13.5px] font-semibold text-[#2846F5] hover:underline">
            Forgot password?
          </Link>
        </div>
        <Form.Item name="password" rules={[{ required: true, message: 'Password is required' }]}>
          <Input.Password autoComplete="current-password" placeholder="Your password" />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={loading} className="!mt-1">
          Sign in
        </Button>
      </Form>
    </>
  );
}
