'use client';

import { MissingAssistant } from '@/components/onboarding/MissingAssistant';
import { ResumeWorkspace } from '@/components/resume/ResumeWorkspace';
import type { Resume } from '@/lib/database.types';
import { Button } from 'antd';
import { GeistSans } from 'geist/font/sans';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

const STEPS = [
  { key: 'upload', label: 'Upload Resume' },
  { key: 'analyze', label: 'Analyze Resume' },
  { key: 'review', label: 'Review Extracted Information' },
  { key: 'missing', label: 'Complete Missing Details' },
  { key: 'finish', label: 'Finish Setup' },
] as const;

type Step = (typeof STEPS)[number]['key'];

export function OnboardingFlow({
  userId,
  initialStep,
  resumes,
  profile,
}: {
  userId: string;
  initialStep: string;
  resumes: Resume[];
  profile: {
    phone: string | null;
    linkedin_url: string | null;
    github_url: string | null;
    website_url: string | null;
    skills: string[];
    full_name: string | null;
    headline: string | null;
    location: string | null;
    summary: string | null;
  };
}) {
  const router = useRouter();
  const start = STEPS.some((step) => step.key === initialStep) ? (initialStep as Step) : 'upload';
  const [step, setStep] = useState<Step>(resumes.some((resume) => resume.review) && start === 'upload' ? 'review' : start);

  async function persist(next: Step, status = 'in_progress') {
    setStep(next);
    await fetch('/api/onboarding', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, step: next }),
    });
  }

  async function skip() {
    await fetch('/api/onboarding', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'skipped', skipped: true, step }),
    });
    router.push('/overview');
    router.refresh();
  }

  async function finish() {
    await persist('finish', 'complete');
    router.push('/overview');
    router.refresh();
  }

  return (
    <div className={`mx-auto max-w-[1180px] ${GeistSans.className}`}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.03em]">Set up your profile</h1>
          <p className="mb-0 mt-1 text-[15px] text-[#6B7280]">Upload a resume once, review what Draftly finds, and finish the details that are still missing.</p>
        </div>
        <Button onClick={() => void skip()}>Skip for now</Button>
      </div>

      <ol className="mb-5 flex list-none flex-wrap gap-2 p-0">
        {STEPS.map((item, index) => (
          <li key={item.key}>
            <button
              type="button"
              onClick={() => void persist(item.key)}
              className={`h-9 rounded-full px-3 text-[13px] font-semibold ${item.key === step ? 'bg-[#2846F5] text-white' : 'bg-white text-[#4B5160] ring-1 ring-[#E7E8EC]'}`}
            >
              {index + 1}. {item.label}
            </button>
          </li>
        ))}
      </ol>

      {step === 'upload' || step === 'analyze' || step === 'review' ? (
        <div className="space-y-3">
          {step === 'analyze' ? <p className="text-[14px] text-[#6B7280]">Analysis starts as soon as the resume is uploaded.</p> : null}
          <ResumeWorkspace
            userId={userId}
            initial={resumes}
            profile={profile}
            onboarding
            onConfirmed={() => void persist('missing')}
          />
          {step === 'upload' ? (
            <Button type="primary" onClick={() => void persist(resumes.length ? 'review' : 'analyze')}>
              Continue
            </Button>
          ) : null}
        </div>
      ) : null}

      {step === 'missing' ? (
        <MissingAssistant userId={userId} onDone={() => void persist('finish')} onLater={() => router.push('/overview')} />
      ) : null}

      {step === 'finish' ? (
        <div className="rounded-[16px] border border-[#E7E8EC] bg-white p-5">
          <h2 className="m-0 text-[20px] font-extrabold">Setup is ready</h2>
          <p className="mt-2 text-[14px] text-[#6B7280]">Confirmed resume details are saved. You can add optional project stories later.</p>
          <Button type="primary" onClick={() => void finish()}>
            Go to dashboard
          </Button>
        </div>
      ) : null}
    </div>
  );
}
