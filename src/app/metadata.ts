import type { Metadata } from 'next';
import { CONFIG } from "@/lib";

export const metadata: Metadata = {
  title: {
    default: "Source Cooperative",
    template: "%s | Source Cooperative",
  },
  description: "A data publishing utility for the open web.",
  openGraph: {
    title: "Source Cooperative",
    description: "A data publishing utility for the open web.",
    url: "https://source.coop",
    siteName: "Source Cooperative",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    title: "Source Cooperative",
    card: "summary_large_image",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon/favicon.ico", sizes: "32x32" },
      { url: "/favicon/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon/favicon-16x16.png",
    apple: "/favicon/apple-touch-icon.png",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google: CONFIG.google.siteVerification,
  },
}; 