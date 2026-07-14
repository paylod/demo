/**
 * The one paylod client for the whole app.
 *
 * This is the entire setup. One API key, no base URL, no consumer key, no consumer secret, no
 * passkey, no shortcode, no OAuth token to cache and refresh, and no public callback URL to
 * expose with ngrok. If you have integrated Daraja directly, you will remember all seven.
 *
 * `import "server-only"` is load-bearing. This key can move money out of a real till; if anyone
 * ever imports this file from a client component the BUILD FAILS, rather than quietly shipping
 * the key to every visitor's DevTools. The previous version of this demo did exactly that.
 */
import "server-only";
import { Paylod } from "@paylod/node";

export const paylod = new Paylod(process.env.PAYLOD_API_KEY);
