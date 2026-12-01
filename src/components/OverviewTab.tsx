import React, { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarDays, Check, Minus, Plus, SlidersHorizontal } from 'lucide-react';
import type {
  AttendanceDay,
  AttendanceStatus,
  CyclePayrollBreakdown,
  GovtHoliday,
  PayCycleInfo,
  PayrollConfig,
  Payslip,
  WeeklyOffDay,
} from '../types/payroll';
import {
  formatCurrency,
  formatShortDisplayDate,
  getEffectiveOtRate,
  getFixedGross,
  PAYROLL_TEMPLATES,
  todayDateKey,
} from '../lib/payroll';
import { isSalaryUnconfigured } from '../lib/uxHelpers';
import { BufferedNumberInput } from './BufferedNumberInput';
import type { DrawerView } from './BreakdownDrawer';

interface OverviewTabProps {
  currentCycle: PayCycleInfo;
  currentBreakdown: CyclePayrollBreakdown;
  config: PayrollConfig;
  payslips: Payslip[];
  todayDay: AttendanceDay;
  todayHoliday?: GovtHoliday;
  onSaveAttendanceDay: (day: AttendanceDay) => void;
  onSaveConfig: (updated: PayrollConfig, options?: { silent?: boolean }) => void;
  onOpenBreakdown: (view?: DrawerView) => void;
  onGoToCalendar: () => void;
  onGoToConfig: () => void;
}

const CURRENCIES = ['৳', '$', '€', '£', '₹', 'AED', 'SAR'];

const QUICK_STATUS_OPTIONS: { value: AttendanceStatus; label: string }[] = [
  { value: 'PRESENT', label: 'Present' },
  { value: 'BASIC_ABSENT', label: 'Absent' },
  { value: 'FRIDAY', label: 'Off' },
  { value: 'HOLIDAY', label: 'Holiday' },
  { value: 'COFF', label: 'C-Off' },
  { value: 'LATE', label: 'Late' },
];

