import Link from "next/link";
import ServiceForm from "@/components/service-form";
import { getConnection } from "@/lib/google";
import { getZoom } from "@/lib/zoom";
import { getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase/admin";
import type { Service } from "@/lib/types";

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const add = !!(await searchParams).add;
  const { supabase, workspaceId } = await getSession();
  const [{ data, error }, google, zoom] = await Promise.all([supabase.from("services").select("*").order("position"), getConnection(adminClient(), workspaceId), getZoom(adminClient(), workspaceId)]);
  if (error) throw new Error(error.message);
  return (
    <>
      <div className="row sp head">
        <div><h1>Services and questions</h1><p className="meta">What people can book, and what you ask them first.</p></div>
        <Link className="btn pri" href={add ? "/services" : "/services?add=1"}>{add ? "Don't add" : "Add a service"}</Link>
      </div>
      <div className="stack">
        {add && <ServiceForm meet={!!google} zoom={!!zoom} />}
        {(data as Service[]).map((s) => <ServiceForm key={s.id} service={s} meet={!!google} zoom={!!zoom} />)}
        {!data.length && !add && <p className="card pad">No services yet. Add one so people can book.</p>}
      </div>
    </>
  );
}
