'use client';

// Buying plans inside the Android and iPhone app, through Google Play and the App Store.
// RevenueCat handles both stores. Set up in RevenueCat (see docs/app-store-setup.md):
//   entitlements "basic" and "pro", and in the "default" offering the packages
//   "basic_monthly", "pro_monthly" and "pro_yearly".
import { getCurrentUser } from './auth';
import { postAsUser } from './api';
import { isNativeApp, openOutside } from './nativeApp';

const platform = () => window.Capacitor?.getPlatform?.();
const apiKey = () =>
  platform() === 'ios' ? process.env.NEXT_PUBLIC_REVENUECAT_IOS_KEY || '' : process.env.NEXT_PUBLIC_REVENUECAT_ANDROID_KEY || '';

/** True in the app once its store key is set. */
export const storeOpen = () => isNativeApp() && Boolean(apiKey());

export const storeName = () => (platform() === 'ios' ? 'the App Store' : 'Google Play');

let signedInAs = null;
async function purchases() {
  const uid = getCurrentUser()?.id;
  if (!uid) throw Object.assign(new Error('sign in first'), { status: 401 });
  const { Purchases } = await import('@revenuecat/purchases-capacitor');
  if (!signedInAs) await Purchases.configure({ apiKey: apiKey(), appUserID: uid });
  else if (signedInAs !== uid) await Purchases.logIn({ appUserID: uid });
  signedInAs = uid;
  return Purchases;
}

/** Signing out of the app also signs out of the store account link. */
export async function forgetStoreUser() {
  if (!signedInAs) return;
  signedInAs = null;
  const { Purchases } = await import('@revenuecat/purchases-capacitor');
  await Purchases.logOut().catch(() => {});
}

const packId = (plan, cycle) => `${plan}_${plan === 'basic' ? 'monthly' : cycle}`;

/**
 * What the store will charge, in the person's own currency: { basic_monthly: '₹599.00', ... }.
 * Empty until the plans are set up in the store.
 */
export async function storePrices() {
  if (!storeOpen()) return {};
  try {
    const { current } = await (await purchases()).getOfferings();
    return Object.fromEntries((current?.availablePackages || []).map((p) => [p.identifier, p.product.priceString]));
  } catch {
    return {};
  }
}
export const storePrice = (prices, plan, cycle) => prices[packId(plan, cycle)];

/** Tells our server to look at the store purchase, so the plan shows everywhere. */
export const syncStorePlan = () => postAsUser('/api/billing/store-sync');

/** True when the server can check app purchases too (its secret key is set). Asked once. */
let serverReady = null;
export function storeServerReady() {
  serverReady ||= postAsUser('/api/billing/store-sync', { check: true }).then((r) => {
    if (r.status === 401) serverReady = null; // not signed in yet: ask again later
    return r.status !== 503;
  });
  return serverReady;
}

/**
 * Buys a plan in the store. Returns the same shape as our server calls:
 * { ok, status, data: { bought | cancelled } }.
 */
export async function buyInStore(plan, cycle) {
  try {
    // Never sell a plan to someone who already pays on the website
    const check = await postAsUser('/api/billing/store-sync', { check: true });
    if (!check.ok) return { ok: false, status: check.status, data: null };
    if (!check.data?.mayBuy) return { ok: false, status: 409, data: { error: 'website_plan' } };

    const Purchases = await purchases();
    const { current } = await Purchases.getOfferings();
    const pack = current?.availablePackages?.find((p) => p.identifier === packId(plan, cycle));
    if (!pack) return { ok: false, status: 503, data: null };
    // Changing Basic to Pro on Android replaces the old plan; without this both would be charged.
    // On the iPhone both plans are in one subscription group, so the App Store does this itself.
    const { customerInfo } = await Purchases.getCustomerInfo();
    const here = platform() === 'ios' ? 'APP_STORE' : 'PLAY_STORE';
    const active = Object.values(customerInfo?.entitlements?.active || {});
    // A plan from the other store can't be changed from here: both stores would charge
    if (active.some((e) => e.store && e.store !== here)) return { ok: false, status: 409, data: { error: 'other_store' } };
    const old = active.find((e) => e.store === here)?.productIdentifier;
    if (old && platform() === 'android') {
      await Purchases.purchasePackage({ aPackage: pack, googleProductChangeInfo: { oldProductIdentifier: old.split(':')[0] } });
    } else {
      await Purchases.purchasePackage({ aPackage: pack });
    }
    const saved = await syncStorePlan();
    if (saved.data?.result === 'website_plan') return { ok: false, status: 409, data: { error: 'paid_twice' } };
    return { ok: true, status: 200, data: { bought: true } };
  } catch (err) {
    if (err?.code === '1' || err?.userCancelled) return { ok: true, status: 200, data: { cancelled: true } };
    return { ok: false, status: err?.status || 0, data: null };
  }
}

/** Opens the store page where the person changes or cancels their plan. */
export async function manageInStore() {
  let url = platform() === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions';
  try {
    const { customerInfo } = await (await purchases()).getCustomerInfo();
    url = customerInfo?.managementURL || url;
  } catch {
    // The general page still works
  }
  await openOutside(url);
  return { ok: true, status: 200, data: { opened: true } };
}

/** "Restore purchases": a plan bought before, e.g. on an old phone, comes back. */
export async function restoreFromStore() {
  try {
    await (await purchases()).restorePurchases();
    await syncStorePlan();
    return true;
  } catch {
    return false;
  }
}
