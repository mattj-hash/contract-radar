import { redirect } from "next/navigation";
import { Navigation } from "@/components/navigation";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let email: string | null = null;

  if (hasSupabaseEnv()) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      redirect("/login");
    }
    email = data.user.email ?? null;
  }

  return (
    <div className="min-h-screen bg-background">
      <Navigation email={email} />
      <main className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-6 md:py-8">{children}</main>
    </div>
  );
}
