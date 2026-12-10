'use client';

import { createClient } from '@/lib/supabase/client';
import { useState } from 'react';

export function useGoogleSignIn(next: string, onError: (message: string) => void) {
  const [loading, setLoading] = useState(false);

  async function start() {
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) {
      setLoading(false);
      onError('Google sign-in is unavailable right now. Use your email instead.');
    }
  }

  return { start, loading };
}
