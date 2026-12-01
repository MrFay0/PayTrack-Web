import type {
  AbsentRule,
  AttendanceDay,
  AttendanceStatus,
  CyclePayrollBreakdown,
  GovtHoliday,
  MonthlyAdjustment,
  PayCycleInfo,
  PayrollConfig,
  Payslip,
  SalaryRevision,
  WeeklyOffDay,
} from '../types/payroll';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(amount: number, symbol = '৳'): string {
  const clean = (symbol || '৳').trim() || '৳';
  const safe = Number.isFinite(amount) ? amount : 0;
  const absFormatted = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sign = safe < 0 ? '-' : '';
  return clean.length > 1
    ? `${sign}${clean} ${absFormatted}`
    : `${sign}${clean}${absFormatted}`;
}

export function formatCompactCurrency(amount: number, symbol = '৳'): string {
  const clean = (symbol || '৳').trim() || '৳';
  const safe = Number.isFinite(amount) ? amount : 0;
  if (Math.abs(safe) >= 100000) {
    return `${clean}${(safe / 1000).toFixed(0)}k`;
  }
  if (Math.abs(safe) >= 1000) {
    return `${clean}${(safe / 1000).toFixed(1)}k`;
  }
  return `${clean}${Math.round(safe)}`;
}

export function getFixedGross(config: Pick<PayrollConfig, 'basicSalary' | 'houseRent' | 'medicalAllowance' | 'otherFixedAllowance'>): number {
  return round2(
    config.basicSalary +
      config.houseRent +
      config.medicalAllowance +
      config.otherFixedAllowance
  );
}

export function getEffectiveOtRate(config: Pick<PayrollConfig, 'basicSalary' | 'otDivisor' | 'customOtRate'>): number {
  if (config.otDivisor > 0) {
    return round2(config.basicSalary / config.otDivisor);
  }
  return round2(config.customOtRate);
}

export function todayDateKey(): string {
  const now = new Date();
  return formatDateKey(now);
}

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [yStr, mStr, dStr] = dateKey.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || 1) - 1;
  const d = Number(dStr) || 1;
  return new Date(y, m, d, 12, 0, 0, 0);
}

export function formatShortDisplayDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatRangeShort(startKey: string, endKey: string): string {
  const s = parseDateKey(startKey);
  const e = parseDateKey(endKey);
  const sStr = `${s.getDate()} ${SHORT_MONTH_NAMES[s.getMonth()]}`;
  const eStr = `${e.getDate()} ${SHORT_MONTH_NAMES[e.getMonth()]}`;
  return `${sStr} – ${eStr}`;
}

export function shiftMonth(
  year: number,
  month1Based: number,
  deltaMonths: number
): { year: number; month1Based: number } {
  const d = new Date(year, month1Based - 1 + deltaMonths, 1, 12, 0, 0, 0);
  return { year: d.getFullYear(), month1Based: d.getMonth() + 1 };
}

export function currentCycleForToday(cycleStartDay: number): {
  year: number;
  month1Based: number;
} {
  const now = new Date();
  const year = now.getFullYear();
  const month1Based = now.getMonth() + 1;
  const day = now.getDate();
  const safeStart = Math.max(1, Math.min(28, Math.floor(cycleStartDay || 1)));
  if (safeStart > 1 && day >= safeStart) {
    return shiftMonth(year, month1Based, 1);
  }
  return { year, month1Based };
}

