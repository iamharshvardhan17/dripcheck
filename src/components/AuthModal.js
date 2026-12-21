'use client';

import { useState, useEffect } from 'react';
import { X, Mail, Lock, User, AlertCircle, MailCheck, ShieldAlert, Eye, EyeOff } from 'lucide-react';
import { MIN_PASSWORD, loginWithEmail, registerWithEmail, loginWithGoogle, isTempEmail, saveNewPassword, sendPasswordReset } from '@/lib/auth';
import { useDialog } from '@/lib/useDialog';

const TEXT = {
  login: { title: 'Welcome back', text: 'Sign in to see your saved wardrobe on any device.', button: 'Sign In' },
  signup: { title: 'Create your account', text: 'Your clothes are saved and ready on every device.', button: 'Create Account' },
  forgot: { title: 'Forgot your password?', text: 'Enter your email and we’ll send you a link to choose a new one.', button: 'Send link' },
  expired: { title: 'That link no longer works', text: 'Email links work once, for a short time. Enter your email and we’ll send you a new one.', button: 'Send link' },
  newpass: { title: 'Choose a new password', text: 'You’ll use it the next time you sign in.', button: 'Save password' },
};

export default function AuthModal({ isOpen, onClose, onAuthSuccess, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode); // one of the keys in TEXT
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [tempWarning, setTempWarning] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(null); // { title, text } after an email went out or a password was saved
  const box = useDialog(isOpen, onClose);

  // Reset state each time the popup opens
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError('');
      setTempWarning('');
      setSent(null);
      setPassword('');
      setLoading(false);
    }
  }, [isOpen, initialMode]);

  // Coming back from Google with the Back button can show the old page: free the buttons again
  useEffect(() => {
    const onShow = () => setLoading(false);
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  if (!isOpen) return null;

  const switchMode = (m) => {
    setMode(m);
    setError('');
    setSent(null);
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
      if (mode === 'forgot' || mode === 'expired') {
        await sendPasswordReset(email);
        setSent({ title: 'Check your email', text: `If ${email.trim()} has an account, a link to choose a new password is on its way. It can land in Spam.` });
      } else if (mode === 'newpass') {
        await saveNewPassword(password);
        setSent({ title: 'Password saved', text: 'You’re signed in.', done: true });
      } else if (mode === 'signup') {
        const user = await registerWithEmail({ name, email, password });
        if (user.needsConfirmation) {
          setSent({ title: 'Check your email', text: `We sent a confirmation link to ${user.email}. Open it, then come back and sign in. It can land in Spam.` });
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
      aria-label={TEXT[mode].title}
    >
      <div
        ref={box}
        tabIndex={-1}
        className="relative w-full sm:max-w-md outline-none bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] overflow-y-auto animate-slide-up"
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
              {TEXT[mode].title}
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              {TEXT[mode].text}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex-shrink-0 w-10 h-10 -mr-2 -mt-1 flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pb-6 space-y-4">
          {sent ? (
            <div className="text-center py-6">
              <div className="mx-auto w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                <MailCheck className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">{sent.title}</h3>
              <p className="text-sm text-gray-600 mt-2">
                {sent.text}
              </p>
              <button
                type="button"
                onClick={() => (sent.done ? onClose() : switchMode('login'))}
                className="mt-6 w-full h-12 rounded-xl text-base font-semibold text-white bg-brand-600 hover:bg-brand-700"
              >
                {sent.done ? 'Continue' : 'Go to Sign In'}
              </button>
            </div>
          ) : (
            <>
              {/* Tabs */}
              {(mode === 'login' || mode === 'signup') && <div className="grid grid-cols-2 p-1 rounded-xl bg-gray-100">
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
              </div>}

              {error && (
                <div role="alert" className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {(mode === 'login' || mode === 'signup') && <><button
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
                <span className="bg-white px-3 text-xs uppercase tracking-wider text-gray-500 font-semibold absolute">
                  or use email
                </span>
              </div></>}

              <form onSubmit={handleSubmit} className="space-y-3">
                {mode === 'signup' && (
                  <div className="relative">
                    <User className="w-4 h-4 text-gray-500 absolute left-3.5 top-4" />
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

                {mode !== 'newpass' && <div className="relative">
                  <Mail className="w-4 h-4 text-gray-500 absolute left-3.5 top-4" />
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
                </div>}
                {tempWarning && (
                  <p className="flex items-center gap-1.5 text-xs text-amber-700">
                    <ShieldAlert className="w-3.5 h-3.5" /> {tempWarning}
                  </p>
                )}

                {mode !== 'forgot' && mode !== 'expired' && <div className="relative">
                  <Lock className="w-4 h-4 text-gray-500 absolute left-3.5 top-4" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'login' ? undefined : MIN_PASSWORD}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder={mode === 'login' ? 'Password' : `Password (${MIN_PASSWORD}+ characters)`}
                    aria-label="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputCls} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1 w-10 h-10 flex items-center justify-center text-gray-500 hover:text-gray-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>}
                {mode === 'login' && (
                  <button type="button" onClick={() => switchMode('forgot')} className="block ml-auto py-2 text-sm font-semibold text-brand-700">
                    Forgot password?
                  </button>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl text-base font-semibold text-white bg-brand-600 hover:bg-brand-700 shadow-md disabled:opacity-60"
                >
                  {loading ? 'Please wait…' : TEXT[mode].button}
                </button>
              </form>

              {mode === 'signup' && (
                <p className="text-center text-xs text-gray-500">
                  By creating an account you agree to our{' '}
                  <a href="/terms" target="_blank" className="underline">Terms</a> and{' '}
                  <a href="/privacy" target="_blank" className="underline">Privacy Policy</a>.
                </p>
              )}
              {mode !== 'newpass' && <p className="text-center text-sm text-gray-600">
                {mode === 'login' ? 'New here? ' : mode === 'forgot' || mode === 'expired' ? 'Remembered it? ' : 'Already have an account? '}
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
                  className="font-semibold text-brand-600 hover:text-brand-700"
                >
                  {mode === 'login' ? 'Create an account' : 'Sign in'}
                </button>
              </p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
