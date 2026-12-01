import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  TrendingUp,
  Trash2,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  AbsentRule,
  AppLanguage,
  PayrollConfig,
  SalaryRevision,
  WeeklyOffDay,
} from '../types/payroll';
import {
  currentCycleForToday,
  formatCurrency,
  generateCycle,
  getEffectiveOtRate,
  getFixedGross,
  PAYROLL_TEMPLATES,
  round2,
  shiftMonth,
} from '../lib/payroll';
import { getWeeklyOffLabel, t } from '../lib/i18n';
import { BufferedNumberInput } from './BufferedNumberInput';

interface ConfigTabProps {
  config: PayrollConfig;
  revisions: SalaryRevision[];
  holidayCount: number;
  holidaySyncStatus: string;
  lang: AppLanguage;
  onSaveConfig: (updated: PayrollConfig, options?: { silent?: boolean }) => void;
  onScheduleSalaryChange: (revision: SalaryRevision) => void;
  onDeleteSalaryRevision: (effectiveMonthOrder: number) => void;
  onRefreshHolidays: () => void;
  onClearLocalRecords: () => void;
}

const CURRENCIES = ['৳', '$', '€', '£', '₹', 'AED', 'SAR'];

function sanitizeConfigForSave(
  draft: PayrollConfig,
  useAutoOt: boolean
): PayrollConfig {
  return {
    ...draft,
    companyName: draft.companyName.trim(),
    cycleStartDay: Math.max(1, Math.min(28, Math.round(draft.cycleStartDay || 1))),
    otDivisor: useAutoOt ? Math.max(1, draft.otDivisor || 104) : 0,
    taxPercent: Math.max(0, Math.min(60, draft.taxPercent || 0)),
    updatedAt: Date.now(),
  };
}

