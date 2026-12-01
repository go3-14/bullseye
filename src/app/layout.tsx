import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cricket Challenge",
  description: "Guess international career runs and wickets. Beat your friends.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <main className="container">{children}</main>
        <footer className="footer">
          Career data derived from <a href="https://cricsheet.org">Cricsheet</a>. International = Test, ODI and T20I.
        </footer>
      </body>
    </html>
  );
}
