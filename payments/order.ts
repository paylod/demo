/**
 * What is being sold.
 *
 * The price lives on the server and is NEVER accepted from the client. If the browser could
 * post an amount, a payer with a proxy could buy the coffee for KES 1. The UI is told the
 * price so it can display it; it is never asked for it.
 *
 * In a real app this is a database lookup by cart/order id. The shape is the point, not the
 * hard-coded value.
 */
export interface Order {
  readonly id: string;
  readonly name: string;
  /** Whole KES. M-Pesa rejects decimals. */
  readonly amount: number;
}

/** The demo sells exactly one thing, for KES 1, against a real till. */
export const DEMO_ORDER: Order = {
  id: "demo-order",
  name: "One cup of coffee",
  amount: 1,
};

/** Pretend database. Replace with your real lookup. */
export function getOrder(orderId: string): Order | null {
  return orderId === DEMO_ORDER.id ? DEMO_ORDER : null;
}
