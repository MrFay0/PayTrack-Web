import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  CloudOff,
  Download,
  Upload,
  RefreshCw,
  LogOut,
  HardDrive,
  Smartphone,
  Share,
  Eye,
  EyeOff,
  UserCheck,
} from 'lucide-react';
import type { AppLanguage, SyncMetadata } from '../types/payroll';
import { isFirebaseConfigured } from '../lib/firebase';
import type { LocalAccount } from '../lib/localAuth';
import { getAuthProviderLabel } from '../lib/uxHelpers';
import { t } from '../lib/i18n';
import { PWAInstallButton } from './PWAInstallButton';

interface CloudTabProps {
  isOnline: boolean;
  user: User | null;
  localAccount: LocalAccount | null;
  syncing: boolean;
  syncMeta: SyncMetadata;
  statusMessage: string | null;
  payslipsCount: number;
  attendanceCount: number;
  revisionsCount: number;
  lang: AppLanguage;
  onSignInGoogle: () => void;
  onSignInApple: () => void;
  onSignInPassword: (identifier: string, password: string) => Promise<void>;
  onRegisterPassword: (
    identifier: string,
    password: string,
    registration?: import('../types/payroll').RegistrationPayload
  ) => Promise<void>;
  onSignOut: () => void;
  onSyncNow: () => void;
  onRestoreFromCloud: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

export const CloudTab: React.FC<CloudTabProps> = ({
  isOnline,
  user,
  localAccount,
  syncing,
  syncMeta,
  statusMessage,
  payslipsCount,
  attendanceCount,
  revisionsCount,
  lang,
  onSignInGoogle,
  onSignInApple,
  onSignInPassword,
  onRegisterPassword,
  onSignOut,
  onSyncNow,
  onRestoreFromCloud,
  onExportJson,
  onImportJson,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const lastSyncedLabel = syncMeta.lastSyncedAt
    ? new Date(syncMeta.lastSyncedAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : t(lang, 'notSyncedYet');

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (authMode === 'signin') {
        await onSignInPassword(identifier, password);
      } else {
        await onRegisterPassword(identifier, password);
      }
      setPassword('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to complete sign-in.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeDisplayName =
    user?.displayName ||
    (user?.email ? user.email.replace(/@paytrack\.app$/, '') : '') ||
    localAccount?.displayName ||
    'PayTrack Account';

  const providerLabel = getAuthProviderLabel(
    user?.providerData?.map((p) => p.providerId) || [],
    user?.email,
    !user && Boolean(localAccount)
  );

  const activeSubtitle = user
    ? user.email?.endsWith('@paytrack.app')
      ? `@${user.email.replace(/@paytrack\.app$/, '')} · ${providerLabel}`
      : `${user.email || 'Signed in'} · ${providerLabel}`
    : localAccount
      ? `${localAccount.email} · ${providerLabel}`
      : '';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Account & Cloud Sync Card */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(lang, 'accountAndCloudSync')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t(lang, 'accountAndCloudSyncDesc')}
            </p>
          </div>
          {isOnline ? (
            <Cloud className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <CloudOff className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </div>

        {user || localAccount ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
              <div className="flex items-center gap-3 min-w-0">
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={activeDisplayName}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-emerald-600 text-white font-semibold flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {activeDisplayName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {activeSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                aria-label={t(lang, 'signOut')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

            {user ? (
              <>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>
                    {syncing
                      ? t(lang, 'syncing')
                      : !isOnline
                        ? t(lang, 'offlineCached')
                        : syncMeta.hasPendingChanges
                          ? t(lang, 'pendingSync')
                          : t(lang, 'upToDate')}
                  </span>
                  <span>
                    {t(lang, 'lastSync')}: {lastSyncedLabel}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={syncing || !isOnline}
                    onClick={onSyncNow}
                    className="min-h-[46px] px-4 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                    <span>{t(lang, 'syncNow')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={syncing || !isOnline}
                    onClick={onRestoreFromCloud}
                    className="min-h-[46px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t(lang, 'restore')}</span>
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {t(lang, 'localAccountInfo')}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Segmented Sign In / Create Account switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setFormError(null);
                }}
                className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  authMode === 'signin'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setFormError(null);
                }}
                className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  authMode === 'signup'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Create Account
              </button>
            </div>

            {/* Username / Email + Password Form */}
            <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Username or Email
                </span>
                <input
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. fahim or you@email.com"
                  className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Password
                </span>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      authMode === 'signin' ? 'current-password' : 'new-password'
                    }
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-11 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </label>

              {formError && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl px-3 py-2">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || (isFirebaseConfigured && !isOnline)}
                className="w-full min-h-[46px] px-5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {submitting
                  ? 'Please wait...'
                  : authMode === 'signin'
                    ? 'Sign In with Password'
                    : 'Create Account'}
              </button>
            </form>

            {/* Clean divider */}
            <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span>or</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            {/* Google & Apple Login Buttons */}
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={!isOnline || !isFirebaseConfigured}
                onClick={onSignInGoogle}
                className="w-full min-h-[46px] px-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.94-2.91l-3.88-3c-1.08.72-2.45 1.16-4.06 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.99-3.09Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <button
                type="button"
                disabled={!isOnline || !isFirebaseConfigured}
                onClick={onSignInApple}
                className="w-full min-h-[46px] px-5 rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2.5 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 transition-colors"
              >
                <svg
                  className="w-4 h-4 shrink-0 fill-current"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                </svg>
                <span>Continue with Apple</span>
              </button>
            </div>

            {!isFirebaseConfigured && (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Username & password sign-in works offline on this device immediately. Connect Firebase to activate Google & Apple Sign-In and multi-device Firestore sync.
              </p>
            )}
            {isFirebaseConfigured && !isOnline && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reconnect to the internet to sign in with Cloud Sync. Your local data stays available offline.
              </p>
            )}
          </div>
        )}

        {statusMessage && (
          <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
            {statusMessage}
          </p>
        )}
      </section>

      {/* Local Offline Storage & Portable Backup */}
      <div className="space-y-6">
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t(lang, 'offlineDeviceStorage')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t(lang, 'offlineDeviceStorageDesc')}
              </p>
            </div>
            <HardDrive className="w-5 h-5 text-slate-400 shrink-0" />
          </div>

          <div className="grid grid-cols-3 gap-3 py-2 border-y border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t(lang, 'payslipsTab')}
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
                {payslipsCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t(lang, 'loggedDays')}
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
                {attendanceCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t(lang, 'raises')}
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
                {revisionsCount}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onExportJson}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'exportJson')}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'importJson')}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJson(file);
                e.target.value = '';
              }}
            />
          </div>
        </section>

        {/* Install PWA on iPhone / Android */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t(lang, 'installOnPhone')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t(lang, 'installOnPhoneDesc')}
              </p>
            </div>
            <Smartphone className="w-5 h-5 text-slate-400 shrink-0" />
          </div>

          <div className="pt-1">
            <PWAInstallButton />
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            On iPhone Safari, tap <Share className="w-3.5 h-3.5 inline text-emerald-600 mx-0.5" /> Share then <strong className="text-slate-700 dark:text-slate-200">Add to Home Screen</strong>. On Android Chrome, tap <strong className="text-slate-700 dark:text-slate-200">Install App</strong> or menu → Add to Home screen.
          </p>
        </section>

        <div className="flex items-center justify-center lg:justify-start gap-3 px-2 text-xs text-slate-500 dark:text-slate-400">
          <a
            href="./privacy.html"
            className="hover:text-emerald-600 dark:hover:text-emerald-400 underline-offset-4 hover:underline transition-colors"
          >
            {t(lang, 'privacyPolicy')}
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="./terms.html"
            className="hover:text-emerald-600 dark:hover:text-emerald-400 underline-offset-4 hover:underline transition-colors"
          >
            {t(lang, 'termsOfService')}
          </a>
        </div>
      </div>
    </div>
  );
};
