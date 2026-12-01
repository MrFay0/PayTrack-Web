export type WeeklyOffDay = 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
export type AllowanceMode = 'DAILY' | 'MONTHLY';
export type AbsentRule =
  | 'BASIC_CYCLE_DAYS'
  | 'BASIC_30_DAYS'
  | 'GROSS_CYCLE_DAYS'
  | 'GROSS_30_DAYS';

export type AttendanceStatus =
  | 'PRESENT'
  | 'BASIC_ABSENT'
  | 'FRIDAY'
  | 'HOLIDAY'
  | 'COFF'
  | 'LATE';

export interface PayrollConfig {
  companyName: string;
  employeeName: string;
  employeeId: string;
  designation: string;
  currencySymbol: string;
  basicSalary: number;
  houseRent: number;
  medicalAllowance: number;
  otherFixedAllowance: number;
  attendanceBonus: number;
  otDivisor: number; // >0 for auto Basic/divisor (e.g. 104), 0 for custom
  customOtRate: number;
  transportMode: AllowanceMode;
  transportRate: number;
  foodMode: AllowanceMode;
  foodRate: number;
  cycleStartDay: number; // 1..28
  weeklyOffDay: WeeklyOffDay;
  absentRule: AbsentRule;
  taxPercent: number; // 0..60
  fixedDeduction: number;
  autoSyncBdHolidays: boolean;
  updatedAt: number;
}

export interface SalaryRevision {
  effectiveMonthOrder: number; // YYYYMM e.g. 202612
  effectiveLabel: string; // e.g. "December 2026"
  basicSalary: number;
  houseRent: number;
  medicalAllowance: number;
  otherFixedAllowance: number;
  otDivisor: number;
  customOtRate: number;
  transportRate: number;
  foodRate: number;
  note: string;
  createdAt: number;
}

export interface AttendanceDay {
  dateKey: string; // YYYY-MM-DD
  status: AttendanceStatus;
  otHours: number;
  note: string;
  updatedAt: number;
}

export interface MonthlyAdjustment {
  monthOrder: number; // YYYYMM unique key
  bonusAmount: number;
  bonusLabel: string;
  advanceAmount: number;
  advanceLabel: string;
  updatedAt: number;
}

export interface Payslip {
  monthOrder: number; // YYYYMM unique key
  slipNumber: string;
  monthTitle: string;
  periodStart: string;
  periodEnd: string;
  cycleCalendarDays: number;
  workingDays: number;
  absentDays: number;
  lateDays: number;
  weeklyOffDays: number;
  holidayDays: number;
  cOffDays: number;
  otHours: number;
  payableDays: number;
  basicSalary: number;
  houseRent: number;
  medicalAllowance: number;
  otherAllowance: number;
  attendanceBonus: number;
  oneTimeBonus?: number;
  oneTimeBonusLabel?: string;
  otRate: number;
  otAmount: number;
  transportAmount: number;
  foodAmount: number;
  grossEarnings: number;
  absentDeduction: number;
  taxDeduction: number;
  fixedDeduction: number;
  advanceDeduction?: number;
  advanceLabel?: string;
  totalDeductions: number;
  netPayable: number;
  absentRule: AbsentRule;
  note: string;
  updatedAt: number;
}

export interface CyclePayrollBreakdown {
  basicSalary: number;
  houseRent: number;
  medicalAllowance: number;
  otherFixedAllowance: number;
  attendanceBonusEarned: number;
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
  absentFormulaLabel: string;
  workingDays: number;
  absentDays: number;
  lateDays: number;
  weeklyOffDays: number;
  holidayDays: number;
  cOffDays: number;
  otHours: number;
}

export interface PayCycleInfo {
  year: number;
  month1Based: number;
  monthOrder: number;
  monthTitle: string;
  shortLabel: string;
  periodStart: string;
  periodEnd: string;
  dates: string[];
  firstDayOfWeek: number; // 0 (Sun) .. 6 (Sat)
}

export interface GovtHoliday {
  dateKey: string; // YYYY-MM-DD
  name: string;
  type: string;
}

export interface SyncMetadata {
  hasPendingChanges: boolean;
  lastSyncedAt: number;
  lastSyncedUserId: string;
  pendingDeletedMonths: number[];
}

export type AppTab = 'overview' | 'calendar' | 'config' | 'cloud';
export type AppLanguage = 'en' | 'bn';