export function generateCycle(
  year: number,
  month1Based: number,
  cycleStartDay: number
): PayCycleInfo {
  const safeStart = Math.max(1, Math.min(28, Math.floor(cycleStartDay || 1)));
  let startDate: Date;
  let endDate: Date;

  if (safeStart === 1) {
    startDate = new Date(year, month1Based - 1, 1, 12, 0, 0, 0);
    endDate = new Date(year, month1Based, 0, 12, 0, 0, 0);
  } else {
    const prev = shiftMonth(year, month1Based, -1);
    startDate = new Date(prev.year, prev.month1Based - 1, safeStart, 12, 0, 0, 0);
    endDate = new Date(year, month1Based - 1, safeStart - 1, 12, 0, 0, 0);
  }

  const dates: string[] = [];
  const cursor = new Date(startDate.getTime());
  while (cursor.getTime() <= endDate.getTime()) {
    dates.push(formatDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  const clampedMonth = Math.max(1, Math.min(12, month1Based));
  const monthTitle = `${MONTH_NAMES[clampedMonth - 1]} ${year}`;
  const shortLabel = `${SHORT_MONTH_NAMES[clampedMonth - 1]} '${String(year).slice(-2)}`;
  const monthOrder = year * 100 + clampedMonth;

  return {
    year,
    month1Based: clampedMonth,
    monthOrder,
    monthTitle,
    shortLabel,
    periodStart: dates[0],
    periodEnd: dates[dates.length - 1],
    dates,
    firstDayOfWeek: startDate.getDay(),
  };
}

export function defaultStatusForDate(
  dateKey: string,
  weeklyOffDay: WeeklyOffDay,
  holidays: Record<string, GovtHoliday>,
  autoIncludeHolidays: boolean
): AttendanceStatus {
  const d = parseDateKey(dateKey);
  const dow = d.getDay(); // 0=Sun, 5=Fri, 6=Sat
  const offDow =
    weeklyOffDay === 'SATURDAY' ? 6 : weeklyOffDay === 'SUNDAY' ? 0 : 5;
  if (dow === offDow) return 'FRIDAY';
  if (autoIncludeHolidays && holidays[dateKey]) return 'HOLIDAY';
  return 'PRESENT';
}

export function activeRevisionForMonth(
  revisions: SalaryRevision[],
  monthOrder: number
): SalaryRevision | null {
  let match: SalaryRevision | null = null;
  for (const rev of revisions) {
    if (rev.effectiveMonthOrder <= monthOrder) {
      if (!match || rev.effectiveMonthOrder > match.effectiveMonthOrder) {
        match = rev;
      }
    }
  }
  return match;
}

export function effectiveConfigForMonth(
  baseConfig: PayrollConfig,
  revisions: SalaryRevision[],
  monthOrder: number
): PayrollConfig {
  const rev = activeRevisionForMonth(revisions, monthOrder);
  if (!rev) return baseConfig;
  return {
    ...baseConfig,
    basicSalary: rev.basicSalary,
    houseRent: rev.houseRent,
    medicalAllowance: rev.medicalAllowance,
    otherFixedAllowance: rev.otherFixedAllowance,
    otDivisor: rev.otDivisor,
    customOtRate: rev.customOtRate,
    transportRate: rev.transportRate,
    foodRate: rev.foodRate,
  };
}

export function calculateAbsentDeduction(
  basicSalary: number,
  fixedGross: number,
  cycleCalendarDays: number,
  absentDays: number,
  absentRule: AbsentRule
): number {
  if (absentDays <= 0) return 0;
  const safeDays = Math.max(28, Math.min(31, cycleCalendarDays));
  let perDay: number;
  switch (absentRule) {
    case 'BASIC_30_DAYS':
      perDay = basicSalary / 30;
      break;
    case 'GROSS_CYCLE_DAYS':
      perDay = fixedGross / safeDays;
      break;
    case 'GROSS_30_DAYS':
      perDay = fixedGross / 30;
      break;
    default:
      perDay = basicSalary / safeDays;
      break;
  }
  return round2(perDay * absentDays);
}

export function absentFormulaLabel(
  basicSalary: number,
  fixedGross: number,
  cycleCalendarDays: number,
  absentDays: number,
  absentRule: AbsentRule,
  symbol: string
): string {
  const daysStr = Number.isInteger(absentDays)
    ? String(absentDays)
    : absentDays.toFixed(1);
  switch (absentRule) {
    case 'BASIC_30_DAYS':
      return `Basic ${formatCurrency(basicSalary, symbol)} ÷ 30d × ${daysStr}`;
    case 'GROSS_CYCLE_DAYS':
      return `Gross ${formatCurrency(fixedGross, symbol)} ÷ ${cycleCalendarDays}d × ${daysStr}`;
    case 'GROSS_30_DAYS':
      return `Gross ${formatCurrency(fixedGross, symbol)} ÷ 30d × ${daysStr}`;
    default:
      return `Basic ${formatCurrency(basicSalary, symbol)} ÷ ${cycleCalendarDays}d × ${daysStr}`;
  }
}

export function calculateCycleFromCalendar(
  cycle: PayCycleInfo,
  baseConfig: PayrollConfig,
  revisions: SalaryRevision[],
  attendanceMap: Record<string, AttendanceDay>,
  holidays: Record<string, GovtHoliday>,
  monthlyAdjustment?: Pick<
    MonthlyAdjustment,
    'bonusAmount' | 'bonusLabel' | 'advanceAmount' | 'advanceLabel'
  > | null
): { config: PayrollConfig; breakdown: CyclePayrollBreakdown } {
  const activeConfig = effectiveConfigForMonth(
    baseConfig,
    revisions,
    cycle.monthOrder
  );

  let workingDays = 0;
  let absentDays = 0;
  let lateDays = 0;
  let weeklyOffDays = 0;
  let holidayDays = 0;
  let cOffDays = 0;
  let otHours = 0;

  for (const dateKey of cycle.dates) {
    const saved = attendanceMap[dateKey];
    const status =
      saved?.status ??
      defaultStatusForDate(
        dateKey,
        activeConfig.weeklyOffDay,
        holidays,
        activeConfig.autoSyncBdHolidays
      );
    const dayOt = saved?.otHours ?? 0;
    otHours += dayOt;

    switch (status) {
      case 'PRESENT':
        workingDays += 1;
        break;
      case 'LATE':
        workingDays += 1;
        lateDays += 1;
        break;
      case 'BASIC_ABSENT':
        absentDays += 1;
        break;
      case 'FRIDAY':
        weeklyOffDays += 1;
        break;
      case 'HOLIDAY':
        holidayDays += 1;
        break;
      case 'COFF':
        cOffDays += 1;
        break;
    }
  }

  otHours = round2(otHours);
  const breakdown = calculateCyclePayroll(
    activeConfig,
    cycle.dates.length,
    workingDays,
    absentDays,
    lateDays,
    weeklyOffDays,
    holidayDays,
    cOffDays,
    otHours,
    monthlyAdjustment
  );

  return { config: activeConfig, breakdown };
}

export function calculateCyclePayroll(
  config: PayrollConfig,
  cycleCalendarDays: number,
  workingDays: number,
  absentDays: number,
  lateDays: number,
  weeklyOffDays: number,
  holidayDays: number,
  cOffDays: number,
  otHours: number,
  monthlyAdjustment?: Pick<
    MonthlyAdjustment,
    'bonusAmount' | 'bonusLabel' | 'advanceAmount' | 'advanceLabel'
  > | null
): CyclePayrollBreakdown {
  const fixedGross = getFixedGross(config);
  const otRate = getEffectiveOtRate(config);
  const otAmount = round2(otHours * otRate);
  const transportAmount =
    config.transportMode === 'MONTHLY'
      ? round2(config.transportRate)
      : round2(workingDays * config.transportRate);
  const foodAmount =
    config.foodMode === 'MONTHLY'
      ? round2(config.foodRate)
      : round2(workingDays * config.foodRate);

  const attendanceBonusEarned =
    absentDays <= 0 && lateDays <= 0 && workingDays > 0
      ? round2(config.attendanceBonus)
      : 0;

  const oneTimeBonus = round2(Math.max(0, monthlyAdjustment?.bonusAmount ?? 0));
  const oneTimeBonusLabel = (monthlyAdjustment?.bonusLabel || '').trim();
  const advanceDeduction = round2(Math.max(0, monthlyAdjustment?.advanceAmount ?? 0));
  const advanceLabel = (monthlyAdjustment?.advanceLabel || '').trim();

  const grossEarnings = round2(
    config.basicSalary +
      config.houseRent +
      config.medicalAllowance +
      config.otherFixedAllowance +
      attendanceBonusEarned +
      oneTimeBonus +
      otAmount +
      transportAmount +
      foodAmount
  );

  const absentDeduction = calculateAbsentDeduction(
    config.basicSalary,
    fixedGross,
    cycleCalendarDays,
    absentDays,
    config.absentRule
  );

  const taxDeduction =
    config.taxPercent > 0 ? round2(fixedGross * (config.taxPercent / 100)) : 0;
  const fixedDed = round2(config.fixedDeduction);
  const totalDeductions = round2(
    absentDeduction + taxDeduction + fixedDed + advanceDeduction
  );
  const netPayable = round2(Math.max(0, grossEarnings - totalDeductions));

  return {
    basicSalary: config.basicSalary,
    houseRent: config.houseRent,
    medicalAllowance: config.medicalAllowance,
    otherFixedAllowance: config.otherFixedAllowance,
    attendanceBonusEarned,
    oneTimeBonus,
    oneTimeBonusLabel,
    otRate,
    otAmount,
    transportAmount,
    foodAmount,
    grossEarnings,
    absentDeduction,
    taxDeduction,
    fixedDeduction: fixedDed,
    advanceDeduction,
    advanceLabel,
    totalDeductions,
    netPayable,
    absentFormulaLabel: absentFormulaLabel(
      config.basicSalary,
      fixedGross,
      cycleCalendarDays,
      absentDays,
      config.absentRule,
      config.currencySymbol
    ),
    workingDays,
    absentDays,
    lateDays,
    weeklyOffDays,
    holidayDays,
    cOffDays,
    otHours,
  };
}

export function buildPayslipFromBreakdown(
  cycle: PayCycleInfo,
  config: PayrollConfig,
  breakdown: CyclePayrollBreakdown,
  note?: string
): Payslip {
  return {
    monthOrder: cycle.monthOrder,
    slipNumber: `PAY/${cycle.monthOrder}`,
    monthTitle: cycle.monthTitle,
    periodStart: cycle.periodStart,
    periodEnd: cycle.periodEnd,
    cycleCalendarDays: cycle.dates.length,
    workingDays: breakdown.workingDays,
    absentDays: breakdown.absentDays,
    lateDays: breakdown.lateDays,
    weeklyOffDays: breakdown.weeklyOffDays,
    holidayDays: breakdown.holidayDays,
    cOffDays: breakdown.cOffDays,
    otHours: breakdown.otHours,
    payableDays:
      breakdown.workingDays +
      breakdown.weeklyOffDays +
      breakdown.holidayDays +
      breakdown.cOffDays,
    basicSalary: breakdown.basicSalary,
    houseRent: breakdown.houseRent,
    medicalAllowance: breakdown.medicalAllowance,
    otherAllowance: breakdown.otherFixedAllowance,
    attendanceBonus: breakdown.attendanceBonusEarned,
    oneTimeBonus: breakdown.oneTimeBonus,
    oneTimeBonusLabel: breakdown.oneTimeBonusLabel,
    otRate: breakdown.otRate,
    otAmount: breakdown.otAmount,
    transportAmount: breakdown.transportAmount,
    foodAmount: breakdown.foodAmount,
    grossEarnings: breakdown.grossEarnings,
    absentDeduction: breakdown.absentDeduction,
    taxDeduction: breakdown.taxDeduction,
    fixedDeduction: breakdown.fixedDeduction,
    advanceDeduction: breakdown.advanceDeduction,
    advanceLabel: breakdown.advanceLabel,
    totalDeductions: breakdown.totalDeductions,
    netPayable: breakdown.netPayable,
    absentRule: config.absentRule,
    note: note || `Saved from Calendar (${cycle.dates.length}d)`,
    updatedAt: Date.now(),
  };
}

export function createDefaultConfig(employeeName = ''): PayrollConfig {
  return {
    companyId: '',
    companyName: '',
    employeeName,
    employeeId: '',
    section: '',
    designation: '',
    payGroup: '',
    currencySymbol: '৳',
    basicSalary: 0,
    houseRent: 0,
    medicalAllowance: 0,
    otherFixedAllowance: 0,
    attendanceBonus: 0,
    otDivisor: 104,
    customOtRate: 0,
    transportMode: 'DAILY',
    transportRate: 0,
    foodMode: 'DAILY',
    foodRate: 0,
    cycleStartDay: 1,
    weeklyOffDay: 'FRIDAY',
    absentRule: 'BASIC_CYCLE_DAYS',
    taxPercent: 0,
    fixedDeduction: 0,
    autoSyncBdHolidays: true,
    updatedAt: Date.now(),
  };
}

export const PAYROLL_TEMPLATES: {
  id: string;
  label: string;
  subtitle: string;
  apply: (current: PayrollConfig) => PayrollConfig;
}[] = [
  {
    id: 'industrial',
    label: 'Industrial (26th)',
    subtitle: '৳ · 26th–25th · Fri Off · ÷104 OT',
    apply: (current) => ({
      ...current,
      companyName: 'Industrial / Manufacturing',
      designation: 'Production Staff',
      currencySymbol: '৳',
      basicSalary: 10000,
      houseRent: 5000,
      medicalAllowance: 2000,
      otherFixedAllowance: 0,
      attendanceBonus: 0,
      otDivisor: 104,
      customOtRate: 96.15,
      transportMode: 'DAILY',
      transportRate: 20,
      foodMode: 'DAILY',
      foodRate: 60,
      cycleStartDay: 26,
      weeklyOffDay: 'FRIDAY',
      absentRule: 'BASIC_CYCLE_DAYS',
      taxPercent: 0,
      fixedDeduction: 0,
      updatedAt: Date.now(),
    }),
  },
  {
    id: 'corporate',
    label: 'Corporate (1st)',
    subtitle: '$ · 1st–End · Sun Off · Custom OT',
    apply: (current) => ({
      ...current,
      companyName: 'Corporate / Tech',
      designation: 'Salaried Staff',
      currencySymbol: '$',
      basicSalary: 3200,
      houseRent: 800,
      medicalAllowance: 250,
      otherFixedAllowance: 150,
      attendanceBonus: 0,
      otDivisor: 0,
      customOtRate: 30,
      transportMode: 'MONTHLY',
      transportRate: 120,
      foodMode: 'MONTHLY',
      foodRate: 180,
      cycleStartDay: 1,
      weeklyOffDay: 'SUNDAY',
      absentRule: 'GROSS_30_DAYS',
      taxPercent: 5,
      fixedDeduction: 25,
      updatedAt: Date.now(),
    }),
  },
  {
    id: 'retail',
    label: 'Shift / Retail',
    subtitle: '₹ · 1st–End · Sun Off · Attendance Bonus',
    apply: (current) => ({
      ...current,
      companyName: 'Retail / Hospitality',
      designation: 'Shift Associate',
      currencySymbol: '₹',
      basicSalary: 18000,
      houseRent: 7200,
      medicalAllowance: 1800,
      otherFixedAllowance: 0,
      attendanceBonus: 1000,
      otDivisor: 104,
      customOtRate: 173.08,
      transportMode: 'DAILY',
      transportRate: 40,
      foodMode: 'DAILY',
      foodRate: 80,
      cycleStartDay: 1,
      weeklyOffDay: 'SUNDAY',
      absentRule: 'BASIC_CYCLE_DAYS',
      taxPercent: 0,
      fixedDeduction: 200,
      updatedAt: Date.now(),
    }),
  },
];
