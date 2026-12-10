'use client';

import { createClient } from '@/lib/supabase/client';
import { Alert, App, Button, Form, Input } from 'antd';
import { useState } from 'react';

export function PasswordForm() {
  const { message } = App.useApp();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form] = Form.useForm<{ password: string; confirm: string }>();

  async function onFinish(values: { password: string; confirm: string }) {
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password: values.password });
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    message.success('Password updated.');
    form.resetFields();
  }

  return (
    <div>
      {error ? <Alert type="error" showIcon className="mb-4" title={error} /> : null}
      <Form form={form} layout="vertical" requiredMark={false} onFinish={onFinish}>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item
            label="New password"
            name="password"
            rules={[
              { required: true, message: 'Enter a new password.' },
              { min: 8, message: 'Use at least 8 characters.' },
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            label="Confirm password"
            name="confirm"
            dependencies={['password']}
            rules={[
              { required: true, message: 'Confirm your password.' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('password') === value) return Promise.resolve();
                  return Promise.reject(new Error('Passwords do not match.'));
                },
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
        </div>
        <Button htmlType="submit" loading={saving}>
          Update password
        </Button>
      </Form>
    </div>
  );
}
