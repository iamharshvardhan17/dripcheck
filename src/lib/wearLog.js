'use client';

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getCurrentUser, needSession } from './auth';
import { getClothes, incrementWear, updateCloth } from './store';

// What was worn on which day: { days: { 'YYYY-MM-DD': [clothId, ...] }, pending: [...] }.
// Kept on the device first, so it works offline. For signed-in users every change is also
// queued for the cloud table `wear_log`; the queue is retried on each sync until it lands.
const GUEST_KEY = 'capsul_wearlog_guest';
const CHANGED = 'capsul_wearlog_changed';
const MAX_PENDING = 3000;
const SYNC_DAYS = 400; // how far back to load from the cloud

/* ---------- dates (always the user's local calendar day) ---------- */

export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDay(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isDayKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && dayKey(parseDay(value)) === value;
}

export function shiftDay(key, by) {
  const d = parseDay(key);
  d.setDate(d.getDate() + by);
  return dayKey(d);
}

/** Whole days from `from` to `to` (both 'YYYY-MM-DD'). */
export function daysBetween(from, to) {
  return Math.round((parseDay(to) - parseDay(from)) / 86400000);
}

/** "Today", "Yesterday", "Sat, 19 Dec" */
export function dayLabel(key, today = dayKey()) {
  const diff = daysBetween(key, today);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  const d = parseDay(key);
  const sameYear = d.getFullYear() === parseDay(today).getFullYear();
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** When a piece of clothing was last worn, in a few words */
export function lastWornText({ lastWornDays: days, timesWorn }) {
  if (days === undefined || days === null) return timesWorn ? 'A while ago' : 'Not worn yet';
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 60) return `${days} days ago`;
  return `${Math.round(days / 30)} months ago`;
}

/* ---------- storage ---------- */

const userId = () => getCurrentUser()?.id || null;
const storageKey = () => (userId() ? `capsul_wearlog_${userId()}` : GUEST_KEY);
const storage = () => (userId() ? window.localStorage : window.sessionStorage);
const isUuid = (id) => typeof id === 'string' && id.length === 36;

// Visitors see a few example days on the sample closet, relative to today
function sampleLog() {
  const today = dayKey();
  return {
    days: {
      [shiftDay(today, -1)]: ['sample-1', 'sample-6', 'sample-9', 'sample-13'],
      [shiftDay(today, -2)]: ['sample-18', 'sample-10', 'sample-14'],
      [shiftDay(today, -4)]: ['sample-3', 'sample-7', 'sample-9'],
      [shiftDay(today, -6)]: ['sample-2', 'sample-8', 'sample-10', 'sample-12'],
    },
    pending: [],
  };
}

function read() {
  if (typeof window === 'undefined') return { days: {}, pending: [] };
  try {
    const raw = storage().getItem(storageKey());
    if (!raw) return userId() ? { days: {}, pending: [] } : sampleLog();
    const parsed = JSON.parse(raw);
    const days = {};
    Object.entries(parsed?.days || {}).forEach(([day, ids]) => {
      if (isDayKey(day) && Array.isArray(ids) && ids.length) days[day] = ids.map(String);
    });
    return { days, pending: Array.isArray(parsed?.pending) ? parsed.pending : [] };
  } catch {
    return { days: {}, pending: [] };
  }
}

function write(log, { silent = false } = {}) {
  try {
    storage().setItem(storageKey(), JSON.stringify(log));
  } catch (e) {
    console.warn('Could not save wear history:', e?.message || e);
  }
  if (!silent) window.dispatchEvent(new Event(CHANGED));
}

let edits = 0; // goes up with every change made here
function queue(log, op) {
  edits += 1;
  // A newer action on the same item and day replaces the older one
  log.pending = log.pending.filter((p) => !(p.day === op.day && p.id === op.id));
  log.pending.push(op);
  if (log.pending.length > MAX_PENDING) log.pending = log.pending.slice(-MAX_PENDING);
}

/* ---------- reading ---------- */

/** { 'YYYY-MM-DD': [clothId, ...] } */
export function getWearLog() {
  return read().days;
}

/** { clothId: 'YYYY-MM-DD' of the latest wear } */
export function lastWornMap(days = getWearLog()) {
  const map = {};
  Object.keys(days)
    .sort()
    .forEach((day) => days[day].forEach((id) => (map[id] = day)));
  return map;
}

/** Adds lastWorn ('YYYY-MM-DD') and lastWornDays (number) to each item that has been worn. */
export function withLastWorn(clothes, days = getWearLog()) {
  const last = lastWornMap(days);
  const today = dayKey();
  return clothes.map((c) => {
    const day = last[String(c.id)];
    return day ? { ...c, lastWorn: day, lastWornDays: Math.max(0, daysBetween(day, today)) } : c;
  });
}

/** React hook: the wear log, kept up to date across components. */
export function useWearLog() {
  const [days, setDays] = useState({});
  useEffect(() => {
    const update = () => setDays(getWearLog());
    update();
    window.addEventListener(CHANGED, update);
    window.addEventListener('capsul_auth_changed', update);
    return () => {
      window.removeEventListener(CHANGED, update);
      window.removeEventListener('capsul_auth_changed', update);
    };
  }, []);
  return days;
}

/* ---------- writing ---------- */

/**
 * Record that these items were worn on `day` (default today). An item counts once per day,
 * so tapping twice never double-counts. Returns { added, clothes }.
 */
