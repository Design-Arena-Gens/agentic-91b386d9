import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'InstantTempMail',
  description: 'One-click temporary email with real-time inbox and AI helper',
  manifest: '/manifest.json',
  themeColor: '#0ea5e9',
  icons: [
    { rel: 'icon', url: '/icons/icon-192x192.png' },
    { rel: 'apple-touch-icon', url: '/icons/icon-192x192.png' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      </head>
      <body>
        <div className="min-h-screen flex flex-col">
          <header className="border-b border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-950/60 backdrop-blur supports-[backdrop-filter]:bg-white/60 sticky top-0 z-20">
            <div className="container py-3 flex items-center justify-between">
              <h1 className="text-lg font-semibold">InstantTempMail</h1>
              <a className="text-sm text-brand-600" href="/">PWA</a>
            </div>
          </header>
          <main className="flex-1 container py-4">{children}</main>
          <footer className="border-t border-neutral-200 dark:border-neutral-800 text-center text-xs py-3 opacity-75">
            Built for privacy-first temporary email
          </footer>
        </div>
        <script dangerouslySetInnerHTML={{ __html: `if('serviceWorker' in navigator){window.addEventListener('load',()=>{navigator.serviceWorker.register('/sw.js').catch(()=>{})})}` }} />
      </body>
    </html>
  );
}
