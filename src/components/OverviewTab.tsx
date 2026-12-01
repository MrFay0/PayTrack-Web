import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  Check,
  Lock,
  Minus,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  AppLanguage,
  AttendanceDay,
  AttendanceStatus,
  CompanyProfile,
  CyclePayrollBreakdown,
  GovtHoliday,
  PayCycleInfo,
  PayrollConfig,
  Payslip,
  WeeklyOffDay,
} from '../types/payroll';
import {
  formatCurrency,
  getEffectiveOtRate,
  getFixedGross,
  PAYROLL_TEMPLATES,
  todayDateKey,
} from '../lib/payroll';
import { formatCompanyRuleSummary } from '../lib/companies';
import { isSalaryUnconfigured } from '../lib/uxHelpers';
import {
  formatCycleCountdownText,
  formatDisplayCurrency,
  getAttendanceStatusLabel,
  getWeeklyOffLabel,
  localizeMonthTitle,
  localizeShortDisplayDate,
  t,
} from '../lib/i18n';
import { BufferedNumberInput } from './BufferedNumberInput';
import type { DrawerView } from './BreakdownDrawer';

interface OverviewTabProps {
  currentCycle: PayCycleInfo;
  currentBreakdown: CyclePayrollBreakdown;
  config: PayrollConfig;
  linkedCompany: CompanyProfile | null;
  payslips: Payslip[];
  todayDay: AttendanceDay;
  todayHoliday?: GovtHoliday;
  lang: AppLanguage;
  privacyHidden: boolean;
  onSaveAttendanceDay: (day: AttendanceDay) => void;
  onSaveConfig: (updated: PayrollConfig, options?: { silent?: boolean }) => void;
  onOpenBreakdown: (view?: DrawerView) => void;
  onOpenCompanyPicker: () => void;
  onGoToCalendar: () => void;
  onGoToConfig: () => void;
}

const CURRENCIES = ['৳', '$', '€', '£', '₹', 'AED', 'SAR'];

const QUICK_STATUS_VALUES: AttendanceStatus[] = [
  'PRESENT',
  'BASIC_ABSENT',
  'FRIDAY',
  'HOLIDAY',
  'COFF',
  'LATE',
];

