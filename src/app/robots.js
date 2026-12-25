import { SITE } from '@/lib/site';

export default function robots() {
  return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${SITE}/sitemap.xml` };
}

export const dynamic = 'force-static';
