export function needsOnboarding(
  profile: { onboarding_status?: string | null; onboarding_skipped?: boolean | null } | null,
): boolean {
  if (!profile) return false;
  if (profile.onboarding_skipped || profile.onboarding_status === 'skipped' || profile.onboarding_status === 'complete') {
    return false;
  }
  return profile.onboarding_status === 'pending' || profile.onboarding_status === 'in_progress';
}

export function safeDashboardPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/onboarding') || value.startsWith('/login')) {
    return '/overview';
  }
  return value;
}
