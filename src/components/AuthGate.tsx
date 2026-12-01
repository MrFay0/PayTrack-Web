import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Moon,
  Sun,
  WifiOff,
} from 'lucide-react';
import type {
  AppLanguage,
  CompanyProfile,
  RegistrationCompanyChoice,
  RegistrationEmployeeDetails,
  RegistrationPayload,
} from '../types/payroll';
import { isFirebaseConfigured } from '../lib/firebase';
import {
  formatCompanyRuleSummary,
  validateRegistrationStep1,
  validateRegistrationStep2,
} from '../lib/companies';
import { t } from '../lib/i18n';
import { PWAInstallButton } from './PWAInstallButton';
import { CompanyPickerModal } from './CompanyPickerModal';
import { RegistrationProfileFields } from './RegistrationProfileFields';

interface AuthGateProps {
  isOnline: boolean;
  darkMode: boolean;
  lang: AppLanguage;
  companies: CompanyProfile[];
  onToggleLanguage: () => void;
  onToggleDarkMode: () => void;
  onSignInGoogle: () => Promise<void>;
  onSignInApple: () => Promise<void>;
  onSignInPassword: (identifier: string, password: string) => Promise<void>;
  onRegisterPassword: (
    identifier: string,
    password: string,
    registration?: RegistrationPayload
  ) => Promise<void>;
  onResetPassword: (identifier: string) => Promise<string>;
}

const EMPTY_EMPLOYEE: RegistrationEmployeeDetails = {
  employeeName: '',
  employeeId: '',
  section: '',
  designation: '',
  payGroup: '',
};

