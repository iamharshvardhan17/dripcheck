'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CalendarDays, ChevronDown, CreditCard, House, Layers, LogOut, Plus, Shirt, User } from 'lucide-react';
import { openAdd } from '@/lib/addClothes';
import { getCurrentUser, initAuthListener, logoutUser } from '@/lib/auth';
import { useMyPlan } from '@/lib/billing';
import { PLAN_NAMES, openPlans } from '@/lib/plans';
import { usePath } from '@/lib/usePath';
import AuthModal from './AuthModal';

const TABS = [
  { name: 'Home', href: '/dashboard', Icon: House },
  { name: 'Wardrobe', href: '/wardrobe', Icon: Shirt },
  { name: 'Outfits', href: '/outfit', Icon: Layers },
  { name: 'What I wore', short: 'History', href: '/history', Icon: CalendarDays },
];
// What the bar at the top of a phone says; Home shows our own name
const TITLES = { '/wardrobe': 'Wardrobe', '/outfit': 'Outfits', '/history': 'What I wore' };

// Pages you open from another one, so phones need a way back
const INNER = { '/account': 'Account', '/privacy': 'Privacy', '/terms': 'Terms', '/refunds': 'Refunds' };

const Wordmark = ({ className = '' }) => (
  <span className={`font-display font-extrabold tracking-tight text-gray-900 ${className}`}>Capsul Space</span>
);

function Avatar({ user, className = '' }) {
  return (
    <span className={`rounded-full bg-gray-900 text-white flex items-center justify-center font-semibold uppercase ${className}`} aria-hidden="true">
      {user.name?.charAt(0) || 'U'}
    </span>
  );
}

