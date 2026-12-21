import Link from 'next/link';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="min-h-[70vh] flex flex-col items-center justify-center text-center px-6">
      <h1 className="text-2xl font-bold">We can’t find that page</h1>
      <Link href="/" className="mt-6 px-6 py-3 rounded-full bg-brand-600 text-white font-semibold">
        Go to the homepage
      </Link>
    </main>
  );
}
