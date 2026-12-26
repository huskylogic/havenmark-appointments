import { NextResponse, type NextRequest } from "next/server";
import { connector } from "@/lib/connectors";
import { getSession } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import { adminClient } from "@/lib/supabase/admin";

/** The owner comes back here after they approve or decline. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ service: string }> }) {
  const { workspaceId, isDemo, zoom } = await getSession();
  const { service } = await params;
  const site = await siteUrl();
  const c = connector(service, zoom);
  if (!c) return NextResponse.redirect(`${site}/integrations`);
  const q = request.nextUrl.searchParams;
  const saved = request.cookies.get("connect_state")?.value;
  let result = "failed";
  if (q.get("error")) result = "cancelled";
  else if (c.enabled() && !isDemo && saved && q.get("state") === saved && q.get("code")) {
    try {
      result = await c.connect(adminClient(), workspaceId, q.get("code")!, `${site}/connect/${service}/callback`);
    } catch (e) {
      console.error(`${service} connect failed:`, e instanceof Error ? e.message : e);
    }
  }
  const res = NextResponse.redirect(`${site}/integrations?${service}=${result}`);
  res.cookies.delete({ name: "connect_state", path: `/connect/${service}` });
  return res;
}
