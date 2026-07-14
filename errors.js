// Daraja result codes, decoded.
//
// Verbatim from paylod's own error catalog — the same entries it ships in the
// `decoded` object on failed-payment webhooks:
//   supabase/functions/_shared/daraja/error-catalog.ts
//   web/lib/daraja-error-codes.json
//
// `/status` returns the raw `resultCode`; the webhook carries the decoded object.
// This page polls `/status`, so it decodes with the same table.
//
//   customerMessage → what you show the customer
//   title           → what you show your engineers / logs
//   retryable       → whether offering "Try again" makes sense

export const ERRORS = {
  0:    { title: "Success",                                        customerMessage: "Payment received — thank you!",                                              retryable: false },
  1:    { title: "Insufficient M-Pesa balance",                    customerMessage: "Your M-Pesa balance is too low. Please top up and try again.",               retryable: true  },
  17:   { title: "M-Pesa system internal error",                   customerMessage: "M-Pesa had a hiccup. Please try again in a moment.",                         retryable: true  },
  26:   { title: "M-Pesa system busy",                             customerMessage: "M-Pesa is busy right now. Please try again shortly.",                        retryable: true  },
  1001: { title: "A transaction is already in process",            customerMessage: "You have another M-Pesa request open. Please finish it, wait a minute, then try again.", retryable: true },
  1019: { title: "Transaction expired",                            customerMessage: "The request expired. Please try again and approve quickly.",                 retryable: true  },
  1025: { title: "Error sending the STK prompt",                   customerMessage: "We couldn't reach M-Pesa. Please try again in a moment.",                    retryable: true  },
  1032: { title: "Payment cancelled by the customer",              customerMessage: "Payment cancelled — you can try again whenever you're ready.",               retryable: true  },
  1037: { title: "Timeout — the customer could not be reached",    customerMessage: "We couldn't reach your phone. Check your signal and try again.",             retryable: true  },
  2001: { title: "Wrong M-Pesa PIN",                               customerMessage: "That M-Pesa PIN was incorrect. Please try again and enter the right PIN.",   retryable: true  },
  // NOT a failure: the STK prompt is still live. paylod maps this to `pending`, so it should
  // never reach here — catalogued only so it decodes honestly if it ever does.
  4999: { title: "Still waiting for the customer's PIN",           customerMessage: "Waiting for you to enter your M-Pesa PIN.",                                 retryable: true  },
  2028: { title: "Payment amount exceeds the M-Pesa limit",        customerMessage: "This amount is over your M-Pesa limit. Try a smaller amount.",               retryable: false },
  2029: { title: "Till sent as a Paybill request (or vice versa)", customerMessage: "We hit a setup error on our side. Please try again shortly.",                retryable: false },
  9999: { title: "Error sending the STK prompt",                   customerMessage: "We couldn't reach M-Pesa. Please try again in a moment.",                    retryable: true  },
};

/** Decode a Daraja result code. Always returns something sane, even for a code we've never seen. */
export function decode(code, fallbackDesc) {
  return ERRORS[code] ?? {
    title: fallbackDesc ?? "Unknown error",
    customerMessage: "Something went wrong with the payment. Please try again.",
    retryable: true,
  };
}
