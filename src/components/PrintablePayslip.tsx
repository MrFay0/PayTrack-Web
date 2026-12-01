import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import type { AppLanguage } from '../types/payroll';
import { formatCurrency } from '../lib/payroll';
import {
  localizeMonthTitleFromOrder,
  localizeRangeShort,
  t,
} from '../lib/i18n';

export interface PrintablePayslipData {
  monthOrder: number;
  monthTitle: string;
  slipNumber: string;
  periodStart: string;
  periodEnd: string;
  cycleCalendarDays: number;
  companyName: string;
  employeeName: string;
  employeeId: string;
  section?: string;
  designation: string;
  payGroup?: string;
  currencySymbol: string;
  workingDays: number;
  weeklyOffDays: number;
  holidayDays: number;
  cOffDays: number;
  absentDays: number;
  lateDays: number;
  otHours: number;
  payableDays: number;
  basicSalary: number;
  houseRent: number;
  medicalAllowance: number;
  otherAllowance: number;
  attendanceBonus: number;
  oneTimeBonus: number;
  oneTimeBonusLabel: string;
  otRate: number;
  otAmount: number;
  transportAmount: number;
  foodAmount: number;
  grossEarnings: number;
  absentDeduction: number;
  taxDeduction: number;
  fixedDeduction: number;
  advanceDeduction: number;
  advanceLabel: string;
  totalDeductions: number;
  netPayable: number;
  note?: string;
}

interface PrintablePayslipProps {
  slip: PrintablePayslipData | null;
  lang: AppLanguage;
  onClose: () => void;
}

