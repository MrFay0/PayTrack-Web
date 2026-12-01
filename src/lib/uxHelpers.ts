import type {
  AttendanceDay,
  CyclePayrollBreakdown,
  GovtHoliday,
  PayCycleInfo,
  PayrollConfig,
  Payslip,
} from '../types/payroll';
import {
  defaultStatusForDate,
  formatDateKey,
  parseDateKey,
  round2,
  shiftMonth,
} from './payroll';

export type MonthSaveState = 'unsaved' | 'saved' | 'outdated';

/**
 * Shift a YYYY-MM-DD dateKey forward or backward by a number of calendar days.
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return formatDateKey(d);
}

/**
 * Determine which pay cycle (year, 1-based month) owns a given YYYY-MM-DD dateKey.
 */
export function getCycleForDateKey(
  dateKey: string,
  cycleStartDay: number
): { year: number; month1Based: number } {
  const d = parseDateKey(dateKey);
  const year = d.getFullYear();
  const month1Based = d.getMonth() + 1;
  const day = d.getDate();
  const safeStart = Math.max(1, Math.min(28, Math.floor(cycleStartDay || 1)));
  if (safeStart > 1 && day >= safeStart) {
    return shiftMonth(year, month1Based, 1);
  }
  return { year, month1Based };
}

/**
 * Resolve the effective AttendanceDay for any dateKey by combining explicit user logs
 * with the default weekly-off and Bangladesh holiday rules.
 */
export function getEffectiveAttendanceDay(
  dateKey: string,
  config: Pick<PayrollConfig, 'weeklyOffDay' | 'autoSyncBdHolidays'>,
  attendance: Record<string, AttendanceDay>,
  holidays: Record<string, GovtHoliday>
): AttendanceDay {
  const saved = attendance[dateKey];
  if (saved) return saved;
  return {
    dateKey,
    status: defaultStatusForDate(
      dateKey,
      config.weeklyOffDay,
      holidays,
      config.autoSyncBdHolidays
    ),
    otHours: 0,
    note: '',
    updatedAt: 0,
  };
}

/**
 * Compare a calendar cycle's live payroll breakdown with any saved payslip for that month
 * so Calendar can clearly indicate whether the month is unsaved, up to date, or outdated.
 */
export function getMonthSaveState(
  monthOrder: number,
  breakdown: Pick<
    CyclePayrollBreakdown,
    | 'netPayable'
    | 'workingDays'
    | 'otHours'
    | 'absentDays'
    | 'lateDays'
    | 'oneTimeBonus'
    | 'advanceDeduction'
  >,
  payslips: Payslip[]
): MonthSaveState {
  const saved = payslips.find((p) => p.monthOrder === monthOrder);
  if (!saved) return 'unsaved';

  const sameNet = Math.abs(round2(saved.netPayable) - round2(breakdown.netPayable)) < 0.01;
  const sameWork = Math.abs(saved.workingDays - breakdown.workingDays) < 0.001;
  const sameOt = Math.abs(round2(saved.otHours) - round2(breakdown.otHours)) < 0.01;
  const sameAbsent = Math.abs(saved.absentDays - breakdown.absentDays) < 0.001;
  const sameLate = Math.abs(saved.lateDays - breakdown.lateDays) < 0.001;
  const sameBonus =
    Math.abs(round2(saved.oneTimeBonus ?? 0) - round2(breakdown.oneTimeBonus ?? 0)) <
    0.01;
  const sameAdvance =
    Math.abs(
      round2(saved.advanceDeduction ?? 0) - round2(breakdown.advanceDeduction ?? 0)
    ) < 0.01;

  return sameNet &&
    sameWork &&
    sameOt &&
    sameAbsent &&
    sameLate &&
    sameBonus &&
    sameAdvance
    ? 'saved'
    : 'outdated';
}

/**
 * Compute days remaining in a pay cycle relative to todayKey (YYYY-MM-DD).
 */
export function getCycleDaysRemaining(
  cycle: Pick<PayCycleInfo, 'periodStart' | 'periodEnd'>,
  todayKey: string
): {
  status: 'upcoming' | 'active' | 'last_day' | 'ended';
  daysLeft: number;
  daysUntilStart: number;
} {
  const msPerDay = 86_400_000;
  const start = parseDateKey(cycle.periodStart).getTime();
  const end = parseDateKey(cycle.periodEnd).getTime();
  const today = parseDateKey(todayKey).getTime();

  if (today < start) {
    const daysUntilStart = Math.max(1, Math.round((start - today) / msPerDay));
    const daysLeft = Math.max(1, Math.round((end - start) / msPerDay) + 1);
    return { status: 'upcoming', daysLeft, daysUntilStart };
  }
  if (today > end) {
    return { status: 'ended', daysLeft: 0, daysUntilStart: 0 };
  }
  const diff = Math.round((end - today) / msPerDay);
  if (diff === 0) {
    return { status: 'last_day', daysLeft: 0, daysUntilStart: 0 };
  }
  return { status: 'active', daysLeft: diff, daysUntilStart: 0 };
}

