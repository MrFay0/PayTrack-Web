import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAuthProviderLabel,
  getCycleForDateKey,
  getEffectiveAttendanceDay,
  getMonthSaveState,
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

test('getMonthSaveState detects unsaved, up-to-date saved, and outdated states', () => {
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