export const AuthGate: React.FC<AuthGateProps> = ({
  isOnline,
  darkMode,
  lang,
  companies,
  onToggleLanguage,
  onToggleDarkMode,
  onSignInGoogle,
  onSignInApple,
  onSignInPassword,
  onRegisterPassword,
  onResetPassword,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [companyPickerOpen, setCompanyPickerOpen] = useState(false);
  const [companyChoice, setCompanyChoice] =
    useState<RegistrationCompanyChoice | null>(null);
  const [employee, setEmployee] =
    useState<RegistrationEmployeeDetails>(EMPTY_EMPLOYEE);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [appleSubmitting, setAppleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSentEmail, setResetSentEmail] = useState<string | null>(null);
  const anyBusy = submitting || googleSubmitting || appleSubmitting;

  useEffect(() => {
    if (authMode !== 'reset') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAuthMode('signin');
        setError(null);
        setResetSentEmail(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authMode]);

  const switchMode = (next: 'signin' | 'signup' | 'reset') => {
    setAuthMode(next);
    setSignupStep(1);
    setError(null);
    setResetSentEmail(null);
  };

  const selectedCompanyName =
    companyChoice?.mode === 'listed'
      ? companyChoice.company?.name || ''
      : companyChoice?.customCompanyName || '';

  const selectedCompanySubtitle =
    companyChoice?.mode === 'listed' && companyChoice.company
      ? formatCompanyRuleSummary(companyChoice.company, lang)
      : companyChoice?.mode === 'custom'
        ? t(lang, 'useCustomSetup')
        : '';

  const handleAdvanceSignupStep = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (identifier.trim().length < 2) {
      setError('Enter a username or email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    const companyErr = validateRegistrationStep1(companyChoice);
    if (companyErr) {
      setError(companyErr);
      return;
    }
    setSignupStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSentEmail(null);

    if (authMode === 'signup' && signupStep === 1) {
      handleAdvanceSignupStep(e);
      return;
    }

    if (authMode === 'signup') {
      const step1Err = validateRegistrationStep1(companyChoice);
      if (step1Err || !companyChoice) {
        setSignupStep(1);
        setError(step1Err || 'Please select your company to continue.');
        return;
      }
      const step2Err = validateRegistrationStep2(employee);
      if (step2Err) {
        setError(step2Err);
        return;
      }
    }

    setSubmitting(true);
    try {
      if (authMode === 'reset') {
        const sentTo = await onResetPassword(identifier);
        setResetSentEmail(sentTo);
      } else if (authMode === 'signin') {
        await onSignInPassword(identifier, password);
        setPassword('');
      } else if (companyChoice) {
        await onRegisterPassword(identifier, password, {
          companyChoice,
          employee,
        });
        setPassword('');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to complete authentication.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setError(null);
    setGoogleSubmitting(true);
    try {
      await onSignInGoogle();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google Sign-In was cancelled or failed.'
      );
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleAppleClick = async () => {
    setError(null);
    setAppleSubmitting(true);
    try {
      await onSignInApple();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Apple Sign-In was cancelled or failed.'
      );
    } finally {
      setAppleSubmitting(false);
    }
  };

  const isSignupStep2 = authMode === 'signup' && signupStep === 2;

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Minimal Top Bar */}
      <header className="h-14 pt-safe px-4 sm:px-6 flex items-center justify-between max-w-5xl w-full mx-auto">
        <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
          PayTrack
        </span>
        <div className="flex items-center gap-1.5">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label={t(lang, 'switchLanguageLabel')}
            className="min-h-[40px] px-2.5 flex items-center justify-center rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            {lang === 'en' ? 'বাং' : 'EN'}
          </button>
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={t(lang, darkMode ? 'switchToLight' : 'switchToDark')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Centered Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <section className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-7 sm:p-8 shadow-[0_1px_3px_rgba(15,23,42,0.05)] space-y-6">
          <div className="space-y-1.5">
            {authMode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="mb-2 -ml-1.5 min-h-[36px] px-1.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t(lang, 'backToSignIn')}</span>
              </button>
            )}
            {authMode === 'signup' && (
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {signupStep === 1 ? t(lang, 'step1Of2') : t(lang, 'step2Of2')}
              </p>
            )}
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
              {authMode === 'reset'
                ? t(lang, 'resetPasswordTitle')
                : authMode === 'signin'
                  ? t(lang, 'signInTitle')
                  : t(lang, 'createAccountTitle')}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {authMode === 'reset'
                ? t(lang, 'resetPasswordDesc')
                : authMode === 'signin'
                  ? t(lang, 'signInDesc')
                  : t(lang, 'createAccountDesc')}
            </p>
          </div>

          {!isOnline && (
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 rounded-xl px-3 py-2.5">
              <WifiOff className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                {isFirebaseConfigured
                  ? 'Offline — reconnect to sign in, register, or reset a password.'
                  : 'Offline — sign in or create an account stored locally on this device.'}
              </span>
            </div>
          )}

          {authMode === 'reset' ? (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'accountEmail')}
                </span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="you@example.com"
                  className="w-full h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </label>

              {error && (
                <p
                  role="alert"
                  className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl px-3.5 py-2.5 leading-relaxed"
                >
                  {error}
                </p>
              )}

              {resetSentEmail && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-900/60 rounded-xl px-3.5 py-3 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Password reset link sent to <strong className="font-semibold">{resetSentEmail}</strong>. Check your inbox and spam folder, then return to sign in.
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={anyBusy || (isFirebaseConfigured && !isOnline)}
                className="w-full min-h-[48px] px-5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50 transition-all"
              >
                {submitting
                  ? t(lang, 'sendingLink')
                  : resetSentEmail
                    ? t(lang, 'sendResetLinkAgain')
                    : t(lang, 'sendResetLink')}
              </button>
            </form>
          ) : (
            <>
              {/* Segmented Mode Switch */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={`min-h-[44px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    authMode === 'signin'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {t(lang, 'signIn')}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`min-h-[44px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    authMode === 'signup'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {t(lang, 'createAccount')}
                </button>
              </div>

              {isSignupStep2 ? (
                /* Step 2 of Create Account: Employee Details */
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                  {/* Selected Company Summary */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {selectedCompanyName}
                      </p>
                      {selectedCompanySubtitle && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                          {selectedCompanySubtitle}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCompanyPickerOpen(true)}
                      className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 py-1"
                    >
                      {t(lang, 'changeCompany')}
                    </button>
                  </div>

                  <RegistrationProfileFields
                    values={employee}
                    presetPayGroups={
                      companyChoice?.mode === 'listed'
                        ? companyChoice.company?.payGroups
                        : undefined
                    }
                    lang={lang}
                    onChange={(next) => {
                      setEmployee(next);
                      if (error) setError(null);
                    }}
                  />

                  {error && (
                    <p
                      role="alert"
                      className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl px-3.5 py-2.5 leading-relaxed"
                    >
                      {error}
                    </p>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSignupStep(1);
                        setError(null);
                      }}
                      className="min-h-[48px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <ArrowLeft className="w-4 h-4 shrink-0" />
                      <span>{t(lang, 'backStep')}</span>
                    </button>
                    <button
                      type="submit"
                      disabled={anyBusy || (isFirebaseConfigured && !isOnline)}
                      className="flex-1 min-h-[48px] px-5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50 transition-all"
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span>
                        {submitting
                          ? t(lang, 'pleaseWait')
                          : t(lang, 'completeRegistration')}
                      </span>
                    </button>
                  </div>
                </form>
              ) : (
                /* Sign In OR Step 1 of Create Account */
                <>
                  <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t(lang, 'usernameOrEmail')}
                      </span>
                      <input
                        type="text"
                        autoComplete="username"
                        required
                        value={identifier}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder={t(lang, 'usernameOrEmail')}
                        className="w-full h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                      />
                    </label>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="auth-password-input"
                          className="text-xs font-medium text-slate-600 dark:text-slate-300"
                        >
                          {t(lang, 'password')}
                        </label>
                        {authMode === 'signin' && (
                          <button
                            type="button"
                            onClick={() => switchMode('reset')}
                            className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline py-0.5"
                          >
                            {t(lang, 'forgotPassword')}
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id="auth-password-input"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={
                            authMode === 'signin'
                              ? 'current-password'
                              : 'new-password'
                          }
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="Minimum 6 characters"
                          className="w-full h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 pl-3.5 pr-12 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Mandatory Company Selector on Create Account Step 1 */}
                    {authMode === 'signup' && (
                      <div className="space-y-1.5">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          {t(lang, 'company')} *
                        </span>
                        <button
                          type="button"
                          onClick={() => setCompanyPickerOpen(true)}
                          className="w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-3 text-left hover:border-emerald-600/60 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <div className="min-w-0">
                              <p
                                className={`text-sm truncate ${
                                  selectedCompanyName
                                    ? 'font-semibold text-slate-900 dark:text-slate-100'
                                    : 'text-slate-400'
                                }`}
                              >
                                {selectedCompanyName || t(lang, 'selectCompany')}
                              </p>
                              {selectedCompanySubtitle && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate mt-0.5">
                                  {selectedCompanySubtitle}
                                </p>
                              )}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>
                      </div>
                    )}

                    {error && (
                      <p
                        role="alert"
                        className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl px-3.5 py-2.5 leading-relaxed"
                      >
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={anyBusy || (isFirebaseConfigured && !isOnline)}
                      className="w-full min-h-[48px] px-5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50 transition-all"
                    >
                      {submitting ? (
                        <span>{t(lang, 'pleaseWait')}</span>
                      ) : authMode === 'signin' ? (
                        <span>{t(lang, 'signIn')}</span>
                      ) : (
                        <>
                          <span>{t(lang, 'nextEmployeeDetails')}</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </>
                      )}
                    </button>
                  </form>

                  {/* Divider */}
                  <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                    <span>{t(lang, 'orLabel')}</span>
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  </div>

                  {/* Google & Apple Sign-In */}
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={anyBusy || !isOnline || !isFirebaseConfigured}
                      onClick={() => void handleGoogleClick()}
                      className="w-full min-h-[48px] px-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.99] disabled:opacity-50 transition-all"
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
                      <span>
                        {googleSubmitting
                          ? t(lang, 'signingIn')
                          : t(lang, 'continueWithGoogle')}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={anyBusy || !isOnline || !isFirebaseConfigured}
                      onClick={() => void handleAppleClick()}
                      className="w-full min-h-[48px] px-5 rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2.5 hover:bg-slate-800 dark:hover:bg-white active:scale-[0.99] disabled:opacity-50 transition-all"
                    >
                      <svg
                        className="w-4 h-4 shrink-0 fill-current"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                      </svg>
                      <span>
                        {appleSubmitting
                          ? t(lang, 'signingIn')
                          : t(lang, 'continueWithApple')}
                      </span>
                    </button>

                    {!isFirebaseConfigured && (
                      <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-relaxed">
                        Google & Apple Sign-In activate once Firebase is connected. Create or sign in with a username & password to enter offline right now.
                      </p>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </main>

      <footer className="pb-6 pb-safe px-4 text-center">
        <nav
          aria-label="Legal links"
          className="inline-flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400"
        >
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
        </nav>
      </footer>

      <CompanyPickerModal
        open={companyPickerOpen}
        companies={companies}
        selectedCompanyId={
          companyChoice?.mode === 'listed' ? companyChoice.company?.id : undefined
        }
        initialCustomName={
          companyChoice?.mode === 'custom' ? companyChoice.customCompanyName : ''
        }
        registrationMode
        lang={lang}
        onClose={() => setCompanyPickerOpen(false)}
        onSelectListed={(company) => {
          setCompanyChoice({ mode: 'listed', company });
          setError(null);
        }}
        onSelectCustom={(choice) => {
          setCompanyChoice(choice);
          setError(null);
        }}
      />
    </div>
  );
};