const ReceiptSheet: React.FC<{
  slip: PrintablePayslipData;
  lang: AppLanguage;
}> = ({ slip, lang }) => {
  const sym = slip.currencySymbol || '৳';
  const monthLabel = localizeMonthTitleFromOrder(
    slip.monthOrder,
    slip.monthTitle,
    lang
  );
  const periodLabel = localizeRangeShort(slip.periodStart, slip.periodEnd, lang);
  const generatedDate = new Date().toLocaleDateString(
    lang === 'bn' ? 'bn-BD' : 'en-US',
    { year: 'numeric', month: 'short', day: 'numeric' }
  );

  const bonusTitle = slip.oneTimeBonusLabel || t(lang, 'oneTimeBonus');
  const advanceTitle = slip.advanceLabel || t(lang, 'salaryAdvance');

  return (
    <article className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 print:border-0 print:rounded-none print:p-0">
      {/* Receipt Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            PayTrack · {t(lang, 'payslipReceipt')}
          </p>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
            {slip.companyName || 'PayTrack'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t(lang, 'payslipSubtitle')}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-base font-semibold text-slate-900">{monthLabel}</p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            {periodLabel} ({slip.cycleCalendarDays}d)
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            {t(lang, 'slipNumber')}: {slip.slipNumber}
          </p>
        </div>
      </div>

      {/* Employee & Cycle Metadata */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pb-4 border-b border-slate-200">
        <div>
          <p className="text-slate-500">{t(lang, 'employee')}</p>
          <p className="mt-0.5 font-semibold text-slate-900">
            {slip.employeeName || '—'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">{t(lang, 'staffId')}</p>
          <p className="mt-0.5 font-mono tabular-nums font-medium text-slate-900">
            {slip.employeeId || '—'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">{t(lang, 'sectionLabel')}</p>
          <p className="mt-0.5 font-medium text-slate-900">
            {slip.section || '—'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">{t(lang, 'designation')}</p>
          <p className="mt-0.5 font-medium text-slate-900">
            {slip.designation || '—'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">{t(lang, 'payGroupLabel')}</p>
          <p className="mt-0.5 font-medium text-slate-900">
            {slip.payGroup || '—'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">{t(lang, 'payableDays')}</p>
          <p className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900">
            {slip.payableDays} / {slip.cycleCalendarDays}d
          </p>
        </div>
      </div>

      {/* Attendance Summary Strip */}
      <div className="space-y-1.5 pb-4 border-b border-slate-200">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {t(lang, 'attendanceSummary')}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700 font-mono tabular-nums">
          <span>
            {t(lang, 'workingDays')}: <strong>{slip.workingDays}d</strong>
          </span>
          <span>
            {t(lang, 'weeklyOff')}: <strong>{slip.weeklyOffDays}d</strong>
          </span>
          {slip.holidayDays > 0 && (
            <span>
              {t(lang, 'holidays')}: <strong>{slip.holidayDays}d</strong>
            </span>
          )}
          {slip.cOffDays > 0 && (
            <span>
              C-Off: <strong>{slip.cOffDays}d</strong>
            </span>
          )}
          {slip.absentDays > 0 && (
            <span>
              {t(lang, 'absentDays')}: <strong>{slip.absentDays}d</strong>
            </span>
          )}
          {slip.lateDays > 0 && (
            <span>
              Late: <strong>{slip.lateDays}d</strong>
            </span>
          )}
          <span>
            OT: <strong>{slip.otHours}h</strong>
          </span>
        </div>
      </div>

      {/* Earnings & Deductions Ledger */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        {/* Earnings */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 pb-1.5 border-b border-slate-200">
            {t(lang, 'earnings')}
          </p>
          <div className="space-y-1.5 text-sm">
            <ReceiptRow
              label={t(lang, 'basicSalary')}
              value={formatCurrency(slip.basicSalary, sym)}
            />
            <ReceiptRow
              label={t(lang, 'houseRent')}
              value={formatCurrency(slip.houseRent, sym)}
            />
            <ReceiptRow
              label={t(lang, 'medicalAllowance')}
              value={formatCurrency(slip.medicalAllowance, sym)}
            />
            {slip.otherAllowance > 0 && (
              <ReceiptRow
                label={t(lang, 'otherAllowance')}
                value={formatCurrency(slip.otherAllowance, sym)}
              />
            )}
            {slip.attendanceBonus > 0 && (
              <ReceiptRow
                label={t(lang, 'attendanceBonus')}
                value={formatCurrency(slip.attendanceBonus, sym)}
              />
            )}
            {slip.oneTimeBonus > 0 && (
              <ReceiptRow
                label={bonusTitle}
                value={formatCurrency(slip.oneTimeBonus, sym)}
              />
            )}
            <ReceiptRow
              label={`${t(lang, 'overtime')} (${slip.otHours}h × ${formatCurrency(slip.otRate, sym)})`}
              value={formatCurrency(slip.otAmount, sym)}
            />
            {slip.transportAmount > 0 && (
              <ReceiptRow
                label={t(lang, 'transportAllowance')}
                value={formatCurrency(slip.transportAmount, sym)}
              />
            )}
            {slip.foodAmount > 0 && (
              <ReceiptRow
                label={t(lang, 'foodAllowance')}
                value={formatCurrency(slip.foodAmount, sym)}
              />
            )}
            <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between font-semibold text-slate-900">
              <span>{t(lang, 'grossEarnings')}</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(slip.grossEarnings, sym)}
              </span>
            </div>
          </div>
        </div>

        {/* Deductions */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 pb-1.5 border-b border-slate-200">
            {t(lang, 'deductions')}
          </p>
          <div className="space-y-1.5 text-sm text-slate-600">
            {slip.absentDeduction > 0 && (
              <ReceiptRow
                label={`${t(lang, 'absentAdjustment')} (${slip.absentDays}d)`}
                value={`-${formatCurrency(slip.absentDeduction, sym)}`}
                muted
              />
            )}
            {slip.taxDeduction > 0 && (
              <ReceiptRow
                label={t(lang, 'taxPf')}
                value={`-${formatCurrency(slip.taxDeduction, sym)}`}
                muted
              />
            )}
            {slip.fixedDeduction > 0 && (
              <ReceiptRow
                label={t(lang, 'fixedDeduction')}
                value={`-${formatCurrency(slip.fixedDeduction, sym)}`}
                muted
              />
            )}
            {slip.advanceDeduction > 0 && (
              <ReceiptRow
                label={advanceTitle}
                value={`-${formatCurrency(slip.advanceDeduction, sym)}`}
                muted
              />
            )}
            {slip.totalDeductions <= 0 && (
              <p className="text-xs text-slate-400 py-1">—</p>
            )}
            <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between font-semibold text-slate-700">
              <span>{t(lang, 'totalDeductions')}</span>
              <span className="font-mono tabular-nums">
                {slip.totalDeductions > 0
                  ? `-${formatCurrency(slip.totalDeductions, sym)}`
                  : formatCurrency(0, sym)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Net Payable Total */}
      <div className="rounded-xl border border-slate-300 bg-slate-50 px-5 py-4 flex items-center justify-between gap-4">
        <span className="text-sm font-bold text-slate-900">
          {t(lang, 'netPayable')}
        </span>
        <span className="font-mono tabular-nums text-2xl font-bold text-emerald-700">
          {formatCurrency(slip.netPayable, sym)}
        </span>
      </div>

      {/* Footer */}
      <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          {t(lang, 'generatedOn')}: {generatedDate}
        </span>
        {slip.note && <span className="truncate max-w-xs">{slip.note}</span>}
      </div>
    </article>
  );
};

const ReceiptRow: React.FC<{
  label: string;
  value: string;
  muted?: boolean;
}> = ({ label, value, muted = false }) => (
  <div
    className={`flex items-baseline justify-between gap-3 ${
      muted ? 'text-slate-600' : 'text-slate-700'
    }`}
  >
    <span className="min-w-0">{label}</span>
    <span
      className={`font-mono tabular-nums shrink-0 ${
        muted ? 'text-slate-600' : 'text-slate-900 font-medium'
      }`}
    >
      {value}
    </span>
  </div>
);

export const PrintablePayslip: React.FC<PrintablePayslipProps> = ({
  slip,
  lang,
  onClose,
}) => {
  useEffect(() => {
    if (!slip) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slip, onClose]);

  if (!slip) return null;

  return (
    <>
      {/* In-app preview modal (hidden while printing) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(lang, 'payslipReceipt')}
        className="no-print fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 md:p-4"
        onClick={onClose}
      >
        <div
          className="w-full md:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-slate-100 dark:bg-slate-900 border-t md:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Preview Toolbar */}
          <div className="px-5 py-3.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {t(lang, 'payslipReceipt')}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {t(lang, 'printHint')}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'printNow')}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={t(lang, 'closePreview')}
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Scrollable Paper Preview */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-safe">
            <ReceiptSheet slip={slip} lang={lang} />
          </div>
        </div>
      </div>

      {/* Dedicated Print-Only Surface (sole visible element under @media print) */}
      <div className="print-only">
        <ReceiptSheet slip={slip} lang={lang} />
      </div>
    </>
  );
};
