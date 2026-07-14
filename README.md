# paylod demo — accept M-Pesa in 12 lines

A one-page checkout that takes a real M-Pesa payment: click **Pay**, an STK Push lands on the
phone, the customer enters their PIN, and the page settles to **Paid ✓** with the M-Pesa receipt.
Cancel the prompt or fumble the PIN and you get a sentence you can show a customer, plus a
**Try again** button.

It is built on [`@paylod/node`](https://www.npmjs.com/package/@paylod/node), the paylod SDK.

## The 12 lines

This is the whole M-Pesa integration. It lives in [`server.mjs`](./server.mjs), between the two
marker comments. Nothing has been left out of this snippet.

```js
import { Paylod } from "@paylod/node";

const paylod = new Paylod();   // reads PAYLOD_API_KEY from the environment
const AMOUNT = 1;              // KES. Lives on the server, so a payer with a proxy can't discount it.

/** Ring the customer's phone. Returns as soon as the STK prompt is on the handset. */
async function startPayment(phone) {
  const { paymentId } = await paylod.collect({ amount: AMOUNT, phone });
  return { paymentId };
}

/** Has it settled yet? `pending` | `success` | `failed` — plus a decoded, human error. */
async function readPayment(paymentId) {
  const payment = await paylod.status(paymentId);
  if (payment.status !== "failed") return payment;
  return { ...payment, decoded: paylod.decodeError(payment.resultCode, payment.resultDesc) };
}
```

12 lines, counting the import and not counting the two doc comments. That is the honest number.

What is **not** in it: the Daraja OAuth token dance, the passkey, the timestamp, the base64
`Password` field, a public HTTPS callback URL to host, ngrok, and a result-code table to write
yourself. paylod does those.

## Why there is a server

An earlier version of this demo was a static page that called the paylod API straight from the
browser. That was a lie of omission: it put a live `mp_live_…` key — a key that can move money —
into JavaScript that every visitor downloads. Anyone who opened DevTools owned the key.

So the key stays on the server. `server.mjs` is the only thing that talks to paylod. The browser
talks to `server.mjs`:

```
browser  ──POST /api/pay {phone}──►  server.mjs  ──paylod.collect()──►  paylod  ──►  Safaricom
         ──GET  /api/pay/:id ────►               ──paylod.status()───►
```

The amount lives on the server too, so a payer with an intercepting proxy cannot discount their
own order. This is the same shape as any real checkout — the demo is not cheating to get its line
count down. The server is ~50 lines of `node:http` plumbing wrapped around the 12 lines above;
you would replace that plumbing with whatever framework you already use.

## Run it

```bash
npm install
cp .env.example .env      # paste your paylod API key
npm start                 # → http://localhost:8000
```

`.env` is gitignored and holds the only thing you have to configure:

| Variable | What it is |
| --- | --- |
| `PAYLOD_API_KEY` | From the paylod dashboard → API keys. `mp_test_…` is sandbox; `mp_live_…` moves real money. |

That is the entire configuration. `PORT` defaults to 8000 if you need to move it.

## Failures are a feature

Cancel the prompt or type the wrong PIN and Daraja hands you a bare number. `paylod.decodeError()`
turns it into something you can act on — offline, no network call:

| Code | Customer sees | Retryable |
| --- | --- | --- |
| `1032` | Payment cancelled — you can try again whenever you're ready. | yes |
| `2001` | That M-Pesa PIN was incorrect. Please try again and enter the right PIN. | yes |
| `1037` | We couldn't reach your phone. Check your signal and try again. | yes |
| `1` | Your M-Pesa balance is too low. Please top up and try again. | yes |
| `2028` | This amount is over your M-Pesa limit. Try a smaller amount. | no |

The page shows the friendly line to the customer, keeps the raw code visible for the engineers
watching, and offers **Try again** (a fresh STK Push) whenever the code says a retry is worth it.

These are the same strings paylod puts in the `decoded` object on a `payment.failed` webhook, so
what you see here is what you would get in production.

### 4999 is not a failure

Daraja's STK Query returns `4999` — "the transaction is still under processing" — while the
customer is still staring at the PIN prompt. It is **pending**, not failed. paylod classifies it
as pending, so the page keeps polling instead of telling a customer with their thumb on the keypad
that their payment failed. Getting this wrong loses real money.

## Polling vs webhooks

This page polls `GET /api/pay/:id` every 2 seconds because polling is the simplest thing that
works for a demo. In production take the **signed webhook** instead and skip polling entirely —
`@paylod/node` ships `paylod.webhookHandler()` (Web `Request`/`Response`) and `paylod.webhook()`
(Express), which verify the HMAC signature for you. The webhook payload carries the same decoded
error object.

## The 5-minute demo script

**Before the call:** put a real key in `.env`, run `npm start`, and do one live test run. Have the
page open and `server.mjs` in your editor.

**0:00 — The claim.** *"You integrate M-Pesa today with an OAuth token, a passkey, a base64
password, a timestamp, and a public callback URL you have to host. I want to show you the same
thing in twelve lines. What number should I send it to?"*

**0:30 — Show the code.** Open `server.mjs`. Scroll to the marked block — it fits on one screen.
*"That is the whole integration. `collect` rings the phone, `status` tells you what happened,
`decodeError` turns Daraja's numbers into English. No token endpoint, no callback URL to host."*

**1:15 — Click Pay.** Their phone rings. Let the room sit with that.

**1:30 — Watch it settle.** Point at the live steps. *"It is polling every two seconds. In
production you would take our signed webhook and not poll at all."* They enter the PIN →
**Paid ✓** with the real M-Pesa receipt number.

**2:30 — Break it on purpose.** *"Do it again, and this time cancel it."* The page says
**"Payment cancelled — you can try again whenever you're ready"** with a quiet `1032` beside it.
*"Daraja gives you the number. We decode every result code — the customer gets a sentence, you
keep the code, and we tell you whether a retry is worth it."* Click **Try again** → new STK Push →
paid.

**3:30 — Land it.** *"Twelve lines, no callback URL to host, and the failure paths are already
handled."*

**4:00 — Their questions.** They will ask about custody and settlement. Answer plainly: the
merchant's own Daraja shortcode, the merchant's own credentials, paylod never touches the money.

## Licence

MIT. See [LICENSE](./LICENSE).
