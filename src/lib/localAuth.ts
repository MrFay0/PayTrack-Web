const LOCAL_USERS_KEY = 'paytrack_local_accounts_v1';
const PBKDF2_ITERATIONS = 100000;

export interface LocalAccount {
  id: string;
  username: string;
  displayName: string;
  email: string;
  provider: 'local';
}

interface StoredLocalAccount {
  id: string;
  usernameKey: string;
  username: string;
  email: string;
  saltHex: string;
  hashHex: string;
  createdAt: number;
}

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateIdentifier(raw: string): {
  valid: boolean;
  normalizedKey: string;
  displayName: string;
  emailForFirebase: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedKey: '',
      displayName: '',
      emailForFirebase: '',
      error: 'Enter your username or email.',
    };
  }
  if (trimmed.length > 100) {
    return {
      valid: false,
      normalizedKey: '',
      displayName: '',
      emailForFirebase: '',
      error: 'Username or email is too long.',
    };
  }
  if (trimmed.includes('@')) {
    if (!EMAIL_RE.test(trimmed)) {
      return {
        valid: false,
        normalizedKey: '',
        displayName: '',
        emailForFirebase: '',
        error: 'Enter a valid email address.',
      };
    }
    const lower = trimmed.toLowerCase();
    return {
      valid: true,
      normalizedKey: lower,
      displayName: trimmed.split('@')[0],
      emailForFirebase: lower,
    };
  }

  if (!USERNAME_RE.test(trimmed)) {
    return {
      valid: false,
      normalizedKey: '',
      displayName: '',
      emailForFirebase: '',
      error: 'Username must be 3–32 characters (letters, numbers, ., _, -).',
    };
  }

  const lower = trimmed.toLowerCase();
  return {
    valid: true,
    normalizedKey: lower,
    displayName: trimmed,
    emailForFirebase: `${lower}@paytrack.app`,
  };
}

export function validatePassword(password: string): string | null {
  if (!password || password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  if (password.length > 128) {
    return 'Password is too long.';
  }
  return null;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const len = hex.length / 2;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function deriveHashHex(password: string, saltBytes: Uint8Array): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

function readStoredAccounts(): StoredLocalAccount[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredAccounts(accounts: StoredLocalAccount[]): void {
  localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(accounts));
}

export async function registerLocalAccount(
  identifier: string,
  password: string
): Promise<LocalAccount> {
  const idCheck = validateIdentifier(identifier);
  if (!idCheck.valid) throw new Error(idCheck.error);
  const pwErr = validatePassword(password);
  if (pwErr) throw new Error(pwErr);

  const accounts = readStoredAccounts();
  if (accounts.some((a) => a.usernameKey === idCheck.normalizedKey)) {
    throw new Error('An account with this username already exists. Try signing in.');
  }

  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const hashHex = await deriveHashHex(password, salt);

  const record: StoredLocalAccount = {
    id: `local_${bytesToHex(salt.slice(0, 8))}`,
    usernameKey: idCheck.normalizedKey,
    username: idCheck.displayName,
    email: identifier.includes('@') ? idCheck.normalizedKey : `@${idCheck.displayName}`,
    saltHex: bytesToHex(salt),
    hashHex,
    createdAt: Date.now(),
  };

  writeStoredAccounts([...accounts, record]);
  const account: LocalAccount = {
    id: record.id,
    username: record.username,
    displayName: record.username,
    email: record.email,
    provider: 'local',
  };
  saveLocalSession(account);
  return account;
}

export async function signInLocalAccount(
  identifier: string,
  password: string
): Promise<LocalAccount> {
  const idCheck = validateIdentifier(identifier);
  if (!idCheck.valid) throw new Error(idCheck.error);
  const pwErr = validatePassword(password);
  if (pwErr) throw new Error(pwErr);

  const accounts = readStoredAccounts();
  const found = accounts.find((a) => a.usernameKey === idCheck.normalizedKey);
  if (!found) {
    throw new Error('Invalid username or password.');
  }

  const candidateHex = await deriveHashHex(password, hexToBytes(found.saltHex));
  const ok = constantTimeEqual(hexToBytes(candidateHex), hexToBytes(found.hashHex));
  if (!ok) {
    throw new Error('Invalid username or password.');
  }

  const account: LocalAccount = {
    id: found.id,
    username: found.username,
    displayName: found.username,
    email: found.email,
    provider: 'local',
  };
  saveLocalSession(account);
  return account;
}

const LOCAL_SESSION_KEY = 'paytrack_active_local_session_v1';

export function saveLocalSession(account: LocalAccount): void {
  try {
    localStorage.setItem(LOCAL_SESSION_KEY, account.id);
  } catch {
    // ignore storage quota errors
  }
}

export function clearLocalSession(): void {
  try {
    localStorage.removeItem(LOCAL_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function getSavedLocalSession(): LocalAccount | null {
  try {
    const activeId = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!activeId) return null;
    const found = readStoredAccounts().find((a) => a.id === activeId);
    if (!found) {
      localStorage.removeItem(LOCAL_SESSION_KEY);
      return null;
    }
    return {
      id: found.id,
      username: found.username,
      displayName: found.username,
      email: found.email,
      provider: 'local',
    };
  } catch {
    return null;
  }
}
