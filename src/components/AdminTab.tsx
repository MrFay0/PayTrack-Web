import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Building2,
  Check,
  Inbox,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type {
  AbsentRule,
  AllowanceMode,
  AppLanguage,
  CompanyProfile,
  CompanyRequest,
  WeeklyOffDay,
} from '../types/payroll';
import {
  formatCompanyRuleSummary,
  getAbsentRuleShortLabel,
  parsePayGroupsInput,
} from '../lib/companies';
import { getWeeklyOffLabel, t } from '../lib/i18n';
import { BufferedNumberInput } from './BufferedNumberInput';

interface AdminTabProps {
  companies: CompanyProfile[];
  requests: CompanyRequest[];
  lang: AppLanguage;
  rulesDeployNeeded?: boolean;
  onSaveCompany: (
    company: Omit<CompanyProfile, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    },
    approvingRequestId?: string
  ) => Promise<void>;
  onToggleArchiveCompany: (company: CompanyProfile) => Promise<void>;
  onDeclineRequest: (requestId: string) => Promise<void>;
}

const CURRENCIES = ['৳', '$', '€', '£', '₹', 'AED', 'SAR'];

interface CompanyDraft {
  id?: string;
  name: string;
  currencySymbol: string;
  cycleStartDay: number;
  weeklyOffDay: WeeklyOffDay;
  useAutoOt: boolean;
  otDivisor: number;
  customOtRate: number;
  absentRule: AbsentRule;
  transportMode: AllowanceMode;
  transportRate: number;
  foodMode: AllowanceMode;
  foodRate: number;
  attendanceBonus: number;
  autoSyncBdHolidays: boolean;
  payGroupsRaw: string;
  isActive: boolean;
}

function emptyDraft(): CompanyDraft {
  return {
    name: '',
    currencySymbol: '৳',
    cycleStartDay: 1,
    weeklyOffDay: 'FRIDAY',
    useAutoOt: true,
    otDivisor: 104,
    customOtRate: 0,
    absentRule: 'BASIC_CYCLE_DAYS',
    transportMode: 'DAILY',
    transportRate: 0,
    foodMode: 'DAILY',
    foodRate: 0,
    attendanceBonus: 0,
    autoSyncBdHolidays: true,
    payGroupsRaw: 'Worker, Staff, Officer',
    isActive: true,
  };
}

function draftFromCompany(company: CompanyProfile): CompanyDraft {
  return {
    id: company.id,
    name: company.name,
    currencySymbol: company.currencySymbol,
    cycleStartDay: company.cycleStartDay,
    weeklyOffDay: company.weeklyOffDay,
    useAutoOt: company.otDivisor > 0,
    otDivisor: company.otDivisor > 0 ? company.otDivisor : 104,
    customOtRate: company.customOtRate,
    absentRule: company.absentRule,
    transportMode: company.transportMode,
    transportRate: company.transportRate,
    foodMode: company.foodMode,
    foodRate: company.foodRate,
    attendanceBonus: company.attendanceBonus,
    autoSyncBdHolidays: company.autoSyncBdHolidays,
    payGroupsRaw: (company.payGroups || []).join(', '),
    isActive: company.isActive,
  };
}

