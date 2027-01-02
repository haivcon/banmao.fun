import ShareProject from "../components/sharing/ShareProject";
import { createSharingMetadata } from "../lib/sharing/metadata";
// app/layout.tsx
import "./landing.css";
import "./web2d/web2d.css";
import "./design-tokens.css";
import "./responsive-standard.css";
import "./ui-theme.css";
import { themeInitScript } from './components/theme/theme-init';
import type { Metadata, Viewport } from "next";
import { Orbitron, Rajdhani, Share_Tech_Mono, Space_Mono } from "next/font/google";

import Script from "next/script";
import SharedProviders from "./providers";
import AIChatMount from "./components/ai/AIChatMount";
import ResponsiveDisplayProvider from "./components/responsive/ResponsiveDisplayProvider";
import { createStandardViewport } from "../lib/responsive/displayStandard";
import "./components/ai/ai-chat.css";

export const viewport: Viewport = createStandardViewport("#a855f7");

export const metadata: Metadata = {
  ...createSharingMetadata("/"),
  metadataBase: new URL("https://banmao.fun"),
  keywords: ["BANMAO", "XLayer", "Blockchain Gaming", "Web3", "Crypto Game", "NFT", "DeFi Gaming"],
  authors: [{ name: "BANMAO Team" }],
  creator: "BANMAO",

  // Note: manifest is set by each sub-app layout for proper PWA install

  // App metadata
  applicationName: "BANMAO",
  category: "Game",

  // Icons - Enhanced for PWA
  icons: {
    icon: [
      { url: "/pwa/main/icon-192x192.png?v=banmao-gold", sizes: "192x192", type: "image/png" },
      { url: "/pwa/main/icon-512x512.png?v=banmao-gold", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/pwa/main/apple-touch-icon.png?v=banmao-gold", sizes: "180x180", type: "image/png" },
    ],
    other: [
      { rel: "mask-icon", url: "/pwa/main/icon-maskable-512x512.png?v=banmao-gold", color: "#a855f7" },
    ],
  },

  // Apple PWA specific
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "BANMAO",
  },

  // Robots
  robots: {
    index: true,
    follow: true,
  },

  // Additional PWA meta
  other: {
    "mobile-web-app-capable": "yes",
    "theme-color": "#a855f7",
    "msapplication-TileColor": "#000000",
    "msapplication-TileImage": "/pwa/main/icon-144x144.png?v=banmao-gold",
  },
};

const orbitron = Orbitron({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--font-orbitron",
  display: "swap",
});
const rajdhani = Rajdhani({
  subsets: ["latin"],
  weight: ["300", "500", "600", "700"],
  variable: "--font-rajdhani",
  display: "swap",
});
const shareTech = Share_Tech_Mono({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-share-tech",
  display: "swap",
});

const spaceMono = Space_Mono({
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["400", "700"],
  variable: "--font-space-mono",
  display: "swap",
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${orbitron.variable} ${rajdhani.variable} ${shareTech.variable} ${spaceMono.variable}`}>
      <head>
        <Script id="banmao-ui-theme-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {/* Early PWA: inject manifest and capture install prompt BEFORE browser checks */}
        <Script
          id="pwa-manifest-script"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              // 1. Detect current path and inject correct manifest
              (function() {
                var path = window.location.pathname;
                var manifest = '/manifest.json'; // default
                
                if (path.indexOf('/gamefi/banmaorps') === 0) {
                  manifest = '/manifest-game.json';
                } else if (path.indexOf('/gamefi/banmaosnake') === 0) {
                  manifest = '/manifest-snake.json';
                } else if (path.indexOf('/gamefi') === 0) {
                  manifest = '/manifest-gamefi.json';
                } else if (path.indexOf('/collection') === 0) {
                  manifest = '/manifest-collection.json';
                }
                
                // Create manifest link if not exists
                var existing = document.querySelector('link[rel="manifest"]');
                if (!existing) {
                  var link = document.createElement('link');
                  link.rel = 'manifest';
                  link.href = manifest;
                  document.head.appendChild(link);
                }
                console.log('[PWA] Manifest set to:', manifest);
              })();
              
              // 2. Capture install prompt
              window.__pwaInstallPrompt = null;
              window.addEventListener('beforeinstallprompt', function(e) {
                e.preventDefault();
                window.__pwaInstallPrompt = e;
                console.log('[PWA] Install prompt captured!');
                // Dispatch custom event so React can listen
                window.dispatchEvent(new Event('pwaPromptReady'));
              });
            `,
          }}
        />
      </head>
      <body className={spaceMono.className} data-banmao-ai-enabled={process.env.AI_CHAT_ENABLED === "true" || undefined}>
        <ResponsiveDisplayProvider>
          <SharedProviders><AIChatMount />{children}<ShareProject /></SharedProviders>
        </ResponsiveDisplayProvider>
      </body>
    </html>
  );
}
