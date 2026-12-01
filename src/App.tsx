import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Wallet,
  CalendarDays,
  SlidersHorizontal,
  Cloud,
  Sun,
  Moon,
  WifiOff,
  Eye,
  EyeOff,
} from 'lucide-react';
import type {
  AppLanguage,
  AppTab,
  AttendanceDay,
  MonthlyAdjustment,
  PayrollConfig,
  Payslip,
  SalaryRevision,
} from './types/payroll';
import {
  calculateCycleFromCalendar,
  currentCycleForToday,
  generateCycle,
  todayDateKey,
} from './lib/payroll';
import { getEffectiveAttendanceDay } from './lib/uxHelpers';
import { getTabLabel, LANG_STORAGE_KEY, t } from './lib/i18n';
import {
  getOfflineBangladeshHolidays,
  refreshBangladeshHolidaysOnline,
} from './lib/holidays';
import {
  createEmptyAppData,
  deletePayslipFromIDB,
  deleteRevisionFromIDB,
  hydrateFromIndexedDB,
  loadInstantSnapshot,
  persistAttendanceDayToIDB,
  persistAttendanceDaysBatchToIDB,
  persistConfigToIDB,
  persistHolidaysToIDB,
  persistMonthlyAdjustmentsToIDB,
  persistPayslipToIDB,
  persistRevisionToIDB,
  persistSyncMetaToIDB,
  purgeLegacySharedStorage,
  replaceAllInIDB,
  saveInstantSnapshot,
  type LocalAppData,
} from './lib/storage';
import {
  isFirebaseConfigured,
  pullDataFromFirestore,
  pushDataToFirestore,
  registerWithCredentials,
  resetPassword,
  signInWithApple,
  signInWithCredentials,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuth,
} from './lib/firebase';
import {
  clearLocalSession,
  getSavedLocalSession,
  registerLocalAccount,
  signInLocalAccount,
  type LocalAccount,
} from './lib/localAuth';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AuthGate } from './components/AuthGate';
import { OverviewTab } from './components/OverviewTab';
import { CalendarTab } from './components/CalendarTab';
import { ConfigTab } from './components/ConfigTab';
import { CloudTab } from './components/CloudTab';
import { BreakdownDrawer, type DrawerView } from './components/BreakdownDrawer';
import {
  PrintablePayslip,
  type PrintablePayslipData,
} from './components/PrintablePayslip';

const THEME_STORAGE_KEY = 'paytrack_theme_v1';

const TABS: {
  id: AppTab;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', icon: Wallet },
  { id: 'calendar', icon: CalendarDays },
  { id: 'config', icon: SlidersHorizontal },
  { id: 'cloud', icon: Cloud },
];

