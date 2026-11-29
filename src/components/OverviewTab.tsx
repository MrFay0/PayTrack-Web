import React from 'react';
import { ArrowUpRight, CalendarDays } from 'lucide-react';
import type {
  CyclePayrollBreakdown,
  PayCycleInfo,
  PayrollConfig,
  Payslip,
} from '../types/payroll';
import { formatCurrency } from '../lib/payroll';

interface OverviewTabProps {
  currentCycle: PayCycleInfo;
  currentBreakdown: CyclePayrollBreakdown;
  config: PayrollConfig;
  payslips: Payslip[];
  onOpenBreakdown: () => void;
  onGoToCalendar: () => void;
  onGoToConfig: () => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  currentCycle,
  currentBreakdown,
  config,
  payslips,
  onOpenBreakdown,
  onGoToCalendar,
  onGoToConfig,
}) => {
  const symbol = config.currencySymbol;
  const savedCurrentSlip = payslips.find(
    (s) => s.monthOrder === currentCycle.monthOrder
  );

  // Cleanly prioritize live calculated Net Pay for the current month
  const displayNetPay = currentBreakdown.netPayable;
  const isUnconfigured =
    config.basicSalary <= 0 &&
    config.houseRent <= 0 &&
    config.medicalAllowance <= 0 &&
    payslips.length === 0;

  return (
    <div className="space-y-6">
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
                ? 'Set up your salary in Config to calculate your monthly pay'
                : savedCurrentSlip
                  ? 'Synced with your saved payslip and calendar entries'
                  : 'Calculated live from your calendar and salary settings'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {isUnconfigured ? (
              <button
                type="button"
                onClick={onGoToConfig}
                className="min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <span>Set Up Salary</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenBreakdown}
                className="min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <span>View Detailed Breakdown</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={onGoToCalendar}
              className="min-h-[48px] px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <CalendarDays className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <span>Log Attendance</span>
            </button>
          </div>
        </div>
      </section>

      {/* Quiet minimal footer summary below hero */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-1 text-xs text-slate-500 dark:text-slate-400">
        <span>
          {payslips.length === 0
            ? 'No saved monthly payslips yet'
            : `${payslips.length} saved monthly ${payslips.length === 1 ? 'payslip' : 'payslips'} in Breakdown`}
        </span>
        <button
          type="button"
          onClick={onOpenBreakdown}
          className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline py-1"
        >
          Trend & Payslips
        </button>
      </div>
    </div>
  );
};
