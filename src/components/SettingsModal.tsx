import { FormEvent, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  LogOut,
  RefreshCw,
  RotateCcw,
  Target,
  Upload,
  User,
  X,
} from 'lucide-react';
import { SCHEMA_SQL, SEED_SQL } from '../data/sqlExports';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { AppDataSnapshot, Profile, SyncMode } from '../types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  onSaveProfile: (profile: Profile) => void;
  syncMode: SyncMode;
  syncMessage: string | null;
  syncing: boolean;
  onSyncNow: () => void;
  onImportBackup: (snapshot: AppDataSnapshot) => void | Promise<void>;
  userEmail: string | null;
  onAuthChanged: () => void;
  snapshot: AppDataSnapshot;
  onResetDemoData: () => void;
}

type ModalTab = 'targets' | 'account' | 'sql';

export function SettingsModal({
  open,
  onClose,
  profile,
  onSaveProfile,
  syncMode,
  syncMessage,
  syncing,
  onSyncNow,
  onImportBackup,
  userEmail,
  onAuthChanged,
  snapshot,
  onResetDemoData,
}: SettingsModalProps) {
  const [tab, setTab] = useState<ModalTab>('targets');
  const [draft, setDraft] = useState<Profile>(profile);
  const [sqlTab, setSqlTab] = useState<'schema' | 'seed'>('schema');
  const [copied, setCopied] = useState(false);

  // Auth form state
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authStatus, setAuthStatus] = useState<{ kind: 'idle' | 'loading' | 'error' | 'ok'; text?: string }>({
    kind: 'idle',
  });
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setDraft(profile);
  }, [open, profile]);

  if (!open) return null;

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AppDataSnapshot;
      if (!parsed || !parsed.profile || !Array.isArray(parsed.foodTemplates)) {
        setImportError('Invalid backup file format.');
        return;
      }
      await onImportBackup(parsed);
    } catch {
      setImportError('Could not read backup JSON file.');
    }
  };

  const handleSaveTargets = (e: FormEvent) => {
    e.preventDefault();
    onSaveProfile(draft);
    onClose();
  };

  const handleCopySql = async () => {
    const content = sqlTab === 'schema' ? SCHEMA_SQL : SEED_SQL;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadFile = (filename: string, content: string, type = 'text/sql') => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthStatus({ kind: 'loading' });
    try {
      if (authMode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setAuthStatus({ kind: 'ok', text: 'Signed in successfully.' });
        onAuthChanged();
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setAuthStatus({
          kind: 'ok',
          text: 'Account created. Check your email if confirmation is enabled, then sign in.',
        });
        onAuthChanged();
      }
    } catch (err) {
      setAuthStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Authentication failed.',
      });
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setAuthStatus({ kind: 'idle' });
    onAuthChanged();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Goals, Account, and Supabase SQL"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#141414] border-t sm:border border-[#262626] shadow-2xl overflow-hidden pb-safe">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="h-1 w-10 rounded-full bg-[#3f3f46]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3 sm:py-4 border-b border-[#262626]">
          <h2 className="text-base font-semibold text-[#f5f5f5]">
            Goals, Account &amp; SQL
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 flex items-center justify-center rounded-full text-[#9ca3af] hover:text-[#f5f5f5] hover:bg-white/[0.06] cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-4 sm:px-6 pt-2 sm:pt-3 border-b border-[#262626] overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'targets', label: 'Daily Targets', icon: Target },
              { id: 'account', label: 'Account', icon: User },
              { id: 'sql', label: 'SQL Setup', icon: Database },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  if (id === 'targets') setDraft(profile);
                }}
                className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#a3e635] text-[#f5f5f5]'
                    : 'border-transparent text-[#9ca3af] hover:text-[#e5e5e5]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {tab === 'targets' && (
            <form onSubmit={handleSaveTargets} className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <label className="space-y-1.5">
                  <span className="text-xs text-[#9ca3af]">Start weight (kg)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={draft.start_weight_kg}
                    onChange={(e) =>
                      setDraft({ ...draft, start_weight_kg: parseFloat(e.target.value || '0') })
                    }
                    className="font-num w-full h-11 rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-sm text-[#f5f5f5] focus:border-[#a3e635] focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-[#9ca3af]">Target weight (kg)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={draft.target_weight_kg}
                    onChange={(e) =>
                      setDraft({ ...draft, target_weight_kg: parseFloat(e.target.value || '0') })
                    }
                    className="font-num w-full h-11 rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-sm text-[#f5f5f5] focus:border-[#a3e635] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1.5">
                  <span className="text-xs text-[#a3e635]">Daily kcal</span>
                  <input
                    type="number"
                    value={draft.daily_kcal_target}
                    onChange={(e) =>
                      setDraft({ ...draft, daily_kcal_target: parseInt(e.target.value || '0', 10) })
                    }
                    className="font-num w-full h-11 rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-sm text-[#f5f5f5] focus:border-[#a3e635] focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-[#38bdf8]">Protein (g)</span>
                  <input
                    type="number"
                    value={draft.daily_protein_target}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        daily_protein_target: parseInt(e.target.value || '0', 10),
                      })
                    }
                    className="font-num w-full h-11 rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-sm text-[#f5f5f5] focus:border-[#38bdf8] focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-[#fbbf24]">Carbs (g)</span>
                  <input
                    type="number"
                    value={draft.daily_carbs_target}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        daily_carbs_target: parseInt(e.target.value || '0', 10),
                      })
                    }
                    className="font-num w-full h-11 rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-sm text-[#f5f5f5] focus:border-[#fbbf24] focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-[#fb7185]">Fats (g)</span>
                  <input
                    type="number"
                    value={draft.daily_fat_target}
                    onChange={(e) =>
                      setDraft({ ...draft, daily_fat_target: parseInt(e.target.value || '0', 10) })
                    }
                    className="font-num w-full h-11 rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-sm text-[#f5f5f5] focus:border-[#fb7185] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1.5 max-w-[220px]">
                <span className="text-xs text-[#9ca3af]">Daily steps target</span>
                <input
                  type="number"
                  step="500"
                  value={draft.daily_steps_target}
                  onChange={(e) =>
                    setDraft({ ...draft, daily_steps_target: parseInt(e.target.value || '0', 10) })
                  }
                  className="font-num w-full h-11 rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-sm text-[#f5f5f5] focus:border-[#a3e635] focus:outline-none"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#262626]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadFile(
                        'cutline-backup.json',
                        JSON.stringify(snapshot, null, 2),
                        'application/json',
                      )
                    }
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#1a1a1a] border border-[#262626] text-xs font-medium text-[#e5e5e5] hover:border-[#404040] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                  {syncMode === 'supabase' && (
                    <label className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#1a1a1a] border border-[#262626] text-xs font-medium text-[#e5e5e5] hover:border-[#a3e635]/40 cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#a3e635]" />
                      <span>Import JSON</span>
                      <input
                        type="file"
                        accept="application/json,.json"
                        className="sr-only"
                        onChange={(e) => {
                          void handleImportFile(e.target.files?.[0] ?? null);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                  {syncMode === 'supabase' ? (
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => {
                        onSyncNow();
                      }}
                      className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#1a1a1a] border border-[#262626] text-xs font-medium text-[#e5e5e5] hover:border-[#a3e635]/40 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                      <span>{syncing ? 'Syncing…' : 'Sync Cloud'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onResetDemoData();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#1a1a1a] border border-[#262626] text-xs font-medium text-[#9ca3af] hover:text-[#fb7185] hover:border-[#fb7185]/40 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Demo</span>
                    </button>
                  )}
                </div>
                {importError && (
                  <p className="w-full text-xs text-[#fb7185]">{importError}</p>
                )}

                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#a3e635] text-[#0a0a0a] text-sm font-semibold hover:bg-[#bef264] transition-colors cursor-pointer"
                >
                  Save Targets
                </button>
              </div>
            </form>
          )}

          {tab === 'account' && (
            <div className="space-y-5">
              <div className="rounded-xl bg-[#0d0d0d] border border-[#262626] p-4 space-y-1">
                <p className="text-xs font-medium text-[#e5e5e5]">
                  Storage mode:{' '}
                  <span
                    className={
                      syncMode === 'supabase' ? 'text-[#a3e635]' : 'text-[#fbbf24]'
                    }
                  >
                    {syncMode === 'supabase'
                      ? 'Supabase PostgreSQL (Synced)'
                      : syncMode === 'needs_migration'
                        ? 'Supabase setup needed'
                        : 'Cached browser storage (Offline)'}
                  </span>
                </p>
                <p className="text-xs text-[#9ca3af]">
                  {syncMessage ||
                    (syncMode === 'supabase'
                      ? `Loaded ${snapshot.dailyLogs.length} daily logs, ${snapshot.mealEntries.length} meal entries, and ${snapshot.foodTemplates.filter((t) => t.is_active).length} active staples.`
                      : isSupabaseConfigured
                        ? 'Sign in with your Supabase account to sync your logs across devices.'
                        : 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env to enable cloud sync.')}
                </p>
              </div>

              {userEmail ? (
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#0d0d0d] border border-[#262626]">
                  <div className="min-w-0">
                    <p className="text-xs text-[#9ca3af]">Signed in as</p>
                    <p className="text-sm font-medium text-[#f5f5f5] mt-0.5 truncate">{userEmail}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={onSyncNow}
                      className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#1a1a1a] border border-[#262626] text-xs font-medium text-[#e5e5e5] hover:border-[#a3e635]/40 hover:text-[#a3e635] disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                      <span>{syncing ? 'Syncing…' : 'Sync Now'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#1a1a1a] border border-[#262626] text-xs font-medium text-[#e5e5e5] hover:border-[#fb7185]/40 hover:text-[#fb7185] cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              ) : isSupabaseConfigured ? (
                <form onSubmit={handleAuthSubmit} className="space-y-4">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0d0d0d] border border-[#262626] w-fit">
                    <button
                      type="button"
                      onClick={() => setAuthMode('signin')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                        authMode === 'signin'
                          ? 'bg-[#262626] text-[#f5f5f5]'
                          : 'text-[#9ca3af]'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMode('signup')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                        authMode === 'signup'
                          ? 'bg-[#262626] text-[#f5f5f5]'
                          : 'text-[#9ca3af]'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1.5">
                      <span className="text-xs text-[#9ca3af]">Email</span>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-11 rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-sm text-[#f5f5f5] focus:border-[#a3e635] focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="text-xs text-[#9ca3af]">Password</span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-11 rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-sm text-[#f5f5f5] focus:border-[#a3e635] focus:outline-none"
                      />
                    </label>
                  </div>

                  {authStatus.text && (
                    <p
                      className={`text-xs ${
                        authStatus.kind === 'error' ? 'text-[#fb7185]' : 'text-[#a3e635]'
                      }`}
                    >
                      {authStatus.text}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authStatus.kind === 'loading'}
                    className="h-10 px-5 rounded-xl bg-[#a3e635] text-[#0a0a0a] text-sm font-semibold hover:bg-[#bef264] disabled:opacity-60 cursor-pointer"
                  >
                    {authStatus.kind === 'loading'
                      ? 'Please wait…'
                      : authMode === 'signin'
                        ? 'Sign In to Supabase'
                        : 'Sign Up with Supabase'}
                  </button>
                </form>
              ) : null}
            </div>
          )}

          {tab === 'sql' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0d0d0d] border border-[#262626]">
                  <button
                    type="button"
                    onClick={() => setSqlTab('schema')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      sqlTab === 'schema'
                        ? 'bg-[#262626] text-[#f5f5f5]'
                        : 'text-[#9ca3af]'
                    }`}
                  >
                    001_initial_schema.sql
                  </button>
                  <button
                    type="button"
                    onClick={() => setSqlTab('seed')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      sqlTab === 'seed'
                        ? 'bg-[#262626] text-[#f5f5f5]'
                        : 'text-[#9ca3af]'
                    }`}
                  >
                    seed.sql
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopySql}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#a3e635] text-[#0a0a0a] text-xs font-semibold hover:bg-[#bef264] cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy SQL'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadFile(
                        sqlTab === 'schema' ? '001_initial_schema.sql' : 'seed.sql',
                        sqlTab === 'schema' ? SCHEMA_SQL : SEED_SQL,
                      )
                    }
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#1a1a1a] border border-[#262626] text-xs font-medium text-[#e5e5e5] hover:border-[#404040] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>

              <p className="text-xs text-[#9ca3af]">
                Run <span className="font-num text-[#e5e5e5]">001_initial_schema.sql</span> in your Supabase SQL Editor first, then <span className="font-num text-[#e5e5e5]">seed.sql</span> to populate the 10 staple foods. All tables enforce Row Level Security (`auth.uid()`).
              </p>

              <pre className="font-num text-[11px] leading-relaxed bg-[#0a0a0a] border border-[#262626] rounded-xl p-4 overflow-x-auto max-h-[340px] text-[#d4d4d4]">
                <code>{sqlTab === 'schema' ? SCHEMA_SQL : SEED_SQL}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
