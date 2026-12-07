import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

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
        <title>Chart Duel</title>
        <meta name="application-name" content="Chart Duel" />
        <meta name="description" content="Daily higher-or-lower music chart popularity duel." />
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
        <meta property="og:url" content="https://chartduelgame.com" />
        <meta property="og:title" content="Chart Duel" />
        <meta
          property="og:description"
          content="Daily higher-or-lower music chart popularity duel."
        />
        <meta property="og:image" content="https://chartduelgame.com/og-icon.png" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content="Chart Duel" />
        <meta
          name="twitter:description"
          content="Daily higher-or-lower music chart popularity duel."
        />
        <meta name="twitter:image" content="https://chartduelgame.com/og-icon.png" />

        <ScrollViewStyleReset />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
