import { NextResponse, type NextRequest } from "next/server";
import { connect, googleEnabled } from "@/lib/google";
import { getSession } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import { adminClient } from "@/lib/supabase/admin";

/** Google sends the owner back here after they approve or decline. */
export async function GET(request: NextRequest) {
  const { workspaceId, isDemo } = await getSession();
  const site = await siteUrl();
  const q = request.nextUrl.searchParams;
  const saved = request.cookies.get("google_state")?.value;
  let result = "failed";
  if (q.get("error")) result = "cancelled";
  else if (googleEnabled() && !isDemo && saved && q.get("state") === saved && q.get("code")) {
    try {
      result = await connect(adminClient(), workspaceId, q.get("code")!, `${site}/connect/google/callback`);
    } catch (e) {
      console.error("Google connect failed:", e instanceof Error ? e.message : e);
    }
  }
  const res = NextResponse.redirect(`${site}/integrations?google=${result}`);
  res.cookies.delete({ name: "google_state", path: "/connect/google" });
  return res;
}
