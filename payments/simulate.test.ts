/**
 * The failure paths, driven for real — with no phone.
 *
 * `checkout.test.ts` proves the *decoding* is right by handing `toOutcome()` a payment record it
 * built itself. That is a unit test, and it can only ever tell you that the SDK agrees with the
 * SDK. What it cannot tell you is whether THIS APP does the right thing when a real customer
 * really cancels — because producing that used to require a handset, a thumb, and a wrong PIN.
 *
 * So the interesting paths never got tested. That is exactly backwards for a payments app.
 *
 * These tests drive `startCheckout()` and `readCheckout()` — the app's own code, completely
 * unchanged — over a REAL sandbox payment, and force each of the five outcomes from here.
 * `PAYLOD_SIMULATE=1` puts `payments/client.ts` in simulator mode, so `collect()` creates a
 * simulated payment instead of ringing a phone. Everything downstream is production code: the
 * real payment row, the real Daraja result codes, the real settlement path, a real signed webhook.
 *
 *   PAYLOD_SIMULATE=1 PAYLOD_API_KEY=mp_test_… npm test
 *
 * Without those two variables these skip, so `npm test` stays green and offline. The key must be
 * a sandbox (`mp_test_`) key — the SDK refuses a `mp_live_` key locally, from the prefix alone,
 * before a request is ever sent. Nothing can reach a real phone from here.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { Paylod, PaylodSandboxOnlyError, type SimOutcomeId } from "@paylod/node";

const SIMULATING =
  process.env.PAYLOD_SIMULATE === "1" && (process.env.PAYLOD_API_KEY ?? "").startsWith("mp_test_");

const live = {
  skip: SIMULATING
    ? false
    : "run with PAYLOD_SIMULATE=1 and a mp_test_… PAYLOD_API_KEY to drive the live simulator",
};

// Imported lazily and ONLY when simulating. `payments/client.ts` throws at import time if there is
// no API key — which is correct (a client that would 401 on its first call is not worth having),
// but it means a plain `npm test` with no key must not touch it. This keeps the suite green and
// offline for anyone who just cloned the repo.
const { startCheckout, readCheckout } = SIMULATING
  ? await import("./checkout")
  : ({} as typeof import("./checkout"));
const { paylod } = SIMULATING ? await import("./client") : ({} as typeof import("./client"));

/** What the app must do for each outcome. This table IS the spec for the checkout UI. */
const EXPECTED: Record<
  SimOutcomeId,
  { status: string; paid: boolean; retryable: boolean; message: RegExp }
> = {
  approve: { status: "succeeded", paid: true, retryable: false, message: /thank you/i },
  wrong_pin: { status: "failed", paid: false, retryable: true, message: /PIN was incorrect/i },
  insufficient_funds: {
    status: "failed",
    paid: false,
    retryable: true,
    message: /balance is too low/i,
  },
  user_cancelled: { status: "cancelled", paid: false, retryable: true, message: /cancelled/i },
  timeout: { status: "failed", paid: false, retryable: true, message: /expired/i },
};

const entries = Object.entries(EXPECTED) as [SimOutcomeId, (typeof EXPECTED)[SimOutcomeId]][];

for (const [outcome, expected] of entries) {
  test(`${outcome}: the app's own checkout renders it correctly, with no handset`, live, async () => {
    // 1. The app's charge path, verbatim. In simulator mode no phone rings.
    const started = await startCheckout(
      "demo-order",
      "0712345678",
      `attempt-${outcome}-${Date.now()}`,
    );
    assert.equal(started.status, "pending", started.message);
    assert.equal(started.retryable, false, "a live prompt must NEVER offer a retry");
    assert.ok(started.paymentId);

    // 2. Force what the customer did. No thumb required.
    await paylod.simulate.outcome(started.paymentId, outcome);

    // 3. The app's own read path, verbatim — a real /status read of a real settled payment.
    const view = await readCheckout(started.paymentId);

    assert.equal(view.status, expected.status);
    assert.equal(view.paid, expected.paid);
    assert.equal(view.retryable, expected.retryable, "retryable means SAFE TO CHARGE AGAIN");
    assert.match(view.message, expected.message);
    if (expected.paid) assert.ok(view.receipt, "a successful payment must carry an M-Pesa receipt");
    else assert.equal(view.receipt, null);
  });
}

test("a settled payment cannot be settled twice — the prompt is spent", live, async () => {
  const started = await startCheckout("demo-order", "0712345678", `attempt-once-${Date.now()}`);
  await paylod.simulate.outcome(started.paymentId!, "approve");
  // Same as a real handset: you cannot pay for the same prompt twice.
  await assert.rejects(() => paylod.simulate.outcome(started.paymentId!, "wrong_pin"));
});

// ── The fence ─────────────────────────────────────────────────────────────────────────────
// Needs no key and no network: the SDK refuses a production key from its prefix alone. A test
// harness that could point the simulator at a real till would be worse than having no simulator.
test("a mp_live_ key can never reach the simulator — refused locally, before any request", async () => {
  assert.throws(() => new Paylod("mp_live_deadbeef", { simulate: true }), PaylodSandboxOnlyError);
  await assert.rejects(
    () => new Paylod("mp_live_deadbeef").simulate.pay({ outcome: "approve" }),
    PaylodSandboxOnlyError,
  );
});
