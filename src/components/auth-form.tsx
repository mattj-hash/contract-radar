"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { inputClass } from "@/components/ui";

type Mode = "sign-in" | "sign-up";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setLoading(true);
        setMessage(null);

        const formData = new FormData(event.currentTarget);
        const email = String(formData.get("email") ?? "");
        const password = String(formData.get("password") ?? "");
        const supabase = createSupabaseBrowserClient();
        const result =
          mode === "sign-in"
            ? await supabase.auth.signInWithPassword({ email, password })
            : await supabase.auth.signUp({ email, password });

        setLoading(false);

        if (result.error) {
          setMessage(result.error.message);
          return;
        }

        router.push("/dashboard");
        router.refresh();
      }}
    >
      <div className="grid grid-cols-2 gap-1 rounded-md bg-zinc-100 p-1">
        <button
          type="button"
          className={`rounded px-3 py-2 text-sm font-medium ${mode === "sign-in" ? "bg-white shadow-sm" : "text-muted"}`}
          onClick={() => setMode("sign-in")}
        >
          Sign in
        </button>
        <button
          type="button"
          className={`rounded px-3 py-2 text-sm font-medium ${mode === "sign-up" ? "bg-white shadow-sm" : "text-muted"}`}
          onClick={() => setMode("sign-up")}
        >
          Create user
        </button>
      </div>
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <input className={inputClass} name="email" type="email" required autoComplete="email" />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Password</span>
        <input className={inputClass} name="password" type="password" required autoComplete="current-password" />
      </label>
      {message ? <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{message}</p> : null}
      <button
        type="submit"
        disabled={loading}
        className="h-10 w-full rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-teal-800 disabled:opacity-60"
      >
        {loading ? "Working..." : mode === "sign-in" ? "Sign in" : "Create account"}
      </button>
    </form>
  );
}
