import { FormEvent, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface AuthGateProps {
  onSignedIn: () => void;
}

export function AuthGate({ onSignedIn }: AuthGateProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<{
    kind: 'idle' | 'loading' | 'error' | 'info';
    text?: string;
  }>({ kind: 'idle' });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || password.length < 6) {
      setStatus({
        kind: 'error',
        text: 'Enter a valid email and a password of at least 6 characters.',
      });
      return;
    }

    setStatus({ kind: 'loading' });
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) throw error;
        setStatus({ kind: 'idle' });
        onSignedIn();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });
        if (error) throw error;

        if (data.session) {
          setStatus({ kind: 'idle' });
          onSignedIn();
        } else {
          setStatus({
            kind: 'info',
            text: 'Account created. Check your inbox to confirm your email, then sign in.',
          });
          setMode('signin');
        }
      }
    } catch (err) {
      setStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to authenticate. Please try again.',
      });
    }
  };

  return (
    <div className="min-h-dvh bg-[#0a0a0a] text-[#f5f5f5] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[420px] space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center h-11 w-11 rounded-2xl bg-[#a3e635]/12 border border-[#a3e635]/30 text-[#a3e635] mb-1">
            <Lock className="w-5 h-5" strokeWidth={2.2} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#f5f5f5]">Cutline</h1>
          <p className="text-sm text-[#9ca3af]">
            Sign in to access your diet checklist and progress logs.
          </p>
        </div>

        {/* Auth Card */}
        <div className="surface-card rounded-2xl p-6 sm:p-7 space-y-5">
          {!isSupabaseConfigured ? (
            <div className="space-y-2 text-center py-4">
              <p className="text-sm font-semibold text-[#f5f5f5]">
                Authentication not configured
              </p>
              <p className="text-xs text-[#9ca3af] leading-relaxed">
                Set <span className="font-num text-[#e5e5e5]">VITE_SUPABASE_URL</span> and{' '}
                <span className="font-num text-[#e5e5e5]">VITE_SUPABASE_PUBLISHABLE_KEY</span> in{' '}
                <span className="font-num text-[#e5e5e5]">.env.local</span> and restart the server to enable login.
              </p>
            </div>
          ) : (
            <>
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0d0d0d] border border-[#262626]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setStatus({ kind: 'idle' });
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-[#a3e635] text-[#0a0a0a]'
                      : 'text-[#9ca3af] hover:text-[#f5f5f5]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setStatus({ kind: 'idle' });
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-[#a3e635] text-[#0a0a0a]'
                      : 'text-[#9ca3af] hover:text-[#f5f5f5]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#9ca3af]">Email address</span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-12 rounded-xl bg-[#0d0d0d] border border-[#262626] px-3.5 text-[16px] sm:text-sm text-[#f5f5f5] placeholder:text-[#525252] focus:border-[#a3e635] focus:outline-none transition-colors"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#9ca3af]">Password</span>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full h-12 rounded-xl bg-[#0d0d0d] border border-[#262626] pl-3.5 pr-11 text-[16px] sm:text-sm text-[#f5f5f5] placeholder:text-[#525252] focus:border-[#a3e635] focus:outline-none transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center rounded-lg text-[#6b7280] hover:text-[#f5f5f5] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                {status.text && (
                  <div
                    role="alert"
                    className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                      status.kind === 'error'
                        ? 'bg-[#fb7185]/10 border-[#fb7185]/30 text-[#fda4af]'
                        : 'bg-[#a3e635]/10 border-[#a3e635]/30 text-[#d9f99d]'
                    }`}
                  >
                    {status.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={status.kind === 'loading'}
                  className="w-full h-12 rounded-xl bg-[#a3e635] text-[#0a0a0a] text-sm font-semibold hover:bg-[#bef264] active:scale-[0.985] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {status.kind === 'loading' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{mode === 'signin' ? 'Signing in…' : 'Creating account…'}</span>
                    </>
                  ) : (
                    <>
                      <span>{mode === 'signin' ? 'Sign In' : 'Create Account'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </>
          )}
        </div>

        <p className="text-center text-xs text-[#6b7280]">
          Protected by Supabase Authentication · private per-user records
        </p>
      </div>
    </div>
  );
}
