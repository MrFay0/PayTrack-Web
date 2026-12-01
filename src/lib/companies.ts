import type {
  AbsentRule,
  AppLanguage,
  CompanyProfile,
  CompanyRequest,
  PayrollConfig,
  RegistrationCompanyChoice,
  RegistrationEmployeeDetails,
  RegistrationPayload,
  WeeklyOffDay,
} from '../types/payroll';

export const ADMIN_EMAIL = 'mrfay.fahim@gmail.com';

const COMPANIES_CACHE_KEY = 'paytrack_companies_catalog_v1';
const LOCAL_COMPANIES_KEY = 'paytrack_local_dev_companies_v1';
const LOCAL_REQUESTS_KEY = 'paytrack_local_dev_company_requests_v1';

export function isAdminUser(
  email?: string | null,
  emailVerified?: boolean | null,
  isLocalMode = false
): boolean {
  const normalized = (email || '').trim().toLowerCase();
  if (normalized !== ADMIN_EMAIL) return false;
  if (isLocalMode) return true;
  return emailVerified === true;
}

/**
 * Applies ONLY Admin-managed company-exclusive rules onto a user's PayrollConfig.
 * Strictly preserves all personal fields (Name, ID, Section, Designation, Pay Group,
 * Basic Salary, House Rent, Medical, Other Fixed Allowance, Tax/PF %, Fixed Deduction).
 */
export function applyCompanyRulesToConfig(
  config: PayrollConfig,
  company: CompanyProfile
): PayrollConfig {
  return {
    ...config,
    companyId: company.id,
    companyName: company.name,
    currencySymbol: company.currencySymbol,
    cycleStartDay: company.cycleStartDay,
    weeklyOffDay: company.weeklyOffDay,
    otDivisor: company.otDivisor,
    customOtRate: company.customOtRate,
    absentRule: company.absentRule,
    transportMode: company.transportMode,
    transportRate: company.transportRate,
    foodMode: company.foodMode,
    foodRate: company.foodRate,
    attendanceBonus: company.attendanceBonus,
    autoSyncBdHolidays: company.autoSyncBdHolidays,
    updatedAt: Date.now(),
  };
}

/**
 * Checks whether any company-exclusive rule differs between a user's active config
 * and the latest Admin-managed CompanyProfile.
 */
export function hasCompanyRuleChanges(
  config: PayrollConfig,
  company: CompanyProfile
): boolean {
  return (
    config.companyId !== company.id ||
    config.companyName !== company.name ||
    config.currencySymbol !== company.currencySymbol ||
    config.cycleStartDay !== company.cycleStartDay ||
    config.weeklyOffDay !== company.weeklyOffDay ||
    config.otDivisor !== company.otDivisor ||
    config.customOtRate !== company.customOtRate ||
    config.absentRule !== company.absentRule ||
    config.transportMode !== company.transportMode ||
    config.transportRate !== company.transportRate ||
    config.foodMode !== company.foodMode ||
    config.foodRate !== company.foodRate ||
    config.attendanceBonus !== company.attendanceBonus ||
    config.autoSyncBdHolidays !== company.autoSyncBdHolidays
  );
}

/**
 * Resolves the Admin-managed CompanyProfile linked to a user's config.
 * - Matches by `companyId` first (even if archived, so existing users keep their rules).
 * - If `companyId` is undefined (legacy Android-synced doc), falls back to exact
 *   case-insensitive active `companyName` match.
 * - If `companyId === ''` (explicit Custom Mode), returns null.
 */
export function findLinkedCompany(
  config: PayrollConfig,
  companies: CompanyProfile[]
): CompanyProfile | null {
  if (config.companyId) {
    const byId = companies.find((c) => c.id === config.companyId);
    if (byId) return byId;
  }
  if (config.companyId === undefined) {
    const normalizedName = (config.companyName || '').trim().toLowerCase();
    if (normalizedName) {
      const byName = companies.find(
        (c) => c.isActive && c.name.trim().toLowerCase() === normalizedName
      );
      if (byName) return byName;
    }
  }
  return null;
}

export function isUsingLockedCompany(
  config: PayrollConfig,
  companies: CompanyProfile[]
): boolean {
  return findLinkedCompany(config, companies) !== null;
}

