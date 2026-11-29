import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type {
  AttendanceDay,
  PayrollConfig,
  Payslip,
} from '../types/payroll';
import { getEffectiveOtRate } from './payroll';
import { validateIdentifier, validatePassword } from './localAuth';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

interface FirebaseAppletConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

// Dynamically detect firebase-applet-config.json if provisioned for web
const configModules = import.meta.glob<FirebaseAppletConfig>(
  '/firebase-applet-config.json',
  { eager: true, import: 'default' }
);

const rawConfig: FirebaseAppletConfig | null =
  Object.values(configModules)[0] || null;

export const isFirebaseConfigured = Boolean(
  rawConfig &&
    rawConfig.apiKey &&
    rawConfig.projectId &&
    rawConfig.projectId !== 'remixed-project-id'
);

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured && rawConfig) {
  try {
    app = initializeApp(rawConfig);
    authInstance = getAuth(app);
    dbInstance = rawConfig.firestoreDatabaseId
      ? getFirestore(app, rawConfig.firestoreDatabaseId)
      : getFirestore(app);
  } catch (err) {
    console.error('Firebase initialization failed:', err);
  }
}

export const auth = authInstance;
export const db = dbInstance;

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (isFirebaseConfigured && typeof window !== 'undefined' && navigator.onLine) {
  void testConnection();
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  if (!auth) {
    throw new Error(
      'Cloud sync is not configured yet for this web deployment.'
    );
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid username/email or password.';
    case 'auth/email-already-in-use':
      return 'That username or email is already registered. Try signing in.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/operation-not-allowed':
      return 'Enable Email/Password sign-in in Firebase Console → Authentication → Sign-in method.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network unavailable. Check your internet connection.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}

export async function signInWithCredentials(
  identifier: string,
  password: string
): Promise<User> {
  if (!auth) {
    throw new Error('Firebase Auth is not configured for this deployment.');
  }
  const idCheck = validateIdentifier(identifier);
  if (!idCheck.valid) throw new Error(idCheck.error);
  const pwErr = validatePassword(password);
  if (pwErr) throw new Error(pwErr);

  try {
    const cred = await signInWithEmailAndPassword(
      auth,
      idCheck.emailForFirebase,
      password
    );
    return cred.user;
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function registerWithCredentials(
  identifier: string,
  password: string
): Promise<User> {
  if (!auth) {
    throw new Error('Firebase Auth is not configured for this deployment.');
  }
  const idCheck = validateIdentifier(identifier);
  if (!idCheck.valid) throw new Error(idCheck.error);
  const pwErr = validatePassword(password);
  if (pwErr) throw new Error(pwErr);

  try {
    const cred = await createUserWithEmailAndPassword(
      auth,
      idCheck.emailForFirebase,
      password
    );
    if (idCheck.displayName) {
      await updateProfile(cred.user, { displayName: idCheck.displayName }).catch(
        () => {}
      );
    }
    return cred.user;
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function signOutGoogle(): Promise<void> {
  if (!auth) return;
  await fbSignOut(auth);
}

export async function pushDataToFirestore(
  uid: string,
  config: PayrollConfig,
  payslips: Payslip[],
  attendance: Record<string, AttendanceDay>,
  pendingDeletedMonths: number[]
): Promise<{ payslipsCount: number; attendanceCount: number }> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }

  // 1. Config document
  const configPath = `users/${uid}/config/main`;
  try {
    const configRef = doc(db, 'users', uid, 'config', 'main');
    const existingSnap = await getDoc(configRef);
    const allowanceMode = `${config.transportMode === 'MONTHLY' ? 'MONTHLY' : 'DAILY'}|${
      config.foodMode === 'MONTHLY' ? 'MONTHLY' : 'DAILY'
    }`;
    const configPayload: Record<string, unknown> = {
      userId: uid,
      companyName: config.companyName.slice(0, 100),
      employeeName: config.employeeName.slice(0, 100),
      employeeId: config.employeeId.slice(0, 60),
      designation: config.designation.slice(0, 100),
      currencySymbol: (config.currencySymbol || '৳').slice(0, 8),
      basicSalary: Math.max(0, config.basicSalary),
      houseRent: Math.max(0, config.houseRent),
      medicalAllowance: Math.max(0, config.medicalAllowance),
      otherAllowance: Math.max(0, config.otherFixedAllowance),
      attendanceBonus: Math.max(0, config.attendanceBonus),
      otRate: Math.max(0, getEffectiveOtRate(config)),
      otDivisor: Math.max(0, config.otDivisor),
      transportRate: Math.max(0, config.transportRate),
      foodRate: Math.max(0, config.foodRate),
      allowanceMode,
      cycleStartDay: Math.max(1, Math.min(28, Math.round(config.cycleStartDay))),
      weeklyOffDay: config.weeklyOffDay,
      absentRule: config.absentRule,
      taxPercent: Math.max(0, Math.min(60, config.taxPercent)),
      fixedDeduction: Math.max(0, config.fixedDeduction),
      updatedAt: serverTimestamp(),
    };
    if (existingSnap.exists()) {
      configPayload.createdAt = existingSnap.data().createdAt;
    } else {
      configPayload.createdAt = serverTimestamp();
    }
    await setDoc(configRef, configPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, configPath);
  }

  // 2. Payslips
  for (const slip of payslips) {
    const slipId = `month_${slip.monthOrder}`;
    const slipPath = `users/${uid}/payslips/${slipId}`;
    try {
      const ref = doc(db, 'users', uid, 'payslips', slipId);
      const existingSnap = await getDoc(ref);
      const payload: Record<string, unknown> = {
        userId: uid,
        slipNumber: slip.slipNumber.slice(0, 60),
        monthOrder: Math.round(slip.monthOrder),
        monthLabel: slip.monthTitle.slice(0, 60),
        periodStart: slip.periodStart.slice(0, 30),
        periodEnd: slip.periodEnd.slice(0, 30),
        cycleCalendarDays: Math.max(28, Math.min(31, Math.round(slip.cycleCalendarDays))),
        workingDays: Math.max(0, slip.workingDays),
        basicAbsentDays: Math.max(0, slip.absentDays),
        fridayDays: Math.max(0, slip.weeklyOffDays),
        holidayDays: Math.max(0, slip.holidayDays),
        cOffDays: Math.max(0, slip.cOffDays),
        otHours: Math.max(0, slip.otHours),
        grossEarnings: Math.max(0, slip.grossEarnings),
        absentDeduction: Math.max(0, slip.totalDeductions),
        netPayable: Math.max(0, slip.netPayable),
        updatedAt: serverTimestamp(),
      };
      payload.createdAt = existingSnap.exists()
        ? existingSnap.data().createdAt
        : serverTimestamp();
      await setDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, slipPath);
    }
  }

  // 3. Pending deleted payslips
  for (const monthOrder of pendingDeletedMonths) {
    const slipId = `month_${monthOrder}`;
    const slipPath = `users/${uid}/payslips/${slipId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'payslips', slipId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, slipPath);
    }
  }

  // 4. Attendance days in chunks of 400
  const days = Object.values(attendance);
  const chunkSize = 400;
  for (let i = 0; i < days.length; i += chunkSize) {
    const slice = days.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    const dayPath = `users/${uid}/attendance_days`;
    try {
      for (const day of slice) {
        const ref = doc(db, 'users', uid, 'attendance_days', day.dateKey);
        const snap = await getDoc(ref);
        const payload: Record<string, unknown> = {
          userId: uid,
          dateKey: day.dateKey.slice(0, 20),
          status: day.status,
          otHours: Math.max(0, Math.min(24, day.otHours)),
          note: (day.note || '').slice(0, 300),
          updatedAt: serverTimestamp(),
          createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
        };
        batch.set(ref, payload);
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, dayPath);
    }
  }

  return {
    payslipsCount: payslips.length,
    attendanceCount: days.length,
  };
}

export async function pullDataFromFirestore(
  uid: string,
  fallbackConfig: PayrollConfig
): Promise<{
  config: PayrollConfig | null;
  payslips: Payslip[];
  attendance: Record<string, AttendanceDay>;
}> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }

  let restoredConfig: PayrollConfig | null = null;
  const configPath = `users/${uid}/config/main`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'config', 'main'));
    if (snap.exists()) {
      const d = snap.data();
      const [tMode, fMode] = String(d.allowanceMode || 'DAILY|DAILY').split('|');
      restoredConfig = {
        ...fallbackConfig,
        companyName: String(d.companyName || fallbackConfig.companyName),
        employeeName: String(d.employeeName || ''),
        employeeId: String(d.employeeId || ''),
        designation: String(d.designation || 'Employee'),
        currencySymbol: String(d.currencySymbol || '৳'),
        basicSalary: Number(d.basicSalary ?? fallbackConfig.basicSalary),
        houseRent: Number(d.houseRent ?? fallbackConfig.houseRent),
        medicalAllowance: Number(d.medicalAllowance ?? fallbackConfig.medicalAllowance),
        otherFixedAllowance: Number(d.otherAllowance ?? 0),
        attendanceBonus: Number(d.attendanceBonus ?? 0),
        otDivisor: Number(d.otDivisor ?? 104),
        customOtRate: Number(d.otRate ?? fallbackConfig.customOtRate),
        transportMode: tMode === 'MONTHLY' ? 'MONTHLY' : 'DAILY',
        transportRate: Number(d.transportRate ?? fallbackConfig.transportRate),
        foodMode: fMode === 'MONTHLY' ? 'MONTHLY' : 'DAILY',
        foodRate: Number(d.foodRate ?? fallbackConfig.foodRate),
        cycleStartDay: Number(d.cycleStartDay ?? fallbackConfig.cycleStartDay),
        weeklyOffDay:
          d.weeklyOffDay === 'SATURDAY' || d.weeklyOffDay === 'SUNDAY'
            ? d.weeklyOffDay
            : 'FRIDAY',
        absentRule:
          d.absentRule === 'BASIC_30_DAYS' ||
          d.absentRule === 'GROSS_CYCLE_DAYS' ||
          d.absentRule === 'GROSS_30_DAYS'
            ? d.absentRule
            : 'BASIC_CYCLE_DAYS',
        taxPercent: Number(d.taxPercent ?? 0),
        fixedDeduction: Number(d.fixedDeduction ?? 0),
        updatedAt: Date.now(),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, configPath);
  }

  const activeCfg = restoredConfig || fallbackConfig;
  const payslips: Payslip[] = [];
  const payslipsPath = `users/${uid}/payslips`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'payslips'));
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const workingDays = Number(d.workingDays ?? 0);
      const weeklyOffDays = Number(d.fridayDays ?? 0);
      const holidayDays = Number(d.holidayDays ?? 0);
      const cOffDays = Number(d.cOffDays ?? 0);
      const otHours = Number(d.otHours ?? 0);
      const otRate = getEffectiveOtRate(activeCfg);
      const otAmount = Math.round(otHours * otRate * 100) / 100;
      const transportAmount =
        activeCfg.transportMode === 'MONTHLY'
          ? activeCfg.transportRate
          : Math.round(workingDays * activeCfg.transportRate * 100) / 100;
      const foodAmount =
        activeCfg.foodMode === 'MONTHLY'
          ? activeCfg.foodRate
          : Math.round(workingDays * activeCfg.foodRate * 100) / 100;
      const totalDeductions = Number(d.absentDeduction ?? 0);

      payslips.push({
        monthOrder: Number(d.monthOrder ?? 0),
        slipNumber: String(d.slipNumber || `PAY/${d.monthOrder}`),
        monthTitle: String(d.monthLabel || ''),
        periodStart: String(d.periodStart || ''),
        periodEnd: String(d.periodEnd || ''),
        cycleCalendarDays: Number(d.cycleCalendarDays ?? 30),
        workingDays,
        absentDays: Number(d.basicAbsentDays ?? 0),
        lateDays: 0,
        weeklyOffDays,
        holidayDays,
        cOffDays,
        otHours,
        payableDays: workingDays + weeklyOffDays + holidayDays + cOffDays,
        basicSalary: activeCfg.basicSalary,
        houseRent: activeCfg.houseRent,
        medicalAllowance: activeCfg.medicalAllowance,
        otherAllowance: activeCfg.otherFixedAllowance,
        attendanceBonus: 0,
        otRate,
        otAmount,
        transportAmount,
        foodAmount,
        grossEarnings: Number(d.grossEarnings ?? 0),
        absentDeduction: totalDeductions,
        taxDeduction: 0,
        fixedDeduction: 0,
        totalDeductions,
        netPayable: Number(d.netPayable ?? 0),
        absentRule: activeCfg.absentRule,
        note: 'Restored from Cloud',
        updatedAt: Date.now(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, payslipsPath);
  }

  const attendance: Record<string, AttendanceDay> = {};
  const daysPath = `users/${uid}/attendance_days`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'attendance_days'));
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const dateKey = String(d.dateKey || docSnap.id);
      attendance[dateKey] = {
        dateKey,
        status: d.status || 'PRESENT',
        otHours: Number(d.otHours ?? 0),
        note: String(d.note || ''),
        updatedAt: Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, daysPath);
  }

  return {
    config: restoredConfig,
    payslips: payslips.sort((a, b) => b.monthOrder - a.monthOrder),
    attendance,
  };
}
