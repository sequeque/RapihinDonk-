import "./globals.css";

export const metadata = {
  title: "RapihinDonk! — Notulen, Sertifikat & Surat Jadi Rapi",
  description: "Rapikan notulen rapat, buat sertifikat massal, dan susun surat resmi sesuai template Anda.",
  icons: { icon: "/icon.svg" },
};

// Tema dipasang sebelum halaman tampil supaya tidak berkedip.
const themeScript = `(function(){try{var t=localStorage.getItem('rd-theme')||(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme='dark';}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="id" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&family=Playfair+Display:ital,wght@1,600&display=swap" rel="stylesheet" />
      </head>
      <body data-view="landing">{children}</body>
    </html>
  );
}
