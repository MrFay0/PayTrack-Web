import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectHorizontalSwipe,
  getAuthProviderLabel,
  getCycleDaysRemaining,
  getCycleForDateKey,
  getEffectiveAttendanceDay,
  getMonthSaveState,
  getWeekDatesInCycle,
  isSalaryUnconfigured,
  parseNonNegativeNumber,
  sanitizeNumericDraft,
  shiftDateKey,
  validateResetEmail,
} from './uxHelpers';
import {
  buildPayslipFromBreakdown,
  calculateCycleFromCalendar,
  createDefaultConfig,
  generateCycle,
} from './payroll';
import {
  EN_STRINGS,
  formatCycleCountdownText,
  formatDisplayCurrency,
  MASKED_AMOUNT,
  TRANSLATIONS,
} from './i18n';

test('shiftDateKey steps cleanly across month, leap-year, and year boundaries', () => {
  assert.equal(shiftDateKey('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftDateKey('2024-03-01', -1), '2024-02-29');
  assert.equal(shiftDateKey('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDateKey('2026-01-01', -1), '2025-12-31');
});

test('getCycleForDateKey maps dates accurately for 1st-End and 26th-25th pay cycles', () => {
  assert.deepEqual(getCycleForDateKey('2026-05-25', 26), { year: 2026, month1Based: 5 });
  assert.deepEqual(getCycleForDateKey('2026-05-26', 26), { year: 2026, month1Based: 6 });
  assert.deepEqual(getCycleForDateKey('2026-12-26', 26), { year: 2027, month1Based: 1 });
  assert.deepEqual(getCycleForDateKey('2026-05-26', 1), { year: 2026, month1Based: 5 });
});

test('getMonthSaveState detects unsaved, up-to-date saved, and outdated states including bonus/advance', () => {
  const config = {
    ...createDefaultConfig('Test'),
    basicSalary: 12000,
    houseRent: 6000,
    medicalAllowance: 2000,
    otDivisor: 104,
  };
  const cycle = generateCycle(2026, 4, 1);
  const { breakdown: initial } = calculateCycleFromCalendar(cycle, config, [], {}, {});

  assert.equal(getMonthSaveState(cycle.monthOrder, initial, []), 'unsaved');

  const savedSlip = buildPayslipFromBreakdown(cycle, config, initial);
  assert.equal(getMonthSaveState(cycle.monthOrder, initial, [savedSlip]), 'saved');

  // Add 2h OT to one day -> live breakdown diverges from saved slip
  const { breakdown: updated } = calculateCycleFromCalendar(
    cycle,
    config,
    [],
    {
      '2026-04-05': {
        dateKey: '2026-04-05',
        status: 'PRESENT',
        otHours: 2,
        note: '',
        updatedAt: Date.now(),
      },
    },
    {}
  );
  assert.equal(getMonthSaveState(cycle.monthOrder, updated, [savedSlip]), 'outdated');

  // Adding a one-time bonus also marks saved month outdated
  const { breakdown: withBonus } = calculateCycleFromCalendar(cycle, config, [], {}, {}, {
    bonusAmount: 2500,
    bonusLabel: 'Festival',
    advanceAmount: 0,
    advanceLabel: '',
  });
  assert.equal(getMonthSaveState(cycle.monthOrder, withBonus, [savedSlip]), 'outdated');
});

test('calculateCycleFromCalendar folds one-time bonus into gross and advance into deductions', () => {
  const config = {
    ...createDefaultConfig('Test'),
    basicSalary: 10000,
    houseRent: 5000,
    medicalAllowance: 2000,
  };
  const cycle = generateCycle(2026, 5, 1);
  const { breakdown } = calculateCycleFromCalendar(cycle, config, [], {}, {}, {
    bonusAmount: 5000,
    bonusLabel: 'Eid Bonus',
    advanceAmount: 1500,
    advanceLabel: 'Mid-month advance',
  });

  assert.equal(breakdown.oneTimeBonus, 5000);
  assert.equal(breakdown.oneTimeBonusLabel, 'Eid Bonus');
  assert.equal(breakdown.advanceDeduction, 1500);
  assert.equal(breakdown.advanceLabel, 'Mid-month advance');
  assert.equal(breakdown.grossEarnings, 22000);
  assert.equal(breakdown.totalDeductions, 1500);
  assert.equal(breakdown.netPayable, 20500);

  const slip = buildPayslipFromBreakdown(cycle, config, breakdown);
  assert.equal(slip.oneTimeBonus, 5000);
  assert.equal(slip.advanceDeduction, 1500);
  assert.equal(slip.netPayable, 20500);
});

test('getCycleDaysRemaining and formatCycleCountdownText handle active, last day, ended, and upcoming cycles', () => {
  const cycle = generateCycle(2026, 12, 1); // 2026-12-01 .. 2026-12-31
  assert.deepEqual(getCycleDaysRemaining(cycle, '2026-12-19'), {
    status: 'active',
    daysLeft: 12,
    daysUntilStart: 0,
  });
  assert.deepEqual(getCycleDaysRemaining(cycle, '2026-12-31'), {
    status: 'last_day',
    daysLeft: 0,
    daysUntilStart: 0,
  });
  assert.deepEqual(getCycleDaysRemaining(cycle, '2027-01-02'), {
    status: 'ended',
    daysLeft: 0,
    daysUntilStart: 0,
  });
  assert.deepEqual(getCycleDaysRemaining(cycle, '2026-11-28'), {
    status: 'upcoming',
    daysLeft: 31,
    daysUntilStart: 3,
  });

  assert.match(formatCycleCountdownText(cycle, '2026-12-19', 'en'), /12 days left in cycle/);
  assert.match(formatCycleCountdownText(cycle, '2026-12-19', 'bn'), /12 দিন বাকি/);
});

test('getWeekDatesInCycle slices the Sun-Sat week clipped to cycle boundaries', () => {
  const cycle = generateCycle(2026, 12, 1); // Dec 1 2026 is Tuesday
  const firstWeek = getWeekDatesInCycle(cycle, '2026-12-02');
  assert.deepEqual(firstWeek, [
    '2026-12-01',
    '2026-12-02',
    '2026-12-03',
    '2026-12-04',
    '2026-12-05',
  ]);

  const midWeek = getWeekDatesInCycle(cycle, '2026-12-16');
  assert.equal(midWeek.length, 7);
  assert.equal(midWeek[0], '2026-12-13');
  assert.equal(midWeek[6], '2026-12-19');
});

test('detectHorizontalSwipe distinguishes deliberate swipes from taps and vertical scroll', () => {
  assert.equal(detectHorizontalSwipe(240, 300, 120, 310), 'next');
  assert.equal(detectHorizontalSwipe(120, 300, 240, 305), 'prev');
  // Too short (tap / jitter)
  assert.equal(detectHorizontalSwipe(200, 300, 175, 300), null);
  // Mostly vertical scroll
  assert.equal(detectHorizontalSwipe(200, 300, 130, 420), null);
});

test('formatDisplayCurrency masks amounts when privacy mode is enabled', () => {
  assert.equal(formatDisplayCurrency(17000, '৳', true), MASKED_AMOUNT);
  assert.equal(formatDisplayCurrency(17000, '৳', false), '৳17,000.00');
});

test('EN and BN translation dictionaries have 100% key parity and non-empty strings', () => {
  const enKeys = Object.keys(EN_STRINGS) as (keyof typeof EN_STRINGS)[];
  assert.ok(enKeys.length > 50);
  for (const key of enKeys) {
    assert.ok(TRANSLATIONS.en[key].trim().length > 0, `Empty EN string for ${key}`);
    assert.ok(TRANSLATIONS.bn[key].trim().length > 0, `Empty BN string for ${key}`);
  }
});

test('sanitizeNumericDraft and parseNonNegativeNumber eliminate sticky zeros and bad input', () => {
  assert.equal(sanitizeNumericDraft(''), '');
  assert.equal(sanitizeNumericDraft('015000'), '15000');
  assert.equal(sanitizeNumericDraft('0.5'), '0.5');
  assert.equal(sanitizeNumericDraft('12.3.4'), '12.34');
  assert.equal(sanitizeNumericDraft('abc-45.5x'), '45.5');
  assert.equal(sanitizeNumericDraft('0026', false), '26');

  assert.equal(parseNonNegativeNumber(''), 0);
  assert.equal(parseNonNegativeNumber('15000'), 15000);
  assert.equal(parseNonNegativeNumber('30', { min: 1, max: 28, integer: true }), 28);
  assert.equal(parseNonNegativeNumber('0', { min: 1, max: 28, integer: true }), 1);
  assert.equal(parseNonNegativeNumber('25.5', { max: 24 }), 24);
});

test('validateResetEmail validates emails and explains username-only accounts', () => {
  assert.deepEqual(validateResetEmail('  User@Example.COM '), {
    valid: true,
    email: 'user@example.com',
  });
  const empty = validateResetEmail('   ');
  assert.equal(empty.valid, false);
  const username = validateResetEmail('fahim123');
  assert.equal(username.valid, false);
  if (!username.valid) {
    assert.match(username.error, /email-based accounts/i);
  }
  const synth = validateResetEmail('fahim@paytrack.app');
  assert.equal(synth.valid, false);
});

test('getEffectiveAttendanceDay merges saved logs with holiday and weekly-off defaults', () => {
  const cfg = { weeklyOffDay: 'FRIDAY' as const, autoSyncBdHolidays: true };
  const holidays = {
    '2026-03-26': {
      dateKey: '2026-03-26',
      name: 'Independence Day',
      type: 'National',
      source: 'gazette' as const,
    },
  };
  // 2026-03-27 is a Friday
  assert.equal(getEffectiveAttendanceDay('2026-03-27', cfg, {}, holidays).status, 'FRIDAY');
  // 2026-03-26 is a holiday
  assert.equal(getEffectiveAttendanceDay('2026-03-26', cfg, {}, holidays).status, 'HOLIDAY');
  // Explicit override wins
  const saved = {
    '2026-03-26': {
      dateKey: '2026-03-26',
      status: 'PRESENT' as const,
      otHours: 3,
      note: 'Holiday shift',
      updatedAt: 100,
    },
  };
  const resolved = getEffectiveAttendanceDay('2026-03-26', cfg, saved, holidays);
  assert.equal(resolved.status, 'PRESENT');
  assert.equal(resolved.otHours, 3);
});

test('isSalaryUnconfigured and getAuthProviderLabel handle edge cases cleanly', () => {
  const emptyCfg = createDefaultConfig();
  assert.equal(isSalaryUnconfigured(emptyCfg, []), true);
  assert.equal(isSalaryUnconfigured({ ...emptyCfg, basicSalary: 10000 }, []), false);

  assert.equal(getAuthProviderLabel(['google.com'], 'a@gmail.com'), 'Google account');
  assert.equal(getAuthProviderLabel(['apple.com'], 'a@icloud.com'), 'Apple account');
  assert.equal(getAuthProviderLabel(['password'], 'fahim@paytrack.app'), 'Username & password');
  assert.equal(getAuthProviderLabel(['password'], 'fahim@gmail.com'), 'Email & password');
  assert.equal(getAuthProviderLabel([], null, true), 'Offline device account');
});
