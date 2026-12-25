'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { openAdd } from '@/lib/addClothes';
import { startNativeApp } from '@/lib/auth';
import { hideSplash, isNativeApp } from '@/lib/nativeApp';
import { usePath } from '@/lib/usePath';

/** In the Android and iPhone app: starts the app's own parts. Nothing on the website. */
export default function AppStart() {
  const router = useRouter();
  const path = usePath();

  useEffect(() => {
    if (!isNativeApp()) return;
    if (path !== '/') hideSplash(); // a screen is showing (see AppShell)
    startNativeApp((screen) => {
      // A shortcut on the app icon. "Add clothes" also has to work when that screen is open already
      if (screen === '/wardrobe?add=1') {
        router.push('/wardrobe');
        openAdd();
      } else router.push(screen);
    });
  }, [path, router]);

  return null;
}
