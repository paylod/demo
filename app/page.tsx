/**
 * The demo page. A server component.
 *
 * It reads the order — and therefore the PRICE — on the server, and passes only what the UI
 * needs to render down to the client component. The amount crosses to the browser as a display
 * string; it never crosses back. `/api/pay` looks it up again server-side and charges that.
 */
import { Checkout } from "@/components/Checkout";
import { DEMO_ORDER } from "@/payments/order";

export default function Page() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-neutral-50 p-6">
      <header className="text-center">
        <h1 className="text-2xl font-semibold text-neutral-900">M-Pesa checkout on paylod</h1>
        <p className="mt-2 max-w-md text-sm text-neutral-600">
          A real STK push against a real till. No Daraja OAuth, no passkey, no public callback
          URL, no result-code table — the whole integration is thirteen lines.
        </p>
      </header>

      <Checkout
        orderId={DEMO_ORDER.id}
        itemName={DEMO_ORDER.name}
        amount={DEMO_ORDER.amount}
      />

      <p className="max-w-md text-center text-xs text-neutral-500">
        Enter a Safaricom number and approve the prompt on your handset. Wrong PIN, cancelled,
        and insufficient-balance are all decoded into plain English.
      </p>
    </main>
  );
}
