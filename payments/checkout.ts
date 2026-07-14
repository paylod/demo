/**
 * The payments module. Everything M-Pesa in this app happens here and nowhere else.
 *
 * No React, no DOM, no Next.js — plain Node. Drop it into an Express app, a worker or a cron job
 * unchanged. The rest of the app talks to it through `CheckoutView`, a flat object of strings and
 * booleans, and therefore never learns that M-Pesa exists.
 *
 * Notice what ISN'T here: no result-code table, no `switch (resultCode)`, no "is 4999 a failure?"
 * question. `@paylod/node` hands back a `PaymentOutcome` that is already decoded and already
 * renderable — a `message` for the human and a `retryable` flag that means *safe to charge again*.
 * This file's whole job is to look up the price, call the SDK, and drop the fields the browser
 * has no business seeing.
 *
 * The API key is read from `PAYLOD_API_KEY` and never leaves this process. `import "server-only"`
 * makes that a BUILD ERROR rather than a code review: the previous version of this demo shipped a
 * live `mp_live_` key into browser JavaScript, where any visitor with DevTools could spend it.
 */
import "server-only";

import {
  PaylodApiError,
  PaylodInvalidRequestError,
  PaylodTimeoutError,
  pendingOutcome,
  type PaymentOutcome,
} from "@paylod/node";

import { paylod } from "./client";
import { getOrder } from "./order";

/**
 * What crosses the wire to the browser.
 *
 * This is `PaymentOutcome` minus the developer detail (`code`, `detail`, the raw `payment`). The
 * UI renders `message` and gates its retry button on `retryable`; it has no use for a Daraja
 * result code, so we don't send it one. Keeping the payload to exactly what gets rendered is also
 * why the UI *can't* start branching on codes — they aren't there.
 *
 * `unavailable` is the one status the SDK doesn't produce: we couldn't even ask (bad phone number,
 * network down, key misconfigured). No money moved.
 */
export interface CheckoutView {
  readonly status: PaymentOutcome["status"] | "unavailable";
  /** Customer-facing, already decoded. Render this verbatim. */
  readonly message: string;
  /** SAFE TO CHARGE AGAIN — not merely "the user could press a button". Gate retry on this. */
  readonly retryable: boolean;
  readonly paid: boolean;
  readonly paymentId: string | null;
  readonly receipt: string | null;
}

const view = (o: PaymentOutcome): CheckoutView => ({
  status: o.status,
  message: o.message,
  retryable: o.retryable,
  paid: o.paid,
  paymentId: o.paymentId,
  receipt: o.receipt,
});

/**
 * Ring the customer's phone.
 *
 * Takes an ORDER ID, not an amount. The price is looked up server-side, so a payer who intercepts
 * this request cannot discount their own order.
 *
 * `attemptId` identifies ONE attempt to pay, and is passed straight through as the
 * `idempotencyKey`. This is the line that stops a double-clicked Pay button charging the customer
 * twice: send the same key again and paylod returns the ORIGINAL payment instead of pushing a
 * second STK prompt to the handset.
 *
 * In your app this is the id of the order row you inserted when checkout began — the value that
 * knows a retry of order 1042 is the same charge, and not the customer buying a second coffee.
 * Do not pass a fresh `randomUUID()` here: a key that changes on every call is the same as having
 * no key at all.
 */
export async function startCheckout(
  orderId: string,
  phone: string,
  attemptId: string,
): Promise<CheckoutView> {
  const order = getOrder(orderId);
  if (!order) return unavailable("That order does not exist.", false);

  try {
    const ack = await paylod.collect({
      amount: order.amount,
      phone,
      idempotencyKey: attemptId,
      description: order.name,
      metadata: { orderId: order.id },
    });
    // The prompt is now on the handset. That is a pending payment — render it like any other.
    return view(pendingOutcome(ack.paymentId));
  } catch (error) {
    return toUnavailable(error);
  }
}

/** Where has this payment got to? `check()` returns it already decoded. */
export async function readCheckout(paymentId: string): Promise<CheckoutView> {
  try {
    return view(await paylod.check(paymentId));
  } catch (error) {
    return toUnavailable(error);
  }
}

/**
 * The blocking variant: send the prompt, then wait for the money. This is what a background job
 * or a server-rendered checkout would use, and it is the entire integration in one call.
 */
export async function checkoutAndWait(
  orderId: string,
  phone: string,
  attemptId: string,
): Promise<CheckoutView> {
  const order = getOrder(orderId);
  if (!order) return unavailable("That order does not exist.", false);

  try {
    return view(
      await paylod.collectAndWait({
        amount: order.amount,
        phone,
        idempotencyKey: attemptId, // same charge twice → one prompt, one debit
      }),
    );
  } catch (error) {
    return toUnavailable(error);
  }
}

const unavailable = (message: string, retryable: boolean): CheckoutView => ({
  status: "unavailable",
  message,
  retryable,
  paid: false,
  paymentId: null,
  receipt: null,
});

/**
 * Turn a THROWN error into a view.
 *
 * Note what does not appear here: wrong PIN, cancelled, insufficient balance. Those are business
 * outcomes, not exceptions — the SDK returns them as data with a `message` already attached.
 * Everything below is a transport, config, or indeterminate problem.
 */
function toUnavailable(error: unknown): CheckoutView {
  // The customer may still be entering their PIN and may still pay. Do NOT call this a failure,
  // and do NOT offer a retry — that is how you charge someone twice.
  if (error instanceof PaylodTimeoutError) {
    return {
      status: "pending",
      message:
        "We haven't heard back from M-Pesa yet. If you approved the prompt your payment is " +
        "still going through — we'll confirm it shortly. Please don't pay twice.",
      retryable: false,
      paid: false,
      paymentId: error.paymentId,
      receipt: null,
    };
  }

  // Caught locally, before any network call — e.g. an unparseable phone number.
  if (error instanceof PaylodInvalidRequestError) return unavailable(error.message, true);

  if (error instanceof PaylodApiError) {
    // A bad API key is our problem, not the customer's. Don't put it in their face.
    if (error.isAuthError) {
      console.error("[paylod] API key rejected — check PAYLOD_API_KEY.", error.message);
      return unavailable("Payments are temporarily unavailable.", false);
    }
    return unavailable(error.message, error.isRateLimited);
  }

  console.error("[paylod] unexpected error", error);
  return unavailable("Could not reach the payments service.", true);
}
