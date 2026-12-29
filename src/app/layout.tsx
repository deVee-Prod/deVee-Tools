import type { Metadata } from "next";
import { Inter, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ToolHeader } from "./components/ToolHeader";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });
const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-editorial",
  display: "swap",
  preload: false,
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
  preload: false,
});

const SITE_URL = "https://file-converter.devee-music.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "File Converter — Free WAV to MP3 320k & PNG to PDF",
  description:
    "Convert WAV to 320kbps MP3, FLAC, M4A, PNG to WebP/JPG/PDF, and video formats directly in your browser. Fast batch conversion, zero uploads, 100% private.",
  keywords: [
    "wav to mp3 320kbps",
    "free audio converter online",
    "png to pdf converter",
    "webp to jpg converter",
    "mp4 to mp3 browser",
    "batch file converter free",
    "deVee tools",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "File Converter",
    title: "File Converter — WAV to MP3 320k, PNG to PDF & Media Converter",
    description:
      "Fast in-browser audio, image, video, and PDF converter with batch queue support and zero server uploads.",
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "File Converter by deVee" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "File Converter — Free In-Browser Audio, Image & PDF Converter",
    description: "WAV to 320kbps MP3, PNG to PDF, WebP, FLAC, and more — 100% private in browser.",
    images: ["/twitter-image.png"],
  },
  manifest: "/site.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Converter",
    statusBarStyle: "black-translucent",
  },
  icons: [
    { rel: "icon", url: "/favicon-32-v4.png", sizes: "32x32", type: "image/png" },
    { rel: "icon", url: "/favicon-16-v4.png", sizes: "16x16", type: "image/png" },
    { rel: "icon", url: "/favicon-v4.ico", sizes: "32x32" },
    { rel: "icon", url: "/favicon-48-v4.png", sizes: "48x48", type: "image/png" },
    { rel: "icon", url: "/favicon-96-v4.png", sizes: "96x96", type: "image/png" },
    { rel: "icon", url: "/favicon-144-v4.png", sizes: "144x144", type: "image/png" },
    { rel: "icon", url: "/favicon-192-v4.png", sizes: "192x192", type: "image/png" },
    { rel: "icon", url: "/favicon-512-v4.png", sizes: "512x512", type: "image/png" },
    { rel: "apple-touch-icon", url: "/apple-touch-icon-v3.png", sizes: "180x180", type: "image/png" },
  ],
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://file-converter.devee-music.com/#website",
      "name": "deVee Music",
      "alternateName": "File Converter by deVee",
      "url": "https://file-converter.devee-music.com/"
    },
    {
      "@type": "SoftwareApplication",
      "@id": "https://file-converter.devee-music.com/#app",
      "name": "File Converter",
      "url": "https://file-converter.devee-music.com/",
      "applicationCategory": "UtilitiesApplication",
      "operatingSystem": "Any (Web Browser)",
      "browserRequirements": "Requires modern HTML5 browser",
      "isAccessibleForFree": true,
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD"
      },
      "description": "Convert WAV to 320kbps MP3, FLAC, M4A, PNG to WebP/JPG/PDF, and video formats directly in your browser. Fast batch conversion, zero uploads, 100% private.",
      "featureList": [
        "Convert WAV to 320kbps MP3, FLAC, M4A, OGG, and AIFF audio",
        "Convert PNG, JPG, WebP, and HEIC images to WebP, JPG, PNG, or PDF",
        "Extract audio from MP4/MOV video or transcode video formats in browser",
        "Batch file queue powered by local FFmpeg WebAssembly",
        "Zero uploads, zero file limits, 100% private client-side conversion"
      ],
      "isPartOf": {
        "@type": "WebSite",
        "name": "deVee Music",
        "url": "https://www.devee-music.com/"
      },
      "creator": {
        "@type": "Organization",
        "name": "deVee Studio",
        "url": "https://www.devee-music.com"
      }
    },
    {
      "@type": "FAQPage",
      "@id": "https://file-converter.devee-music.com/#faq",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "How do I convert WAV to 320kbps MP3 without uploading my song?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Drop your WAV files into File Converter and choose MP3 (320kbps). Conversion runs 100% locally inside your browser using FFmpeg WebAssembly so unreleased tracks never leave your computer."
          }
        },
        {
          "@type": "Question",
          "name": "Can I convert multiple PNG images or audio files at once?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Yes. File Converter supports batch queues for audio (WAV, MP3, FLAC, M4A), images (PNG, JPG, WebP to PDF), and video files completely free."
          }
        }
      ]
    }
  ]
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`h-full ${inter.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script src="/coi-serviceworker.js" defer />
      </head>
      <body className="antialiased relative min-h-full flex flex-col bg-black text-white">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <div className="relative z-10 flex flex-col min-h-full">
          <ToolHeader />
          {children}
        </div>
      </body>
    </html>
  );
}
