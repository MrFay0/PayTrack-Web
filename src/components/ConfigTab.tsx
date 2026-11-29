import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  TrendingUp,
  Trash2,
  RefreshCw,
  Check,
  X,
} from 'lucide-react';
import type {
  AbsentRule,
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

interface ConfigTabProps {
  config: PayrollConfig;
  revisions: SalaryRevision[];
  holidayCount: number;
  holidaySyncStatus: string;
  onSaveConfig: (updated: PayrollConfig) => void;
  onScheduleSalaryChange: (revision: SalaryRevision) => void;
  onDeleteSalaryRevision: (effectiveMonthOrder: number) => void;
  onRefreshHolidays: () => void;
  onClearLocalRecords: () => void;
}

const CURRENCIES = ['৳', '$', '€', '£', '₹', 'AED', 'SAR'];

export const ConfigTab: React.FC<ConfigTabProps> = ({
  config,
  revisions,
  holidayCount,
  holidaySyncStatus,
  onSaveConfig,
  onScheduleSalaryChange,
  onDeleteSalaryRevision,
  onRefreshHolidays,
  onClearLocalRecords,
}) => {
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
  const [raiseBasic, setRaiseBasic] = useState(String(config.basicSalary));
  const [raiseHouseRent, setRaiseHouseRent] = useState(String(config.houseRent));
  const [raiseMedical, setRaiseMedical] = useState(String(config.medicalAllowance));
  const [raiseOther, setRaiseOther] = useState(String(config.otherFixedAllowance));
  const [raiseNote, setRaiseNote] = useState('Annual increment');

  useEffect(() => {
    setForm(config);
    setUseAutoOt(config.otDivisor > 0);
  }, [config]);

  const liveFixedGross = getFixedGross(form);
  const liveEffectiveOt = getEffectiveOtRate({
    basicSalary: form.basicSalary,
    otDivisor: useAutoOt ? Math.max(1, form.otDivisor || 104) : 0,
    customOtRate: form.customOtRate,
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig({
      ...form,
      companyName: form.companyName.trim() || 'My Company',
      cycleStartDay: Math.max(1, Math.min(28, Math.round(form.cycleStartDay || 1))),
      otDivisor: useAutoOt ? Math.max(1, form.otDivisor || 104) : 0,
      taxPercent: Math.max(0, Math.min(60, form.taxPercent || 0)),
      updatedAt: Date.now(),
    });
  };

  const openRaiseModal = () => {
    setRaiseBasic(String(form.basicSalary));
    setRaiseHouseRent(String(form.houseRent));
    setRaiseMedical(String(form.medicalAllowance));
    setRaiseOther(String(form.otherFixedAllowance));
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
    const basic = Math.max(0, Number(raiseBasic) || 0);
    const houseRent = Math.max(0, Number(raiseHouseRent) || 0);
    const medical = Math.max(0, Number(raiseMedical) || 0);
    const other = Math.max(0, Number(raiseOther) || 0);

    onScheduleSalaryChange({
      effectiveMonthOrder: targetCycle.monthOrder,
      effectiveLabel: targetCycle.monthTitle,
      basicSalary: round2(basic),
      houseRent: round2(houseRent),
      medicalAllowance: round2(medical),
      otherFixedAllowance: round2(other),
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
    <form onSubmit={handleSave} className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Card 1: Salary Structure & Scheduled Raises */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Salary Structure
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Updating your salary never alters past saved payslips.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput
              label="Company"
              value={form.companyName}
              onChange={(v) => setForm((f) => ({ ...f, companyName: v }))}
            />
            <TextInput
              label="Your Name"
              value={form.employeeName}
              placeholder="Optional"
              onChange={(v) => setForm((f) => ({ ...f, employeeName: v }))}
            />
          </div>

          {/* Currency selector */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Currency
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CURRENCIES.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, currencySymbol: sym }))}
                  className={`min-h-[38px] px-3 rounded-xl font-mono text-xs font-semibold transition-colors border ${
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
            <NumberInput
              label={`Basic (${form.currencySymbol})`}
              value={form.basicSalary}
              onChange={(v) => setForm((f) => ({ ...f, basicSalary: v }))}
            />
            <NumberInput
              label={`House Rent (${form.currencySymbol})`}
              value={form.houseRent}
              onChange={(v) => setForm((f) => ({ ...f, houseRent: v }))}
            />
            <NumberInput
              label={`Medical (${form.currencySymbol})`}
              value={form.medicalAllowance}
              onChange={(v) => setForm((f) => ({ ...f, medicalAllowance: v }))}
            />
            <NumberInput
              label={`Other (${form.currencySymbol})`}
              value={form.otherFixedAllowance}
              onChange={(v) => setForm((f) => ({ ...f, otherFixedAllowance: v }))}
            />
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Fixed Monthly Salary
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
              <span>Schedule Salary Change / Raise</span>
            </button>

            {revisions.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Scheduled Salary Changes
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
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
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
              Pay Cycle & Overtime
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Cut-off day, weekly off, overtime rate, and daily allowances.
            </p>
          </div>

          {/* Cycle Start Day */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pay Cycle Start Day
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, cycleStartDay: 1 }))}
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
                onClick={() => setForm((f) => ({ ...f, cycleStartDay: 26 }))}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                  form.cycleStartDay === 26
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                26th–25th
              </button>
              <input
                type="number"
                min={1}
                max={28}
                value={form.cycleStartDay}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    cycleStartDay: Math.max(1, Math.min(28, Number(e.target.value) || 1)),
                  }))
                }
                aria-label="Custom cycle start day"
                className="h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-center font-mono text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Weekly Off Day */}
          <div className="space-y-2">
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
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, weeklyOffDay: key }))}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                    form.weeklyOffDay === key
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* OT Rate mode */}
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Overtime Rate
              </span>
              <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(liveEffectiveOt, form.currencySymbol)}/hr
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setUseAutoOt(true);
                  setForm((f) => ({
                    ...f,
                    otDivisor: f.otDivisor > 0 ? f.otDivisor : 104,
                  }));
                }}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                  useAutoOt
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                Auto (Basic ÷ {form.otDivisor || 104})
              </button>
              <button
                type="button"
                onClick={() => {
                  setUseAutoOt(false);
                  setForm((f) => ({ ...f, otDivisor: 0 }));
                }}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                  !useAutoOt
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                Custom OT Rate
              </button>
            </div>

            {useAutoOt ? (
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <NumberInput
                    label="Divisor"
                    value={form.otDivisor || 104}
                    onChange={(v) => setForm((f) => ({ ...f, otDivisor: v }))}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, otDivisor: 104 }))}
                  className={`mt-5 min-h-[42px] px-3 rounded-xl font-mono text-xs font-medium border whitespace-nowrap ${
                    form.otDivisor === 104
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ÷104 (2×)
                </button>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, otDivisor: 208 }))}
                  className={`mt-5 min-h-[42px] px-3 rounded-xl font-mono text-xs font-medium border whitespace-nowrap ${
                    form.otDivisor === 208
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ÷208 (1×)
                </button>
              </div>
            ) : (
              <NumberInput
                label={`Hourly OT Rate (${form.currencySymbol}/hr)`}
                value={form.customOtRate}
                onChange={(v) => setForm((f) => ({ ...f, customOtRate: v }))}
              />
            )}
          </div>

          {/* Transport & Food */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <NumberInput
              label={`Transport (${form.currencySymbol}/${form.transportMode === 'MONTHLY' ? 'mo' : 'day'})`}
              value={form.transportRate}
              onChange={(v) => setForm((f) => ({ ...f, transportRate: v }))}
            />
            <NumberInput
              label={`Food (${form.currencySymbol}/${form.foodMode === 'MONTHLY' ? 'mo' : 'day'})`}
              value={form.foodRate}
              onChange={(v) => setForm((f) => ({ ...f, foodRate: v }))}
            />
          </div>
        </section>
      </div>

      {/* Collapsible More Settings */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowMore((prev) => !prev)}
          className="w-full min-h-[60px] px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              More Settings
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Optional deductions, quick templates, allowances & Bangladesh holidays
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
                Quick Templates
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {PAYROLL_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      const next = tpl.apply(form);
                      setForm(next);
                      setUseAutoOt(next.otDivisor > 0);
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
                label="Staff ID"
                value={form.employeeId}
                placeholder="Optional"
                onChange={(v) => setForm((f) => ({ ...f, employeeId: v }))}
              />
              <TextInput
                label="Role / Title"
                value={form.designation}
                onChange={(v) => setForm((f) => ({ ...f, designation: v }))}
              />
              <NumberInput
                label={`Attendance Bonus (${form.currencySymbol})`}
                value={form.attendanceBonus}
                onChange={(v) => setForm((f) => ({ ...f, attendanceBonus: v }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    transportMode: f.transportMode === 'DAILY' ? 'MONTHLY' : 'DAILY',
                  }))
                }
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Transport: {form.transportMode === 'DAILY' ? 'Per Working Day' : 'Fixed Monthly'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    foodMode: f.foodMode === 'DAILY' ? 'MONTHLY' : 'DAILY',
                  }))
                }
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Food: {form.foodMode === 'DAILY' ? 'Per Working Day' : 'Fixed Monthly'}
              </button>
            </div>

            {/* Optional Deductions (quiet muted design) */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Optional Deductions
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
                    onClick={() => setForm((f) => ({ ...f, absentRule: key }))}
                    className={`min-h-[42px] px-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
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
                <NumberInput
                  label="Tax / PF (%)"
                  value={form.taxPercent}
                  onChange={(v) => setForm((f) => ({ ...f, taxPercent: v }))}
                />
                <NumberInput
                  label={`Fixed Deduction (${form.currencySymbol})`}
                  value={form.fixedDeduction}
                  onChange={(v) => setForm((f) => ({ ...f, fixedDeduction: v }))}
                />
              </div>
            </div>

            {/* Bangladesh Govt Holidays */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Bangladesh Public Holidays
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {holidayCount} offline Gazette dates cached · {holidaySyncStatus}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.autoSyncBdHolidays}
                  onClick={() =>
                    setForm((f) => ({ ...f, autoSyncBdHolidays: !f.autoSyncBdHolidays }))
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
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Online Holidays</span>
              </button>
            </div>

            {/* Clear local records */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Reset Local History
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Clear saved payslips and calendar logs on this device
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowClearModal(true)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Clear Data
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Primary Save Button */}
      <button
        type="submit"
        className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.98] transition-all"
      >
        <Check className="w-4 h-4 shrink-0" />
        <span>Save Settings</span>
      </button>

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
                Schedule Salary Change
              </h3>
              <button
                type="button"
                onClick={() => setShowRaiseModal(false)}
                aria-label="Close modal"
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Effective From
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['this', 'This Month'],
                      ['next', 'Next Month'],
                      ['custom', 'Custom'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setRaiseMode(id)}
                      className={`min-h-[42px] px-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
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
                <label className="block">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    New Basic ({form.currencySymbol})
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={raiseBasic}
                    onChange={(e) => setRaiseBasic(e.target.value)}
                    className="mt-1 w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    House Rent ({form.currencySymbol})
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={raiseHouseRent}
                    onChange={(e) => setRaiseHouseRent(e.target.value)}
                    className="mt-1 w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Medical ({form.currencySymbol})
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={raiseMedical}
                    onChange={(e) => setRaiseMedical(e.target.value)}
                    className="mt-1 w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Other ({form.currencySymbol})
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={raiseOther}
                    onChange={(e) => setRaiseOther(e.target.value)}
                    className="mt-1 w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs text-slate-500 dark:text-slate-400">Note</span>
                <input
                  type="text"
                  value={raiseNote}
                  onChange={(e) => setRaiseNote(e.target.value)}
                  placeholder="Annual increment or promotion"
                  className="mt-1 w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Past payslips remain untouched. Calendar cycles from the selected month onward will use this new salary automatically.
              </p>

              <button
                type="button"
                onClick={handleScheduleRaiseSubmit}
                className="w-full min-h-[46px] rounded-2xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
              >
                Save Scheduled Change
              </button>
            </div>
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
              Clear local payslips & calendar?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              This removes saved payslips and daily attendance logs from this device. Your salary configuration stays intact.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                className="min-h-[42px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearLocalRecords();
                  setShowClearModal(false);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold"
              >
                Clear Records
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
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

const NumberInput: React.FC<{
  label: string;
  value: number;
  onChange: (val: number) => void;
}> = ({ label, value, onChange }) => (
  <label className="block space-y-1">
    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
      {label}
    </span>
    <input
      type="number"
      inputMode="decimal"
      step="any"
      min="0"
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
      className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono tabular-nums text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
    />
  </label>
);
