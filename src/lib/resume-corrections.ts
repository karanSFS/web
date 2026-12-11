import type { Profile, Project, WorkExperience, EducationEntry } from '@/lib/database.types';
import { generatedName, looksLikeHeadingValue, meaningfulSummary } from '@/lib/profile-quality';
import type { ResumeReview } from '@/lib/resume-schema';

export type CorrectionItem = {
  id: string;
  group: 'Profile' | 'Skills' | 'Experience' | 'Education' | 'Projects';
  label: string;
  current: string;
  proposed: string;
  recommended: boolean;
};

const text = (value: string | null | undefined) => value?.trim() || '';
const same = (a: string, b: string) => a.toLowerCase().replace(/\s+/g, ' ') === b.toLowerCase().replace(/\s+/g, ' ');

function weak(value: string, email?: string | null) {
  return !value || generatedName(value, email) || looksLikeHeadingValue(value) || !meaningfulSummary(value) && value.length < 3;
}

export function compareCorrections(
  review: ResumeReview,
  profile: Profile | null,
  experiences: WorkExperience[],
  education: EducationEntry[],
  projects: Project[],
): CorrectionItem[] {
  const items: CorrectionItem[] = [];
  for (const field of review.personal) {
    if (field.key === 'email') continue;
    const proposed = text(field.value);
    if (!proposed) continue;
    const current = text(profile?.[field.key as keyof Profile] as string | null | undefined);
    if (same(current, proposed)) continue;
    const invalid =
      !current ||
      generatedName(current, profile?.email) ||
      looksLikeHeadingValue(current) ||
      (field.key === 'summary' && !meaningfulSummary(current));
    items.push({
      id: `personal:${field.key}`,
      group: 'Profile',
      label: field.label,
      current: current || 'Empty',
      proposed,
      recommended: invalid || !current,
    });
  }

  const currentSkills = profile?.skills ?? [];
  const proposedSkills = review.skills ?? [];
  if (proposedSkills.length && currentSkills.join('|').toLowerCase() !== proposedSkills.join('|').toLowerCase()) {
    const messy = currentSkills.some((skill) => skill.split(' ').length > 3 || /core languages|frontend & ui|state & apis/i.test(skill));
    items.push({
      id: 'skills',
      group: 'Skills',
      label: 'Skills',
      current: currentSkills.join(', ') || 'Empty',
      proposed: proposedSkills.join(', '),
      recommended: !currentSkills.length || messy,
    });
  }

  for (const item of review.experiences) {
    const match = experiences.find(
      (row) => row.company.trim().toLowerCase() === item.company.trim().toLowerCase() && row.title.trim().toLowerCase() === item.title.trim().toLowerCase(),
    );
    const proposed = [item.title, item.company, item.description].filter(Boolean).join(' · ');
    const current = match ? [match.title, match.company, match.description].filter(Boolean).join(' · ') : '';
    if (match && same(current, proposed)) continue;
    items.push({
      id: `experience:${item.id}`,
      group: 'Experience',
      label: `${item.title} at ${item.company}`,
      current: current || 'Not saved',
      proposed,
      recommended: !match || !match.description,
    });
  }

  for (const item of review.education) {
    const match = education.find((row) => row.school.trim().toLowerCase() === item.school.trim().toLowerCase());
    const proposed = [item.degree, item.school, item.gpa].filter(Boolean).join(', ');
    const current = match ? [match.degree, match.school, match.gpa].filter(Boolean).join(', ') : '';
    if (match && same(current, proposed)) continue;
    items.push({
      id: `education:${item.id}`,
      group: 'Education',
      label: item.school,
      current: current || 'Not saved',
      proposed,
      recommended: !match,
    });
  }

  for (const item of review.projects) {
    const match = projects.find((row) => row.name.trim().toLowerCase() === item.name.trim().toLowerCase());
    const proposed = [item.name, item.url, item.summary].filter(Boolean).join(' · ');
    const current = match ? [match.name, match.url, match.summary].filter(Boolean).join(' · ') : '';
    if (match && same(current, proposed) && !/https?:|\.[a-z]{2,}/i.test(match.name)) continue;
    items.push({
      id: `project:${item.id}`,
      group: 'Projects',
      label: item.name,
      current: current || 'Not saved',
      proposed,
      recommended: !match || /https?:|\.(com|in|net|one)\b/i.test(match?.name ?? ''),
    });
  }

  void weak;
  return items;
}