export const ConfigTab: React.FC<ConfigTabProps> = ({
  config,
  revisions,
  holidayCount,
  holidaySyncStatus,
  lang,
  onSaveConfig,
  onScheduleSalaryChange,
  onDeleteSalaryRevision,
  onRefreshHolidays,
  onClearLocalRecords,
}) => {
  const [form, setForm] = useState<PayrollConfig>(config);
  const [useAutoOt, setUseAutoOt] = useState(config.otDivisor > 0);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [showMore, setShowMore] = useState(false);
  const [showRaiseModal, setShowRaiseModal] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);

  // Auto-save debounce & unmount flush refs
  const onSaveConfigRef = useRef(onSaveConfig);
  onSaveConfigRef.current = onSaveConfig;
  const saveTimerRef = useRef<number | null>(null);
  const pendingDraftRef = useRef<{ draft: PayrollConfig; autoOt: boolean } | null>(null);
  const lastCommittedUpdatedAtRef = useRef<number>(config.updatedAt);

  // Raise modal state
  const currentCycle = currentCycleForToday(form.cycleStartDay);
  const nextCycle = shiftMonth(currentCycle.year, currentCycle.month1Based, 1);
  const [raiseMode, setRaiseMode] = useState<'this' | 'next' | 'custom'>('next');
  const [raiseCustomMonth, setRaiseCustomMonth] = useState(
    `${nextCycle.year}-${String(nextCycle.month1Based).padStart(2, '0')}`
  );
  const [raiseBasic, setRaiseBasic] = useState(config.basicSalary);
  const [raiseHouseRent, setRaiseHouseRent] = useState(config.houseRent);
  const [raiseMedical, setRaiseMedical] = useState(config.medicalAllowance);
  const [raiseOther, setRaiseOther] = useState(config.otherFixedAllowance);
  const [raiseNote, setRaiseNote] = useState('Annual increment');

  // Sync external config updates (e.g. cloud restore / JSON import) without clobbering active typing
  useEffect(() => {
    if (
      config.updatedAt !== lastCommittedUpdatedAtRef.current &&
      !pendingDraftRef.current
    ) {
      setForm(config);
      setUseAutoOt(config.otDivisor > 0);
      lastCommittedUpdatedAtRef.current = config.updatedAt;
    }
  }, [config]);

  const flushAutoSave = useCallback(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingDraftRef.current;
    if (!pending) return;
    pendingDraftRef.current = null;

    const sanitized = sanitizeConfigForSave(pending.draft, pending.autoOt);
    lastCommittedUpdatedAtRef.current = sanitized.updatedAt;
    onSaveConfigRef.current(sanitized, { silent: true });
    setSaveState('saved');
  }, []);

  // Flush any pending auto-save synchronously when leaving Config tab or unmounting
  useEffect(() => {
    return () => {
      flushAutoSave();
    };
  }, [flushAutoSave]);

  // Escape dismisses Raise and Clear Data modals
  useEffect(() => {
    if (!showRaiseModal && !showClearModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowRaiseModal(false);
        setShowClearModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showRaiseModal, showClearModal]);

  const updateForm = (
    updater: (prev: PayrollConfig) => PayrollConfig,
    nextAutoOtOverride?: boolean
  ) => {
    setForm((prev) => {
      const next = updater(prev);
      const effectiveAutoOt =
        typeof nextAutoOtOverride === 'boolean' ? nextAutoOtOverride : useAutoOt;
      if (typeof nextAutoOtOverride === 'boolean') {
        setUseAutoOt(nextAutoOtOverride);
      }
      pendingDraftRef.current = { draft: next, autoOt: effectiveAutoOt };
      setSaveState('saving');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        flushAutoSave();
      }, 450);
      return next;
    });
  };

  const liveFixedGross = getFixedGross(form);
  const liveEffectiveOt = getEffectiveOtRate({
    basicSalary: form.basicSalary,
    otDivisor: useAutoOt ? Math.max(1, form.otDivisor || 104) : 0,
    customOtRate: form.customOtRate,
  });

  const openRaiseModal = () => {
    setRaiseBasic(form.basicSalary);
    setRaiseHouseRent(form.houseRent);
    setRaiseMedical(form.medicalAllowance);
    setRaiseOther(form.otherFixedAllowance);
    setRaiseMode('next');
    setRaiseCustomMonth(
      `${nextCycle.year}-${String(nextCycle.month1Based).padStart(2, '0')}`
    );
    setRaiseNote('Salary raise');
    setShowRaiseModal(true);
  };

  const handleScheduleRaiseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let targetYear = nextCycle.year;
    let targetMonth = nextCycle.month1Based;
    if (raiseMode === 'this') {
      targetYear = currentCycle.year;
      targetMonth = currentCycle.month1Based;
    } else if (raiseMode === 'custom') {
      const [yStr, mStr] = raiseCustomMonth.split('-');
      targetYear = Number(yStr) || nextCycle.year;
      targetMonth = Number(mStr) || nextCycle.month1Based;
    }

    const targetCycle = generateCycle(targetYear, targetMonth, form.cycleStartDay);

    onScheduleSalaryChange({
      effectiveMonthOrder: targetCycle.monthOrder,
      effectiveLabel: targetCycle.monthTitle,
      basicSalary: round2(Math.max(0, raiseBasic)),
      houseRent: round2(Math.max(0, raiseHouseRent)),
      medicalAllowance: round2(Math.max(0, raiseMedical)),
      otherFixedAllowance: round2(Math.max(0, raiseOther)),
      otDivisor: useAutoOt ? Math.max(1, form.otDivisor || 104) : 0,
      customOtRate: round2(form.customOtRate),
      transportRate: round2(form.transportRate),
      foodRate: round2(form.foodRate),
      note: raiseNote.trim() || 'Salary updated',
      createdAt: Date.now(),
    });
    setShowRaiseModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Quiet Auto-Save Status Line */}
      <div className="flex items-center justify-between gap-4 px-1 text-xs text-slate-500 dark:text-slate-400">
        <span>{t(lang, 'autoSaveHint')}</span>
        <span
          role="status"
          aria-live="polite"
          className={`font-medium whitespace-nowrap ${
            saveState === 'saving'
              ? 'text-slate-600 dark:text-slate-300'
              : 'text-emerald-700 dark:text-emerald-400'
          }`}
        >
          {saveState === 'saving'
            ? t(lang, 'saving')
            : saveState === 'saved'
              ? t(lang, 'allChangesSaved')
              : t(lang, 'savedOffline')}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Card 1: Salary Structure & Scheduled Raises */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(lang, 'salaryStructure')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t(lang, 'salaryStructureDesc')}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput
              label={t(lang, 'company')}
              value={form.companyName}
              placeholder={t(lang, 'optional')}
              onChange={(v) => updateForm((f) => ({ ...f, companyName: v }))}
            />
            <TextInput
              label={t(lang, 'yourName')}
              value={form.employeeName}
              placeholder={t(lang, 'optional')}
              onChange={(v) => updateForm((f) => ({ ...f, employeeName: v }))}
            />
          </div>

          {/* Currency selector */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t(lang, 'currency')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CURRENCIES.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => updateForm((f) => ({ ...f, currencySymbol: sym }))}
                  className={`min-h-[40px] px-3 rounded-xl font-mono text-xs font-semibold transition-colors border ${
                    form.currencySymbol === sym
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <BufferedNumberInput
              label={`${t(lang, 'basicSalary')} (${form.currencySymbol})`}
              value={form.basicSalary}
              onChange={(v) => updateForm((f) => ({ ...f, basicSalary: v }))}
            />
            <BufferedNumberInput
              label={`${t(lang, 'houseRent')} (${form.currencySymbol})`}
              value={form.houseRent}
              onChange={(v) => updateForm((f) => ({ ...f, houseRent: v }))}
            />
            <BufferedNumberInput
              label={`${t(lang, 'medical')} (${form.currencySymbol})`}
              value={form.medicalAllowance}
              onChange={(v) => updateForm((f) => ({ ...f, medicalAllowance: v }))}
            />
            <BufferedNumberInput
              label={`${t(lang, 'other')} (${form.currencySymbol})`}
              value={form.otherFixedAllowance}
              onChange={(v) => updateForm((f) => ({ ...f, otherFixedAllowance: v }))}
            />
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t(lang, 'fixedMonthlySalary')}
            </span>
            <span className="font-mono tabular-nums text-base font-semibold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(liveFixedGross, form.currencySymbol)}
            </span>
          </div>

          {/* Schedule Salary Change / Raise */}
          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={openRaiseModal}
              className="w-full min-h-[46px] px-4 rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70 transition-colors"
            >
              <TrendingUp className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'scheduleRaise')}</span>
            </button>

            {revisions.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t(lang, 'scheduledSalaryChanges')}
                </p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                  {revisions.map((rev) => {
                    const revGross = round2(
                      rev.basicSalary +
                        rev.houseRent +
                        rev.medicalAllowance +
                        rev.otherFixedAllowance
                    );
                    return (
                      <div
                        key={rev.effectiveMonthOrder}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            From {rev.effectiveLabel}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                            {formatCurrency(revGross, form.currencySymbol)}/mo · {rev.note}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteSalaryRevision(rev.effectiveMonthOrder)}
                          aria-label={`Remove salary change for ${rev.effectiveLabel}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Card 2: Pay Cycle & Overtime */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(lang, 'payCycleAndOt')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t(lang, 'payCycleAndOtDesc')}
            </p>
          </div>

          {/* Cycle Start Day */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t(lang, 'payCycleStartDay')}
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => updateForm((f) => ({ ...f, cycleStartDay: 1 }))}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                  form.cycleStartDay === 1
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                1st–End
              </button>
              <button
                type="button"
                onClick={() => updateForm((f) => ({ ...f, cycleStartDay: 26 }))}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                  form.cycleStartDay === 26
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                26th–25th
              </button>
              <BufferedNumberInput
                ariaLabel={t(lang, 'payCycleStartDay')}
                value={form.cycleStartDay}
                min={1}
                max={28}
                integer
                onChange={(v) => updateForm((f) => ({ ...f, cycleStartDay: v }))}
                inputClassName="w-full h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-center font-mono tabular-nums text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
            </div>
          </div>

          {/* Weekly Off Day */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t(lang, 'weeklyOffDay')}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['FRIDAY', 'SATURDAY', 'SUNDAY'] as WeeklyOffDay[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => updateForm((f) => ({ ...f, weeklyOffDay: key }))}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                    form.weeklyOffDay === key
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {getWeeklyOffLabel(key, lang)}
                </button>
              ))}
            </div>
          </div>

          {/* OT Rate mode */}
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t(lang, 'overtimeRate')}
              </span>
              <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(liveEffectiveOt, form.currencySymbol)}/hr
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  updateForm(
                    (f) => ({
                      ...f,
                      otDivisor: f.otDivisor > 0 ? f.otDivisor : 104,
                    }),
                    true
                  )
                }
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                  useAutoOt
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {t(lang, 'autoOtLabel')} (÷{form.otDivisor || 104})
              </button>
              <button
                type="button"
                onClick={() => updateForm((f) => ({ ...f, otDivisor: 0 }), false)}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                  !useAutoOt
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {t(lang, 'customOtRate')}
              </button>
            </div>

            {useAutoOt ? (
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <BufferedNumberInput
                    label={t(lang, 'divisor')}
                    value={form.otDivisor || 104}
                    min={1}
                    integer
                    onChange={(v) => updateForm((f) => ({ ...f, otDivisor: v }), true)}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => updateForm((f) => ({ ...f, otDivisor: 104 }), true)}
                  className={`min-h-[44px] px-3 rounded-xl font-mono text-xs font-medium border whitespace-nowrap ${
                    form.otDivisor === 104
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ÷104 (2×)
                </button>
                <button
                  type="button"
                  onClick={() => updateForm((f) => ({ ...f, otDivisor: 208 }), true)}
                  className={`min-h-[44px] px-3 rounded-xl font-mono text-xs font-medium border whitespace-nowrap ${
                    form.otDivisor === 208
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ÷208 (1×)
                </button>
              </div>
            ) : (
              <BufferedNumberInput
                label={`${t(lang, 'hourlyOtRate')} (${form.currencySymbol}/hr)`}
                value={form.customOtRate}
                onChange={(v) => updateForm((f) => ({ ...f, customOtRate: v }), false)}
              />
            )}
          </div>

          {/* Transport & Food */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <BufferedNumberInput
              label={`${t(lang, 'transport')} (${form.currencySymbol}/${form.transportMode === 'MONTHLY' ? 'mo' : 'day'})`}
              value={form.transportRate}
              onChange={(v) => updateForm((f) => ({ ...f, transportRate: v }))}
            />
            <BufferedNumberInput
              label={`${t(lang, 'food')} (${form.currencySymbol}/${form.foodMode === 'MONTHLY' ? 'mo' : 'day'})`}
              value={form.foodRate}
              onChange={(v) => updateForm((f) => ({ ...f, foodRate: v }))}
            />
          </div>
        </section>
      </div>

      {/* Collapsible More Settings */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <button
          type="button"
          aria-expanded={showMore}
          onClick={() => setShowMore((prev) => !prev)}
          className="w-full min-h-[60px] px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t(lang, 'moreSettings')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t(lang, 'moreSettingsDesc')}
            </p>
          </div>
          {showMore ? (
            <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </button>

        {showMore && (
          <div className="px-5 sm:px-6 pb-6 pt-2 space-y-6 border-t border-slate-100 dark:border-slate-800">
            {/* Quick Templates */}
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t(lang, 'quickTemplates')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {PAYROLL_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      const next = tpl.apply(form);
                      updateForm(() => next, next.otDivisor > 0);
                    }}
                    className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {tpl.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {tpl.subtitle}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Profile extras & Allowance modes */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <TextInput
                label={t(lang, 'staffId')}
                value={form.employeeId}
                placeholder={t(lang, 'optional')}
                onChange={(v) => updateForm((f) => ({ ...f, employeeId: v }))}
              />
              <TextInput
                label={t(lang, 'roleTitle')}
                value={form.designation}
                placeholder={t(lang, 'optional')}
                onChange={(v) => updateForm((f) => ({ ...f, designation: v }))}
              />
              <BufferedNumberInput
                label={`${t(lang, 'attendanceBonus')} (${form.currencySymbol})`}
                value={form.attendanceBonus}
                onChange={(v) => updateForm((f) => ({ ...f, attendanceBonus: v }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  updateForm((f) => ({
                    ...f,
                    transportMode: f.transportMode === 'DAILY' ? 'MONTHLY' : 'DAILY',
                  }))
                }
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t(lang, 'transport')}:{' '}
                {form.transportMode === 'DAILY'
                  ? t(lang, 'perWorkingDay')
                  : t(lang, 'fixedMonthly')}
              </button>
              <button
                type="button"
                onClick={() =>
                  updateForm((f) => ({
                    ...f,
                    foodMode: f.foodMode === 'DAILY' ? 'MONTHLY' : 'DAILY',
                  }))
                }
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t(lang, 'food')}:{' '}
                {form.foodMode === 'DAILY'
                  ? t(lang, 'perWorkingDay')
                  : t(lang, 'fixedMonthly')}
              </button>
            </div>

            {/* Optional Deductions (quiet muted design) */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t(lang, 'optionalDeductions')}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    ['BASIC_CYCLE_DAYS', 'Basic ÷ Cycle'],
                    ['BASIC_30_DAYS', 'Basic ÷ 30d'],
                    ['GROSS_CYCLE_DAYS', 'Gross ÷ Cycle'],
                    ['GROSS_30_DAYS', 'Gross ÷ 30d'],
                  ] as [AbsentRule, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => updateForm((f) => ({ ...f, absentRule: key }))}
                    className={`min-h-[44px] px-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                      form.absentRule === key
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <BufferedNumberInput
                  label={`${t(lang, 'taxPf')} (%)`}
                  value={form.taxPercent}
                  max={60}
                  onChange={(v) => updateForm((f) => ({ ...f, taxPercent: v }))}
                />
                <BufferedNumberInput
                  label={`${t(lang, 'fixedDeduction')} (${form.currencySymbol})`}
                  value={form.fixedDeduction}
                  onChange={(v) => updateForm((f) => ({ ...f, fixedDeduction: v }))}
                />
              </div>
            </div>

            {/* Bangladesh Govt Holidays */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {t(lang, 'bdPublicHolidays')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {holidayCount} offline Gazette dates cached · {holidaySyncStatus}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label={t(lang, 'bdPublicHolidays')}
                  aria-checked={form.autoSyncBdHolidays}
                  onClick={() =>
                    updateForm((f) => ({ ...f, autoSyncBdHolidays: !f.autoSyncBdHolidays }))
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors ${
                    form.autoSyncBdHolidays
                      ? 'bg-emerald-600'
                      : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform mt-1 ${
                      form.autoSyncBdHolidays ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              <button
                type="button"
                onClick={onRefreshHolidays}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t(lang, 'refreshOnlineHolidays')}</span>
              </button>
            </div>

            {/* Clear local records */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {t(lang, 'resetLocalHistory')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(lang, 'resetLocalHistoryDesc')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowClearModal(true)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {t(lang, 'clearData')}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Schedule Salary Change Modal */}
      {showRaiseModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowRaiseModal(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 p-6 pb-safe shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t(lang, 'scheduleRaise')}
              </h3>
              <button
                type="button"
                onClick={() => setShowRaiseModal(false)}
                aria-label={t(lang, 'closePreview')}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleScheduleRaiseSubmit} className="space-y-4">
              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t(lang, 'effectiveFrom')}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['this', t(lang, 'thisMonth')],
                      ['next', t(lang, 'nextMonthLabel')],
                      ['custom', t(lang, 'customLabel')],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setRaiseMode(id)}
                      className={`min-h-[44px] px-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                        raiseMode === id
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {raiseMode === 'custom' && (
                  <input
                    type="month"
                    value={raiseCustomMonth}
                    onChange={(e) => setRaiseCustomMonth(e.target.value)}
                    className="mt-2 w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono text-sm text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <BufferedNumberInput
                  label={`${t(lang, 'newBasic')} (${form.currencySymbol})`}
                  value={raiseBasic}
                  onChange={setRaiseBasic}
                />
                <BufferedNumberInput
                  label={`${t(lang, 'houseRent')} (${form.currencySymbol})`}
                  value={raiseHouseRent}
                  onChange={setRaiseHouseRent}
                />
                <BufferedNumberInput
                  label={`${t(lang, 'medical')} (${form.currencySymbol})`}
                  value={raiseMedical}
                  onChange={setRaiseMedical}
                />
                <BufferedNumberInput
                  label={`${t(lang, 'other')} (${form.currencySymbol})`}
                  value={raiseOther}
                  onChange={setRaiseOther}
                />
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t(lang, 'noteOptional')}
                </span>
                <input
                  type="text"
                  value={raiseNote}
                  onChange={(e) => setRaiseNote(e.target.value)}
                  placeholder="Annual increment or promotion"
                  className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(lang, 'raiseHelperNote')}
              </p>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-2xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
              >
                {t(lang, 'saveScheduledChange')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Clear Local Records Confirmation Modal */}
      {showClearModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          onClick={() => setShowClearModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(lang, 'clearModalTitle')}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t(lang, 'clearModalBody')}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearLocalRecords();
                  setShowClearModal(false);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold"
              >
                {t(lang, 'clearRecords')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const TextInput: React.FC<{
  label: string;
  value: string;
  placeholder?: string;
  onChange: (val: string) => void;
}> = ({ label, value, placeholder, onChange }) => (
  <label className="block space-y-1">
    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
      {label}
    </span>
    <input
      type="text"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
    />
  </label>
);
