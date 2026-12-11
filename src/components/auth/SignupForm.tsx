'use client';

import { GoogleButton } from '@/components/auth/AuthShell';
import { useGoogleSignIn } from '@/components/auth/useGoogleSignIn';
import { friendlyAuthError, markMailSent, remainingCooldown } from '@/lib/auth-email';
import { createClient } from '@/lib/supabase/client';
import { Alert, Button, Form, Input } from 'antd';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';

export function SignupForm({ google }: { google: boolean }) {
  const router = useRouter();
  const search = useSearchParams();
  const presetEmail = search.get('email') ?? '';
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  const googleSignIn = useGoogleSignIn('/overview', setError);

  async function onFinish(values: { fullName: string; email: string; password: string }) {
    if (submitting.current) return;
    const email = values.email.trim();
    const wait = remainingCooldown('signup', email);
    if (wait > 0) {
      setError(`Please wait ${Math.ceil(wait / 1000)} seconds before requesting another confirmation email.`);
      return;
    }
    submitting.current = true;
    setLoading(true);
    setError(null);
    setInfo(null);
    const gate = await fetch('/api/auth/mail-gate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, action: 'signup' }),
    });
    const gateBody = (await gate.json().catch(() => ({}))) as { error?: string };
    if (!gate.ok) {
      setLoading(false);
      submitting.current = false;
      setError(gateBody.error ?? 'Please wait before requesting another confirmation email.');
      return;
    }
    const supabase = createClient();
    const { data, error: signError } = await supabase.auth.signUp({
      email,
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
    submitting.current = false;
    if (signError) {
      setError(friendlyAuthError(signError));
      return;
    }
    markMailSent('signup', email);
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setError('If this email already has an account, sign in or reset the password.');
      return;
    }
    if (data.session) {
      router.push('/onboarding');
      router.refresh();
      return;
    }
    window.sessionStorage.setItem('draftly_verify_email', email);
    router.push('/verify-email');
  }

  return (
    <>
      {error ? <Alert type="error" showIcon className="mb-5" title={error} /> : null}
      {info ? <Alert type="success" showIcon className="mb-5" title={info} /> : null}
      {google ? <GoogleButton onClick={() => void googleSignIn.start()} loading={googleSignIn.loading} /> : null}
      <Form name="signup" layout="vertical" requiredMark={false} onFinish={onFinish} initialValues={{ email: presetEmail }}>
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
        <Button type="primary" htmlType="submit" block loading={loading} disabled={loading} className="!mt-1">
          Create account
        </Button>
      </Form>
    </>
  );
}
