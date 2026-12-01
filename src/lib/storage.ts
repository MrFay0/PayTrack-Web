import type {
  AttendanceDay,
  GovtHoliday,
  MonthlyAdjustment,
  PayrollConfig,
  Payslip,
  SalaryRevision,
  SyncMetadata,
} from '../types/payroll';
import { createDefaultConfig } from './payroll';
import { buildMultiYearOfflineHolidays } from './holidays';

const DB_VERSION = 1;
const LEGACY_DB_NAME = 'paytrack_offline_db';
const LEGACY_LS_SNAPSHOT_KEY = 'paytrack_instant_cache_v1';
const LEGACY_LS_INITIALIZED_KEY = 'paytrack_initialized_v1';

export interface LocalAppData {
  config: PayrollConfig;
  payslips: Payslip[];
  attendance: Record<string, AttendanceDay>;
  revisions: SalaryRevision[];
  monthlyAdjustments: Record<number, MonthlyAdjustment>;
  holidays: Record<string, GovtHoliday>;
  syncMeta: SyncMetadata;
}

const DEFAULT_SYNC_META: SyncMetadata = {
  hasPendingChanges: false,
  lastSyncedAt: 0,
  lastSyncedUserId: '',
  pendingDeletedMonths: [],
};

function sanitizeAccountScope(accountId: string): string {
  return accountId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'default';
}

function dbNameForAccount(accountId: string): string {
  return `paytrack_db_${sanitizeAccountScope(accountId)}`;
}

function lsSnapshotKeyForAccount(accountId: string): string {
  return `paytrack_cache_v2_${sanitizeAccountScope(accountId)}`;
}

export function createEmptyAppData(employeeName = ''): LocalAppData {
  const year = new Date().getFullYear();
  return {
    config: createDefaultConfig(employeeName),
    payslips: [],
    attendance: {},
    revisions: [],
    monthlyAdjustments: {},
    holidays: buildMultiYearOfflineHolidays(year),
    syncMeta: { ...DEFAULT_SYNC_META },
  };
}

/**
 * Removes legacy unscoped shared caches so pre-existing starter data never bleeds into user accounts.
 */
export function purgeLegacySharedStorage(): void {
  try {
    localStorage.removeItem(LEGACY_LS_SNAPSHOT_KEY);
    localStorage.removeItem(LEGACY_LS_INITIALIZED_KEY);
  } catch {
    // ignore
  }
  try {
    if (typeof indexedDB !== 'undefined') {
      indexedDB.deleteDatabase(LEGACY_DB_NAME);
    }
  } catch {
    // ignore
  }
}

