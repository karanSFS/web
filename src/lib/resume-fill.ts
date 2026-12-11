import type { ResumeExtraction } from '@/lib/database.types';
import { generatedName } from '@/lib/profile-quality';
import { separateProjectIdentity } from '@/lib/resume-parser';
import { structureResume } from '@/lib/resume-parser';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';

export type FillResult = {
  profile: string[];
  experiences: number;
  education: number;
  projects: number;
};

const key = (value: string | null | undefined) => (value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const blank = (value: string | null | undefined) => !value || !value.trim();

/** Fills empty profile fields and adds resume records that are not already saved. Existing values stay as they are. */
export async function fillFromResume(
  supabase: SupabaseClient<Database>,
  userId: string,
  extracted: ResumeExtraction,
): Promise<FillResult> {
  const parsed = structureResume(extracted);
  const filled: FillResult = { profile: [], experiences: 0, education: 0, projects: 0 };

  const { data: profile } = await supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle();
  if (profile) {
    const patch: Database['public']['Tables']['profiles']['Update'] = {};
    const offer = (field: keyof typeof patch, value: string | null | undefined, label: string) => {
      if (!value || !blank(profile[field as keyof typeof profile] as string | null)) return;
      (patch as Record<string, string>)[field] = value;
      filled.profile.push(label);
    };
    offer('phone', extracted.phone, 'Phone');
    offer('linkedin_url', extracted.links.linkedin, 'LinkedIn');
    offer('github_url', extracted.links.github, 'GitHub');
    offer('website_url', extracted.links.website, 'Website');
    offer('full_name', parsed.fullName, 'Full name');
    offer('headline', parsed.headline, 'Headline');
    offer('location', parsed.location, 'Location');
    offer('summary', parsed.summary, 'About you');
    const nameSource = patch.full_name || profile.full_name;
    if (nameSource?.trim()) {
      const parts = nameSource.trim().split(/\s+/);
      if (generatedName(profile.first_name, profile.email)) patch.first_name = parts[0] ?? null;
      if ((blank(profile.last_name) || generatedName(profile.last_name, profile.email)) && parts.length > 1) {
        patch.last_name = parts.slice(1).join(' ');
      }
    }
    const have = new Set((profile.skills ?? []).map((skill) => skill.toLowerCase()));
    const additions = extracted.skills.filter((skill) => !have.has(skill.toLowerCase()));
    if (additions.length) {
      patch.skills = [...(profile.skills ?? []), ...additions].slice(0, 60);
      filled.profile.push(`${additions.length} skill${additions.length === 1 ? '' : 's'}`);
    }
    if (Object.keys(patch).length) {
      const { error } = await supabase.from('profiles').update(patch).eq('user_id', userId);
      if (error) throw new Error(error.message);
    }
  }

  const [{ data: experiences }, { data: education }, { data: projects }] = await Promise.all([
    supabase.from('work_experiences').select('*').eq('user_id', userId),
    supabase.from('education_entries').select('*').eq('user_id', userId),
    supabase.from('projects').select('id, name').eq('user_id', userId),
  ]);

  for (const item of parsed.experiences) {
    const match = (experiences ?? []).find(
      (row) => key(row.company) === key(item.company) && key(row.title) === key(item.title),
    );
    if (match) {
      const patch: Database['public']['Tables']['work_experiences']['Update'] = {};
      if (blank(match.location) && item.location) patch.location = item.location;
      if (blank(match.employment_type) && item.employment_type) patch.employment_type = item.employment_type;
      if (!match.start_date && item.start_date) patch.start_date = item.start_date;
      if (!match.end_date && item.end_date && !match.is_current) patch.end_date = item.end_date;
      if (blank(match.description) && item.description) patch.description = item.description;
      if (blank(match.highlights) && item.highlights) patch.highlights = item.highlights;
      if (Object.keys(patch).length) {
        await supabase.from('work_experiences').update(patch).eq('id', match.id).eq('user_id', userId);
      }
      continue;
    }
    const { error } = await supabase.from('work_experiences').insert({ ...item, user_id: userId });
    if (!error) filled.experiences += 1;
  }

  for (const item of parsed.education) {
    const match = (education ?? []).find(
      (row) => key(row.school) === key(item.school) && (!item.degree || !row.degree || key(row.degree) === key(item.degree)),
    );
    if (match) {
      const patch: Database['public']['Tables']['education_entries']['Update'] = {};
      if (blank(match.degree) && item.degree) patch.degree = item.degree;
      if (blank(match.field_of_study) && item.field_of_study) patch.field_of_study = item.field_of_study;
      if (!match.start_date && item.start_date) patch.start_date = item.start_date;
      if (!match.end_date && item.end_date) patch.end_date = item.end_date;
      if (blank(match.gpa) && item.gpa) patch.gpa = item.gpa;
      if (blank(match.highlights) && item.highlights) patch.highlights = item.highlights;
      if (Object.keys(patch).length) {
        await supabase.from('education_entries').update(patch).eq('id', match.id).eq('user_id', userId);
      }
      continue;
    }
    const { error } = await supabase.from('education_entries').insert({ ...item, user_id: userId });
    if (!error) filled.education += 1;
  }

  const names = new Set((projects ?? []).map((row) => key(row.name)));
  for (const item of parsed.projects) {
    const separated = separateProjectIdentity(item.name, item.url);
    if (names.has(key(separated.name))) continue;
    const { error } = await supabase.from('projects').insert({
      user_id: userId,
      name: separated.name,
      role: item.role,
      summary: item.summary,
      technologies: item.technologies,
      url: separated.url ?? item.url,
      approved_for_ai: false,
    });
    if (!error) {
      names.add(key(separated.name));
      filled.projects += 1;
    }
  }

  return filled;
}

export function describeFill(result: FillResult): string {
  const parts = [
    result.profile.length ? result.profile.join(', ') : '',
    result.experiences ? `${result.experiences} experience ${result.experiences === 1 ? 'entry' : 'entries'}` : '',
    result.education ? `${result.education} education ${result.education === 1 ? 'entry' : 'entries'}` : '',
    result.projects ? `${result.projects} project${result.projects === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  return parts.length ? `Filled from your resume: ${parts.join(', ')}.` : 'Your profile already has what this resume can fill.';
}
