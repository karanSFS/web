'use client';

import { DeleteAccount } from '@/components/settings/DeleteAccount';
import { PasswordForm } from '@/components/settings/PasswordForm';
import { Suspense } from 'react';
import { Chip, Panel, PanelHeading } from '@/components/ui/primitives';
import type { AnswerTone, ExtensionConnection, UserSettings } from '@/lib/database.types';
import { createClient } from '@/lib/supabase/client';
import { App, Button, InputNumber, Popconfirm, Slider, Switch } from 'antd';
import { Check, LockKeyhole, LogOut, Puzzle, ShieldCheck, SlidersHorizontal, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

type Prefs = Pick<UserSettings, 'answer_tone' | 'default_char_limit' | 'allow_ai_drafting' | 'include_contact_in_ai'>;

const TONES: Array<{ value: AnswerTone; label: string; hint: string }> = [
  { value: 'professional', label: 'Professional', hint: 'Clear and polished' },
  { value: 'friendly', label: 'Friendly', hint: 'Warm and personable' },
  { value: 'concise', label: 'Concise', hint: 'Short and direct' },
];

function lastActive(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const SECTIONS = [
  { id: 'account', label: 'Account', icon: UserRound },
  { id: 'answers', label: 'Answer preferences', icon: SlidersHorizontal },
  { id: 'privacy', label: 'Privacy', icon: ShieldCheck },
  { id: 'extension', label: 'Chrome extension', icon: Puzzle },
  { id: 'sessions', label: 'Sessions', icon: LockKeyhole },
];

export function SettingsView({
  userId,
  email,
  initial,
  aiConfigured,
  extensions,
  usesPassword,
  usesGoogle,
  googleEnabled,
  googleReauthenticated,
}: {
  userId: string;
  email: string;
  initial: Prefs;
  aiConfigured: boolean;
  extensions: ExtensionConnection[];
  usesPassword: boolean;
  usesGoogle: boolean;
  googleEnabled: boolean;
  googleReauthenticated: boolean;
}) {
  const [connections, setConnections] = useState(extensions);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const router = useRouter();
  const { message } = App.useApp();
  const [saved, setSaved] = useState<Prefs>(initial);
  const [prefs, setPrefs] = useState<Prefs>(initial);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState<keyof Prefs | null>(null);

  const answersDirty =
    prefs.answer_tone !== saved.answer_tone || prefs.default_char_limit !== saved.default_char_limit;

  async function persist(patch: Partial<Prefs>) {
    const supabase = createClient();
    return supabase
      .from('user_settings')
      .upsert({ user_id: userId, ...saved, ...patch }, { onConflict: 'user_id' })
      .select('answer_tone, default_char_limit, allow_ai_drafting, include_contact_in_ai')
      .single();
  }

  async function saveAnswers() {
    setSavingPrefs(true);
    const { data, error } = await persist({
      answer_tone: prefs.answer_tone,
      default_char_limit: prefs.default_char_limit,
    });
    setSavingPrefs(false);
    if (error || !data) {
      message.error(error?.message ?? 'Could not save preferences.');
      return;
    }
    setSaved(data);
    setPrefs((p) => ({ ...p, ...data }));
    message.success('Answer preferences saved');
  }

  async function togglePrivacy(key: 'allow_ai_drafting' | 'include_contact_in_ai', value: boolean) {
    setPrivacyBusy(key);
    setPrefs((p) => ({ ...p, [key]: value }));
    const { data, error } = await persist({ [key]: value });
    setPrivacyBusy(null);
    if (error || !data) {
      setPrefs((p) => ({ ...p, [key]: !value }));
      message.error(error?.message ?? 'Could not update privacy setting.');
      return;
    }
    setSaved(data);
    message.success('Privacy setting saved');
  }

  async function disconnect(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from('extension_connections').delete().eq('id', id).eq('user_id', userId);
    if (error) {
      message.error(error.message);
      return;
    }
    setConnections((list) => list.filter((c) => c.id !== id));
    message.success('Browser disconnected');
    router.refresh();
  }

  async function signOutEverywhere() {
    const supabase = createClient();
    const { error } = await supabase.auth.signOut({ scope: 'global' });
    if (error) {
      message.error(error.message);
      return;
    }
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Settings sections" className="hidden lg:block">
        <ul className="sticky top-6 m-0 list-none space-y-1 p-0">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            return (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="flex h-11 items-center gap-3 rounded-[12px] px-3.5 text-[14.5px] font-semibold text-[#4B5160] transition hover:bg-white hover:text-[#0F1222]"
                >
                  <Icon size={18} /> {s.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="min-w-0 space-y-5">
        <Panel id="account" className="scroll-mt-6 p-5 sm:p-6">
          <PanelHeading title="Account" description="Your sign-in details." />
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[#F6F7F9] p-4">
            <div className="min-w-0">
              <p className="m-0 text-[12.5px] font-semibold text-[#6B7280]">Email</p>
              <p className="m-0 truncate text-[15px] font-bold">{email}</p>
            </div>
            <Link href="/profile" className="text-[14px] font-semibold text-[#2846F5]">
              Edit profile
            </Link>
          </div>
          <p className="mb-3 mt-6 text-[15px] font-bold">Change password</p>
          <PasswordForm />
          <Suspense fallback={null}>
            <DeleteAccount
              usesPassword={usesPassword}
              usesGoogle={usesGoogle}
              googleEnabled={googleEnabled}
              googleReauthenticated={googleReauthenticated}
            />
          </Suspense>
        </Panel>

        <Panel id="answers" className="scroll-mt-6 p-5 sm:p-6">
          <PanelHeading
            title="Answer preferences"
            description="Defaults for answers Draftly drafts for you."
            action={
              answersDirty ? (
                <Button type="primary" loading={savingPrefs} onClick={() => void saveAnswers()}>
                  Save preferences
                </Button>
              ) : (
                <Chip tone="success">
                  <Check size={13} strokeWidth={2.6} /> Saved
                </Chip>
              )
            }
          />
          <p className="mb-3 mt-6 text-[14px] font-bold">Tone</p>
          <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Answer tone">
            {TONES.map((tone) => {
              const active = prefs.answer_tone === tone.value;
              return (
                <button
                  key={tone.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPrefs((p) => ({ ...p, answer_tone: tone.value }))}
                  className={[
                    'rounded-[14px] border p-4 text-left transition',
                    active
                      ? 'border-[#2846F5] bg-[#F5F7FF] shadow-[0_0_0_3px_rgba(40,70,245,0.1)]'
                      : 'border-[#E7E8EC] bg-white hover:border-[#C9CDD6]',
                  ].join(' ')}
                >
                  <span className="flex items-center justify-between">
                    <span className="text-[15px] font-bold">{tone.label}</span>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full ${active ? 'bg-[#2846F5] text-white' : 'border-2 border-[#D4D8E0]'}`}
                    >
                      {active ? <Check size={12} strokeWidth={3} /> : null}
                    </span>
                  </span>
                  <span className="mt-1 block text-[13.5px] text-[#6B7280]">{tone.hint}</span>
                </button>
              );
            })}
          </div>

          <div className="mb-2 mt-6 flex items-center justify-between gap-3">
            <p className="m-0 text-[14px] font-bold">Default character limit</p>
            <InputNumber
              min={100}
              max={5000}
              step={50}
              value={prefs.default_char_limit}
              onChange={(value) => setPrefs((p) => ({ ...p, default_char_limit: Number(value) || 100 }))}
              aria-label="Default character limit"
              className="!w-[120px]"
            />
          </div>
          <Slider
            min={100}
            max={5000}
            step={50}
            value={prefs.default_char_limit}
            onChange={(value) => setPrefs((p) => ({ ...p, default_char_limit: value }))}
            tooltip={{ formatter: (v) => `${v} characters` }}
          />
          <p className="m-0 text-[13px] text-[#9AA0AC]">Used when an application field does not state its own limit.</p>
        </Panel>

        <Panel id="privacy" className="scroll-mt-6 p-5 sm:p-6">
          <PanelHeading
            title="Privacy"
            description="Control what Draftly may use when drafting answers."
            action={
              aiConfigured ? (
                <Chip tone="success">
                  <Check size={13} strokeWidth={2.6} /> AI service connected
                </Chip>
              ) : (
                <Chip tone="muted">AI service not set up</Chip>
              )
            }
          />
          <ul className="m-0 mt-4 list-none divide-y divide-[#EEF0F3] p-0">
            <li className="flex items-start justify-between gap-4 py-4">
              <div>
                <p className="m-0 text-[15px] font-bold">Use approved stories for AI drafting</p>
                <p className="m-0 mt-1 text-[14px] text-[#6B7280]">
                  When off, no project story is sent for drafting, even if it is approved.
                </p>
              </div>
              <Switch
                checked={prefs.allow_ai_drafting}
                loading={privacyBusy === 'allow_ai_drafting'}
                onChange={(v) => void togglePrivacy('allow_ai_drafting', v)}
                aria-label="Use approved stories for AI drafting"
              />
            </li>
            <li className="flex items-start justify-between gap-4 py-4">
              <div>
                <p className="m-0 text-[15px] font-bold">Include contact details in AI drafts</p>
                <p className="m-0 mt-1 text-[14px] text-[#6B7280]">
                  Your phone number and links are left out of drafting requests unless this is on.
                </p>
              </div>
              <Switch
                checked={prefs.include_contact_in_ai}
                loading={privacyBusy === 'include_contact_in_ai'}
                onChange={(v) => void togglePrivacy('include_contact_in_ai', v)}
                aria-label="Include contact details in AI drafts"
              />
            </li>
          </ul>
          <div className="mt-2 flex items-start gap-3 rounded-[14px] bg-[#E3F5EA] p-4 text-[14px] text-[#14532D]">
            <LockKeyhole size={18} className="mt-0.5 shrink-0" />
            <span>
              Form drafts saved by the Chrome extension stay on your device. They are never uploaded to your Draftly
              account, and Draftly never submits an application for you.
            </span>
          </div>
        </Panel>

        <Panel id="extension" className="scroll-mt-6 p-5 sm:p-6">
          <PanelHeading
            title="Chrome extension"
            description="Recovers long forms and brings your answer library to every application."
            action={
              connections.length ? (
                <Chip tone="success">
                  <Check size={13} strokeWidth={2.6} /> Linked
                </Chip>
              ) : (
                <Chip tone="orange">
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" /> Not linked
                </Chip>
              )
            }
          />
          {connections.length ? (
            <ul className="m-0 mt-5 list-none space-y-2 p-0" aria-label="Linked browsers">
              {connections.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[#F6F7F9] p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E4EEFE] text-[#2A63E6]">
                      <Puzzle size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="m-0 text-[15px] font-bold">
                        {c.browser} · v{c.extension_version}
                      </p>
                      <p className="m-0 text-[13.5px] text-[#6B7280]">
                        {mounted ? `Last active ${lastActive(c.last_seen_at)}` : 'Linked'}
                      </p>
                    </div>
                  </div>
                  <Popconfirm
                    title="Disconnect this browser?"
                    description="The extension signs out the next time it is used. Local form drafts stay on that device."
                    okText="Disconnect"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => void disconnect(c.id)}
                  >
                    <Button>Disconnect</Button>
                  </Popconfirm>
                </li>
              ))}
            </ul>
          ) : null}
          <ol className="m-0 mt-5 list-none space-y-3 p-0">
            {[
              <>
                Build the extension with <code className="rounded-[6px] bg-[#F1F2F4] px-1.5 py-0.5 text-[13px]">npm run build:extension</code>.
              </>,
              <>
                Open <code className="rounded-[6px] bg-[#F1F2F4] px-1.5 py-0.5 text-[13px]">chrome://extensions</code>, turn on Developer
                mode, choose <span className="font-semibold">Load unpacked</span>, and select{' '}
                <code className="rounded-[6px] bg-[#F1F2F4] px-1.5 py-0.5 text-[13px]">extension/dist</code>.
              </>,
              <>Click the Draftly button in the toolbar and sign in with this account.</>,
            ].map((content, index) => (
              <li key={index} className="flex gap-3 text-[14.5px] leading-relaxed text-[#3F4554]">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E7EAFD] text-[13px] font-extrabold text-[#2846F5]">
                  {index + 1}
                </span>
                <span className="pt-0.5">{content}</span>
              </li>
            ))}
          </ol>
          <p className="mb-0 mt-4 text-[13.5px] text-[#9AA0AC]">
            Form recovery works without an account. Signing in adds your saved answers and AI drafts to the on-page assistant.
          </p>
        </Panel>

        <Panel id="sessions" className="scroll-mt-6 p-5 sm:p-6">
          <PanelHeading title="Sessions" description="Sign out everywhere if you used Draftly on a shared computer." />
          <div className="mt-5">
            <Popconfirm
              title="Sign out of all devices?"
              description="You will need to sign in again everywhere."
              okText="Sign out"
              okButtonProps={{ danger: true }}
              onConfirm={() => void signOutEverywhere()}
            >
              <Button danger icon={<LogOut size={15} />}>
                Sign out of all devices
              </Button>
            </Popconfirm>
          </div>
        </Panel>
      </div>
    </div>
  );
}
