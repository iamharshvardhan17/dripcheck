'use client';

import { useEffect, useState } from 'react';
import Navbar from '@/components/Navbar';
import { getCurrentUser, logoutUser, openAuthModal } from '@/lib/auth';
import { deleteAccount, useMyPlan } from '@/lib/billing';
import { PLAN_NAMES, openPlans } from '@/lib/plans';
import { photoBlob } from '@/lib/photos';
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
  const url = URL.createObjectURL(new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'capsul-space.json' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const BUTTON = 'h-12 px-5 rounded-xl text-sm font-semibold disabled:opacity-60';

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
    if (await deleteAccount()) {
      setDeleted(true);
      await logoutUser();
    } else setProblem('That didn’t work, and your account may still be there. Please try again.');
    setBusy(false);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-8 md:py-10">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 mb-6">Account</h1>

        {deleted ? (
          <p role="status" className="text-base text-gray-700">Your account and everything in it has been deleted.</p>
        ) : user === null ? (
          <button type="button" onClick={() => openAuthModal('login')} className={`${BUTTON} text-white bg-brand-600 hover:bg-brand-700`}>
            Sign in
          </button>
        ) : user && (
          <div className="space-y-4">
            <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <p className="font-semibold text-gray-900">{user.name}</p>
              <p className="text-sm text-gray-600 break-all">{user.email}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" onClick={() => openPlans()} className={`${BUTTON} text-gray-800 border border-gray-200 hover:bg-gray-50`}>
                  My plan: {PLAN_NAMES[plan] || '...'}
                </button>
                {user.provider !== 'google' && (
                  <button type="button" onClick={() => openAuthModal('newpass')} className={`${BUTTON} text-gray-800 border border-gray-200 hover:bg-gray-50`}>
                    Change password
                  </button>
                )}
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h2 className="font-semibold text-gray-900">A copy of your data</h2>
              <p className="mt-1 mb-4 text-sm text-gray-600">Your clothes, photos and what you wore, as a file.</p>
              <button type="button" disabled={copying === 'busy'} onClick={save} className={`${BUTTON} text-gray-800 border border-gray-200 hover:bg-gray-50`}>
                {copying === 'busy' ? 'Getting your photos...' : 'Download'}
              </button>
              {copying === 'failed' && <p role="alert" className="mt-3 text-sm text-red-700">That didn&rsquo;t work. Check your connection and try again.</p>}
            </section>

            <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h2 className="font-semibold text-gray-900">Delete your account</h2>
              <p className="mt-1 mb-4 text-sm text-gray-600">
                This deletes your clothes, photos and history for good. A paid plan is cancelled right away.
              </p>
              {!asking ? (
                <button type="button" onClick={() => setAsking(true)} className={`${BUTTON} text-rose-700 border border-rose-200 hover:bg-rose-50`}>
                  Delete my account
                </button>
              ) : (
                <form onSubmit={remove}>
                  <label htmlFor="confirm-delete" className="block text-sm text-gray-700 mb-2">
                    You can’t get it back. Type <strong>DELETE</strong> to go on.
                  </label>
                  <input
                    id="confirm-delete"
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    autoComplete="off"
                    className="w-full h-12 px-4 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  {problem && <p role="alert" className="mt-2 text-sm text-rose-700">{problem}</p>}
                  <div className="mt-3 flex gap-3">
                    <button type="button" onClick={() => setAsking(false)} className={`${BUTTON} text-gray-800 border border-gray-200 hover:bg-gray-50`}>
                      Keep it
                    </button>
                    <button type="submit" disabled={busy || typed.trim().toUpperCase() !== 'DELETE'} className={`${BUTTON} text-white bg-rose-700 hover:bg-rose-800`}>
                      {busy ? 'Deleting...' : 'Delete for good'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