export const AdminTab: React.FC<AdminTabProps> = ({
  companies,
  requests,
  lang,
  rulesDeployNeeded = false,
  onSaveCompany,
  onToggleArchiveCompany,
  onDeclineRequest,
}) => {
  const [section, setSection] = useState<'companies' | 'requests'>('companies');
  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<CompanyDraft>(emptyDraft);
  const [approvingRequestId, setApprovingRequestId] = useState<string | undefined>(
    undefined
  );
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  useEffect(() => {
    if (!editorOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditorOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorOpen]);

  const pendingRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'PENDING').length,
    [requests]
  );

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies
      .filter((c) => (q ? c.name.toLowerCase().includes(q) : true))
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [companies, search]);

  const openCreateModal = () => {
    setDraft(emptyDraft());
    setApprovingRequestId(undefined);
    setEditorError(null);
    setEditorOpen(true);
  };

  const openEditModal = (company: CompanyProfile) => {
    setDraft(draftFromCompany(company));
    setApprovingRequestId(undefined);
    setEditorError(null);
    setEditorOpen(true);
  };

  const openApproveRequestModal = (req: CompanyRequest) => {
    setDraft({
      ...emptyDraft(),
      name: req.companyName,
      cycleStartDay: req.suggestedCycleStartDay || 1,
      weeklyOffDay: req.suggestedWeeklyOffDay || 'FRIDAY',
    });
    setApprovingRequestId(req.id);
    setEditorError(null);
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = draft.name.trim();
    if (cleanedName.length < 2) {
      setEditorError(
        lang === 'bn'
          ? 'প্রতিষ্ঠানের নাম অন্তত ২ অক্ষরের হতে হবে।'
          : 'Company name must be at least 2 characters.'
      );
      return;
    }
    setEditorError(null);
    setSaving(true);
    try {
      await onSaveCompany(
        {
          id: draft.id,
          name: cleanedName,
          currencySymbol: draft.currencySymbol || '৳',
          cycleStartDay: Math.max(
            1,
            Math.min(28, Math.round(draft.cycleStartDay || 1))
          ),
          weeklyOffDay: draft.weeklyOffDay,
          otDivisor: draft.useAutoOt ? Math.max(1, draft.otDivisor || 104) : 0,
          customOtRate: draft.useAutoOt ? 0 : Math.max(0, draft.customOtRate),
          absentRule: draft.absentRule,
          transportMode: draft.transportMode,
          transportRate: Math.max(0, draft.transportRate),
          foodMode: draft.foodMode,
          foodRate: Math.max(0, draft.foodRate),
          attendanceBonus: Math.max(0, draft.attendanceBonus),
          autoSyncBdHolidays: draft.autoSyncBdHolidays,
          payGroups: parsePayGroupsInput(draft.payGroupsRaw),
          isActive: draft.isActive,
        },
        approvingRequestId
      );
      setEditorOpen(false);
    } catch (err) {
      setEditorError(
        err instanceof Error ? err.message : 'Unable to save company.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              {t(lang, 'adminTitle')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t(lang, 'adminSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[44px] px-4 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{t(lang, 'addCompany')}</span>
          </button>
        </div>

        {/* Segmented Switch: Companies vs Requests */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 max-w-sm">
          <button
            type="button"
            onClick={() => setSection('companies')}
            className={`min-h-[42px] px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              section === 'companies'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              {t(lang, 'adminCompaniesTab')} ({companies.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSection('requests')}
            className={`min-h-[42px] px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              section === 'requests'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Inbox className="w-3.5 h-3.5 shrink-0" />
            <span>
              {t(lang, 'adminRequestsTab')} ({pendingRequestsCount})
            </span>
          </button>
        </div>

        {rulesDeployNeeded && (
          <div
            role="status"
            className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed"
          >
            Cloud Firestore rules for the Company Directory are not live on your Firebase project yet. Publish the updated{' '}
            <code className="font-mono font-semibold">firestore.rules</code>{' '}
            in Firebase Console or run{' '}
            <code className="font-mono font-semibold">firebase deploy --only firestore:rules</code>{' '}
            to sync companies and requests across users.
          </div>
        )}
      </section>

      {section === 'companies' ? (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
          <div className="relative max-w-md">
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

          {filteredCompanies.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {search.trim()
                  ? t(lang, 'noCompaniesMatch')
                  : t(lang, 'noCompaniesYet')}
              </p>
              {!search.trim() && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                >
                  {t(lang, 'addCompany')}
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredCompanies.map((company) => (
                <div
                  key={company.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {company.name}
                      </h2>
                      {!company.isActive && (
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          · {t(lang, 'archivedLabel')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {formatCompanyRuleSummary(company, lang)} ·{' '}
                      {getAbsentRuleShortLabel(company.absentRule, lang)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {t(lang, 'transport')}: {company.currencySymbol}
                      {company.transportRate}/
                      {company.transportMode === 'MONTHLY' ? 'mo' : 'd'} ·{' '}
                      {t(lang, 'food')}: {company.currencySymbol}
                      {company.foodRate}/
                      {company.foodMode === 'MONTHLY' ? 'mo' : 'd'}
                      {company.attendanceBonus > 0
                        ? ` · ${t(lang, 'attendanceBonus')}: ${company.currencySymbol}${company.attendanceBonus}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(company)}
                      aria-label={`Edit ${company.name}`}
                      className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{t(lang, 'editCompany')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleArchiveCompany(company)}
                      aria-label={
                        company.isActive
                          ? `Archive ${company.name}`
                          : `Restore ${company.name}`
                      }
                      className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      {company.isActive ? (
                        <>
                          <Archive className="w-3.5 h-3.5" />
                          <span>{t(lang, 'archiveCompany')}</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{t(lang, 'restoreCompany')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {requests.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {t(lang, 'noRequestsYet')}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {req.companyName}
                      </h2>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        ·{' '}
                        {req.status === 'APPROVED'
                          ? t(lang, 'statusApproved')
                          : req.status === 'REJECTED'
                            ? t(lang, 'statusRejected')
                            : t(lang, 'statusPending')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Cycle Day {req.suggestedCycleStartDay} ·{' '}
                      {getWeeklyOffLabel(req.suggestedWeeklyOffDay, lang)}
                      {req.requestedByName ? ` · By ${req.requestedByName}` : ''}
                    </p>
                    {req.note && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {req.note}
                      </p>
                    )}
                  </div>

                  {req.status === 'PENDING' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openApproveRequestModal(req)}
                        className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t(lang, 'approveAndCreate')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeclineRequest(req.id)}
                        className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {t(lang, 'declineRequest')}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Create / Edit Company Modal */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={draft.id ? t(lang, 'editCompany') : t(lang, 'addCompany')}
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 md:p-4"
          onClick={() => setEditorOpen(false)}
        >
          <div
            className="w-full md:max-w-xl max-h-[92dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-slate-900 border-t md:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 sm:px-6 pt-4 pb-3 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 shrink-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {draft.id ? t(lang, 'editCompany') : t(lang, 'addCompany')}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label={t(lang, 'closePreview')}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSave(e)}
              className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 pb-safe space-y-5"
            >
              {/* Company Name */}
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'company')} *
                </span>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={draft.name}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, name: e.target.value }))
                  }
                  placeholder="e.g. Apex Footwear Ltd."
                  className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </label>

              {/* Currency */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'currency')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CURRENCIES.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({ ...d, currencySymbol: sym }))
                      }
                      className={`min-h-[40px] px-3 rounded-xl font-mono text-xs font-semibold border transition-colors ${
                        draft.currencySymbol === sym
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pay Cycle Start Day & Weekly Off */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'payCycleStartDay')}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({ ...d, cycleStartDay: 1 }))
                      }
                      className={`min-h-[44px] px-2 rounded-xl text-xs font-medium border whitespace-nowrap ${
                        draft.cycleStartDay === 1
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      1st–End
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({ ...d, cycleStartDay: 26 }))
                      }
                      className={`min-h-[44px] px-2 rounded-xl text-xs font-medium border whitespace-nowrap ${
                        draft.cycleStartDay === 26
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      26th–25th
                    </button>
                    <BufferedNumberInput
                      ariaLabel={t(lang, 'payCycleStartDay')}
                      value={draft.cycleStartDay}
                      min={1}
                      max={28}
                      integer
                      onChange={(v) =>
                        setDraft((d) => ({ ...d, cycleStartDay: v }))
                      }
                      inputClassName="w-full h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-center font-mono tabular-nums text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'weeklyOffDay')}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['FRIDAY', 'SATURDAY', 'SUNDAY'] as WeeklyOffDay[]).map(
                      (day) => (
                        <button
                          key={day}
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({ ...d, weeklyOffDay: day }))
                          }
                          className={`min-h-[44px] px-2 rounded-xl text-xs font-medium border whitespace-nowrap ${
                            draft.weeklyOffDay === day
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {getWeeklyOffLabel(day, lang)}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>

              {/* OT Formula */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'overtimeRate')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        useAutoOt: true,
                        otDivisor: d.otDivisor > 0 ? d.otDivisor : 104,
                      }))
                    }
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border whitespace-nowrap ${
                      draft.useAutoOt
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {t(lang, 'autoOtLabel')} (÷{draft.otDivisor || 104})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({ ...d, useAutoOt: false }))
                    }
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border whitespace-nowrap ${
                      !draft.useAutoOt
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {t(lang, 'customOtRate')}
                  </button>
                </div>

                {draft.useAutoOt ? (
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <BufferedNumberInput
                        label={t(lang, 'divisor')}
                        value={draft.otDivisor || 104}
                        min={1}
                        integer
                        onChange={(v) =>
                          setDraft((d) => ({ ...d, otDivisor: v }))
                        }
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({ ...d, otDivisor: 104 }))
                      }
                      className={`min-h-[44px] px-3 rounded-xl font-mono text-xs font-medium border whitespace-nowrap ${
                        draft.otDivisor === 104
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      ÷104 (2×)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({ ...d, otDivisor: 208 }))
                      }
                      className={`min-h-[44px] px-3 rounded-xl font-mono text-xs font-medium border whitespace-nowrap ${
                        draft.otDivisor === 208
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      ÷208 (1×)
                    </button>
                  </div>
                ) : (
                  <BufferedNumberInput
                    label={`${t(lang, 'hourlyOtRate')} (${draft.currencySymbol}/hr)`}
                    value={draft.customOtRate}
                    onChange={(v) =>
                      setDraft((d) => ({ ...d, customOtRate: v }))
                    }
                  />
                )}
              </div>

              {/* Absent Deduction Rule */}
              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t(lang, 'absentRuleLabel')}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      'BASIC_CYCLE_DAYS',
                      'BASIC_30_DAYS',
                      'GROSS_CYCLE_DAYS',
                      'GROSS_30_DAYS',
                    ] as AbsentRule[]
                  ).map((rule) => (
                    <button
                      key={rule}
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({ ...d, absentRule: rule }))
                      }
                      className={`min-h-[42px] px-2 rounded-xl text-xs font-medium border whitespace-nowrap ${
                        draft.absentRule === rule
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {getAbsentRuleShortLabel(rule, lang)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Transport, Food, Attendance Bonus */}
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="grid grid-cols-2 gap-3">
                  <BufferedNumberInput
                    label={`${t(lang, 'transport')} (${draft.currencySymbol}/${draft.transportMode === 'MONTHLY' ? 'mo' : 'day'})`}
                    value={draft.transportRate}
                    onChange={(v) =>
                      setDraft((d) => ({ ...d, transportRate: v }))
                    }
                  />
                  <BufferedNumberInput
                    label={`${t(lang, 'food')} (${draft.currencySymbol}/${draft.foodMode === 'MONTHLY' ? 'mo' : 'day'})`}
                    value={draft.foodRate}
                    onChange={(v) => setDraft((d) => ({ ...d, foodRate: v }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        transportMode:
                          d.transportMode === 'DAILY' ? 'MONTHLY' : 'DAILY',
                      }))
                    }
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {t(lang, 'transport')}:{' '}
                    {draft.transportMode === 'DAILY'
                      ? t(lang, 'perWorkingDay')
                      : t(lang, 'fixedMonthly')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        foodMode: d.foodMode === 'DAILY' ? 'MONTHLY' : 'DAILY',
                      }))
                    }
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {t(lang, 'food')}:{' '}
                    {draft.foodMode === 'DAILY'
                      ? t(lang, 'perWorkingDay')
                      : t(lang, 'fixedMonthly')}
                  </button>
                </div>

                <BufferedNumberInput
                  label={`${t(lang, 'attendanceBonus')} (${draft.currencySymbol})`}
                  value={draft.attendanceBonus}
                  onChange={(v) =>
                    setDraft((d) => ({ ...d, attendanceBonus: v }))
                  }
                />
              </div>

              {/* BD Holidays Toggle & Pay Group Presets */}
              <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {t(lang, 'bdPublicHolidays')}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {draft.autoSyncBdHolidays
                        ? t(lang, 'bdHolidaysEnabled')
                        : t(lang, 'bdHolidaysDisabled')}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label={t(lang, 'bdPublicHolidays')}
                    aria-checked={draft.autoSyncBdHolidays}
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        autoSyncBdHolidays: !d.autoSyncBdHolidays,
                      }))
                    }
                    className={`relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors ${
                      draft.autoSyncBdHolidays
                        ? 'bg-emerald-600'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform mt-1 ${
                        draft.autoSyncBdHolidays
                          ? 'translate-x-6'
                          : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t(lang, 'payGroupsHint')}
                  </span>
                  <input
                    type="text"
                    value={draft.payGroupsRaw}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, payGroupsRaw: e.target.value }))
                    }
                    placeholder={t(lang, 'payGroupsPlaceholder')}
                    className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                  />
                </label>
              </div>

              {editorError && (
                <p
                  role="alert"
                  className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl px-3.5 py-2.5"
                >
                  {editorError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[46px] px-5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                >
                  {saving ? t(lang, 'pleaseWait') : t(lang, 'saveCompany')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
