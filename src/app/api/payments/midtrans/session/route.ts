import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured, siteUrl } from "@/lib/env";
import { createMidtransSnapSession, isMidtransConfigured } from "@/lib/payments/midtrans";

const schema = z.object({
  booking_id: z.string().uuid(),
});

/**
 * Creates a server-side Midtrans Snap checkout session for an approved/confirmed booking.
 * Never trusts client-supplied amounts: computes outstanding balance directly from PostgreSQL.
 */
export async function POST(req: Request) {
  if (!isSupabaseConfigured) return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  if (!isMidtransConfigured()) {
    return NextResponse.json(
      { error: "Online payments via Midtrans are not configured yet. Please use manual bank transfer or cash." },
      { status: 503 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid booking id" }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Fetch booking via caller's RLS (ensures caller owns the booking).
  const { data: booking } = await supabase
    .from("bookings")
    .select("id, booking_reference, total_price, status, motorcycles(brand, model)")
    .eq("id", parsed.data.booking_id)
    .eq("customer_id", user.id)
    .maybeSingle();

  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  if (!["approved", "confirmed", "active"].includes(booking.status)) {
    return NextResponse.json({ error: "Only approved or active bookings can be paid online." }, { status: 400 });
  }

  const { data: profile } = await supabase.from("profiles").select("full_name, email, phone").eq("id", user.id).single();
  const { data: prevPayments } = await supabase.from("payments").select("amount, kind, status").eq("booking_id", booking.id);
  const netPaid = (prevPayments ?? [])
    .filter((p) => p.status === "paid")
    .reduce((acc, p) => acc + (p.kind === "refund" ? -Number(p.amount) : Number(p.amount)), 0);

  const outstanding = Math.max(0, Number(booking.total_price) - netPaid);
  if (outstanding <= 0) {
    return NextResponse.json({ error: "This booking is already fully paid." }, { status: 400 });
  }

  const orderId = `${booking.booking_reference}-${randomUUID().slice(0, 8).toUpperCase()}`;
  const moto = booking.motorcycles as unknown as { brand?: string; model?: string } | null;

  try {
    const session = await createMidtransSnapSession({
      orderId,
      grossAmount: outstanding,
      customerName: profile?.full_name || "Customer",
      customerEmail: profile?.email || user.email || "customer@draiive.id",
      customerPhone: profile?.phone,
      itemName: `${moto?.brand ?? "Motorcycle"} ${moto?.model ?? ""} (${booking.booking_reference})`,
      finishUrl: `${siteUrl}/my-bookings/${booking.id}`,
    });

    // Record pending online payment with unique provider reference (reconciled ONLY by webhook).
    const admin = createAdminClient();
    await admin.from("payments").insert({
      booking_id: booking.id,
      amount: outstanding,
      method: "online",
      status: "pending",
      provider: "midtrans",
      transaction_reference: orderId,
      recorded_by: user.id,
    });

    return NextResponse.json({ token: session.token, redirect_url: session.redirect_url, order_id: orderId });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Payment session failed" }, { status: 502 });
  }
}
