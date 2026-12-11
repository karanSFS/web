import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';

type Client = SupabaseClient<Database>;

async function listPrefix(supabase: Client, bucket: 'resumes' | 'avatars', prefix: string): Promise<string[]> {
  const paths: string[] = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 100, offset });
    if (error) throw new Error(error.message || 'Stored files could not be listed.');
    const items = data ?? [];
    for (const item of items) {
      if (!item.name) continue;
      const path = `${prefix}/${item.name}`;
      if (!item.id) paths.push(...(await listPrefix(supabase, bucket, path)));
      else paths.push(path);
    }
    if (items.length < 100) break;
    offset += 100;
  }
  return paths;
}

async function removePaths(supabase: Client, bucket: 'resumes' | 'avatars', paths: string[]) {
  for (let i = 0; i < paths.length; i += 50) {
    const chunk = paths.slice(i, i + 50);
    if (!chunk.length) continue;
    const { error } = await supabase.storage.from(bucket).remove(chunk);
    if (error) throw new Error(error.message || 'Stored files could not be removed.');
  }
}

/** Removes every storage object that belongs to this user before account records are deleted. */
export async function deleteUserStorage(supabase: Client, userId: string) {
  const [{ data: resumes, error: resumeError }, { data: profile, error: profileError }] = await Promise.all([
    supabase.from('resumes').select('file_path').eq('user_id', userId),
    supabase.from('profiles').select('avatar_path').eq('user_id', userId).maybeSingle(),
  ]);
  if (resumeError) throw new Error(resumeError.message);
  if (profileError) throw new Error(profileError.message);

  const resumePaths = new Set((resumes ?? []).map((row) => row.file_path).filter(Boolean));
  for (const path of await listPrefix(supabase, 'resumes', userId)) resumePaths.add(path);
  await removePaths(supabase, 'resumes', [...resumePaths]);

  const avatarPaths = new Set<string>();
  if (profile?.avatar_path) avatarPaths.add(profile.avatar_path);
  for (const path of await listPrefix(supabase, 'avatars', userId)) avatarPaths.add(path);
  await removePaths(supabase, 'avatars', [...avatarPaths]);

  const leftover = [
    ...(await listPrefix(supabase, 'resumes', userId)),
    ...(await listPrefix(supabase, 'avatars', userId)),
  ];
  if (leftover.length) throw new Error('Stored files could not be fully removed.');
}
