'use client';

import { LandscapeBanner } from '@/components/overview/Illustrations';
import { SkillTags } from '@/components/profile/SkillTags';
import { Panel, PanelHeading, initialsOf } from '@/components/ui/primitives';
import type { Profile } from '@/lib/database.types';
import { createClient } from '@/lib/supabase/client';
import { Alert, App, Button, Form, Input, Select, Tooltip } from 'antd';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Check, Circle, Mail, MapPin, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';

type Values = {
  full_name?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  headline?: string;
  location?: string;
  linkedin_url?: string;
  github_url?: string;
  website_url?: string;
  portfolio_url?: string;
  work_authorization?: string;
  summary?: string;
  skills?: string[];
};

const URL_RULE = {
  pattern: /^https?:\/\/\S+\.\S+/i,
  message: 'Enter a full link starting with https://',
};

const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

function initialValues(profile: Profile | null): Values {
  return {
    full_name: profile?.full_name ?? '',
    first_name: profile?.first_name ?? '',
    last_name: profile?.last_name ?? '',
    phone: profile?.phone ?? '',
    headline: profile?.headline ?? '',
    location: profile?.location ?? '',
    linkedin_url: profile?.linkedin_url ?? '',
    github_url: profile?.github_url ?? '',
    website_url: profile?.website_url ?? '',
    portfolio_url: profile?.portfolio_url ?? '',
    work_authorization: profile?.work_authorization ?? undefined,
    summary: profile?.summary ?? '',
    skills: profile?.skills ?? [],
  };
}

