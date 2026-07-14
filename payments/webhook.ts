/**
 * What to do when paylod tells us a payment settled.
 *
 * Polling (`/api/pay/:id`) is how the BROWSER finds out. The webhook is how your SERVER finds
 * out, and it is the one you must actually trust: the customer can close the tab the instant
 * after they enter their PIN, and then polling never happens but the money still moves. Fulfil
 * the order here, not in the poller.
 *
 * This module holds the business reaction. The signature check lives one layer out, in the
 * route, because it is a property of the HTTP request rather than of the event.
 */
import "server-only";
import type { WebhookEvent } from "@paylod/node";

/**
 * Deliveries can arrive more than once (paylod retries until you 200, and a retry of an event
 * you already handled is normal, not a bug). Fulfilment must therefore be IDEMPOTENT — key it
 * on `paymentId`. A real app does this with a unique constraint in the database; an in-memory
 * Set is enough to make the shape obvious here, and is honestly labelled as not enough for
 * production.
 */
const fulfilled = new Set<string>();

export async function handlePaymentEvent(event: WebhookEvent): Promise<void> {
  const { paymentId, mpesaReceipt, decoded } = event.data;

  if (event.type === "payment.success") {
    if (fulfilled.has(paymentId)) return; // already shipped the coffee; do not ship it twice
    fulfilled.add(paymentId);
    console.log(`[webhook] ${paymentId} PAID — receipt ${mpesaReceipt}. Fulfilling order.`);
    return;
  }

  // payment.failed. `decoded` is populated by the API using the same catalog the SDK ships,
  // so this message is byte-identical to the one the UI showed the customer.
  console.log(
    `[webhook] ${paymentId} FAILED — ${decoded?.title ?? "unknown"}: ${decoded?.customerMessage ?? ""}`,
  );
}

/** Read-only view, so the demo page can show that the webhook actually fired. */
export function wasFulfilled(paymentId: string): boolean {
  return fulfilled.has(paymentId);
}
