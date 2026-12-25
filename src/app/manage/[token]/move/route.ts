import { NextResponse } from "next/server";
import { moveTime } from "@/lib/public";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const fd = await request.formData().catch(() => null);
  if (!fd) return NextResponse.json({ error: "Please try again." }, { status: 400 });
  return NextResponse.json(await moveTime((await params).token, fd));
}
