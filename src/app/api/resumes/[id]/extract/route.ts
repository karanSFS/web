import { fillFromResume } from '@/lib/resume-fill';
import { linesFromItems, parseResume } from '@/lib/resume-parser';
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
import { extractTextItems, getDocumentProxy } from 'unpdf';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid resume id.' }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });

  const { data: resume } = await supabase
    .from('resumes')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!resume) return NextResponse.json({ error: 'Resume not found.' }, { status: 404 });

  await supabase
    .from('resumes')
    .update({ status: 'processing', error_message: null })
    .eq('id', id)
    .eq('user_id', user.id);

  async function fail(message: string, status = 422) {
    const { data } = await supabase
      .from('resumes')
      .update({ status: 'failed', error_message: message })
      .eq('id', id)
      .eq('user_id', user!.id)
      .select()
      .single();
    return NextResponse.json({ error: message, resume: data }, { status });
  }

  const download = await supabase.storage.from('resumes').download(resume.file_path);
  if (download.error || !download.data) return fail('The file could not be read from storage.', 500);

  try {
    const pdf = await getDocumentProxy(new Uint8Array(await download.data.arrayBuffer()));
    const { totalPages, items } = await extractTextItems(pdf);
    const lines = linesFromItems(items);
    if (lines.join('').trim().length < 20) {
      return fail('No selectable text was found. Scanned PDFs need a text layer to be read.');
    }
    const extracted = parseResume(lines, totalPages);
    const { data, error } = await supabase
      .from('resumes')
      .update({ status: 'extracted', extracted, error_message: null })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();
    if (error) return fail('The extracted details could not be saved.', 500);
    let filled = null;
    try {
      filled = await fillFromResume(supabase, user.id, extracted);
    } catch {
      filled = null;
    }
    return NextResponse.json({ resume: data, filled });
  } catch {
    return fail('This PDF could not be read. Try exporting it again as a standard PDF.');
  }
}
