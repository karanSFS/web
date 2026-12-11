import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';
import type { User } from '@supabase/supabase-js';

export const DELETE_REAUTH_COOKIE = 'draftly_delete_reauth';
export const DELETE_REAUTH_PENDING_COOKIE = 'draftly_delete_reauth_pending';
export const DELETE_REAUTH_MAX_AGE = 10 * 60;

export const ACCOUNT_DELETION_MESSAGE =
  'Are you sure you want to delete your account? Your profile, resumes, projects, professional information, saved answers and AI knowledge base will be permanently deleted. This action cannot be undone.';

export function deletionSecret(): string | null {
  const secret = process.env.ACCOUNT_DELETION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createReauthCookie(userId: string, secret: string, maxAge = DELETE_REAUTH_MAX_AGE) {
  const expires = Math.floor(Date.now() / 1000) + maxAge;
  const payload = `${userId}.${expires}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function reauthCookieMatches(value: string | undefined, userId: string, secret: string) {
  if (!value) return false;
  const parts = value.split('.');
  if (parts.length !== 3) return false;
  const [cookieUser, expiresRaw, signature] = parts;
  const expires = Number(expiresRaw);
  if (cookieUser !== userId || !Number.isFinite(expires) || expires < Math.floor(Date.now() / 1000)) return false;
  return safeEqual(signature, sign(`${cookieUser}.${expiresRaw}`, secret));
}

export function authMethods(user: User) {
  const providers = new Set((user.identities ?? []).map((identity) => identity.provider));
  const password = providers.has('email') || providers.size === 0;
  const google = providers.has('google');
  return { password, google };
}

export const reauthCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: DELETE_REAUTH_MAX_AGE,
};
