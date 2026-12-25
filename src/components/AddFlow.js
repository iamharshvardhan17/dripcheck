'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { v4 as uuid } from 'uuid';
import { Camera, Check, ChevronDown, Images, Loader2 } from 'lucide-react';
import { CATEGORIES, COLORS, OCCASIONS, SEASONS, SUBCATEGORIES } from '@/lib/constants';
import { aiEnabled, aiTagPhoto } from '@/lib/aiClient';
import { getCurrentUser, requireAuth } from '@/lib/auth';
import { getMyPlan } from '@/lib/billing';
import { cleanPhoto, shrinkPhoto } from '@/lib/cleanPhoto';
import { buzz, isNativeApp, nativePhotos } from '@/lib/nativeApp';
import { isCutout, photoBlob } from '@/lib/photos';
import { PLAN_NAMES, clothesLimit, hasFinder, openPlans } from '@/lib/plans';
import { addCloth, getClothes, updateCloth } from '@/lib/store';
import { toast } from '@/lib/toast';
import { keepCut } from '@/lib/tryon';
import { openAdd } from '@/lib/addClothes';
import Chip, { ChipRow, Switch } from './Chip';
import Sheet from './Sheet';

const AT_ONCE = 20; // photos picked in one go
const LAST_KIND = 'capsul_last_category';

const typesOf = (category) => SUBCATEGORIES[category] || [];
const hexOf = (name) => COLORS.find((c) => c.name === name)?.hex || COLORS[0].hex;
const plural = (n) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;

/** "Blue shirt", until the person types a name of their own. */
function nameFor({ name, colorName, category, subcategory }) {
  if (name?.trim()) return name.trim();
  const type = typesOf(category).find((t) => t.toLowerCase() === subcategory) || 'piece';
  return `${colorName.charAt(0)}${colorName.slice(1).toLowerCase()} ${type.toLowerCase()}`;
}

/** People often add several of a kind in a row, so start with the last kind. */
function lastKind() {
  try {
    const saved = localStorage.getItem(LAST_KIND);
    return CATEGORIES.some((c) => c.value === saved) ? saved : 'tops';
  } catch {
    return 'tops';
  }
}

function newDraft(id) {
  const category = lastKind();
  return {
    id,
    category,
    subcategory: (typesOf(category)[0] || '').toLowerCase(),
    colorName: COLORS[0].name,
    name: '',
    occasions: ['casual'],
    seasons: ['all'],
    favorite: false,
    photo: '', // the photo as it was taken
    useClean: true,
    touched: {},
  };
}

const draftOf = (item) => ({
  ...newDraft(item.id),
  item,
  category: item.category,
  subcategory: item.subcategory || '',
  colorName: item.colorName || COLORS[0].name,
  name: item.name || '',
  occasions: item.occasions?.length ? item.occasions : ['casual'],
  seasons: item.seasons?.length ? item.seasons : ['all'],
  favorite: Boolean(item.favorite),
  photo: item.imageUrl || '',
  useClean: false,
  touched: { category: true, color: true, name: true, occasions: true, seasons: true },
});