export function logWear(ids, day = dayKey()) {
  if (!isDayKey(day) || day > dayKey()) return { added: [], clothes: getClothes() };
  const log = read();
  const list = log.days[day] ? [...log.days[day]] : [];
  const added = [];
  ids.map(String).forEach((id) => {
    if (!list.includes(id)) {
      list.push(id);
      added.push(id);
    }
  });
  if (added.length === 0) return { added, clothes: getClothes() };

  log.days[day] = list;
  let clothes = getClothes();
  added.forEach((id) => {
    clothes = incrementWear(clothes.find((c) => String(c.id) === id)?.id ?? id);
  });
  if (userId()) added.forEach((id) => queue(log, { op: 'add', day, id }));
  write(log);
  flush();
  return { added, clothes };
}

/** Undo one item on one day (and take one off its wear count). Returns the clothes list. */
export function unlogWear(id, day) {
  const sid = String(id);
  const log = read();
  const list = log.days[day] || [];
  if (!list.includes(sid)) return getClothes();

  const rest = list.filter((x) => x !== sid);
  if (rest.length) log.days[day] = rest;
  else delete log.days[day];

  let clothes = getClothes();
  const item = clothes.find((c) => String(c.id) === sid);
  if (item) clothes = updateCloth(item.id, { timesWorn: Math.max(0, (item.timesWorn || 0) - 1) });
  if (userId()) queue(log, { op: 'remove', day, id: sid });
  write(log);
  flush();
  return clothes;
}

/** Signing out: takes the history off this device, unless something still has to be saved. */
export function forgetLocalWear() {
  if (userId() && !read().pending.length) window.localStorage.removeItem(storageKey());
}

/** React hook: today's date, also right when the app was left open overnight. Null on the server. */
export function useToday() {
  const [today, setToday] = useState(null);
  useEffect(() => {
    const check = () => setToday(dayKey());
    check();
    const timer = setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}

/* ---------- cloud sync ---------- */

let flushing = null;
let warned = false;
function warnOnce(error) {
  if (warned) return;
  warned = true;
  console.warn('Wear history is saved on this device but not in the cloud yet:', error?.message || error);
}

function dropPending(done) {
  const log = read();
  log.pending = log.pending.filter((p) => !done.some((d) => d.op === p.op && d.day === p.day && d.id === p.id));
  write(log, { silent: true });
}

/** Sends queued changes to the cloud. Resolves true when nothing is left to send. */
function flush() {
  const uid = userId();
  if (typeof window === 'undefined' || !uid) return Promise.resolve(false);
  if (flushing) return flushing;

  flushing = (async () => {
    try {
      const { pending } = read();
      if (pending.length) await needSession(uid);
      const invalid = pending.filter((p) => !isUuid(p.id) || !isDayKey(p.day));
      if (invalid.length) dropPending(invalid);

      const adds = pending.filter((p) => p.op === 'add' && isUuid(p.id) && isDayKey(p.day));
      if (adds.length) {
        const { error } = await supabase
          .from('wear_log')
          .upsert(adds.map((p) => ({ user_id: uid, worn_on: p.day, cloth_id: p.id })), {
            onConflict: 'user_id,worn_on,cloth_id',
            ignoreDuplicates: true,
          });
        if (error) {
          warnOnce(error);
          return false;
        }
        dropPending(adds);
      }

      const removes = pending.filter((p) => p.op === 'remove' && isUuid(p.id) && isDayKey(p.day));
      for (const p of removes) {
        const { error } = await supabase
          .from('wear_log')
          .delete()
          .eq('user_id', uid)
          .eq('worn_on', p.day)
          .eq('cloth_id', p.id);
        if (error) {
          warnOnce(error);
          return false;
        }
        dropPending([p]);
      }
      return read().pending.length === 0;
    } catch (e) {
      warnOnce(e);
      return false;
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

/**
 * Upload anything waiting, then load the history saved in the cloud (so other devices' wears
 * show up). If the cloud can't be reached, the copy on this device is kept as it is.
 */
export async function syncWearLog() {
  const uid = userId();
  if (typeof window === 'undefined' || !uid) return getWearLog();
  if (!(await flush())) return getWearLog();

  try {
    await needSession(uid);
    const seen = edits;
    const since = shiftDay(dayKey(), -SYNC_DAYS);
    const data = [];
    for (;;) {
      // The database hands out at most 1000 rows at a time
      const { data: rows, error } = await supabase
        .from('wear_log')
        .select('worn_on, cloth_id')
        .eq('user_id', uid)
        .gte('worn_on', since)
        .order('worn_on', { ascending: false })
        .order('cloth_id')
        .range(data.length, data.length + 999);
      if (error) {
        warnOnce(error);
        return getWearLog();
      }
      data.push(...rows);
      if (rows.length < 1000) break;
    }

    const log = read();
    if (log.pending.length || seen !== edits || userId() !== uid) return log.days; // something changed meanwhile
    const days = {};
    data.forEach((row) => {
      const day = String(row.worn_on).slice(0, 10);
      if (!isDayKey(day)) return;
      (days[day] ||= []).push(String(row.cloth_id));
    });
    // Older days weren't loaded, so keep this device's copy of them
    Object.keys(log.days).forEach((day) => {
      if (day < since) days[day] = log.days[day];
    });
    write({ days, pending: [] });
    return days;
  } catch (e) {
    warnOnce(e);
    return getWearLog();
  }
}
