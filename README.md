# paylod demo — accept M-Pesa in a static web page

A one-page checkout that takes a real M-Pesa payment: click **Pay**, an STK Push lands on the
phone, the customer enters their PIN, and the page settles to **Paid ✓** with the M-Pesa receipt.

There is **no backend**. This is a static HTML file talking to `paylod.dev` directly.

The whole M-Pesa integration is [`paylod.js`](./paylod.js) — two calls:

```js
// 1. Send the STK Push.
const { paymentId } = await collect({ amount: 1, phone: "0712345678" }, KEY);

// 2. Poll until it settles.  → { status: "success", mpesaReceipt: "TIA7XKQ2M9", ... }
const payment = await settle(paymentId, KEY);
```

No Daraja OAuth token. No passkey/timestamp/base64 `Password` field. No public callback URL to
host. No ngrok. Those are the parts paylod does for you.

---

## Run it

```bash
cp config.example.js config.js     # paste your paylod API key into config.js
python3 -m http.server 8000        # or: npx serve
```

Open <http://localhost:8000>.

`config.js` holds your key and is gitignored.

| Setting | What it does |
| --- | --- |
| `PAYLOD_API_KEY` | From the paylod dashboard → API keys (`mp_test_…` / `mp_live_…`). |
| `DEFAULT_PHONE` | Pre-fills the phone box so the demo is one click. |
| `AMOUNT` | Whole KES — STK rejects decimals. |
| `DEMO_MODE` | `true` fakes the API (no key, no real STK push) so you can rehearse the UI. |
| `DEMO_OUTCOME` | In demo mode: `"success"`, or `"failed"` to rehearse the cancel-then-retry path. |

> **About the API key in the browser:** it's in the client here because this demo has no server —
> that's the point being made. In production you'd make these same two calls (same URLs, same
> shapes) from your backend and keep the key there. See the comment at the top of `paylod.js`.

---

## What it calls

Base URL `https://paylod.dev/functions/v1`, auth `Authorization: Bearer <key>`.

**`POST /collect`** — send the STK Push.

```jsonc
// →
{ "amount": 1, "phone": "0712345678" }
// ← 202
{ "paymentId": "e69e5c00-…", "status": "pending", "checkoutRequestId": "ws_CO_…" }
```

**`GET /status/:paymentId`** — poll it (every 2s here).

```jsonc
// ← 200
{ "id": "e69e5c00-…", "status": "success", "mpesaReceipt": "TIA7XKQ2M9",
  "resultCode": 0, "resultDesc": "The service request is processed successfully." }
```

`status` is `pending` → `success` | `failed`.

Polling is the simplest thing that works for a page with no server. In production you'd take the
**signed webhook** instead and skip the polling entirely — the webhook payload also carries the
decoded error object described below.

---

## Failures are a feature

Cancel the prompt or type the wrong PIN and Daraja returns a bare number. paylod ships a catalog
that turns it into something you can actually show a customer:

| Code | Customer sees | Retryable |
| --- | --- | --- |
| `1032` | Payment cancelled — you can try again whenever you're ready. | yes |
| `2001` | That M-Pesa PIN was incorrect. Please try again and enter the right PIN. | yes |
| `1037` | We couldn't reach your phone. Check your signal and try again. | yes |
| `1` | Your M-Pesa balance is too low. Please top up and try again. | yes |
| `2028` | This amount is over your M-Pesa limit. Try a smaller amount. | no |

The page shows the friendly line to the customer, keeps the raw code visible for engineers, and
offers **Try again** (a fresh STK Push) whenever the code is retryable.

Strings in [`errors.js`](./errors.js) are lifted verbatim from paylod's own catalog
(`_shared/daraja/error-catalog.ts`) — the same decoded object it ships on failed-payment webhooks.

---

## The 5-minute demo script

**Before the call:** put your reviewer's number in `DEFAULT_PHONE`, set `AMOUNT: 1`,
`DEMO_MODE: false`, and have the page open plus `paylod.js` in your editor. Do one live test run.
Ask for their number at the top of the call and paste it in.

**0:00 — The claim.** *"You integrate M-Pesa today with OAuth, a passkey, a base64 password, a
timestamp, and a public callback URL. I want to show you the same thing in two calls and no
backend. What number should I send it to?"*

**0:30 — Show the code.** Open `paylod.js`. Scroll it — it fits on one screen. *"That's the whole
integration. `collect` sends the STK Push, `status` tells you if it landed. No token endpoint, no
callback URL to host. This page is a static file — there is no server in this demo at all."*

**1:15 — Click Pay.** Their phone rings. Let the room sit with that for a second.
*"That prompt is on your phone now."*

**1:30 — Watch it settle.** Point at the live steps as they tick over. *"The page is polling
`/status` every two seconds. In production you'd take our signed webhook instead and not poll at
all."* They enter the PIN → **Paid ✓** with the real M-Pesa receipt number.

**2:30 — Break it on purpose.** *"Do it again, and this time cancel it."* They cancel; the page
says **"Payment cancelled — you can try again whenever you're ready"** with a quiet `1032` next to
it. *"Daraja gives you the number `1032`. We decode every result code — the customer gets a
sentence, you keep the code, and we tell you whether it's worth retrying. Same object rides along
on the webhook."* Click **Try again** → new STK Push → paid.

**3:30 — Land it.** *"Eight lines, no backend, no callback URL, and the failure paths are already
handled. That's what we're putting on top of Daraja."*

**4:00 — Leave time for their questions.** They will ask about custody, settlement and who holds
the shortcode. Answer plainly: the merchant's own Daraja shortcode, their own credentials, paylod
never touches the money.
