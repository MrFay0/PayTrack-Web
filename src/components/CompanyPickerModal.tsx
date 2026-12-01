import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Check, PlusCircle, Search, SlidersHorizontal, X } from 'lucide-react';
import type {
  AppLanguage,
  CompanyProfile,
  RegistrationCompanyChoice,
  WeeklyOffDay,
} from '../types/payroll';
import { formatCompanyRuleSummary } from '../lib/companies';
import { getWeeklyOffLabel, t } from '../lib/i18n';

interface CompanyPickerModalProps {
  open: boolean;
  companies: CompanyProfile[];
  selectedCompanyId?: string;
  lang: AppLanguage;
  /** When true (during registration), lets user enter unlisted company name + queue Admin request inline */
  registrationMode?: boolean;
  initialCustomName?: string;
  onClose: () => void;
  onSelectListed: (company: CompanyProfile) => void;
  onSelectCustom: (choice: RegistrationCompanyChoice) => void;
  onOpenRequestModal?: () => void;
}

export const CompanyPickerModal: React.FC<CompanyPickerModalProps> = ({
  open,
  companies,
  selectedCompanyId,
  lang,
  registrationMode = false,
  initialCustomName = '',
  onClose,
  onSelectListed,
  onSelectCustom,
  onOpenRequestModal,
}) => {
  const [search, setSearch] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState(initialCustomName);
  const [suggestedCycleStartDay, setSuggestedCycleStartDay] = useState(1);
  const [suggestedWeeklyOffDay, setSuggestedWeeklyOffDay] =
    useState<WeeklyOffDay>('FRIDAY');
  const [requestNote, setRequestNote] = useState('');
  const [submitRequest, setSubmitRequest] = useState(true);
  const [customError, setCustomError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSearch('');
      setShowCustomForm(false);
      setCustomName(initialCustomName);
      setCustomError(null);
      setSubmitRequest(true);
    }
  }, [open, initialCustomName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeCompanies = useMemo(() => {
    const queryText = search.trim().toLowerCase();
    return companies
      .filter((c) => c.isActive)
      .filter((c) =>
        queryText ? c.name.toLowerCase().includes(queryText) : true
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [companies, search]);

  if (!open) return null;

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customName.trim();
    if (cleaned.length < 2) {
      setCustomError(
        lang === 'bn'
          ? 'প্রতিষ্ঠানের নাম অন্তত ২ অক্ষরের হতে হবে।'
          : 'Enter your company name (at least 2 characters).'
      );
      return;
    }
    setCustomError(null);
    onSelectCustom({
      mode: 'custom',
      customCompanyName: cleaned,
      suggestedCycleStartDay,
      suggestedWeeklyOffDay,
      requestNote: requestNote.trim(),
      submitRequest,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'selectCompany')}
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 md:p-4"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-slate-900 border-t md:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="pt-3 pb-1 md:hidden flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 sm:px-6 pt-3 pb-3 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {showCustomForm ? t(lang, 'companyNotListed') : t(lang, 'selectCompany')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'closePreview')}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {showCustomForm ? (
          <form
            onSubmit={handleCustomSubmit}
            className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 pb-safe space-y-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t(lang, 'customModeBannerNote')}
            </p>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {t(lang, 'company')} *
              </span>
              <input
                type="text"
                required
                maxLength={100}
                value={customName}
                onChange={(e) => {
                  setCustomName(e.target.value);
                  if (customError) setCustomError(null);
                }}
                placeholder={
                  lang === 'bn' ? 'যেমন: অ্যাপেক্স অ্যাপারেল লি.' : 'e.g. Apex Apparel Ltd.'
                }
                className="w-full h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'payCycle')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { day: 1, label: '1st–End' },
                    { day: 26, label: '26th–25th' },
                  ].map((opt) => (
                    <button
                      key={opt.day}
                      type="button"
                      onClick={() => setSuggestedCycleStartDay(opt.day)}
                      className={`min-h-[44px] px-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                        suggestedCycleStartDay === opt.day
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'weeklyOffDay')}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['FRIDAY', 'SATURDAY', 'SUNDAY'] as WeeklyOffDay[]).map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSuggestedWeeklyOffDay(day)}
                      className={`min-h-[44px] px-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                        suggestedWeeklyOffDay === day
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {getWeeklyOffLabel(day, lang)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {registrationMode && (
              <>
                <label className="flex items-start gap-2.5 cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={submitRequest}
                    onChange={(e) => setSubmitRequest(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {t(lang, 'requestAlsoSubmit')}
                  </span>
                </label>

                {submitRequest && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {t(lang, 'noteOptional')}
                    </span>
                    <input
                      type="text"
                      maxLength={400}
                      value={requestNote}
                      onChange={(e) => setRequestNote(e.target.value)}
                      placeholder={
                        lang === 'bn'
                          ? 'ওটি হার, টিফিন/যাতায়াত ভাতার তথ্য (ঐচ্ছিক)'
                          : 'OT formula, food or transport rules (optional)'
                      }
                      className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                    />
                  </label>
                )}
              </>
            )}

            {customError && (
              <p
                role="alert"
                className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl px-3.5 py-2.5"
              >
                {customError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t(lang, 'backStep')}
              </button>
              <button
                type="submit"
                className="min-h-[46px] px-5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
              >
                {t(lang, 'useCustomSetup')}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Search Input */}
            <div className="px-5 sm:px-6 pt-3 pb-2 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t(lang, 'searchCompanyPlaceholder')}
                  aria-label={t(lang, 'searchCompanyPlaceholder')}
                  className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </div>
            </div>

            {/* Company List */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-2">
              {activeCompanies.length === 0 ? (
                <div className="py-8 text-center space-y-1">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {search.trim()
                      ? t(lang, 'noCompaniesMatch')
                      : t(lang, 'noCompaniesYet')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t(lang, 'customModeBannerNote')}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeCompanies.map((company) => {
                    const isSelected = selectedCompanyId === company.id;
                    return (
                      <button
                        key={company.id}
                        type="button"
                        onClick={() => {
                          onSelectListed(company);
                          onClose();
                        }}
                        className="w-full min-h-[60px] py-3 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {company.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate mt-0.5">
                            {formatCompanyRuleSummary(company, lang)}
                          </p>
                        </div>
                        {isSelected && (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer: Unlisted Company Actions */}
            <div className="px-5 sm:px-6 py-4 pb-safe border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 space-y-2 shrink-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t(lang, 'companyNotListed')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {onOpenRequestModal && !registrationMode && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRequestModal();
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-700 transition-colors whitespace-nowrap"
                  >
                    <PlusCircle className="w-4 h-4 shrink-0" />
                    <span>{t(lang, 'requestMyCompany')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowCustomForm(true)}
                  className={`min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap ${
                    registrationMode || !onOpenRequestModal ? 'sm:col-span-2' : ''
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4 shrink-0" />
                  <span>
                    {registrationMode
                      ? `${t(lang, 'useCustomSetup')} / ${t(lang, 'requestMyCompany')}`
                      : t(lang, 'useCustomSetup')}
                  </span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
