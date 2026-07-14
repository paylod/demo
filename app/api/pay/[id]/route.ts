/**
 * GET /api/pay/:id — where has this payment got to?
 *
 * The UI polls this. It returns the same `CheckoutView` as POST /api/pay, so the browser has
 * exactly one shape to render.
 */
import { readCheckout } from "@/payments/checkout";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const view = await readCheckout(id);
  return Response.json(view, { status: view.status === "unavailable" ? 400 : 200 });
}
