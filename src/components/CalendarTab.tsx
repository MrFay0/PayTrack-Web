import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Save,
  Check,
  Copy,
  Minus,
  Plus,
  Calendar as CalendarIcon,
  X,
} from 'lucide-react';
import type {
  AttendanceDay,
  AttendanceStatus,
  GovtHoliday,
  PayrollConfig,
  Payslip,
  SalaryRevision,
} from '../types/payroll';
import {
  buildPayslipFromBreakdown,
  calculateCycleFromCalendar,
  currentCycleForToday,
  formatCurrency,
  formatRangeShort,
  formatShortDisplayDate,
  generateCycle,
  parseDateKey,
  shiftMonth,
  todayDateKey,
} from '../lib/payroll';
import {
  getCycleForDateKey,
  getEffectiveAttendanceDay,
  getMonthSaveState,
  shiftDateKey,
} from '../lib/uxHelpers';
import { BufferedNumberInput } from './BufferedNumberInput';

interface CalendarTabProps {
  config: PayrollConfig;
  revisions: SalaryRevision[];
  payslips: Payslip[];
  attendance: Record<string, AttendanceDay>;
  holidays: Record<string, GovtHoliday>;
  targetMonthOrder?: number | null;
  onConsumeTargetMonth?: () => void;
  onSaveAttendanceDay: (day: AttendanceDay) => void;
  onSaveMonthPayslip: (slip: Payslip) => void;
  onYearViewed: (year: number) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const STATUS_OPTIONS: {
  value: AttendanceStatus;
  label: string;
  short: string;
}[] = [
  { value: 'PRESENT', label: 'Present', short: 'P' },
  { value: 'BASIC_ABSENT', label: 'Absent', short: 'Abs' },
  { value: 'FRIDAY', label: 'Off', short: 'Off' },
  { value: 'HOLIDAY', label: 'Holiday', short: 'Hol' },
  { value: 'COFF', label: 'C-Off', short: 'C-Off' },
  { value: 'LATE', label: 'Late', short: 'Late' },
];

export const CalendarTab: React.FC<CalendarTabProps> = ({
  config,
  revisions,
  payslips,
  attendance,
  holidays,
  targetMonthOrder,
  onConsumeTargetMonth,
  onSaveAttendanceDay,
  onSaveMonthPayslip,
  onYearViewed,
}) => {
  const todayKey = todayDateKey();
  const defaultPeriod = useMemo(
    () => currentCycleForToday(config.cycleStartDay),
    [config.cycleStartDay]
  );

  const [viewYear, setViewYear] = useState(defaultPeriod.year);
  const [viewMonth, setViewMonth] = useState(defaultPeriod.month1Based);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(todayKey);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Allow jumping straight to a specific month from BreakdownDrawer saved slips
  useEffect(() => {
    if (!targetMonthOrder) return;
    const year = Math.floor(targetMonthOrder / 100);
    const month1Based = targetMonthOrder % 100;
    if (year >= 2000 && year <= 2100 && month1Based >= 1 && month1Based <= 12) {
      setViewYear(year);
      setViewMonth(month1Based);
      onYearViewed(year);
    }
    onConsumeTargetMonth?.();
  }, [targetMonthOrder, onYearViewed, onConsumeTargetMonth]);

  // Escape closes mobile day editor sheet cleanly
  useEffect(() => {
    if (!mobileSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSheetOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSheetOpen]);

  const cycle = useMemo(
    () => generateCycle(viewYear, viewMonth, config.cycleStartDay),
    [viewYear, viewMonth, config.cycleStartDay]
  );

  const { config: effectiveConfig, breakdown } = useMemo(
    () =>
      calculateCycleFromCalendar(
        cycle,
        config,
        revisions,
        attendance,
        holidays
      ),
    [cycle, config, revisions, attendance, holidays]
  );

  const saveState = useMemo(
    () => getMonthSaveState(cycle.monthOrder, breakdown, payslips),
    [cycle.monthOrder, breakdown, payslips]
  );

  const isViewingCurrentCycle =
    viewYear === defaultPeriod.year && viewMonth === defaultPeriod.month1Based;

  const navigateMonth = (delta: number) => {
    const next = shiftMonth(viewYear, viewMonth, delta);
    setViewYear(next.year);
    setViewMonth(next.month1Based);
    onYearViewed(next.year);
  };

  const jumpToToday = () => {
    setViewYear(defaultPeriod.year);
    setViewMonth(defaultPeriod.month1Based);
    setSelectedDateKey(todayKey);
    onYearViewed(defaultPeriod.year);
  };

  const handleMonthPickerChange = (val: string) => {
    const [yStr, mStr] = val.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12) {
      setViewYear(y);
      setViewMonth(m);
      onYearViewed(y);
    }
  };

  const activeDateKey =
    selectedDateKey && cycle.dates.includes(selectedDateKey)
      ? selectedDateKey
      : cycle.dates.includes(todayKey)
        ? todayKey
        : cycle.dates[0];

  const getEffectiveDay = (dateKey: string): AttendanceDay =>
    getEffectiveAttendanceDay(dateKey, effectiveConfig, attendance, holidays);

  const selectedDay = getEffectiveDay(activeDateKey);
  const selectedHoliday = holidays[activeDateKey];

  const prevDateKey = shiftDateKey(activeDateKey, -1);
  const prevDay = getEffectiveDay(prevDateKey);

  const stepSelectedDay = (deltaDays: -1 | 1) => {
    const nextKey = shiftDateKey(activeDateKey, deltaDays);
    const targetCycle = getCycleForDateKey(nextKey, config.cycleStartDay);
    if (targetCycle.year !== viewYear || targetCycle.month1Based !== viewMonth) {
      setViewYear(targetCycle.year);
      setViewMonth(targetCycle.month1Based);
      onYearViewed(targetCycle.year);
    }
    setSelectedDateKey(nextKey);
  };

  const updateSelectedDay = (patch: Partial<AttendanceDay>) => {
    const next: AttendanceDay = {
      ...selectedDay,
      ...patch,
      dateKey: activeDateKey,
      otHours: Math.max(0, Math.min(24, Number(patch.otHours ?? selectedDay.otHours) || 0)),
      updatedAt: Date.now(),
    };
    onSaveAttendanceDay(next);
  };

  const handleSaveMonth = () => {
    const slip = buildPayslipFromBreakdown(cycle, effectiveConfig, breakdown);
    onSaveMonthPayslip(slip);
  };

  const leadingBlanks = cycle.firstDayOfWeek;
  const monthInputValue = `${viewYear}-${String(viewMonth).padStart(2, '0')}`;

  const renderDayEditorContent = () => (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => stepSelectedDay(-1)}
              aria-label="Previous day"
              className="min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex-1 px-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {formatShortDisplayDate(activeDateKey)}
              </p>
              {selectedHoliday ? (
                <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-400 truncate">
                  {selectedHoliday.name} · {selectedHoliday.type}
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {activeDateKey === todayKey ? 'Today' : 'Tap status or log overtime'}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => stepSelectedDay(1)}
              aria-label="Next day"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
        {mobileSheetOpen && (
          <button
            type="button"
            onClick={() => setMobileSheetOpen(false)}
            aria-label="Close day editor"
            className="lg:hidden min-h-[40px] min-w-[40px] -mr-1 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Status selector */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Attendance Status
        </p>
        <div className="grid grid-cols-3 gap-2">
          {STATUS_OPTIONS.map((opt) => {
            const active = selectedDay.status === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => updateSelectedDay({ status: opt.value })}
                className={`min-h-[44px] px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap border ${
                  active
                    ? opt.value === 'PRESENT' || opt.value === 'HOLIDAY' || opt.value === 'COFF'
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
      </div>

      {/* Overtime Hours */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Overtime Hours
          </p>
          <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
            {formatCurrency(selectedDay.otHours * breakdown.otRate, effectiveConfig.currencySymbol)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              updateSelectedDay({
                otHours: Math.max(0, Math.round((selectedDay.otHours - 0.5) * 10) / 10),
              })
            }
            aria-label="Decrease overtime by 0.5 hours"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Minus className="w-4 h-4" />
          </button>

          <BufferedNumberInput
            ariaLabel="Overtime hours"
            value={selectedDay.otHours}
            min={0}
            max={24}
            onChange={(val) => updateSelectedDay({ otHours: val })}
            inputClassName="flex-1 min-w-0 h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
          />

          <button
            type="button"
            onClick={() =>
              updateSelectedDay({
                otHours: Math.min(24, Math.round((selectedDay.otHours + 0.5) * 10) / 10),
              })
            }
            aria-label="Increase overtime by 0.5 hours"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {[0, 1, 2, 3, 4].map((hrs) => (
            <button
              key={hrs}
              type="button"
              onClick={() => updateSelectedDay({ otHours: hrs })}
              className={`min-h-[40px] rounded-lg font-mono tabular-nums text-xs font-medium transition-colors ${
                selectedDay.otHours === hrs
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
            >
              {hrs}h
            </button>
          ))}
        </div>

        {prevDay.otHours > 0 && prevDay.otHours !== selectedDay.otHours && (
          <button
            type="button"
            onClick={() => updateSelectedDay({ otHours: prevDay.otHours })}
            className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Copy previous day&apos;s OT (+{prevDay.otHours}h)</span>
          </button>
        )}
      </div>

      {/* Note */}
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Note (optional)
        </span>
        <input
          type="text"
          maxLength={200}
          placeholder="Shift note, festival, or reminder"
          value={selectedDay.note}
          onChange={(e) => updateSelectedDay({ note: e.target.value })}
          className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
        />
      </label>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Calendar Card */}
      <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
        {/* Month navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigateMonth(-1)}
              aria-label="Previous month"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <label className="relative inline-flex items-center gap-2 min-h-[44px] px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              <span className="text-base font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {cycle.monthTitle}
              </span>
              <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="month"
                value={monthInputValue}
                onChange={(e) => handleMonthPickerChange(e.target.value)}
                aria-label="Select month and year"
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </label>

            <button
              type="button"
              onClick={() => navigateMonth(1)}
              aria-label="Next month"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            {!isViewingCurrentCycle && (
              <button
                type="button"
                onClick={jumpToToday}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/40 whitespace-nowrap"
              >
                Today
              </button>
            )}
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {formatRangeShort(cycle.periodStart, cycle.periodEnd)}
            </span>
          </div>
        </div>

        {/* Weekday header */}
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-1 text-[11px] font-medium text-slate-400 dark:text-slate-500"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Date grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: leadingBlanks }).map((_, i) => (
            <div key={`blank-${i}`} className="min-h-[54px]" aria-hidden="true" />
          ))}

          {cycle.dates.map((dateKey) => {
            const d = parseDateKey(dateKey);
            const dayNum = d.getDate();
            const entry = getEffectiveDay(dateKey);
            const isToday = dateKey === todayKey;
            const isSelected = dateKey === activeDateKey;
            const isHolidayDate = Boolean(holidays[dateKey]);

            const statusShort =
              STATUS_OPTIONS.find((o) => o.value === entry.status)?.short || 'P';

            // Clean, calm visual states — muted slate for Absent, emerald for Holiday/OT
            const cellStyle =
              entry.status === 'HOLIDAY'
                ? 'bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200 border-emerald-200/70 dark:border-emerald-900/60'
                : entry.status === 'FRIDAY'
                  ? 'bg-slate-100/80 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200/60 dark:border-slate-800'
                  : entry.status === 'BASIC_ABSENT'
                    ? 'bg-slate-200/70 dark:bg-slate-800/90 text-slate-600 dark:text-slate-400 border-slate-300/70 dark:border-slate-700'
                    : entry.status === 'COFF'
                      ? 'bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200 border-sky-200/60 dark:border-sky-900/50'
                      : entry.status === 'LATE'
                        ? 'bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 border-amber-200/60 dark:border-amber-900/50'
                        : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200/70 dark:border-slate-800';

            return (
              <button
                key={dateKey}
                type="button"
                onClick={() => {
                  setSelectedDateKey(dateKey);
                  setMobileSheetOpen(true);
                }}
                aria-label={`${formatShortDisplayDate(dateKey)}, ${entry.status}${entry.otHours > 0 ? `, ${entry.otHours} hours overtime` : ''}`}
                className={`relative min-h-[56px] sm:min-h-[64px] rounded-xl border p-1.5 flex flex-col items-center justify-between transition-all active:scale-[0.97] ${cellStyle} ${
                  isSelected
                    ? 'ring-2 ring-emerald-600 dark:ring-emerald-400 ring-offset-1 ring-offset-white dark:ring-offset-slate-900'
                    : isToday
                      ? 'ring-1 ring-slate-900 dark:ring-slate-200'
                      : 'hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="w-full flex items-center justify-between px-0.5">
                  <span
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      isToday
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : ''
                    }`}
                  >
                    {dayNum}
                  </span>
                  {isHolidayDate && (
                    <span
                      className="text-[9px] font-medium text-emerald-700 dark:text-emerald-400"
                      title={holidays[dateKey]?.name}
                    >
                      BD
                    </span>
                  )}
                </div>

                <div className="flex flex-col items-center leading-tight">
                  <span className="text-[10px] opacity-75 font-medium">
                    {statusShort}
                  </span>
                  {entry.otHours > 0 && (
                    <span className="font-mono tabular-nums text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                      +{entry.otHours}h
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Cycle Summary & Save Month action */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>Work {breakdown.workingDays}d</span>
              <span aria-hidden="true">·</span>
              <span>Off {breakdown.weeklyOffDays}d</span>
              <span aria-hidden="true">·</span>
              <span>Hol {breakdown.holidayDays}d</span>
              {breakdown.cOffDays > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>C-Off {breakdown.cOffDays}d</span>
                </>
              )}
              {breakdown.absentDays > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Abs {breakdown.absentDays}d</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>OT {breakdown.otHours}h</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Estimated Net:{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatCurrency(breakdown.netPayable, effectiveConfig.currencySymbol)}
                </span>
              </p>
              <span aria-hidden="true" className="text-xs text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span
                className={`text-xs font-medium ${
                  saveState === 'saved'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : saveState === 'outdated'
                      ? 'text-slate-700 dark:text-slate-200'
                      : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {saveState === 'saved'
                  ? 'Saved · Up to date'
                  : saveState === 'outdated'
                    ? 'Updated since last save'
                    : 'Not saved yet'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveMonth}
            className={`min-h-[48px] px-5 py-2.5 rounded-2xl text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 ${
              saveState === 'saved'
                ? 'border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {saveState === 'saved' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <Save className="w-4 h-4 shrink-0" />
            )}
            <span>
              {saveState === 'saved'
                ? 'Saved to Overview'
                : saveState === 'outdated'
                  ? 'Update Saved Month'
                  : 'Save Month to Overview'}
            </span>
          </button>
        </div>
      </div>

      {/* Desktop persistent Day Editor panel */}
      <aside className="hidden lg:block lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sticky top-20">
        {renderDayEditorContent()}
      </aside>

      {/* Mobile Bottom Sheet Day Editor */}
      {mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-slate-950/45 backdrop-blur-xs"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-5 pb-safe shadow-2xl max-h-[85dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700 mx-auto mb-4" />
            {renderDayEditorContent()}
            <button
              type="button"
              onClick={() => setMobileSheetOpen(false)}
              className="mt-5 w-full min-h-[46px] rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
