'use client';

import Link from 'next/link';
import { LEGAL_LINKS } from '@/lib/business';
import { usePath } from '@/lib/usePath';

/** Small footer on every page except the homepage, which has its own. Phones have these on "Account". */
export default function LegalLinks() {
  const path = usePath();
  if (path === '/' || path === '/account') return null;
  return (
    <footer className={`border-t border-gray-100 px-4 py-3 ${path === '/dashboard' ? '' : 'hidden md:block'}`}>
      <nav aria-label="Policies" className="flex flex-wrap items-center justify-center gap-x-3 text-sm text-gray-600">
        {LEGAL_LINKS.map(({ short, href }) => (
          <Link key={href} href={href} className="p-3 hover:text-gray-900">
            {short}
          </Link>
        ))}
      </nav>
    </footer>
  );
}
