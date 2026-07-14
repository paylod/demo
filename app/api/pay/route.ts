/**
 * POST /api/pay — start a payment.
 *
 * Thin on purpose. It takes an order id and a phone number, hands both to the payments module,
 * and serialises whatever comes back. It holds no M-Pesa knowledge of its own.
 *
 * Note the body it accepts: `{ orderId, phone, attemptId }`. There is deliberately no `amount`.
 * The price is looked up on the server, so a payer cannot POST `{ amount: 1 }` for a KES 5,000
 * order.
 *
 * `attemptId` identifies one attempt to pay. It becomes the paylod `Idempotency-Key`, so a
 * double-clicked Pay button sends the same id twice and the customer is charged once. In a real
 * shop this is your ORDER ROW's id, minted server-side when the customer starts checking out;
 * the demo has no database, so the browser mints one per attempt instead.
 */
import { randomUUID } from "node:crypto";

import { startCheckout } from "@/payments/checkout";
import { DEMO_ORDER } from "@/payments/order";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const phone = typeof body?.phone === "string" ? body.phone : "";
  const orderId = typeof body?.orderId === "string" ? body.orderId : DEMO_ORDER.id;
  // Fall back to a fresh id rather than to NO key: a client that forgets to send one still gets
  // a well-formed (if useless) key, and never silently loses the double-charge guard's shape.
  const attemptId = typeof body?.attemptId === "string" && body.attemptId.trim()
    ? body.attemptId.trim()
    : randomUUID();

  if (!phone.trim()) {
    return Response.json(
      {
        status: "unavailable",
        message: "Enter the phone number to charge.",
        retryable: true,
        paid: false,
        paymentId: null,
        receipt: null,
      },
      { status: 400 },
    );
  }

  const view = await startCheckout(orderId, phone, attemptId);
  return Response.json(view, { status: view.status === "unavailable" ? 400 : 202 });
}
