/**
 * POST /api/webhooks/paylod — the settled-payment callback.
 *
 * THIS ENDPOINT IS PUBLIC. Anyone on the internet can POST to it, and what they will try to
 * POST is `{"type":"payment.success","data":{"paymentId":"…"}}` to get a free order. The only
 * thing standing between that request and your fulfilment logic is the signature.
 *
 *   header:    x-webhook-signature: t=<unix-seconds>,v1=<hex>
 *   signed:    HMAC-SHA256(secret, `${t}.${rawBody}`)
 *   tolerance: 300s, so a captured-and-replayed body goes stale
 *
 * `paylod.webhookHandler()` does all of that — constant-time compare, timestamp window, raw
 * bytes — and calls your handler only if it checks out. It answers 400 on a bad signature and
 * 500 if your handler throws, which is what you want: a 500 makes paylod RETRY the delivery,
 * so a database blip doesn't silently lose a payment.
 *
 * The raw body is load-bearing. Never `JSON.parse` then re-`stringify` before verifying —
 * the bytes won't match and verification will fail. The handler reads the raw bytes for you.
 */
import { paylod } from "@/payments/client";
import { handlePaymentEvent } from "@/payments/webhook";

export const POST = paylod.webhookHandler(handlePaymentEvent);

/**
 * The signing secret comes from `PAYLOD_WEBHOOK_SECRET` (the `whsec_…` shown once when you add
 * the endpoint in the dashboard). It is only needed if you actually register a webhook — the
 * checkout flow above runs on `PAYLOD_API_KEY` alone.
 */
