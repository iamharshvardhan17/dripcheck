'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LEGAL_LINKS } from '@/lib/business';

/** Small footer on every page except the homepage, which has its own. */
export default function LegalLinks() {
  if (usePathname() === '/') return null;

  // The space below keeps the links clear of the "Sign Up" bar visitors see
  return (
    <footer className="border-t border-gray-100 px-4 pt-3 pb-28 md:pb-20">
      <nav aria-label="Policies" className="flex flex-wrap items-center justify-center gap-x-3 text-sm text-gray-500">
        {LEGAL_LINKS.map(({ short, href }) => (
          <Link key={href} href={href} className="p-2 hover:text-brand-700">
            {short}
          </Link>
        ))}
      </nav>
    </footer>
  );
}
