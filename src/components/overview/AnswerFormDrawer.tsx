'use client';

import { AiAssist } from '@/components/ai/AiAssist';
import { CATEGORY_OPTIONS } from '@/components/overview/answer-categories';
import { AI_UNAVAILABLE, type AiAvailability } from '@/lib/ai/client';
import type { AnswerCategory, SavedAnswer } from '@/lib/database.types';
import { Alert, Button, Drawer, Form, Input, Select } from 'antd';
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
  const [form] = Form.useForm<AnswerFormValues>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      form.setFieldsValue({
        question: editing.question,
        category: editing.category,
        project_id: editing.project_id,
        answer: editing.answer,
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
        <Form.Item name="answer" label="Answer" rules={[{ max: 10000 }]}>
          <Input.TextArea
            id="answer-field"
            aria-label="Answer"
            autoSize={{ minRows: 6, maxRows: 14 }}
            maxLength={Math.min(charLimit || 2000, 10000)}
            showCount
            placeholder="Write the answer you want to reuse, or generate one from your saved information."
          />
        </Form.Item>
        <AiAssist
          field="answer"
          value={(Form.useWatch('answer', form) as string | undefined) ?? ''}
          charLimit={Math.min(charLimit || 2000, 4000)}
          contextHint={(Form.useWatch('question', form) as string | undefined) ?? 'Saved answer'}
          onApply={(text) => form.setFieldValue('answer', text)}
        />
        {ai !== 'ready' ? <p className="mt-2 text-[12.5px] text-[#6B7280]">{AI_UNAVAILABLE[ai]}</p> : null}
      </Form>
    </Drawer>
  );
}
