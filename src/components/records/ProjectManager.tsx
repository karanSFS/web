'use client';

import { AiAssist } from '@/components/ai/AiAssist';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Chip, FilterPills, IconTile, Panel, initialsOf, toneFor } from '@/components/ui/primitives';
import { createClient } from '@/lib/supabase/client';
import type { Project } from '@/lib/database.types';
import { dateRange } from '@/lib/dates';
import { Alert, App, Button, Drawer, Form, Input, Popconfirm, Select, Switch, Tooltip } from 'antd';
import { Check, ExternalLink, FolderKanban, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

type FormValues = {
  name: string;
  role?: string;
  summary?: string;
  contributions?: string;
  technologies?: string[];
  challenges?: string;
  solutions?: string;
  achievements?: string;
  url?: string;
  start_date?: string;
  end_date?: string;
  approved_for_ai?: boolean;
};

type Filter = 'all' | 'approved' | 'drafts';

const STORY_FIELDS = [
  { key: 'contributions', label: 'Contributions', hint: 'What you personally built, led, or decided.' },
  { key: 'challenges', label: 'Challenges', hint: 'The hard part: constraints, risks, or unknowns.' },
  { key: 'solutions', label: 'Solutions', hint: 'How you approached and solved it.' },
  { key: 'achievements', label: 'Achievements', hint: 'Outcomes, metrics, or recognition.' },
] as const;

export function ProjectManager({ initial, userId }: { initial: Project[]; userId: string }) {
  const router = useRouter();
  const { message } = App.useApp();
  const [items, setItems] = useState<Project[]>(initial);
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState<Project | null>(null);
  const [editing, setEditing] = useState<Project | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form] = Form.useForm<FormValues>();
  const watched = Form.useWatch([], form) as FormValues | undefined;

  const sorted = useMemo(
    () => [...items].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))),
    [items],
  );
  const approvedCount = items.filter((p) => p.approved_for_ai).length;
  const visible = sorted.filter((p) =>
    filter === 'approved' ? p.approved_for_ai : filter === 'drafts' ? !p.approved_for_ai : true,
  );

  function openCreate() {
    setEditing(null);
    setViewing(null);
    form.resetFields();
    form.setFieldsValue({ approved_for_ai: false, technologies: [] });
    setError(null);
    setOpen(true);
  }

  function openEdit(row: Project) {
    setEditing(row);
    setViewing(null);
    form.setFieldsValue({
      name: row.name,
      role: row.role ?? '',
      summary: row.summary ?? '',
      contributions: row.contributions ?? '',
      technologies: row.technologies ?? [],
      challenges: row.challenges ?? '',
      solutions: row.solutions ?? '',
      achievements: row.achievements ?? '',
      url: row.url ?? '',
      start_date: row.start_date ?? '',
      end_date: row.end_date ?? '',
      approved_for_ai: row.approved_for_ai,
    });
    setError(null);
    setOpen(true);
  }

  async function onFinish(values: FormValues) {
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const payload = {
      name: values.name.trim(),
      role: values.role?.trim() || null,
      summary: values.summary?.trim() || null,
      contributions: values.contributions?.trim() || null,
      technologies: (values.technologies ?? []).map((t) => t.trim()).filter(Boolean),
      challenges: values.challenges?.trim() || null,
      solutions: values.solutions?.trim() || null,
      achievements: values.achievements?.trim() || null,
      url: values.url?.trim() || null,
      start_date: values.start_date || null,
      end_date: values.end_date || null,
      approved_for_ai: Boolean(values.approved_for_ai),
    };
    const result = editing
      ? await supabase.from('projects').update(payload).eq('id', editing.id).eq('user_id', userId).select().single()
      : await supabase
          .from('projects')
          .insert({ ...payload, user_id: userId })
          .select()
          .single();
    setSaving(false);
    if (result.error || !result.data) {
      setError(result.error?.message ?? 'Could not save this project.');
      return;
    }
    const saved = result.data;
    setItems((prev) => (editing ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev]));
    setOpen(false);
    message.success(editing ? 'Project updated' : 'Project added');
    router.refresh();
  }

  async function toggleApproval(row: Project, approved: boolean) {
    setItems((prev) => prev.map((p) => (p.id === row.id ? { ...p, approved_for_ai: approved } : p)));
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from('projects')
      .update({ approved_for_ai: approved })
      .eq('id', row.id)
      .eq('user_id', userId);
    if (updateError) {
      setItems((prev) => prev.map((p) => (p.id === row.id ? { ...p, approved_for_ai: !approved } : p)));
      message.error('Could not update approval.');
    }
  }

  async function onDelete(id: string) {
    const supabase = createClient();
    const { error: delError } = await supabase.from('projects').delete().eq('id', id).eq('user_id', userId);
    if (delError) {
      message.error(delError.message);
      return;
    }
    setItems((prev) => prev.filter((p) => p.id !== id));
    setViewing(null);
    message.success('Project deleted');
    router.refresh();
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <FilterPills
          label="Filter projects"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All', count: items.length },
            { value: 'approved', label: 'AI-ready', count: approvedCount },
            { value: 'drafts', label: 'Drafts', count: items.length - approvedCount },
          ]}
        />
        <Button type="primary" size="large" icon={<Plus size={17} />} onClick={openCreate}>
          Add project
        </Button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No project stories yet"
          description="Capture what you built, the challenges, how you solved them, and what changed. Mark a story AI-ready when it can be used for drafting answers."
          action={
            <Button type="primary" size="large" onClick={openCreate}>
              Add your first project
            </Button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title={filter === 'approved' ? 'No AI-ready stories' : 'No drafts'}
          description={
            filter === 'approved'
              ? 'Turn on AI-ready for a story once it is accurate enough to draft answers from.'
              : 'Every project is marked AI-ready.'
          }
        />
      ) : (
        <ul className="m-0 grid list-none gap-5 p-0 md:grid-cols-2">
          {visible.map((row) => {
            const range = dateRange(row.start_date, row.end_date);
            const filled = STORY_FIELDS.filter((f) => Boolean(row[f.key]?.trim()));
            return (
              <li key={row.id} className="draftly-fade-up">
                <Panel className="flex h-full flex-col p-5 transition hover:border-[#D4D8E2] hover:shadow-[0_10px_30px_rgba(15,18,34,0.06)]">
                  <div className="flex items-start gap-4">
                    <IconTile label={initialsOf(row.name)} tone={toneFor(row.name)} size={52} />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setViewing(row)}
                        className="block max-w-full truncate text-left text-[18px] font-extrabold tracking-[-0.02em] text-[#0F1222] hover:text-[#2846F5]"
                      >
                        {row.name}
                      </button>
                      <p className="m-0 mt-0.5 truncate text-[14px] font-medium text-[#6B7280]">
                        {[row.role || 'Contributor', range].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {row.needs_details ? <Chip tone="orange">Needs details</Chip> : null}
                      {row.approved_for_ai ? (
                        <Chip tone="success">
                          <Check size={13} strokeWidth={2.6} /> Approved for AI
                        </Chip>
                      ) : (
                        <Chip tone="muted">Draft</Chip>
                      )}
                    </div>
                  </div>

                  {row.summary ? (
                    <p className="mb-0 mt-4 line-clamp-2 text-[14.5px] leading-relaxed text-[#3F4554]">{row.summary}</p>
                  ) : null}

                  {row.technologies?.length ? (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {row.technologies.slice(0, 6).map((t) => (
                        <Chip key={t} tone="blue">
                          {t}
                        </Chip>
                      ))}
                      {row.technologies.length > 6 ? (
                        <Chip tone="slate">+{row.technologies.length - 6}</Chip>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5" aria-label="Story sections">
                    {STORY_FIELDS.map((f) => {
                      const done = filled.includes(f);
                      return (
                        <span
                          key={f.key}
                          className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${done ? 'text-[#178A4A]' : 'text-[#A3A8B3]'}`}
                        >
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded-full ${done ? 'bg-[#10B981] text-white' : 'border-[1.5px] border-[#D4D8E0]'}`}
                          >
                            {done ? <Check size={10} strokeWidth={3.2} /> : null}
                          </span>
                          {f.label}
                        </span>
                      );
                    })}
                  </div>

                  <div className="min-h-5 flex-1" />
                  <div className="flex items-center justify-between gap-3 border-t border-[#EEF0F3] pt-4">
                    <label className="inline-flex cursor-pointer items-center gap-2.5 text-[14px] font-semibold text-[#3F4554]">
                      <Switch
                        size="small"
                        checked={row.approved_for_ai}
                        onChange={(checked) => void toggleApproval(row, checked)}
                        aria-label={`AI-ready: ${row.name}`}
                      />
                      AI-ready
                    </label>
                    <div className="flex gap-1">
                      <Button type="text" onClick={() => setViewing(row)}>
                        View story
                      </Button>
                      <Tooltip title="Edit">
                        <Button type="text" aria-label="Edit" icon={<Pencil size={16} />} onClick={() => openEdit(row)} />
                      </Tooltip>
                      <Popconfirm
                        title="Delete this project?"
                        description="Saved answers linked to it stay, without a source."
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
                </Panel>
              </li>
            );
          })}
        </ul>
      )}

      <Drawer
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        size="min(560px, 100vw)"
        title={null}
        styles={{ header: { display: 'none' }, body: { padding: 0 } }}
      >
        {viewing ? (
          <div>
            <div className="border-b border-[#EEF0F3] p-6">
              <div className="flex items-start gap-4">
                <IconTile label={initialsOf(viewing.name)} tone={toneFor(viewing.name)} size={56} />
                <div className="min-w-0 flex-1">
                  <h2 className="m-0 text-[24px] font-extrabold tracking-[-0.03em]">{viewing.name}</h2>
                  <p className="m-0 mt-1 text-[14.5px] text-[#6B7280]">
                    {[viewing.role || 'Contributor', dateRange(viewing.start_date, viewing.end_date)]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {viewing.approved_for_ai ? <Chip tone="success">Approved for AI</Chip> : <Chip tone="muted">Draft</Chip>}
                {viewing.url ? (
                  <a
                    href={viewing.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#2846F5]"
                  >
                    Open link <ExternalLink size={14} />
                  </a>
                ) : null}
              </div>
              {viewing.technologies?.length ? (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {viewing.technologies.map((t) => (
                    <Chip key={t} tone="blue">
                      {t}
                    </Chip>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="space-y-5 p-6">
              {[{ key: 'summary', label: 'Summary' } as const, ...STORY_FIELDS].map((f) => {
                const text = viewing[f.key]?.trim();
                return (
                  <section key={f.key}>
                    <h3 className="m-0 text-[13px] font-bold uppercase tracking-[0.06em] text-[#6B7280]">{f.label}</h3>
                    {text ? (
                      <p className="mb-0 mt-2 whitespace-pre-line text-[15px] leading-relaxed text-[#0F1222]">{text}</p>
                    ) : (
                      <p className="mb-0 mt-2 text-[14px] text-[#A3A8B3]">Not added yet.</p>
                    )}
                  </section>
                );
              })}
            </div>
            <div className="sticky bottom-0 flex justify-end gap-2 border-t border-[#EEF0F3] bg-white p-4">
              <Button onClick={() => setViewing(null)}>Close</Button>
              <Button type="primary" icon={<Pencil size={15} />} onClick={() => openEdit(viewing)}>
                Edit story
              </Button>
            </div>
          </div>
        ) : null}
      </Drawer>

      <Drawer
        title={<span className="text-[18px] font-extrabold">{editing ? 'Edit project' : 'Add project'}</span>}
        open={open}
        onClose={() => setOpen(false)}
        size="min(600px, 100vw)"
        destroyOnHidden
        footer={
          <div className="flex justify-end gap-2">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="primary" loading={saving} onClick={() => form.submit()}>
              {editing ? 'Save changes' : 'Add project'}
            </Button>
          </div>
        }
      >
        {error ? <Alert type="error" showIcon className="mb-4" title={error} /> : null}
        <Form form={form} layout="vertical" requiredMark={false} onFinish={onFinish} scrollToFirstError>
          <p className="mb-3 mt-0 text-[13px] font-bold uppercase tracking-[0.06em] text-[#6B7280]">Basics</p>
          <Form.Item
            label="Name"
            name="name"
            rules={[{ required: true, whitespace: true, message: 'Enter a project name.' }]}
          >
            <Input placeholder="Payments dashboard" />
          </Form.Item>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Form.Item label="Your role" name="role">
              <Input placeholder="Lead engineer" />
            </Form.Item>
            <Form.Item
              label="Link"
              name="url"
              rules={[{ pattern: /^https?:\/\/\S+/i, message: 'Start the link with https://' }]}
            >
              <Input placeholder="https://" />
            </Form.Item>
            <Form.Item label="Start" name="start_date">
              <Input type="date" />
            </Form.Item>
            <Form.Item
              label="End"
              name="end_date"
              dependencies={['start_date']}
              rules={[
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    const start = getFieldValue('start_date');
                    if (!value || !start || value >= start) return Promise.resolve();
                    return Promise.reject(new Error('End date must be after the start date.'));
                  },
                }),
              ]}
            >
              <Input type="date" />
            </Form.Item>
          </div>
          <Form.Item label="Summary" name="summary">
            <Input.TextArea autoSize={{ minRows: 2, maxRows: 5 }} placeholder="One or two sentences about the project." maxLength={2000} />
          </Form.Item>
          <AiAssist
            field="project summary"
            value={watched?.summary ?? editing?.summary ?? ''}
            charLimit={2000}
            contextHint={watched?.name || form.getFieldValue('name') || 'Project summary'}
            onApply={(text) => form.setFieldValue('summary', text)}
          />
          <Form.Item label="Technologies" name="technologies" extra="Press Enter or comma after each technology.">
            <Select mode="tags" tokenSeparators={[',']} open={false} suffixIcon={null} placeholder="React, TypeScript, Postgres" />
          </Form.Item>

          <p className="mb-3 mt-6 text-[13px] font-bold uppercase tracking-[0.06em] text-[#6B7280]">Story</p>
          {STORY_FIELDS.map((f) => (
            <div key={f.key}>
              <Form.Item label={f.label} name={f.key} extra={f.hint}>
                <Input.TextArea autoSize={{ minRows: 2, maxRows: 8 }} maxLength={2000} />
              </Form.Item>
              <AiAssist
                field={f.label}
                value={watched?.[f.key] ?? editing?.[f.key] ?? ''}
                charLimit={2000}
                contextHint={`${watched?.name || 'Project'} ${f.label}`}
                onApply={(text) => form.setFieldValue(f.key, text)}
              />
            </div>
          ))}

          <div className="mt-2 flex items-start justify-between gap-4 rounded-[14px] bg-[#F6F7F9] p-4">
            <div>
              <p className="m-0 text-[15px] font-bold">Approve for AI drafting</p>
              <p className="m-0 mt-1 text-[13.5px] text-[#6B7280]">
                Only approved stories are used as sources when Draftly drafts answers.
              </p>
            </div>
            <Form.Item name="approved_for_ai" valuePropName="checked" className="!mb-0">
              <Switch aria-label="Approve for AI drafting" />
            </Form.Item>
          </div>
        </Form>
      </Drawer>
    </div>
  );
}