/**
 * Return the Sun–Sat calendar week containing anchorDateKey, constrained to dates
 * belonging to the active pay cycle.
 */
export function getWeekDatesInCycle(
  cycle: Pick<PayCycleInfo, 'dates'>,
  anchorDateKey: string
): string[] {
  const cycleSet = new Set(cycle.dates);
  const safeAnchor = cycleSet.has(anchorDateKey)
    ? anchorDateKey
    : cycle.dates[0] || anchorDateKey;
  const anchor = parseDateKey(safeAnchor);
  const dow = anchor.getDay(); // 0=Sun..6=Sat
  const sundayKey = shiftDateKey(safeAnchor, -dow);

  const result: string[] = [];
  for (let i = 0; i < 7; i++) {
    const dk = shiftDateKey(sundayKey, i);
    if (cycleSet.has(dk)) {
      result.push(dk);
    }
  }
  return result;
}

/**
 * Determine whether a touch gesture is a deliberate horizontal swipe for month switching
 * without interfering with vertical scroll or normal day taps.
 */
export function detectHorizontalSwipe(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  minDistance = 56
): 'next' | 'prev' | null {
  const dx = endX - startX;
  const dy = endY - startY;
  if (Math.abs(dx) < minDistance) return null;
  if (Math.abs(dx) <= Math.abs(dy) * 1.4) return null;
  return dx < 0 ? 'next' : 'prev';
}

/**
 * Sanitize a raw user-typed numeric string while preserving decimal editing states
 * like "", "12.", or "0.5" without forcing sticky leading zeros.
 */
export function sanitizeNumericDraft(raw: string, allowDecimal = true): string {
  const cleaned = raw.replace(allowDecimal ? /[^0-9.]/g : /[^0-9]/g, '');
  if (!cleaned) return '';

  if (allowDecimal) {
    const firstDot = cleaned.indexOf('.');
    if (firstDot !== -1) {
      const intPart = cleaned.slice(0, firstDot).replace(/^0+(?=\d)/, '') || '0';
      const fracPart = cleaned.slice(firstDot + 1).replace(/\./g, '');
      return `${intPart}.${fracPart}`;
    }
  }

  return cleaned.replace(/^0+(?=\d)/, '');
}

/**
 * Parse a sanitized numeric draft into a clean clamped non-negative number.
 */
export function parseNonNegativeNumber(
  raw: string,
  options?: { min?: number; max?: number; integer?: boolean }
): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return options?.min ?? 0;
  }
  let value = options?.integer ? Math.round(parsed) : parsed;
  const min = options?.min ?? 0;
  if (value < min) value = min;
  if (typeof options?.max === 'number' && value > options.max) {
    value = options.max;
  }
  return value;
}

/**
 * Validate an email address for password reset and provide friendly guidance
 * if the user entered a username-only account identifier.
 */
export function validateResetEmail(
  identifier: string
): { valid: true; email: string } | { valid: false; error: string } {
  const trimmed = identifier.trim().toLowerCase();
  if (!trimmed) {
    return { valid: false, error: 'Enter the email address for your account.' };
  }
  if (!trimmed.includes('@')) {
    return {
      valid: false,
      error:
        'Password reset emails can only be sent to email-based accounts (e.g. name@example.com), not plain usernames.',
    };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { valid: false, error: 'Enter a valid email address.' };
  }
  if (trimmed.endsWith('@paytrack.app')) {
    return {
      valid: false,
      error:
        'Username-only accounts do not have a recovery email inbox. Sign in with your email, Google, or Apple account to use email reset.',
    };
  }
  return { valid: true, email: trimmed };
}

/**
 * Determine whether an account has not configured its salary yet.
 */
export function isSalaryUnconfigured(
  config: Pick<
    PayrollConfig,
    'basicSalary' | 'houseRent' | 'medicalAllowance' | 'otherFixedAllowance'
  >,
  payslips: Payslip[]
): boolean {
  return (
    config.basicSalary <= 0 &&
    config.houseRent <= 0 &&
    config.medicalAllowance <= 0 &&
    config.otherFixedAllowance <= 0 &&
    payslips.length === 0
  );
}

/**
 * Produce a clean human-readable sign-in provider label for CloudTab.
 */
export function getAuthProviderLabel(
  providerIds: string[],
  email?: string | null,
  isLocal = false
): string {
  if (isLocal) return 'Offline device account';
  if (providerIds.includes('google.com')) return 'Google account';
  if (providerIds.includes('apple.com')) return 'Apple account';
  if (email?.endsWith('@paytrack.app')) return 'Username & password';
  if (providerIds.includes('password') || email) return 'Email & password';
  return 'Cloud account';
}
