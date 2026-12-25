import { sendReminders } from "@/lib/send-reminders";
import { adminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

/** Called by the database's timer. It only sends what is due, once, and says nothing about it. */
export async function POST() {
  try {
    await sendReminders(adminClient());
  } catch (e) {
    console.error("Reminders failed:", e instanceof Error ? e.message : e);
  }
  return new Response(null, { status: 204 });
}