export default function Navbar() {
  const path = usePath();
  const router = useRouter();
  const [user, setUser] = useState(undefined); // undefined until we have looked
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const modeRef = useRef('login');
  const [authMode, setAuthMode] = useState('login');
  modeRef.current = authMode;
  const userMenuRef = useRef(null);

  const plan = useMyPlan();

  // Sync auth state
  useEffect(() => {
    setUser(getCurrentUser());
    // Completes Google sign-in after redirect and keeps session in sync
    const stopAuth = initAuthListener();

    const handleAuthChange = (e) => {
      const now = e?.detail ?? getCurrentUser();
      setUser(now);
      // Signed in from Google's page in the phone's browser: the sign-in popup is done
      if (now && ['login', 'signup'].includes(modeRef.current)) setIsAuthModalOpen(false);
    };
    const handleOpenAuth = (e) => {
      setAuthMode(e?.detail?.mode || 'login');
      setIsAuthModalOpen(true);
    };

    window.addEventListener('capsul_auth_changed', handleAuthChange);
    window.addEventListener('capsul_open_auth', handleOpenAuth);
    return () => {
      stopAuth();
      window.removeEventListener('capsul_auth_changed', handleAuthChange);
      window.removeEventListener('capsul_open_auth', handleOpenAuth);
    };
  }, []);

  // Reserve room for the mobile bottom tab bar
  useEffect(() => {
    document.body.classList.add('has-tabbar');
    return () => document.body.classList.remove('has-tabbar');
  }, []);

  const openAuth = (mode) => {
    setAuthMode(mode);
    setIsAuthModalOpen(true);
  };

  // Close user dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // A thin line under the bar once the page is scrolled
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const look = () => setScrolled(window.scrollY > 4);
    look();
    window.addEventListener('scroll', look, { passive: true });
    return () => window.removeEventListener('scroll', look);
  }, []);

  return (
    <>
      <header className={`sticky top-0 z-40 bg-white border-b pt-[env(safe-area-inset-top,0px)] transition-colors ${scrolled ? 'border-gray-200' : 'border-transparent'}`}>
        {/* Phones: the name of the screen, like in any app */}
        <div className="md:hidden flex items-center justify-between h-14 pl-5 pr-3">
          {INNER[path] ? (
            <div className="flex items-center -ml-3">
              <button
                type="button"
                onClick={() => (window.history.length > 1 ? router.back() : router.push('/dashboard'))}
                aria-label="Back"
                className="w-12 h-12 rounded-full flex items-center justify-center text-gray-900 active:bg-gray-100"
              >
                <ArrowLeft className="w-6 h-6" />
              </button>
              <p className="font-display text-xl font-bold tracking-tight text-gray-900" aria-hidden="true">{INNER[path]}</p>
            </div>
          ) : TITLES[path] ? (
            <p className="font-display text-2xl font-extrabold tracking-tight text-gray-900" aria-hidden="true">{TITLES[path]}</p>
          ) : (
            <Link href="/dashboard" className="py-2"><Wordmark className="text-xl" /></Link>
          )}
          {INNER[path] ? null : user ? (
            <Link href="/account" aria-label="Account" className="w-12 h-12 flex items-center justify-center">
              <Avatar user={user} className="w-9 h-9 text-sm" />
            </Link>
          ) : user === null && (
            <button type="button" onClick={() => openAuth('login')} className="h-10 px-4 mr-1 rounded-full text-sm font-semibold text-white bg-gray-900">
              Sign in
            </button>
          )}
        </div>

        {/* Computers */}
        <div className="hidden md:flex items-center gap-8 h-[4.5rem] max-w-6xl mx-auto px-8">
          <Link href="/"><Wordmark className="text-xl" /></Link>
          <nav aria-label="Pages" className="flex items-center gap-1">
            {TABS.map(({ name, href }) => (
              <Link
                key={href}
                href={href}
                aria-current={path === href ? 'page' : undefined}
                className={`h-10 px-4 rounded-full inline-flex items-center text-sm font-semibold ${path === href ? 'bg-gray-100 text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}
              >
                {name}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <button type="button" onClick={() => openAdd()} className="h-10 pl-3.5 pr-4 rounded-full inline-flex items-center gap-1.5 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700">
              <Plus className="w-4 h-4" strokeWidth={2.6} aria-hidden="true" /> Add clothes
            </button>
            {user ? (
              <div className="relative" ref={userMenuRef}>
                <button type="button" onClick={() => setIsUserMenuOpen((v) => !v)} aria-expanded={isUserMenuOpen} aria-label="Your account" className="h-10 pl-1 pr-2 rounded-full inline-flex items-center gap-1 hover:bg-gray-100">
                  <Avatar user={user} className="w-8 h-8 text-xs" />
                  <ChevronDown className="w-4 h-4 text-gray-500" aria-hidden="true" />
                </button>
                {isUserMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white shadow-lift p-2 animate-pop">
                    <div className="px-3 py-2">
                      <p className="text-sm font-semibold text-gray-900 truncate">{user.name}</p>
                      <p className="text-sm text-gray-600 truncate">{user.email}</p>
                    </div>
                    <button type="button" onClick={() => { setIsUserMenuOpen(false); openPlans(); }} className={MENU_ROW}>
                      <CreditCard className="w-4 h-4" aria-hidden="true" /> My plan: {PLAN_NAMES[plan] || '...'}
                    </button>
                    <Link href="/account" onClick={() => setIsUserMenuOpen(false)} className={MENU_ROW}>
                      <User className="w-4 h-4" aria-hidden="true" /> Account
                    </Link>
                    <button type="button" onClick={() => { setIsUserMenuOpen(false); logoutUser(); }} className={MENU_ROW}>
                      <LogOut className="w-4 h-4" aria-hidden="true" /> Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : user === null && (
              <button type="button" onClick={() => openAuth('login')} className="h-10 px-4 rounded-full text-sm font-semibold text-gray-900 bg-gray-100 hover:bg-gray-200">
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={(u) => setUser(u)}
        initialMode={authMode}
      />

      {/* Phones: tabs at the bottom, with Add in the middle */}
      <nav aria-label="Tabs" className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-100 pb-[env(safe-area-inset-bottom,0px)]">
        <div className="grid grid-cols-5 h-[4.25rem]">
          {TABS.slice(0, 2).map((t) => <Tab key={t.href} {...t} active={path === t.href} />)}
          <button type="button" onClick={() => openAdd()} aria-label="Add clothes" className="flex items-center justify-center group">
            <span className="w-[3.25rem] h-[3.25rem] rounded-full bg-brand-600 text-white flex items-center justify-center group-active:scale-90 transition-transform">
              <Plus className="w-7 h-7" strokeWidth={2.2} />
            </span>
          </button>
          {TABS.slice(2).map((t) => <Tab key={t.href} {...t} active={path === t.href} />)}
        </div>
      </nav>
    </>
  );
}

const MENU_ROW = 'w-full h-11 px-3 rounded-xl inline-flex items-center gap-3 text-sm font-medium text-gray-800 hover:bg-gray-100 text-left';

function Tab({ name, short, href, Icon, active }) {
  return (
    <Link
      href={href}
      onClick={(e) => {
        if (!active) return;
        e.preventDefault(); // already here: go to the top, like in any app
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      aria-current={active ? 'page' : undefined}
      className={`flex flex-col items-center justify-center gap-1 text-xs font-medium active:scale-95 transition-transform ${active ? 'text-gray-900' : 'text-gray-500'}`}
    >
      <Icon className={`w-6 h-6 ${active ? 'fill-gray-900/10' : ''}`} strokeWidth={active ? 2.3 : 1.8} aria-hidden="true" />
      {short || name}
    </Link>
  );
}
