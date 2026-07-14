/**
 * POST /api/pay — start a payment.
 *
 * Thin on purpose. It takes an order id and a phone number, hands both to the payments module,
 * and serialises whatever comes back. It holds no M-Pesa knowledge of its own.
 *
 * Note the body it accepts: `{ orderId, phone }`. There is deliberately no `amount`. The price
 * is looked up on the server, so a payer cannot POST `{ amount: 1 }` for a KES 5,000 order.
 */
import { startCheckout } from "@/payments/checkout";
import { DEMO_ORDER } from "@/payments/order";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const phone = typeof body?.phone === "string" ? body.phone : "";
  const orderId = typeof body?.orderId === "string" ? body.orderId : DEMO_ORDER.id;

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

  const view = await startCheckout(orderId, phone);
  return Response.json(view, { status: view.status === "unavailable" ? 400 : 202 });
}
