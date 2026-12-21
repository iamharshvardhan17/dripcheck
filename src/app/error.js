'use client';

import { useEffect } from 'react';

export default function ErrorPage({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="min-h-[70vh] flex flex-col items-center justify-center text-center px-6">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-gray-600">Your clothes are safe. Please try again.</p>
      <button type="button" onClick={reset} className="mt-6 px-6 py-3 rounded-full bg-brand-600 text-white font-semibold">
        Try again
      </button>
    </main>
  );
}
