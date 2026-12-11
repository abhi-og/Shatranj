import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Shatranj — 3-Bot Chess AI Arena",
  description:
    "Play against three distinct chess AI architectures: Personal Style Clone, Experience-Based Learning AI, and Stockfish 19 WASM.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full bg-zinc-950 text-zinc-100 flex flex-col selection:bg-emerald-500/30">
        {children}
      </body>
    </html>
  );
}
