import { cancelTime } from "@/lib/public";

/** A plain form posts here, so cancelling works even without scripts. */
export async function POST(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await cancelTime(token);
  return new Response(null, { status: 303, headers: { Location: `/manage/${encodeURIComponent(token)}` } });
}