export const OverviewTab: React.FC<OverviewTabProps> = ({
  currentCycle,
  currentBreakdown,
  config,
  linkedCompany,
  payslips,
  todayDay,
  todayHoliday,
  lang,
  privacyHidden,
  onSaveAttendanceDay,
  onSaveConfig,
  onOpenBreakdown,
  onOpenCompanyPicker,
  onGoToCalendar,
  onGoToConfig,
}) => {
  const isCompanyLocked = linkedCompany !== null;
  const symbol = config.currencySymbol;
  const savedCurrentSlip = payslips.find(
    (s) => s.monthOrder === currentCycle.monthOrder
  );
  const displayNetPay = currentBreakdown.netPayable;
  const isUnconfigured = isSalaryUnconfigured(config, payslips);
  const todayKey = todayDateKey();

  const monthHeading = localizeMonthTitle(
    currentCycle.year,
    currentCycle.month1Based,
    lang
  );
  const countdownLine = formatCycleCountdownText(currentCycle, todayKey, lang);

  // Inline Quick-Start draft state (only used when account salary is unconfigured)
  const [quickCurrency, setQuickCurrency] = useState(config.currencySymbol || '৳');
  const [quickBasic, setQuickBasic] = useState(config.basicSalary);
  const [quickHouseRent, setQuickHouseRent] = useState(config.houseRent);
  const [quickMedical, setQuickMedical] = useState(config.medicalAllowance);
  const [quickCycleStart, setQuickCycleStart] = useState(config.cycleStartDay || 1);
  const [quickWeeklyOff, setQuickWeeklyOff] = useState<WeeklyOffDay>(
    config.weeklyOffDay || 'FRIDAY'
  );
  const [quickSetupError, setQuickSetupError] = useState<string | null>(null);

  // Keep quick-start company-derived defaults aligned if user switches company before setting salary
  useEffect(() => {
    setQuickCurrency(config.currencySymbol || '৳');
    setQuickCycleStart(config.cycleStartDay || 1);
    setQuickWeeklyOff(config.weeklyOffDay || 'FRIDAY');
  }, [config.currencySymbol, config.cycleStartDay, config.weeklyOffDay]);

  // Quiet saved feedback indicator for Today Quick-Log
  const [justLogged, setJustLogged] = useState(false);

  useEffect(() => {
    if (!justLogged) return;
    const tmr = window.setTimeout(() => setJustLogged(false), 1400);
    return () => window.clearTimeout(tmr);
  }, [justLogged]);

  const effectiveQuickCurrency = linkedCompany
    ? linkedCompany.currencySymbol
    : quickCurrency;

  const quickFixedTotal = getFixedGross({
    basicSalary: quickBasic,
    houseRent: quickHouseRent,
    medicalAllowance: quickMedical,
    otherFixedAllowance: 0,
  });
  const quickAutoOt = getEffectiveOtRate({
    basicSalary: quickBasic,
    otDivisor: linkedCompany
      ? linkedCompany.otDivisor
      : config.otDivisor > 0
        ? config.otDivisor
        : 104,
    customOtRate: linkedCompany ? linkedCompany.customOtRate : config.customOtRate,
  });

  const handleQuickStartSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickFixedTotal <= 0) {
      setQuickSetupError(t(lang, 'quickSetupError'));
      return;
    }
    setQuickSetupError(null);
    onSaveConfig({
      ...config,
      currencySymbol: linkedCompany ? linkedCompany.currencySymbol : quickCurrency,
      basicSalary: quickBasic,
      houseRent: quickHouseRent,
      medicalAllowance: quickMedical,
      cycleStartDay: linkedCompany ? linkedCompany.cycleStartDay : quickCycleStart,
      weeklyOffDay: linkedCompany ? linkedCompany.weeklyOffDay : quickWeeklyOff,
      otDivisor: linkedCompany
        ? linkedCompany.otDivisor
        : config.otDivisor > 0
          ? config.otDivisor
          : 104,
      customOtRate: linkedCompany ? linkedCompany.customOtRate : config.customOtRate,
      updatedAt: Date.now(),
    });
  };

  const applyQuickTemplate = (templateId: string) => {
    const tpl = PAYROLL_TEMPLATES.find((item) => item.id === templateId);
    if (!tpl) return;
    const applied = tpl.apply(config);
    setQuickCurrency(applied.currencySymbol);
    setQuickBasic(applied.basicSalary);
    setQuickHouseRent(applied.houseRent);
    setQuickMedical(applied.medicalAllowance);
    setQuickCycleStart(applied.cycleStartDay);
    setQuickWeeklyOff(applied.weeklyOffDay);
    setQuickSetupError(null);
  };

  const updateToday = (patch: Partial<AttendanceDay>) => {
    const nextOt = Math.max(
      0,
      Math.min(24, Math.round(((patch.otHours ?? todayDay.otHours) || 0) * 10) / 10)
    );
    onSaveAttendanceDay({
      ...todayDay,
      ...patch,
      dateKey: todayKey,
      otHours: nextOt,
      updatedAt: Date.now(),
    });
    setJustLogged(true);
  };

  const adjustTodayOt = (delta: number) => {
    const next = Math.max(
      0,
      Math.min(24, Math.round((todayDay.otHours + delta) * 10) / 10)
    );
    updateToday({ otHours: next });
  };

  const savedSlipsCountText =
    lang === 'bn'
      ? `${payslips.length}টি সংরক্ষিত মাসিক পে-স্লিপ`
      : `${payslips.length} saved monthly ${payslips.length === 1 ? 'payslip' : 'payslips'}`;

  return (
    <div className="space-y-5">
      {/* Uncluttered Hero Card: Current Month Net Pay + quiet cycle countdown */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-7 sm:p-10 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="max-w-xl space-y-6">
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {monthHeading} · {t(lang, 'netPay')}
            </p>
            <h1 className="font-mono tabular-nums text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              {formatDisplayCurrency(displayNetPay, symbol, privacyHidden)}
            </h1>
            <div className="space-y-0.5 pt-0.5">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {countdownLine}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isUnconfigured
                  ? t(lang, 'heroUnconfiguredHint')
                  : savedCurrentSlip
                    ? t(lang, 'heroSyncedHint')
                    : t(lang, 'heroLiveHint')}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
            {isUnconfigured ? (
              <button
                type="button"
                onClick={onGoToConfig}
                className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'openFullConfig')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenBreakdown('breakdown')}
                className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <span>{t(lang, 'viewDetailedBreakdown')}</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={onGoToCalendar}
              className="w-full sm:w-auto min-h-[48px] px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <CalendarDays className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <span>{t(lang, 'logAttendance')}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Guided First-Time Salary Setup OR Compact Today Quick-Log Bar */}
      {isUnconfigured ? (
        <section
          aria-label={t(lang, 'quickStartTitle')}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <form onSubmit={handleQuickStartSave} className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t(lang, 'quickStartTitle')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t(lang, 'quickStartSubtitle')}
                </p>
              </div>
              {!isCompanyLocked && (
                <div className="flex flex-wrap gap-1.5">
                  {PAYROLL_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyQuickTemplate(tpl.id)}
                      className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap transition-colors"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Linked Company Policy Strip (when locked) OR Custom Company link */}
            {isCompanyLocked && linkedCompany ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 truncate">
                      <span className="truncate">{linkedCompany.name}</span>
                      <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate mt-0.5">
                      {formatCompanyRuleSummary(linkedCompany, lang)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenCompanyPicker}
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 py-1"
                >
                  {t(lang, 'changeCompany')}
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {config.companyName
                      ? `${config.companyName} · ${t(lang, 'customModeLabel')}`
                      : t(lang, 'customModeLabel')}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenCompanyPicker}
                    className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    {t(lang, 'selectCompany')}
                  </button>
                </div>

                {/* Currency */}
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t(lang, 'currency')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {CURRENCIES.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => setQuickCurrency(sym)}
                        className={`min-h-[40px] px-3 rounded-xl font-mono text-xs font-semibold transition-colors border ${
                          quickCurrency === sym
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Core Salary Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <BufferedNumberInput
                label={`${t(lang, 'basicSalary')} (${effectiveQuickCurrency})`}
                value={quickBasic}
                onChange={(v) => {
                  setQuickBasic(v);
                  if (quickSetupError) setQuickSetupError(null);
                }}
              />
              <BufferedNumberInput
                label={`${t(lang, 'houseRent')} (${effectiveQuickCurrency})`}
                value={quickHouseRent}
                onChange={(v) => {
                  setQuickHouseRent(v);
                  if (quickSetupError) setQuickSetupError(null);
                }}
              />
              <BufferedNumberInput
                label={`${t(lang, 'medical')} (${effectiveQuickCurrency})`}
                value={quickMedical}
                onChange={(v) => {
                  setQuickMedical(v);
                  if (quickSetupError) setQuickSetupError(null);
                }}
              />
            </div>

            {/* Cycle & Weekly Off (only editable in Custom Mode) */}
            {!isCompanyLocked && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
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
                        onClick={() => setQuickCycleStart(opt.day)}
                        className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                          quickCycleStart === opt.day
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t(lang, 'weeklyOffDay')}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(['FRIDAY', 'SATURDAY', 'SUNDAY'] as WeeklyOffDay[]).map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setQuickWeeklyOff(val)}
                        className={`min-h-[44px] px-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                          quickWeeklyOff === val
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {getWeeklyOffLabel(val, lang)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Live Preview & Submit */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span>
                  {t(lang, 'fixedLabel')}{' '}
                  <strong className="text-slate-900 dark:text-slate-100 font-semibold">
                    {formatCurrency(quickFixedTotal, effectiveQuickCurrency)}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {t(lang, 'autoOtLabel')}{' '}
                  {formatCurrency(quickAutoOt, effectiveQuickCurrency)}/hr
                </span>
              </div>

              <button
                type="submit"
                className="w-full sm:w-auto min-h-[48px] px-6 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'startTracking')}</span>
              </button>
            </div>

            {quickSetupError && (
              <p
                role="alert"
                className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl px-3.5 py-2.5"
              >
                {quickSetupError}
              </p>
            )}
          </form>
        </section>
      ) : (
        <section
          aria-label={t(lang, 'today')}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t(lang, 'today')} · {localizeShortDisplayDate(todayKey, lang)}
              </h2>
              {todayHoliday && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {todayHoliday.name} · {todayHoliday.type}
                </p>
              )}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {justLogged
                ? t(lang, 'savedLocally')
                : todayDay.otHours > 0
                  ? `${todayDay.otHours}h OT · +${formatDisplayCurrency(
                      todayDay.otHours * currentBreakdown.otRate,
                      symbol,
                      privacyHidden
                    )}`
                  : t(lang, 'quickLogHint')}
            </span>
          </div>

          {/* 1-tap Status Row */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {QUICK_STATUS_VALUES.map((statusVal) => {
              const active = todayDay.status === statusVal;
              return (
                <button
                  key={statusVal}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateToday({ status: statusVal })}
                  className={`min-h-[44px] px-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap border ${
                    active
                      ? statusVal === 'PRESENT' ||
                        statusVal === 'HOLIDAY' ||
                        statusVal === 'COFF'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {getAttendanceStatusLabel(statusVal, lang)}
                </button>
              );
            })}
          </div>

          {/* Compact Overtime Quick Steppers */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t(lang, 'todaysOt')}
              </span>
              <span className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-slate-100">
                {todayDay.otHours}h
              </span>
              {todayDay.otHours > 0 && (
                <button
                  type="button"
                  onClick={() => updateToday({ otHours: 0 })}
                  className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 underline-offset-2 hover:underline px-1"
                >
                  {t(lang, 'clear')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-5 gap-1.5 w-full sm:w-auto sm:flex sm:items-center sm:gap-1.5">
              <button
                type="button"
                onClick={() => adjustTodayOt(-0.5)}
                disabled={todayDay.otHours <= 0}
                aria-label="Decrease today overtime by 0.5 hours"
                className="min-h-[44px] sm:min-w-[52px] px-1.5 sm:px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-mono tabular-nums text-xs font-medium inline-flex items-center justify-center gap-0.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>0.5</span>
              </button>
              <button
                type="button"
                onClick={() => adjustTodayOt(0.5)}
                aria-label="Add 0.5 hours overtime to today"
                className="min-h-[44px] sm:min-w-[52px] px-1.5 sm:px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-mono tabular-nums text-xs font-medium inline-flex items-center justify-center gap-0.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>0.5</span>
              </button>
              <button
                type="button"
                onClick={() => adjustTodayOt(1)}
                aria-label="Add 1 hour overtime to today"
                className="min-h-[44px] sm:min-w-[52px] px-2 sm:px-3 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-mono tabular-nums text-xs font-semibold inline-flex items-center justify-center hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70 transition-colors whitespace-nowrap"
              >
                +1h
              </button>
              <button
                type="button"
                onClick={() => adjustTodayOt(2)}
                aria-label="Add 2 hours overtime to today"
                className="min-h-[44px] sm:min-w-[52px] px-2 sm:px-3 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-mono tabular-nums text-xs font-semibold inline-flex items-center justify-center hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70 transition-colors whitespace-nowrap"
              >
                +2h
              </button>
              <button
                type="button"
                onClick={() => adjustTodayOt(3)}
                aria-label="Add 3 hours overtime to today"
                className="min-h-[44px] sm:min-w-[52px] px-2 sm:px-3 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-mono tabular-nums text-xs font-semibold inline-flex items-center justify-center hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70 transition-colors whitespace-nowrap"
              >
                +3h
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Quiet minimal footer summary below hero */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-1 text-xs text-slate-500 dark:text-slate-400">
        {payslips.length === 0 ? (
          <span>{t(lang, 'noSavedPayslipsYet')}</span>
        ) : (
          <button
            type="button"
            onClick={() => onOpenBreakdown('payslips')}
            className="hover:text-slate-800 dark:hover:text-slate-200 hover:underline underline-offset-4 py-1"
          >
            {savedSlipsCountText}
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpenBreakdown('trend')}
          className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-4 py-1"
        >
          {t(lang, 'trendAndPayslips')}
        </button>
      </div>
    </div>
  );
};
