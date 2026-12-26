import Link from "next/link";
import { placeOf, type Service } from "@/lib/types";
import { lengthOf } from "@/lib/when";

/** The services beside the calendar, on the public page and on Add a booking. */
export default function ServiceList({ services, current, path }: { services: Service[]; current: string; path: string }) {
  return services.map((x) => (
    <Link key={x.id} href={`${path}?s=${x.id}`} scroll={false} className={x.id === current ? "on" : undefined} aria-current={x.id === current ? "true" : undefined}>
      <b>{x.name}</b>
      <span className="meta">{[lengthOf(x.minutes), placeOf(x)].filter(Boolean).join(", ")}</span>
      {x.description && <span className="meta">{x.description}</span>}
    </Link>
  ));
}
