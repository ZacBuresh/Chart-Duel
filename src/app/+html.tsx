import { useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

const SITE_URL = 'https://chartduelgame.com';
const SITE_TITLE = 'Chart Duel — The Daily Music Popularity Battle';
const SITE_DESCRIPTION =
  'Play Chart Duel, the free daily higher-or-lower music trivia game. Listen to 30-second song previews and guess which track has a higher global chart popularity across General, Pop, Rap, and Rock.';

const STRUCTURED_DATA = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Chart Duel',
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: 'GameApplication',
  genre: ['Music', 'Trivia'],
  operatingSystem: 'Any',
  inLanguage: ['en', 'es', 'fr'],
  isAccessibleForFree: true,
  image: `${SITE_URL}/og-icon.png`,
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
});

export default function Root({ children }: PropsWithChildren) {
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();

  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <title>{SITE_TITLE}</title>
        <meta name="application-name" content="Chart Duel" />
        <meta name="description" content={SITE_DESCRIPTION} />
        <meta
          name="keywords"
          content="Chart Duel, daily music game, music trivia, higher or lower music game, song popularity game, daily chart game, pop rap rock trivia"
        />
        <meta name="author" content="Chart Duel" />
        <meta name="category" content="Entertainment, Music, Games" />
        <meta name="robots" content="index, follow" />
        <link rel="canonical" href={`${SITE_URL}/`} />
        <meta name="theme-color" content="#090D16" />
        <meta name="apple-mobile-web-app-title" content="Chart Duel" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />

        {/* Browser tabs, history, bookmarks, iOS/macOS Safari, and PWA icons */}
        <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png?v=3" />
        <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png?v=3" />
        <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png?v=3" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png?v=3" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png?v=3" />
        <link rel="icon" href="/favicon.ico?v=3" sizes="any" />
        <link rel="shortcut icon" href="/favicon.ico?v=3" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=3" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=3" />
        <link rel="manifest" href="/manifest.json?v=3" />

        {/* Social & link previews */}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Chart Duel" />
        <meta property="og:url" content={`${SITE_URL}/`} />
        <meta property="og:title" content={SITE_TITLE} />
        <meta property="og:description" content={SITE_DESCRIPTION} />
        <meta property="og:image" content={`${SITE_URL}/og-icon.png`} />
        <meta property="og:locale" content="en_US" />
        <meta property="og:locale:alternate" content="es_ES" />
        <meta property="og:locale:alternate" content="fr_FR" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={SITE_TITLE} />
        <meta name="twitter:description" content={SITE_DESCRIPTION} />
        <meta name="twitter:image" content={`${SITE_URL}/og-icon.png`} />

        {/* Structured data for search engines and web categorization crawlers */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: STRUCTURED_DATA }}
        />

        {/* Prevent pre-hydration flash of the SSR mobile shell on desktop viewports */}
        <style
          dangerouslySetInnerHTML={{
            __html: `html,body,#root{background-color:#090d16;}@media (min-width:768px) and (min-height:520px){html,body,#root{height:var(--app-height,100dvh);max-height:var(--app-height,100dvh);overflow:hidden;}#root{background-image:radial-gradient(ellipse 70% 50% at 15% 12%,rgba(16,185,129,0.08),transparent 60%),radial-gradient(ellipse 65% 50% at 85% 88%,rgba(139,92,246,0.09),transparent 60%);}.cd-ssr-mobile{opacity:0!important;visibility:hidden!important;}}`,
          }}
        />

        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        <noscript>
          <main
            style={{
              backgroundColor: '#090D16',
              color: '#F8FAFC',
              fontFamily: 'system-ui, -apple-system, sans-serif',
              minHeight: '100vh',
              padding: '48px 24px',
              maxWidth: '680px',
              margin: '0 auto',
              lineHeight: 1.6,
            }}>
            <h1>Chart Duel — The Daily Music Popularity Battle</h1>
            <p>{SITE_DESCRIPTION}</p>
            <p>
              Play 10 daily matchups across General, Pop, Rap, and Rock charts with a 10-second
              timer per round. Please enable JavaScript in your browser to play Chart Duel.
            </p>
          </main>
        </noscript>
        {bodyNodes}
      </body>
    </html>
  );
}
