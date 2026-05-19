import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { Card, SetupNotice } from "@/components/ui";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!hasSupabaseEnv()) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-lg">
          <SetupNotice />
        </div>
      </main>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) {
    redirect("/dashboard");
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">Contract Radar</p>
          <h1 className="mt-2 text-2xl font-semibold">Sign in</h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            Access is backed by Supabase Auth. Imported contract data comes only from Checkbook NYC.
          </p>
        </div>
        <AuthForm />
      </Card>
    </main>
  );
}
