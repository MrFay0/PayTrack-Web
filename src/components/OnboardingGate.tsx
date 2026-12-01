import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, Check, ChevronRight, LogOut, Moon, Sun } from 'lucide-react';
import type {
  AppLanguage,
  CompanyProfile,
  RegistrationCompanyChoice,
  RegistrationEmployeeDetails,
  RegistrationPayload,
} from '../types/payroll';
import {
  formatCompanyRuleSummary,
  validateRegistrationStep1,
  validateRegistrationStep2,
} from '../lib/companies';
import { t } from '../lib/i18n';
import { CompanyPickerModal } from './CompanyPickerModal';
import { RegistrationProfileFields } from './RegistrationProfileFields';

interface OnboardingGateProps {
  companies: CompanyProfile[];
  initialDisplayName?: string;
  darkMode: boolean;
  lang: AppLanguage;
  onToggleLanguage: () => void;
  onToggleDarkMode: () => void;
  onComplete: (payload: RegistrationPayload) => Promise<void>;
  onSignOut: () => void;
}

export const OnboardingGate: React.FC<OnboardingGateProps> = ({
  companies,
  initialDisplayName = '',
  darkMode,
  lang,
  onToggleLanguage,
  onToggleDarkMode,
  onComplete,
  onSignOut,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [companyChoice, setCompanyChoice] =
    useState<RegistrationCompanyChoice | null>(null);
  const [employee, setEmployee] = useState<RegistrationEmployeeDetails>({
    employeeName: initialDisplayName,
    employeeId: '',
    section: '',
    designation: '',
    payGroup: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedLabel =
    companyChoice?.mode === 'listed'
      ? companyChoice.company?.name || ''
      : companyChoice?.customCompanyName || '';

  const selectedSubtitle =
    companyChoice?.mode === 'listed' && companyChoice.company
      ? formatCompanyRuleSummary(companyChoice.company, lang)
      : companyChoice?.mode === 'custom'
        ? t(lang, 'useCustomSetup')
        : '';

  const handleNextStep = () => {
    const err = validateRegistrationStep1(companyChoice);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    const step1Err = validateRegistrationStep1(companyChoice);
    if (step1Err || !companyChoice) {
      setStep(1);
      setError(step1Err || 'Please select your company.');
      return;
    }
    const step2Err = validateRegistrationStep2(employee);
    if (step2Err) {
      setError(step2Err);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onComplete({ companyChoice, employee });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save registration details.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="h-14 pt-safe px-4 sm:px-6 flex items-center justify-between max-w-5xl w-full mx-auto">
        <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
          PayTrack
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label={t(lang, 'switchLanguageLabel')}
            className="min-h-[40px] px-2.5 flex items-center justify-center rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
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
          <button
            type="button"
            onClick={onSignOut}
            aria-label={t(lang, 'signOut')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <section className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-7 sm:p-8 shadow-[0_1px_3px_rgba(15,23,42,0.05)] space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {step === 1 ? t(lang, 'onboardingStep1') : t(lang, 'onboardingStep2')}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {t(lang, 'completeRegistrationTitle')}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t(lang, 'completeRegistrationDesc')}
            </p>
          </div>

          {step === 1 ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'company')} *
                </span>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="w-full min-h-[56px] px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-3 text-left hover:border-emerald-600/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <p
                        className={`text-sm truncate ${
                          selectedLabel
                            ? 'font-semibold text-slate-900 dark:text-slate-100'
                            : 'text-slate-400'
                        }`}
                      >
                        {selectedLabel || t(lang, 'selectCompany')}
                      </p>
                      {selectedSubtitle && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate mt-0.5">
                          {selectedSubtitle}
                        </p>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              </div>

              {error && (
                <p
                  role="alert"
                  className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl px-3.5 py-2.5"
                >
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={handleNextStep}
                className="w-full min-h-[48px] px-5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.99] transition-all"
              >
                <span>{t(lang, 'nextEmployeeDetails')}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleFinish(e)} className="space-y-4">
              {/* Selected Company Summary */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {selectedLabel}
                  </p>
                  {selectedSubtitle && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                      {selectedSubtitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setError(null);
                  }}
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
                  className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl px-3.5 py-2.5"
                >
                  {error}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setError(null);
                  }}
                  className="min-h-[48px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>{t(lang, 'backStep')}</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting}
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
          )}
        </section>
      </main>

      <CompanyPickerModal
        open={pickerOpen}
        companies={companies}
        selectedCompanyId={
          companyChoice?.mode === 'listed' ? companyChoice.company?.id : undefined
        }
        initialCustomName={
          companyChoice?.mode === 'custom' ? companyChoice.customCompanyName : ''
        }
        registrationMode
        lang={lang}
        onClose={() => setPickerOpen(false)}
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
