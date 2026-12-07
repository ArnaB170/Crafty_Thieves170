import type { Metadata } from "next";
import { Inter, Newsreader, Noto_Sans_Bengali, Noto_Serif_Bengali, Public_Sans } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

/** Bangla script (reports, questions and the বাংলা form). Used only for Bengali characters. */
const notoBengali = Noto_Sans_Bengali({
  subsets: ["bengali"],
  variable: "--font-bengali",
  display: "swap",
});

/** Design system headlines: a serif made for reading news, with optical sizes. */
const newsreader = Newsreader({
  subsets: ["latin"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

/** Design system interface and body text: an open typeface designed for public-service websites. */
const publicSans = Public_Sans({
  subsets: ["latin"],
  variable: "--font-public-sans",
  display: "swap",
});

/** Bangla headlines, to match Newsreader. */
const notoSerifBengali = Noto_Serif_Bengali({
  subsets: ["bengali"],
  variable: "--font-serif-bengali",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CityTrace — The Truth Behind Every Street",
  description:
    "Civic transparency platform visualizing urban infrastructure history, public expenditure in BDT, and evidence-bound accountability analysis.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${notoBengali.variable} ${newsreader.variable} ${publicSans.variable} ${notoSerifBengali.variable}`}>
      <head>
        <meta name="color-scheme" content="light" />
      </head>
      <body className="font-sans bg-[#F5F5F7] text-[#1D1D1F] antialiased selection:bg-[#007AFF]/15 selection:text-[#0055CC]">
        {children}
      </body>
    </html>
  );
}
