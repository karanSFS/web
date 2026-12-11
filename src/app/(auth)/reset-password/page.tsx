'use client';

import { AuthShell } from '@/components/auth/AuthShell';
import { createClient } from '@/lib/supabase/client';
import { Alert, Button, Form, Input } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      setHasSession(Boolean(data.session));
      setReady(true);
    });
  }, []);

  async function onFinish(values: { password: string }) {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password: values.password });
    setLoading(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    router.push('/overview');
    router.refresh();
  }

  return (
    <AuthShell scene="reset" title="Choose a new password" subtitle="Use at least 8 characters.">
      {!ready ? <div className="h-28 animate-pulse rounded-[12px] bg-[#ECEDEF]" /> : null}
      {ready && !hasSession ? (
        <div className="space-y-3">
          <Alert
            type="error"
            showIcon
            title="This reset link is missing or expired. Request a new one."
          />
          <Link href="/forgot-password" className="inline-block text-[13px] font-medium text-[#2846F5]">
            Request a new link
          </Link>
        </div>
      ) : null}
      {ready && hasSession ? (
        <>
          {error ? <Alert type="error" showIcon className="mb-4" title={error} /> : null}
          <Form layout="vertical" requiredMark={false} onFinish={onFinish}>
            <Form.Item
              label="New password"
              name="password"
              rules={[
                { required: true, message: 'Password is required' },
                { min: 8, message: 'Use at least 8 characters' },
              ]}
            >
              <Input.Password autoComplete="new-password" placeholder="At least 8 characters" />
            </Form.Item>
            <Form.Item
              label="Confirm password"
              name="confirm"
              dependencies={['password']}
              rules={[
                { required: true, message: 'Confirm your password' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('password') === value) return Promise.resolve();
                    return Promise.reject(new Error('Passwords do not match'));
                  },
                }),
              ]}
            >
              <Input.Password autoComplete="new-password" placeholder="Repeat password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={loading}>
              Update password
            </Button>
          </Form>
        </>
      ) : null}
    </AuthShell>
  );
}
