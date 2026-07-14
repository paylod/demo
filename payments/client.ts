/**
 * The one paylod client for the whole app.
 *
 * This is the entire setup. One API key, no base URL, no consumer key, no consumer secret, no
 * passkey, no shortcode, no OAuth token to cache and refresh, and no public callback URL to
 * expose with ngrok. If you have integrated Daraja directly, you will remember all seven.
 *
 * `import "server-only"` is load-bearing. This key can move money out of a real till; if anyone
 * ever imports this file from a client component the BUILD FAILS, rather than quietly shipping
 * the key to every visitor's DevTools. The previous version of this demo did exactly that.
 */
import "server-only";
import { Paylod } from "@paylod/node";

/**
 * `PAYLOD_SIMULATE=1` puts the client in **simulator mode**: `collect()` creates a real sandbox
 * payment instead of ringing a phone. Nothing else changes — the same payment row, the same
 * Daraja result codes, the same signed webhook, the same `PaymentOutcome`.
 *
 * This is the line that makes this app's own charge path testable (see `simulate.test.ts`).
 * `startCheckout()` and `readCheckout()` do not know it exists.
 *
 * It cannot go wrong in production: the SDK throws from this constructor if the flag is set with
 * anything other than a `mp_test_…` key, so a simulated checkout can never be served to a real
 * customer, and a real STK prompt can never be fired from a test.
 */
export const paylod = new Paylod(process.env.PAYLOD_API_KEY, {
  simulate: process.env.PAYLOD_SIMULATE === "1",
});
