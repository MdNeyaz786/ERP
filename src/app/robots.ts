import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      disallow: ['/inventory/', '/outward/', '/admin/', '/estimates/', '/sales/', '/dashboard/', '/api/'],
      // Allow only the public login route if applicable
      allow: ['/login'],
    },
  };
}
