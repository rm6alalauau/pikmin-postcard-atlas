import type { Metadata } from "next";
import { Outfit, Noto_Sans_TC } from "next/font/google";
import "./globals.css";
import ThemeProvider from "@/components/providers/ThemeProvider";
import { withBasePath } from "@/lib/siteConfig";
import Script from "next/script";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

const notoSansTC = Noto_Sans_TC({
  subsets: ["latin"],
  variable: "--font-noto-sans-tc",
  display: "swap",
  weight: ["300", "400", "500", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://pikmin-atlas.com'),
  title: 'Pikmin Postcard Atlas',
  description: 'Explore Pikmin Bloom postcard landmarks worldwide.',
  keywords: ['Pikmin Bloom', 'postcard', 'atlas', '明信片', '圖鑑', 'ポストカード'],
  icons: {
    icon: [
      { url: withBasePath('/favicon-96x96.png'), sizes: '96x96', type: 'image/png' },
      { url: withBasePath('/favicon.svg'), type: 'image/svg+xml' },
    ],
    shortcut: withBasePath('/favicon.ico'),
    apple: withBasePath('/apple-touch-icon.png'),
  },
  manifest: withBasePath('/site.webmanifest'),
  appleWebApp: {
    title: 'Atlas',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-TW"
      suppressHydrationWarning
      className={`${outfit.variable} ${notoSansTC.variable}`}
    >
      <body>
        <ThemeProvider>
          {children}
        </ThemeProvider>
        
        {/* Google Analytics 4 */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-48LPVMDDT2"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){window.dataLayer.push(arguments);}
            gtag('js', new Date());

            gtag('config', 'G-48LPVMDDT2');
          `}
        </Script>
      </body>
    </html>
  );
}
