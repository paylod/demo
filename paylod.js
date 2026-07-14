// ─────────────────────────────────────────────────────────────────────────────
//  This is the entire M-Pesa integration. Two calls. No backend. No SDK.
//
//  NOTE: the API key lives in the browser here because this is a demo you can
//  run with `python3 -m http.server`. In production you'd make these exact two
//  calls from your server (same URLs, same shapes) and keep the key there.
// ─────────────────────────────────────────────────────────────────────────────

const API = "https://paylod.dev/functions/v1";

/** Send an STK Push to a phone. → { paymentId, status: "pending", checkoutRequestId } */
export async function collect({ amount, phone }, key) {
  const r = await fetch(`${API}/collect`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ amount, phone }),
  });
  if (!r.ok) throw new Error((await r.json()).error ?? `HTTP ${r.status}`);
  return r.json();
}

/** Read a payment. → { id, status: "pending"|"success"|"failed", mpesaReceipt, resultCode, resultDesc } */
export async function status(paymentId, key) {
  const r = await fetch(`${API}/status/${paymentId}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!r.ok) throw new Error((await r.json()).error ?? `HTTP ${r.status}`);
  return r.json();
}

// ↑ That's it. Everything below is just UI.

/** Poll `status` until the payment settles (or we give up). */
// `pending` means the STK prompt is still live on the phone — keep polling. Only `success`
// and `failed` are terminal. 120s matches @paylod/node's wait(): the STK prompt itself lives
// ~60s and PIN entry takes ~20-30s, so a shorter cap can give up on a payable payment.
export async function settle(paymentId, key, { onPoll, everyMs = 2000, timeoutMs = 120_000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const p = await status(paymentId, key);
    onPoll?.(p);
    if (p.status !== "pending") return p;
    await new Promise((r) => setTimeout(r, everyMs));
  }
  throw new Error("Timed out waiting for the customer to respond");
}
