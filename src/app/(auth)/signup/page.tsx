import { AuthShell } from '@/components/auth/AuthShell';
import { SignupForm } from '@/components/auth/SignupForm';
import { googleSignInEnabled } from '@/lib/supabase/providers';
import Link from 'next/link';

export default async function SignupPage() {
  const google = await googleSignInEnabled();
  return (
    <AuthShell
      title="Create an account"
      subtitle="Sign up for a Draftly workspace."
      footer={
        <>
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-[#2846F5] hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignupForm google={google} />
    </AuthShell>
  );
}
