import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Trash2,
  Plus,
  ChevronLeft,
  FileText,
  TrendingUp,
  Layers,
  CalendarDays,
  Printer,
  Gift,
} from 'lucide-react';
import type {
  AppLanguage,
  CyclePayrollBreakdown,
  MonthlyAdjustment,
  PayCycleInfo,
  PayrollConfig,
  Payslip,
} from '../types/payroll';
import {
  generateCycle,
  calculateCyclePayroll,
  buildPayslipFromBreakdown,
} from '../lib/payroll';
import {
  formatDisplayCurrency,
  localizeMonthTitle,
  localizeMonthTitleFromOrder,
  localizeRangeShort,
  t,
} from '../lib/i18n';
import { SalaryTrendChart } from './SalaryTrendChart';
import { BufferedNumberInput } from './BufferedNumberInput';
import type { PrintablePayslipData } from './PrintablePayslip';

export type DrawerView = 'breakdown' | 'trend' | 'payslips';

interface BreakdownDrawerProps {
  open: boolean;
  initialView?: DrawerView;
  onClose: () => void;
  currentCycle: PayCycleInfo;
  currentBreakdown: CyclePayrollBreakdown;
  currentConfig: PayrollConfig;
  currentAdjustment?: MonthlyAdjustment | null;
  payslips: Payslip[];
  lang: AppLanguage;
  privacyHidden: boolean;
  onSaveManualPayslip: (slip: Payslip) => void;
  onDeletePayslip: (monthOrder: number) => void;
  onSaveMonthlyAdjustment?: (adjustment: MonthlyAdjustment) => void;
  onOpenMonthInCalendar?: (monthOrder: number) => void;
  onPrintPayslip: (slip: PrintablePayslipData) => void;
}

