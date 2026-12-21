'use client';

import { useState, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  X,
  Heart,
  Camera,
  Trash2,
  Check,
  AlertCircle,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  CATEGORIES,
  SUBCATEGORIES,
  OCCASIONS,
  SEASONS,
  COLORS,
} from '@/lib/constants';
import { requireAuth } from '@/lib/auth';
import { aiTagPhoto, aiEnabled } from '@/lib/aiClient';
import { getMyPlan } from '@/lib/billing';
import { hasFinder } from '@/lib/plans';
import { useDialog } from '@/lib/useDialog';

const MAX_SIDE = 800;

/** Makes a photo small enough to save quickly: at most 800px, as a JPG on white. */
async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * k));
    canvas.height = Math.max(1, Math.round(img.height * k));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // see-through parts would turn black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.82);
    return data.length > 650000 ? canvas.toDataURL('image/jpeg', 0.6) : data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function AddClothModal({ isOpen, onClose, onSave, editItem }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('tops');
  const [subcategory, setSubcategory] = useState('');
  const [color, setColor] = useState(COLORS[0].hex);
  const [colorName, setColorName] = useState(COLORS[0].name);
  const [selectedOccasions, setSelectedOccasions] = useState(['casual']);
  const [selectedSeasons, setSelectedSeasons] = useState(['all']);
  const [imageUrl, setImageUrl] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [errors, setErrors] = useState({});
  const [imageError, setImageError] = useState('');
  const [reading, setReading] = useState(false); // a photo is being opened

  const [aiStatus, setAiStatus] = useState('idle'); // idle | working | done | not_clothing | failed
  const [aiOn, setAiOn] = useState(false);

  useEffect(() => {
    if (isOpen) Promise.all([aiEnabled(), getMyPlan()]).then(([on, plan]) => setAiOn(on && hasFinder(plan)));
  }, [isOpen]);

  const fileInputRef = useRef(null);
  const touchedRef = useRef({}); // fields the user changed by hand; AI never overwrites these
  const changedRef = useRef(false); // a photo was added or removed
  const photoRunRef = useRef(0); // ignores a photo that finished loading after another was picked
  const tagRunRef = useRef(0); // ignores AI answers for a photo that was replaced or removed

  // Sync state when modal opens or editItem changes
  useEffect(() => {
    if (editItem) {
      setName(editItem.name || '');
      setCategory(editItem.category || 'tops');
      setSubcategory(editItem.subcategory || '');
      setColor(editItem.color || COLORS[0].hex);
      setColorName(editItem.colorName || COLORS[0].name);
      setSelectedOccasions(
        Array.isArray(editItem.occasions) && editItem.occasions.length > 0
          ? editItem.occasions
          : ['casual']
      );
      setSelectedSeasons(
        Array.isArray(editItem.seasons) && editItem.seasons.length > 0
          ? editItem.seasons
          : ['all']
      );
      setImageUrl(editItem.imageUrl || '');
      setFavorite(Boolean(editItem.favorite));
    } else {
      setName('');
      setCategory('tops');
      const defaultSubs = SUBCATEGORIES['tops'] || [];
      setSubcategory((defaultSubs[0] || '').toLowerCase());
      setColor(COLORS[0].hex);
      setColorName(COLORS[0].name);
      setSelectedOccasions(['casual']);
      setSelectedSeasons(['all']);
      setImageUrl('');
      setFavorite(false);
    }
    setErrors({});
    setImageError('');
    setAiStatus('idle');
    setReading(false);
    touchedRef.current = {};
    changedRef.current = false;
    photoRunRef.current += 1;
    tagRunRef.current += 1;
  }, [editItem, isOpen]);

  // Reads a new photo with AI and fills in the fields the user hasn't touched
  const runAutoTag = async (dataUrl) => {
    const run = ++tagRunRef.current;
    setAiStatus('working');
    const res = await aiTagPhoto(dataUrl);
    if (run !== tagRunRef.current) return;
    if (!res.ok) {
      setAiStatus(res.status === 503 ? 'idle' : 'failed'); // 503: AI not set up, stay quiet
      return;
    }
    const tags = res.data;
    if (!tags.isClothing) {
      setAiStatus('not_clothing');
      return;
    }
    const touched = touchedRef.current;
    if (!touched.name && tags.name) setName(tags.name);
    if (!touched.category) {
      setCategory(tags.category);
      setSubcategory(tags.subcategory);
    }
    if (!touched.color) {
      setColor(tags.color);
      setColorName(tags.colorName);
    }
    if (!touched.occasions) setSelectedOccasions(tags.occasions);
    if (!touched.seasons) setSelectedSeasons(tags.seasons);
    setErrors({});
    setAiStatus('done');
  };

  // Adjust subcategory when category changes
  const handleCategoryChange = (newCategory) => {
    touchedRef.current.category = true;
    setCategory(newCategory);
    const available = SUBCATEGORIES[newCategory] || [];
    setSubcategory((available[0] || '').toLowerCase());
    if (errors.category) {
      setErrors((prev) => ({ ...prev, category: undefined }));
    }
  };

  // Toggle multi-select chips
  const toggleOccasion = (value) => {
    touchedRef.current.occasions = true;
    setSelectedOccasions((prev) => {
      const exists = prev.includes(value);
      if (exists) {
        return prev.filter((item) => item !== value);
      } else {
        return [...prev, value];
      }
    });
    if (errors.occasions) {
      setErrors((prev) => ({ ...prev, occasions: undefined }));
    }
  };

  const toggleSeason = (value) => {
    touchedRef.current.seasons = true;
    setSelectedSeasons((prev) => {
      const exists = prev.includes(value);
      if (exists) {
        return prev.filter((item) => item !== value);
      } else {
        return [...prev, value];
      }
    });
    if (errors.seasons) {
      setErrors((prev) => ({ ...prev, seasons: undefined }));
    }
  };

  // Color selection
  const handleSelectColor = (selectedHex, selectedLabel) => {
    touchedRef.current.color = true;
    setColor(selectedHex);
    setColorName(selectedLabel);
    if (errors.color) {
      setErrors((prev) => ({ ...prev, color: undefined }));
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same photo can be picked again
    if (!file) return;
    const run = ++photoRunRef.current;
    setImageError('');
    setReading(true);
    try {
      const photo = await shrinkPhoto(file);
      if (run !== photoRunRef.current) return;
      changedRef.current = true;
      setImageUrl(photo);
      if (!editItem && aiOn) runAutoTag(photo);
    } catch {
      if (run === photoRunRef.current) setImageError('We couldn’t open that photo. Try a JPG or PNG, or take a screenshot of it.');
    }
    if (run === photoRunRef.current) setReading(false);
  };

  const handleRemoveImage = () => {
    tagRunRef.current += 1;
    setAiStatus('idle');
    setImageUrl('');
    setImageError('');
    changedRef.current = true;
  };

  // Closing by accident must not lose what was typed
  const handleClose = () => {
    const changed = changedRef.current || Object.keys(touchedRef.current).length > 0;
    if (changed && !window.confirm('Close without saving?')) return;
    onClose();
  };
  const boxRef = useDialog(isOpen, handleClose);

  // Validation & Save
  const handleSubmit = (e) => {
    e.preventDefault();
    if (reading) return;
    const newErrors = {};

    if (!name.trim()) {
      newErrors.name = 'Please provide an item name';
    }
    if (!category) {
      newErrors.category = 'Please choose a category';
    }
    if (!color) {
      newErrors.color = 'Please select a primary color';
    }
    if (selectedOccasions.length === 0) {
      newErrors.occasions = 'Select at least one occasion';
    }
    if (selectedSeasons.length === 0) {
      newErrors.seasons = 'Select at least one season';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    const clothData = {
      id: editItem?.id || uuidv4(),
      name: name.trim(),
      category,
      subcategory: subcategory || (SUBCATEGORIES[category]?.[0] || '').toLowerCase(),
      color,
      colorName,
      occasions: selectedOccasions,
      seasons: selectedSeasons,
      // An untouched photo isn't sent again
      imageUrl: editItem && !changedRef.current ? undefined : imageUrl,
      favorite,
      dateAdded: editItem?.dateAdded || new Date().toISOString(),
      timesWorn: editItem?.timesWorn || 0,
    };

    onSave(clothData);
    onClose();
  };

  if (!isOpen) return null;

  const currentSubcategories = SUBCATEGORIES[category] || [];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div
        ref={boxRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cloth-form-title"
        className="relative w-full max-w-xl outline-none bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl z-10 max-h-[92dvh] flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-300">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur-sm z-10">
          <div>
            <h2 id="cloth-form-title" className="text-lg font-bold text-gray-900">
              {editItem ? 'Edit clothes' : 'Add clothes'}
            </h2>
            <p className="text-xs text-gray-500">
              {editItem ? 'Change anything you like' : 'A photo and a name is enough to start'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="p-3 -mr-2 rounded-full text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {/* Image Upload / Preview */}
          <div>
            <p className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
              Item Photo
              {!editItem && aiOn && (
                <span className="ml-1.5 normal-case tracking-normal font-normal text-gray-500">
                  Add it first and AI fills in the rest
                </span>
              )}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />

            {imageUrl ? (
              <div className="relative w-full h-44 rounded-xl overflow-hidden border border-gray-200 bg-gray-50 flex items-center justify-center">
                <img
                  src={imageUrl}
                  alt="Your photo"
                  className="w-full h-full object-contain"
                />
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  className="absolute top-2.5 right-2.5 p-3 rounded-full bg-white/90 text-rose-600 hover:bg-white shadow-md transition-all hover:scale-105"
                  aria-label="Remove photo"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (requireAuth('signup')) fileInputRef.current?.click();
                }}
                className="w-full h-32 border-2 border-dashed border-gray-200 rounded-xl hover:border-brand-400 bg-gray-50/50 hover:bg-brand-50/30 flex flex-col items-center justify-center gap-2 text-gray-500 hover:text-brand-600 transition-colors"
              >
                <div className="w-9 h-9 rounded-full bg-white shadow-sm flex items-center justify-center text-brand-600">
                  {reading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                </div>
                <div className="text-center">
                  <span className="text-xs font-semibold text-brand-600 hover:underline">
                    {reading ? 'Opening your photo...' : 'Choose a photo'}
                  </span>
                  <span className="text-xs text-gray-500"> or take a photo</span>
                </div>
              </button>
            )}

            {imageError && (
              <p className="mt-1 text-xs text-rose-700 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {imageError}
              </p>
            )}

            {aiStatus !== 'idle' && (
              <p
                role="status"
                className={`mt-2 text-xs flex items-start gap-1.5 ${
                  aiStatus === 'done' ? 'text-emerald-700' : aiStatus === 'working' ? 'text-gray-600' : 'text-amber-700'
                }`}
              >
                {aiStatus === 'working' ? (
                  <Loader2 className="w-3.5 h-3.5 mt-px flex-shrink-0 animate-spin" />
                ) : aiStatus === 'done' ? (
                  <Sparkles className="w-3.5 h-3.5 mt-px flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 mt-px flex-shrink-0" />
                )}
                <span>
                  {aiStatus === 'working' && 'Reading your photo with AI to fill in the details...'}
                  {aiStatus === 'done' && 'Details filled in from your photo. Check them and change anything that looks off.'}
                  {aiStatus === 'not_clothing' && "This doesn't look like clothing, so please fill in the details yourself."}
                  {aiStatus === 'failed' && "Couldn't read the photo right now. Please fill in the details yourself."}
                </span>
              </p>
            )}
          </div>

          {/* Item Name */}
          <div>
            <label htmlFor="cloth-name" className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
              Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="cloth-name"
              type="text"
              maxLength={80}
              aria-invalid={Boolean(errors.name)}
              value={name}
              onChange={(e) => {
                touchedRef.current.name = true;
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g. Navy Oxford Cotton Shirt"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-colors ${
                errors.name ? 'border-rose-400 bg-rose-50/30' : 'border-gray-200 focus:border-transparent'
              }`}
            />
            {errors.name && (
              <p className="mt-1 text-xs text-rose-700 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {errors.name}
              </p>
            )}
          </div>

          {/* Category & Subcategory Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cloth-category" className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                Category <span className="text-rose-500">*</span>
              </label>
              <select
                id="cloth-category"
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 capitalize bg-white"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cloth-type" className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                Type
              </label>
              <select
                id="cloth-type"
                value={subcategory}
                onChange={(e) => {
                  touchedRef.current.category = true;
                  setSubcategory(e.target.value);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 capitalize bg-white"
              >
                {currentSubcategories.map((sub) => (
                  <option key={sub} value={sub.toLowerCase()}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Visual Color Picker Grid */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p className="block text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Color: <span className="text-brand-700 font-bold normal-case">{colorName}</span>
              </p>
              <span className="text-xs text-gray-500">Select one</span>
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-9 gap-2.5 p-3 rounded-xl border border-gray-100 bg-gray-50/50">
              {COLORS.map((c) => {
                const isSelected = color.toLowerCase() === c.hex.toLowerCase();
                const isLight = ['#ffffff', '#fffdd0', '#f5f5dc', '#87ceeb'].includes(
                  c.hex.toLowerCase()
                );
                return (
                  <button
                    key={c.name}
                    type="button"
                    aria-label={c.name}
                    aria-pressed={isSelected}
                    title={c.name}
                    onClick={() => handleSelectColor(c.hex, c.name)}
                    style={{ backgroundColor: c.hex }}
                    className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all ${
                      isSelected
                        ? 'ring-2 ring-brand-600 ring-offset-2 scale-110 shadow-sm'
                        : 'hover:scale-105 border-black/10'
                    }`}
                  >
                    {isSelected && (
                      <Check
                        className={`w-4 h-4 ${
                          isLight ? 'text-gray-900' : 'text-white'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            {errors.color && (
              <p className="mt-1 text-xs text-rose-700 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {errors.color}
              </p>
            )}
          </div>

          {/* Occasions Multi-Select */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p className="block text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Occasions <span className="text-rose-500">*</span>
              </p>
              <span className="text-xs text-gray-500">Select multiple</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {OCCASIONS.map((occ) => {
                const isSelected = selectedOccasions.includes(occ.value);
                return (
                  <button
                    key={occ.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleOccasion(occ.value)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm font-medium transition-all ${
                      isSelected
                        ? 'bg-brand-600 text-white shadow-sm ring-1 ring-brand-600'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    <span>{occ.label}</span>
                  </button>
                );
              })}
            </div>
            {errors.occasions && (
              <p className="mt-1 text-xs text-rose-700 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {errors.occasions}
              </p>
            )}
          </div>

          {/* Seasons Multi-Select */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p className="block text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Seasons <span className="text-rose-500">*</span>
              </p>
              <span className="text-xs text-gray-500">Select multiple</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {SEASONS.map((season) => {
                const isSelected = selectedSeasons.includes(season.value);
                return (
                  <button
                    key={season.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleSeason(season.value)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm font-medium transition-all ${
                      isSelected
                        ? 'bg-brand-600 text-white shadow-sm ring-1 ring-brand-600'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    <span>{season.label}</span>
                  </button>
                );
              })}
            </div>
            {errors.seasons && (
              <p className="mt-1 text-xs text-rose-700 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {errors.seasons}
              </p>
            )}
          </div>

          {/* Favorite Toggle */}
          <div className="flex items-center justify-between p-3.5 rounded-xl border border-gray-100 bg-gray-50/50">
            <div className="flex items-center gap-2.5">
              <div
                className={`p-2 rounded-lg ${
                  favorite ? 'bg-rose-50 text-rose-600' : 'bg-gray-100 text-gray-500'
                }`}
              >
                <Heart className={`w-4 h-4 ${favorite ? 'fill-rose-500' : ''}`} />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900">Favorite</p>
                <p className="text-[11px] text-gray-500">
                  Used more often when Pro finds outfits
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Favorite"
              aria-checked={favorite}
              onClick={() => setFavorite((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                favorite ? 'bg-brand-600' : 'bg-gray-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  favorite ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-gray-100">
            <button
              type="button"
              onClick={handleClose}
              className="px-5 py-3 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reading}
              className="px-6 py-3 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60 shadow-sm hover:shadow transition-all"
            >
              {reading ? 'Loading photo...' : editItem ? 'Save' : 'Add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
