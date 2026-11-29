import type { Metadata } from 'next';
import { Inter, DM_Sans, Fraunces } from 'next/font/google';
import './globals.css';
import { CartProvider } from '@/components/cart/CartProvider';
import { UserSessionProvider } from '@/components/auth/UserSessionProvider';
import { NavigationProgressBar } from '@/components/ui/NavigationProgressBar';
import { NetworkStatusNotifier } from '@/components/ui/NetworkStatusNotifier';
import { InitialSplashScreen } from '@/components/ui/InitialSplashScreen';
import { Suspense } from 'react';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap', preload: false });
const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dm-sans', display: 'swap', preload: false });
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap', preload: false });

export const metadata: Metadata = {
  metadataBase: new URL('https://easyfarm.co.in'),
  title: {
    default: 'Easy Farm | Farm-Fresh Vegetable Delivery in Ghatkesar & Pocharam',
    template: '%s | Easy Farm',
  },
  description:
    'Order fresh weekly vegetable baskets sourced directly from local Telangana farmers. Delivering Sunday morning harvest to Singapore Township, Emerald Heights, Pocharam & Ghatkesar, Hyderabad.',
  keywords: [
    'Fresh vegetable delivery in Ghatkesar',
    'Weekly vegetable baskets',
    'Custom vegetable boxes',
    'Farm-fresh vegetables Hyderabad',
    'Telangana farm fresh vegetables',
    'Vegetable delivery Singapore Township',
    'Pocharam vegetable delivery',
    'Staple vegetable box Hyderabad',
    'Easy Farm',
  ],
  authors: [{ name: 'Easy Farm Team', url: 'https://easyfarm.co.in' }],
  creator: 'Easy Farm',
  publisher: 'Easy Farm',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'https://easyfarm.co.in',
    siteName: 'Easy Farm',
    title: 'Easy Farm | Farm-Fresh Vegetable Delivery in Ghatkesar & Pocharam',
    description:
      'Harvested Sunday morning from local Telangana farms and delivered directly to your doorstep. Choose from Staple Box or build your Custom Vegetable Box.',
    images: [
      {
        url: '/images/telangana-farm-hero.jpg',
        width: 1200,
        height: 630,
        alt: 'Easy Farm Fresh Harvest Vegetables Delivery',
      },
      {
        url: '/images/logo-full.png',
        width: 800,
        height: 400,
        alt: 'Easy Farm Logo',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Easy Farm | Farm-Fresh Vegetable Delivery in Ghatkesar & Pocharam',
    description:
      'Farm-fresh vegetables harvested Sunday morning and delivered directly to your doorstep in Ghatkesar & Pocharam, Hyderabad.',
    images: ['/images/telangana-farm-hero.jpg'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: [
      { url: '/favicon.ico?v=5', sizes: 'any' },
      { url: '/icon.png?v=5', sizes: '512x512', type: 'image/png' },
      { url: '/images/logo-icon.png?v=5', sizes: 'any', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-icon.png?v=5', sizes: '180x180', type: 'image/png' },
      { url: '/images/logo-icon.png?v=5', sizes: '180x180', type: 'image/png' },
    ],
    shortcut: ['/favicon.ico?v=5'],
  },
};

const jsonLdOrganization = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Easy Farm',
  url: 'https://easyfarm.co.in',
  logo: 'https://easyfarm.co.in/images/logo-icon.png',
  sameAs: ['https://www.instagram.com/easyfarmofficial'],
  contactPoint: {
    '@type': 'ContactPoint',
    telephone: '+919701685116',
    contactType: 'customer service',
    email: 'easyfarmsupport@gmail.com',
    availableLanguage: ['English', 'Telugu', 'Hindi'],
  },
};

const jsonLdLocalBusiness = {
  '@context': 'https://schema.org',
  '@type': 'GroceryStore',
  name: 'Easy Farm',
  image: 'https://easyfarm.co.in/images/telangana-farm-hero.jpg',
  '@id': 'https://easyfarm.co.in/#store',
  url: 'https://easyfarm.co.in',
  telephone: '+919701685116',
  priceRange: '₹₹',
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Singapore Township, Pocharam',
    addressLocality: 'Ghatkesar',
    addressRegion: 'Telangana',
    postalCode: '500088',
    addressCountry: 'IN',
  },
  geo: {
    '@type': 'GeoCoordinates',
    latitude: 17.4475,
    longitude: 78.6534,
  },
  areaServed: [
    {
      '@type': 'AdministrativeArea',
      name: 'Ghatkesar',
    },
    {
      '@type': 'AdministrativeArea',
      name: 'Pocharam',
    },
    {
      '@type': 'AdministrativeArea',
      name: 'Singapore Township',
    },
  ],
  openingHoursSpecification: [
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      opens: '06:00',
      closes: '22:00',
    },
  ],
};

const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || 'G-994B33QNMX';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${dmSans.variable} ${fraunces.variable}`}>
      <head>
        <link rel="icon" href="/favicon.ico?v=5" sizes="any" />
        <link rel="icon" href="/icon.png?v=5" type="image/png" sizes="512x512" />
        <link rel="apple-touch-icon" href="/apple-icon.png?v=5" sizes="180x180" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdOrganization) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdLocalBusiness) }}
        />
        {GA_MEASUREMENT_ID && (
          <>
            <script
              async
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
            />
            <script
              id="google-analytics"
              dangerouslySetInnerHTML={{
                __html: `
                  window.dataLayer = window.dataLayer || [];
                  function gtag(){dataLayer.push(arguments);}
                  gtag('js', new Date());
                  gtag('config', '${GA_MEASUREMENT_ID}', {
                    page_path: window.location.pathname,
                  });
                `,
              }}
            />
          </>
        )}
      </head>
      <body className="font-sans antialiased bg-white text-slate-900 selection:bg-emerald-200 selection:text-emerald-900">
        <InitialSplashScreen />
        <Suspense fallback={null}>
          <NavigationProgressBar />
        </Suspense>
        <NetworkStatusNotifier />
        <UserSessionProvider>
          <CartProvider>{children}</CartProvider>
        </UserSessionProvider>
      </body>
    </html>
  );
}