export function ProfileForm({
  profile,
  email,
  avatarUrl,
}: {
  profile: Profile | null;
  email?: string | null;
  avatarUrl?: string | null;
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avatar, setAvatar] = useState<string | null>(avatarUrl ?? null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const watched = Form.useWatch([], form) as Values | undefined;
  const values = watched ?? initialValues(profile);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const checklist = useMemo(
    () => [
      { label: 'Full name', done: Boolean(values.full_name?.trim()) },
      { label: 'Headline', done: Boolean(values.headline?.trim()) },
      { label: 'Phone', done: Boolean(values.phone?.trim()) },
      { label: 'Location', done: Boolean(values.location?.trim()) },
      { label: 'LinkedIn', done: Boolean(values.linkedin_url?.trim()) },
      { label: 'About you', done: Boolean(values.summary?.trim()) },
      { label: 'At least 3 skills', done: (values.skills?.length ?? 0) >= 3 },
    ],
    [values],
  );
  const doneCount = checklist.filter((item) => item.done).length;
  const pct = Math.round((doneCount / checklist.length) * 100);

  async function onFinish(next: Values) {
    if (!profile?.user_id) {
      setError('Profile row is missing. Sign out and sign in again.');
      return;
    }
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const fullName = next.full_name?.trim() || '';
    const parts = fullName.split(/\s+/);
    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        full_name: fullName || null,
        first_name: next.first_name?.trim() || parts[0] || null,
        last_name: next.last_name?.trim() || (parts.length > 1 ? parts.slice(1).join(' ') : null),
        phone: next.phone?.trim() || null,
        headline: next.headline?.trim() || null,
        location: next.location?.trim() || null,
        linkedin_url: next.linkedin_url?.trim() || null,
        github_url: next.github_url?.trim() || null,
        website_url: next.website_url?.trim() || null,
        portfolio_url: next.portfolio_url?.trim() || null,
        work_authorization: next.work_authorization || null,
        summary: next.summary?.trim() || null,
        skills: next.skills ?? [],
        email: email || profile.email,
      })
      .eq('user_id', profile.user_id);
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setDirty(false);
    message.success('Profile saved.');
    router.refresh();
  }

  async function uploadAvatar(file: File) {
    if (!profile?.user_id) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      message.error('Use a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      message.error('Choose an image under 2 MB.');
      return;
    }
    setAvatarBusy(true);
    const supabase = createClient();
    const ext = file.type.split('/')[1].replace('jpeg', 'jpg');
    const path = `${profile.user_id}/avatar-${Date.now()}.${ext}`;
    const upload = await supabase.storage.from('avatars').upload(path, file, { contentType: file.type });
    if (upload.error) {
      setAvatarBusy(false);
      message.error(upload.error.message);
      return;
    }
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_path: path })
      .eq('user_id', profile.user_id);
    if (updateError) {
      await supabase.storage.from('avatars').remove([path]);
      setAvatarBusy(false);
      message.error(updateError.message);
      return;
    }
    if (profile.avatar_path) await supabase.storage.from('avatars').remove([profile.avatar_path]);
    const signed = await supabase.storage.from('avatars').createSignedUrl(path, 3600);
    setAvatar(signed.data?.signedUrl ?? null);
    setAvatarBusy(false);
    message.success('Photo updated');
    router.refresh();
  }

  async function removeAvatar() {
    if (!profile?.user_id || !profile.avatar_path) {
      setAvatar(null);
      return;
    }
    setAvatarBusy(true);
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_path: null })
      .eq('user_id', profile.user_id);
    if (!updateError) await supabase.storage.from('avatars').remove([profile.avatar_path]);
    setAvatarBusy(false);
    if (updateError) {
      message.error(updateError.message);
      return;
    }
    setAvatar(null);
    message.success('Photo removed');
    router.refresh();
  }

  const displayName = values.full_name?.trim() || email || 'Your name';

  return (
    <Form
      form={form}
      layout="vertical"
      requiredMark={false}
      initialValues={initialValues(profile)}
      onValuesChange={() => setDirty(true)}
      onFinish={onFinish}
      scrollToFirstError
      className="pb-24"
    >
      <Panel className="p-3">
        <div className="h-[96px] overflow-hidden rounded-[14px] sm:h-[112px]">
          <LandscapeBanner />
        </div>
        <div className="flex flex-col gap-4 px-3 pb-3 sm:flex-row sm:items-end sm:px-4">
          <div className="relative -mt-12 w-fit">
            <div className="flex h-[96px] w-[96px] items-center justify-center overflow-hidden rounded-full bg-[#2846F5] text-[32px] font-extrabold text-white ring-[5px] ring-white">
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatar} alt="Profile photo" className="h-full w-full object-cover" />
              ) : (
                initialsOf(displayName)
              )}
            </div>
            <Tooltip title="Change photo">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={avatarBusy}
                aria-label="Change profile photo"
                className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#0F1222] text-white transition hover:bg-[#2846F5] disabled:opacity-60"
              >
                <Camera size={16} />
              </button>
            </Tooltip>
            <input
              ref={fileInput}
              type="file"
              accept={AVATAR_TYPES.join(',')}
              className="hidden"
              aria-label="Profile photo file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void uploadAvatar(file);
              }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="m-0 truncate text-[26px] font-extrabold tracking-[-0.03em] text-[#0F1222]">{displayName}</p>
            <p className="m-0 mt-0.5 truncate text-[15px] font-medium text-[#6B7280]">
              {values.headline?.trim() || 'Add a headline so applications know what you do'}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] font-medium text-[#6B7280]">
              {email ? (
                <span className="inline-flex items-center gap-1.5">
                  <Mail size={14} /> {email}
                </span>
              ) : null}
              {values.location?.trim() ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={14} /> {values.location}
                </span>
              ) : null}
              {avatar ? (
                <button
                  type="button"
                  onClick={() => void removeAvatar()}
                  className="inline-flex items-center gap-1.5 text-[#6B7280] transition hover:text-[#E11D48]"
                >
                  <Trash2 size={14} /> Remove photo
                </button>
              ) : null}
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-[14px] bg-[#F6F7F9] px-4 py-3">
            <div
              className="relative h-12 w-12 shrink-0 rounded-full"
              style={{ background: `conic-gradient(#2846F5 ${pct * 3.6}deg, #E4E7EE 0deg)` }}
              role="img"
              aria-label={`Profile ${pct}% complete`}
            >
              <span className="absolute inset-[5px] flex items-center justify-center rounded-full bg-[#F6F7F9] text-[12px] font-extrabold">
                {pct}%
              </span>
            </div>
            <div>
              <p className="m-0 text-[14px] font-bold">Profile strength</p>
              <p className="m-0 text-[13px] text-[#6B7280]">
                {doneCount} of {checklist.length} complete
              </p>
            </div>
          </div>
        </div>
      </Panel>

      {error ? <Alert type="error" showIcon title={error} className="mt-4" /> : null}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          <Panel className="p-5 sm:p-6">
            <PanelHeading title="Identity" description="How your name and role appear on applications." />
            <div className="mt-5 grid gap-x-4 sm:grid-cols-2">
              <Form.Item
                label="Full name"
                name="full_name"
                rules={[{ required: true, whitespace: true, message: 'Enter your full name.' }]}
              >
                <Input placeholder="Your full name" autoComplete="name" />
              </Form.Item>
              <Form.Item label="Headline" name="headline" rules={[{ max: 120 }]}>
                <Input placeholder="Frontend engineer, React and TypeScript" />
              </Form.Item>
              <Form.Item label="First name" name="first_name">
                <Input autoComplete="given-name" />
              </Form.Item>
              <Form.Item label="Last name" name="last_name">
                <Input autoComplete="family-name" />
              </Form.Item>
            </div>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeading title="Contact" description="Used to fill contact fields on application forms." />
            <div className="mt-5 grid gap-x-4 sm:grid-cols-2">
              <Form.Item label="Email">
                <Input value={email || profile?.email || ''} disabled />
              </Form.Item>
              <Form.Item
                label="Phone"
                name="phone"
                rules={[{ pattern: /^[+()\-\s\d]{7,20}$/, message: 'Enter a valid phone number.' }]}
              >
                <Input placeholder="+91 98765 43210" autoComplete="tel" />
              </Form.Item>
              <Form.Item label="Location" name="location">
                <Input placeholder="City, Country" autoComplete="address-level2" />
              </Form.Item>
              <Form.Item label="Work authorization" name="work_authorization">
                <Select
                  allowClear
                  placeholder="Select"
                  options={[
                    { value: 'citizen', label: 'Citizen / permanent resident' },
                    { value: 'visa', label: 'Work visa' },
                    { value: 'sponsorship', label: 'Needs sponsorship' },
                    { value: 'other', label: 'Other' },
                  ]}
                />
              </Form.Item>
            </div>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeading title="About and skills" description="A short summary and the skills you want to highlight." />
            <div className="mt-5">
              <Form.Item label="About you" name="summary" rules={[{ max: 2000 }]}>
                <Input.TextArea
                  autoSize={{ minRows: 3, maxRows: 8 }}
                  maxLength={2000}
                  showCount
                  placeholder="Two or three sentences about your focus and strengths."
                />
              </Form.Item>
              <Form.Item label="Skills" name="skills" className="!mb-0">
                <SkillTags />
              </Form.Item>
            </div>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeading title="Links" description="Profiles and portfolios employers often ask for." />
            <div className="mt-5 grid gap-x-4 sm:grid-cols-2">
              <Form.Item label="LinkedIn" name="linkedin_url" rules={[URL_RULE]}>
                <Input placeholder="https://linkedin.com/in/" />
              </Form.Item>
              <Form.Item label="GitHub" name="github_url" rules={[URL_RULE]}>
                <Input placeholder="https://github.com/" />
              </Form.Item>
              <Form.Item label="Website" name="website_url" rules={[URL_RULE]}>
                <Input placeholder="https://" />
              </Form.Item>
              <Form.Item label="Portfolio" name="portfolio_url" rules={[URL_RULE]}>
                <Input placeholder="https://" />
              </Form.Item>
            </div>
          </Panel>
        </div>

        <aside className="lg:sticky lg:top-6 lg:h-fit">
          <Panel className="p-5">
            <p className="m-0 text-[16px] font-extrabold tracking-[-0.01em]">Checklist</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#EEF0F3]">
              <div
                className="h-full rounded-full bg-[#2846F5] transition-[width] duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
            <ul className="m-0 mt-4 list-none space-y-2.5 p-0">
              {checklist.map((item) => (
                <li
                  key={item.label}
                  className={`flex items-center gap-2.5 text-[14px] font-medium ${item.done ? 'text-[#6B7280]' : 'text-[#0F1222]'}`}
                >
                  {item.done ? (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#10B981] text-white">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  ) : (
                    <Circle size={20} className="text-[#C9CDD6]" />
                  )}
                  <span className={item.done ? 'line-through decoration-[#C9CDD6]' : ''}>{item.label}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </aside>
      </div>

      <AnimatePresence>
        {dirty ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-[640px] items-center justify-between gap-3 rounded-[16px] bg-[#0F1222] px-4 py-3 text-white shadow-[0_18px_40px_rgba(15,18,34,0.3)] lg:left-[calc(var(--draftly-sider,76px)+24px)]"
            role="status"
          >
            <span className="inline-flex items-center gap-2 text-[14px] font-semibold">
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" /> Unsaved changes
            </span>
            <span className="flex gap-2">
              <Button
                onClick={() => {
                  form.resetFields();
                  setDirty(false);
                  setError(null);
                }}
                className="!border-white/20 !bg-transparent !text-white hover:!bg-white/10"
              >
                Discard
              </Button>
              <Button type="primary" htmlType="submit" loading={saving}>
                Save profile
              </Button>
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Form>
  );
}
