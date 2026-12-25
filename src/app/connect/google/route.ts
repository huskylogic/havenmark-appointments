import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl, googleEnabled } from "@/lib/google";
import { getSession } from "@/lib/session";
import { siteUrl } from "@/lib/site";

/** Sends the owner to Google to approve the calendar connection. */
export async function GET(request: NextRequest) {
  const { isDemo } = await getSession();
  const site = await siteUrl();
  if (!googleEnabled() || isDemo) return NextResponse.redirect(`${site}/integrations`);
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authorizeUrl(state, `${site}/connect/google/callback`));
  res.cookies.set("google_state", state, { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", maxAge: 600, path: "/connect/google" });
  return res;
}
