import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Midtrans Snap payment gateway integration layer (server-only).
 * Never runs fake payment processing: when credentials are absent, `isMidtransConfigured()`
 * returns false and callers surface a clear message to use manual bank transfer / cash.
 */
export function isMidtransConfigured() {
  return Boolean(process.env.MIDTRANS_SERVER_KEY && process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY);
}

function snapBaseUrl() {
  return process.env.MIDTRANS_IS_PRODUCTION === "true"
    ? "https://app.midtrans.com/snap/v1"
    : "https://app.sandbox.midtrans.com/snap/v1";
}

export interface SnapSessionRequest {
  orderId: string;
  grossAmount: number;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  itemName: string;
  finishUrl: string;
}

export async function createMidtransSnapSession(req: SnapSessionRequest): Promise<{ token: string; redirect_url: string }> {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) throw new Error("Midtrans is not configured.");

  const auth = Buffer.from(`${serverKey}:`).toString("base64");
  const res = await fetch(`${snapBaseUrl()}/transactions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: req.orderId,
        gross_amount: Math.round(req.grossAmount),
      },
      item_details: [
        {
          id: req.orderId,
          price: Math.round(req.grossAmount),
          quantity: 1,
          name: req.itemName.slice(0, 50),
        },
      ],
      customer_details: {
        first_name: req.customerName || "Customer",
        email: req.customerEmail,
        phone: req.customerPhone ?? undefined,
      },
      callbacks: {
        finish: req.finishUrl,
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Midtrans error (${res.status}): ${body.slice(0, 180)}`);
  }
  return (await res.json()) as { token: string; redirect_url: string };
}

/**
 * Verifies a Midtrans webhook signature per Midtrans spec:
 *   SHA512(order_id + status_code + gross_amount + serverKey)
 * Uses constant-time comparison to avoid timing attacks.
 */
export function verifyMidtransSignature(payload: {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
}): boolean {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey || !payload.signature_key) return false;
  const expected = createHash("sha512")
    .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`)
    .digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(payload.signature_key, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Maps Midtrans transaction_status + fraud_status to our internal payment_status enum. */
export function mapMidtransStatus(txStatus: string, fraudStatus?: string): "paid" | "pending" | "failed" | "cancelled" {
  if (txStatus === "capture") return fraudStatus === "challenge" ? "pending" : "paid";
  if (txStatus === "settlement") return "paid";
  if (txStatus === "pending") return "pending";
  if (txStatus === "cancel" || txStatus === "expire") return "cancelled";
  return "failed";
}
