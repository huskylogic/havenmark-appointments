import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { BookingPage } from "./types";

/** The signed-in person, their workspace and its booking page. Goes to /login when signed out. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/login");
  const { data: member } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", claims.sub).limit(1).maybeSingle();
  if (!member) throw new Error("This login has no workspace.");
  const workspaceId = member.workspace_id as string;
  const [{ data: ws }, { data: page }] = await Promise.all([
    supabase.from("workspaces").select("name, is_demo, zoom").eq("id", workspaceId).single(),
    supabase.from("booking_pages").select("*").eq("workspace_id", workspaceId).single<BookingPage>(),
  ]);
  if (!ws || !page) throw new Error("Couldn't load your workspace.");
  return { supabase, email: (claims.email as string) ?? "", workspaceId, isDemo: ws.is_demo as boolean, zoom: ws.zoom as boolean, page };
});
