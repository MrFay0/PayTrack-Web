import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Pencil,
  RefreshCw,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  AbsentRule,
  AppLanguage,
  CompanyProfile,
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
import {
  formatCompanyRuleSummary,
  formatCycleStartShort,
  getAbsentRuleShortLabel,
} from '../lib/companies';
import { getWeeklyOffLabel, t } from '../lib/i18n';
import { BufferedNumberInput } from './BufferedNumberInput';

interface ConfigTabProps {
  config: PayrollConfig;
  linkedCompany: CompanyProfile | null;
  revisions: SalaryRevision[];
  holidayCount: number;
  holidaySyncStatus: string;
  lang: AppLanguage;
  onSaveConfig: (updated: PayrollConfig, options?: { silent?: boolean }) => void;
  onScheduleSalaryChange: (revision: SalaryRevision) => void;
  onDeleteSalaryRevision: (effectiveMonthOrder: number) => void;
  onRefreshHolidays: () => void;
  onClearLocalRecords: () => void;
  onOpenCompanyPicker: () => void;
  onOpenRequestCompany: () => void;
}

const CURRENCIES = ['৳', '$', '€', '£', '₹', 'AED', 'SAR'];

function sanitizeConfigForSave(
  draft: PayrollConfig,
  useAutoOt: boolean
): PayrollConfig {
  return {
    ...draft,
    companyName: draft.companyName.trim(),
    employeeName: draft.employeeName.trim(),
    employeeId: draft.employeeId.trim(),
    section: draft.section.trim(),
    designation: draft.designation.trim(),
    payGroup: draft.payGroup.trim(),
    cycleStartDay: Math.max(1, Math.min(28, Math.round(draft.cycleStartDay || 1))),
    otDivisor: useAutoOt ? Math.max(1, draft.otDivisor || 104) : 0,
    attendanceBonus: Math.max(0, draft.attendanceBonus || 0),
    foodRate: Math.max(0, draft.foodRate || 0),
    transportRate: Math.max(0, draft.transportRate || 0),
    taxPercent: Math.max(0, Math.min(60, draft.taxPercent || 0)),
    fixedDeduction: Math.max(0, draft.fixedDeduction || 0),
    updatedAt: Date.now(),
  };
}

