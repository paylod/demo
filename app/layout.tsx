import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "M-Pesa checkout on paylod",
  description: "A real M-Pesa STK push, decoded errors, and a retry — in 13 lines.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
