'use client';

import { AiAssist } from '@/components/ai/AiAssist';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Chip, IconTile, Panel, initialsOf, toneFor } from '@/components/ui/primitives';
import { createClient } from '@/lib/supabase/client';
import type { WorkExperience } from '@/lib/database.types';
import { dateRange, duration } from '@/lib/dates';
import { Alert, App, Button, Checkbox, Drawer, Form, Input, Popconfirm, Select, Tooltip } from 'antd';
import { Briefcase, CalendarDays, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

type FormValues = {
  company: string;
  title: string;
  location?: string;
  employment_type?: string;
  start_date?: string;
  end_date?: string;
  is_current?: boolean;
  description?: string;
  highlights?: string;
};

function bullets(text: string | null): string[] {
  return (text || '')
    .split('\n')
    .map((line) => line.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean);
}

export function ExperienceManager({ initial, userId }: { initial: WorkExperience[]; userId: string }) {
  const router = useRouter();
  const { message } = App.useApp();
  const [items, setItems] = useState<WorkExperience[]>(initial);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<WorkExperience | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form] = Form.useForm<FormValues>();
  const isCurrent = Form.useWatch('is_current', form);
  const watched = Form.useWatch([], form) as FormValues | undefined;

  const sorted = useMemo(
    () =>
      [...items].sort((a, b) => {
        if (a.is_current !== b.is_current) return a.is_current ? -1 : 1;
        return String(b.start_date || '').localeCompare(String(a.start_date || ''));
      }),
    [items],
  );

  const summary = useMemo(() => {
    const starts = items.map((r) => r.start_date).filter(Boolean) as string[];
    const earliest = starts.sort()[0] ?? null;
    const anyCurrent = items.some((r) => r.is_current);
    const ends = items.map((r) => r.end_date).filter(Boolean) as string[];
    const latest = ends.sort().at(-1) ?? null;
    return {
      roles: items.length,
      companies: new Set(items.map((r) => r.company.trim().toLowerCase())).size,
      span: duration(earliest, latest, anyCurrent),
      current: items.find((r) => r.is_current) ?? null,
    };
  }, [items]);

  function openCreate() {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ is_current: false });
    setError(null);
    setOpen(true);
  }

  function openEdit(row: WorkExperience) {
    setEditing(row);
    form.setFieldsValue({
      company: row.company,
      title: row.title,
      location: row.location ?? '',
      employment_type: row.employment_type ?? undefined,
      start_date: row.start_date ?? '',
      end_date: row.end_date ?? '',
      is_current: row.is_current,
      description: row.description ?? '',
      highlights: row.highlights ?? '',
    });
    setError(null);
    setOpen(true);
  }

  async function onFinish(values: FormValues) {
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const payload = {
      company: values.company.trim(),
      title: values.title.trim(),
      location: values.location?.trim() || null,
      employment_type: values.employment_type || null,
      start_date: values.start_date || null,
      end_date: values.is_current ? null : values.end_date || null,
      is_current: Boolean(values.is_current),
      description: values.description?.trim() || null,
      highlights: values.highlights?.trim() || null,
    };
    const result = editing
      ? await supabase
          .from('work_experiences')
          .update(payload)
          .eq('id', editing.id)
          .eq('user_id', userId)
          .select()
          .single()
      : await supabase
          .from('work_experiences')
          .insert({ ...payload, user_id: userId })
          .select()
          .single();
    setSaving(false);
    if (result.error || !result.data) {
      setError(result.error?.message ?? 'Could not save this role.');
      return;
    }
    const saved = result.data;
    setItems((prev) => (editing ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev]));
    setOpen(false);
    message.success(editing ? 'Role updated' : 'Role added');
    router.refresh();
  }

  async function onDelete(id: string) {
    const supabase = createClient();
    const { error: delError } = await supabase.from('work_experiences').delete().eq('id', id).eq('user_id', userId);
    if (delError) {
      message.error(delError.message);
      return;
    }
    setItems((prev) => prev.filter((r) => r.id !== id));
    message.success('Role deleted');
    router.refresh();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0">
        <div className="mb-5 flex items-center justify-between gap-3">
          <p className="m-0 text-[15px] font-semibold text-[#6B7280]">
            {items.length} role{items.length === 1 ? '' : 's'}
          </p>
          <Button type="primary" size="large" icon={<Plus size={17} />} onClick={openCreate}>
            Add experience
          </Button>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No work experience yet"
            description="Add your roles once. Draftly reuses the company, title, dates, and outcomes whenever an application asks."
            action={
              <Button type="primary" size="large" onClick={openCreate}>
                Add your first role
              </Button>
            }
          />
        ) : (
          <ol className="relative m-0 list-none p-0">
            <span aria-hidden="true" className="absolute bottom-6 left-[25px] top-6 w-[2px] rounded-full bg-[#E4E7EE]" />
            {sorted.map((row) => {
              const points = bullets(row.highlights);
              const span = duration(row.start_date, row.end_date, row.is_current);
              return (
                <li key={row.id} className="draftly-fade-up relative pb-5 pl-[72px] last:pb-0">
                  <div className="absolute left-0 top-4 rounded-[16px] ring-[6px] ring-[#F8F8F6]">
                    <IconTile label={initialsOf(row.company)} tone={toneFor(row.company)} size={52} />
                  </div>
                  <Panel className="p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="m-0 text-[18px] font-extrabold tracking-[-0.02em]">{row.title}</h3>
                          {row.is_current ? <Chip tone="success">Current</Chip> : null}
                        </div>
                        <p className="m-0 mt-0.5 text-[15px] font-semibold text-[#3F4554]">
                          {[row.company, row.employment_type].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Tooltip title="Edit">
                          <Button type="text" aria-label="Edit" icon={<Pencil size={16} />} onClick={() => openEdit(row)} />
                        </Tooltip>
                        <Popconfirm
                          title="Delete this role?"
                          description="This cannot be undone."
                          okText="Delete"
                          okButtonProps={{ danger: true }}
                          onConfirm={() => void onDelete(row.id)}
                        >
                          <Tooltip title="Delete">
                            <Button type="text" aria-label="Delete" icon={<Trash2 size={16} />} />
                          </Tooltip>
                        </Popconfirm>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13.5px] font-medium text-[#6B7280]">
                      {row.start_label || row.end_label || dateRange(row.start_date, row.end_date, row.is_current) ? (
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays size={14} />
                          {row.start_label || row.end_label
                            ? [row.start_label, row.is_current ? 'Present' : row.end_label].filter(Boolean).join(' – ')
                            : dateRange(row.start_date, row.end_date, row.is_current)}
                          {span ? <span className="text-[#A3A8B3]">· {span}</span> : null}
                        </span>
                      ) : null}
                      {row.location ? (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin size={14} /> {row.location}
                        </span>
                      ) : null}
                    </div>

                    {row.description ? (
                      <p className="mb-0 mt-4 whitespace-pre-line text-[15px] leading-relaxed text-[#3F4554]">
                        {row.description}
                      </p>
                    ) : null}

                    {points.length ? (
                      <ul className="m-0 mt-4 list-none space-y-2 p-0">
                        {points.map((point) => (
                          <li key={point} className="flex gap-3 text-[14.5px] leading-relaxed text-[#0F1222]">
                            <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#2846F5]" />
                            {point}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </Panel>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <aside className="lg:sticky lg:top-6 lg:h-fit">
        <Panel className="p-5">
          <p className="m-0 text-[16px] font-extrabold">Career summary</p>
          <dl className="m-0 mt-4 space-y-3 text-[14px]">
            <div className="flex items-center justify-between">
              <dt className="text-[#6B7280]">Roles</dt>
              <dd className="m-0 font-bold">{summary.roles}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#6B7280]">Companies</dt>
              <dd className="m-0 font-bold">{summary.companies}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#6B7280]">Career span</dt>
              <dd className="m-0 font-bold">{summary.span || '—'}</dd>
            </div>
          </dl>
          {summary.current ? (
            <div className="mt-4 rounded-[14px] bg-[#E3F5EA] p-3.5">
              <p className="m-0 text-[12px] font-bold uppercase tracking-[0.06em] text-[#178A4A]">Current role</p>
              <p className="m-0 mt-1 text-[14.5px] font-bold">{summary.current.title}</p>
              <p className="m-0 text-[13.5px] text-[#3F4554]">{summary.current.company}</p>
            </div>
          ) : null}
        </Panel>
      </aside>

      <Drawer
        title={<span className="text-[18px] font-extrabold">{editing ? 'Edit experience' : 'Add experience'}</span>}
        open={open}
        onClose={() => setOpen(false)}
        size="min(560px, 100vw)"
        destroyOnHidden
        footer={
          <div className="flex justify-end gap-2">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="primary" loading={saving} onClick={() => form.submit()}>
              {editing ? 'Save changes' : 'Add experience'}
            </Button>
          </div>
        }
      >
        {error ? <Alert type="error" showIcon className="mb-4" title={error} /> : null}
        <Form form={form} layout="vertical" requiredMark={false} onFinish={onFinish} scrollToFirstError>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Form.Item label="Title" name="title" rules={[{ required: true, whitespace: true, message: 'Enter your title.' }]}>
              <Input placeholder="Software Engineer" />
            </Form.Item>
            <Form.Item
              label="Company"
              name="company"
              rules={[{ required: true, whitespace: true, message: 'Enter the company.' }]}
            >
              <Input placeholder="Company name" />
            </Form.Item>
            <Form.Item label="Location" name="location">
              <Input placeholder="City or Remote" />
            </Form.Item>
            <Form.Item label="Type" name="employment_type">
              <Select
                allowClear
                placeholder="Select"
                options={['Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance'].map((v) => ({
                  value: v,
                  label: v,
                }))}
              />
            </Form.Item>
            <Form.Item label="Start" name="start_date">
              <Input type="date" />
            </Form.Item>
            <Form.Item
              label="End"
              name="end_date"
              dependencies={['start_date', 'is_current']}
              rules={[
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    const start = getFieldValue('start_date');
                    if (getFieldValue('is_current') || !value || !start || value >= start) return Promise.resolve();
                    return Promise.reject(new Error('End date must be after the start date.'));
                  },
                }),
              ]}
            >
              <Input type="date" disabled={Boolean(isCurrent)} />
            </Form.Item>
          </div>
          <Form.Item name="is_current" valuePropName="checked">
            <Checkbox>I currently work here</Checkbox>
          </Form.Item>
          <Form.Item label="Description" name="description">
            <Input.TextArea autoSize={{ minRows: 3, maxRows: 8 }} placeholder="What you owned in this role" maxLength={4000} />
          </Form.Item>
          <AiAssist
            field="experience description"
            value={watched?.description ?? editing?.description ?? ''}
            charLimit={4000}
            contextHint={[watched?.title, watched?.company].filter(Boolean).join(' at ')}
            onApply={(text) => form.setFieldValue('description', text)}
          />
          <Form.Item label="Highlights" name="highlights" extra="One outcome per line. Each line becomes a bullet.">
            <Input.TextArea autoSize={{ minRows: 3, maxRows: 10 }} placeholder="Cut page load time by 40%" maxLength={4000} />
          </Form.Item>
          <AiAssist
            field="experience highlights"
            value={watched?.highlights ?? editing?.highlights ?? ''}
            charLimit={4000}
            contextHint={[watched?.title, watched?.company].filter(Boolean).join(' at ')}
            onApply={(text) => form.setFieldValue('highlights', text)}
          />
        </Form>
      </Drawer>
    </div>
  );
}
