"use client";

/**
 * The checkout UI.
 *
 * ── Read this file looking for M-Pesa. There isn't any. ───────────────────────────────────
 * No result codes. No `switch`. No "is 4999 a failure?". No Daraja error table. No API key.
 * It renders `view.message` — a sentence the SDK already decoded — and shows a retry button
 * when `view.retryable` says a fresh charge is SAFE. That is the entire contract.
 *
 * The only thing `status` is used for is choosing a colour and a heading. If you swapped the
 * payment rail underneath, this component would not change.
 *
 * The one rule the UI must not get wrong, and gets for free here: while a payment is `pending`
 * the customer is mid-PIN-entry, and `retryable` is false — so no retry button renders, so
 * nobody fires a second STK prompt at someone who is already paying.
 */
import { useState, type FormEvent } from "react";

import { usePayment } from "./usePayment";

interface CheckoutProps {
  readonly orderId: string;
  readonly itemName: string;
  /** Display only. The server charges its own number regardless of what we render here. */
  readonly amount: number;
}

/** Purely cosmetic: a colour and a heading per status. No payment logic lives here. */
const LOOK = {
  pending: { tone: "border-amber-200 bg-amber-50 text-amber-900", title: "Check your phone" },
  succeeded: { tone: "border-emerald-200 bg-emerald-50 text-emerald-900", title: "Paid" },
  cancelled: { tone: "border-neutral-200 bg-neutral-50 text-neutral-800", title: "Cancelled" },
  failed: { tone: "border-red-200 bg-red-50 text-red-900", title: "Payment failed" },
  unavailable: { tone: "border-red-200 bg-red-50 text-red-900", title: "Something went wrong" },
} as const;

export function Checkout({ orderId, itemName, amount }: CheckoutProps) {
  const { view, busy, pay, reset } = usePayment(orderId);
  const [phone, setPhone] = useState("");

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy) void pay(phone);
  };

  // Show the form when nothing is in flight and there's nothing to report.
  const showForm = !view || view.status === "unavailable";

  return (
    <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
      <div className="flex items-baseline justify-between border-b border-neutral-100 pb-4">
        <span className="font-medium text-neutral-900">{itemName}</span>
        <span className="font-mono text-lg text-neutral-900">KES {amount}</span>
      </div>

      {showForm && (
        <form onSubmit={onSubmit} className="mt-5 space-y-3">
          <label htmlFor="phone" className="block text-sm font-medium text-neutral-700">
            M-Pesa phone number
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="07XX XXX XXX"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-mono outline-none focus:border-neutral-900"
          />
          {view?.status === "unavailable" && (
            <p role="alert" className="text-sm text-red-600">
              {view.message}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-neutral-900 py-2.5 font-medium text-white transition hover:bg-neutral-700 disabled:opacity-40"
          >
            {busy ? "Sending…" : `Pay KES ${amount}`}
          </button>
        </form>
      )}

      {view && !showForm && (
        <div role="status" className={`mt-5 rounded-xl border p-4 ${LOOK[view.status].tone}`}>
          <p className="flex items-center gap-2 font-medium">
            {view.status === "pending" && (
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" aria-hidden />
            )}
            {LOOK[view.status].title}
          </p>

          {/* The decoded, customer-facing sentence. The SDK wrote this, not us. */}
          <p className="mt-1 text-sm">{view.message}</p>

          {view.receipt && (
            <p className="mt-2 font-mono text-xs text-neutral-500">Receipt {view.receipt}</p>
          )}

          {/* `retryable` means SAFE TO CHARGE AGAIN. It is false while pending — which is
              precisely why we cannot accidentally double-charge a customer mid-PIN. */}
          {view.retryable && (
            <button
              onClick={reset}
              className="mt-4 w-full rounded-lg border border-neutral-300 bg-white py-2 text-sm font-medium hover:bg-neutral-50"
            >
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  );
}
