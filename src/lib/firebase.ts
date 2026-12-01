import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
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
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type {
  AttendanceDay,
  CompanyProfile,
  CompanyRequest,
  CompanyRequestStatus,
  PayrollConfig,
  Payslip,
  WeeklyOffDay,
} from '../types/payroll';
import { getEffectiveOtRate } from './payroll';
import { validateIdentifier, validatePassword } from './localAuth';
import { validateResetEmail } from './uxHelpers';
import { createCompanyRequestId, slugifyCompanyId } from './companies';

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
  recaptchaSiteKey?: string;
}

// Support VITE_FIREBASE_* env vars (for GitHub Pages / CI secrets) or firebase-applet-config.json (for AI Studio)
const configModules = import.meta.glob<FirebaseAppletConfig>(
  '/firebase-applet-config.json',
  { eager: true, import: 'default' }
);

function sanitizeDomain(value: string | undefined, fallback: string): string {
  const cleaned = (value || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '');
  return cleaned || fallback;
}

const envConfig: FirebaseAppletConfig | null =
  import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_PROJECT_ID
    ? {
        apiKey: String(import.meta.env.VITE_FIREBASE_API_KEY).trim(),
        authDomain: sanitizeDomain(
          import.meta.env.VITE_FIREBASE_AUTH_DOMAIN
            ? String(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN)
            : undefined,
          `${String(import.meta.env.VITE_FIREBASE_PROJECT_ID).trim()}.firebaseapp.com`
        ),
        projectId: String(import.meta.env.VITE_FIREBASE_PROJECT_ID).trim(),
        storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET
          ? String(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET).trim()
          : undefined,
        messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID
          ? String(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID).trim()
          : undefined,
        appId: import.meta.env.VITE_FIREBASE_APP_ID
          ? String(import.meta.env.VITE_FIREBASE_APP_ID).trim()
          : undefined,
        firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID
          ? String(import.meta.env.VITE_FIREBASE_DATABASE_ID).trim()
          : undefined,
        recaptchaSiteKey: import.meta.env.VITE_FIREBASE_RECAPTCHA_SITE_KEY
          ? String(import.meta.env.VITE_FIREBASE_RECAPTCHA_SITE_KEY).trim()
          : undefined,
      }
    : null;

const rawConfig: FirebaseAppletConfig | null =
  envConfig || Object.values(configModules)[0] || null;

export const firebaseProjectId = rawConfig?.projectId || null;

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
    const siteKey = rawConfig.recaptchaSiteKey?.trim();
    if (siteKey && typeof window !== 'undefined') {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    }
    authInstance = getAuth(app);
    const cleanDbId = rawConfig.firestoreDatabaseId?.trim();
    dbInstance =
      cleanDbId && cleanDbId !== '(default)'
        ? getFirestore(app, cleanDbId)
        : getFirestore(app);
  } catch (err) {
    console.error('Firebase initialization failed:', err);
  }
}

export const auth = authInstance;
export const db = dbInstance;

export function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code || '') : '';
  const message =
    error instanceof Error
      ? error.message
      : 'message' in error
        ? String((error as { message?: unknown }).message || '')
        : '';
  return (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    /missing or insufficient permissions/i.test(message)
  );
}

const RULES_DEPLOY_REQUIRED_MSG =
  'Firestore security rules for the Company Directory are not deployed to your Firebase project yet. Deploy firestore.rules in Firebase Console or via "firebase deploy --only firestore:rules".';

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
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err, 'google'));
  }
}

export async function signInWithApple(): Promise<User> {
  if (!auth) {
    throw new Error(
      'Cloud sync is not configured yet for this web deployment.'
    );
  }
  const provider = new OAuthProvider('apple.com');
  provider.addScope('email');
  provider.addScope('name');
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err, 'apple'));
  }
}

