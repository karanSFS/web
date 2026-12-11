import { AuthShell } from '@/components/auth/AuthShell';
import { LoginForm } from '@/components/auth/LoginForm';
import { googleSignInEnabled } from '@/lib/supabase/providers';
import Link from 'next/link';
import { Suspense } from 'react';

export default async function LoginPage() {
  const google = await googleSignInEnabled();
  return (
    <AuthShell
      scene="login"
      formSide="right"
      title="Welcome back"
      subtitle="Sign in to your Draftly workspace."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link href="/signup" className="font-semibold text-[#2846F5] hover:underline">
            Sign up
          </Link>
        </>
      }
    >
      <Suspense fallback={<div className="h-56 animate-pulse rounded-[12px] bg-[#ECEDEF]" />}>
        <LoginForm google={google} />
      </Suspense>
    </AuthShell>
  );
}
