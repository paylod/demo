// Copy this file to `config.js` (gitignored) and paste your real key.
//   cp config.example.js config.js
export const CONFIG = {
  // From the paylod dashboard → API keys. Looks like: mp_test_… / mp_live_…
  PAYLOD_API_KEY: "PASTE_YOUR_PAYLOD_API_KEY_HERE",

  // Pre-fill the reviewer's phone so the demo is one click.
  DEFAULT_PHONE: "07XXXXXXXX",

  // Amount in whole KES (STK rejects decimals).
  AMOUNT: 1,

  // true  → fake the API so you can rehearse the UI with no key and no real STK push.
  // false → hit the real https://paylod.dev/functions/v1 and ring a real phone.
  DEMO_MODE: false,

  // Only used when DEMO_MODE is true: "success" | "failed"
  DEMO_OUTCOME: "success",
};
