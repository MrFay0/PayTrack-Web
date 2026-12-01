import type {
  AppLanguage,
  AppTab,
  AttendanceStatus,
  PayCycleInfo,
  WeeklyOffDay,
} from '../types/payroll';
import { formatCurrency, parseDateKey } from './payroll';
import { getCycleDaysRemaining } from './uxHelpers';

export const LANG_STORAGE_KEY = 'paytrack_lang_v1';
export const MASKED_AMOUNT = '••••••';

const EN_MONTHS = [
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

const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const EN_SHORT_MONTHS = [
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

const BN_SHORT_MONTHS = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const BN_WEEKDAYS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

export const EN_STRINGS = {
  // Navigation & Global
  tabOverview: 'Overview',
  tabCalendar: 'Calendar',
  tabConfig: 'Config',
  tabCloud: 'Cloud',
  tabAdmin: 'Admin',
  checkingAccount: 'Checking account...',
  offlineBanner: 'Offline mode · All changes are saved locally on this device',
  privacyHideAmounts: 'Hide salary amounts',
  privacyShowAmounts: 'Show salary amounts',
  switchToLight: 'Switch to light mode',
  switchToDark: 'Switch to dark mode',
  switchLanguageLabel: 'Switch language to Bangla',
  privacyPolicy: 'Privacy Policy',
  termsOfService: 'Terms of Service',

  // Overview
  netPay: 'Net Pay',
  heroUnconfiguredHint:
    'Complete quick salary setup below to calculate your live monthly pay',
  heroSyncedHint: 'Synced with your saved payslip and calendar entries',
  heroLiveHint: 'Calculated live from your calendar and salary settings',
  openFullConfig: 'Open Full Config',
  viewDetailedBreakdown: 'View Detailed Breakdown',
  logAttendance: 'Log Attendance',
  quickStartTitle: 'Quick Start Salary Setup',
  quickStartSubtitle:
    'Enter your monthly pay once—fine-tune allowances and rules anytime in Config.',
  currency: 'Currency',
  basicSalary: 'Basic Salary',
  houseRent: 'House Rent',
  medical: 'Medical',
  other: 'Other',
  payCycle: 'Pay Cycle',
  weeklyOffDay: 'Weekly Off Day',
  fixedLabel: 'Fixed',
  autoOtLabel: 'Auto OT',
  startTracking: 'Start Tracking',
  quickSetupError: 'Enter at least your Basic Salary or pick a starter template.',
  today: 'Today',
  savedLocally: 'Saved locally',
  quickLogHint: '1-tap daily status & OT',
  todaysOt: "Today's OT",
  clear: 'Clear',
  noSavedPayslipsYet: 'No saved monthly payslips yet',
  trendAndPayslips: 'Trend & Payslips',

  // Calendar
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  selectMonthYear: 'Select month and year',
  previousDay: 'Previous day',
  nextDay: 'Next day',
  closeDayEditor: 'Close day editor',
  tapStatusOrOt: 'Tap status or log overtime',
  attendanceStatus: 'Attendance Status',
  overtimeHours: 'Overtime Hours',
  copyPrevDayOt: "Copy previous day's OT",
  noteOptional: 'Note (optional)',
  notePlaceholder: 'Shift note, festival, or reminder',
  batchWeek: 'Batch Week',
  batchWeekTitle: 'Batch-Apply Week',
  batchWeekSubtitle: 'Update selected days in this week with one tap.',
  batchDaysToUpdate: 'Days in this week',
  selectWorkdays: 'Workdays',
  selectAll: 'All',
  batchApplyStatus: 'Set attendance status',
  batchKeepStatus: 'Keep existing',
  batchApplyOt: 'Set OT hours',
  batchKeepOt: 'Keep existing OT',
  batchSetOtValue: 'Apply OT hours',
  applyToDays: 'Apply to selected days',
  bonusAndAdvance: 'Bonus & Advance',
  monthlyAdjustmentsTitle: 'Monthly Bonus & Advance',
  monthlyAdjustmentsSubtitle:
    'One-time additions or advances for this cycle only.',
  oneTimeBonus: 'One-Time Bonus',
  bonusLabelField: 'Bonus label (optional)',
  bonusPlaceholder: 'e.g. Festival bonus, Incentive',
  salaryAdvance: 'Salary Advance',
  advanceLabelField: 'Advance note (optional)',
  advancePlaceholder: 'e.g. Mid-month advance, Loan',
  saveAdjustments: 'Save Adjustments',
  clearAdjustments: 'Clear Both',
  estimatedNet: 'Estimated Net',
  savedUpToDate: 'Saved · Up to date',
  updatedSinceSave: 'Updated since last save',
  notSavedYet: 'Not saved yet',
  savedToOverview: 'Saved to Overview',
  updateSavedMonth: 'Update Saved Month',
  saveMonthToOverview: 'Save Month to Overview',
  done: 'Done',
  cancel: 'Cancel',
  swipeMonthHint: 'Swipe left or right to switch months',
  hasNote: 'Has note',

  // Breakdown Drawer & Trend & Printable Payslip
  detailedBreakdown: 'Detailed Breakdown',
  backToPayslips: 'Back to payslips',
  closeDetailedBreakdown: 'Close detailed breakdown',
  thisMonth: 'This Month',
  netTrend: 'Net Trend',
  payslipsTab: 'Payslips',
  liveEstimate: 'Live estimate',
  earnings: 'Earnings',
  medicalAllowance: 'Medical Allowance',
  otherAllowance: 'Other Allowance',
  attendanceBonus: 'Attendance Bonus',
  overtime: 'Overtime',
  transportAllowance: 'Transport Allowance',
  foodAllowance: 'Food Allowance',
  grossEarnings: 'Gross Earnings',
  deductions: 'Deductions',
  absentAdjustment: 'Absent Adjustment',
  taxPf: 'Tax / PF',
  fixedDeduction: 'Fixed Deduction',
  totalDeductions: 'Total Deductions',
  netPayable: 'Net Payable',
  printSavePdf: 'Print / Save PDF',
  editBonusAdvance: 'Edit Bonus / Advance',
  openInCalendar: 'Open in Calendar',
  averageSavedNet: 'Average Saved Net',
  highestSavedMonth: 'Highest Saved Month',
  tapMonthToInspect: 'Tap a month to inspect its breakdown',
  addMonth: 'Add Month',
  logMonthlyPayslip: 'Log a Monthly Payslip',
  monthLabel: 'Month',
  workingDays: 'Working Days',
  absentDays: 'Absent Days',
  weeklyOff: 'Weekly Off',
  holidays: 'Holidays',
  savePayslip: 'Save Payslip',
  emptyPayslipsTitle: 'No saved payslips yet',
  emptyPayslipsHint:
    'Track attendance in Calendar and tap Save Month, or add a past month above.',
  remove: 'Remove',
  trendPrivacyTitle: 'Amounts hidden in Privacy Mode',
  trendPrivacyHint: 'Tap the eye icon in the top bar to reveal your Net Pay trend.',
  noTrendDataTitle: 'No monthly pay data yet',
  noTrendDataHint:
    'Configure your salary or save a month from Calendar to plot your Net Pay trend over time.',

  // Printable Receipt
  payslipReceipt: 'Payslip Receipt',
  payslipSubtitle: 'Salary & Attendance Statement',
  printNow: 'Print / Save as PDF',
  closePreview: 'Close',
  employee: 'Employee',
  staffId: 'Staff ID',
  designation: 'Role',
  payPeriod: 'Pay Period',
  slipNumber: 'Slip No.',
  attendanceSummary: 'Attendance Summary',
  payableDays: 'Payable Days',
  generatedOn: 'Generated on',
  printHint: 'Choose "Save as PDF" in your print dialog for a clean digital copy.',

  // Config
  autoSaveHint: 'Salary & cycle settings auto-save as you edit',
  saving: 'Saving...',
  allChangesSaved: 'All changes saved offline',
  savedOffline: 'Saved offline',
  salaryStructure: 'Salary Structure',
  salaryStructureDesc: 'Updating your salary never alters past saved payslips.',
  company: 'Company',
  yourName: 'Your Name',
  optional: 'Optional',
  fixedMonthlySalary: 'Fixed Monthly Salary',
  scheduleRaise: 'Schedule Salary Change / Raise',
  scheduledSalaryChanges: 'Scheduled Salary Changes',
  payCycleAndOt: 'Pay Cycle & Overtime',
  payCycleAndOtDesc: 'Cut-off day, weekly off, overtime rate, and daily allowances.',
  payCycleStartDay: 'Pay Cycle Start Day',
  overtimeRate: 'Overtime Rate',
  customOtRate: 'Custom OT Rate',
  divisor: 'Divisor',
  hourlyOtRate: 'Hourly OT Rate',
  transport: 'Transport',
  food: 'Food',
  moreSettings: 'More Settings',
  moreSettingsDesc:
    'Optional deductions, quick templates, allowances & Bangladesh holidays',
  quickTemplates: 'Quick Templates',
  roleTitle: 'Role / Title',
  perWorkingDay: 'Per Working Day',
  fixedMonthly: 'Fixed Monthly',
  optionalDeductions: 'Optional Deductions',
  bdPublicHolidays: 'Bangladesh Public Holidays',
  refreshOnlineHolidays: 'Refresh Online Holidays',
  resetLocalHistory: 'Reset Local History',
  resetLocalHistoryDesc: 'Clear saved payslips and calendar logs on this device',
  clearData: 'Clear Data',
  clearModalTitle: 'Clear local payslips & calendar?',
  clearModalBody:
    'This removes saved payslips and daily attendance logs from this device. Your salary configuration stays intact.',
  clearRecords: 'Clear Records',
  effectiveFrom: 'Effective From',
  nextMonthLabel: 'Next Month',
  customLabel: 'Custom',
  newBasic: 'New Basic',
  saveScheduledChange: 'Save Scheduled Change',
  raiseHelperNote:
    'Past payslips remain untouched. Calendar cycles from the selected month onward will use this new salary automatically.',

  // Cloud
  accountAndCloudSync: 'Account & Cloud Sync',
  accountAndCloudSyncDesc:
    'Sign in with username & password, Google, or Apple for backup and sync.',
  syncing: 'Syncing...',
  offlineCached: 'Offline · cached locally',
  pendingSync: 'Pending sync',
  upToDate: 'Up to date',
  lastSync: 'Last sync',
  notSyncedYet: 'Not synced yet',
  syncNow: 'Sync Now',
  restore: 'Restore',
  localAccountInfo:
    'Signed in locally on this device. Your payslips, attendance, and settings stay stored offline in IndexedDB and can be exported as JSON anytime.',
  offlineDeviceStorage: 'Offline Device Storage',
  offlineDeviceStorageDesc: 'Stored in IndexedDB for instant offline access.',
  loggedDays: 'Logged Days',
  raises: 'Raises',
  exportJson: 'Export JSON',
  importJson: 'Import JSON',
  installOnPhone: 'Install on Phone',
  installOnPhoneDesc: 'Works offline like a native app on iOS and Android.',

  // AuthGate
  backToSignIn: 'Back to Sign In',
  resetPasswordTitle: 'Reset your password',
  signInTitle: 'Sign in to PayTrack',
  createAccountTitle: 'Create your account',
  resetPasswordDesc:
    'Enter the email address linked to your account and we will send a password reset link.',
  signInDesc: 'Access your personal salary, overtime, and attendance records.',
  createAccountDesc:
    'Start with a clean private workspace for your salary & attendance.',
  signIn: 'Sign In',
  createAccount: 'Create Account',
  accountEmail: 'Account Email',
  usernameOrEmail: 'Username or Email',
  password: 'Password',
  forgotPassword: 'Forgot password?',
  sendResetLink: 'Send Reset Link',
  sendResetLinkAgain: 'Send Reset Link Again',
  sendingLink: 'Sending link...',
  pleaseWait: 'Please wait...',
  orLabel: 'or',
  continueWithGoogle: 'Continue with Google',
  continueWithApple: 'Continue with Apple',
  signingIn: 'Signing in...',
  signOut: 'Sign out',

  // Registration 2-Step, Company Directory & Admin
  sectionLabel: 'Section',
  payGroupLabel: 'Pay Group',
  fullNameLabel: 'Full Name',
  employeeIdLabel: 'Employee / Staff ID',
  designationLabel: 'Designation',
  selectCompany: 'Select Your Company',
  changeCompany: 'Change Company',
  searchCompanyPlaceholder: 'Search companies...',
  noCompaniesMatch: 'No listed companies match your search.',
  noCompaniesYet: 'No companies listed yet.',
  companyNotListed: "My company isn't listed",
  useCustomSetup: 'Use Custom Setup',
  requestMyCompany: 'Request My Company',
  requestCompanySubtitle:
    'Submit your workplace so the Admin can add its official payroll rules.',
  submitRequest: 'Submit Request',
  requestSubmitted: 'Company request submitted',
  yourRequests: 'Your Requests',
  statusPending: 'Pending',
  statusApproved: 'Approved',
  statusRejected: 'Declined',
  useApprovedCompany: 'Use Company',
  step1Of2: 'Step 1 of 2 · Account & Company',
  step2Of2: 'Step 2 of 2 · Employee Details',
  onboardingStep1: 'Step 1 of 2 · Select Company',
  onboardingStep2: 'Step 2 of 2 · Employee Details',
  completeRegistrationTitle: 'Complete your profile',
  completeRegistrationDesc:
    'Select your company and fill in your employee details to start tracking pay.',
  nextEmployeeDetails: 'Next: Employee Details',
  completeRegistration: 'Complete Registration',
  backStep: 'Back',
  customPayGroupOther: 'Other',
  enterCustomPayGroup: 'Enter your pay group',
  companyRulesLockedTitle: 'Company Payroll Rules',
  companyRulesLockedNote:
    'Managed by PayTrack Admin · Updates automatically for active cycles while keeping past payslips safe.',
  customModeBannerTitle: 'Custom Mode Active',
  customModeBannerNote:
    'Your payroll rules are editable locally. Pick a listed company or request yours anytime.',
  employeeProfileSection: 'Employee Profile',
  employeeProfileDesc: 'Your personal workplace details shown on payslip receipts.',
  personalDeductionsDesc:
    'Personal tax/PF and fixed deductions remain editable even when company rules are locked.',
  adminTitle: 'Company Directory',
  adminSubtitle:
    'Define company-exclusive payroll rules once. Employees select their company and inherit updates automatically.',
  adminCompaniesTab: 'Companies',
  adminRequestsTab: 'Requests',
  addCompany: 'Add Company',
  editCompany: 'Edit Company',
  saveCompany: 'Save Company',
  archiveCompany: 'Archive',
  restoreCompany: 'Restore',
  archivedLabel: 'Archived',
  activeLabel: 'Active',
  payGroupsHint: 'Pay Groups (comma-separated, optional)',
  payGroupsPlaceholder: 'e.g. Worker, Operator, Staff, Officer',
  approveAndCreate: 'Approve & Create',
  declineRequest: 'Decline',
  noRequestsYet: 'No company requests yet.',
  companyRulesSyncedToast: 'Company payroll rules updated automatically',
  absentRuleLabel: 'Absent Deduction Rule',
  bdHolidaysEnabled: 'Included automatically',
  bdHolidaysDisabled: 'Manual only',
  requestAlsoSubmit: 'Also send a request to Admin to add this company',
  customModeLabel: 'Custom Mode',
  companySavedToast: 'Company saved',
  employeeProfileHeading: 'Employee Profile',
  companyPayrollRules: 'Company Payroll Rules',
  editButton: 'Edit',
  saveChanges: 'Save Changes',
  viewModeHint: 'Tap Edit to update your profile, salary, or personal allowances',
  editingModeHint: 'Editing settings — tap Save Changes when done',
  personalAllowancesHeading: 'Personal Allowances',
  foodBreakfastLabel: 'Food / Breakfast',
  userManagedAllowanceHint:
    'Set to 0 if not applicable (e.g. contractual workers).',
  adminUserManagedNote:
    'Attendance bonus and food/breakfast allowance are set individually by each employee.',
} as const;

export type TranslationKey = keyof typeof EN_STRINGS;

const BN_STRINGS: Record<TranslationKey, string> = {
  // Navigation & Global
  tabOverview: 'সারসংক্ষেপ',
  tabCalendar: 'ক্যালেন্ডার',
  tabConfig: 'সেটিংস',
  tabCloud: 'ক্লাউড',
  tabAdmin: 'অ্যাডমিন',
  checkingAccount: 'অ্যাকাউন্ট যাচাই করা হচ্ছে...',
  offlineBanner: 'অফলাইন মোড · সব তথ্য আপনার ডিভাইসে সংরক্ষিত আছে',
  privacyHideAmounts: 'বেতনের অঙ্ক লুকান',
  privacyShowAmounts: 'বেতনের অঙ্ক দেখান',
  switchToLight: 'লাইট মোডে যান',
  switchToDark: 'ডার্ক মোডে যান',
  switchLanguageLabel: 'Switch language to English',
  privacyPolicy: 'গোপনীয়তা নীতি',
  termsOfService: 'ব্যবহারের শর্তাবলী',

  // Overview
  netPay: 'নিট বেতন',
  heroUnconfiguredHint:
    'আপনার মাসিক বেতন দেখতে নিচে দ্রুত সেটআপ সম্পন্ন করুন',
  heroSyncedHint: 'সংরক্ষিত পে-স্লিপ ও ক্যালেন্ডারের সাথে সমন্বিত',
  heroLiveHint: 'ক্যালেন্ডার ও বেতন সেটিংস অনুযায়ী লাইভ হিসাব',
  openFullConfig: 'পূর্ণ সেটিংস খুলুন',
  viewDetailedBreakdown: 'বিস্তারিত হিসাব দেখুন',
  logAttendance: 'উপস্থিতি লিখুন',
  quickStartTitle: 'দ্রুত বেতন সেটআপ',
  quickStartSubtitle:
    'একবার মূল বেতন লিখুন—ভাতা ও নিয়ম যেকোনো সময় সেটিংসে বদলাতে পারবেন।',
  currency: 'মুদ্রা',
  basicSalary: 'মূল বেতন (বেসিক)',
  houseRent: 'বাড়ি ভাড়া',
  medical: 'চিকিৎসা ভাতা',
  other: 'অন্যান্য',
  payCycle: 'বেতন চক্র',
  weeklyOffDay: 'সাপ্তাহিক ছুটি',
  fixedLabel: 'নির্ধারিত',
  autoOtLabel: 'অটো ওটি',
  startTracking: 'হিসাব শুরু করুন',
  quickSetupError: 'অন্তত মূল বেতন লিখুন অথবা একটি টেমপ্লেট বেছে নিন।',
  today: 'আজ',
  savedLocally: 'ডিভাইসে সেভ হয়েছে',
  quickLogHint: '১-ট্যাপে আজকের উপস্থিতি ও ওটি',
  todaysOt: 'আজকের ওটি',
  clear: 'মুছুন',
  noSavedPayslipsYet: 'এখনো কোনো মাসিক পে-স্লিপ সেভ করা হয়নি',
  trendAndPayslips: 'ট্রেন্ড ও পে-স্লিপ',

  // Calendar
  previousMonth: 'আগের মাস',
  nextMonth: 'পরের মাস',
  selectMonthYear: 'মাস ও বছর নির্বাচন করুন',
  previousDay: 'আগের দিন',
  nextDay: 'পরের দিন',
  closeDayEditor: 'বন্ধ করুন',
  tapStatusOrOt: 'উপস্থিতি বা ওভারটাইম লিখুন',
  attendanceStatus: 'উপস্থিতির অবস্থা',
  overtimeHours: 'ওভারটাইম ঘণ্টা',
  copyPrevDayOt: 'আগের দিনের ওটি কপি করুন',
  noteOptional: 'নোট (ঐচ্ছিক)',
  notePlaceholder: 'শিফট নোট, উৎসব বা মনে রাখার তথ্য',
  batchWeek: 'সপ্তাহ ব্যাচ',
  batchWeekTitle: 'পুরো সপ্তাহে একসাথে প্রয়োগ',
  batchWeekSubtitle: 'এই সপ্তাহের নির্বাচিত দিনগুলো এক ট্যাপে আপডেট করুন।',
  batchDaysToUpdate: 'এই সপ্তাহের দিনসমূহ',
  selectWorkdays: 'কর্মদিবস',
  selectAll: 'সব দিন',
  batchApplyStatus: 'উপস্থিতি সেট করুন',
  batchKeepStatus: 'আগেরটাই রাখুন',
  batchApplyOt: 'ওটি ঘণ্টা সেট করুন',
  batchKeepOt: 'আগের ওটি রাখুন',
  batchSetOtValue: 'নতুন ওটি দিন',
  applyToDays: 'নির্বাচিত দিনে প্রয়োগ করুন',
  bonusAndAdvance: 'বোনাস ও অগ্রিম',
  monthlyAdjustmentsTitle: 'মাসিক বোনাস ও অগ্রিম',
  monthlyAdjustmentsSubtitle: 'শুধু এই মাসের এককালীন বোনাস বা অগ্রিম বেতন।',
  oneTimeBonus: 'এককালীন বোনাস',
  bonusLabelField: 'বোনাসের বিবরণ (ঐচ্ছিক)',
  bonusPlaceholder: 'যেমন: ঈদ বোনাস, ইনসেন্টিভ',
  salaryAdvance: 'অগ্রিম বেতন (অ্যাডভান্স)',
  advanceLabelField: 'অগ্রিমের বিবরণ (ঐচ্ছিক)',
  advancePlaceholder: 'যেমন: মাসের মাঝের অগ্রিম',
  saveAdjustments: 'সমন্বয় সেভ করুন',
  clearAdjustments: 'দুটোই মুছুন',
  estimatedNet: 'আনুমানিক নিট',
  savedUpToDate: 'সেভ আছে · হালনাগাদ',
  updatedSinceSave: 'সেভের পর পরিবর্তিত হয়েছে',
  notSavedYet: 'এখনো সেভ হয়নি',
  savedToOverview: 'সারসংক্ষেপে সেভ আছে',
  updateSavedMonth: 'সেভ করা মাস আপডেট করুন',
  saveMonthToOverview: 'মাসটি সেভ করুন',
  done: 'সম্পন্ন',
  cancel: 'বাতিল',
  swipeMonthHint: 'মাস বদলাতে বাম বা ডানে সোয়াইপ করুন',
  hasNote: 'নোট আছে',

  // Breakdown Drawer & Trend & Printable Payslip
  detailedBreakdown: 'বিস্তারিত বেতন বিবরণী',
  backToPayslips: 'পে-স্লিপ তালিকায় ফিরুন',
  closeDetailedBreakdown: 'বন্ধ করুন',
  thisMonth: 'এই মাস',
  netTrend: 'নিট ট্রেন্ড',
  payslipsTab: 'পে-স্লিপ',
  liveEstimate: 'লাইভ হিসাব',
  earnings: 'আয়সমূহ',
  medicalAllowance: 'চিকিৎসা ভাতা',
  otherAllowance: 'অন্যান্য ভাতা',
  attendanceBonus: 'হাজিরা বোনাস',
  overtime: 'ওভারটাইম',
  transportAllowance: 'যাতায়াত ভাতা',
  foodAllowance: 'খাবার ভাতা',
  grossEarnings: 'মোট আয় (গ্রস)',
  deductions: 'কর্তনসমূহ',
  absentAdjustment: 'অনুপস্থিতি কর্তন',
  taxPf: 'কর / পিএফ',
  fixedDeduction: 'নির্ধারিত কর্তন',
  totalDeductions: 'মোট কর্তন',
  netPayable: 'নিট প্রদেয় বেতন',
  printSavePdf: 'প্রিন্ট / পিডিএফ',
  editBonusAdvance: 'বোনাস / অগ্রিম',
  openInCalendar: 'ক্যালেন্ডারে খুলুন',
  averageSavedNet: 'গড় সংরক্ষিত নিট',
  highestSavedMonth: 'সর্বোচ্চ মাসিক বেতন',
  tapMonthToInspect: 'বিস্তারিত দেখতে যেকোনো মাসে ট্যাপ করুন',
  addMonth: 'মাস যোগ করুন',
  logMonthlyPayslip: 'মাসিক পে-স্লিপ লিখুন',
  monthLabel: 'মাস',
  workingDays: 'কর্মদিবস',
  absentDays: 'অনুপস্থিত',
  weeklyOff: 'সাপ্তাহিক ছুটি',
  holidays: 'সরকারি ছুটি',
  savePayslip: 'পে-স্লিপ সেভ করুন',
  emptyPayslipsTitle: 'কোনো পে-স্লিপ সেভ করা হয়নি',
  emptyPayslipsHint:
    'ক্যালেন্ডারে উপস্থিতি লিখে মাস সেভ করুন অথবা উপরে পুরোনো মাস যোগ করুন।',
  remove: 'মুছুন',
  trendPrivacyTitle: 'প্রাইভেসি মোডে অঙ্ক লুকানো আছে',
  trendPrivacyHint: 'নিট বেতনের ট্রেন্ড দেখতে উপরের চোখের আইকনে ট্যাপ করুন।',
  noTrendDataTitle: 'এখনো কোনো মাসিক তথ্য নেই',
  noTrendDataHint:
    'বেতন সেটআপ করুন বা ক্যালেন্ডার থেকে একটি মাস সেভ করলে ট্রেন্ড দেখা যাবে।',

  // Printable Receipt
  payslipReceipt: 'পে-স্লিপ রসিদ',
  payslipSubtitle: 'বেতন ও উপস্থিতির বিবরণী',
  printNow: 'প্রিন্ট / পিডিএফ সেভ',
  closePreview: 'বন্ধ করুন',
  employee: 'কর্মী',
  staffId: 'আইডি নম্বর',
  designation: 'পদবি',
  payPeriod: 'বেতন সময়কাল',
  slipNumber: 'স্লিপ নং',
  attendanceSummary: 'উপস্থিতির সারসংক্ষেপ',
  payableDays: 'বেতনযোগ্য দিন',
  generatedOn: 'তৈরির তারিখ',
  printHint: 'ডিজিটাল কপি রাখতে প্রিন্ট অপশনে "Save as PDF" বেছে নিন।',

  // Config
  autoSaveHint: 'বেতন ও চক্রের সেটিংস লেখার সাথে সাথে অটো-সেভ হয়',
  saving: 'সেভ হচ্ছে...',
  allChangesSaved: 'সব পরিবর্তন অফলাইনে সেভ হয়েছে',
  savedOffline: 'অফলাইনে সেভ আছে',
  salaryStructure: 'বেতন কাঠামো',
  salaryStructureDesc: 'বেতন পরিবর্তন করলে পুরোনো সেভ করা পে-স্লিপ বদলাবে না।',
  company: 'প্রতিষ্ঠান',
  yourName: 'আপনার নাম',
  optional: 'ঐচ্ছিক',
  fixedMonthlySalary: 'নির্ধারিত মাসিক বেতন',
  scheduleRaise: 'বেতন বৃদ্ধি / ইনক্রিমেন্ট শিডিউল করুন',
  scheduledSalaryChanges: 'নির্ধারিত বেতন পরিবর্তনসমূহ',
  payCycleAndOt: 'বেতন চক্র ও ওভারটাইম',
  payCycleAndOtDesc: 'কাট-অফ তারিখ, সাপ্তাহিক ছুটি, ওটি হার ও দৈনিক ভাতা।',
  payCycleStartDay: 'চক্র শুরুর তারিখ',
  overtimeRate: 'ওভারটাইম হার',
  customOtRate: 'কাস্টম ওটি হার',
  divisor: 'ভাগফল (Divisor)',
  hourlyOtRate: 'ঘণ্টাপ্রতি ওটি হার',
  transport: 'যাতায়াত',
  food: 'খাবার',
  moreSettings: 'আরও সেটিংস',
  moreSettingsDesc: 'ঐচ্ছিক কর্তন, দ্রুত টেমপ্লেট, ভাতা ও বাংলাদেশের সরকারি ছুটি',
  quickTemplates: 'দ্রুত টেমপ্লেট',
  roleTitle: 'পদবি / রোল',
  perWorkingDay: 'প্রতি কর্মদিবসে',
  fixedMonthly: 'নির্ধারিত মাসিক',
  optionalDeductions: 'ঐচ্ছিক কর্তন',
  bdPublicHolidays: 'বাংলাদেশের সরকারি ছুটি',
  refreshOnlineHolidays: 'অনলাইন ছুটি রিফ্রেশ করুন',
  resetLocalHistory: 'স্থানীয় ইতিহাস মুছুন',
  resetLocalHistoryDesc: 'এই ডিভাইসের সেভ করা পে-স্লিপ ও ক্যালেন্ডার লগ মুছুন',
  clearData: 'তথ্য মুছুন',
  clearModalTitle: 'স্থানীয় পে-স্লিপ ও ক্যালেন্ডার মুছবেন?',
  clearModalBody:
    'এটি এই ডিভাইস থেকে সেভ করা পে-স্লিপ ও দৈনিক উপস্থিতি মুছে ফেলবে। আপনার বেতন সেটিংস অক্ষত থাকবে।',
  clearRecords: 'রেকর্ড মুছুন',
  effectiveFrom: 'কার্যকর শুরু',
  nextMonthLabel: 'পরের মাস',
  customLabel: 'কাস্টম',
  newBasic: 'নতুন বেসিক',
  saveScheduledChange: 'পরিবর্তন সেভ করুন',
  raiseHelperNote:
    'পুরোনো পে-স্লিপ অপরিবর্তিত থাকবে। নির্বাচিত মাস থেকে ক্যালেন্ডারে নতুন বেতন স্বয়ংক্রিয়ভাবে প্রযোজ্য হবে।',

  // Cloud
  accountAndCloudSync: 'অ্যাকাউন্ট ও ক্লাউড সিঙ্ক',
  accountAndCloudSyncDesc:
    'ব্যাকআপ ও সিঙ্কের জন্য ইউজারনেম, Google বা Apple দিয়ে সাইন ইন করুন।',
  syncing: 'সিঙ্ক হচ্ছে...',
  offlineCached: 'অফলাইন · ডিভাইসে সংরক্ষিত',
  pendingSync: 'সিঙ্ক বাকি আছে',
  upToDate: 'হালনাগাদ আছে',
  lastSync: 'সর্বশেষ সিঙ্ক',
  notSyncedYet: 'এখনো সিঙ্ক হয়নি',
  syncNow: 'এখনই সিঙ্ক করুন',
  restore: 'রিস্টোর করুন',
  localAccountInfo:
    'এই ডিভাইসে লোকাল অ্যাকাউন্টে সাইন ইন করা আছে। আপনার সব তথ্য অফলাইনে সংরক্ষিত থাকে এবং যেকোনো সময় JSON হিসেবে এক্সপোর্ট করতে পারবেন।',
  offlineDeviceStorage: 'অফলাইন ডিভাইস স্টোরেজ',
  offlineDeviceStorageDesc: 'দ্রুত অফলাইন ব্যবহারের জন্য IndexedDB-তে সংরক্ষিত।',
  loggedDays: 'লগ করা দিন',
  raises: 'বেতন বৃদ্ধি',
  exportJson: 'JSON এক্সপোর্ট',
  importJson: 'JSON ইম্পোর্ট',
  installOnPhone: 'ফোনে ইনস্টল করুন',
  installOnPhoneDesc: 'iOS ও Android-এ নেটিভ অ্যাপের মতো অফলাইনে কাজ করে।',

  // AuthGate
  backToSignIn: 'সাইন ইন-এ ফিরুন',
  resetPasswordTitle: 'পাসওয়ার্ড রিসেট করুন',
  signInTitle: 'PayTrack-এ সাইন ইন করুন',
  createAccountTitle: 'নতুন অ্যাকাউন্ট তৈরি করুন',
  resetPasswordDesc:
    'আপনার অ্যাকাউন্টের ইমেইল দিন, আমরা পাসওয়ার্ড রিসেট লিংক পাঠাব।',
  signInDesc: 'আপনার ব্যক্তিগত বেতন, ওভারটাইম ও উপস্থিতির হিসাব দেখুন।',
  createAccountDesc: 'বেতন ও উপস্থিতির হিসাবের জন্য পরিচ্ছন্ন প্রাইভেট অ্যাকাউন্ট খুলুন।',
  signIn: 'সাইন ইন',
  createAccount: 'অ্যাকাউন্ট তৈরি',
  accountEmail: 'অ্যাকাউন্ট ইমেইল',
  usernameOrEmail: 'ইউজারনেম বা ইমেইল',
  password: 'পাসওয়ার্ড',
  forgotPassword: 'পাসওয়ার্ড ভুলে গেছেন?',
  sendResetLink: 'রিসেট লিংক পাঠান',
  sendResetLinkAgain: 'আবার রিসেট লিংক পাঠান',
  sendingLink: 'লিংক পাঠানো হচ্ছে...',
  pleaseWait: 'অনুগ্রহ করে অপেক্ষা করুন...',
  orLabel: 'অথবা',
  continueWithGoogle: 'Google দিয়ে চালিয়ে যান',
  continueWithApple: 'Apple দিয়ে চালিয়ে যান',
  signingIn: 'সাইন ইন হচ্ছে...',
  signOut: 'সাইন আউট',

  // Registration 2-Step, Company Directory & Admin
  sectionLabel: 'সেকশন',
  payGroupLabel: 'পে-গ্রুপ',
  fullNameLabel: 'পূর্ণ নাম',
  employeeIdLabel: 'কর্মী আইডি নম্বর',
  designationLabel: 'পদবি',
  selectCompany: 'আপনার প্রতিষ্ঠান নির্বাচন করুন',
  changeCompany: 'প্রতিষ্ঠান বদলান',
  searchCompanyPlaceholder: 'প্রতিষ্ঠান খুঁজুন...',
  noCompaniesMatch: 'আপনার খোঁজা নামে কোনো প্রতিষ্ঠান পাওয়া যায়নি।',
  noCompaniesYet: 'এখনো কোনো প্রতিষ্ঠান যুক্ত হয়নি।',
  companyNotListed: 'আমার প্রতিষ্ঠান তালিকায় নেই',
  useCustomSetup: 'কাস্টম সেটআপ ব্যবহার করুন',
  requestMyCompany: 'প্রতিষ্ঠান যুক্ত করার অনুরোধ',
  requestCompanySubtitle:
    'আপনার প্রতিষ্ঠানের নাম পাঠান যাতে অ্যাডমিন এর বেতন নিয়ম যুক্ত করতে পারেন।',
  submitRequest: 'অনুরোধ পাঠান',
  requestSubmitted: 'প্রতিষ্ঠান যুক্ত করার অনুরোধ পাঠানো হয়েছে',
  yourRequests: 'আপনার অনুরোধসমূহ',
  statusPending: 'অপেক্ষমাণ',
  statusApproved: 'অনুমোদিত',
  statusRejected: 'বাতিল',
  useApprovedCompany: 'নির্বাচন করুন',
  step1Of2: 'ধাপ ১/২ · অ্যাকাউন্ট ও প্রতিষ্ঠান',
  step2Of2: 'ধাপ ২/২ · কর্মীর তথ্য',
  onboardingStep1: 'ধাপ ১/২ · প্রতিষ্ঠান নির্বাচন',
  onboardingStep2: 'ধাপ ২/২ · কর্মীর তথ্য',
  completeRegistrationTitle: 'আপনার প্রোফাইল সম্পূর্ণ করুন',
  completeRegistrationDesc:
    'বেতন হিসাব শুরু করতে আপনার প্রতিষ্ঠান বেছে নিন এবং কর্মীর তথ্য দিন।',
  nextEmployeeDetails: 'পরবর্তী: কর্মীর তথ্য',
  completeRegistration: 'নিবন্ধন সম্পন্ন করুন',
  backStep: 'পেছনে',
  customPayGroupOther: 'অন্যান্য',
  enterCustomPayGroup: 'আপনার পে-গ্রুপ লিখুন',
  companyRulesLockedTitle: 'প্রতিষ্ঠানের বেতন নিয়মাবলী',
  companyRulesLockedNote:
    'অ্যাডমিন দ্বারা পরিচালিত · চলতি চক্রে স্বয়ংক্রিয়ভাবে আপডেট হয়, পুরোনো পে-স্লিপ নিরাপদ থাকে।',
  customModeBannerTitle: 'কাস্টম মোড চালু আছে',
  customModeBannerNote:
    'বেতনের নিয়ম আপনি নিজে সম্পাদনা করতে পারবেন। চাইলে তালিকাভুক্ত প্রতিষ্ঠান বেছে নিন।',
  employeeProfileSection: 'কর্মীর প্রোফাইল',
  employeeProfileDesc: 'আপনার চাকরির তথ্য যা পে-স্লিপ রসিদে প্রদর্শিত হয়।',
  personalDeductionsDesc:
    'ব্যক্তিগত কর/পিএফ এবং নির্ধারিত কর্তন সবসময় আপনি নিজে পরিবর্তন করতে পারবেন।',
  adminTitle: 'প্রতিষ্ঠান ডিরেক্টরি',
  adminSubtitle:
    'প্রতিটি প্রতিষ্ঠানের বেতন নিয়ম একবার নির্ধারণ করুন। কর্মীরা প্রতিষ্ঠান বেছে নিলেই নিয়ম স্বয়ংক্রিয়ভাবে প্রযোজ্য হবে।',
  adminCompaniesTab: 'প্রতিষ্ঠানসমূহ',
  adminRequestsTab: 'অনুরোধসমূহ',
  addCompany: 'প্রতিষ্ঠান যোগ করুন',
  editCompany: 'প্রতিষ্ঠান সম্পাদনা',
  saveCompany: 'প্রতিষ্ঠান সেভ করুন',
  archiveCompany: 'আর্কাইভ',
  restoreCompany: 'পুনরুদ্ধার',
  archivedLabel: 'আর্কাইভড',
  activeLabel: 'সক্রিয়',
  payGroupsHint: 'পে-গ্রুপসমূহ (কমা দিয়ে আলাদা, ঐচ্ছিক)',
  payGroupsPlaceholder: 'যেমন: Worker, Operator, Staff, Officer',
  approveAndCreate: 'অনুমোদন ও তৈরি',
  declineRequest: 'প্রত্যাখ্যান',
  noRequestsYet: 'এখনো কোনো অনুরোধ আসেনি।',
  companyRulesSyncedToast: 'প্রতিষ্ঠানের বেতন নিয়ম স্বয়ংক্রিয়ভাবে আপডেট হয়েছে',
  absentRuleLabel: 'অনুপস্থিতি কর্তনের নিয়ম',
  bdHolidaysEnabled: 'স্বয়ংক্রিয়ভাবে যুক্ত',
  bdHolidaysDisabled: 'শুধু ম্যানুয়াল',
  requestAlsoSubmit: 'প্রতিষ্ঠানটি তালিকায় যুক্ত করতে অ্যাডমিনকে অনুরোধ পাঠান',
  customModeLabel: 'কাস্টম মোড',
  companySavedToast: 'প্রতিষ্ঠান সেভ হয়েছে',
  employeeProfileHeading: 'কর্মীর প্রোফাইল',
  companyPayrollRules: 'প্রতিষ্ঠানের বেতন নিয়মাবলী',
  editButton: 'সম্পাদনা',
  saveChanges: 'পরিবর্তন সেভ করুন',
  viewModeHint:
    'প্রোফাইল, বেতন বা ব্যক্তিগত ভাতা পরিবর্তন করতে সম্পাদনা ট্যাপ করুন',
  editingModeHint: 'সম্পাদনা চালু আছে — শেষ হলে পরিবর্তন সেভ করুন ট্যাপ করুন',
  personalAllowancesHeading: 'ব্যক্তিগত ভাতা',
  foodBreakfastLabel: 'খাবার / নাস্তা ভাতা',
  userManagedAllowanceHint:
    'প্রযোজ্য না হলে ০ রাখুন (যেমন: চুক্তিভিত্তিক কর্মী)।',
  adminUserManagedNote:
    'হাজিরা বোনাস ও খাবার/নাস্তা ভাতা প্রতিটি কর্মী নিজে সেট করেন।',
};

export const TRANSLATIONS: Record<AppLanguage, Record<TranslationKey, string>> = {
  en: EN_STRINGS,
  bn: BN_STRINGS,
};

export function t(lang: AppLanguage, key: TranslationKey): string {
  return TRANSLATIONS[lang][key] ?? EN_STRINGS[key];
}

export function getTabLabel(tab: AppTab, lang: AppLanguage): string {
  switch (tab) {
    case 'overview':
      return t(lang, 'tabOverview');
    case 'calendar':
      return t(lang, 'tabCalendar');
    case 'config':
      return t(lang, 'tabConfig');
    case 'cloud':
      return t(lang, 'tabCloud');
    case 'admin':
      return t(lang, 'tabAdmin');
  }
}

export function formatDisplayCurrency(
  amount: number,
  symbol = '৳',
  privacyHidden = false
): string {
  if (privacyHidden) return MASKED_AMOUNT;
  return formatCurrency(amount, symbol);
}

export function localizeMonthTitle(
  year: number,
  month1Based: number,
  lang: AppLanguage
): string {
  const idx = Math.max(0, Math.min(11, month1Based - 1));
  const name = lang === 'bn' ? BN_MONTHS[idx] : EN_MONTHS[idx];
  return `${name} ${year}`;
}

export function localizeMonthTitleFromOrder(
  monthOrder: number,
  fallbackTitle: string,
  lang: AppLanguage
): string {
  if (lang === 'en') return fallbackTitle;
  const year = Math.floor(monthOrder / 100);
  const month1Based = monthOrder % 100;
  if (year >= 2000 && year <= 2100 && month1Based >= 1 && month1Based <= 12) {
    return localizeMonthTitle(year, month1Based, lang);
  }
  return fallbackTitle;
}

export function localizeRangeShort(
  startKey: string,
  endKey: string,
  lang: AppLanguage
): string {
  const s = parseDateKey(startKey);
  const e = parseDateKey(endKey);
  const shortMonths = lang === 'bn' ? BN_SHORT_MONTHS : EN_SHORT_MONTHS;
  return `${s.getDate()} ${shortMonths[s.getMonth()]} – ${e.getDate()} ${shortMonths[e.getMonth()]}`;
}

export function localizeShortDisplayDate(dateKey: string, lang: AppLanguage): string {
  const d = parseDateKey(dateKey);
  if (lang === 'en') {
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return `${BN_WEEKDAYS[d.getDay()]}, ${d.getDate()} ${BN_SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function localizeDayPillDate(dateKey: string, lang: AppLanguage): string {
  const d = parseDateKey(dateKey);
  const weekdays = lang === 'bn' ? BN_WEEKDAYS : EN_WEEKDAYS;
  const shortMonths = lang === 'bn' ? BN_SHORT_MONTHS : EN_SHORT_MONTHS;
  return `${weekdays[d.getDay()]} · ${d.getDate()} ${shortMonths[d.getMonth()]}`;
}

export function getWeekdayLabels(lang: AppLanguage): string[] {
  return lang === 'bn' ? BN_WEEKDAYS : EN_WEEKDAYS;
}

export function getWeeklyOffLabel(off: WeeklyOffDay, lang: AppLanguage): string {
  if (lang === 'bn') {
    if (off === 'SATURDAY') return 'শনিবার';
    if (off === 'SUNDAY') return 'রবিবার';
    return 'শুক্রবার';
  }
  if (off === 'SATURDAY') return 'Saturday';
  if (off === 'SUNDAY') return 'Sunday';
  return 'Friday';
}

export function getAttendanceStatusLabel(
  status: AttendanceStatus,
  lang: AppLanguage
): string {
  if (lang === 'bn') {
    switch (status) {
      case 'PRESENT':
        return 'উপস্থিত';
      case 'BASIC_ABSENT':
        return 'অনুপস্থিত';
      case 'FRIDAY':
        return 'ছুটি';
      case 'HOLIDAY':
        return 'সরকারি ছুটি';
      case 'COFF':
        return 'সি-অফ';
      case 'LATE':
        return 'দেরি';
    }
  }
  switch (status) {
    case 'PRESENT':
      return 'Present';
    case 'BASIC_ABSENT':
      return 'Absent';
    case 'FRIDAY':
      return 'Off';
    case 'HOLIDAY':
      return 'Holiday';
    case 'COFF':
      return 'C-Off';
    case 'LATE':
      return 'Late';
  }
}

export function getAttendanceStatusShort(
  status: AttendanceStatus,
  lang: AppLanguage
): string {
  if (lang === 'bn') {
    switch (status) {
      case 'PRESENT':
        return 'উপ';
      case 'BASIC_ABSENT':
        return 'অনু';
      case 'FRIDAY':
        return 'ছুটি';
      case 'HOLIDAY':
        return 'স.ছুটি';
      case 'COFF':
        return 'সি-অফ';
      case 'LATE':
        return 'দেরি';
    }
  }
  switch (status) {
    case 'PRESENT':
      return 'P';
    case 'BASIC_ABSENT':
      return 'Abs';
    case 'FRIDAY':
      return 'Off';
    case 'HOLIDAY':
      return 'Hol';
    case 'COFF':
      return 'C-Off';
    case 'LATE':
      return 'Late';
  }
}

export function formatCycleCountdownText(
  cycle: Pick<PayCycleInfo, 'periodStart' | 'periodEnd'>,
  todayKey: string,
  lang: AppLanguage
): string {
  const info = getCycleDaysRemaining(cycle, todayKey);
  const endDate = parseDateKey(cycle.periodEnd);
  const shortMonths = lang === 'bn' ? BN_SHORT_MONTHS : EN_SHORT_MONTHS;
  const endLabel = `${shortMonths[endDate.getMonth()]} ${endDate.getDate()}`;

  if (info.status === 'last_day') {
    return lang === 'bn'
      ? `চক্রের শেষ দিন · শেষ ${endLabel}`
      : `Last day of cycle · Ends ${endLabel}`;
  }
  if (info.status === 'ended') {
    return lang === 'bn'
      ? `চক্র শেষ হয়েছে · ${endLabel}`
      : `Cycle ended · ${endLabel}`;
  }
  if (info.status === 'upcoming') {
    return lang === 'bn'
      ? `${info.daysUntilStart} দিন পর শুরু · শেষ ${endLabel}`
      : `Starts in ${info.daysUntilStart} ${info.daysUntilStart === 1 ? 'day' : 'days'} · Ends ${endLabel}`;
  }
  return lang === 'bn'
    ? `চক্রের ${info.daysLeft} দিন বাকি · শেষ ${endLabel}`
    : `${info.daysLeft} ${info.daysLeft === 1 ? 'day' : 'days'} left in cycle · Ends ${endLabel}`;
}
