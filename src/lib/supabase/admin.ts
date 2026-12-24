import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./server";

/**
 * Full database access, past Row Level Security. Only for the public booking pages
 * (visitors have no account) and Google sign-ins. Every query must name its workspace.
 */
export function adminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set.");
  return createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