export function getAbsentRuleShortLabel(
  rule: AbsentRule,
  lang: AppLanguage = 'en'
): string {
  if (lang === 'bn') {
    switch (rule) {
      case 'BASIC_30_DAYS':
        return 'বেসিক ÷ ৩০ দিন';
      case 'GROSS_CYCLE_DAYS':
        return 'গ্রস ÷ চক্রের দিন';
      case 'GROSS_30_DAYS':
        return 'গ্রস ÷ ৩০ দিন';
      default:
        return 'বেসিক ÷ চক্রের দিন';
    }
  }
  switch (rule) {
    case 'BASIC_30_DAYS':
      return 'Basic ÷ 30d';
    case 'GROSS_CYCLE_DAYS':
      return 'Gross ÷ Cycle';
    case 'GROSS_30_DAYS':
      return 'Gross ÷ 30d';
    default:
      return 'Basic ÷ Cycle';
  }
}

export function formatCycleStartShort(
  cycleStartDay: number,
  lang: AppLanguage = 'en'
): string {
  const day = Math.max(1, Math.min(28, Math.round(cycleStartDay || 1)));
  if (lang === 'bn') {
    if (day === 1) return '১–শেষ তারিখ';
    return `${day}–${day - 1} তারিখ`;
  }
  if (day === 1) return '1st–End';
  const prev = day - 1;
  return `${day}${ordinalSuffix(day)}–${prev}${ordinalSuffix(prev)}`;
}

function ordinalSuffix(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  switch (n % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
}

function shortWeeklyOff(off: WeeklyOffDay, lang: AppLanguage): string {
  if (lang === 'bn') {
    if (off === 'SATURDAY') return 'শনি ছুটি';
    if (off === 'SUNDAY') return 'রবি ছুটি';
    return 'শুক্র ছুটি';
  }
  if (off === 'SATURDAY') return 'Sat Off';
  if (off === 'SUNDAY') return 'Sun Off';
  return 'Fri Off';
}

export function formatCompanyRuleSummary(
  company: Pick<
    CompanyProfile,
    | 'currencySymbol'
    | 'cycleStartDay'
    | 'weeklyOffDay'
    | 'otDivisor'
    | 'customOtRate'
  >,
  lang: AppLanguage = 'en'
): string {
  const cycle = formatCycleStartShort(company.cycleStartDay, lang);
  const off = shortWeeklyOff(company.weeklyOffDay, lang);
  const ot =
    company.otDivisor > 0
      ? lang === 'bn'
        ? `ওটি বেসিক÷${company.otDivisor}`
        : `OT Basic÷${company.otDivisor}`
      : lang === 'bn'
        ? `ওটি ${company.currencySymbol}${company.customOtRate}/ঘণ্টা`
        : `OT ${company.currencySymbol}${company.customOtRate}/hr`;
  return `${cycle} · ${off} · ${ot}`;
}

export function parsePayGroupsInput(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim().slice(0, 40);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 20) break;
  }
  return out;
}

export function validateRegistrationStep1(
  choice: RegistrationCompanyChoice | null
): string | null {
  if (!choice) {
    return 'Please select your company to continue.';
  }
  if (choice.mode === 'listed') {
    if (!choice.company || !choice.company.id) {
      return 'Please select a company from the list.';
    }
    return null;
  }
  const customName = (choice.customCompanyName || '').trim();
  if (customName.length < 2) {
    return 'Enter your company name (at least 2 characters).';
  }
  if (customName.length > 100) {
    return 'Company name must be 100 characters or fewer.';
  }
  return null;
}

export function validateRegistrationStep2(
  details: RegistrationEmployeeDetails
): string | null {
  if (details.employeeName.trim().length < 2) {
    return 'Please enter your full name.';
  }
  if (details.employeeId.trim().length < 1) {
    return 'Please enter your employee ID.';
  }
  if (details.section.trim().length < 1) {
    return 'Please enter your section or department.';
  }
  if (details.designation.trim().length < 1) {
    return 'Please enter your designation.';
  }
  if (details.payGroup.trim().length < 1) {
    return 'Please select or enter your pay group.';
  }
  return null;
}

export function buildConfigFromRegistration(
  baseConfig: PayrollConfig,
  payload: RegistrationPayload
): PayrollConfig {
  const employeePatch = {
    employeeName: payload.employee.employeeName.trim().slice(0, 100),
    employeeId: payload.employee.employeeId.trim().slice(0, 60),
    section: payload.employee.section.trim().slice(0, 80),
    designation: payload.employee.designation.trim().slice(0, 100),
    payGroup: payload.employee.payGroup.trim().slice(0, 80),
  };

  if (payload.companyChoice.mode === 'listed' && payload.companyChoice.company) {
    const withRules = applyCompanyRulesToConfig(
      baseConfig,
      payload.companyChoice.company
    );
    return {
      ...withRules,
      ...employeePatch,
      updatedAt: Date.now(),
    };
  }

  return {
    ...baseConfig,
    companyId: '',
    companyName: (payload.companyChoice.customCompanyName || '').trim().slice(0, 100),
    cycleStartDay: Math.max(
      1,
      Math.min(
        28,
        Math.round(
          payload.companyChoice.suggestedCycleStartDay || baseConfig.cycleStartDay || 1
        )
      )
    ),
    weeklyOffDay:
      payload.companyChoice.suggestedWeeklyOffDay || baseConfig.weeklyOffDay || 'FRIDAY',
    ...employeePatch,
    updatedAt: Date.now(),
  };
}

