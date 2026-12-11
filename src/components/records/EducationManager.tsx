'use client';

import { EmptyState } from '@/components/feedback/EmptyState';
import { Chip, IconTile, Panel, toneFor } from '@/components/ui/primitives';
import { createClient } from '@/lib/supabase/client';
import type { EducationEntry } from '@/lib/database.types';
import { dateRange } from '@/lib/dates';
import { Alert, App, Button, Drawer, Form, Input, Popconfirm, Tooltip } from 'antd';
import { CalendarDays, GraduationCap, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

type FormValues = {
  school: string;
  degree?: string;
  field_of_study?: string;
  location?: string;
  gpa?: string;
  start_date?: string;
  end_date?: string;
  highlights?: string;
};

function scoreParts(raw: string | null): { value: string; scale: string | null } | null {
  const text = raw?.trim();
  if (!text) return null;
  const outOf = /^([\d.]+)\s*(?:\/|out of)\s*([\d.]+)$/i.exec(text);
  if (outOf) return { value: outOf[1], scale: `out of ${outOf[2]}` };
  const percent = /^([\d.]+)\s*%$/.exec(text);
  if (percent) return { value: `${percent[1]}%`, scale: null };
  return { value: text, scale: null };
}

export function EducationManager({ initial, userId }: { initial: EducationEntry[]; userId: string }) {
  const router = useRouter();
  const { message } = App.useApp();
  const [items, setItems] = useState<EducationEntry[]>(initial);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<EducationEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form] = Form.useForm<FormValues>();
  const today = new Date().toISOString().slice(0, 10);

  const sorted = useMemo(
    () => [...items].sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || ''))),
    [items],
  );

  function openCreate() {
    setEditing(null);
    form.resetFields();
    setError(null);
    setOpen(true);
  }

  function openEdit(row: EducationEntry) {
    setEditing(row);
    form.setFieldsValue({
      school: row.school,
      degree: row.degree ?? '',
      field_of_study: row.field_of_study ?? '',
      location: row.location ?? '',
      gpa: row.gpa ?? '',
      start_date: row.start_date ?? '',
      end_date: row.end_date ?? '',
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
      school: values.school.trim(),
      degree: values.degree?.trim() || null,
      field_of_study: values.field_of_study?.trim() || null,
      location: values.location?.trim() || null,
      gpa: values.gpa?.trim() || null,
      start_date: values.start_date || null,
      end_date: values.end_date || null,
      highlights: values.highlights?.trim() || null,
    };
    const result = editing
      ? await supabase
          .from('education_entries')
          .update(payload)
          .eq('id', editing.id)
          .eq('user_id', userId)
          .select()
          .single()
      : await supabase
          .from('education_entries')
          .insert({ ...payload, user_id: userId })
          .select()
          .single();
    setSaving(false);
    if (result.error || !result.data) {
      setError(result.error?.message ?? 'Could not save this entry.');
      return;
    }
    const saved = result.data;
    setItems((prev) => (editing ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev]));
    setOpen(false);
    message.success(editing ? 'Education updated' : 'Education added');
    router.refresh();
  }

  async function onDelete(id: string) {
    const supabase = createClient();
    const { error: delError } = await supabase.from('education_entries').delete().eq('id', id).eq('user_id', userId);
    if (delError) {
      message.error(delError.message);
      return;
    }
    setItems((prev) => prev.filter((r) => r.id !== id));
    message.success('Education deleted');
    router.refresh();
  }

  return (
    <div>
      <div className="mb-5 flex items-center justify-between gap-3">
        <p className="m-0 text-[15px] font-semibold text-[#6B7280]">
          {items.length} qualification{items.length === 1 ? '' : 's'}
        </p>
        <Button type="primary" size="large" icon={<Plus size={17} />} onClick={openCreate}>
          Add education
        </Button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No education yet"
          description="Add your schools and degrees once, with scores and dates, so forms that ask again are quick to fill."
          action={
            <Button type="primary" size="large" onClick={openCreate}>
              Add your first qualification
            </Button>
          }
        />
      ) : (
        <ul className="m-0 grid list-none gap-5 p-0 md:grid-cols-2">
          {sorted.map((row) => {
            const score = scoreParts(row.gpa);
            const inProgress = Boolean(row.end_date && row.end_date > today);
            const range = row.start_label || row.end_label
              ? [row.start_label, row.end_label].filter(Boolean).join(' – ')
              : dateRange(row.start_date, row.end_date);
            return (
              <li key={row.id} className="draftly-fade-up">
                <Panel className="flex h-full flex-col p-5 sm:p-6">
                  <div className="flex items-start gap-4">
                    <IconTile icon={GraduationCap} tone={toneFor(row.school)} size={52} />
                    <div className="min-w-0 flex-1">
                      <h3 className="m-0 text-[18px] font-extrabold leading-snug tracking-[-0.02em]">{row.school}</h3>
                      <p className="m-0 mt-0.5 text-[15px] font-semibold text-[#3F4554]">
                        {[row.degree, row.field_of_study].filter(Boolean).join(', ') || 'Degree not added'}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Tooltip title="Edit">
                        <Button type="text" aria-label="Edit" icon={<Pencil size={16} />} onClick={() => openEdit(row)} />
                      </Tooltip>
                      <Popconfirm
                        title="Delete this education entry?"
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

                  <div className="mt-5 flex items-stretch gap-4">
                    <div className="flex min-w-[118px] flex-col justify-center rounded-[14px] bg-[#F6F7F9] px-4 py-3">
                      <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#6B7280]">Score</span>
                      {score ? (
                        <>
                          <span className="text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-[#0F1222]">
                            {score.value}
                          </span>
                          {score.scale ? <span className="text-[12.5px] font-medium text-[#6B7280]">{score.scale}</span> : null}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openEdit(row)}
                          className="mt-1 text-left text-[13.5px] font-semibold text-[#2846F5]"
                        >
                          Add score
                        </button>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-col justify-center gap-1.5 text-[13.5px] font-medium text-[#6B7280]">
                      {range ? (
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays size={14} /> {range}
                        </span>
                      ) : null}
                      {row.location ? (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin size={14} /> {row.location}
                        </span>
                      ) : null}
                      <span>
                        {inProgress ? <Chip tone="blue">In progress</Chip> : row.end_date ? <Chip tone="success">Completed</Chip> : null}
                      </span>
                    </div>
                  </div>

                  {row.highlights ? (
                    <p className="mb-0 mt-4 whitespace-pre-line border-t border-[#EEF0F3] pt-4 text-[14.5px] leading-relaxed text-[#3F4554]">
                      {row.highlights}
                    </p>
                  ) : null}
                </Panel>
              </li>
            );
          })}
        </ul>
      )}

      <Drawer
        title={<span className="text-[18px] font-extrabold">{editing ? 'Edit education' : 'Add education'}</span>}
        open={open}
        onClose={() => setOpen(false)}
        size="min(520px, 100vw)"
        destroyOnHidden
        footer={
          <div className="flex justify-end gap-2">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="primary" loading={saving} onClick={() => form.submit()}>
              {editing ? 'Save changes' : 'Add education'}
            </Button>
          </div>
        }
      >
        {error ? <Alert type="error" showIcon className="mb-4" title={error} /> : null}
        <Form form={form} layout="vertical" requiredMark={false} onFinish={onFinish} scrollToFirstError>
          <Form.Item label="School" name="school" rules={[{ required: true, whitespace: true, message: 'Enter the school.' }]}>
            <Input placeholder="University or school name" />
          </Form.Item>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Form.Item label="Degree" name="degree">
              <Input placeholder="B.Tech" />
            </Form.Item>
            <Form.Item label="Field of study" name="field_of_study">
              <Input placeholder="Computer Science" />
            </Form.Item>
            <Form.Item label="Location" name="location">
              <Input placeholder="City, Country" />
            </Form.Item>
            <Form.Item label="Score" name="gpa" extra="For example 8.6/10, 3.8/4, or 82%.">
              <Input placeholder="8.6/10" />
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
          <Form.Item label="Highlights" name="highlights">
            <Input.TextArea autoSize={{ minRows: 3, maxRows: 8 }} placeholder="Honours, coursework, or activities" />
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
}
