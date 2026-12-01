import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { isMidtransConfigured, mapMidtransStatus, verifyMidtransSignature } from "@/lib/payments/midtrans";

/**
 * Midtrans server-to-server payment notification webhook.
 * 1. Verifies SHA-512 signature against MIDTRANS_SERVER_KEY.
 * 2. Deduplicates using unique (provider, event_id) in public.payment_events.
 * 3. Updates the matching payment row; the DB trigger recalculates booking payment_status
 *    and automatically confirms APPROVED bookings once the upfront threshold is met.
 */
export async function POST(req: Request) {
  if (!isSupabaseConfigured || !isMidtransConfigured()) {
    return NextResponse.json({ error: "Gateway not configured" }, { status: 503 });
  }

  const payload = await req.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { order_id, status_code, gross_amount, signature_key, transaction_status, fraud_status, transaction_id } = payload as Record<string, string>;
  if (!order_id || !status_code || !gross_amount || !signature_key || !transaction_status) {
    return NextResponse.json({ error: "Missing required Midtrans fields" }, { status: 400 });
  }

  if (!verifyMidtransSignature({ order_id, status_code, gross_amount, signature_key })) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const admin = createAdminClient();
  const eventId = `${transaction_id ?? order_id}:${transaction_status}:${status_code}`;

  // Idempotent insert: duplicate webhook deliveries hit the unique constraint and return 200.
  const { data: existingPayment } = await admin
    .from("payments")
    .select("id, status, amount")
    .eq("provider", "midtrans")
    .eq("transaction_reference", order_id)
    .maybeSingle();

  const { error: eventErr } = await admin.from("payment_events").insert({
    provider: "midtrans",
    event_id: eventId,
    payment_id: existingPayment?.id ?? null,
    payload,
  });

  if (eventErr?.code === "23505") {
    return NextResponse.json({ ok: true, duplicate: true });
  }
  if (eventErr) {
    return NextResponse.json({ error: "Failed to log event" }, { status: 500 });
  }

  if (!existingPayment) {
    return NextResponse.json({ ok: true, unmatched: true });
  }

  // Verify amount matches what we created on the server.
  if (Math.round(Number(gross_amount)) !== Math.round(Number(existingPayment.amount))) {
    return NextResponse.json({ error: "Amount mismatch" }, { status: 400 });
  }

  const nextStatus = mapMidtransStatus(transaction_status, fraud_status);
  // Never downgrade an already paid transaction via an out-of-order pending notification.
  if (existingPayment.status === "paid" && nextStatus !== "paid") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  await admin
    .from("payments")
    .update({
      status: nextStatus,
      paid_at: nextStatus === "paid" ? new Date().toISOString() : null,
      notes: `Midtrans ${transaction_status}${transaction_id ? ` (${transaction_id})` : ""}`,
    })
    .eq("id", existingPayment.id);

  await admin
    .from("payment_events")
    .update({ processed_at: new Date().toISOString() })
    .eq("provider", "midtrans")
    .eq("event_id", eventId);

  return NextResponse.json({ ok: true });
}
