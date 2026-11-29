import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin/',
        '/api/',
        '/checkout/',
        '/account/',
        '/orders/',
        '/test-payment/',
        '/maps-test/',
      ],
    },
    sitemap: 'https://easyfarm.co.in/sitemap.xml',
  };
}
