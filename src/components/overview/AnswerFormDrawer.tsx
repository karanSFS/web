'use client';

import { CATEGORY_OPTIONS } from '@/components/overview/answer-categories';
import { AI_UNAVAILABLE, requestDraft, type AiAvailability, type DraftSource } from '@/lib/ai/client';
import type { AnswerCategory, SavedAnswer } from '@/lib/database.types';
import { Alert, App, Button, Drawer, Form, Input, Select, Tooltip } from 'antd';
import { Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export type AnswerFormValues = {
  question: string;
  category: AnswerCategory;
  project_id?: string | null;
  answer?: string;
};

type AnswerFormDrawerProps = {
  open: boolean;
  editing: SavedAnswer | null;
  projects: Array<{ id: string; name: string }>;
  onClose: () => void;
  onSubmit: (values: AnswerFormValues) => Promise<string | null>;
  ai: AiAvailability;
  charLimit: number;
};

export function AnswerFormDrawer({ open, editing, projects, onClose, onSubmit, ai, charLimit }: AnswerFormDrawerProps) {
  const { modal } = App.useApp();
  const [form] = Form.useForm<AnswerFormValues>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [sources, setSources] = useState<DraftSource[]>([]);

  async function generate() {
    const question = (form.getFieldValue('question') as string | undefined)?.trim() ?? '';
    if (question.length < 5) {
      await form.validateFields(['question']).catch(() => undefined);
      form.setFields([{ name: 'question', errors: ['Enter the question first so Draftly knows what to answer.'] }]);
      return;
    }
    setDrafting(true);
    setError(null);
    const result = await requestDraft({ kind: 'draft', question, charLimit });
    setDrafting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    form.setFieldValue('answer', result.answer);
    setSources(result.sources);
  }

  function onDraftClick() {
    const current = (form.getFieldValue('answer') as string | undefined)?.trim();
    if (!current) {
      void generate();
      return;
    }
    modal.confirm({
      title: 'Replace your answer?',
      content: 'The AI draft will replace what you have written in the Answer field.',
      okText: 'Replace',
      onOk: () => generate(),
    });
  }

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSources([]);
    if (editing) {
      form.setFieldsValue({
        question: editing.question,
        category: editing.category,
        project_id: editing.project_id,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({ category: 'general' });
    }
  }, [open, editing, form]);

  async function finish(values: AnswerFormValues) {
    setSaving(true);
    setError(null);
    const failure = await onSubmit(values);
    setSaving(false);
    if (failure) {
      setError(failure);
      return;
    }
    form.resetFields();
    onClose();
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="min(520px, 100vw)"
      title={
        <span className="text-[18px] font-extrabold tracking-[-0.02em]">
          {editing ? 'Edit answer details' : 'Add an answer'}
        </span>
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" loading={saving} onClick={() => form.submit()}>
            {editing ? 'Save changes' : 'Save answer'}
          </Button>
        </div>
      }
    >
      {error ? <Alert type="error" showIcon title={error} className="mb-4" /> : null}
      <Form form={form} layout="vertical" onFinish={finish} requiredMark={false}>
        <Form.Item
          name="question"
          label="Question"
          rules={[
            { required: true, whitespace: true, message: 'Enter the question this answer responds to.' },
            { max: 500, message: 'Keep the question under 500 characters.' },
          ]}
        >
          <Input placeholder="Describe a technical challenge you solved." maxLength={500} showCount />
        </Form.Item>
        <Form.Item name="category" label="Type">
          <Select options={CATEGORY_OPTIONS} />
        </Form.Item>
        <Form.Item
          name="project_id"
          label="Source project"
          extra={
            projects.length === 0 ? (
              <span>
                No projects yet.{' '}
                <Link href="/projects" className="font-semibold text-[#2846F5]">
                  Add a project story
                </Link>{' '}
                to link answers to it.
              </span>
            ) : undefined
          }
        >
          <Select
            allowClear
            placeholder={projects.length ? 'Choose a project' : 'No projects available'}
            disabled={projects.length === 0}
            options={projects.map((project) => ({ value: project.id, label: project.name }))}
          />
        </Form.Item>
        {!editing ? (
          <>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label htmlFor="answer-field" className="text-[14px] font-semibold text-[#0F1222]">
                Answer
              </label>
              {ai === 'ready' ? (
                <Button size="small" icon={<Sparkles size={14} />} loading={drafting} onClick={onDraftClick}>
                  Draft with AI
                </Button>
              ) : (
                <Tooltip title={AI_UNAVAILABLE[ai]}>
                  <span>
                    <Button size="small" icon={<Sparkles size={14} />} disabled>
                      Draft with AI
                    </Button>
                  </span>
                </Tooltip>
              )}
            </div>
            <Form.Item
              name="answer"
              rules={[{ max: 10000 }]}
              extra={
                sources.length ? (
                  <span>Drafted from {sources.map((src) => src.title).join(', ')}. Review it before saving.</span>
                ) : undefined
              }
            >
              <Input.TextArea
                id="answer-field"
                aria-label="Answer"
                autoSize={{ minRows: 6, maxRows: 14 }}
                maxLength={10000}
                showCount
                placeholder="Write the answer you want to reuse, or draft one from your approved stories."
              />
            </Form.Item>
          </>
        ) : null}
      </Form>
    </Drawer>
  );
}
