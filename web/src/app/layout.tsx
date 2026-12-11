import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppPreferencesProvider } from "@/components/AppPreferencesProvider";
import { ToastProvider } from "@/components/ToastProvider";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DermaLens Clinical — Skin Screening Portal",
  description: "Clear guidance for your skin. Clinical decision-support portal for dermatology teams.",
  icons: {
    icon: "/brand/dermalens-logo.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" dir="ltr" className={inter.variable}>
      <body className="min-h-screen antialiased">
        <AppPreferencesProvider>
          <ToastProvider>{children}</ToastProvider>
        </AppPreferencesProvider>
      </body>
    </html>
  );
}
