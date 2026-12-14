export const MAIL_COOLDOWN_MS = 60_000;

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return 'your email';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'•'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

export function friendlyAuthError(error: { message?: string; code?: string; status?: number } | null | undefined): string {
  const code = error?.code ?? '';
  const message = error?.message ?? '';
  if (code === 'over_email_send_rate_limit' || /email rate limit exceeded/i.test(message)) {
    return 'Draftly’s email provider allows only 2 confirmation emails per hour for the whole project. Wait a full hour after the last successful signup email, then try once — or sign in if this email already works, or use Google sign-in.';
  }
  if (code === 'over_request_rate_limit' || error?.status === 429 || /rate limit/i.test(message)) {
    return 'Too many requests were sent from this device. Wait a minute, then try again.';
  }
  if (code === 'user_already_exists' || /already registered|already exists/i.test(message)) {
    return 'If this email already has an account, sign in or reset the password.';
  }
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
    return 'Confirm your email before signing in.';
  }
  if (code === 'email_address_invalid' || /invalid email/i.test(message)) {
    return 'Enter a valid email address.';
  }
  if (code === 'signup_disabled') return 'New accounts cannot be created right now.';
  return message || 'Something went wrong. Try again.';
}

export function cooldownKey(action: string, email: string) {
  return `draftly-mail:${action}:${email.trim().toLowerCase()}`;
}

export function remainingCooldown(action: string, email: string, now = Date.now()): number {
  if (typeof window === 'undefined') return 0;
  const raw = window.localStorage.getItem(cooldownKey(action, email));
  const started = raw ? Number(raw) : 0;
  if (!started) return 0;
  return Math.max(0, MAIL_COOLDOWN_MS - (now - started));
}

export function markMailSent(action: string, email: string) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(cooldownKey(action, email), String(Date.now()));
}
