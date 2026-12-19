'use client';

import { useState, useEffect } from 'react';
import { X, Mail, Lock, User, AlertCircle, MailCheck, ShieldAlert, Eye, EyeOff } from 'lucide-react';
import { loginWithEmail, registerWithEmail, loginWithGoogle, isTempEmail } from '@/lib/auth';

export default function AuthModal({ isOpen, onClose, onAuthSuccess, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode); // 'login' | 'signup'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [tempWarning, setTempWarning] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmSentTo, setConfirmSentTo] = useState('');

  // Reset state each time the popup opens
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError('');
      setTempWarning('');
      setConfirmSentTo('');
      setPassword('');
    }
  }, [isOpen, initialMode]);

  // Lock page scroll while open + close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const switchMode = (m) => {
    setMode(m);
    setError('');
    setConfirmSentTo('');
  };

  const handleEmailChange = (e) => {
    const val = e.target.value;
    setEmail(val);
    setError('');
    if (val.includes('@') && val.split('@')[1]?.length > 2) {
      setTempWarning(isTempEmail(val).isTemp ? 'Temporary emails are not allowed.' : '');
    } else {
      setTempWarning('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      if (mode === 'signup') {
        const user = await registerWithEmail({ name, email, password });
        if (user.needsConfirmation) {
          setConfirmSentTo(user.email);
          return;
        }
        onAuthSuccess?.(user);
        onClose();
      } else {
        const user = await loginWithEmail({ email, password });
        onAuthSuccess?.(user);
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await loginWithGoogle(); // redirects to Google
    } catch (err) {
      setError(err.message || 'Google sign-in failed.');
      setLoading(false);
    }
  };

  const inputCls =
    'w-full pl-10 pr-3 h-12 text-base rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/25 focus:border-brand-500 placeholder:text-gray-400';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'login' ? 'Sign in' : 'Create account'}
    >
      <div
        className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] overflow-y-auto animate-slide-up"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Grab handle (mobile) */}
        <div className="sm:hidden flex justify-center pt-2.5">
          <span className="w-10 h-1 rounded-full bg-gray-200" />
        </div>

        {/* Header */}
        <div className="px-6 pt-4 sm:pt-6 pb-3 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-display font-bold text-gray-900">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              {mode === 'login'
                ? 'Sign in to see your saved wardrobe on any device.'
                : 'Save your wardrobe and get outfits on every device.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex-shrink-0 w-10 h-10 -mr-2 -mt-1 flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pb-6 space-y-4">
          {confirmSentTo ? (
            <div className="text-center py-6">
              <div className="mx-auto w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                <MailCheck className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">Check your email</h3>
              <p className="text-sm text-gray-600 mt-2">
                We sent a confirmation link to <span className="font-semibold">{confirmSentTo}</span>.
                Open it, then come back and sign in.
              </p>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="mt-6 w-full h-12 rounded-xl text-base font-semibold text-white bg-brand-600 hover:bg-brand-700"
              >
                Go to Sign In
              </button>
            </div>
          ) : (
            <>
              {/* Tabs */}
              <div className="grid grid-cols-2 p-1 rounded-xl bg-gray-100">
                {[
                  ['login', 'Sign In'],
                  ['signup', 'Sign Up'],
                ].map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => switchMode(m)}
                    className={`h-10 text-sm font-semibold rounded-lg ${
                      mode === m ? 'bg-white text-brand-700 shadow-sm' : 'text-gray-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {error && (
                <div role="alert" className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full h-12 flex items-center justify-center gap-3 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 font-semibold text-base shadow-sm disabled:opacity-60"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center justify-center">
                <div className="border-t border-gray-200 w-full" />
                <span className="bg-white px-3 text-xs uppercase tracking-wider text-gray-400 font-semibold absolute">
                  or use email
                </span>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                {mode === 'signup' && (
                  <div className="relative">
                    <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-4" />
                    <input
                      type="text"
                      required
                      autoComplete="name"
                      placeholder="Full name"
                      aria-label="Full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                )}

                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-4" />
                  <input
                    type="email"
                    required
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    placeholder="Email address"
                    aria-label="Email address"
                    value={email}
                    onChange={handleEmailChange}
                    className={`${inputCls} ${tempWarning ? 'border-amber-400' : ''}`}
                  />
                </div>
                {tempWarning && (
                  <p className="flex items-center gap-1.5 text-xs text-amber-700">
                    <ShieldAlert className="w-3.5 h-3.5" /> {tempWarning}
                  </p>
                )}

                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-4" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder={mode === 'signup' ? 'Password (6+ characters)' : 'Password'}
                    aria-label="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputCls} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1 w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl text-base font-semibold text-white bg-brand-600 hover:bg-brand-700 shadow-md disabled:opacity-60"
                >
                  {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              </form>

              <p className="text-center text-sm text-gray-500">
                {mode === 'login' ? 'New here? ' : 'Already have an account? '}
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
                  className="font-semibold text-brand-600 hover:text-brand-700"
                >
                  {mode === 'login' ? 'Create an account' : 'Sign in'}
                </button>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
