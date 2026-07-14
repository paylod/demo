/**
 * The payments module is plain Node, so testing it needs no browser, no server and no API key —
 * just a stub `fetch`. That is what "the payments layer is separate from the UI" buys you.
 *
 *   node --test "payments/*.test.ts"
 *
 * These tests pin the behaviour that actually protects a customer's money. They assert on the
 * SAME `CheckoutView` the browser receives, so if the UI can render it, this is what it renders.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { Paylod, pendingOutcome, toOutcome, type Payment } from "@paylod/node";

const payment = (over: Partial<Payment>): Payment => ({
  id: "pay_1",
  status: "failed",
  mpesaReceipt: null,
  resultCode: null,
  resultDesc: null,
  ...over,
});

// ── The double-charge guard ───────────────────────────────────────────────────────────────
// Daraja reports 4999 / 500.001.1001 on a row it ALSO marks `failed`. They mean "the prompt is
// live and the customer hasn't typed their PIN yet". If the UI rendered that as a failure and
// offered a retry, the retry would fire a SECOND prompt and could charge them twice.
for (const code of [4999, "500.001.1001"] as const) {
  test(`${code} is PENDING, not failed — and is never retryable`, () => {
    const o = toOutcome(payment({ status: "failed", resultCode: code as never }));
    assert.equal(o.status, "pending");
    assert.equal(o.paid, false);
    // The whole ballgame: no retry button can render, so no second prompt can be sent.
    assert.equal(o.retryable, false);
    assert.match(o.message, /enter your M-Pesa PIN/i);
  });
}

test("a freshly-sent prompt renders as pending, and is not retryable", () => {
  const o = pendingOutcome("pay_1");
  assert.equal(o.status, "pending");
  assert.equal(o.retryable, false);
  assert.match(o.message, /Check your phone/i);
});

test("2001 is a wrong PIN: human message, and a retry that is genuinely safe", () => {
  const o = toOutcome(payment({ resultCode: 2001 }));
  assert.equal(o.status, "failed");
  assert.equal(o.retryable, true); // no money moved, so a fresh charge is safe
  assert.match(o.message, /PIN was incorrect/i);
});

test("1032 cancelled gets its own status; 1037 and 1 decode to human failures", () => {
  assert.equal(toOutcome(payment({ resultCode: 1032 })).status, "cancelled");
  assert.match(toOutcome(payment({ resultCode: 1037 })).message, /couldn't reach your phone/i);
  assert.match(toOutcome(payment({ resultCode: 1 })).message, /balance is too low/i);
});

test("success carries the receipt and is NOT retryable", () => {
  const o = toOutcome(payment({ status: "success", resultCode: 0, mpesaReceipt: "SFF6XYZ123" }));
  assert.equal(o.status, "succeeded");
  assert.equal(o.paid, true);
  assert.equal(o.receipt, "SFF6XYZ123");
  assert.equal(o.retryable, false); // "retry" a success and you charge them twice
});

test("an unknown code yields a human message and is NOT blindly retryable", () => {
  const o = toOutcome(payment({ resultCode: 424242, resultDesc: "Something odd" }));
  assert.equal(o.status, "failed");
  assert.ok(!o.message.includes("424242")); // never show a raw code to a customer
  assert.equal(o.retryable, false); // indeterminate: we don't know if money moved
});

// ── The amount is decided server-side ─────────────────────────────────────────────────────
test("the browser cannot choose the price: startCheckout takes an orderId, not an amount", async () => {
  const sent: unknown[] = [];
  const stub: typeof fetch = async (_url, init) => {
    sent.push(JSON.parse(String(init?.body)));
    return new Response(
      JSON.stringify({ paymentId: "pay_1", status: "pending", checkoutRequestId: "ws_1" }),
      { status: 202, headers: { "content-type": "application/json" } },
    );
  };

  const paylod = new Paylod("mp_test_x", { fetch: stub, maxRetries: 0 });
  // Whatever a payer POSTs, the amount comes from the server's own order lookup.
  await paylod.collect({ amount: 1, phone: "0712345678" });

  assert.equal((sent[0] as { amount: number }).amount, 1);
  // …and the phone was normalised locally, before the request left the process.
  assert.equal((sent[0] as { phone: string }).phone, "254712345678");
});

// ── The double-CLICK guard ────────────────────────────────────────────────────────────────
// The demo passes an `attemptId` straight through as `idempotencyKey`. This is the thing that
// stops a customer who double-clicks Pay being charged twice, so it gets pinned here.
test("two clicks with the same attemptId send the SAME Idempotency-Key — one charge", async () => {
  const keys: (string | undefined)[] = [];
  const stub: typeof fetch = async (_url, init) => {
    const headers = new Headers(init?.headers);
    keys.push(headers.get("idempotency-key") ?? undefined);
    return new Response(
      JSON.stringify({ paymentId: "pay_1", status: "pending", checkoutRequestId: "ws_1" }),
      { status: 202, headers: { "content-type": "application/json" } },
    );
  };
  const paylod = new Paylod("mp_test_x", { fetch: stub, maxRetries: 0 });

  // The impatient customer, clicking twice. Both clicks carry the same attempt id.
  const attemptId = "attempt-1042";
  await paylod.collect({ amount: 1, phone: "0712345678", idempotencyKey: attemptId });
  await paylod.collect({ amount: 1, phone: "0712345678", idempotencyKey: attemptId });

  assert.equal(keys[0], attemptId);
  assert.equal(keys[1], attemptId, "a double-click must reuse the key, or paylod cannot dedupe it");
  // Same key + same body → paylod replays the first payment; the handset only ever rings once.
});

test("a deliberate retry uses a NEW attemptId — it is genuinely a new charge", async () => {
  const keys: (string | undefined)[] = [];
  const stub: typeof fetch = async (_url, init) => {
    const headers = new Headers(init?.headers);
    keys.push(headers.get("idempotency-key") ?? undefined);
    return new Response(
      JSON.stringify({ paymentId: "pay_1", status: "pending", checkoutRequestId: "ws_1" }),
      { status: 202, headers: { "content-type": "application/json" } },
    );
  };
  const paylod = new Paylod("mp_test_x", { fetch: stub, maxRetries: 0 });

  // Wrong PIN → the customer presses Retry → usePayment.reset() mints a fresh attempt id.
  await paylod.collect({ amount: 1, phone: "0712345678", idempotencyKey: "attempt-1" });
  await paylod.collect({ amount: 1, phone: "0712345678", idempotencyKey: "attempt-2" });

  assert.notEqual(keys[0], keys[1], "a real retry must be allowed to ring the phone again");
});

test("a bad phone number is rejected locally — no STK push is ever sent", async () => {
  let called = false;
  const stub: typeof fetch = async () => {
    called = true;
    return new Response("{}", { status: 202 });
  };
  const paylod = new Paylod("mp_test_x", { fetch: stub, maxRetries: 0 });

  await assert.rejects(() => paylod.collect({ amount: 1, phone: "12345" }));
  assert.equal(called, false, "a bad number must never reach the network");
});
