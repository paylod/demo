# paylod demo — M-Pesa checkout in 13 lines

A real M-Pesa STK push against a real till, with decoded errors and a safe retry, built on
[`@paylod/node`](https://www.npmjs.com/package/@paylod/node) and Next.js (App Router).

**The entire payments integration is 13 lines.** Not 13 lines plus a result-code table you have
to write. Not 13 lines plus an OAuth token cache. Thirteen lines:

```ts
import { Paylod, pendingOutcome } from "@paylod/node";

const paylod = new Paylod(process.env.PAYLOD_API_KEY);

// Ring the customer's phone. The price comes from YOUR database — never from the browser.
export async function startCheckout(orderId: string, phone: string) {
  const order = await getOrder(orderId);
  const ack = await paylod.collect({ amount: order.amount, phone });
  return pendingOutcome(ack.paymentId);
}

// Where has it got to? Already decoded: { status, message, retryable, paid, receipt }
export async function readCheckout(paymentId: string) {
  return paylod.check(paymentId);
}

// app/api/webhooks/paylod/route.ts — HMAC-verified for you; 400s a forged signature.
export const POST = paylod.webhookHandler(async (event) => {
  if (event.type === "payment.success") await fulfil(event.data.paymentId);
});
```

That is 13 non-blank, non-comment lines — 10 for the checkout flow, 3 for the verified webhook.
Counted, not estimated. Everything else in this repo is UI, and you'd have written that anyway.

What you did **not** have to write: a Daraja OAuth token fetch-and-refresh. A base64 `Password`
field built from a passkey, a shortcode and a timestamp. A publicly reachable callback URL (and
the ngrok tunnel to test it). An HMAC verifier. And — the one that actually costs people money —
a table mapping M-Pesa result codes to English.

---

## Run it

```bash
npm install
echo "PAYLOD_API_KEY=mp_live_xxxxx" > .env.local   # the only thing to configure
npm run dev
```

One environment variable. That's the config.

---

## The point of this repo: every piece lifts out

This is a *reference* app, so it's built the way your app is built — a payments layer, a UI
layer, and thin routes between them. Each of the three can be copied out on its own.

```
payments/            ← plain Node. No React, no DOM, no Next.js. Copy into any Node app.
  client.ts            the Paylod client. One line. Server-only.
  order.ts             what's being sold, and for how much. The price lives HERE.
  checkout.ts          start / read a payment → a flat, renderable CheckoutView
  webhook.ts           what to do when a payment settles (idempotent!)
  checkout.test.ts     tests with no browser, no server, no API key — just a stub fetch

components/          ← plain React. Knows nothing about M-Pesa. Copy into any React app.
  Checkout.tsx         renders a CheckoutView. Zero payment logic.
  usePayment.ts        fires the intent, polls while pending

app/api/             ← thin glue. Holds the API key, calls the payments module.
  pay/route.ts             POST  → startCheckout
  pay/[id]/route.ts        GET   → readCheckout
  webhooks/paylod/route.ts POST  → HMAC-verified settlement
```

The seam between them is `CheckoutView` — a flat object of strings and booleans:

```ts
{ status, message, retryable, paid, paymentId, receipt }
```

The payments module produces it. The UI renders it. Neither knows anything else about the other.
Swap the payment rail and the components don't change; swap the framework and `payments/` doesn't.

---

## The UI contains no M-Pesa logic. At all.

Go and look at [`components/Checkout.tsx`](components/Checkout.tsx). There's no `switch` on
result codes, no `if (code === 1032)`, no error table, no mention of Daraja. The whole thing is:

```tsx
<p>{view.message}</p>
{view.retryable && <button onClick={retry}>Try again</button>}
```

`message` is a sentence the SDK already decoded. `retryable` means **safe to charge again**.
That's it. The browser is never even *sent* a result code — check the network tab:

```json
{ "status": "failed",
  "message": "That M-Pesa PIN was incorrect. Please try again and enter the right PIN.",
  "retryable": true, "paid": false, "paymentId": "…", "receipt": null }
```

If you find yourself writing `if (resultCode === …)` in your UI, the SDK has failed you.

---

## The bug this demo is really about

**M-Pesa reports result code `4999` (and `500.001.1001`) on a payment it also marks `failed`.
Those codes do not mean the payment failed.** They mean *"the STK prompt is live on the handset
and the customer hasn't typed their PIN yet."*

Show that customer "Payment failed — try again?" and the retry fires a **second** STK prompt at
someone who is, at that exact moment, paying you. You can charge them twice. This has shipped to
production twice.

| Code | A naive integration shows | This shows |
|---|---|---|
| `4999`, `500.001.1001` | ❌ "Payment failed" + retry button | ⏳ "Check your phone and enter your M-Pesa PIN" — **no retry button** |
| `2001` | "Error 2001" | "That M-Pesa PIN was incorrect." + retry |
| `1032` | "Error 1032" | "Payment cancelled — you can try again whenever you're ready." + retry |
| `1037` | "Error 1037" | "We couldn't reach your phone. Check your signal and try again." + retry |
| `1` | "Error 1" | "Your M-Pesa balance is too low. Please top up and try again." + retry |
| timeout | ❌ "Payment failed" | ⏳ "Still going through — please don't pay twice." **Indeterminate ≠ failed.** |

The rule that makes this safe is one word: **`retryable` means SAFE TO CHARGE AGAIN**, not "the
user could press a button". A pending payment is never retryable. Gate the button on
`view.retryable` and you cannot cause a double charge, even by accident.

None of that logic is in this repo. It lives in the SDK, which reads it from the *one* canonical
Daraja table. Four hand-maintained copies of that table is what caused the bug in the first place.

---

## Security

This demo previously shipped a **live `mp_live_` API key into browser JavaScript**. Any visitor
with DevTools had a key that moves money out of a real till. That's fixed, and the fix is
structural rather than a promise:

- **The key is server-only.** `payments/client.ts` starts with `import "server-only"`. If anyone
  imports it from a client component the **build fails** — it cannot be leaked by accident. It's
  never in `NEXT_PUBLIC_*` and never in a bundle. (Verified: the key appears nowhere in `.next/`.)
- **The amount is decided server-side.** `/api/pay` accepts `{ orderId, phone }` — there is no
  `amount` field to tamper with. POST `{"amount": 1}` at a KES 5,000 order and you'll be charged
  KES 5,000.
- **The webhook is HMAC-verified.** `x-webhook-signature: t=…,v1=…`, HMAC-SHA256 over
  `${t}.${rawBody}`, 300s replay window, constant-time compare. `paylod.webhookHandler()` does it
  and 400s anything forged. A webhook endpoint without this is a "mark my order paid" button for
  the whole internet.
- **Fulfilment is idempotent.** Webhook deliveries retry. It's keyed on `paymentId`, so the
  coffee ships once.

---

## Tests

```bash
npm test      # the payments module: no browser, no server, no API key
```

They pin the things that protect a customer's money: 4999 is pending and never retryable, a
success is never retryable, an unknown code is never blindly retryable, and a bad phone number
never reaches the network.

## License

MIT.
