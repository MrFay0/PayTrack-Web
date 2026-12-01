import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyProfile, PayrollConfig } from '../types/payroll';
import { createDefaultConfig } from './payroll';
import {
  ADMIN_EMAIL,
  applyCompanyRulesToConfig,
  buildConfigFromRegistration,
  findLinkedCompany,
  formatCompanyRuleSummary,
  hasCompanyRuleChanges,
  isAdminUser,
  isUsingLockedCompany,
  needsRegistrationCompletion,
  parsePayGroupsInput,
  validateRegistrationStep1,
  validateRegistrationStep2,
} from './companies';

const SAMPLE_COMPANY: CompanyProfile = {
  id: 'co_apex_footwear',
  name: 'Apex Footwear Ltd.',
  currencySymbol: '৳',
  cycleStartDay: 26,
  weeklyOffDay: 'FRIDAY',
  otDivisor: 104,
  customOtRate: 0,
  absentRule: 'BASIC_CYCLE_DAYS',
  transportMode: 'DAILY',
  transportRate: 40,
  foodMode: 'DAILY',
  foodRate: 70,
  attendanceBonus: 1200,
  autoSyncBdHolidays: true,
  payGroups: ['Worker', 'Staff', 'Officer'],
  isActive: true,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

test('isAdminUser enforces exact admin email and email verification in cloud mode', () => {
  assert.equal(isAdminUser(ADMIN_EMAIL, true, false), true);
  assert.equal(isAdminUser('MRFAY.FAHIM@GMAIL.COM', true, false), true);
  assert.equal(isAdminUser(ADMIN_EMAIL, false, false), false);
  assert.equal(isAdminUser('someone@gmail.com', true, false), false);
  assert.equal(isAdminUser(ADMIN_EMAIL, false, true), true);
});

test('applyCompanyRulesToConfig updates company rules while preserving personal salary, profile, food, and attendance bonus', () => {
  const base: PayrollConfig = {
    ...createDefaultConfig('Md. Rahim'),
    employeeId: 'EMP-204',
    section: 'Sewing Line 3',
    designation: 'Senior Operator',
    payGroup: 'Worker',
    basicSalary: 14000,
    houseRent: 7000,
    medicalAllowance: 1850,
    otherFixedAllowance: 500,
    attendanceBonus: 0, // Contractual worker: 0 bonus
    foodMode: 'DAILY',
    foodRate: 0, // Contractual worker: 0 breakfast/food allowance
    taxPercent: 2.5,
    fixedDeduction: 150,
  };

  const merged = applyCompanyRulesToConfig(base, SAMPLE_COMPANY);

  // Company-exclusive rules updated
  assert.equal(merged.companyId, 'co_apex_footwear');
  assert.equal(merged.companyName, 'Apex Footwear Ltd.');
  assert.equal(merged.cycleStartDay, 26);
  assert.equal(merged.weeklyOffDay, 'FRIDAY');
  assert.equal(merged.otDivisor, 104);
  assert.equal(merged.transportRate, 40);
  assert.equal(merged.autoSyncBdHolidays, true);

  // User-managed fields (including Attendance Bonus & Food/Breakfast) untouched
  assert.equal(merged.employeeName, 'Md. Rahim');
  assert.equal(merged.employeeId, 'EMP-204');
  assert.equal(merged.section, 'Sewing Line 3');
  assert.equal(merged.designation, 'Senior Operator');
  assert.equal(merged.payGroup, 'Worker');
  assert.equal(merged.basicSalary, 14000);
  assert.equal(merged.houseRent, 7000);
  assert.equal(merged.medicalAllowance, 1850);
  assert.equal(merged.otherFixedAllowance, 500);
  assert.equal(merged.attendanceBonus, 0);
  assert.equal(merged.foodRate, 0);
  assert.equal(merged.foodMode, 'DAILY');
  assert.equal(merged.taxPercent, 2.5);
  assert.equal(merged.fixedDeduction, 150);

  // Permanent worker with personal bonus & food also keeps them when company updates
  const permanentMerged = applyCompanyRulesToConfig(
    { ...base, attendanceBonus: 1200, foodMode: 'DAILY', foodRate: 65 },
    SAMPLE_COMPANY
  );
  assert.equal(permanentMerged.attendanceBonus, 1200);
  assert.equal(permanentMerged.foodRate, 65);

  // No rule changes detected immediately after applying
  assert.equal(hasCompanyRuleChanges(merged, SAMPLE_COMPANY), false);

  // Changing legacy foodRate/attendanceBonus on CompanyProfile does NOT trigger sync
  assert.equal(
    hasCompanyRuleChanges(merged, { ...SAMPLE_COMPANY, attendanceBonus: 2000, foodRate: 90 }),
    false
  );

  // Admin updates transport rate -> detected immediately
  const updatedCompany = { ...SAMPLE_COMPANY, transportRate: 55 };
  assert.equal(hasCompanyRuleChanges(merged, updatedCompany), true);
});

test('findLinkedCompany matches by ID, falls back on legacy docs, and respects explicit Custom Mode', () => {
  const linkedConfig = applyCompanyRulesToConfig(
    createDefaultConfig(),
    SAMPLE_COMPANY
  );
  assert.equal(findLinkedCompany(linkedConfig, [SAMPLE_COMPANY])?.id, SAMPLE_COMPANY.id);
  assert.equal(isUsingLockedCompany(linkedConfig, [SAMPLE_COMPANY]), true);

  // Explicit Custom Mode (companyId === '') never auto-locks even if name matches
  const customConfig: PayrollConfig = {
    ...createDefaultConfig(),
    companyId: '',
    companyName: 'Apex Footwear Ltd.',
  };
  assert.equal(findLinkedCompany(customConfig, [SAMPLE_COMPANY]), null);
  assert.equal(isUsingLockedCompany(customConfig, [SAMPLE_COMPANY]), false);

  // Legacy Android config (companyId === undefined) falls back to exact name match
  const legacyConfig: PayrollConfig = {
    ...createDefaultConfig(),
    companyName: 'apex footwear ltd.',
  };
  delete legacyConfig.companyId;
  assert.equal(findLinkedCompany(legacyConfig, [SAMPLE_COMPANY])?.id, SAMPLE_COMPANY.id);
});

test('registration step 1 and step 2 validation enforces company and all 5 employee fields', () => {
  assert.ok(validateRegistrationStep1(null));
  assert.ok(validateRegistrationStep1({ mode: 'custom', customCompanyName: 'A' }));
  assert.equal(
    validateRegistrationStep1({ mode: 'listed', company: SAMPLE_COMPANY }),
    null
  );
  assert.equal(
    validateRegistrationStep1({ mode: 'custom', customCompanyName: 'Square Textiles' }),
    null
  );

  assert.ok(
    validateRegistrationStep2({
      employeeName: '',
      employeeId: '101',
      section: 'Cutting',
      designation: 'Helper',
      payGroup: 'Worker',
    })
  );
  assert.ok(
    validateRegistrationStep2({
      employeeName: 'Karim',
      employeeId: '101',
      section: '',
      designation: 'Helper',
      payGroup: 'Worker',
    })
  );
  assert.ok(
    validateRegistrationStep2({
      employeeName: 'Karim',
      employeeId: '101',
      section: 'Cutting',
      designation: 'Helper',
      payGroup: '',
    })
  );
  assert.equal(
    validateRegistrationStep2({
      employeeName: 'Karim Uddin',
      employeeId: 'EMP-101',
      section: 'Cutting',
      designation: 'Operator',
      payGroup: 'Worker',
    }),
    null
  );
});

test('buildConfigFromRegistration populates locked company rules and employee details', () => {
  const cfg = buildConfigFromRegistration(createDefaultConfig(), {
    companyChoice: { mode: 'listed', company: SAMPLE_COMPANY },
    employee: {
      employeeName: '  Nusrat Jahan ',
      employeeId: ' ID-442 ',
      section: ' Quality Control ',
      designation: ' QC Inspector ',
      payGroup: ' Staff ',
    },
  });

  assert.equal(cfg.companyId, 'co_apex_footwear');
  assert.equal(cfg.companyName, 'Apex Footwear Ltd.');
  assert.equal(cfg.cycleStartDay, 26);
  assert.equal(cfg.employeeName, 'Nusrat Jahan');
  assert.equal(cfg.employeeId, 'ID-442');
  assert.equal(cfg.section, 'Quality Control');
  assert.equal(cfg.designation, 'QC Inspector');
  assert.equal(cfg.payGroup, 'Staff');
  assert.equal(needsRegistrationCompletion(cfg, 0, false), false);
});

test('needsRegistrationCompletion gates brand-new non-admin users but skips admin and returning users', () => {
  const empty = createDefaultConfig();
  assert.equal(needsRegistrationCompletion(empty, 0, false), true);
  assert.equal(needsRegistrationCompletion(empty, 0, true), false);
  assert.equal(needsRegistrationCompletion(empty, 1, false), false);

  const returningWithSalary = { ...empty, basicSalary: 15000 };
  assert.equal(needsRegistrationCompletion(returningWithSalary, 0, false), false);
});

test('parsePayGroupsInput deduplicates and trims comma-separated groups', () => {
  assert.deepEqual(parsePayGroupsInput(' Worker , Staff, worker, Officer , '), [
    'Worker',
    'Staff',
    'Officer',
  ]);
  assert.match(formatCompanyRuleSummary(SAMPLE_COMPANY, 'en'), /26th–25th/);
});
