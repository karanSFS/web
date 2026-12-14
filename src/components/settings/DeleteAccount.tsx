'use client';

import { createClient } from '@/lib/supabase/client';
import { Alert, Button, Input, Modal } from 'antd';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

const CONFIRMATION_MESSAGE =
  'Are you sure you want to delete your account? Your profile, resumes, projects, professional information, saved answers and AI knowledge base will be permanently deleted. This action cannot be undone.';

export function DeleteAccount({
  usesPassword,
  usesGoogle,
  googleEnabled,
  googleReauthenticated,
}: {
  usesPassword: boolean;
  usesGoogle: boolean;
  googleEnabled: boolean;
  googleReauthenticated: boolean;
}) {
  const search = useSearchParams();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordLocked, setPasswordLocked] = useState(true);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reauthenticated = usesPassword ? password.length > 0 : googleReauthenticated;

  useEffect(() => {
    if (search.get('delete_reauth') === '1') setOpen(true);
  }, [search]);

  // Block browser / password-manager autofill on this destructive confirmation field.
  useEffect(() => {
    if (!open) return;
    setPassword('');
    setPasswordLocked(true);
    const clear = window.setTimeout(() => setPassword(''), 50);
    return () => window.clearTimeout(clear);
  }, [open]);

  function close() {
    if (busy) return;
    setOpen(false);
    setPassword('');
    setPasswordLocked(true);
    setConfirmation('');
    setError(null);
  }

  async function startGoogleReauth() {
    setGoogleBusy(true);
    setError(null);
    const started = await fetch('/api/account/reauth', { method: 'POST' });
    const payload = (await started.json().catch(() => ({}))) as { error?: string };
    if (!started.ok) {
      setGoogleBusy(false);
      setError(payload.error ?? 'Google reauthentication could not be started.');
      return;
    }
    const supabase = createClient();
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent('/settings?delete_reauth=1')}`,
        queryParams: { prompt: 'login' },
      },
    });
    if (oauthError) {
      setGoogleBusy(false);
      setError('Google reauthentication is unavailable right now.');
    }
  }

  async function deleteAccount() {
    if (busy || confirmation.trim() !== 'DELETE' || !reauthenticated) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: confirmation.trim(), password: usesPassword ? password : undefined }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; ok?: boolean };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? 'Account deletion failed. You can try again.');
        setBusy(false);
        return;
      }
      const supabase = createClient();
      try {
        await supabase.auth.signOut({ scope: 'global' });
      } catch {
        // The session is already invalid after deletion.
      }
      sessionStorage.clear();
      window.location.assign('/login?deleted=1');
    } catch {
      setError('Account deletion failed. Check your connection and try again.');
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 border-t border-[#F0D5D2] pt-6">
      <p className="m-0 text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#B42318]">Danger Zone</p>
      <h3 className="mb-0 mt-3 text-[15px] font-bold text-[#0F1222]">Delete account</h3>
      <p className="mb-4 mt-1 text-[14px] leading-relaxed text-[#6B7280]">
        Permanently delete your Draftly account, profile, resumes, and saved information. This cannot be undone.
      </p>
      <Button
        danger
        onClick={() => setOpen(true)}
        className="!border-[#D92D20] !bg-white !text-[#D92D20] hover:!border-[#B42318] hover:!text-[#B42318]"
      >
        Delete account
      </Button>

      <Modal
        open={open}
        onCancel={close}
        footer={null}
        centered
        destroyOnHidden
        title={<span className="text-[18px] font-extrabold tracking-[-0.02em] text-[#0F1222]">Delete account</span>}
        style={{ borderRadius: 16 }}
        maskClosable={!busy}
        keyboard={!busy}
      >
        <p className="mb-4 mt-2 text-[14.5px] leading-relaxed text-[#3F4554]">{CONFIRMATION_MESSAGE}</p>
        <p className="mb-4 text-[13.5px] leading-relaxed text-[#6B7280]">
          Chrome extension sign-in, cached answers, and account drafts on this browser are cleared when the extension
          reconnects. Anonymous form drafts stay on the device until you clear them from the extension popup. An
          offline browser cannot be cleared remotely until it reconnects.
        </p>

        {error ? <Alert type="error" showIcon className="mb-4" title={error} /> : null}
        {search.get('delete_reauth') === 'error' ? (
          <Alert type="error" showIcon className="mb-4" title="Google reauthentication did not finish. Try again." />
        ) : null}

        {usesPassword ? (
          <label className="mb-4 block">
            <span className="mb-1.5 block text-[14px] font-semibold text-[#0F1222]">Current password</span>
            <Input.Password
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              onFocus={() => setPasswordLocked(false)}
              readOnly={passwordLocked}
              name="draftly-delete-account-password"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              data-1p-ignore="true"
              data-lpignore="true"
              data-form-type="other"
              placeholder="Enter your password"
              disabled={busy}
            />
          </label>
        ) : usesGoogle ? (
          <div className="mb-4 rounded-[12px] bg-[#F6F7F9] p-4">
            <p className="mb-3 mt-0 text-[14px] text-[#3F4554]">
              {googleReauthenticated
                ? 'Google sign-in confirmed. You can continue.'
                : 'Confirm it is you by signing in with Google again.'}
            </p>
            <Button onClick={() => void startGoogleReauth()} loading={googleBusy} disabled={busy || !googleEnabled}>
              {googleReauthenticated ? 'Reauthenticate with Google again' : 'Reauthenticate with Google'}
            </Button>
            {!googleEnabled ? (
              <p className="mb-0 mt-2 text-[13px] text-[#B42318]">Google sign-in is not configured for this workspace.</p>
            ) : null}
          </div>
        ) : (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            title="Reauthenticate with your current sign-in method before deleting this account."
          />
        )}

        <label className="mb-5 block">
          <span className="mb-1.5 block text-[14px] font-semibold text-[#0F1222]">Type DELETE to confirm</span>
          <Input
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            placeholder="DELETE"
            autoComplete="off"
            disabled={busy}
            aria-label="Type DELETE to confirm"
          />
        </label>

        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button
            danger
            type="primary"
            className="!border-[#D92D20] !bg-[#D92D20] !text-white hover:!border-[#B42318] hover:!bg-[#B42318]"
            loading={busy}
            disabled={busy || confirmation.trim() !== 'DELETE' || !reauthenticated}
            onClick={() => void deleteAccount()}
          >
            {busy ? 'Deleting account…' : 'Delete account'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