export const ConfigTab: React.FC<ConfigTabProps> = ({
  config,
  linkedCompany,
  revisions,
  holidayCount,
  holidaySyncStatus,
  lang,
  onSaveConfig,
  onScheduleSalaryChange,
  onDeleteSalaryRevision,
  onRefreshHolidays,
  onClearLocalRecords,
  onOpenCompanyPicker,
  onOpenRequestCompany,
}) => {
  const isCompanyLocked = linkedCompany !== null;

  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<PayrollConfig>(config);
  const [useAutoOt, setUseAutoOt] = useState(config.otDivisor > 0);
  const [showMore, setShowMore] = useState(false);
  const [showRaiseModal, setShowRaiseModal] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);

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

  // Keep view state synced with external config updates when not actively editing
  useEffect(() => {
    if (!isEditing) {
      setForm(config);
      setUseAutoOt(config.otDivisor > 0);
    }
  }, [config, isEditing]);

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

  const startEditing = () => {
    setForm(config);
    setUseAutoOt(config.otDivisor > 0);
    setIsEditing(true);
  };

  const handleCancelEditing = () => {
    setForm(config);
    setUseAutoOt(config.otDivisor > 0);
    setIsEditing(false);
  };

  const handleSaveChanges = () => {
    const sanitized = sanitizeConfigForSave(form, useAutoOt);
    onSaveConfig(sanitized);
    setForm(sanitized);
    setUseAutoOt(sanitized.otDivisor > 0);
    setIsEditing(false);
  };

  const updateDraft = (
    updater: (prev: PayrollConfig) => PayrollConfig,
    nextAutoOtOverride?: boolean
  ) => {
    setForm((prev) => updater(prev));
    if (typeof nextAutoOtOverride === 'boolean') {
      setUseAutoOt(nextAutoOtOverride);
    }
  };

  const displayConfig = isEditing ? form : config;
  const liveFixedGross = getFixedGross(displayConfig);
  const liveEffectiveOt = getEffectiveOtRate({
    basicSalary: displayConfig.basicSalary,
    otDivisor: isEditing
      ? useAutoOt
        ? Math.max(1, displayConfig.otDivisor || 104)
        : 0
      : displayConfig.otDivisor,
    customOtRate: displayConfig.customOtRate,
  });

  const openRaiseModal = () => {
    setRaiseBasic(displayConfig.basicSalary);
    setRaiseHouseRent(displayConfig.houseRent);
    setRaiseMedical(displayConfig.medicalAllowance);
    setRaiseOther(displayConfig.otherFixedAllowance);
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

    const targetCycle = generateCycle(
      targetYear,
      targetMonth,
      displayConfig.cycleStartDay
    );

    onScheduleSalaryChange({
      effectiveMonthOrder: targetCycle.monthOrder,
      effectiveLabel: targetCycle.monthTitle,
      basicSalary: round2(Math.max(0, raiseBasic)),
      houseRent: round2(Math.max(0, raiseHouseRent)),
      medicalAllowance: round2(Math.max(0, raiseMedical)),
      otherFixedAllowance: round2(Math.max(0, raiseOther)),
      otDivisor:
        displayConfig.otDivisor > 0 ? Math.max(1, displayConfig.otDivisor) : 0,
      customOtRate: round2(displayConfig.customOtRate),
      transportRate: round2(displayConfig.transportRate),
      foodRate: round2(displayConfig.foodRate),
      note: raiseNote.trim() || 'Salary updated',
      createdAt: Date.now(),
    });
    setShowRaiseModal(false);
  };

  const presetPayGroups = linkedCompany?.payGroups || [];

  return (
    <div className="space-y-5">
      {/* Mode & Action Header Strip */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {isEditing ? t(lang, 'editingModeHint') : t(lang, 'viewModeHint')}
        </p>

        {isEditing ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCancelEditing}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap transition-colors"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="button"
              onClick={handleSaveChanges}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-700 active:scale-[0.98] whitespace-nowrap transition-all"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'saveChanges')}</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={startEditing}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-700 active:scale-[0.98] whitespace-nowrap shrink-0 transition-all"
          >
            <Pencil className="w-3.5 h-3.5 shrink-0" />
            <span>{t(lang, 'editButton')}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Card 1: Company, Employee Profile, Salary & Personal Allowances */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(lang, 'salaryStructure')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t(lang, 'salaryStructureDesc')}
            </p>
          </div>

          {/* Company Selector Row */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t(lang, 'company')}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {linkedCompany
                      ? linkedCompany.name
                      : displayConfig.companyName || t(lang, 'customModeLabel')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenCompanyPicker}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
              >
                {t(lang, 'changeCompany')}
              </button>
            </div>
            {linkedCompany ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {formatCompanyRuleSummary(linkedCompany, lang)}
              </p>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t(lang, 'customModeLabel')}
                </span>
                <button
                  type="button"
                  onClick={onOpenRequestCompany}
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline py-0.5"
                >
                  {t(lang, 'requestMyCompany')}
                </button>
              </div>
            )}
          </div>

          {/* Employee Profile */}
          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t(lang, 'employeeProfileHeading')}
            </p>

            {isEditing ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextInput
                    label={t(lang, 'fullNameLabel')}
                    value={form.employeeName}
                    placeholder={t(lang, 'optional')}
                    onChange={(v) => updateDraft((f) => ({ ...f, employeeName: v }))}
                  />
                  <TextInput
                    label={t(lang, 'employeeIdLabel')}
                    value={form.employeeId}
                    placeholder="e.g. EMP-1042"
                    mono
                    onChange={(v) => updateDraft((f) => ({ ...f, employeeId: v }))}
                  />
                  <TextInput
                    label={t(lang, 'sectionLabel')}
                    value={form.section}
                    placeholder={lang === 'bn' ? 'যেমন: সুইং লাইন ৪' : 'e.g. Sewing Line 4'}
                    onChange={(v) => updateDraft((f) => ({ ...f, section: v }))}
                  />
                  <TextInput
                    label={t(lang, 'designationLabel')}
                    value={form.designation}
                    placeholder={
                      lang === 'bn' ? 'যেমন: সিনিয়র অপারেটর' : 'e.g. Senior Operator'
                    }
                    onChange={(v) => updateDraft((f) => ({ ...f, designation: v }))}
                  />
                </div>

                {/* Pay Group with quick company presets */}
                <div className="space-y-1.5">
                  <TextInput
                    label={t(lang, 'payGroupLabel')}
                    value={form.payGroup}
                    placeholder={
                      lang === 'bn' ? 'যেমন: ওয়ার্কার, স্টাফ' : 'e.g. Worker, Staff, Officer'
                    }
                    onChange={(v) => updateDraft((f) => ({ ...f, payGroup: v }))}
                  />
                  {presetPayGroups.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {presetPayGroups.map((grp) => (
                        <button
                          key={grp}
                          type="button"
                          onClick={() => updateDraft((f) => ({ ...f, payGroup: grp }))}
                          className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                            form.payGroup.trim() === grp
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {grp}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                <PolicyRow
                  label={t(lang, 'fullNameLabel')}
                  value={displayConfig.employeeName || '—'}
                  mono={false}
                />
                <PolicyRow
                  label={t(lang, 'employeeIdLabel')}
                  value={displayConfig.employeeId || '—'}
                />
                <PolicyRow
                  label={t(lang, 'sectionLabel')}
                  value={displayConfig.section || '—'}
                  mono={false}
                />
                <PolicyRow
                  label={t(lang, 'designationLabel')}
                  value={displayConfig.designation || '—'}
                  mono={false}
                />
                <PolicyRow
                  label={t(lang, 'payGroupLabel')}
                  value={displayConfig.payGroup || '—'}
                  mono={false}
                />
              </div>
            )}
          </div>

          {/* Currency selector (editable ONLY in Custom Mode while editing) */}
          {!isCompanyLocked && isEditing && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t(lang, 'currency')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CURRENCIES.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => updateDraft((f) => ({ ...f, currencySymbol: sym }))}
                    className={`min-h-[44px] px-3 rounded-xl font-mono text-xs font-semibold transition-colors border ${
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
          )}

          {/* Fixed Monthly Salary Breakdown */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t(lang, 'fixedMonthlySalary')}
            </p>

            {isEditing ? (
              <div className="grid grid-cols-2 gap-3">
                <BufferedNumberInput
                  label={`${t(lang, 'basicSalary')} (${form.currencySymbol})`}
                  value={form.basicSalary}
                  onChange={(v) => updateDraft((f) => ({ ...f, basicSalary: v }))}
                />
                <BufferedNumberInput
                  label={`${t(lang, 'houseRent')} (${form.currencySymbol})`}
                  value={form.houseRent}
                  onChange={(v) => updateDraft((f) => ({ ...f, houseRent: v }))}
                />
                <BufferedNumberInput
                  label={`${t(lang, 'medical')} (${form.currencySymbol})`}
                  value={form.medicalAllowance}
                  onChange={(v) => updateDraft((f) => ({ ...f, medicalAllowance: v }))}
                />
                <BufferedNumberInput
                  label={`${t(lang, 'other')} (${form.currencySymbol})`}
                  value={form.otherFixedAllowance}
                  onChange={(v) =>
                    updateDraft((f) => ({ ...f, otherFixedAllowance: v }))
                  }
                />
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                <PolicyRow
                  label={t(lang, 'basicSalary')}
                  value={formatCurrency(
                    displayConfig.basicSalary,
                    displayConfig.currencySymbol
                  )}
                />
                <PolicyRow
                  label={t(lang, 'houseRent')}
                  value={formatCurrency(
                    displayConfig.houseRent,
                    displayConfig.currencySymbol
                  )}
                />
                <PolicyRow
                  label={t(lang, 'medical')}
                  value={formatCurrency(
                    displayConfig.medicalAllowance,
                    displayConfig.currencySymbol
                  )}
                />
                <PolicyRow
                  label={t(lang, 'other')}
                  value={formatCurrency(
                    displayConfig.otherFixedAllowance,
                    displayConfig.currencySymbol
                  )}
                />
              </div>
            )}

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 px-4 py-3 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {t(lang, 'fixedMonthlySalary')}
              </span>
              <span className="font-mono tabular-nums text-base font-semibold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(liveFixedGross, displayConfig.currencySymbol)}
              </span>
            </div>
          </div>

          {/* Personal Allowances (Employee-Managed: Attendance Bonus + Food/Breakfast) */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t(lang, 'personalAllowancesHeading')}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                {t(lang, 'userManagedAllowanceHint')}
              </p>
            </div>

            {isEditing ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <BufferedNumberInput
                    label={`${t(lang, 'attendanceBonus')} (${form.currencySymbol})`}
                    value={form.attendanceBonus}
                    onChange={(v) =>
                      updateDraft((f) => ({ ...f, attendanceBonus: v }))
                    }
                  />
                  <BufferedNumberInput
                    label={`${t(lang, 'foodBreakfastLabel')} (${form.currencySymbol}/${
                      form.foodMode === 'MONTHLY' ? 'mo' : 'day'
                    })`}
                    value={form.foodRate}
                    onChange={(v) => updateDraft((f) => ({ ...f, foodRate: v }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t(lang, 'foodBreakfastLabel')}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => updateDraft((f) => ({ ...f, foodMode: 'DAILY' }))}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                        form.foodMode === 'DAILY'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {t(lang, 'perWorkingDay')}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDraft((f) => ({ ...f, foodMode: 'MONTHLY' }))}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                        form.foodMode === 'MONTHLY'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {t(lang, 'fixedMonthly')}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                <PolicyRow
                  label={t(lang, 'attendanceBonus')}
                  value={
                    displayConfig.attendanceBonus > 0
                      ? formatCurrency(
                          displayConfig.attendanceBonus,
                          displayConfig.currencySymbol
                        )
                      : '—'
                  }
                />
                <PolicyRow
                  label={t(lang, 'foodBreakfastLabel')}
                  value={
                    displayConfig.foodRate > 0
                      ? `${formatCurrency(
                          displayConfig.foodRate,
                          displayConfig.currencySymbol
                        )} · ${
                          displayConfig.foodMode === 'MONTHLY'
                            ? t(lang, 'fixedMonthly')
                            : t(lang, 'perWorkingDay')
                        }`
                      : '—'
                  }
                />
              </div>
            )}
          </div>

          {/* Bottom Save / Cancel Row while Editing (easy reach on mobile) */}
          {isEditing && (
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleCancelEditing}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="button"
                onClick={handleSaveChanges}
                className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-700 active:scale-[0.98] whitespace-nowrap transition-all"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'saveChanges')}</span>
              </button>
            </div>
          )}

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
                            {formatCurrency(revGross, displayConfig.currencySymbol)}/mo ·{' '}
                            {rev.note}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onDeleteSalaryRevision(rev.effectiveMonthOrder)
                          }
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

        {/* Card 2: Locked Company Payroll Rules OR Custom Mode Pay Cycle & Overtime */}
        {isCompanyLocked && linkedCompany ? (
          <section
            aria-label={t(lang, 'companyPayrollRules')}
            className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {t(lang, 'companyPayrollRules')}
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {t(lang, 'companyRulesLockedNote')}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800 text-sm">
              <PolicyRow
                label={t(lang, 'payCycle')}
                value={formatCycleStartShort(linkedCompany.cycleStartDay, lang)}
              />
              <PolicyRow
                label={t(lang, 'weeklyOffDay')}
                value={getWeeklyOffLabel(linkedCompany.weeklyOffDay, lang)}
              />
              <PolicyRow
                label={t(lang, 'overtimeRate')}
                value={
                  linkedCompany.otDivisor > 0
                    ? `Basic ÷ ${linkedCompany.otDivisor} (${formatCurrency(
                        liveEffectiveOt,
                        linkedCompany.currencySymbol
                      )}/hr)`
                    : `${formatCurrency(
                        linkedCompany.customOtRate,
                        linkedCompany.currencySymbol
                      )}/hr`
                }
                accent
              />
              <PolicyRow
                label={t(lang, 'absentRuleLabel')}
                value={getAbsentRuleShortLabel(linkedCompany.absentRule, lang)}
              />
              <PolicyRow
                label={t(lang, 'currency')}
                value={linkedCompany.currencySymbol}
              />
              <PolicyRow
                label={t(lang, 'transport')}
                value={
                  linkedCompany.transportRate > 0
                    ? `${formatCurrency(
                        linkedCompany.transportRate,
                        linkedCompany.currencySymbol
                      )} · ${
                        linkedCompany.transportMode === 'MONTHLY'
                          ? t(lang, 'fixedMonthly')
                          : t(lang, 'perWorkingDay')
                      }`
                    : '—'
                }
              />
              <PolicyRow
                label={t(lang, 'bdPublicHolidays')}
                value={
                  linkedCompany.autoSyncBdHolidays
                    ? t(lang, 'bdHolidaysEnabled')
                    : t(lang, 'bdHolidaysDisabled')
                }
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {linkedCompany.name}
              </span>
              <button
                type="button"
                onClick={onOpenCompanyPicker}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {t(lang, 'changeCompany')}
              </button>
            </div>
          </section>
        ) : (
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t(lang, 'payCycleAndOt')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t(lang, 'customModeBannerNote')}
              </p>
            </div>

            {/* Quiet Custom Mode Banner */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {t(lang, 'customModeBannerTitle')}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenCompanyPicker}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline py-1"
                >
                  {t(lang, 'selectCompany')}
                </button>
                <span
                  className="text-slate-300 dark:text-slate-600"
                  aria-hidden="true"
                >
                  ·
                </span>
                <button
                  type="button"
                  onClick={onOpenRequestCompany}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline py-1"
                >
                  {t(lang, 'requestMyCompany')}
                </button>
              </div>
            </div>

            {isEditing ? (
              <>
                {/* Cycle Start Day */}
                <div className="space-y-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t(lang, 'payCycleStartDay')}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => updateDraft((f) => ({ ...f, cycleStartDay: 1 }))}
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
                      onClick={() => updateDraft((f) => ({ ...f, cycleStartDay: 26 }))}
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
                      onChange={(v) => updateDraft((f) => ({ ...f, cycleStartDay: v }))}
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
                    {(['FRIDAY', 'SATURDAY', 'SUNDAY'] as WeeklyOffDay[]).map(
                      (key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            updateDraft((f) => ({ ...f, weeklyOffDay: key }))
                          }
                          className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                            form.weeklyOffDay === key
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {getWeeklyOffLabel(key, lang)}
                        </button>
                      )
                    )}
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
                        updateDraft(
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
                      onClick={() => updateDraft((f) => ({ ...f, otDivisor: 0 }), false)}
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
                          onChange={(v) =>
                            updateDraft((f) => ({ ...f, otDivisor: v }), true)
                          }
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((f) => ({ ...f, otDivisor: 104 }), true)
                        }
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
                        onClick={() =>
                          updateDraft((f) => ({ ...f, otDivisor: 208 }), true)
                        }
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
                      onChange={(v) =>
                        updateDraft((f) => ({ ...f, customOtRate: v }), false)
                      }
                    />
                  )}
                </div>

                {/* Transport */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <BufferedNumberInput
                    label={`${t(lang, 'transport')} (${form.currencySymbol}/${
                      form.transportMode === 'MONTHLY' ? 'mo' : 'day'
                    })`}
                    value={form.transportRate}
                    onChange={(v) => updateDraft((f) => ({ ...f, transportRate: v }))}
                  />
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((f) => ({
                          ...f,
                          transportMode:
                            f.transportMode === 'DAILY' ? 'MONTHLY' : 'DAILY',
                        }))
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      {t(lang, 'transport')}:{' '}
                      {form.transportMode === 'DAILY'
                        ? t(lang, 'perWorkingDay')
                        : t(lang, 'fixedMonthly')}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800 text-sm">
                <PolicyRow
                  label={t(lang, 'payCycle')}
                  value={formatCycleStartShort(displayConfig.cycleStartDay, lang)}
                />
                <PolicyRow
                  label={t(lang, 'weeklyOffDay')}
                  value={getWeeklyOffLabel(displayConfig.weeklyOffDay, lang)}
                />
                <PolicyRow
                  label={t(lang, 'overtimeRate')}
                  value={
                    displayConfig.otDivisor > 0
                      ? `Basic ÷ ${displayConfig.otDivisor} (${formatCurrency(
                          liveEffectiveOt,
                          displayConfig.currencySymbol
                        )}/hr)`
                      : `${formatCurrency(
                          displayConfig.customOtRate,
                          displayConfig.currencySymbol
                        )}/hr`
                  }
                  accent
                />
                <PolicyRow
                  label={t(lang, 'absentRuleLabel')}
                  value={getAbsentRuleShortLabel(displayConfig.absentRule, lang)}
                />
                <PolicyRow
                  label={t(lang, 'currency')}
                  value={displayConfig.currencySymbol}
                />
                <PolicyRow
                  label={t(lang, 'transport')}
                  value={
                    displayConfig.transportRate > 0
                      ? `${formatCurrency(
                          displayConfig.transportRate,
                          displayConfig.currencySymbol
                        )} · ${
                          displayConfig.transportMode === 'MONTHLY'
                            ? t(lang, 'fixedMonthly')
                            : t(lang, 'perWorkingDay')
                        }`
                      : '—'
                  }
                />
                <PolicyRow
                  label={t(lang, 'bdPublicHolidays')}
                  value={
                    displayConfig.autoSyncBdHolidays
                      ? t(lang, 'bdHolidaysEnabled')
                      : t(lang, 'bdHolidaysDisabled')
                  }
                />
              </div>
            )}
          </section>
        )}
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
            {/* Custom-Mode-Only Quick Templates (visible while editing) */}
            {!isCompanyLocked && isEditing && (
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
                        updateDraft(() => next, next.otDivisor > 0);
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
            )}

            {/* Personal Deductions */}
            <div
              className={`space-y-3 ${
                !isCompanyLocked && isEditing
                  ? 'pt-4 border-t border-slate-100 dark:border-slate-800'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t(lang, 'optionalDeductions')}
                </p>
                {!isEditing && (
                  <button
                    type="button"
                    onClick={startEditing}
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline py-1"
                  >
                    {t(lang, 'editButton')}
                  </button>
                )}
              </div>

              {!isCompanyLocked && isEditing && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      'BASIC_CYCLE_DAYS',
                      'BASIC_30_DAYS',
                      'GROSS_CYCLE_DAYS',
                      'GROSS_30_DAYS',
                    ] as AbsentRule[]
                  ).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => updateDraft((f) => ({ ...f, absentRule: key }))}
                      className={`min-h-[44px] px-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                        form.absentRule === key
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {getAbsentRuleShortLabel(key, lang)}
                    </button>
                  ))}
                </div>
              )}

              {isEditing ? (
                <div className="grid grid-cols-2 gap-3">
                  <BufferedNumberInput
                    label={`${t(lang, 'taxPf')} (%)`}
                    value={form.taxPercent}
                    max={60}
                    onChange={(v) => updateDraft((f) => ({ ...f, taxPercent: v }))}
                  />
                  <BufferedNumberInput
                    label={`${t(lang, 'fixedDeduction')} (${form.currencySymbol})`}
                    value={form.fixedDeduction}
                    onChange={(v) =>
                      updateDraft((f) => ({ ...f, fixedDeduction: v }))
                    }
                  />
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                  <PolicyRow
                    label={`${t(lang, 'taxPf')} (%)`}
                    value={
                      displayConfig.taxPercent > 0
                        ? `${displayConfig.taxPercent}%`
                        : '—'
                    }
                  />
                  <PolicyRow
                    label={t(lang, 'fixedDeduction')}
                    value={
                      displayConfig.fixedDeduction > 0
                        ? formatCurrency(
                            displayConfig.fixedDeduction,
                            displayConfig.currencySymbol
                          )
                        : '—'
                    }
                  />
                </div>
              )}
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
                {!isCompanyLocked && isEditing && (
                  <button
                    type="button"
                    role="switch"
                    aria-label={t(lang, 'bdPublicHolidays')}
                    aria-checked={form.autoSyncBdHolidays}
                    onClick={() =>
                      updateDraft((f) => ({
                        ...f,
                        autoSyncBdHolidays: !f.autoSyncBdHolidays,
                      }))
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
                )}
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
                  label={`${t(lang, 'newBasic')} (${displayConfig.currencySymbol})`}
                  value={raiseBasic}
                  onChange={setRaiseBasic}
                />
                <BufferedNumberInput
                  label={`${t(lang, 'houseRent')} (${displayConfig.currencySymbol})`}
                  value={raiseHouseRent}
                  onChange={setRaiseHouseRent}
                />
                <BufferedNumberInput
                  label={`${t(lang, 'medical')} (${displayConfig.currencySymbol})`}
                  value={raiseMedical}
                  onChange={setRaiseMedical}
                />
                <BufferedNumberInput
                  label={`${t(lang, 'other')} (${displayConfig.currencySymbol})`}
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

const PolicyRow: React.FC<{
  label: string;
  value: string;
  accent?: boolean;
  mono?: boolean;
}> = ({ label, value, accent = false, mono = true }) => (
  <div className="py-2.5 flex items-baseline justify-between gap-4">
    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
      {label}
    </span>
    <span
      className={`text-xs text-right break-words ${
        mono ? 'font-mono tabular-nums' : ''
      } ${
        accent
          ? 'font-semibold text-emerald-700 dark:text-emerald-400'
          : 'font-medium text-slate-900 dark:text-slate-100'
      }`}
    >
      {value}
    </span>
  </div>
);

const TextInput: React.FC<{
  label: string;
  value: string;
  placeholder?: string;
  mono?: boolean;
  onChange: (val: string) => void;
}> = ({ label, value, placeholder, mono = false, onChange }) => (
  <label className="block space-y-1">
    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
      {label}
    </span>
    <input
      type="text"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600 ${
        mono ? 'font-mono' : ''
      }`}
    />
  </label>
);
