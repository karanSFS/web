import { MAIL_COOLDOWN_MS } from '@/lib/auth-email';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const COOKIE = 'draftly_mail_gate';

function readGate(value: string | undefined): { at: number; key: string } | null {
  if (!value) return null;
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    decoded = value;
  }
  const split = decoded.indexOf(':');
  if (split < 0) return null;
  const time = Number(decoded.slice(0, split));
  const key = decoded.slice(split + 1);
  if (!time || !key) return null;
  return { at: time, key };
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { email?: string; action?: string; peek?: boolean };
  const email = body.email?.trim().toLowerCase() ?? '';
  const action = body.action?.trim() || 'signup';
  if (!email || !email.includes('@')) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });

  const store = await cookies();
  const current = readGate(store.get(COOKIE)?.value);
  const key = `${action}:${email}`;
  const elapsed = current && current.key === key ? Date.now() - current.at : MAIL_COOLDOWN_MS;
  if (current && current.key === key && elapsed < MAIL_COOLDOWN_MS) {
    const retryAfter = Math.ceil((MAIL_COOLDOWN_MS - elapsed) / 1000);
    return NextResponse.json(
      { error: `Please wait ${retryAfter} seconds before requesting another email.`, retryAfter },
      { status: 429 },
    );
  }

  if (body.peek) {
    return NextResponse.json({ ok: true, retryAfter: 0 });
  }

  const response = NextResponse.json({ ok: true, retryAfter: Math.ceil(MAIL_COOLDOWN_MS / 1000) });
  response.cookies.set(COOKIE, `${Date.now()}:${key}`, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 10,
  });
  return response;
}

export async function GET() {
  const store = await cookies();
  const current = readGate(store.get(COOKIE)?.value);
  const elapsed = current ? Date.now() - current.at : MAIL_COOLDOWN_MS;
  const retryAfter = current && elapsed < MAIL_COOLDOWN_MS ? Math.ceil((MAIL_COOLDOWN_MS - elapsed) / 1000) : 0;
  return NextResponse.json({ retryAfter });
}
