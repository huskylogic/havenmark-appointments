import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * Where links in Supabase's emails land, such as "confirm your new email".
 * Finishes the step, then goes on to the page named by ?next=.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const rawNext = url.searchParams.get("next") ?? "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const supabase = await createClient();

  let ok = !url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  if (ok && code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  else if (ok && tokenHash && type) ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;

  // A relative address keeps the browser on the host the link was opened
  // on, so the sign-in cookie applies.
  const sep = next.includes("?") ? "&" : "?";
  return new NextResponse(null, { status: 303, headers: { Location: `${next}${sep}confirmed=${ok ? "1" : "0"}` } });
}
