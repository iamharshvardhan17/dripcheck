import Link from 'next/link';
import Navbar from './Navbar';
import { BUSINESS } from '@/lib/business';

/** The shared look of the Terms, Privacy and Refund pages. `short` is the summary at the top. */
export default function LegalPage({ title, short, children }) {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 md:py-12">
        <h1 className="text-3xl sm:text-4xl font-display font-bold text-gray-900">{title}</h1>
        <p className="mt-2 text-sm text-gray-500">Last updated: {BUSINESS.updated}</p>

        <div className="mt-6 rounded-2xl bg-brand-50 border border-brand-100 p-5">
          <h2 className="text-base font-bold text-gray-900">In short</h2>
          <List items={short} />
        </div>

        {children}

        <Section id="contact" title="Contact us">
          {BUSINESS.supportEmail ? (
            <p>
              Questions or problems? Email {BUSINESS.name} at{' '}
              <a href={`mailto:${BUSINESS.supportEmail}`} className={`${LINK} break-words`}>{BUSINESS.supportEmail}</a>.
            </p>
          ) : (
            <p className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-amber-900">
              Our support email will be here soon.
            </p>
          )}
        </Section>
      </main>
    </div>
  );
}

const LINK = 'font-semibold text-brand-700 underline underline-offset-4';

export function Section({ id, title, children }) {
  return (
    <section id={id} className="mt-9 scroll-mt-20 space-y-3 text-base leading-relaxed text-gray-700">
      <h2 className="text-xl font-bold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

export function List({ items }) {
  return (
    <ul className="mt-2 list-disc pl-5 space-y-2 leading-relaxed text-gray-700 marker:text-brand-500">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export function TextLink({ href, children }) {
  return <Link href={href} className={LINK}>{children}</Link>;
}
