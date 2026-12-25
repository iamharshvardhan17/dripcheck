'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchClothesFromCloud, getClothes, lastSyncFailed } from './store';
import { syncWearLog } from './wearLog';

const STALE = 60000; // coming back to the app after a minute: another phone may have changed something

/**
 * This person's clothes, always up to date: with what is changed anywhere in the app, after signing
 * in or out, and with the cloud. `ready` is false until we know what they have.
 */
export function useClothes() {
  const [state, setState] = useState({ clothes: [], ready: false, failed: false });
  const synced = useRef(0);

  const sync = useCallback(() => {
    const here = getClothes();
    // An empty list may only mean the clothes are still on their way
    setState({ clothes: here, ready: here.length > 0, failed: false });
    synced.current = Date.now();
    fetchClothesFromCloud().then((list) => {
      setState({ clothes: list, ready: true, failed: !list.length && lastSyncFailed() });
      syncWearLog();
    });
  }, []);

  useEffect(() => {
    sync();
    const onChange = () => setState((s) => ({ ...s, clothes: getClothes() }));
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - synced.current > STALE) sync();
    };
    window.addEventListener('capsul_clothes_changed', onChange);
    window.addEventListener('capsul_auth_changed', sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('capsul_clothes_changed', onChange);
      window.removeEventListener('capsul_auth_changed', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [sync]);

  return { ...state, retry: sync };
}
