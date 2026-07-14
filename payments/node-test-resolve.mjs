/**
 * A 20-line resolver so plain `node --test` can import this app's own modules.
 *
 * Two things stand between a Next.js module and a bare Node test runner, and neither is real:
 *
 *   1. Node ≥22 strips the types out of a `.ts` file happily, but it will not guess the
 *      extension — and TypeScript + Next want you to write `import { paylod } from "./client"`.
 *      This hook retries an unresolved bare-relative specifier with `.ts` appended, exactly as
 *      the bundler does.
 *   2. `import "server-only"` throws outside a React Server Component. That import is
 *      load-bearing (it is what makes shipping the API key to a browser a BUILD error), so it
 *      stays. Run the tests with `--conditions=react-server` and the package resolves to its
 *      empty stub, which is precisely what it does in the server build.
 *
 * Registered by the `test` script. It exists so the tests can drive `payments/checkout.ts` —
 * the app's REAL code — instead of a copy of it.
 */
import { register } from "node:module";

export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    throw err;
  }
}

register(import.meta.url);