function openDatabase(accountId: string): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined' || !accountId) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(dbNameForAccount(accountId), DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv');
        }
        if (!db.objectStoreNames.contains('payslips')) {
          db.createObjectStore('payslips', { keyPath: 'monthOrder' });
        }
        if (!db.objectStoreNames.contains('attendance')) {
          db.createObjectStore('attendance', { keyPath: 'dateKey' });
        }
        if (!db.objectStoreNames.contains('revisions')) {
          db.createObjectStore('revisions', { keyPath: 'effectiveMonthOrder' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbGet<T>(db: IDBDatabase, store: string, key: IDBValidKey): Promise<T | undefined> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

function idbGetAll<T>(db: IDBDatabase, store: string): Promise<T[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function idbPut(db: IDBDatabase, store: string, value: unknown, key?: IDBValidKey): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      if (key !== undefined) {
        tx.objectStore(store).put(value, key);
      } else {
        tx.objectStore(store).put(value);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function idbDelete(db: IDBDatabase, store: string, key: IDBValidKey): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function idbClearAndBulkPut<T>(db: IDBDatabase, store: string, items: T[]): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      os.clear();
      for (const item of items) {
        os.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Instant synchronous boot from per-account localStorage mirror so each signed-in account starts isolated and offline-ready.
 */
export function loadInstantSnapshot(
  accountId: string,
  defaultEmployeeName = ''
): LocalAppData {
  const year = new Date().getFullYear();
  const baseHolidays = buildMultiYearOfflineHolidays(year);
  try {
    const raw = localStorage.getItem(lsSnapshotKeyForAccount(accountId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalAppData>;
      return {
        config: {
          ...createDefaultConfig(defaultEmployeeName),
          ...(parsed.config || {}),
        },
        payslips: Array.isArray(parsed.payslips)
          ? [...parsed.payslips].sort((a, b) => b.monthOrder - a.monthOrder)
          : [],
        attendance:
          parsed.attendance && typeof parsed.attendance === 'object'
            ? parsed.attendance
            : {},
        revisions: Array.isArray(parsed.revisions)
          ? [...parsed.revisions].sort(
              (a, b) => a.effectiveMonthOrder - b.effectiveMonthOrder
            )
          : [],
        monthlyAdjustments:
          parsed.monthlyAdjustments && typeof parsed.monthlyAdjustments === 'object'
            ? parsed.monthlyAdjustments
            : {},
        holidays: { ...baseHolidays, ...(parsed.holidays || {}) },
        syncMeta: { ...DEFAULT_SYNC_META, ...(parsed.syncMeta || {}) },
      };
    }
  } catch {
    // Fallback to clean empty account state
  }

  return createEmptyAppData(defaultEmployeeName);
}

export function saveInstantSnapshot(accountId: string, data: LocalAppData): void {
  if (!accountId) return;
  try {
    localStorage.setItem(lsSnapshotKeyForAccount(accountId), JSON.stringify(data));
  } catch {
    // localStorage quota exceeded — IndexedDB remains authoritative
  }
}

export async function hydrateFromIndexedDB(
  accountId: string,
  defaultEmployeeName = ''
): Promise<LocalAppData> {
  const instant = loadInstantSnapshot(accountId, defaultEmployeeName);
  const db = await openDatabase(accountId);
  if (!db) {
    saveInstantSnapshot(accountId, instant);
    return instant;
  }

  const initialized = await idbGet<boolean>(db, 'kv', 'initialized');
  if (!initialized) {
    await idbPut(db, 'kv', true, 'initialized');
    await idbPut(db, 'kv', instant.config, 'config');
    await idbPut(db, 'kv', instant.holidays, 'holidays');
    await idbPut(db, 'kv', instant.syncMeta, 'syncMeta');
    await idbPut(db, 'kv', instant.monthlyAdjustments, 'monthlyAdjustments');
    await idbClearAndBulkPut(db, 'payslips', instant.payslips);
    await idbClearAndBulkPut(db, 'attendance', Object.values(instant.attendance));
    await idbClearAndBulkPut(db, 'revisions', instant.revisions);
    saveInstantSnapshot(accountId, instant);
    return instant;
  }

  const [
    config,
    storedHolidays,
    syncMeta,
    storedAdjustments,
    payslips,
    attendanceList,
    revisions,
  ] = await Promise.all([
    idbGet<PayrollConfig>(db, 'kv', 'config'),
    idbGet<Record<string, GovtHoliday>>(db, 'kv', 'holidays'),
    idbGet<SyncMetadata>(db, 'kv', 'syncMeta'),
    idbGet<Record<number, MonthlyAdjustment>>(db, 'kv', 'monthlyAdjustments'),
    idbGetAll<Payslip>(db, 'payslips'),
    idbGetAll<AttendanceDay>(db, 'attendance'),
    idbGetAll<SalaryRevision>(db, 'revisions'),
  ]);

  const year = new Date().getFullYear();
  const attendance: Record<string, AttendanceDay> = {};
  for (const day of attendanceList) {
    attendance[day.dateKey] = day;
  }

  const merged: LocalAppData = {
    config: {
      ...createDefaultConfig(defaultEmployeeName),
      ...(config || instant.config),
    },
    payslips: payslips.sort((a, b) => b.monthOrder - a.monthOrder),
    attendance,
    revisions: revisions.sort(
      (a, b) => a.effectiveMonthOrder - b.effectiveMonthOrder
    ),
    monthlyAdjustments: storedAdjustments || instant.monthlyAdjustments || {},
    holidays: { ...buildMultiYearOfflineHolidays(year), ...(storedHolidays || {}) },
    syncMeta: { ...DEFAULT_SYNC_META, ...(syncMeta || {}) },
  };

  saveInstantSnapshot(accountId, merged);
  return merged;
}

export async function persistConfigToIDB(
  accountId: string,
  config: PayrollConfig
): Promise<void> {
  const db = await openDatabase(accountId);
  if (db) await idbPut(db, 'kv', config, 'config');
}

export async function persistSyncMetaToIDB(
  accountId: string,
  syncMeta: SyncMetadata
): Promise<void> {
  const db = await openDatabase(accountId);
  if (db) await idbPut(db, 'kv', syncMeta, 'syncMeta');
}

export async function persistHolidaysToIDB(
  accountId: string,
  holidays: Record<string, GovtHoliday>
): Promise<void> {
  const db = await openDatabase(accountId);
  if (db) await idbPut(db, 'kv', holidays, 'holidays');
}

export async function persistPayslipToIDB(
  accountId: string,
  payslip: Payslip
): Promise<void> {
  const db = await openDatabase(accountId);
  if (db) await idbPut(db, 'payslips', payslip);
}

export async function deletePayslipFromIDB(
  accountId: string,
  monthOrder: number
): Promise<void> {
  const db = await openDatabase(accountId);
  if (db) await idbDelete(db, 'payslips', monthOrder);
}

export async function persistAttendanceDayToIDB(
  accountId: string,
  day: AttendanceDay
): Promise<void> {
  const db = await openDatabase(accountId);
  if (db) await idbPut(db, 'attendance', day);
}

export async function persistAttendanceDaysBatchToIDB(
  accountId: string,
  days: AttendanceDay[]
): Promise<void> {
  if (days.length === 0) return;
  const db = await openDatabase(accountId);
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction('attendance', 'readwrite');
      const os = tx.objectStore('attendance');
      for (const day of days) {
        os.put(day);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function persistMonthlyAdjustmentsToIDB(
  accountId: string,
  adjustments: Record<number, MonthlyAdjustment>
): Promise<void> {
  const db = await openDatabase(accountId);
  if (db) await idbPut(db, 'kv', adjustments, 'monthlyAdjustments');
}

export async function persistRevisionToIDB(
  accountId: string,
  rev: SalaryRevision
): Promise<void> {
  const db = await openDatabase(accountId);
  if (db) await idbPut(db, 'revisions', rev);
}

export async function deleteRevisionFromIDB(
  accountId: string,
  effectiveMonthOrder: number
): Promise<void> {
  const db = await openDatabase(accountId);
  if (db) await idbDelete(db, 'revisions', effectiveMonthOrder);
}

export async function replaceAllInIDB(
  accountId: string,
  data: LocalAppData
): Promise<void> {
  saveInstantSnapshot(accountId, data);
  const db = await openDatabase(accountId);
  if (!db) return;
  await Promise.all([
    idbPut(db, 'kv', true, 'initialized'),
    idbPut(db, 'kv', data.config, 'config'),
    idbPut(db, 'kv', data.holidays, 'holidays'),
    idbPut(db, 'kv', data.syncMeta, 'syncMeta'),
    idbPut(db, 'kv', data.monthlyAdjustments || {}, 'monthlyAdjustments'),
    idbClearAndBulkPut(db, 'payslips', data.payslips),
    idbClearAndBulkPut(db, 'attendance', Object.values(data.attendance)),
    idbClearAndBulkPut(db, 'revisions', data.revisions),
  ]);
}
