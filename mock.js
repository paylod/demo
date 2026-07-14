// Rehearsal only. Same signatures as paylod.js, no network, no real STK push.
// Set DEMO_MODE:true in config.js to use this — the real path never touches it.

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function mock(outcome = "success") {
  let attempt = 0;

  return {
    async collect() {
      attempt++;
      await wait(900);
      return { paymentId: crypto.randomUUID(), status: "pending", checkoutRequestId: "ws_CO_" + Date.now() };
    },

    async settle(paymentId, _key, { onPoll } = {}) {
      for (let i = 0; i < 7; i++) {   // ~14s pending — about how long a real PIN entry takes
        await wait(2000);
        onPoll?.({ id: paymentId, status: "pending" });
      }
      await wait(1200);

      // DEMO_OUTCOME:"failed" fails the FIRST attempt only, so "Try again" then succeeds —
      // exactly what happens live when a reviewer cancels the prompt and retries properly.
      const fails = outcome === "failed" && attempt === 1;

      return fails
        ? { id: paymentId, status: "failed", mpesaReceipt: null, resultCode: 1032, resultDesc: "Request cancelled by user" }
        : { id: paymentId, status: "success", mpesaReceipt: "TIA7XKQ2M9", resultCode: 0, resultDesc: "The service request is processed successfully." };
    },
  };
}