export const OverviewTab: React.FC<OverviewTabProps> = ({
  currentCycle,
  currentBreakdown,
  config,
  payslips,
  todayDay,
  todayHoliday,
  onSaveAttendanceDay,
  onSaveConfig,
  onOpenBreakdown,
  onGoToCalendar,
  onGoToConfig,
}) => {
  const symbol = config.currencySymbol;
  const savedCurrentSlip = payslips.find(
    (s) => s.monthOrder === currentCycle.monthOrder
  );
  const displayNetPay = currentBreakdown.netPayable;
  const isUnconfigured = isSalaryUnconfigured(config, payslips);
  const todayKey = todayDateKey();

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

  // Quiet saved feedback indicator for Today Quick-Log
  const [justLogged, setJustLogged] = useState(false);

  useEffect(() => {
    if (!justLogged) return;
    const t = window.setTimeout(() => setJustLogged(false), 1400);
    return () => window.clearTimeout(t);
  }, [justLogged]);

  const quickFixedTotal = getFixedGross({
    basicSalary: quickBasic,
    houseRent: quickHouseRent,
    medicalAllowance: quickMedical,
    otherFixedAllowance: 0,
  });
  const quickAutoOt = getEffectiveOtRate({
    basicSalary: quickBasic,
    otDivisor: config.otDivisor > 0 ? config.otDivisor : 104,
    customOtRate: config.customOtRate,
  });

  const handleQuickStartSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickFixedTotal <= 0) {
      setQuickSetupError('Enter at least your Basic Salary or pick a starter template.');
      return;
    }
    setQuickSetupError(null);
    onSaveConfig({
      ...config,
      currencySymbol: quickCurrency,
      basicSalary: quickBasic,
      houseRent: quickHouseRent,
      medicalAllowance: quickMedical,
      cycleStartDay: quickCycleStart,
      weeklyOffDay: quickWeeklyOff,
      otDivisor: config.otDivisor > 0 ? config.otDivisor : 104,
      updatedAt: Date.now(),
    });
  };

  const applyQuickTemplate = (templateId: string) => {
    const tpl = PAYROLL_TEMPLATES.find((t) => t.id === templateId);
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
    const next = Math.max(0, Math.min(24, Math.round((todayDay.otHours + delta) * 10) / 10));
    updateToday({ otHours: next });
  };

  return (
    <div className="space-y-5">
      {/* Uncluttered Hero Card: Current Month Net Pay only + View Detailed Breakdown */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-7 sm:p-10 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="max-w-xl space-y-6">
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {currentCycle.monthTitle} · Net Pay
            </p>
            <h1 className="font-mono tabular-nums text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              {formatCurrency(displayNetPay, symbol)}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isUnconfigured
                ? 'Complete quick salary setup below to calculate your live monthly pay'
                : savedCurrentSlip
                  ? 'Synced with your saved payslip and calendar entries'
                  : 'Calculated live from your calendar and salary settings'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
            {isUnconfigured ? (
              <button
                type="button"
                onClick={onGoToConfig}
                className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span>Open Full Config</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenBreakdown('breakdown')}
                className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <span>View Detailed Breakdown</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={onGoToCalendar}
              className="w-full sm:w-auto min-h-[48px] px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <CalendarDays className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <span>Log Attendance</span>
            </button>
          </div>
        </div>
      </section>

      {/* Guided First-Time Salary Setup OR Compact Today Quick-Log Bar */}
      {isUnconfigured ? (
        <section
          aria-label="Quick start salary setup"
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <form onSubmit={handleQuickStartSave} className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Quick Start Salary Setup
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Enter your monthly pay once—fine-tune allowances and rules anytime in Config.
                </p>
              </div>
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
            </div>

            {/* Currency */}
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Currency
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

            {/* Core Salary Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <BufferedNumberInput
                label={`Basic Salary (${quickCurrency})`}
                value={quickBasic}
                onChange={(v) => {
                  setQuickBasic(v);
                  if (quickSetupError) setQuickSetupError(null);
                }}
              />
              <BufferedNumberInput
                label={`House Rent (${quickCurrency})`}
                value={quickHouseRent}
                onChange={(v) => {
                  setQuickHouseRent(v);
                  if (quickSetupError) setQuickSetupError(null);
                }}
              />
              <BufferedNumberInput
                label={`Medical (${quickCurrency})`}
                value={quickMedical}
                onChange={(v) => {
                  setQuickMedical(v);
                  if (quickSetupError) setQuickSetupError(null);
                }}
              />
            </div>

            {/* Cycle & Weekly Off */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Pay Cycle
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
                  Weekly Off Day
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['FRIDAY', 'Friday'],
                      ['SATURDAY', 'Saturday'],
                      ['SUNDAY', 'Sunday'],
                    ] as [WeeklyOffDay, string][]
                  ).map(([val, label]) => (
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
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Preview & Submit */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span>
                  Fixed{' '}
                  <strong className="text-slate-900 dark:text-slate-100 font-semibold">
                    {formatCurrency(quickFixedTotal, quickCurrency)}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>Auto OT {formatCurrency(quickAutoOt, quickCurrency)}/hr</span>
              </div>

              <button
                type="submit"
                className="w-full sm:w-auto min-h-[48px] px-6 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>Start Tracking</span>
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
          aria-label="Today quick log"
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Today · {formatShortDisplayDate(todayKey)}
              </h2>
              {todayHoliday && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {todayHoliday.name} · {todayHoliday.type}
                </p>
              )}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {justLogged
                ? 'Saved locally'
                : todayDay.otHours > 0
                  ? `${todayDay.otHours}h OT · +${formatCurrency(todayDay.otHours * currentBreakdown.otRate, symbol)}`
                  : '1-tap daily status & OT'}
            </span>
          </div>

          {/* 1-tap Status Row */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {QUICK_STATUS_OPTIONS.map((opt) => {
              const active = todayDay.status === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateToday({ status: opt.value })}
                  className={`min-h-[44px] px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap border ${
                    active
                      ? opt.value === 'PRESENT' ||
                        opt.value === 'HOLIDAY' ||
                        opt.value === 'COFF'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Compact Overtime Quick Steppers */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Today&apos;s OT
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
                  Clear
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2 w-full sm:w-auto sm:flex sm:items-center sm:gap-1.5">
              <button
                type="button"
                onClick={() => adjustTodayOt(-0.5)}
                disabled={todayDay.otHours <= 0}
                aria-label="Decrease today overtime by 0.5 hours"
                className="min-h-[44px] sm:min-w-[52px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-mono tabular-nums text-xs font-medium inline-flex items-center justify-center gap-0.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <Minus className="w-3.5 h-3.5" />
                <span>0.5</span>
              </button>
              <button
                type="button"
                onClick={() => adjustTodayOt(0.5)}
                aria-label="Add 0.5 hours overtime to today"
                className="min-h-[44px] sm:min-w-[52px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-mono tabular-nums text-xs font-medium inline-flex items-center justify-center gap-0.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>0.5</span>
              </button>
              <button
                type="button"
                onClick={() => adjustTodayOt(1)}
                aria-label="Add 1 hour overtime to today"
                className="min-h-[44px] sm:min-w-[52px] px-3 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-mono tabular-nums text-xs font-semibold inline-flex items-center justify-center hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70 transition-colors whitespace-nowrap"
              >
                +1h
              </button>
              <button
                type="button"
                onClick={() => adjustTodayOt(2)}
                aria-label="Add 2 hours overtime to today"
                className="min-h-[44px] sm:min-w-[52px] px-3 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-mono tabular-nums text-xs font-semibold inline-flex items-center justify-center hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70 transition-colors whitespace-nowrap"
              >
                +2h
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Quiet minimal footer summary below hero */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-1 text-xs text-slate-500 dark:text-slate-400">
        {payslips.length === 0 ? (
          <span>No saved monthly payslips yet</span>
        ) : (
          <button
            type="button"
            onClick={() => onOpenBreakdown('payslips')}
            className="hover:text-slate-800 dark:hover:text-slate-200 hover:underline underline-offset-4 py-1"
          >
            {payslips.length} saved monthly {payslips.length === 1 ? 'payslip' : 'payslips'}
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpenBreakdown('trend')}
          className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-4 py-1"
        >
          Trend &amp; Payslips
        </button>
      </div>
    </div>
  );
};
