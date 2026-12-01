import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Save,
  Check,
  Copy,
  Minus,
  Plus,
  Calendar as CalendarIcon,
  CalendarRange,
  Gift,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  AttendanceDay,
  AttendanceStatus,
  GovtHoliday,
  MonthlyAdjustment,
  PayrollConfig,
  Payslip,
  SalaryRevision,
} from '../types/payroll';
import {
  buildPayslipFromBreakdown,
  calculateCycleFromCalendar,
  currentCycleForToday,
  generateCycle,
  parseDateKey,
  shiftMonth,
  todayDateKey,
} from '../lib/payroll';
import {
  detectHorizontalSwipe,
  getCycleForDateKey,
  getEffectiveAttendanceDay,
  getMonthSaveState,
  getWeekDatesInCycle,
  shiftDateKey,
} from '../lib/uxHelpers';
import {
  formatDisplayCurrency,
  getAttendanceStatusLabel,
  getAttendanceStatusShort,
  getWeekdayLabels,
  localizeDayPillDate,
  localizeMonthTitle,
  localizeRangeShort,
  localizeShortDisplayDate,
  t,
} from '../lib/i18n';
import { BufferedNumberInput } from './BufferedNumberInput';

interface CalendarTabProps {
  config: PayrollConfig;
  revisions: SalaryRevision[];
  payslips: Payslip[];
  attendance: Record<string, AttendanceDay>;
  monthlyAdjustments: Record<number, MonthlyAdjustment>;
  holidays: Record<string, GovtHoliday>;
  lang: AppLanguage;
  privacyHidden: boolean;
  targetMonthOrder?: number | null;
  onConsumeTargetMonth?: () => void;
  onSaveAttendanceDay: (day: AttendanceDay) => void;
  onBatchSaveAttendanceDays: (days: AttendanceDay[]) => void;
  onSaveMonthlyAdjustment: (adjustment: MonthlyAdjustment) => void;
  onSaveMonthPayslip: (slip: Payslip) => void;
  onYearViewed: (year: number) => void;
}

const STATUS_VALUES: AttendanceStatus[] = [
  'PRESENT',
  'BASIC_ABSENT',
  'FRIDAY',
  'HOLIDAY',
  'COFF',
  'LATE',
];

