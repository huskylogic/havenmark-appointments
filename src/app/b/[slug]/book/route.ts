import { NextResponse, type NextRequest } from "next/server";
import { bookTime } from "@/lib/public";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const fd = await request.formData().catch(() => null);
  if (!fd) return NextResponse.json({ error: "Please try again." }, { status: 400 });
  const service = request.nextUrl.searchParams.get("s") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(service)) return NextResponse.json({ error: "Please reload the page and try again." }, { status: 400 });
  return NextResponse.json(await bookTime((await params).slug, service, fd));
}