/** "Add clothes" and "Edit", opened from anywhere with openAdd() and openEdit(). */
export default function AddFlow() {
  const [step, setStep] = useState(null); // null | 'pick' | 'form'
  const [draft, setDraft] = useState(null);
  const [batch, setBatch] = useState({ at: 0, of: 1, added: 0 });
  const [room, setRoom] = useState(null); // { plan, limit } for signed-in people
  const [problem, setProblem] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [more, setMore] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [waiting, setWaiting] = useState(false); // Save was tapped while the photo was still being worked on
  const galleryRef = useRef(null);
  const cameraRef = useRef(null);
  const queue = useRef([]); // [{ id, file, photo?: Promise, clean?: Promise }]
  const source = useRef('gallery');
  const now = useRef({});
  now.current = { step, draft, room };

  /** Changes the open draft, unless the person has moved on to another piece. */
  const patch = useCallback((id, change) => {
    setDraft((d) => (d?.id === id ? { ...d, ...(typeof change === 'function' ? change(d) : change) } : d));
  }, []);

  // ---------- photos ----------
  const photoOf = (entry) => (entry.photo ||= shrinkPhoto(entry.file));

  const clean = useCallback((id, photo, kind, entry) => {
    const key = `${kind.category}/${kind.subcategory}`;
    patch(id, { cleaning: key, cleanFailed: false });
    const job = entry?.clean?.key === key ? entry.clean.job : cleanPhoto(id, photo, kind).catch(() => null);
    return job.then((clean) => {
      patch(id, (d) => {
        if (d.cleaning !== key) return {}; // another kind was chosen meanwhile, that run is on its way
        const color = !d.touched.color && clean?.colors[0];
        return { cleaning: '', clean, cleanFailed: !clean, ...(color ? { colorName: color } : {}) };
      });
      return clean;
    });
  }, [patch]);

  /** Gets the next photo ready while this one is being looked at. */
  const getReady = (entry) => {
    if (!entry || entry.clean) return;
    const category = lastKind();
    const kind = { category, subcategory: (typesOf(category)[0] || '').toLowerCase() };
    entry.clean = { key: `${kind.category}/${kind.subcategory}`, job: photoOf(entry).then((p) => cleanPhoto(entry.id, p, kind)).catch(() => null) };
  };

  const readWithAi = async (id, photo) => {
    if (!(await aiEnabled()) || !hasFinder(await getMyPlan())) return;
    const res = await aiTagPhoto(photo);
    if (!res.ok || !res.data?.isClothing) return;
    const t = res.data;
    patch(id, (d) => ({
      ...(d.touched.name ? {} : { name: t.name || '' }),
      ...(d.touched.category ? {} : { category: t.category, subcategory: t.subcategory }),
      ...(d.touched.color ? {} : { colorName: t.colorName }),
      ...(d.touched.occasions ? {} : { occasions: t.occasions }),
      ...(d.touched.seasons ? {} : { seasons: t.seasons }),
    }));
  };

  const start = async (entry) => {
    const d = newDraft(entry.id);
    setDraft({ ...d, loading: Boolean(entry.file) });
    setMore(false);
    setReplacing(false);
    setLeaving(false);
    setWaiting(false);
    setStep('form');
    if (!entry.file) return;
    try {
      const photo = await photoOf(entry);
      patch(entry.id, { photo, loading: false });
      readWithAi(entry.id, photo).catch(() => {});
      clean(entry.id, photo, d, entry).then(() => getReady(queue.current[0]));
    } catch {
      patch(entry.id, { loading: false, unreadable: true });
    }
  };

  const addFiles = async (files) => {
    if (!files.length) return;
    const { step: at, draft: d, room: r } = now.current;
    if (at === 'form' && d) {
      // Another photo for the piece that is open
      setReplacing(false);
      patch(d.id, { loading: true, unreadable: false });
      try {
        const photo = await shrinkPhoto(files[0]);
        patch(d.id, { photo, loading: false, newPhoto: true, clean: null, useClean: true });
        clean(d.id, photo, d);
      } catch {
        patch(d.id, { loading: false, unreadable: true });
      }
      return;
    }
    const left = Math.min(AT_ONCE, spaceIn(r));
    const list = files.slice(0, left).map((file) => ({ id: uuid(), file }));
    if (files.length > list.length) toast(`Only ${plural(list.length)} at a time fit`);
    queue.current = list.slice(1);
    setBatch({ at: 1, of: list.length, added: 0 });
    start(list[0]);
  };

  const choose = async (from) => {
    if (!requireAuth('signup')) {
      setStep(null); // the sign-up popup is open now
      return;
    }
    const { step: at, room: r } = now.current;
    if (at !== 'form' && spaceIn(r) <= 0) {
      setStep(null);
      openPlans({ reason: 'limit' });
      return;
    }
    source.current = from;
    setProblem('');
    if (!isNativeApp()) {
      (from === 'camera' ? cameraRef : galleryRef).current?.click();
      return;
    }
    try {
      const left = at === 'form' ? 1 : Math.min(AT_ONCE, spaceIn(r));
      addFiles(await nativePhotos(from, left));
    } catch (err) {
      setProblem(
        err?.denied
          ? `Allow ${from === 'camera' ? 'the camera' : 'photos'} for Capsul Space in your phone’s settings, then try again.`
          : `We couldn’t open ${from === 'camera' ? 'the camera' : 'your photos'}. Please try again.`
      );
      if (!at) setStep('pick');
    }
  };

  const onFiles = (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = ''; // so the same photo can be picked again
    addFiles(files);
  };

  // ---------- opening ----------
  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  useEffect(() => {
    const onAdd = ({ detail }) => {
      setProblem('');
      setLeaving(false);
      setReplacing(false);
      if (detail?.item) {
        queue.current = [];
        setBatch({ at: 0, of: 1, added: 0 });
        setMore(false);
        setDraft(draftOf(detail.item));
        setStep('form');
        return;
      }
      if (getCurrentUser()?.id) getMyPlan().then((plan) => setRoom({ plan, limit: clothesLimit(plan) }));
      else setRoom(null);
      if (detail?.from) chooseRef.current(detail.from); // still inside the tap, which browsers insist on
      else setStep('pick');
    };
    window.addEventListener('capsul_add', onAdd);
    return () => window.removeEventListener('capsul_add', onAdd);
  }, []);

  // ---------- the form ----------
  const set = (fields, touched) => patch(draft.id, (d) => ({ ...fields, touched: { ...d.touched, [touched]: true } }));
  const changeKind = (fields) => {
    set(fields, 'category');
    const next = { ...draft, ...fields };
    try {
      if (!draft.item) localStorage.setItem(LAST_KIND, next.category);
    } catch {
      // Only a convenience
    }
    // Which piece to keep depends on the kind when somebody wears it in the photo
    if (next.photo && next.useClean && !isCutout({ imageUrl: next.photo })) clean(next.id, next.photo, next);
  };
  const toggle = (field, value) =>
    set({ [field]: draft[field].includes(value) ? draft[field].filter((v) => v !== value) : [...draft[field], value] }, field);

  const turnClean = async (on) => {
    patch(draft.id, { useClean: on });
    if (!on || draft.clean) return;
    const { item, newPhoto, photo } = draft;
    clean(draft.id, item && !newPhoto ? await photoBlob(item).catch(() => photo) : photo, draft);
  };

  // The colour and the clean picture come from the same step, so give it a moment to finish
  const saveSoon = () => {
    if (draft.cleaning && draft.useClean) setWaiting(true);
    else save();
  };
  const saveRef = useRef(null);
  const busy = Boolean(draft?.cleaning);
  useEffect(() => {
    if (!waiting) return undefined;
    const go = () => {
      setWaiting(false);
      saveRef.current();
    };
    if (!busy) {
      go();
      return undefined;
    }
    const t = setTimeout(go, 12000); // a slow first download shouldn't hold anyone up
    return () => clearTimeout(t);
  }, [waiting, busy]);

  const save = () => {
    const d = draft;
    const clear = d.useClean && d.clean ? d.clean : null;
    const fields = {
      name: nameFor(d),
      category: d.category,
      subcategory: d.subcategory,
      color: hexOf(d.colorName),
      colorName: d.colorName,
      occasions: d.occasions.length ? d.occasions : ['casual'],
      seasons: d.seasons.length ? d.seasons : ['all'],
      favorite: d.favorite,
    };
    const imageUrl = clear ? clear.url : d.photo;
    if (d.item) updateCloth(d.id, { ...fields, ...(d.newPhoto || clear || !d.photo ? { imageUrl } : {}) });
    else addCloth({ id: d.id, ...fields, imageUrl, dateAdded: new Date().toISOString(), timesWorn: 0 });
    // "Try it on" can use the same cut-out
    const saved = getClothes().find((c) => c.id === d.id);
    if (saved && d.clean && (d.newPhoto || clear || !d.item)) keepCut(saved, d.clean.cut).catch(() => {});
    buzz();
    next(1);
  };

  saveRef.current = save;

  const next = (saved) => {
    const added = batch.added + saved;
    const entry = queue.current.shift();
    if (entry) {
      setBatch((b) => ({ ...b, at: b.at + 1, added }));
      start(entry);
      return;
    }
    close();
    if (draft.item) toast('Saved');
    else if (added > 1) toast(`${plural(added)} added`);
    else if (added) toast(`${nameFor(draft)} added`, source.current === 'camera' ? { label: 'Add another', run: () => openAdd('camera') } : undefined);
  };

  const close = () => {
    queue.current = [];
    setStep(null);
    setLeaving(false);
  };
  const changed = draft && (draft.item ? draft.newPhoto || draft.clean || JSON.stringify(compare(draft)) !== JSON.stringify(compare(draftOf(draft.item))) : Boolean(draft.photo || draft.name));
  const askToClose = () => {
    if (step === 'form' && changed && !leaving) setLeaving(true);
    else close();
  };

  const d = draft;
  const shown = d && (d.useClean && d.clean ? d.clean.url : d.photo);
  const several = batch.of > 1;
  const canClean = d?.photo && !d.unreadable && !(d.item && !d.newPhoto && isCutout(d.item));
  const suggested = d?.clean?.colors || [];
  const colors = [...COLORS].sort((a, b) => rank(suggested, a) - rank(suggested, b));

  return (
    <>
      <input ref={galleryRef} type="file" accept="image/*" multiple={step !== 'form'} onChange={onFiles} className="hidden" aria-hidden="true" tabIndex={-1} />
      {/* "capture" opens the camera straight away on phones */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={onFiles} className="hidden" aria-hidden="true" tabIndex={-1} />

      <Sheet open={step === 'pick'} onClose={close} title="Add clothes">
        <div className="grid grid-cols-2 gap-3">
          <PickButton onClick={() => choose('camera')} Icon={Camera} label="Take photo" className="hidden [@media(pointer:coarse)]:flex" />
          <PickButton onClick={() => choose('gallery')} Icon={Images} label="Choose from gallery" className="col-span-2 [@media(pointer:coarse)]:col-span-1" />
        </div>
        {problem && <p role="alert" className="mt-3 text-sm text-red-700">{problem}</p>}
        <p className="mt-4 text-sm text-gray-600">
          Lay it flat or hang it up in good light. We take the background away and name it for you. You can pick up to {AT_ONCE} photos at once.
        </p>
        <button
          type="button"
          onClick={() => {
            if (!requireAuth('signup')) return close();
            if (spaceIn(room) <= 0) {
              close();
              return openPlans({ reason: 'limit' });
            }
            setBatch({ at: 0, of: 1, added: 0 });
            return start({ id: uuid() });
          }}
          className="mt-1 h-11 text-sm font-semibold text-gray-900 underline underline-offset-4 decoration-gray-300"
        >
          Add without a photo
        </button>
        {room && room.limit !== Infinity && (
          <p className="mt-2 pt-3 border-t border-gray-100 text-sm text-gray-600">
            {getClothes().length} of {room.limit} clothes used on the {PLAN_NAMES[room.plan]} plan
          </p>
        )}
      </Sheet>

      <Sheet
        open={step === 'form'}
        onClose={askToClose}
        title={d?.item ? 'Edit' : several ? `New piece, ${batch.at} of ${batch.of}` : 'New piece'}
        footer={
          leaving ? (
            <div className="flex items-center gap-2">
              <p className="flex-1 text-sm font-medium text-gray-900">{queue.current.length ? 'Stop adding?' : 'Close without saving?'}</p>
              <button type="button" onClick={() => setLeaving(false)} className="h-12 px-4 rounded-full text-sm font-semibold text-gray-700 bg-gray-100">Stay</button>
              <button type="button" onClick={close} className="h-12 px-5 rounded-full text-sm font-semibold text-white bg-gray-900">Close</button>
            </div>
          ) : (
            <div className="flex gap-2">
              {several && (
                <button type="button" onClick={() => next(0)} className="h-12 px-5 rounded-full text-sm font-semibold text-gray-700 bg-gray-100">Skip</button>
              )}
              <button type="button" disabled={d?.loading || waiting} onClick={saveSoon} className="flex-1 h-12 rounded-full text-base font-semibold text-white bg-brand-600 hover:bg-brand-700 active:scale-[0.99] disabled:opacity-50">
                {waiting ? 'Finishing the photo' : several && batch.at < batch.of ? 'Save and next' : 'Save'}
              </button>
            </div>
          )
        }
      >
        {d && (
          <div className="space-y-5">
            <div>
              <div className="relative rounded-3xl bg-tile h-[min(36dvh,20rem)] flex items-center justify-center overflow-hidden" aria-busy={Boolean(d.loading || d.cleaning)}>
                {d.loading ? (
                  <Loader2 className="w-6 h-6 text-gray-500 animate-spin" aria-label="Opening your photo" />
                ) : shown ? (
                  <img key={shown.slice(-40)} src={shown} alt="Your photo" className={`max-w-full max-h-full animate-fade-in ${isCutout({ imageUrl: shown }) ? 'w-full h-full object-contain p-5' : 'object-contain'}`} />
                ) : (
                  <span className="w-28 h-28 rounded-full border border-black/10" style={{ backgroundColor: hexOf(d.colorName) }} />
                )}
                {d.cleaning && !d.loading && (
                  <p role="status" className="absolute bottom-3 inline-flex items-center gap-2 h-9 px-4 rounded-full bg-white/95 text-sm font-medium text-gray-800 shadow-soft">
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Taking the background away
                  </p>
                )}
              </div>
              {d.unreadable && <p role="alert" className="mt-2 text-sm text-red-700">We couldn’t open that photo. Try a JPG or PNG, or take a screenshot of it.</p>}
              {d.cleanFailed && d.useClean && <p className="mt-2 text-sm text-gray-600">We couldn’t find the edges, so the photo stays as it is. A plain background works best.</p>}
              {problem && <p role="alert" className="mt-2 text-sm text-red-700">{problem}</p>}
              <div className="mt-1 flex items-center justify-between min-h-[2.75rem]">
                {replacing ? (
                  <div className="flex gap-2 py-1">
                    <Chip on={false} onClick={() => choose('camera')} className="hidden [@media(pointer:coarse)]:block">Take photo</Chip>
                    <Chip on={false} onClick={() => choose('gallery')}>Choose photo</Chip>
                    {shown && <Chip on={false} onClick={() => { setReplacing(false); patch(d.id, { photo: '', clean: null, cleaning: '', newPhoto: true, cleanFailed: false }); }}>Remove</Chip>}
                  </div>
                ) : (
                  <button type="button" onClick={() => setReplacing(true)} className="h-11 text-sm font-semibold text-gray-900 underline underline-offset-4 decoration-gray-300">
                    {shown ? 'Change photo' : 'Add a photo'}
                  </button>
                )}
                {canClean && !replacing && (
                  <span className="flex items-center gap-1 text-sm text-gray-700">
                    Clean background
                    <Switch label="Clean background" on={d.useClean && !d.cleanFailed} disabled={d.cleanFailed} onChange={turnClean} />
                  </span>
                )}
              </div>
            </div>

            <Field label="What is it?">
              <ChipRow label="Kind" className="-mx-5 px-5">
                {CATEGORIES.map((c) => (
                  <Chip key={c.value} on={d.category === c.value} onClick={() => changeKind({ category: c.value, subcategory: (typesOf(c.value)[0] || '').toLowerCase() })}>
                    {c.label}
                  </Chip>
                ))}
              </ChipRow>
              <ChipRow label="Type" className="mt-2 -mx-5 px-5">
                {typesOf(d.category).map((t) => (
                  <Chip key={t} on={d.subcategory === t.toLowerCase()} onClick={() => changeKind({ subcategory: t.toLowerCase() })}>
                    {t}
                  </Chip>
                ))}
              </ChipRow>
            </Field>

            <Field label="Colour" value={d.colorName}>
              <ChipRow label="Colour" className="-mx-5 px-5 py-1">
                {colors.map((c) => {
                  const on = c.name === d.colorName;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      aria-label={c.name}
                      aria-pressed={on}
                      onClick={() => set({ colorName: c.name }, 'color')}
                      style={{ backgroundColor: c.hex }}
                      className={`w-11 h-11 rounded-full border border-black/10 flex-shrink-0 flex items-center justify-center ${on ? 'ring-2 ring-gray-900 ring-offset-2' : ''}`}
                    >
                      {on && <Check className="w-5 h-5" strokeWidth={3} style={{ color: light(c.hex) ? '#1c1917' : '#fff' }} />}
                    </button>
                  );
                })}
              </ChipRow>
            </Field>

            <Field label="Name" htmlFor="cloth-name">
              <input
                id="cloth-name"
                type="text"
                maxLength={80}
                value={d.name}
                onChange={(e) => set({ name: e.target.value }, 'name')}
                placeholder={nameFor({ ...d, name: '' })}
                enterKeyHint="done"
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                className="w-full h-12 px-4 rounded-2xl bg-gray-100 text-base text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900"
              />
            </Field>

            <div>
              <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="w-full min-h-[2.75rem] flex items-center gap-2 text-left">
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-gray-900">When you wear it</span>
                  {!more && <span className="block text-sm text-gray-600 truncate">{whenText(d)}</span>}
                </span>
                <ChevronDown className={`w-5 h-5 text-gray-500 transition-transform ${more ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              {more && (
                <div className="mt-2 space-y-3">
                  <div role="group" aria-label="Occasions" className="flex flex-wrap gap-2">
                    {OCCASIONS.map((o) => <Chip key={o.value} on={d.occasions.includes(o.value)} onClick={() => toggle('occasions', o.value)}>{o.label}</Chip>)}
                  </div>
                  <div role="group" aria-label="Seasons" className="flex flex-wrap gap-2 pt-3 border-t border-gray-100">
                    {SEASONS.map((s) => <Chip key={s.value} on={d.seasons.includes(s.value)} onClick={() => toggle('seasons', s.value)}>{s.label}</Chip>)}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}

/** How many more clothes fit in the plan. */
const spaceIn = (room) => (room ? room.limit - getClothes().length : Infinity);
const compare = ({ category, subcategory, colorName, name, occasions, seasons, photo }) => ({ category, subcategory, colorName, name, occasions, seasons, photo });
const rank = (suggested, c) => (suggested.includes(c.name) ? suggested.indexOf(c.name) : 100 + COLORS.indexOf(c));
const light = (hex) => [1, 3, 5].reduce((sum, i, k) => sum + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0) > 150;
const labels = (list, values) => list.filter((o) => values.includes(o.value)).map((o) => o.label).join(', ');
const whenText = (d) => [labels(OCCASIONS, d.occasions) || 'Casual', labels(SEASONS, d.seasons) || 'All Seasons'].join(' · ');

function PickButton({ Icon, label, className, onClick }) {
  return (
    <button type="button" onClick={onClick} className={`h-36 px-3 rounded-3xl bg-tile active:bg-gray-200 hover:bg-gray-200/70 flex-col items-center justify-center gap-3 text-gray-900 flex ${className}`}>
      <Icon className="w-8 h-8" strokeWidth={1.6} aria-hidden="true" />
      <span className="text-base font-semibold leading-tight text-center">{label}</span>
    </button>
  );
}

function Field({ label, value, htmlFor, children }) {
  const Tag = htmlFor ? 'label' : 'p';
  return (
    <div>
      <Tag htmlFor={htmlFor} className="block mb-2 text-sm font-semibold text-gray-900">
        {label}
        {value && <span className="ml-1.5 font-normal text-gray-600">{value}</span>}
      </Tag>
      {children}
    </div>
  );
}
