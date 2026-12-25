'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { SCREENS } from '@/lib/nativeApp';

/**
 * The first page of the phone app: nothing but the way to a screen. A phone app loads this file
 * whatever the address says, also when Android had to restart the page to free memory.
 */
export default function AppShell() {
  const router = useRouter();
  useEffect(() => {
    const here = window.location.pathname.replace(/\/+$/, '');
    window.history.replaceState(window.history.state, '', '/');
    router.replace(SCREENS.includes(here) ? here : SCREENS[0]);
  }, [router]);
  return null;
}
