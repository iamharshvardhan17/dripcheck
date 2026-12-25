import { SITE } from '@/lib/site';

export default function sitemap() {
  return ['', '/privacy', '/terms', '/refunds'].map((path) => ({ url: SITE + path }));
}

export const dynamic = 'force-static';
