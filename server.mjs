/**
 * The paylod demo server.
 *
 * The API key can move money, so it lives here — on the server — and never reaches the
 * browser. The page below is pure UI: it POSTs a phone number to /api/pay and polls
 * /api/pay/:id. Everything M-Pesa happens in the ~12 lines marked below.
 *
 *   node --env-file=.env server.mjs
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { PaylodApiError, PaylodInvalidRequestError, Paylod } from "@paylod/node";

// ─────────────────────────────────────────────────────────────────────────────
//  THE ENTIRE M-PESA INTEGRATION — 12 lines.
//  No Daraja OAuth token. No passkey, timestamp or base64 Password field. No public
//  callback URL to host, no ngrok. No result-code table to write.
// ─────────────────────────────────────────────────────────────────────────────
const paylod = new Paylod(); // reads PAYLOD_API_KEY from the environment
const AMOUNT = 1; // KES. Lives on the server, so a payer with a proxy can't discount it.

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
// ───────────────────────────── end of the integration ─────────────────────────

// Everything below is a static file server and some JSON plumbing. Not M-Pesa.

const PORT = Number(process.env.PORT ?? 8000);

const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

/** Turn any SDK error into an honest status + message for the page. */
function fail(res, error) {
  if (error instanceof PaylodInvalidRequestError) return json(res, 400, { error: error.message });
  if (error instanceof PaylodApiError) return json(res, error.status, { error: error.message });
  console.error(error);
  return json(res, 502, { error: error.message ?? "Could not reach paylod" });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (req.method === "POST" && url.pathname === "/api/pay") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const { phone } = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      return json(res, 202, await startPayment(phone));
    }

    if (req.method === "GET" && url.pathname.startsWith("/api/pay/")) {
      const id = decodeURIComponent(url.pathname.slice("/api/pay/".length));
      return json(res, 200, await readPayment(id));
    }

    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      const html = await readFile(new URL("./index.html", import.meta.url));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(html);
    }

    return json(res, 404, { error: "Not found" });
  } catch (error) {
    return fail(res, error);
  }
});

server.listen(PORT, () => {
  console.log(`paylod demo → http://localhost:${PORT}  (KES ${AMOUNT}, real STK push)`);
});
