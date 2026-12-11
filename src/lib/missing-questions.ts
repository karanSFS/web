import type { EducationEntry, Profile, Project, WorkExperience } from '@/lib/database.types';

export type MissingQuestion = {
  id: string;
  group: string;
  prompt: string;
  optional: boolean;
  kind: 'text' | 'textarea' | 'select' | 'chips';
  options?: string[];
  placeholder?: string;
};

function prefs(profile: Profile | null): Record<string, string> {
  const value = profile?.career_preferences;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, String(item ?? '')]));
}

function answered(profile: Profile | null, id: string): boolean {
  if (profile?.not_applicable?.includes(id)) return true;
  const stored = prefs(profile)[id];
  return Boolean(stored && stored.trim());
}

export function missingQuestions(
  profile: Profile | null,
  projects: Project[],
  experiences: WorkExperience[],
  education: EducationEntry[],
): MissingQuestion[] {
  const questions: MissingQuestion[] = [];
  const add = (question: MissingQuestion, empty: boolean) => {
    if (empty && !answered(profile, question.id) && !profile?.not_applicable?.includes(question.id)) questions.push(question);
  };

  add(
    { id: 'phone', group: 'Profile', prompt: 'What phone number should applications use?', optional: false, kind: 'text', placeholder: 'Phone number' },
    !profile?.phone?.trim(),
  );
  add(
    { id: 'location', group: 'Profile', prompt: 'Where are you currently based?', optional: false, kind: 'text', placeholder: 'City, country' },
    !profile?.location?.trim(),
  );
  add(
    { id: 'headline', group: 'Profile', prompt: 'What professional title should appear on your profile?', optional: true, kind: 'text', placeholder: 'Professional title' },
    !profile?.headline?.trim(),
  );
  add(
    { id: 'expected_salary', group: 'Career preferences', prompt: 'What is your expected salary?', optional: true, kind: 'text', placeholder: 'Expected salary' },
    true,
  );
  add(
    { id: 'notice_period', group: 'Career preferences', prompt: 'What is your notice period?', optional: true, kind: 'select', options: ['Immediately', '15 days', '30 days', '60 days', '90 days', 'More than 90 days'] },
    true,
  );
  add(
    { id: 'preferred_locations', group: 'Career preferences', prompt: 'Which locations do you prefer?', optional: true, kind: 'text', placeholder: 'Cities or regions' },
    true,
  );
  add(
    { id: 'relocation', group: 'Career preferences', prompt: 'Are you open to relocation?', optional: true, kind: 'select', options: ['Yes', 'No', 'Depends on the role'] },
    true,
  );
  add(
    { id: 'role_type', group: 'Career preferences', prompt: 'What type of role are you looking for?', optional: true, kind: 'text', placeholder: 'Role type' },
    true,
  );
  add(
    {
      id: 'work_arrangement',
      group: 'Career preferences',
      prompt: 'What is your preferred working arrangement?',
      optional: true,
      kind: 'chips',
      options: ['Remote', 'Hybrid', 'On-site', 'Flexible'],
    },
    true,
  );

  for (const project of projects.filter((item) => item.needs_details).slice(0, 4)) {
    add(
      {
        id: `project:${project.id}:contributions`,
        group: 'Projects',
        prompt: `What was your contribution to ${project.name}?`,
        optional: true,
        kind: 'textarea',
        placeholder: 'Your contribution',
      },
      !project.contributions?.trim(),
    );
    add(
      {
        id: `project:${project.id}:challenges`,
        group: 'Projects',
        prompt: `What technical challenge did you face on ${project.name}?`,
        optional: true,
        kind: 'textarea',
        placeholder: 'The challenge',
      },
      !project.challenges?.trim(),
    );
    add(
      {
        id: `project:${project.id}:solutions`,
        group: 'Projects',
        prompt: `How did you solve the challenge on ${project.name}?`,
        optional: true,
        kind: 'textarea',
        placeholder: 'How you solved it',
      },
      !project.solutions?.trim(),
    );
    add(
      {
        id: `project:${project.id}:outcomes`,
        group: 'Projects',
        prompt: `What was the outcome of ${project.name}?`,
        optional: true,
        kind: 'textarea',
        placeholder: 'The outcome',
      },
      !project.outcomes?.trim() && !project.achievements?.trim(),
    );
  }

  for (const experience of experiences.slice(0, 3)) {
    add(
      {
        id: `experience:${experience.id}:responsibilities`,
        group: 'Experience',
        prompt: `What were your main responsibilities at ${experience.company}?`,
        optional: true,
        kind: 'textarea',
        placeholder: 'Main responsibilities',
      },
      !experience.description?.trim() && !experience.highlights?.trim(),
    );
    add(
      {
        id: `experience:${experience.id}:achievement`,
        group: 'Experience',
        prompt: `What achievement are you most proud of from ${experience.company}?`,
        optional: true,
        kind: 'textarea',
        placeholder: 'An achievement already true for you',
      },
      !experience.highlights?.trim(),
    );
  }

  if (!education.length) {
    add(
      { id: 'education_note', group: 'Education', prompt: 'Do you want to add education later from the Education page?', optional: true, kind: 'select', options: ['I will add it later', 'Not applicable'] },
      true,
    );
  }

  return questions;
}

const ONBOARDING_ORDER = ['phone', 'location', 'headline', 'notice_period', 'work_arrangement', 'preferred_locations', 'role_type', 'relocation'];

export function onboardingQuestions(
  profile: Profile | null,
  projects: Project[],
  experiences: WorkExperience[],
  education: EducationEntry[],
): MissingQuestion[] {
  const missing = missingQuestions(profile, projects, experiences, education).filter((question) => ONBOARDING_ORDER.includes(question.id));
  return ONBOARDING_ORDER.map((id) => missing.find((question) => question.id === id)).filter((question): question is MissingQuestion => Boolean(question)).slice(0, 5);
}