function mapFirebaseAuthError(
  err: unknown,
  provider: 'google' | 'apple' | 'password'
): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid username/email or password.';
    case 'auth/email-already-in-use':
      return 'That username or email is already registered. Try signing in.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in window was closed before completing.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-api-key':
      return 'Invalid Firebase API key. Check your VITE_FIREBASE_API_KEY configuration.';
    case 'auth/operation-not-allowed':
      return firebaseProjectId
        ? `This sign-in provider is not enabled yet in Firebase project "${firebaseProjectId}". Enable it under Authentication → Sign-in method.`
        : 'This sign-in provider is not enabled in Firebase Authentication yet.';
    case 'auth/unauthorized-domain': {
      const host =
        typeof window !== 'undefined' && window.location?.hostname
          ? window.location.hostname
          : 'this domain';
      return firebaseProjectId
        ? `"${host}" is not authorized in Firebase project "${firebaseProjectId}". Add it under Authentication → Settings → Authorized domains.`
        : `"${host}" is not authorized in Firebase. Add it under Authentication → Settings → Authorized domains.`;
    }
    case 'auth/firebase-app-check-token-is-invalid.':
    case 'auth/firebase-app-check-token-is-invalid':
      return firebaseProjectId
        ? `Firebase App Check is enforced on "${firebaseProjectId}". Either unenforce App Check for Authentication in Firebase Console, or register your Web app with reCAPTCHA v3 and set VITE_FIREBASE_RECAPTCHA_SITE_KEY.`
        : 'Firebase App Check is enforced on Authentication. Unenforce it in Firebase Console → App Check or configure a reCAPTCHA v3 site key.';
    case 'auth/internal-error':
      if (provider === 'apple') {
        return 'Apple Sign-In on web requires Services ID, Team ID, Key ID, and Private Key under Firebase Console → Authentication → Sign-in method → Apple.';
      }
      if (provider === 'google') {
        return 'Google Sign-In failed with a Firebase internal error. Check Google Web SDK config in Firebase Console, disable ad/tracker blockers, and verify your authorized domain.';
      }
      return 'Firebase Authentication returned an internal error. Verify your Firebase Web config, authorized domains, and network connection.';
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
    throw new Error(mapFirebaseAuthError(err, 'password'));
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
    throw new Error(mapFirebaseAuthError(err, 'password'));
  }
}

export async function resetPassword(identifier: string): Promise<string> {
  if (!auth) {
    throw new Error('Password reset requires Firebase Authentication to be connected.');
  }
  const check = validateResetEmail(identifier);
  if (!check.valid) {
    throw new Error(check.error);
  }
  try {
    await sendPasswordResetEmail(auth, check.email);
    return check.email;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    if (code === 'auth/user-not-found') {
      throw new Error('No email account was found with that address.');
    }
    throw new Error(mapFirebaseAuthError(err, 'password'));
  }
}

export async function signOutGoogle(): Promise<void> {
  if (!auth) return;
  await fbSignOut(auth);
}

function safeNonNeg(val: unknown): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