export const CalendarTab: React.FC<CalendarTabProps> = ({
  config,
  revisions,
  payslips,
  attendance,
  monthlyAdjustments,
  holidays,
  lang,
  privacyHidden,
  targetMonthOrder,
  onConsumeTargetMonth,
  onSaveAttendanceDay,
  onBatchSaveAttendanceDays,
  onSaveMonthlyAdjustment,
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

  // Batch Week modal state
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchSelectedDates, setBatchSelectedDates] = useState<string[]>([]);
  const [batchStatus, setBatchStatus] = useState<'KEEP' | AttendanceStatus>('PRESENT');
  const [batchOtMode, setBatchOtMode] = useState<'KEEP' | 'SET'>('SET');
  const [batchOtHours, setBatchOtHours] = useState<number>(0);

  // Monthly Bonus & Advance modal state
  const [adjModalOpen, setAdjModalOpen] = useState(false);
  const [adjBonusAmount, setAdjBonusAmount] = useState(0);
  const [adjBonusLabel, setAdjBonusLabel] = useState('');
  const [adjAdvanceAmount, setAdjAdvanceAmount] = useState(0);
  const [adjAdvanceLabel, setAdjAdvanceLabel] = useState('');

  // Horizontal touch swipe tracking for switching months
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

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

  // Escape closes any open modal/sheet cleanly
  useEffect(() => {
    if (!mobileSheetOpen && !batchModalOpen && !adjModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (batchModalOpen) setBatchModalOpen(false);
        else if (adjModalOpen) setAdjModalOpen(false);
        else setMobileSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSheetOpen, batchModalOpen, adjModalOpen]);

  const cycle = useMemo(
    () => generateCycle(viewYear, viewMonth, config.cycleStartDay),
    [viewYear, viewMonth, config.cycleStartDay]
  );

  const cycleAdjustment = monthlyAdjustments[cycle.monthOrder] ?? null;

  const { config: effectiveConfig, breakdown } = useMemo(
    () =>
      calculateCycleFromCalendar(
        cycle,
        config,
        revisions,
        attendance,
        holidays,
        cycleAdjustment
      ),
    [cycle, config, revisions, attendance, holidays, cycleAdjustment]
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

  const activeWeekDates = useMemo(
    () => getWeekDatesInCycle(cycle, activeDateKey),
    [cycle, activeDateKey]
  );

  const offDow =
    effectiveConfig.weeklyOffDay === 'SATURDAY'
      ? 6
      : effectiveConfig.weeklyOffDay === 'SUNDAY'
        ? 0
        : 5;

  const openBatchWeekModal = () => {
    const defaultWorkdays = activeWeekDates.filter(
      (dk) => parseDateKey(dk).getDay() !== offDow
    );
    setBatchSelectedDates(
      defaultWorkdays.length > 0 ? defaultWorkdays : [...activeWeekDates]
    );
    setBatchStatus('KEEP');
    setBatchOtMode('SET');
    setBatchOtHours(selectedDay.otHours > 0 ? selectedDay.otHours : 3);
    setBatchModalOpen(true);
  };

  const handleApplyBatchWeek = (e: React.FormEvent) => {
    e.preventDefault();
    if (batchSelectedDates.length === 0) return;
    const nowTs = Date.now();
    const clampedOt = Math.max(0, Math.min(24, Math.round(batchOtHours * 10) / 10));
    const updates: AttendanceDay[] = batchSelectedDates.map((dk) => {
      const existing = getEffectiveDay(dk);
      return {
        ...existing,
        dateKey: dk,
        status: batchStatus === 'KEEP' ? existing.status : batchStatus,
        otHours: batchOtMode === 'KEEP' ? existing.otHours : clampedOt,
        updatedAt: nowTs,
      };
    });
    onBatchSaveAttendanceDays(updates);
    setBatchModalOpen(false);
  };

  const openAdjustmentsModal = () => {
    setAdjBonusAmount(cycleAdjustment?.bonusAmount ?? 0);
    setAdjBonusLabel(cycleAdjustment?.bonusLabel ?? '');
    setAdjAdvanceAmount(cycleAdjustment?.advanceAmount ?? 0);
    setAdjAdvanceLabel(cycleAdjustment?.advanceLabel ?? '');
    setAdjModalOpen(true);
  };

  const handleSaveAdjustments = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveMonthlyAdjustment({
      monthOrder: cycle.monthOrder,
      bonusAmount: Math.max(0, adjBonusAmount),
      bonusLabel: adjBonusLabel.trim(),
      advanceAmount: Math.max(0, adjAdvanceAmount),
      advanceLabel: adjAdvanceLabel.trim(),
      updatedAt: Date.now(),
    });
    setAdjModalOpen(false);
  };

  const handleClearAdjustments = () => {
    onSaveMonthlyAdjustment({
      monthOrder: cycle.monthOrder,
      bonusAmount: 0,
      bonusLabel: '',
      advanceAmount: 0,
      advanceLabel: '',
      updatedAt: Date.now(),
    });
    setAdjModalOpen(false);
  };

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
      otHours: Math.max(
        0,
        Math.min(24, Number(patch.otHours ?? selectedDay.otHours) || 0)
      ),
      updatedAt: Date.now(),
    };
    onSaveAttendanceDay(next);
  };

  const handleSaveMonth = () => {
    const slip = buildPayslipFromBreakdown(cycle, effectiveConfig, breakdown);
    onSaveMonthPayslip(slip);
  };

  const handleGridTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleGridTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const end = e.changedTouches[0];
    const dir = detectHorizontalSwipe(start.x, start.y, end.clientX, end.clientY);
    if (dir === 'next') navigateMonth(1);
    else if (dir === 'prev') navigateMonth(-1);
  };

  const leadingBlanks = cycle.firstDayOfWeek;
  const monthInputValue = `${viewYear}-${String(viewMonth).padStart(2, '0')}`;
  const weekdays = getWeekdayLabels(lang);
  const symbol = effectiveConfig.currencySymbol;
  const hasActiveAdjustment =
    breakdown.oneTimeBonus > 0 || breakdown.advanceDeduction > 0;

  const renderDayEditorContent = () => (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => stepSelectedDay(-1)}
              aria-label={t(lang, 'previousDay')}
              className="min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex-1 px-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {localizeShortDisplayDate(activeDateKey, lang)}
              </p>
              {selectedHoliday ? (
                <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-400 truncate">
                  {selectedHoliday.name} · {selectedHoliday.type}
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {activeDateKey === todayKey
                    ? t(lang, 'today')
                    : t(lang, 'tapStatusOrOt')}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => stepSelectedDay(1)}
              aria-label={t(lang, 'nextDay')}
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
            aria-label={t(lang, 'closeDayEditor')}
            className="lg:hidden min-h-[40px] min-w-[40px] -mr-1 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Status selector */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {t(lang, 'attendanceStatus')}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {STATUS_VALUES.map((statusVal) => {
            const active = selectedDay.status === statusVal;
            return (
              <button
                key={statusVal}
                type="button"
                aria-pressed={active}
                onClick={() => updateSelectedDay({ status: statusVal })}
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
      </div>

      {/* Overtime Hours */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(lang, 'overtimeHours')}
          </p>
          <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
            {formatDisplayCurrency(
              selectedDay.otHours * breakdown.otRate,
              symbol,
              privacyHidden
            )}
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
            ariaLabel={t(lang, 'overtimeHours')}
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
            <span>
              {t(lang, 'copyPrevDayOt')} (+{prevDay.otHours}h)
            </span>
          </button>
        )}
      </div>

      {/* Note */}
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {t(lang, 'noteOptional')}
        </span>
        <input
          type="text"
          maxLength={200}
          placeholder={t(lang, 'notePlaceholder')}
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
              aria-label={t(lang, 'previousMonth')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <label className="relative inline-flex items-center gap-2 min-h-[44px] px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              <span className="text-base font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {localizeMonthTitle(cycle.year, cycle.month1Based, lang)}
              </span>
              <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="month"
                value={monthInputValue}
                onChange={(e) => handleMonthPickerChange(e.target.value)}
                aria-label={t(lang, 'selectMonthYear')}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </label>

            <button
              type="button"
              onClick={() => navigateMonth(1)}
              aria-label={t(lang, 'nextMonth')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isViewingCurrentCycle && (
              <button
                type="button"
                onClick={jumpToToday}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/40 whitespace-nowrap"
              >
                {t(lang, 'today')}
              </button>
            )}
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {localizeRangeShort(cycle.periodStart, cycle.periodEnd, lang)}
            </span>
          </div>
        </div>

        {/* Fast Calendar Actions: Batch Week + Monthly Bonus & Advance */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openBatchWeekModal}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <CalendarRange className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{t(lang, 'batchWeek')}</span>
            </button>
            <button
              type="button"
              onClick={openAdjustmentsModal}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                hasActiveAdjustment
                  ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-950/60'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Gift className="w-3.5 h-3.5 shrink-0" />
              <span>{t(lang, 'bonusAndAdvance')}</span>
            </button>
          </div>
          <span className="sm:hidden text-[11px] text-slate-400 dark:text-slate-500">
            {t(lang, 'swipeMonthHint')}
          </span>
        </div>

        {/* Swipeable Calendar Grid Wrapper */}
        <div
          onTouchStart={handleGridTouchStart}
          onTouchEnd={handleGridTouchEnd}
          className="space-y-2 touch-pan-y"
        >
          {/* Weekday header */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {weekdays.map((day) => (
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
              const hasNote = Boolean(entry.note && entry.note.trim().length > 0);

              const statusShort = getAttendanceStatusShort(entry.status, lang);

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
                  aria-label={`${localizeShortDisplayDate(dateKey, lang)}, ${getAttendanceStatusLabel(entry.status, lang)}${entry.otHours > 0 ? `, ${entry.otHours}h OT` : ''}${hasNote ? `, ${t(lang, 'hasNote')}` : ''}`}
                  className={`relative min-h-[56px] sm:min-h-[64px] rounded-xl border p-1.5 flex flex-col items-center justify-between transition-all active:scale-[0.97] ${cellStyle} ${
                    isSelected
                      ? 'ring-2 ring-emerald-600 dark:ring-emerald-400 ring-offset-1 ring-offset-white dark:ring-offset-slate-900'
                      : isToday
                        ? 'ring-1 ring-slate-900 dark:ring-slate-200'
                        : 'hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="w-full flex items-center justify-between gap-0.5 px-0.5">
                    <span
                      className={`font-mono tabular-nums text-xs font-semibold ${
                        isToday ? 'text-emerald-700 dark:text-emerald-400' : ''
                      }`}
                    >
                      {dayNum}
                    </span>
                    <div className="flex items-center gap-1">
                      {hasNote && (
                        <span
                          data-testid={`note-dot-${dateKey}`}
                          title={entry.note}
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400 shrink-0"
                        />
                      )}
                      {isHolidayDate && (
                        <span
                          className="text-[9px] font-medium text-emerald-700 dark:text-emerald-400"
                          title={holidays[dateKey]?.name}
                        >
                          BD
                        </span>
                      )}
                    </div>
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
        </div>

        {/* Cycle Summary & Save Month action */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>{lang === 'bn' ? 'কাজ' : 'Work'} {breakdown.workingDays}d</span>
              <span aria-hidden="true">·</span>
              <span>{lang === 'bn' ? 'ছুটি' : 'Off'} {breakdown.weeklyOffDays}d</span>
              <span aria-hidden="true">·</span>
              <span>{lang === 'bn' ? 'স.ছুটি' : 'Hol'} {breakdown.holidayDays}d</span>
              {breakdown.cOffDays > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{lang === 'bn' ? 'সি-অফ' : 'C-Off'} {breakdown.cOffDays}d</span>
                </>
              )}
              {breakdown.absentDays > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{lang === 'bn' ? 'অনু' : 'Abs'} {breakdown.absentDays}d</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{lang === 'bn' ? 'ওটি' : 'OT'} {breakdown.otHours}h</span>
            </div>

            {hasActiveAdjustment && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono tabular-nums">
                {breakdown.oneTimeBonus > 0 && (
                  <span className="text-emerald-700 dark:text-emerald-400">
                    +{formatDisplayCurrency(breakdown.oneTimeBonus, symbol, privacyHidden)}{' '}
                    {breakdown.oneTimeBonusLabel || t(lang, 'oneTimeBonus')}
                  </span>
                )}
                {breakdown.advanceDeduction > 0 && (
                  <span className="text-slate-500 dark:text-slate-400">
                    -{formatDisplayCurrency(breakdown.advanceDeduction, symbol, privacyHidden)}{' '}
                    {breakdown.advanceLabel || t(lang, 'salaryAdvance')}
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {t(lang, 'estimatedNet')}:{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatDisplayCurrency(breakdown.netPayable, symbol, privacyHidden)}
                </span>
              </p>
              <span
                aria-hidden="true"
                className="text-xs text-slate-300 dark:text-slate-700"
              >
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
                  ? t(lang, 'savedUpToDate')
                  : saveState === 'outdated'
                    ? t(lang, 'updatedSinceSave')
                    : t(lang, 'notSavedYet')}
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
                ? t(lang, 'savedToOverview')
                : saveState === 'outdated'
                  ? t(lang, 'updateSavedMonth')
                  : t(lang, 'saveMonthToOverview')}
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
              {t(lang, 'done')}
            </button>
          </div>
        </div>
      )}

      {/* Batch Week Modal */}
      {batchModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'batchWeekTitle')}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setBatchModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 p-5 sm:p-6 pb-safe shadow-2xl max-h-[88dvh] overflow-y-auto space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t(lang, 'batchWeekTitle')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t(lang, 'batchWeekSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                aria-label={t(lang, 'closePreview')}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApplyBatchWeek} className="space-y-4">
              {/* Day selection checkboxes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t(lang, 'batchDaysToUpdate')} ({batchSelectedDates.length}/
                    {activeWeekDates.length})
                  </span>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setBatchSelectedDates(
                          activeWeekDates.filter(
                            (dk) => parseDateKey(dk).getDay() !== offDow
                          )
                        )
                      }
                      className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline"
                    >
                      {t(lang, 'selectWorkdays')}
                    </button>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <button
                      type="button"
                      onClick={() => setBatchSelectedDates([...activeWeekDates])}
                      className="text-slate-600 dark:text-slate-300 hover:underline"
                    >
                      {t(lang, 'selectAll')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {activeWeekDates.map((dk) => {
                    const checked = batchSelectedDates.includes(dk);
                    return (
                      <button
                        key={dk}
                        type="button"
                        aria-pressed={checked}
                        onClick={() =>
                          setBatchSelectedDates((prev) =>
                            prev.includes(dk)
                              ? prev.filter((item) => item !== dk)
                              : [...prev, dk]
                          )
                        }
                        className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                          checked
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {localizeDayPillDate(dk, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Status selection */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t(lang, 'batchApplyStatus')}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBatchStatus('KEEP')}
                    className={`min-h-[42px] px-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap col-span-3 ${
                      batchStatus === 'KEEP'
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {t(lang, 'batchKeepStatus')}
                  </button>
                  {STATUS_VALUES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setBatchStatus(st)}
                      className={`min-h-[42px] px-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                        batchStatus === st
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {getAttendanceStatusLabel(st, lang)}
                    </button>
                  ))}
                </div>
              </div>

              {/* OT selection */}
              <div className="space-y-2.5">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t(lang, 'batchApplyOt')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBatchOtMode('KEEP')}
                    className={`min-h-[42px] px-3 rounded-xl border text-xs font-medium transition-colors ${
                      batchOtMode === 'KEEP'
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {t(lang, 'batchKeepOt')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchOtMode('SET')}
                    className={`min-h-[42px] px-3 rounded-xl border text-xs font-medium transition-colors ${
                      batchOtMode === 'SET'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {t(lang, 'batchSetOtValue')}
                  </button>
                </div>

                {batchOtMode === 'SET' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-5 gap-1.5">
                      {[0, 1, 2, 3, 4].map((hrs) => (
                        <button
                          key={hrs}
                          type="button"
                          onClick={() => setBatchOtHours(hrs)}
                          className={`min-h-[40px] rounded-lg font-mono tabular-nums text-xs font-medium transition-colors ${
                            batchOtHours === hrs
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {hrs}h
                        </button>
                      ))}
                    </div>
                    <BufferedNumberInput
                      ariaLabel={t(lang, 'overtimeHours')}
                      value={batchOtHours}
                      min={0}
                      max={24}
                      onChange={setBatchOtHours}
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={batchSelectedDates.length === 0}
                className="w-full min-h-[48px] rounded-2xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {t(lang, 'applyToDays')} ({batchSelectedDates.length})
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Monthly Bonus & Advance Modal */}
      {adjModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'monthlyAdjustmentsTitle')}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setAdjModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 p-5 sm:p-6 pb-safe shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t(lang, 'monthlyAdjustmentsTitle')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {localizeMonthTitle(cycle.year, cycle.month1Based, lang)} ·{' '}
                  {t(lang, 'monthlyAdjustmentsSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjModalOpen(false)}
                aria-label={t(lang, 'closePreview')}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAdjustments} className="space-y-4">
              <div className="space-y-3">
                <BufferedNumberInput
                  label={`${t(lang, 'oneTimeBonus')} (${symbol})`}
                  value={adjBonusAmount}
                  onChange={setAdjBonusAmount}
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
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <BufferedNumberInput
                  label={`${t(lang, 'salaryAdvance')} (${symbol})`}
                  value={adjAdvanceAmount}
                  onChange={setAdjAdvanceAmount}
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

              <div className="flex items-center justify-between gap-2 pt-2">
                {hasActiveAdjustment ? (
                  <button
                    type="button"
                    onClick={handleClearAdjustments}
                    className="min-h-[46px] px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {t(lang, 'clearAdjustments')}
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  className="min-h-[46px] px-5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
                >
                  {t(lang, 'saveAdjustments')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
