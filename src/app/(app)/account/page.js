'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { getCurrentUser, logoutUser, openAuthModal } from '@/lib/auth';
import { deleteAccount, useMyPlan } from '@/lib/billing';
import { LEGAL_LINKS } from '@/lib/business';
import { giveFile } from '@/lib/nativeApp';
import { photoBlob } from '@/lib/photos';
import { PLAN_NAMES, openPlans } from '@/lib/plans';
import { fetchClothesFromCloud, lastSyncFailed } from '@/lib/store';
import { getWearLog, syncWearLog } from '@/lib/wearLog';

const asText = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Saves the person's clothes and wear history as a file on their device. */
async function downloadCopy() {
  const clothes = await fetchClothesFromCloud();
  if (lastSyncFailed()) throw new Error('offline');
  await syncWearLog();
  const copy = { clothes: [], worn: getWearLog() };
  for (const { _saved, _changed, _rev, _upload, _full, linkUntil, oldPhoto, photo, ...item } of clothes) {
    // The links to photos stop working after a week, so the photos themselves go in the file
    copy.clothes.push(photo ? { ...item, imageUrl: await asText(await photoBlob({ photo, imageUrl: item.imageUrl })) } : item);
  }
  await giveFile('capsul-space.json', new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json' }));
}

export default function AccountPage() {
  const [user, setUser] = useState(undefined); // undefined until we have looked
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [deleted, setDeleted] = useState(false);
  const [copying, setCopying] = useState(''); // '' | 'busy' | 'failed'
  const plan = useMyPlan();

  useEffect(() => {
    const look = () => setUser(getCurrentUser());
    look();
    window.addEventListener('capsul_auth_changed', look);
    return () => window.removeEventListener('capsul_auth_changed', look);
  }, []);

  const save = async () => {
    setCopying('busy');
    setCopying(await downloadCopy().then(() => '', () => 'failed'));
  };

  const remove = async (e) => {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    const result = await deleteAccount();
    if (result.deleted) {
      setDeleted(result.storePlan ? 'store' : true);
      await logoutUser();
    } else setProblem('That didn’t work, and your account may still be there. Please try again.');
    setBusy(false);
  };

  return (
    <main className="flex-1 w-full max-w-lg mx-auto px-5 pt-2 md:pt-8 pb-10 animate-fade-in">
      <h1 className="sr-only md:not-sr-only md:block md:font-display md:text-4xl md:font-extrabold md:tracking-tight md:text-gray-900 md:mb-6">Account</h1>

      {deleted ? (
        <div role="status" className="space-y-3 text-gray-700">
          <p>Your account and everything in it has been deleted.</p>
          {deleted === 'store' && (
            <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
              You bought your plan in the app. Google Play or the App Store charges for it, so please cancel it there too: open the Play Store or Settings on your phone, then Subscriptions.
            </p>
          )}
        </div>
      ) : user === null ? (
        <>
          <div className="rounded-[1.75rem] bg-tile p-6">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-gray-900">Your clothes on every device</h2>
            <p className="mt-2 text-gray-700">With a free account your wardrobe, outfits and history are saved, and wait for you on your next phone too.</p>
            <div className="mt-5 grid gap-2">
              <button type="button" onClick={() => openAuthModal('signup')} className="h-[3.25rem] rounded-full text-base font-semibold text-white bg-brand-600">Create an account</button>
              <button type="button" onClick={() => openAuthModal('login')} className="h-[3.25rem] rounded-full text-base font-semibold text-gray-900 bg-white">Sign in</button>
            </div>
          </div>
          <Policies />
        </>
      ) : user && (
        <>
          <div className="flex items-center gap-4 py-2">
            <span className="w-16 h-16 rounded-full bg-gray-900 text-white font-display text-2xl font-bold uppercase flex items-center justify-center" aria-hidden="true">{user.name?.charAt(0) || 'U'}</span>
            <div className="min-w-0">
              <p className="font-display text-xl font-bold tracking-tight text-gray-900 truncate">{user.name}</p>
              <p className="text-gray-600 truncate">{user.email}</p>
            </div>
          </div>

          <Group>
            <Row onClick={() => openPlans()} label="My plan" value={PLAN_NAMES[plan] || ''} />
            {user.provider !== 'google' && <Row onClick={() => openAuthModal('newpass')} label="Change password" />}
            <Row onClick={save} disabled={copying === 'busy'} label={copying === 'busy' ? 'Getting your photos' : 'Get a copy of my data'} />
          </Group>
          {copying === 'failed' && <p role="alert" className="mt-2 px-4 text-sm text-red-700">That didn’t work. Check your connection and try again.</p>}

          <Policies />

          <Group>
            <Row onClick={() => logoutUser()} label="Sign out" plain />
          </Group>

          {!asking ? (
            <button type="button" onClick={() => setAsking(true)} className="mt-4 h-11 px-4 text-sm font-semibold text-red-700">
              Delete my account
            </button>
          ) : (
            <form onSubmit={remove} className="mt-6 rounded-3xl bg-tile p-5">
              <h2 className="font-display text-lg font-bold tracking-tight text-gray-900">Delete your account</h2>
              <p className="mt-1 text-sm text-gray-700">This deletes your clothes, photos and history for good. A plan paid on our website is cancelled right away.</p>
              <label htmlFor="confirm-delete" className="mt-4 block text-sm text-gray-900">
                You can’t get it back. Type <strong>DELETE</strong> to go on.
              </label>
              <input
                id="confirm-delete"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                className="mt-2 w-full h-12 px-4 rounded-2xl bg-white text-base focus:outline-none focus:ring-2 focus:ring-gray-900"
              />
              {problem && <p role="alert" className="mt-2 text-sm text-red-700">{problem}</p>}
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setAsking(false)} className="flex-1 h-12 rounded-full text-sm font-semibold text-gray-900 bg-white">Keep it</button>
                <button type="submit" disabled={busy || typed.trim().toUpperCase() !== 'DELETE'} className="flex-1 h-12 rounded-full text-sm font-semibold text-white bg-red-700 disabled:opacity-40">
                  {busy ? 'Deleting' : 'Delete for good'}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </main>
  );
}

const Group = ({ children }) => <div className="mt-4 rounded-3xl bg-tile overflow-hidden divide-y divide-white">{children}</div>;
const ROW = 'w-full min-h-[3.25rem] px-5 flex items-center gap-3 text-left text-base text-gray-900 active:bg-gray-200/70 disabled:opacity-50';

function Row({ label, value, href, plain, ...rest }) {
  const inner = (
    <>
      <span className="flex-1">{label}</span>
      {value && <span className="text-gray-600">{value}</span>}
      {!plain && <ChevronRight className="w-4 h-4 text-gray-400" aria-hidden="true" />}
    </>
  );
  return href ? <Link href={href} className={ROW}>{inner}</Link> : <button type="button" className={ROW} {...rest}>{inner}</button>;
}

const Policies = () => (
  <Group>
    {LEGAL_LINKS.map(({ name, href }) => <Row key={href} href={href} label={name} />)}
  </Group>
);