export function App() {
  const isOnline = useOnlineStatus();
  const forceLocalDevMode =
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('local') === '1';
  const useFirebaseAuth = isFirebaseConfigured && !forceLocalDevMode;

  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [breakdownView, setBreakdownView] = useState<DrawerView>('breakdown');
  const [calendarTargetMonth, setCalendarTargetMonth] = useState<number | null>(null);
  const [privacyHidden, setPrivacyHidden] = useState(false);
  const [printSlip, setPrintSlip] = useState<PrintablePayslipData | null>(null);

  // Language state (English / Bangla), persisted locally
  const [lang, setLang] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const toggleLanguage = useCallback(() => {
    setLang((prev) => (prev === 'en' ? 'bn' : 'en'));
  }, []);

  // Auth state — mandatory login gate
  const [authReady, setAuthReady] = useState<boolean>(() => !useFirebaseAuth);
  const [user, setUser] = useState<User | null>(null);
  const [localAccount, setLocalAccount] = useState<LocalAccount | null>(() =>
    useFirebaseAuth ? null : getSavedLocalSession()
  );

  const activeAccountId = user?.uid ?? localAccount?.id ?? null;
  const activeAccountIdRef = useRef<string | null>(activeAccountId);
  activeAccountIdRef.current = activeAccountId;

  const activeDisplayName =
    user?.displayName ||
    (user?.email ? user.email.replace(/@paytrack\.app$/, '') : '') ||
    localAccount?.displayName ||
    '';

  // Account-isolated offline-first state
  const [data, setData] = useState<LocalAppData>(() =>
    activeAccountId
      ? loadInstantSnapshot(activeAccountId, activeDisplayName)
      : createEmptyAppData()
  );
  const dataRef = useRef(data);
  dataRef.current = data;

  const [holidaySyncStatus, setHolidaySyncStatus] = useState('Offline Gazette');
  const [toast, setToast] = useState<string | null>(null);

  // Cloud Sync state
  const [syncing, setSyncing] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const pulledUidRef = useRef<string | null>(null);

  // Dark / Light theme state
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Purge legacy shared starter cache once so no default personal payslips remain
  useEffect(() => {
    purgeLegacySharedStorage();
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Subscribe to Firebase Auth when configured
  useEffect(() => {
    if (!useFirebaseAuth) {
      setAuthReady(true);
      return;
    }
    return subscribeAuth((authUser) => {
      setUser(authUser);
      setAuthReady(true);
    });
  }, [useFirebaseAuth]);

  // Load isolated per-account storage whenever activeAccountId changes
  useEffect(() => {
    if (!activeAccountId) {
      setData(createEmptyAppData());
      setBreakdownOpen(false);
      setActiveTab('overview');
      setCloudStatus(null);
      pulledUidRef.current = null;
      return;
    }

    let mounted = true;
    const instant = loadInstantSnapshot(activeAccountId, activeDisplayName);
    setData(instant);

    void hydrateFromIndexedDB(activeAccountId, activeDisplayName).then((hydrated) => {
      if (mounted && activeAccountIdRef.current === activeAccountId) {
        setData(hydrated);
      }
    });

    return () => {
      mounted = false;
    };
  }, [activeAccountId, activeDisplayName]);

  // Update per-account local snapshot helper
  const updateData = useCallback((updater: (prev: LocalAppData) => LocalAppData) => {
    const scopeId = activeAccountIdRef.current;
    setData((prev) => {
      const next = updater(prev);
      if (scopeId) {
        saveInstantSnapshot(scopeId, next);
      }
      return next;
    });
  }, []);

  // Refresh Bangladesh holidays for a given year (offline Gazette instant + optional online enrich)
  const ensureHolidaysForYear = useCallback(
    async (year: number, notify = false) => {
      const scopeId = activeAccountIdRef.current;
      if (!scopeId) return;

      const offlineMap = getOfflineBangladeshHolidays(year);
      updateData((prev) => {
        const merged = { ...offlineMap, ...prev.holidays };
        void persistHolidaysToIDB(scopeId, merged);
        return { ...prev, holidays: merged };
      });

      if (!isOnline) {
        setHolidaySyncStatus('Offline Gazette');
        if (notify) showToast('Offline — using built-in BD Gazette holidays');
        return;
      }

      const res = await refreshBangladeshHolidaysOnline(year);
      if (activeAccountIdRef.current !== scopeId) return;
      updateData((prev) => {
        const merged = { ...prev.holidays, ...res.holidays };
        void persistHolidaysToIDB(scopeId, merged);
        return { ...prev, holidays: merged };
      });
      setHolidaySyncStatus(res.fromNetwork ? 'Online + Gazette' : 'Offline Gazette');
      if (notify) {
        showToast(
          res.fromNetwork
            ? `Refreshed ${year} Bangladesh public holidays`
            : 'Using offline BD Gazette holidays'
        );
      }
    },
    [isOnline, showToast, updateData]
  );

  // Defer subtle online holiday refresh after sign-in
  useEffect(() => {
    if (!activeAccountId || !isOnline || !data.config.autoSyncBdHolidays) return;
    const timer = window.setTimeout(() => {
      void ensureHolidaysForYear(new Date().getFullYear(), false);
    }, 2000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAccountId, isOnline]);

  // Cloud push helper
  const runCloudPush = useCallback(
    async (uid: string, userInitiated: boolean) => {
      if (!isFirebaseConfigured || !isOnline) {
        if (userInitiated) {
          setCloudStatus('Offline — changes stay cached locally until connected.');
        }
        return;
      }
      setSyncing(true);
      if (userInitiated) setCloudStatus('Syncing with Firestore...');
      try {
        const snapshot = dataRef.current;
        const result = await pushDataToFirestore(
          uid,
          snapshot.config,
          snapshot.payslips,
          snapshot.attendance,
          snapshot.syncMeta.pendingDeletedMonths
        );
        if (activeAccountIdRef.current !== uid) return;
        const nextMeta = {
          hasPendingChanges: false,
          lastSyncedAt: Date.now(),
          lastSyncedUserId: uid,
          pendingDeletedMonths: [],
        };
        updateData((prev) => ({ ...prev, syncMeta: nextMeta }));
        void persistSyncMetaToIDB(uid, nextMeta);
        if (userInitiated) {
          setCloudStatus(
            `Synced ${result.payslipsCount} payslips and ${result.attendanceCount} calendar days.`
          );
          showToast('Cloud sync complete');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sync failed';
        if (userInitiated) {
          setCloudStatus(`Sync error: ${msg}`);
        }
      } finally {
        setSyncing(false);
      }
    },
    [isOnline, showToast, updateData]
  );

  // Automatic background initial pull for a freshly signed-in Firebase account
  useEffect(() => {
    if (!isFirebaseConfigured || !user || !isOnline) return;
    if (pulledUidRef.current === user.uid) return;
    if (data.syncMeta.hasPendingChanges) return;

    pulledUidRef.current = user.uid;
    let active = true;

    void (async () => {
      try {
        const cloud = await pullDataFromFirestore(user.uid, dataRef.current.config);
        if (!active || activeAccountIdRef.current !== user.uid) return;
        const hasCloudData =
          cloud.config !== null ||
          cloud.payslips.length > 0 ||
          Object.keys(cloud.attendance).length > 0;
        if (hasCloudData) {
          updateData((prev) => {
            const next: LocalAppData = {
              ...prev,
              config: cloud.config || prev.config,
              payslips: cloud.payslips.length > 0 ? cloud.payslips : prev.payslips,
              attendance:
                Object.keys(cloud.attendance).length > 0
                  ? { ...prev.attendance, ...cloud.attendance }
                  : prev.attendance,
              syncMeta: {
                hasPendingChanges: false,
                lastSyncedAt: Date.now(),
                lastSyncedUserId: user.uid,
                pendingDeletedMonths: [],
              },
            };
            void replaceAllInIDB(user.uid, next);
            return next;
          });
        }
      } catch {
        // Silent background pull; user stays fully functional offline
      }
    })();

    return () => {
      active = false;
    };
  }, [user, isOnline, data.syncMeta.hasPendingChanges, updateData]);

  // Automatic background sync when signed in & online with pending changes
  useEffect(() => {
    if (!isFirebaseConfigured || !user || !isOnline || !data.syncMeta.hasPendingChanges) {
      return;
    }
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      void runCloudPush(user.uid, false);
    }, 1200);
    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [user, isOnline, data.syncMeta.hasPendingChanges, runCloudPush]);

  // Current month cycle & live calculation for Overview
  const currentCycle = useMemo(() => {
    const { year, month1Based } = currentCycleForToday(data.config.cycleStartDay);
    return generateCycle(year, month1Based, data.config.cycleStartDay);
  }, [data.config.cycleStartDay]);

  const currentMonthlyAdjustment =
    data.monthlyAdjustments[currentCycle.monthOrder] ?? null;

  const { config: currentEffectiveConfig, breakdown: currentBreakdown } = useMemo(
    () =>
      calculateCycleFromCalendar(
        currentCycle,
        data.config,
        data.revisions,
        data.attendance,
        data.holidays,
        currentMonthlyAdjustment
      ),
    [
      currentCycle,
      data.config,
      data.revisions,
      data.attendance,
      data.holidays,
      currentMonthlyAdjustment,
    ]
  );

  const todayKey = todayDateKey();
  const todayDay = useMemo(
    () =>
      getEffectiveAttendanceDay(
        todayKey,
        currentEffectiveConfig,
        data.attendance,
        data.holidays
      ),
    [todayKey, currentEffectiveConfig, data.attendance, data.holidays]
  );

  const openBreakdown = useCallback((view: DrawerView = 'breakdown') => {
    setBreakdownView(view);
    setBreakdownOpen(true);
  }, []);

  const handleOpenMonthInCalendar = useCallback((monthOrder: number) => {
    setCalendarTargetMonth(monthOrder);
    setActiveTab('calendar');
  }, []);

  // Handlers
  const handleSaveConfig = useCallback(
    (updated: PayrollConfig, options?: { silent?: boolean }) => {
      const scopeId = activeAccountIdRef.current;
      if (!scopeId) return;
      updateData((prev) => {
        const syncMeta = { ...prev.syncMeta, hasPendingChanges: true };
        void persistConfigToIDB(scopeId, updated);
        void persistSyncMetaToIDB(scopeId, syncMeta);
        return { ...prev, config: updated, syncMeta };
      });
      if (!options?.silent) {
        showToast('Settings saved offline');
      }
    },
    [showToast, updateData]
  );

  const handleSaveAttendanceDay = useCallback(
    (day: AttendanceDay) => {
      const scopeId = activeAccountIdRef.current;
      if (!scopeId) return;
      updateData((prev) => {
        const nextAttendance = { ...prev.attendance, [day.dateKey]: day };
        const syncMeta = { ...prev.syncMeta, hasPendingChanges: true };
        void persistAttendanceDayToIDB(scopeId, day);
        void persistSyncMetaToIDB(scopeId, syncMeta);
        return { ...prev, attendance: nextAttendance, syncMeta };
      });
    },
    [updateData]
  );

  const handleBatchSaveAttendanceDays = useCallback(
    (days: AttendanceDay[]) => {
      const scopeId = activeAccountIdRef.current;
      if (!scopeId || days.length === 0) return;
      updateData((prev) => {
        const nextAttendance = { ...prev.attendance };
        for (const day of days) {
          nextAttendance[day.dateKey] = day;
        }
        const syncMeta = { ...prev.syncMeta, hasPendingChanges: true };
        void persistAttendanceDaysBatchToIDB(scopeId, days);
        void persistSyncMetaToIDB(scopeId, syncMeta);
        return { ...prev, attendance: nextAttendance, syncMeta };
      });
      showToast(
        lang === 'bn'
          ? `${days.length}টি দিন একসাথে আপডেট হয়েছে`
          : `Updated ${days.length} ${days.length === 1 ? 'day' : 'days'}`
      );
    },
    [lang, showToast, updateData]
  );

  const handleSaveMonthlyAdjustment = useCallback(
    (adjustment: MonthlyAdjustment) => {
      const scopeId = activeAccountIdRef.current;
      if (!scopeId) return;
      const isZero =
        adjustment.bonusAmount <= 0 && adjustment.advanceAmount <= 0;
      updateData((prev) => {
        const nextAdjustments = { ...prev.monthlyAdjustments };
        if (isZero) {
          delete nextAdjustments[adjustment.monthOrder];
        } else {
          nextAdjustments[adjustment.monthOrder] = adjustment;
        }
        const syncMeta = { ...prev.syncMeta, hasPendingChanges: true };
        void persistMonthlyAdjustmentsToIDB(scopeId, nextAdjustments);
        void persistSyncMetaToIDB(scopeId, syncMeta);
        return { ...prev, monthlyAdjustments: nextAdjustments, syncMeta };
      });
      showToast(
        isZero
          ? lang === 'bn'
            ? 'মাসিক বোনাস ও অগ্রিম মুছে ফেলা হয়েছে'
            : 'Cleared monthly bonus & advance'
          : lang === 'bn'
            ? 'মাসিক বোনাস ও অগ্রিম সেভ হয়েছে'
            : 'Saved monthly bonus & advance'
      );
    },
    [lang, showToast, updateData]
  );

  const handleSavePayslip = useCallback(
    (slip: Payslip) => {
      const scopeId = activeAccountIdRef.current;
      if (!scopeId) return;
      updateData((prev) => {
        const filtered = prev.payslips.filter((p) => p.monthOrder !== slip.monthOrder);
        const nextPayslips = [slip, ...filtered].sort(
          (a, b) => b.monthOrder - a.monthOrder
        );
        const syncMeta = {
          ...prev.syncMeta,
          hasPendingChanges: true,
          pendingDeletedMonths: prev.syncMeta.pendingDeletedMonths.filter(
            (m) => m !== slip.monthOrder
          ),
        };
        void persistPayslipToIDB(scopeId, slip);
        void persistSyncMetaToIDB(scopeId, syncMeta);
        return { ...prev, payslips: nextPayslips, syncMeta };
      });
      showToast(`Saved ${slip.monthTitle} to Overview`);
    },
    [showToast, updateData]
  );

  const handleDeletePayslip = useCallback(
    (monthOrder: number) => {
      const scopeId = activeAccountIdRef.current;
      if (!scopeId) return;
      updateData((prev) => {
        const nextPayslips = prev.payslips.filter((p) => p.monthOrder !== monthOrder);
        const pendingDeleted = prev.syncMeta.pendingDeletedMonths.includes(monthOrder)
          ? prev.syncMeta.pendingDeletedMonths
          : [...prev.syncMeta.pendingDeletedMonths, monthOrder];
        const syncMeta = {
          ...prev.syncMeta,
          hasPendingChanges: true,
          pendingDeletedMonths: pendingDeleted,
        };
        void deletePayslipFromIDB(scopeId, monthOrder);
        void persistSyncMetaToIDB(scopeId, syncMeta);
        return { ...prev, payslips: nextPayslips, syncMeta };
      });
      showToast('Payslip removed');
    },
    [showToast, updateData]
  );

  const handleScheduleSalaryChange = useCallback(
    (revision: SalaryRevision) => {
      const scopeId = activeAccountIdRef.current;
      if (!scopeId) return;
      updateData((prev) => {
        const filtered = prev.revisions.filter(
          (r) => r.effectiveMonthOrder !== revision.effectiveMonthOrder
        );
        const nextRevisions = [...filtered, revision].sort(
          (a, b) => a.effectiveMonthOrder - b.effectiveMonthOrder
        );
        const syncMeta = { ...prev.syncMeta, hasPendingChanges: true };
        void persistRevisionToIDB(scopeId, revision);
        void persistSyncMetaToIDB(scopeId, syncMeta);
        return { ...prev, revisions: nextRevisions, syncMeta };
      });
      showToast(`Salary updated from ${revision.effectiveLabel}`);
    },
    [showToast, updateData]
  );

  const handleDeleteSalaryRevision = useCallback(
    (effectiveMonthOrder: number) => {
      const scopeId = activeAccountIdRef.current;
      if (!scopeId) return;
      updateData((prev) => {
        const nextRevisions = prev.revisions.filter(
          (r) => r.effectiveMonthOrder !== effectiveMonthOrder
        );
        void deleteRevisionFromIDB(scopeId, effectiveMonthOrder);
        return { ...prev, revisions: nextRevisions };
      });
      showToast('Removed scheduled salary change');
    },
    [showToast, updateData]
  );

  const handleClearLocalRecords = useCallback(() => {
    const scopeId = activeAccountIdRef.current;
    if (!scopeId) return;
    updateData((prev) => {
      const next: LocalAppData = {
        ...prev,
        payslips: [],
        attendance: {},
        monthlyAdjustments: {},
        syncMeta: { ...prev.syncMeta, hasPendingChanges: true },
      };
      void replaceAllInIDB(scopeId, next);
      return next;
    });
    showToast('Cleared local payslips & calendar logs');
  }, [showToast, updateData]);

  const handleSignInGoogle = useCallback(async () => {
    const signedInUser = await signInWithGoogle();
    clearLocalSession();
    setLocalAccount(null);
    setCloudStatus(`Signed in as ${signedInUser.email || signedInUser.displayName}`);
    showToast('Signed in with Google');
  }, [showToast]);

  const handleSignInApple = useCallback(async () => {
    const signedInUser = await signInWithApple();
    clearLocalSession();
    setLocalAccount(null);
    setCloudStatus(
      `Signed in as ${signedInUser.email || signedInUser.displayName || 'Apple Account'}`
    );
    showToast('Signed in with Apple');
  }, [showToast]);

  const handleSignInPassword = useCallback(
    async (identifier: string, password: string) => {
      if (useFirebaseAuth) {
        const signedInUser = await signInWithCredentials(identifier, password);
        clearLocalSession();
        setLocalAccount(null);
        setCloudStatus(
          `Signed in as ${signedInUser.displayName || signedInUser.email}`
        );
        showToast('Signed in');
      } else {
        const acc = await signInLocalAccount(identifier, password);
        setLocalAccount(acc);
        setCloudStatus(`Signed in as ${acc.displayName}`);
        showToast(`Welcome back, ${acc.displayName}`);
      }
    },
    [showToast, useFirebaseAuth]
  );

  const handleRegisterPassword = useCallback(
    async (identifier: string, password: string) => {
      if (useFirebaseAuth) {
        const createdUser = await registerWithCredentials(identifier, password);
        clearLocalSession();
        setLocalAccount(null);
        setCloudStatus(
          `Account created for ${createdUser.displayName || createdUser.email}`
        );
        showToast('Account created');
      } else {
        const acc = await registerLocalAccount(identifier, password);
        setLocalAccount(acc);
        setCloudStatus(`Account created for ${acc.displayName}`);
        showToast(`Account created for ${acc.displayName}`);
      }
    },
    [showToast, useFirebaseAuth]
  );

  const handleResetPassword = useCallback(
    async (identifier: string) => {
      const sentTo = await resetPassword(identifier);
      showToast(`Reset link sent to ${sentTo}`);
      return sentTo;
    },
    [showToast]
  );

  const handleSignOut = useCallback(async () => {
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    if (user) {
      await signOutGoogle();
    }
    clearLocalSession();
    setLocalAccount(null);
    setData(createEmptyAppData());
    setBreakdownOpen(false);
    setActiveTab('overview');
    setCloudStatus(null);
    pulledUidRef.current = null;
    showToast('Signed out');
  }, [showToast, user]);

  const handleRestoreFromCloud = useCallback(async () => {
    if (!user || !isOnline) return;
    setSyncing(true);
    setCloudStatus('Restoring from Firestore...');
    try {
      const cloud = await pullDataFromFirestore(user.uid, dataRef.current.config);
      if (activeAccountIdRef.current !== user.uid) return;
      if (
        !cloud.config &&
        cloud.payslips.length === 0 &&
        Object.keys(cloud.attendance).length === 0
      ) {
        setCloudStatus('No cloud backup found yet. Tap Sync Now first.');
        return;
      }
      updateData((prev) => {
        const next: LocalAppData = {
          ...prev,
          config: cloud.config || prev.config,
          payslips: cloud.payslips.length > 0 ? cloud.payslips : prev.payslips,
          attendance:
            Object.keys(cloud.attendance).length > 0
              ? { ...prev.attendance, ...cloud.attendance }
              : prev.attendance,
          syncMeta: {
            hasPendingChanges: false,
            lastSyncedAt: Date.now(),
            lastSyncedUserId: user.uid,
            pendingDeletedMonths: [],
          },
        };
        void replaceAllInIDB(user.uid, next);
        return next;
      });
      setCloudStatus(
        `Restored ${cloud.payslips.length} payslips and ${Object.keys(cloud.attendance).length} calendar days.`
      );
      showToast('Restored from Cloud');
    } catch (err) {
      setCloudStatus(
        `Restore failed: ${err instanceof Error ? err.message : 'Check connection'}`
      );
    } finally {
      setSyncing(false);
    }
  }, [isOnline, showToast, updateData, user]);

  const handleExportJson = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'PayTrack',
      version: 1,
      config: dataRef.current.config,
      payslips: dataRef.current.payslips,
      attendance: dataRef.current.attendance,
      revisions: dataRef.current.revisions,
      monthlyAdjustments: dataRef.current.monthlyAdjustments,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paytrack-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  }, [showToast]);

  const handleImportJson = useCallback(
    async (file: File) => {
      const scopeId = activeAccountIdRef.current;
      if (!scopeId) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Partial<LocalAppData>;
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Invalid JSON file');
        }
        updateData((prev) => {
          const next: LocalAppData = {
            ...prev,
            config: parsed.config ? { ...prev.config, ...parsed.config } : prev.config,
            payslips: Array.isArray(parsed.payslips)
              ? [...parsed.payslips].sort((a, b) => b.monthOrder - a.monthOrder)
              : prev.payslips,
            attendance:
              parsed.attendance && typeof parsed.attendance === 'object'
                ? parsed.attendance
                : prev.attendance,
            revisions: Array.isArray(parsed.revisions)
              ? [...parsed.revisions].sort(
                  (a, b) => a.effectiveMonthOrder - b.effectiveMonthOrder
                )
              : prev.revisions,
            monthlyAdjustments:
              parsed.monthlyAdjustments &&
              typeof parsed.monthlyAdjustments === 'object'
                ? parsed.monthlyAdjustments
                : prev.monthlyAdjustments,
            syncMeta: { ...prev.syncMeta, hasPendingChanges: true },
          };
          void replaceAllInIDB(scopeId, next);
          return next;
        });
        showToast('Backup restored locally');
      } catch {
        showToast('Could not read backup file');
      }
    },
    [showToast, updateData]
  );

  // Loading shell while checking existing session
  if (!authReady) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <div className="text-center space-y-2">
          <p className="text-lg font-bold tracking-tight">PayTrack</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t(lang, 'checkingAccount')}
          </p>
        </div>
      </div>
    );
  }

  // Mandatory Login / Create Account Gate: no entry without authentication
  if (!activeAccountId) {
    return (
      <AuthGate
        isOnline={isOnline}
        darkMode={darkMode}
        lang={lang}
        onToggleLanguage={toggleLanguage}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        onSignInGoogle={handleSignInGoogle}
        onSignInApple={handleSignInApple}
        onSignInPassword={handleSignInPassword}
        onRegisterPassword={handleRegisterPassword}
        onResetPassword={handleResetPassword}
      />
    );
  }

  return (
    <>
      <div className="no-print min-h-dvh flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Top Bar: 3-zone contract on desktop, compact 56px header on mobile */}
        <header className="sticky top-0 z-30 h-14 pt-safe bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
          <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
            {/* Zone 1: Single-element brand wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
            >
              PayTrack
            </button>

            {/* Zone 2: Desktop 4 clean text nav links */}
            <nav
              aria-label="Main navigation"
              className="hidden md:flex items-center gap-7 text-sm font-medium"
            >
              {TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                      active
                        ? 'border-emerald-600 text-slate-900 dark:text-slate-50 font-semibold'
                        : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {getTabLabel(tab.id, lang)}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Compact utility cluster (Install, Privacy Eye, EN/BN, Theme) */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={() => setPrivacyHidden((prev) => !prev)}
                aria-label={t(
                  lang,
                  privacyHidden ? 'privacyShowAmounts' : 'privacyHideAmounts'
                )}
                aria-pressed={privacyHidden}
                title={t(
                  lang,
                  privacyHidden ? 'privacyShowAmounts' : 'privacyHideAmounts'
                )}
                className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors ${
                  privacyHidden
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {privacyHidden ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={toggleLanguage}
                aria-label={t(lang, 'switchLanguageLabel')}
                className="min-h-[40px] px-2.5 flex items-center justify-center rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                {lang === 'en' ? 'বাং' : 'EN'}
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((prev) => !prev)}
                aria-label={t(lang, darkMode ? 'switchToLight' : 'switchToDark')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
          {!isOnline && (
            <div className="mb-5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 px-1">
              <WifiOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{t(lang, 'offlineBanner')}</span>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewTab
              currentCycle={currentCycle}
              currentBreakdown={currentBreakdown}
              config={currentEffectiveConfig}
              payslips={data.payslips}
              todayDay={todayDay}
              todayHoliday={data.holidays[todayKey]}
              lang={lang}
              privacyHidden={privacyHidden}
              onSaveAttendanceDay={handleSaveAttendanceDay}
              onSaveConfig={handleSaveConfig}
              onOpenBreakdown={openBreakdown}
              onGoToCalendar={() => setActiveTab('calendar')}
              onGoToConfig={() => setActiveTab('config')}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarTab
              config={data.config}
              revisions={data.revisions}
              payslips={data.payslips}
              attendance={data.attendance}
              monthlyAdjustments={data.monthlyAdjustments}
              holidays={data.holidays}
              lang={lang}
              privacyHidden={privacyHidden}
              targetMonthOrder={calendarTargetMonth}
              onConsumeTargetMonth={() => setCalendarTargetMonth(null)}
              onSaveAttendanceDay={handleSaveAttendanceDay}
              onBatchSaveAttendanceDays={handleBatchSaveAttendanceDays}
              onSaveMonthlyAdjustment={handleSaveMonthlyAdjustment}
              onSaveMonthPayslip={handleSavePayslip}
              onYearViewed={(year) => void ensureHolidaysForYear(year, false)}
            />
          )}

          {activeTab === 'config' && (
            <ConfigTab
              config={data.config}
              revisions={data.revisions}
              holidayCount={Object.keys(data.holidays).length}
              holidaySyncStatus={holidaySyncStatus}
              lang={lang}
              onSaveConfig={handleSaveConfig}
              onScheduleSalaryChange={handleScheduleSalaryChange}
              onDeleteSalaryRevision={handleDeleteSalaryRevision}
              onRefreshHolidays={() =>
                void ensureHolidaysForYear(new Date().getFullYear(), true)
              }
              onClearLocalRecords={handleClearLocalRecords}
            />
          )}

          {activeTab === 'cloud' && (
            <CloudTab
              isOnline={isOnline}
              user={user}
              localAccount={localAccount}
              syncing={syncing}
              syncMeta={data.syncMeta}
              statusMessage={cloudStatus}
              payslipsCount={data.payslips.length}
              attendanceCount={Object.keys(data.attendance).length}
              revisionsCount={data.revisions.length}
              lang={lang}
              onSignInGoogle={() => {
                void handleSignInGoogle().catch((err) => {
                  setCloudStatus(
                    err instanceof Error
                      ? err.message
                      : 'Google Sign-In cancelled or failed'
                  );
                });
              }}
              onSignInApple={() => {
                void handleSignInApple().catch((err) => {
                  setCloudStatus(
                    err instanceof Error
                      ? err.message
                      : 'Apple Sign-In cancelled or failed'
                  );
                });
              }}
              onSignInPassword={handleSignInPassword}
              onRegisterPassword={handleRegisterPassword}
              onSignOut={() => void handleSignOut()}
              onSyncNow={() => {
                if (user) void runCloudPush(user.uid, true);
              }}
              onRestoreFromCloud={() => void handleRestoreFromCloud()}
              onExportJson={handleExportJson}
              onImportJson={(file) => void handleImportJson(file)}
            />
          )}
        </main>

        {/* Mobile Bottom 4-Tab Bar */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 pb-safe"
        >
          <div className="grid grid-cols-4 h-15">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    active
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-medium tracking-tight">
                    {getTabLabel(tab.id, lang)}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Detailed Breakdown Drawer / Modal */}
        <BreakdownDrawer
          open={breakdownOpen}
          initialView={breakdownView}
          onClose={() => setBreakdownOpen(false)}
          currentCycle={currentCycle}
          currentBreakdown={currentBreakdown}
          currentConfig={currentEffectiveConfig}
          currentAdjustment={currentMonthlyAdjustment}
          payslips={data.payslips}
          lang={lang}
          privacyHidden={privacyHidden}
          onSaveManualPayslip={handleSavePayslip}
          onSaveMonthlyAdjustment={handleSaveMonthlyAdjustment}
          onDeletePayslip={handleDeletePayslip}
          onOpenMonthInCalendar={handleOpenMonthInCalendar}
          onPrintPayslip={(slipData) => setPrintSlip(slipData)}
        />

        {/* Quiet Toast Feedback */}
        {toast && (
          <div
            role="status"
            className="pointer-events-none fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg whitespace-nowrap"
          >
            {toast}
          </div>
        )}
      </div>

      {/* Printable Clean Payslip PDF Receipt (isolated outside .no-print) */}
      <PrintablePayslip
        slip={printSlip}
        lang={lang}
        onClose={() => setPrintSlip(null)}
      />
    </>
  );
}

export default App;
