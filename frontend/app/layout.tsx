import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChainTrust",
  description: "On-chain escrow and reputation protocol built on Stellar/Soroban",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
