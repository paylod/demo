"use client";

/**
 * The UI's entire relationship with payments.
 *
 * It POSTs an intent, polls a URL while the payment is `pending`, and holds the latest
 * `CheckoutView`. It does not import `@paylod/node`, does not know an API key exists, and
 * contains no result-code logic — the polling loop's only question is `status === "pending"`.
 *
 * `CheckoutView` is imported as a TYPE only, so nothing from the payments module (which is
 * server-only, and holds the key) can be pulled into the browser bundle.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import type { CheckoutView } from "@/payments/checkout";

/** Poll gently at first, then ease off, so a slow payer isn't hammered. */
const POLL_MS = [1000, 1000, 2000, 2000, 3000, 3000, 5000] as const;
/** STK prompts expire around 60s. After this we stop guessing and say so. */
const GIVE_UP_AFTER_MS = 90_000;

export function usePayment(orderId: string) {
  const [view, setView] = useState<CheckoutView | null>(null);
  const [busy, setBusy] = useState(false);
  const cancelled = useRef(false);

  useEffect(() => {
    cancelled.current = false;
    return () => {
      cancelled.current = true; // a payment outlives a re-render, but not the page
    };
  }, []);

  const pay = useCallback(
    async (phone: string) => {
      setBusy(true);
      setView(null);

      let next: CheckoutView;
      try {
        const res = await fetch("/api/pay", {
          method: "POST",
          headers: { "content-type": "application/json" },
          // No amount. The server knows the price; the browser is not trusted with it.
          body: JSON.stringify({ orderId, phone }),
        });
        next = (await res.json()) as CheckoutView;
      } catch {
        setBusy(false);
        setView({
          status: "unavailable",
          message: "Network error. Check your connection and try again.",
          retryable: true,
          paid: false,
          paymentId: null,
          receipt: null,
        });
        return;
      }

      setView(next);
      setBusy(false);
      if (next.status !== "pending" || !next.paymentId) return;

      const paymentId = next.paymentId;
      const deadline = Date.now() + GIVE_UP_AFTER_MS;

      for (let attempt = 0; !cancelled.current; attempt++) {
        await sleep(POLL_MS[Math.min(attempt, POLL_MS.length - 1)]);
        if (cancelled.current) return;

        if (Date.now() > deadline) {
          // We do not know the outcome, so we do not claim one — and `retryable: false` keeps
          // the retry button hidden, because the customer may be paying right now.
          setView({
            status: "pending",
            message:
              "We still haven't heard back. If you approved the prompt your payment is going " +
              "through — please don't pay twice.",
            retryable: false,
            paid: false,
            paymentId,
            receipt: null,
          });
          return;
        }

        try {
          const res = await fetch(`/api/pay/${encodeURIComponent(paymentId)}`);
          next = (await res.json()) as CheckoutView;
        } catch {
          continue; // a dropped poll is not a failed payment — just look again
        }

        if (cancelled.current) return;
        setView(next);
        if (next.status !== "pending") return; // settled
      }
    },
    [orderId],
  );

  const reset = useCallback(() => setView(null), []);

  return { view, busy, pay, reset };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