const VALID_WEEKLY_OFF = new Set(['FRIDAY', 'SATURDAY', 'SUNDAY']);
const VALID_ABSENT_RULES = new Set([
  'BASIC_CYCLE_DAYS',
  'BASIC_30_DAYS',
  'GROSS_CYCLE_DAYS',
  'GROSS_30_DAYS',
]);
const VALID_ATTENDANCE_STATUS = new Set([
  'PRESENT',
  'FRIDAY',
  'HOLIDAY',
  'COFF',
  'BASIC_ABSENT',
  'LATE',
]);
const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,20}$/;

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

  // 1. Config document (shared path with Android: users/{uid}/config/default)
  const configPath = `users/${uid}/config/default`;
  try {
    const configRef = doc(db, 'users', uid, 'config', 'default');
    const existingSnap = await getDoc(configRef);
    const allowanceMode = `${config.transportMode === 'MONTHLY' ? 'MONTHLY' : 'DAILY'}|${
      config.foodMode === 'MONTHLY' ? 'MONTHLY' : 'DAILY'
    }`;
    const cycleStartDay = Math.max(
      1,
      Math.min(28, Math.round(safeNonNeg(config.cycleStartDay) || 1))
    );
    const configPayload: Record<string, unknown> = {
      userId: uid,
      companyId: String(config.companyId || '').trim().slice(0, 100),
      companyName: String(config.companyName || '').slice(0, 100),
      employeeName: String(config.employeeName || '').slice(0, 100),
      employeeId: String(config.employeeId || '').slice(0, 60),
      section: String(config.section || '').slice(0, 80),
      designation: String(config.designation || '').slice(0, 100),
      payGroup: String(config.payGroup || '').slice(0, 80),
      currencySymbol: String(config.currencySymbol || '').trim().slice(0, 8) || '৳',
      basicSalary: safeNonNeg(config.basicSalary),
      houseRent: safeNonNeg(config.houseRent),
      medicalAllowance: safeNonNeg(config.medicalAllowance),
      otherAllowance: safeNonNeg(config.otherFixedAllowance),
      attendanceBonus: safeNonNeg(config.attendanceBonus),
      otRate: safeNonNeg(getEffectiveOtRate(config)),
      otDivisor: safeNonNeg(config.otDivisor),
      transportRate: safeNonNeg(config.transportRate),
      foodRate: safeNonNeg(config.foodRate),
      allowanceMode,
      cycleStartDay,
      weeklyOffDay: VALID_WEEKLY_OFF.has(config.weeklyOffDay)
        ? config.weeklyOffDay
        : 'FRIDAY',
      absentRule: VALID_ABSENT_RULES.has(config.absentRule)
        ? config.absentRule
        : 'BASIC_CYCLE_DAYS',
      taxPercent: Math.max(0, Math.min(60, safeNonNeg(config.taxPercent))),
      fixedDeduction: safeNonNeg(config.fixedDeduction),
      updatedAt: serverTimestamp(),
    };
    if (existingSnap.exists() && existingSnap.data().createdAt) {
      configPayload.createdAt = existingSnap.data().createdAt;
    } else {
      configPayload.createdAt = serverTimestamp();
    }
    try {
      await setDoc(configRef, configPayload);
    } catch (writeErr) {
      if (isPermissionDeniedError(writeErr)) {
        // Backward-compatible retry if the remote Firebase project still runs legacy firestore.rules
        const legacyPayload = { ...configPayload };
        delete legacyPayload.companyId;
        delete legacyPayload.section;
        delete legacyPayload.payGroup;
        await setDoc(configRef, legacyPayload);
      } else {
        throw writeErr;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, configPath);
  }

  // 2. Payslips (shared ID format with Android: slip_{monthOrder})
  for (const slip of payslips) {
    const monthOrder = Math.max(
      200001,
      Math.min(210012, Math.round(safeNonNeg(slip.monthOrder) || 202601))
    );
    const slipId = `slip_${monthOrder}`;
    const slipPath = `users/${uid}/payslips/${slipId}`;
    try {
      const ref = doc(db, 'users', uid, 'payslips', slipId);
      const existingSnap = await getDoc(ref);
      const payload: Record<string, unknown> = {
        userId: uid,
        slipNumber:
          String(slip.slipNumber || '').trim().slice(0, 60) || `PAY/${monthOrder}`,
        monthOrder,
        monthLabel:
          String(slip.monthTitle || '').trim().slice(0, 60) || String(monthOrder),
        periodStart: String(slip.periodStart || '').slice(0, 30),
        periodEnd: String(slip.periodEnd || '').slice(0, 30),
        cycleCalendarDays: Math.max(
          28,
          Math.min(31, Math.round(safeNonNeg(slip.cycleCalendarDays) || 30))
        ),
        workingDays: safeNonNeg(slip.workingDays),
        basicAbsentDays: safeNonNeg(slip.absentDays),
        fridayDays: safeNonNeg(slip.weeklyOffDays),
        holidayDays: safeNonNeg(slip.holidayDays),
        cOffDays: safeNonNeg(slip.cOffDays),
        otHours: safeNonNeg(slip.otHours),
        grossEarnings: safeNonNeg(slip.grossEarnings),
        absentDeduction: safeNonNeg(slip.totalDeductions),
        netPayable: safeNonNeg(slip.netPayable),
        updatedAt: serverTimestamp(),
      };
      payload.createdAt =
        existingSnap.exists() && existingSnap.data().createdAt
          ? existingSnap.data().createdAt
          : serverTimestamp();
      await setDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, slipPath);
    }
  }

  // 3. Pending deleted payslips (delete both Android slip_ and legacy web month_ IDs)
  for (const monthOrder of pendingDeletedMonths) {
    const rounded = Math.round(monthOrder);
    const slipId = `slip_${rounded}`;
    const slipPath = `users/${uid}/payslips/${slipId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'payslips', slipId));
      await deleteDoc(doc(db, 'users', uid, 'payslips', `month_${rounded}`)).catch(
        () => {}
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, slipPath);
    }
  }

  // 4. Attendance days in chunks of 400 (shared ID format with Android: day_{dateKey})
  const days = Object.values(attendance).filter(
    (d) => typeof d.dateKey === 'string' && VALID_DOC_ID_RE.test(d.dateKey)
  );
  const chunkSize = 400;
  for (let i = 0; i < days.length; i += chunkSize) {
    const slice = days.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    const dayPath = `users/${uid}/attendance_days`;
    try {
      for (const day of slice) {
        const docId = `day_${day.dateKey}`;
        const ref = doc(db, 'users', uid, 'attendance_days', docId);
        const snap = await getDoc(ref);
        const payload: Record<string, unknown> = {
          userId: uid,
          dateKey: day.dateKey.slice(0, 20),
          status: VALID_ATTENDANCE_STATUS.has(day.status) ? day.status : 'PRESENT',
          otHours: Math.max(0, Math.min(24, safeNonNeg(day.otHours))),
          note: String(day.note || '').slice(0, 300),
          updatedAt: serverTimestamp(),
          createdAt:
            snap.exists() && snap.data().createdAt
              ? snap.data().createdAt
              : serverTimestamp(),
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
  const configPath = `users/${uid}/config/default`;
  try {
    let snap = await getDoc(doc(db, 'users', uid, 'config', 'default'));
    if (!snap.exists()) {
      snap = await getDoc(doc(db, 'users', uid, 'config', 'main'));
    }
    if (snap.exists()) {
      const d = snap.data();
      const [tMode, fMode] = String(d.allowanceMode || 'DAILY|DAILY').split('|');
      restoredConfig = {
        ...fallbackConfig,
        companyId: typeof d.companyId === 'string' ? d.companyId : undefined,
        companyName: String(d.companyName || fallbackConfig.companyName),
        employeeName: String(d.employeeName || ''),
        employeeId: String(d.employeeId || ''),
        section: String(d.section || ''),
        designation: String(d.designation || ''),
        payGroup: String(d.payGroup || ''),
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
  const payslipsByMonth = new Map<number, Payslip>();
  const payslipsPath = `users/${uid}/payslips`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'payslips'));
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const monthOrder = Number(d.monthOrder ?? 0);
      if (!monthOrder) return;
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

      const slip: Payslip = {
        monthOrder,
        slipNumber: String(d.slipNumber || `PAY/${monthOrder}`),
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
      };

      // Prefer canonical Android/Web slip_ ID if both slip_ and legacy month_ exist
      if (!payslipsByMonth.has(monthOrder) || docSnap.id.startsWith('slip_')) {
        payslipsByMonth.set(monthOrder, slip);
      }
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
      const dateKey = String(d.dateKey || docSnap.id.replace(/^day_/, ''));
      if (!attendance[dateKey] || docSnap.id.startsWith('day_')) {
        attendance[dateKey] = {
          dateKey,
          status: VALID_ATTENDANCE_STATUS.has(d.status) ? d.status : 'PRESENT',
          otHours: Number(d.otHours ?? 0),
          note: String(d.note || ''),
          updatedAt: Date.now(),
        };
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, daysPath);
  }

  return {
    config: restoredConfig,
    payslips: Array.from(payslipsByMonth.values()).sort(
      (a, b) => b.monthOrder - a.monthOrder
    ),
    attendance,
  };
}

function timestampToMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (
    typeof val === 'object' &&
    val !== null &&
    'toMillis' in val &&
    typeof (val as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function fetchCompaniesFromFirestore(
  includeArchived = false
): Promise<{ items: CompanyProfile[]; permissionDenied: boolean }> {
  if (!db) return { items: [], permissionDenied: false };
  const path = 'companies';
  try {
    const colRef = collection(db, path);
    const q = includeArchived
      ? colRef
      : query(colRef, where('isActive', '==', true));
    const snap = await getDocs(q);
    const results: CompanyProfile[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      results.push({
        id: docSnap.id,
        name: String(d.name || '').trim(),
        currencySymbol: String(d.currencySymbol || '৳').trim() || '৳',
        cycleStartDay: Math.max(1, Math.min(28, Math.round(Number(d.cycleStartDay) || 1))),
        weeklyOffDay:
          d.weeklyOffDay === 'SATURDAY' || d.weeklyOffDay === 'SUNDAY'
            ? d.weeklyOffDay
            : 'FRIDAY',
        otDivisor: safeNonNeg(d.otDivisor),
        customOtRate: safeNonNeg(d.customOtRate),
        absentRule:
          d.absentRule === 'BASIC_30_DAYS' ||
          d.absentRule === 'GROSS_CYCLE_DAYS' ||
          d.absentRule === 'GROSS_30_DAYS'
            ? d.absentRule
            : 'BASIC_CYCLE_DAYS',
        transportMode: d.transportMode === 'MONTHLY' ? 'MONTHLY' : 'DAILY',
        transportRate: safeNonNeg(d.transportRate),
        foodMode: d.foodMode === 'MONTHLY' ? 'MONTHLY' : 'DAILY',
        foodRate: safeNonNeg(d.foodRate),
        attendanceBonus: safeNonNeg(d.attendanceBonus),
        autoSyncBdHolidays: Boolean(d.autoSyncBdHolidays),
        payGroups: Array.isArray(d.payGroups)
          ? d.payGroups
              .map((g) => String(g || '').trim().slice(0, 40))
              .filter(Boolean)
              .slice(0, 20)
          : [],
        isActive: d.isActive !== false,
        createdAt: timestampToMillis(d.createdAt),
        updatedAt: timestampToMillis(d.updatedAt),
      });
    });
    return {
      items: results.sort((a, b) => a.name.localeCompare(b.name)),
      permissionDenied: false,
    };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return { items: [], permissionDenied: true };
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCompanyToFirestore(
  input: Omit<CompanyProfile, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<CompanyProfile> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  const companyId = input.id?.trim() || slugifyCompanyId(input.name);
  const path = `companies/${companyId}`;
  try {
    const ref = doc(db, 'companies', companyId);
    const existingSnap = await getDoc(ref);
    const cleanName = input.name.trim().slice(0, 100);
    if (cleanName.length < 2) {
      throw new Error('Company name must be at least 2 characters.');
    }
    const cleanPayGroups = (input.payGroups || [])
      .map((g) => String(g || '').trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 20);
    const cycleStartDay = Math.max(
      1,
      Math.min(28, Math.round(safeNonNeg(input.cycleStartDay) || 1))
    );
    const payload: Record<string, unknown> = {
      name: cleanName,
      currencySymbol: String(input.currencySymbol || '').trim().slice(0, 8) || '৳',
      cycleStartDay,
      weeklyOffDay: VALID_WEEKLY_OFF.has(input.weeklyOffDay)
        ? input.weeklyOffDay
        : 'FRIDAY',
      otDivisor: safeNonNeg(input.otDivisor),
      customOtRate: safeNonNeg(input.customOtRate),
      absentRule: VALID_ABSENT_RULES.has(input.absentRule)
        ? input.absentRule
        : 'BASIC_CYCLE_DAYS',
      transportMode: input.transportMode === 'MONTHLY' ? 'MONTHLY' : 'DAILY',
      transportRate: safeNonNeg(input.transportRate),
      foodMode: input.foodMode === 'MONTHLY' ? 'MONTHLY' : 'DAILY',
      foodRate: safeNonNeg(input.foodRate),
      attendanceBonus: safeNonNeg(input.attendanceBonus),
      autoSyncBdHolidays: Boolean(input.autoSyncBdHolidays),
      payGroups: cleanPayGroups,
      isActive: input.isActive !== false,
      updatedAt: serverTimestamp(),
      createdAt:
        existingSnap.exists() && existingSnap.data().createdAt
          ? existingSnap.data().createdAt
          : serverTimestamp(),
    };
    await setDoc(ref, payload);
    const now = Date.now();
    return {
      id: companyId,
      name: cleanName,
      currencySymbol: String(payload.currencySymbol),
      cycleStartDay,
      weeklyOffDay: payload.weeklyOffDay as WeeklyOffDay,
      otDivisor: Number(payload.otDivisor),
      customOtRate: Number(payload.customOtRate),
      absentRule: payload.absentRule as CompanyProfile['absentRule'],
      transportMode: payload.transportMode as CompanyProfile['transportMode'],
      transportRate: Number(payload.transportRate),
      foodMode: payload.foodMode as CompanyProfile['foodMode'],
      foodRate: Number(payload.foodRate),
      attendanceBonus: Number(payload.attendanceBonus),
      autoSyncBdHolidays: Boolean(payload.autoSyncBdHolidays),
      payGroups: cleanPayGroups,
      isActive: Boolean(payload.isActive),
      createdAt: existingSnap.exists()
        ? timestampToMillis(existingSnap.data().createdAt)
        : now,
      updatedAt: now,
    };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      throw new Error(RULES_DEPLOY_REQUIRED_MSG);
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCompanyFromFirestore(companyId: string): Promise<void> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  const path = `companies/${companyId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId));
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      throw new Error(RULES_DEPLOY_REQUIRED_MSG);
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCompanyRequestsFromFirestore(options: {
  isAdmin: boolean;
  uid?: string;
}): Promise<{ items: CompanyRequest[]; permissionDenied: boolean }> {
  if (!db) return { items: [], permissionDenied: false };
  const path = 'company_requests';
  try {
    const colRef = collection(db, path);
    const q = options.isAdmin
      ? colRef
      : options.uid
        ? query(colRef, where('requestedByUid', '==', options.uid))
        : null;
    if (!q) return { items: [], permissionDenied: false };
    const snap = await getDocs(q);
    const results: CompanyRequest[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      results.push({
        id: docSnap.id,
        companyName: String(d.companyName || '').trim(),
        suggestedCycleStartDay: Math.max(
          1,
          Math.min(28, Math.round(Number(d.suggestedCycleStartDay) || 1))
        ),
        suggestedWeeklyOffDay:
          d.suggestedWeeklyOffDay === 'SATURDAY' || d.suggestedWeeklyOffDay === 'SUNDAY'
            ? d.suggestedWeeklyOffDay
            : 'FRIDAY',
        note: String(d.note || ''),
        requestedByUid: String(d.requestedByUid || ''),
        requestedByName: String(d.requestedByName || ''),
        status:
          d.status === 'APPROVED' || d.status === 'REJECTED' ? d.status : 'PENDING',
        linkedCompanyId: String(d.linkedCompanyId || ''),
        createdAt: timestampToMillis(d.createdAt),
        updatedAt: timestampToMillis(d.updatedAt),
      });
    });
    return {
      items: results.sort((a, b) => b.createdAt - a.createdAt),
      permissionDenied: false,
    };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return { items: [], permissionDenied: true };
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitCompanyRequestToFirestore(input: {
  companyName: string;
  suggestedCycleStartDay: number;
  suggestedWeeklyOffDay: WeeklyOffDay;
  note: string;
  requestedByUid: string;
  requestedByName: string;
}): Promise<CompanyRequest> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  const requestId = createCompanyRequestId();
  const path = `company_requests/${requestId}`;
  try {
    const cleanName = input.companyName.trim().slice(0, 100);
    if (cleanName.length < 2) {
      throw new Error('Company name must be at least 2 characters.');
    }
    const suggestedCycleStartDay = Math.max(
      1,
      Math.min(28, Math.round(safeNonNeg(input.suggestedCycleStartDay) || 1))
    );
    const suggestedWeeklyOffDay: WeeklyOffDay = VALID_WEEKLY_OFF.has(
      input.suggestedWeeklyOffDay
    )
      ? input.suggestedWeeklyOffDay
      : 'FRIDAY';
    const note = String(input.note || '').trim().slice(0, 400);
    const requestedByName = String(input.requestedByName || '').trim().slice(0, 100);

    await setDoc(doc(db, 'company_requests', requestId), {
      companyName: cleanName,
      suggestedCycleStartDay,
      suggestedWeeklyOffDay,
      note,
      requestedByUid: input.requestedByUid,
      requestedByName,
      status: 'PENDING',
      linkedCompanyId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      id: requestId,
      companyName: cleanName,
      suggestedCycleStartDay,
      suggestedWeeklyOffDay,
      note,
      requestedByUid: input.requestedByUid,
      requestedByName,
      status: 'PENDING',
      linkedCompanyId: '',
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      throw new Error(RULES_DEPLOY_REQUIRED_MSG);
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCompanyRequestStatusInFirestore(
  requestId: string,
  status: CompanyRequestStatus,
  linkedCompanyId = ''
): Promise<void> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  const path = `company_requests/${requestId}`;
  try {
    await updateDoc(doc(db, 'company_requests', requestId), {
      status,
      linkedCompanyId: String(linkedCompanyId || '').slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      throw new Error(RULES_DEPLOY_REQUIRED_MSG);
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCompanyRequestInFirestore(
  requestId: string
): Promise<void> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  const path = `company_requests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'company_requests', requestId));
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      throw new Error(RULES_DEPLOY_REQUIRED_MSG);
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
