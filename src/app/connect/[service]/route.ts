import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { connector } from "@/lib/connectors";
import { getSession } from "@/lib/session";
import { siteUrl } from "@/lib/site";

/** Sends the owner to Google or Zoom to approve the connection. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ service: string }> }) {
  const { isDemo, zoom } = await getSession();
  const { service } = await params;
  const site = await siteUrl();
  const c = connector(service, zoom);
  if (!c?.enabled() || isDemo) return NextResponse.redirect(`${site}/integrations`);
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(c.authorizeUrl(state, `${site}/connect/${service}/callback`));
  res.cookies.set("connect_state", state, { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", maxAge: 600, path: `/connect/${service}` });
  return res;
}
