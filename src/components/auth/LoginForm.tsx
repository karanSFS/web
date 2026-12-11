'use client';

import { GoogleButton } from '@/components/auth/AuthShell';
import { useGoogleSignIn } from '@/components/auth/useGoogleSignIn';
import { friendlyAuthError } from '@/lib/auth-email';
import { needsOnboarding } from '@/lib/onboarding';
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
    const { data, error: signError } = await supabase.auth.signInWithPassword({
      email: values.email.trim(),
      password: values.password,
    });
    if (signError) {
      setLoading(false);
      if (signError.code === 'email_not_confirmed' || /email not confirmed/i.test(signError.message)) {
        window.sessionStorage.setItem('draftly_verify_email', values.email.trim());
        router.push('/verify-email');
        return;
      }
      setError(friendlyAuthError(signError));
      return;
    }
    const userId = data.user?.id;
    const { data: profile } = userId
      ? await supabase.from('profiles').select('onboarding_status, onboarding_skipped').eq('user_id', userId).maybeSingle()
      : { data: null };
    setLoading(false);
    if (needsOnboarding(profile)) {
      document.cookie = `draftly_next=${encodeURIComponent(next)}; Path=/; Max-Age=3600; SameSite=Lax`;
      router.push('/onboarding');
    } else {
      router.push(next);
    }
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
