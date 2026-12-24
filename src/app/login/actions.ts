"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string };

export async function authenticate(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const mode = fd.get("mode") === "signup" ? "signup" : "signin";
  const email = String(fd.get("email") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  if (mode === "signup") {
    if (password.length < 8) return { error: "Use at least 8 characters for your password." };
    const firm_name = String(fd.get("firm_name") ?? "").trim();
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { firm_name } } });
    if (error) return { error: error.message };
    if (!data.session) return { message: "Check your email to confirm your account, then sign in." };
  } else {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message === "Invalid login credentials" ? "That email and password don't match." : error.message };
  }
  redirect("/");
}