export const BreakdownDrawer: React.FC<BreakdownDrawerProps> = ({
  open,
  initialView = 'breakdown',
  onClose,
  currentCycle,
  currentBreakdown,
  currentConfig,
  currentAdjustment,
  payslips,
  lang,
  privacyHidden,
  onSaveManualPayslip,
  onDeletePayslip,
  onSaveMonthlyAdjustment,
  onOpenMonthInCalendar,
  onPrintPayslip,
}) => {
  const [view, setView] = useState<DrawerView>(initialView);
  const [inspectSlip, setInspectSlip] = useState<Payslip | null>(null);
  const [confirmDeleteMonth, setConfirmDeleteMonth] = useState<number | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showAdjEditor, setShowAdjEditor] = useState(false);
  const [adjBonus, setAdjBonus] = useState(currentAdjustment?.bonusAmount ?? 0);
  const [adjBonusLabel, setAdjBonusLabel] = useState(
    currentAdjustment?.bonusLabel ?? ''
  );
  const [adjAdvance, setAdjAdvance] = useState(
    currentAdjustment?.advanceAmount ?? 0
  );
  const [adjAdvanceLabel, setAdjAdvanceLabel] = useState(
    currentAdjustment?.advanceLabel ?? ''
  );

  useEffect(() => {
    if (open) {
      setView(initialView);
      setInspectSlip(null);
      setConfirmDeleteMonth(null);
      setShowAddForm(false);
      setShowAdjEditor(false);
    }
  }, [open, initialView]);

  useEffect(() => {
    setAdjBonus(currentAdjustment?.bonusAmount ?? 0);
    setAdjBonusLabel(currentAdjustment?.bonusLabel ?? '');
    setAdjAdvance(currentAdjustment?.advanceAmount ?? 0);
    setAdjAdvanceLabel(currentAdjustment?.advanceLabel ?? '');
  }, [currentAdjustment, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectSlip) {
          setInspectSlip(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, inspectSlip, onClose]);

  // Manual past payslip form state
  const now = new Date();
  const [manualMonth, setManualMonth] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  );
  const [manualWorking, setManualWorking] = useState('26');
  const [manualAbsent, setManualAbsent] = useState('0');
  const [manualLate, setManualLate] = useState('0');
  const [manualOff, setManualOff] = useState('4');
  const [manualHoliday, setManualHoliday] = useState('0');
  const [manualCoff, setManualCoff] = useState('0');
  const [manualOt, setManualOt] = useState('0');
  const [manualNote, setManualNote] = useState('');

  const symbol = currentConfig.currencySymbol;
  const fmtMoney = (amt: number) => formatDisplayCurrency(amt, symbol, privacyHidden);

  const sortedPayslips = useMemo(
    () => [...payslips].sort((a, b) => b.monthOrder - a.monthOrder),
    [payslips]
  );

  const avgNetPay = useMemo(() => {
    if (sortedPayslips.length === 0) return 0;
    const total = sortedPayslips.reduce((acc, s) => acc + s.netPayable, 0);
    return total / sortedPayslips.length;
  }, [sortedPayslips]);

  const maxNetPay = useMemo(() => {
    if (sortedPayslips.length === 0) return 0;
    return Math.max(...sortedPayslips.map((s) => s.netPayable));
  }, [sortedPayslips]);

  if (!open) return null;

  const buildPrintableFromCurrent = (): PrintablePayslipData => ({
    monthOrder: currentCycle.monthOrder,
    monthTitle: currentCycle.monthTitle,
    slipNumber: `PAY/${currentCycle.monthOrder}`,
    periodStart: currentCycle.periodStart,
    periodEnd: currentCycle.periodEnd,
    cycleCalendarDays: currentCycle.dates.length,
    companyName: currentConfig.companyName,
    employeeName: currentConfig.employeeName,
    employeeId: currentConfig.employeeId,
    section: currentConfig.section,
    designation: currentConfig.designation,
    payGroup: currentConfig.payGroup,
    currencySymbol: symbol,
    workingDays: currentBreakdown.workingDays,
    weeklyOffDays: currentBreakdown.weeklyOffDays,
    holidayDays: currentBreakdown.holidayDays,
    cOffDays: currentBreakdown.cOffDays,
    absentDays: currentBreakdown.absentDays,
    lateDays: currentBreakdown.lateDays,
    otHours: currentBreakdown.otHours,
    payableDays:
      currentBreakdown.workingDays +
      currentBreakdown.weeklyOffDays +
      currentBreakdown.holidayDays +
      currentBreakdown.cOffDays,
    basicSalary: currentBreakdown.basicSalary,
    houseRent: currentBreakdown.houseRent,
    medicalAllowance: currentBreakdown.medicalAllowance,
    otherAllowance: currentBreakdown.otherFixedAllowance,
    attendanceBonus: currentBreakdown.attendanceBonusEarned,
    oneTimeBonus: currentBreakdown.oneTimeBonus,
    oneTimeBonusLabel: currentBreakdown.oneTimeBonusLabel,
    otRate: currentBreakdown.otRate,
    otAmount: currentBreakdown.otAmount,
    transportAmount: currentBreakdown.transportAmount,
    foodAmount: currentBreakdown.foodAmount,
    grossEarnings: currentBreakdown.grossEarnings,
    absentDeduction: currentBreakdown.absentDeduction,
    taxDeduction: currentBreakdown.taxDeduction,
    fixedDeduction: currentBreakdown.fixedDeduction,
    advanceDeduction: currentBreakdown.advanceDeduction,
    advanceLabel: currentBreakdown.advanceLabel,
    totalDeductions: currentBreakdown.totalDeductions,
    netPayable: currentBreakdown.netPayable,
  });

  const buildPrintableFromSlip = (slip: Payslip): PrintablePayslipData => ({
    monthOrder: slip.monthOrder,
    monthTitle: slip.monthTitle,
    slipNumber: slip.slipNumber,
    periodStart: slip.periodStart,
    periodEnd: slip.periodEnd,
    cycleCalendarDays: slip.cycleCalendarDays,
    companyName: currentConfig.companyName,
    employeeName: currentConfig.employeeName,
    employeeId: currentConfig.employeeId,
    section: currentConfig.section,
    designation: currentConfig.designation,
    payGroup: currentConfig.payGroup,
    currencySymbol: symbol,
    workingDays: slip.workingDays,
    weeklyOffDays: slip.weeklyOffDays,
    holidayDays: slip.holidayDays,
    cOffDays: slip.cOffDays,
    absentDays: slip.absentDays,
    lateDays: slip.lateDays,
    otHours: slip.otHours,
    payableDays: slip.payableDays,
    basicSalary: slip.basicSalary,
    houseRent: slip.houseRent,
    medicalAllowance: slip.medicalAllowance,
    otherAllowance: slip.otherAllowance,
    attendanceBonus: slip.attendanceBonus,
    oneTimeBonus: slip.oneTimeBonus ?? 0,
    oneTimeBonusLabel: slip.oneTimeBonusLabel ?? '',
    otRate: slip.otRate,
    otAmount: slip.otAmount,
    transportAmount: slip.transportAmount,
    foodAmount: slip.foodAmount,
    grossEarnings: slip.grossEarnings,
    absentDeduction: slip.absentDeduction,
    taxDeduction: slip.taxDeduction,
    fixedDeduction: slip.fixedDeduction,
    advanceDeduction: slip.advanceDeduction ?? 0,
    advanceLabel: slip.advanceLabel ?? '',
    totalDeductions: slip.totalDeductions,
    netPayable: slip.netPayable,
    note: slip.note,
  });

  const handleSaveCurrentAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveMonthlyAdjustment) return;
    onSaveMonthlyAdjustment({
      monthOrder: currentCycle.monthOrder,
      bonusAmount: Math.max(0, adjBonus),
      bonusLabel: adjBonusLabel.trim(),
      advanceAmount: Math.max(0, adjAdvance),
      advanceLabel: adjAdvanceLabel.trim(),
      updatedAt: Date.now(),
    });
    setShowAdjEditor(false);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const [yStr, mStr] = manualMonth.split('-');
    const year = Number(yStr) || now.getFullYear();
    const month1 = Number(mStr) || now.getMonth() + 1;
    const cycle = generateCycle(year, month1, currentConfig.cycleStartDay);
    const workingDays = Math.max(0, Number(manualWorking) || 0);
    const absentDays = Math.max(0, Number(manualAbsent) || 0);
    const lateDays = Math.max(0, Number(manualLate) || 0);
    const offDays = Math.max(0, Number(manualOff) || 0);
    const holidayDays = Math.max(0, Number(manualHoliday) || 0);
    const cOffDays = Math.max(0, Number(manualCoff) || 0);
    const otHours = Math.max(0, Number(manualOt) || 0);

    const breakdown = calculateCyclePayroll(
      currentConfig,
      cycle.dates.length,
      workingDays,
      absentDays,
      lateDays,
      offDays,
      holidayDays,
      cOffDays,
      otHours
    );
    const slip = buildPayslipFromBreakdown(
      cycle,
      currentConfig,
      breakdown,
      manualNote.trim() || `${cycle.dates.length}-day cycle`
    );
    onSaveManualPayslip(slip);
    setShowAddForm(false);
    setManualNote('');
  };

  const renderBreakdownTable = (data: {
    title: string;
    subtitle: string;
    basicSalary: number;
    houseRent: number;
    medicalAllowance: number;
    otherAllowance: number;
    attendanceBonus: number;
    oneTimeBonus: number;
    oneTimeBonusLabel: string;
    otHours: number;
    otRate: number;
    otAmount: number;
    transportAmount: number;
    foodAmount: number;
    grossEarnings: number;
    absentDays: number;
    absentDeduction: number;
    absentFormula?: string;
    taxDeduction: number;
    fixedDeduction: number;
    advanceDeduction: number;
    advanceLabel: string;
    totalDeductions: number;
    netPayable: number;
    workingDays: number;
    weeklyOffDays: number;
    holidayDays: number;
    cOffDays: number;
    lateDays: number;
  }) => (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {data.title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {data.subtitle}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t(lang, 'netPay')}
          </p>
          <p className="font-mono tabular-nums text-lg font-semibold text-emerald-700 dark:text-emerald-400">
            {fmtMoney(data.netPayable)}
          </p>
        </div>
      </div>

      {/* Attendance quiet metadata row */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums pb-3 border-b border-slate-100 dark:border-slate-800">
        <span>Work {data.workingDays}d</span>
        <span aria-hidden="true">·</span>
        <span>Off {data.weeklyOffDays}d</span>
        {data.holidayDays > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span>Hol {data.holidayDays}d</span>
          </>
        )}
        {data.cOffDays > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span>C-Off {data.cOffDays}d</span>
          </>
        )}
        {data.absentDays > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span>Absent {data.absentDays}d</span>
          </>
        )}
        {data.lateDays > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span>Late {data.lateDays}d</span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span>OT {data.otHours}h</span>
      </div>

      {/* Earnings */}
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {t(lang, 'earnings')}
        </p>
        <div className="space-y-2 text-sm">
          <LineRow label={t(lang, 'basicSalary')} value={fmtMoney(data.basicSalary)} />
          <LineRow label={t(lang, 'houseRent')} value={fmtMoney(data.houseRent)} />
          <LineRow
            label={t(lang, 'medicalAllowance')}
            value={fmtMoney(data.medicalAllowance)}
          />
          {data.otherAllowance > 0 && (
            <LineRow
              label={t(lang, 'otherAllowance')}
              value={fmtMoney(data.otherAllowance)}
            />
          )}
          {data.attendanceBonus > 0 && (
            <LineRow
              label={t(lang, 'attendanceBonus')}
              value={fmtMoney(data.attendanceBonus)}
            />
          )}
          {data.oneTimeBonus > 0 && (
            <LineRow
              label={
                data.oneTimeBonusLabel
                  ? `${t(lang, 'oneTimeBonus')} (${data.oneTimeBonusLabel})`
                  : t(lang, 'oneTimeBonus')
              }
              value={`+${fmtMoney(data.oneTimeBonus)}`}
              accent
            />
          )}
          <LineRow
            label={`${t(lang, 'overtime')} (${data.otHours}h × ${fmtMoney(data.otRate)})`}
            value={fmtMoney(data.otAmount)}
          />
          {data.transportAmount > 0 && (
            <LineRow
              label={t(lang, 'transportAllowance')}
              value={fmtMoney(data.transportAmount)}
            />
          )}
          {data.foodAmount > 0 && (
            <LineRow
              label={t(lang, 'foodAllowance')}
              value={fmtMoney(data.foodAmount)}
            />
          )}
          <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between font-medium text-slate-900 dark:text-slate-100">
            <span>{t(lang, 'grossEarnings')}</span>
            <span className="font-mono tabular-nums">
              {fmtMoney(data.grossEarnings)}
            </span>
          </div>
        </div>
      </div>

      {/* Quiet, muted deductions — intentionally zero red accents */}
      {data.totalDeductions > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(lang, 'deductions')}
          </p>
          <div className="space-y-2 text-sm text-slate-500 dark:text-slate-400">
            {data.absentDeduction > 0 && (
              <div>
                <div className="flex items-center justify-between gap-4">
                  <span>
                    {t(lang, 'absentAdjustment')} ({data.absentDays}d)
                  </span>
                  <span className="font-mono tabular-nums">
                    -{fmtMoney(data.absentDeduction)}
                  </span>
                </div>
                {data.absentFormula && !privacyHidden && (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">
                    {data.absentFormula}
                  </p>
                )}
              </div>
            )}
            {data.taxDeduction > 0 && (
              <div className="flex items-center justify-between gap-4">
                <span>{t(lang, 'taxPf')}</span>
                <span className="font-mono tabular-nums">
                  -{fmtMoney(data.taxDeduction)}
                </span>
              </div>
            )}
            {data.fixedDeduction > 0 && (
              <div className="flex items-center justify-between gap-4">
                <span>{t(lang, 'fixedDeduction')}</span>
                <span className="font-mono tabular-nums">
                  -{fmtMoney(data.fixedDeduction)}
                </span>
              </div>
            )}
            {data.advanceDeduction > 0 && (
              <div className="flex items-center justify-between gap-4">
                <span>
                  {data.advanceLabel
                    ? `${t(lang, 'salaryAdvance')} (${data.advanceLabel})`
                    : t(lang, 'salaryAdvance')}
                </span>
                <span className="font-mono tabular-nums">
                  -{fmtMoney(data.advanceDeduction)}
                </span>
              </div>
            )}
            <div className="pt-1.5 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{t(lang, 'totalDeductions')}</span>
              <span className="font-mono tabular-nums">
                -{fmtMoney(data.totalDeductions)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Net Total */}
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t(lang, 'netPayable')}
        </span>
        <span className="font-mono tabular-nums text-xl font-semibold text-emerald-700 dark:text-emerald-400">
          {fmtMoney(data.netPayable)}
        </span>
      </div>
    </div>
  );

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-slate-900 border-t md:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="pt-3 pb-1 md:hidden flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 sm:px-6 pt-3 pb-3 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {inspectSlip && (
              <button
                type="button"
                onClick={() => setInspectSlip(null)}
                aria-label={t(lang, 'backToPayslips')}
                className="min-h-[40px] min-w-[40px] -ml-2 flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {inspectSlip
                ? localizeMonthTitleFromOrder(
                    inspectSlip.monthOrder,
                    inspectSlip.monthTitle,
                    lang
                  )
                : t(lang, 'detailedBreakdown')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'closeDetailedBreakdown')}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented switcher (hidden while inspecting a saved slip) */}
        {!inspectSlip && (
          <div className="px-5 sm:px-6 pt-3 pb-2 shrink-0">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setView('breakdown')}
                className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  view === 'breakdown'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>{t(lang, 'thisMonth')}</span>
              </button>
              <button
                type="button"
                onClick={() => setView('trend')}
                className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  view === 'trend'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                <span>{t(lang, 'netTrend')}</span>
              </button>
              <button
                type="button"
                onClick={() => setView('payslips')}
                className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  view === 'payslips'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {t(lang, 'payslipsTab')} ({sortedPayslips.length})
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 pb-safe">
          {inspectSlip ? (
            <div className="space-y-4">
              {renderBreakdownTable({
                title: localizeMonthTitleFromOrder(
                  inspectSlip.monthOrder,
                  inspectSlip.monthTitle,
                  lang
                ),
                subtitle: `${localizeRangeShort(
                  inspectSlip.periodStart,
                  inspectSlip.periodEnd,
                  lang
                )} · ${inspectSlip.cycleCalendarDays}d · ${inspectSlip.slipNumber}`,
                basicSalary: inspectSlip.basicSalary,
                houseRent: inspectSlip.houseRent,
                medicalAllowance: inspectSlip.medicalAllowance,
                otherAllowance: inspectSlip.otherAllowance,
                attendanceBonus: inspectSlip.attendanceBonus,
                oneTimeBonus: inspectSlip.oneTimeBonus ?? 0,
                oneTimeBonusLabel: inspectSlip.oneTimeBonusLabel ?? '',
                otHours: inspectSlip.otHours,
                otRate: inspectSlip.otRate,
                otAmount: inspectSlip.otAmount,
                transportAmount: inspectSlip.transportAmount,
                foodAmount: inspectSlip.foodAmount,
                grossEarnings: inspectSlip.grossEarnings,
                absentDays: inspectSlip.absentDays,
                absentDeduction: inspectSlip.absentDeduction,
                taxDeduction: inspectSlip.taxDeduction,
                fixedDeduction: inspectSlip.fixedDeduction,
                advanceDeduction: inspectSlip.advanceDeduction ?? 0,
                advanceLabel: inspectSlip.advanceLabel ?? '',
                totalDeductions: inspectSlip.totalDeductions,
                netPayable: inspectSlip.netPayable,
                workingDays: inspectSlip.workingDays,
                weeklyOffDays: inspectSlip.weeklyOffDays,
                holidayDays: inspectSlip.holidayDays,
                cOffDays: inspectSlip.cOffDays,
                lateDays: inspectSlip.lateDays,
              })}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onPrintPayslip(buildPrintableFromSlip(inspectSlip))}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>{t(lang, 'printSavePdf')}</span>
                </button>
                {onOpenMonthInCalendar && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenMonthInCalendar(inspectSlip.monthOrder);
                      onClose();
                    }}
                    className="w-full min-h-[46px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <CalendarDays className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>{t(lang, 'openInCalendar')}</span>
                  </button>
                )}
              </div>
            </div>
          ) : view === 'breakdown' ? (
            <div className="space-y-4">
              {renderBreakdownTable({
                title: localizeMonthTitle(
                  currentCycle.year,
                  currentCycle.month1Based,
                  lang
                ),
                subtitle: `${localizeRangeShort(
                  currentCycle.periodStart,
                  currentCycle.periodEnd,
                  lang
                )} · ${currentCycle.dates.length}d · ${t(lang, 'liveEstimate')}`,
                basicSalary: currentBreakdown.basicSalary,
                houseRent: currentBreakdown.houseRent,
                medicalAllowance: currentBreakdown.medicalAllowance,
                otherAllowance: currentBreakdown.otherFixedAllowance,
                attendanceBonus: currentBreakdown.attendanceBonusEarned,
                oneTimeBonus: currentBreakdown.oneTimeBonus,
                oneTimeBonusLabel: currentBreakdown.oneTimeBonusLabel,
                otHours: currentBreakdown.otHours,
                otRate: currentBreakdown.otRate,
                otAmount: currentBreakdown.otAmount,
                transportAmount: currentBreakdown.transportAmount,
                foodAmount: currentBreakdown.foodAmount,
                grossEarnings: currentBreakdown.grossEarnings,
                absentDays: currentBreakdown.absentDays,
                absentDeduction: currentBreakdown.absentDeduction,
                absentFormula: currentBreakdown.absentFormulaLabel,
                taxDeduction: currentBreakdown.taxDeduction,
                fixedDeduction: currentBreakdown.fixedDeduction,
                advanceDeduction: currentBreakdown.advanceDeduction,
                advanceLabel: currentBreakdown.advanceLabel,
                totalDeductions: currentBreakdown.totalDeductions,
                netPayable: currentBreakdown.netPayable,
                workingDays: currentBreakdown.workingDays,
                weeklyOffDays: currentBreakdown.weeklyOffDays,
                holidayDays: currentBreakdown.holidayDays,
                cOffDays: currentBreakdown.cOffDays,
                lateDays: currentBreakdown.lateDays,
              })}

              {/* Quick action bar: Print PDF + Bonus/Advance editor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onPrintPayslip(buildPrintableFromCurrent())}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>{t(lang, 'printSavePdf')}</span>
                </button>
                {onSaveMonthlyAdjustment && (
                  <button
                    type="button"
                    onClick={() => setShowAdjEditor((prev) => !prev)}
                    className="w-full min-h-[46px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Gift className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>{t(lang, 'editBonusAdvance')}</span>
                  </button>
                )}
              </div>

              {showAdjEditor && onSaveMonthlyAdjustment && (
                <form
                  onSubmit={handleSaveCurrentAdjustment}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {t(lang, 'monthlyAdjustmentsTitle')}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t(lang, 'monthlyAdjustmentsSubtitle')}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <BufferedNumberInput
                      label={`${t(lang, 'oneTimeBonus')} (${symbol})`}
                      value={adjBonus}
                      onChange={setAdjBonus}
                    />
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {t(lang, 'bonusLabelField')}
                      </span>
                      <input
                        type="text"
                        maxLength={60}
                        placeholder={t(lang, 'bonusPlaceholder')}
                        value={adjBonusLabel}
                        onChange={(e) => setAdjBonusLabel(e.target.value)}
                        className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                      />
                    </label>
                    <BufferedNumberInput
                      label={`${t(lang, 'salaryAdvance')} (${symbol})`}
                      value={adjAdvance}
                      onChange={setAdjAdvance}
                    />
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {t(lang, 'advanceLabelField')}
                      </span>
                      <input
                        type="text"
                        maxLength={60}
                        placeholder={t(lang, 'advancePlaceholder')}
                        value={adjAdvanceLabel}
                        onChange={(e) => setAdjAdvanceLabel(e.target.value)}
                        className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAdjEditor(false)}
                      className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                    >
                      {t(lang, 'cancel')}
                    </button>
                    <button
                      type="submit"
                      className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                    >
                      {t(lang, 'saveAdjustments')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : view === 'trend' ? (
            <div className="space-y-6">
              <SalaryTrendChart
                payslips={sortedPayslips}
                currencySymbol={symbol}
                lang={lang}
                privacyHidden={privacyHidden}
                liveCurrentPoint={
                  currentBreakdown.netPayable > 0
                    ? {
                        monthOrder: currentCycle.monthOrder,
                        monthTitle: currentCycle.monthTitle,
                        netPayable: currentBreakdown.netPayable,
                      }
                    : null
                }
              />
              {sortedPayslips.length > 0 && (
                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t(lang, 'averageSavedNet')}
                    </p>
                    <p className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-slate-100">
                      {fmtMoney(avgNetPay)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t(lang, 'highestSavedMonth')}
                    </p>
                    <p className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-slate-100">
                      {fmtMoney(maxNetPay)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(lang, 'tapMonthToInspect')}
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddForm((prev) => !prev)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showAddForm ? t(lang, 'cancel') : t(lang, 'addMonth')}</span>
                </button>
              </div>

              {showAddForm && (
                <form
                  onSubmit={handleManualSubmit}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3"
                >
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {t(lang, 'logMonthlyPayslip')}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <label className="block col-span-2 sm:col-span-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t(lang, 'monthLabel')}
                      </span>
                      <input
                        type="month"
                        value={manualMonth}
                        onChange={(e) => setManualMonth(e.target.value)}
                        required
                        className="mt-1 w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t(lang, 'workingDays')}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="31"
                        value={manualWorking}
                        onChange={(e) => setManualWorking(e.target.value)}
                        className="mt-1 w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t(lang, 'overtimeHours')}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={manualOt}
                        onChange={(e) => setManualOt(e.target.value)}
                        className="mt-1 w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t(lang, 'absentDays')}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="31"
                        value={manualAbsent}
                        onChange={(e) => setManualAbsent(e.target.value)}
                        className="mt-1 w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t(lang, 'weeklyOff')}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="10"
                        value={manualOff}
                        onChange={(e) => setManualOff(e.target.value)}
                        className="mt-1 w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t(lang, 'holidays')}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="15"
                        value={manualHoliday}
                        onChange={(e) => setManualHoliday(e.target.value)}
                        className="mt-1 w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        C-Off / Late
                      </span>
                      <div className="mt-1 grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          placeholder="C-Off"
                          value={manualCoff}
                          onChange={(e) => setManualCoff(e.target.value)}
                          className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          placeholder="Late"
                          value={manualLate}
                          onChange={(e) => setManualLate(e.target.value)}
                          className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t(lang, 'noteOptional')}
                      </span>
                      <input
                        type="text"
                        placeholder={t(lang, 'optional')}
                        value={manualNote}
                        onChange={(e) => setManualNote(e.target.value)}
                        className="mt-1 w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[44px] rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors"
                  >
                    {t(lang, 'savePayslip')}
                  </button>
                </form>
              )}

              {sortedPayslips.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 text-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {t(lang, 'emptyPayslipsTitle')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t(lang, 'emptyPayslipsHint')}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                  {sortedPayslips.map((slip) => (
                    <div
                      key={slip.monthOrder}
                      className="flex items-center justify-between gap-2 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => setInspectSlip(slip)}
                        className="flex-1 min-w-0 text-left py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors px-1 -mx-1"
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {localizeMonthTitleFromOrder(
                              slip.monthOrder,
                              slip.monthTitle,
                              lang
                            )}
                          </span>
                          <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                            {fmtMoney(slip.netPayable)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          <span>Work {slip.workingDays}d</span>
                          <span aria-hidden="true">·</span>
                          <span>OT {slip.otHours}h</span>
                          {(slip.oneTimeBonus ?? 0) > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 dark:text-emerald-400">
                                +{fmtMoney(slip.oneTimeBonus ?? 0)}
                              </span>
                            </>
                          )}
                          {slip.totalDeductions > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Ded. {fmtMoney(slip.totalDeductions)}</span>
                            </>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onPrintPayslip(buildPrintableFromSlip(slip))}
                        aria-label={`Print ${slip.monthTitle} payslip`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      >
                        <Printer className="w-4 h-4" />
                      </button>

                      {confirmDeleteMonth === slip.monthOrder ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onDeletePayslip(slip.monthOrder);
                              setConfirmDeleteMonth(null);
                            }}
                            className="min-h-[36px] px-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium"
                          >
                            {t(lang, 'remove')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMonth(null)}
                            className="min-h-[36px] px-2 rounded-lg text-xs text-slate-500"
                          >
                            {t(lang, 'cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMonth(slip.monthOrder)}
                          aria-label={`Delete ${slip.monthTitle} payslip`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const LineRow: React.FC<{ label: string; value: string; accent?: boolean }> = ({
  label,
  value,
  accent = false,
}) => (
  <div className="flex items-center justify-between gap-4 text-slate-700 dark:text-slate-300">
    <span>{label}</span>
    <span
      className={`font-mono tabular-nums ${
        accent
          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
          : 'text-slate-900 dark:text-slate-100'
      }`}
    >
      {value}
    </span>
  </div>
);