/**
 * Determines whether a freshly authenticated Google/Apple user must complete
 * the mandatory 2-step registration (Company + Employee Details) before entering the app.
 * Returning users (who already have a company or saved payslips or configured salary)
 * and the Admin account skip this gate.
 */
export function needsRegistrationCompletion(
  config: PayrollConfig,
  payslipsCount: number,
  isAdmin: boolean
): boolean {
  if (isAdmin) return false;
  if (payslipsCount > 0) return false;
  const hasExistingSalary =
    config.basicSalary > 0 ||
    config.houseRent > 0 ||
    config.medicalAllowance > 0 ||
    config.otherFixedAllowance > 0;
  if (hasExistingSalary) return false;

  const hasCompany = Boolean(config.companyId || config.companyName.trim());
  const hasEmployeeDetails = Boolean(
    config.employeeName.trim() &&
      config.employeeId.trim() &&
      config.section.trim() &&
      config.designation.trim() &&
      config.payGroup.trim()
  );

  return !hasCompany || !hasEmployeeDetails;
}

export function slugifyCompanyId(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 7);
  return base ? `co_${base}_${suffix}` : `co_${Date.now().toString(36)}_${suffix}`;
}

export function createCompanyRequestId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `req_${Date.now().toString(36)}_${rand}`;
}

// --- Offline catalog cache & local-dev storage ---

export function loadCachedCompanies(): CompanyProfile[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(COMPANIES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CompanyProfile[]) : [];
  } catch {
    return [];
  }
}

export function saveCachedCompanies(companies: CompanyProfile[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(COMPANIES_CACHE_KEY, JSON.stringify(companies));
  } catch {
    // ignore storage quota
  }
}

const DEFAULT_LOCAL_DEV_COMPANIES: CompanyProfile[] = [
  {
    id: 'co_dhaka_garments_demo',
    name: 'Dhaka Knitwear & Apparel Ltd.',
    currencySymbol: '৳',
    cycleStartDay: 26,
    weeklyOffDay: 'FRIDAY',
    otDivisor: 104,
    customOtRate: 0,
    absentRule: 'BASIC_CYCLE_DAYS',
    transportMode: 'DAILY',
    transportRate: 30,
    foodMode: 'DAILY',
    foodRate: 60,
    attendanceBonus: 1000,
    autoSyncBdHolidays: true,
    payGroups: ['Worker', 'Operator', 'Staff', 'Officer'],
    isActive: true,
    createdAt: 1735689600000,
    updatedAt: 1735689600000,
  },
  {
    id: 'co_bengal_tech_demo',
    name: 'Bengal Logistics & Tech',
    currencySymbol: '৳',
    cycleStartDay: 1,
    weeklyOffDay: 'FRIDAY',
    otDivisor: 208,
    customOtRate: 0,
    absentRule: 'GROSS_30_DAYS',
    transportMode: 'MONTHLY',
    transportRate: 1500,
    foodMode: 'MONTHLY',
    foodRate: 2000,
    attendanceBonus: 500,
    autoSyncBdHolidays: true,
    payGroups: ['Staff', 'Executive', 'Management'],
    isActive: true,
    createdAt: 1735689600000,
    updatedAt: 1735689600000,
  },
];

export function loadLocalDevCompanies(): CompanyProfile[] {
  if (typeof localStorage === 'undefined') return [...DEFAULT_LOCAL_DEV_COMPANIES];
  try {
    const raw = localStorage.getItem(LOCAL_COMPANIES_KEY);
    if (!raw) {
      localStorage.setItem(
        LOCAL_COMPANIES_KEY,
        JSON.stringify(DEFAULT_LOCAL_DEV_COMPANIES)
      );
      return [...DEFAULT_LOCAL_DEV_COMPANIES];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CompanyProfile[]) : [];
  } catch {
    return [...DEFAULT_LOCAL_DEV_COMPANIES];
  }
}

export function saveLocalDevCompanies(companies: CompanyProfile[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_COMPANIES_KEY, JSON.stringify(companies));
  } catch {
    // ignore
  }
}

export function loadLocalDevRequests(): CompanyRequest[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_REQUESTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CompanyRequest[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalDevRequests(requests: CompanyRequest[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_REQUESTS_KEY, JSON.stringify(requests));
  } catch {
    // ignore
  }
}
