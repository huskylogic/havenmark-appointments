import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BookFlow from "@/components/book-flow";
import { availability } from "@/lib/booking";
import { adminClient } from "@/lib/supabase/admin";
import type { BookingPage, Service } from "@/lib/types";
import { lengthOf } from "@/lib/when";
import { bookTime } from "./actions";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ s?: string }> };
export const metadata: Metadata = { title: "Book an appointment" };

export default async function PublicPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { s } = await searchParams;
  const admin = adminClient();
  const { data: page } = await admin.from("booking_pages").select("*").eq("slug", slug).maybeSingle<BookingPage>();
  if (!page) notFound();
  const { data } = page.is_open ? await admin.from("services").select("*").eq("workspace_id", page.workspace_id).order("position") : { data: [] };
  const services = (data ?? []) as Service[];
  const service = services.find((x) => x.id === s) ?? services[0];
  const slots = service ? await availability(admin, page, service.minutes) : null;
  return (
    <div className="public">
      <div className="pg" style={{ "--ac": page.accent } as React.CSSProperties}>
        <div className="hd"><h1>{page.title}</h1>{page.intro && <p>{page.intro}</p>}</div>
        {!service ? (
          <div className="f stack"><h2>Online booking is closed</h2><p>Please contact {page.title} directly for now.</p></div>
        ) : !slots ? (
          <div className="f stack"><h2>We can&apos;t show times right now</h2><p>Please try again in a few minutes, or contact {page.title} directly.</p></div>
        ) : (
          <BookFlow
            key={service.id}
            slots={slots}
            businessTz={page.tz}
            service={{ name: service.name, minutes: service.minutes, place: service.meet ? "Google Meet" : service.place, questions: service.questions }}
            action={bookTime.bind(null, slug, service.id)}
            side={services.map((x) => (
              <Link key={x.id} href={`/b/${slug}?s=${x.id}`} scroll={false} className={x.id === service.id ? "on" : undefined} aria-current={x.id === service.id ? "true" : undefined}>
                <b>{x.name}</b>
                <span className="meta">{[lengthOf(x.minutes), x.meet ? "Google Meet" : x.place].filter(Boolean).join(", ")}</span>
                {x.description && <span className="meta">{x.description}</span>}
              </Link>
            ))}
          />
        )}
      </div>
      <p className="by">Booking by Havenmark Appointments</p>
    </div>
  );
}
