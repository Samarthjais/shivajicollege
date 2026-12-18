import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { initialStudentLoginAccounts } from '../data/extendedSeedData';

export type StudentAccountStatus = 'pending_activation' | 'active' | 'suspended' | 'locked';
export type OtpPurpose = 'activation' | 'login_otp' | 'password_reset';
export type OtpChannel = 'email' | 'sms';

export interface ServerStudentAuthRecord {
  studentId: string;
  studentDocId: string;
  studentName: string;
  email: string;
  phone: string;
  department: string;
  course: string;
  semester: string;
  organizationId: string;
  authUid: string;
  role: 'student';
  provisioningStatus: 'pending' | 'active' | 'failed';
  loginStatus: StudentAccountStatus;
  activationMethod: 'email_reset_link' | 'one_time_token' | 'temp_credential_handoff';
  mustChangePassword: boolean;
  // Cryptographic secrets — ONLY salted hashes are stored, NEVER plain text
  passwordHash: string | null;
  passwordSalt: string | null;
  activationTokenHash: string | null;
  activationTokenSalt: string | null;
  activationTokenExpiresAt: number | null;
  activationTokenConsumedAt: string | null;
  failedAttempts: number;
  lockedUntil: number | null;
  activatedAt: string | null;
  lastLoginAt: string | null;
  lastPasswordResetAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServerOtpChallenge {
  challengeId: string;
  studentId: string;
  email: string;
  phone: string;
  channel: OtpChannel;
  purpose: OtpPurpose;
  otpHash: string;
  otpSalt: string;
  createdAtMs: number;
  expiresAtMs: number;
  resendAvailableAtMs: number;
  maxAttempts: number;
  attemptsUsed: number;
  consumedAtMs: number | null;
  invalidatedReason: string | null;
}

export interface VerificationGrantRecord {
  grantToken: string;
  challengeId: string;
  studentId: string;
  purpose: OtpPurpose;
  createdAtMs: number;
  expiresAtMs: number;
  consumedAtMs: number | null;
}

export interface StudentAuthAuditEntry {
  id: string;
  timestamp: string;
  eventType:
    | 'STUDENT_ACCOUNT_PROVISIONED'
    | 'STUDENT_OTP_GENERATED'
    | 'STUDENT_OTP_VERIFIED'
    | 'STUDENT_OTP_FAILED'
    | 'STUDENT_ACCOUNT_ACTIVATED'
    | 'STUDENT_LOGIN_SUCCESS'
    | 'STUDENT_LOGIN_FAILED'
    | 'STUDENT_LOGOUT'
    | 'STUDENT_PASSWORD_RESET'
    | 'STUDENT_PASSWORD_CHANGED'
    | 'STUDENT_ADMIN_RECOVERY';
  studentId: string;
  actorId: string;
  actorRole: string;
  ipAddress: string;
  status: 'success' | 'failure' | 'blocked';
  details: string;
}

export const OTP_EXPIRY_SECONDS = Number(process.env.OTP_EXPIRY_SECONDS || 300); // 5 minutes default
export const OTP_RESEND_COOLDOWN_SECONDS = Number(process.env.OTP_RESEND_COOLDOWN_SECONDS || 60); // 60 seconds cooldown
export const MAX_OTP_VERIFY_ATTEMPTS = 5;
export const MAX_OTP_REQUESTS_PER_WINDOW = 5;
export const OTP_REQUEST_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const MAX_LOGIN_FAILED_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
export const ACTIVATION_TOKEN_VALIDITY_MS = 72 * 60 * 60 * 1000; // 72 hours
const PBKDF2_ITERATIONS = 100000;
const PBKDF2_KEYLEN = 32;
const PBKDF2_DIGEST = 'sha256';
const SERVER_HMAC_PEPPER =
  process.env.STUDENT_AUTH_PEPPER ||
  crypto.createHash('sha256').update('SHIVAJI-DU-ERP-AUTHORITATIVE-PEPPER-2026').digest('hex');

// Authoritative server-side stores
const studentAuthStore = new Map<string, ServerStudentAuthRecord>(); // key: uppercase studentId
const emailToStudentIdIndex = new Map<string, string>(); // key: lowercase email -> uppercase studentId
const otpChallengesByStudentKey = new Map<string, ServerOtpChallenge>(); // key: `${studentId}:${purpose}`
const consumedOtpDigests = new Map<string, { studentId: string; consumedAt: string; challengeId: string }>(); // key: salted HMAC digest
const otpGenerationWindows = new Map<string, { count: number; windowStartMs: number; lastRequestMs: number }>();
const verificationGrants = new Map<string, VerificationGrantRecord>(); // key: grantToken
const activeStudentSessions = new Map<string, { studentId: string; issuedAtMs: number; revokedAtMs: number | null }>();
const studentAuthAuditLogs: StudentAuthAuditEntry[] = [];

function getPersistedStoreFilePath(): string {
  const isTest = process.env.ERP_TEST_MODE === 'true';
  const dir = path.resolve(process.cwd(), '.data');
  return path.join(dir, isTest ? 'student-auth-registry.test.json' : 'student-auth-registry.json');
}

function nowIso(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function normalizeStudentId(id: string): string {
  return String(id || '').trim().toUpperCase();
}

function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

function normalizePhone(phone: string): string {
  return String(phone || '').replace(/[\s\-()]/g, '').trim();
}

function phonesMatch(storedPhone: string, providedPhone: string): boolean {
  const a = normalizePhone(storedPhone).replace(/^\+91/, '');
  const b = normalizePhone(providedPhone).replace(/^\+91/, '');
  return Boolean(a && b && a === b);
}

export function persistStudentAuthStoreToDisk(): void {
  try {
    const filePath = getPersistedStoreFilePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload = {
      schemaVersion: 'shivaji_student_auth_hashed_v2',
      updatedAt: nowIso(),
      records: Array.from(studentAuthStore.values()),
      consumedOtpDigests: Array.from(consumedOtpDigests.entries()),
      auditLogs: studentAuthAuditLogs.slice(0, 250),
    };
    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    // Non-blocking if filesystem is read-only
  }
}

export function loadPersistedStudentAuthStore(): void {
  try {
    const filePath = getPersistedStoreFilePath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.records)) {
        for (const rec of parsed.records as ServerStudentAuthRecord[]) {
          if (rec && rec.studentId && rec.email) {
            const cleanId = normalizeStudentId(rec.studentId);
            const cleanEmail = normalizeEmail(rec.email);
            studentAuthStore.set(cleanId, {
              ...rec,
              studentId: cleanId,
              email: cleanEmail,
            });
            emailToStudentIdIndex.set(cleanEmail, cleanId);
          }
        }
      }
      if (parsed && Array.isArray(parsed.consumedOtpDigests)) {
        for (const [k, v] of parsed.consumedOtpDigests) {
          if (typeof k === 'string' && v && typeof v === 'object') {
            consumedOtpDigests.set(k, v);
          }
        }
      }
      if (parsed && Array.isArray(parsed.auditLogs)) {
        studentAuthAuditLogs.splice(0, studentAuthAuditLogs.length, ...parsed.auditLogs.slice(0, 250));
      }
    }
  } catch {
    // Safe fallback if file is missing or malformed
  }

  // Ensure initial genuine student accounts are registered in pending_activation if not yet in store
  const PHONE_BY_ID: Record<string, string> = {
    'STU-2026-1001': '+91 98101 11223',
    'STU-2026-1002': '+91 98102 22334',
    'STU-2026-1003': '+91 98109 55112',
    'STU-2026-1004': '+91 98104 44556',
    'STU-2026-1005': '+91 98105 55667',
  };
  let addedSeed = false;
  for (const acc of initialStudentLoginAccounts) {
    const cleanId = normalizeStudentId(acc.student_id);
    const cleanEmail = normalizeEmail(acc.email);
    if (!cleanId || !cleanEmail || studentAuthStore.has(cleanId)) continue;
    const rawActCode = `ACT-${crypto.randomBytes(6).toString('base64url').toUpperCase().replace(/[^A-Z0-9]/g, 'X').slice(0, 8)}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const actHash = crypto
      .createHmac('sha256', `${SERVER_HMAC_PEPPER}:${salt}`)
      .update(rawActCode)
      .digest('hex');
    const now = nowIso();
    const rec: ServerStudentAuthRecord = {
      studentId: cleanId,
      studentDocId: acc.student_doc_id || `stu-${cleanId.toLowerCase()}`,
      studentName: acc.student_name || cleanId,
      email: cleanEmail,
      phone: acc.phone || PHONE_BY_ID[cleanId] || '+91 98100 00000',
      department: acc.department || 'School of Computing',
      course: acc.course || 'B.S. in Computer Science & Artificial Intelligence',
      semester: acc.semester || 'Semester 1 (Freshman)',
      organizationId: acc.organization_id || 'ORG-DU-SHIVAJI',
      authUid: acc.auth_uid || `uid-${cleanId.toLowerCase()}`,
      role: 'student',
      provisioningStatus: 'active',
      loginStatus: 'pending_activation',
      activationMethod: acc.activation_method || 'one_time_token',
      mustChangePassword: true,
      passwordHash: null,
      passwordSalt: null,
      activationTokenHash: actHash,
      activationTokenSalt: salt,
      activationTokenExpiresAt: Date.now() + ACTIVATION_TOKEN_VALIDITY_MS,
      activationTokenConsumedAt: null,
      failedAttempts: 0,
      lockedUntil: null,
      activatedAt: null,
      lastLoginAt: null,
      lastPasswordResetAt: null,
      createdBy: acc.created_by || 'SYSTEM_SEED',
      createdAt: acc.created_at || now,
      updatedAt: now,
    };
    studentAuthStore.set(cleanId, rec);
    emailToStudentIdIndex.set(cleanEmail, cleanId);
    addedSeed = true;
  }
  if (addedSeed) {
    persistStudentAuthStoreToDisk();
  }
}

loadPersistedStudentAuthStore();

function hashPasswordPbkdf2(plainPassword: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .pbkdf2Sync(plainPassword, `${salt}:${SERVER_HMAC_PEPPER}`, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, PBKDF2_DIGEST)
    .toString('hex');
  return { hash: derived, salt };
}

function verifyPasswordPbkdf2(plainPassword: string, storedHash: string | null, storedSalt: string | null): boolean {
  if (!storedHash || !storedSalt) return false;
  const computed = hashPasswordPbkdf2(plainPassword, storedSalt).hash;
  const bufA = Buffer.from(computed, 'hex');
  const bufB = Buffer.from(storedHash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashTokenHmac(rawSecret: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const normalized = String(rawSecret || '').trim().toUpperCase();
  const hash = crypto
    .createHmac('sha256', `${SERVER_HMAC_PEPPER}:${salt}`)
    .update(normalized)
    .digest('hex');
  return { hash, salt };
}

function verifyTokenHmac(rawSecret: string, storedHash: string | null, storedSalt: string | null): boolean {
  if (!storedHash || !storedSalt) return false;
  const computed = hashTokenHmac(rawSecret, storedSalt).hash;
  const bufA = Buffer.from(computed, 'hex');
  const bufB = Buffer.from(storedHash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function computeGlobalOtpReplayKey(studentId: string, rawOtp: string): string {
  return crypto
    .createHmac('sha256', SERVER_HMAC_PEPPER)
    .update(`${normalizeStudentId(studentId)}:${String(rawOtp || '').trim().toUpperCase()}`)
    .digest('hex');
}

export function validateStudentPasswordPolicy(password: string): { valid: boolean; error?: string } {
  const raw = String(password || '');
  if (raw.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (raw.length > 128) {
    return { valid: false, error: 'Password must not exceed 128 characters.' };
  }
  if (!/[A-Za-z]/.test(raw) || !/[0-9]/.test(raw)) {
    return {
      valid: false,
      error: 'Password must contain at least one letter and one number for institutional security.',
    };
  }
  return { valid: true };
}

export function getProviderDeliveryConfigStatus(channel: OtpChannel): {
  providerConfigured: boolean;
  providerName: string;
  missingEnvVars: string[];
  setupNotice: string;
} {
  if (channel === 'sms') {
    const missing: string[] = [];
    if (!process.env.TWILIO_ACCOUNT_SID) missing.push('TWILIO_ACCOUNT_SID');
    if (!process.env.TWILIO_AUTH_TOKEN) missing.push('TWILIO_AUTH_TOKEN');
    if (!process.env.TWILIO_FROM_NUMBER) missing.push('TWILIO_FROM_NUMBER');
    const configured = missing.length === 0;
    return {
      providerConfigured: configured,
      providerName: configured ? 'Twilio SMS Gateway' : 'SMS Gateway (Unconfigured in .env)',
      missingEnvVars: missing,
      setupNotice: configured
        ? 'SMS OTP dispatched via configured Twilio SMS Gateway.'
        : `External SMS provider credentials (${missing.join(', ')}) are not configured in .env. Using authoritative server-side cryptographic OTP verification with local dispatch preview.`,
    };
  }

  const missing: string[] = [];
  if (!process.env.SMTP_HOST) missing.push('SMTP_HOST');
  if (!process.env.SMTP_PORT) missing.push('SMTP_PORT');
  if (!process.env.SMTP_USER) missing.push('SMTP_USER');
  if (!process.env.SMTP_PASS) missing.push('SMTP_PASS');
  const configured = missing.length === 0;
  return {
    providerConfigured: configured,
    providerName: configured ? `SMTP Relay (${process.env.SMTP_HOST})` : 'SMTP Email Relay (Unconfigured in .env)',
    missingEnvVars: missing,
    setupNotice: configured
      ? 'Email OTP dispatched via configured institutional SMTP relay.'
      : `External SMTP email credentials (${missing.join(', ')}) are not configured in .env. Using authoritative server-side cryptographic OTP verification with local dispatch preview.`,
  };
}

function recordAuthAudit(
  eventType: StudentAuthAuditEntry['eventType'],
  studentId: string,
  actorId: string,
  actorRole: string,
  ipAddress: string,
  status: StudentAuthAuditEntry['status'],
  details: string
): StudentAuthAuditEntry {
  const entry: StudentAuthAuditEntry = {
    id: `saud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: nowIso(),
    eventType,
    studentId: normalizeStudentId(studentId) || 'UNKNOWN',
    actorId: actorId || 'SYSTEM',
    actorRole: actorRole || 'student',
    ipAddress: ipAddress || '127.0.0.1',
    status,
    details,
  };
  studentAuthAuditLogs.unshift(entry);
  if (studentAuthAuditLogs.length > 500) {
    studentAuthAuditLogs.length = 500;
  }
  persistStudentAuthStoreToDisk();
  return entry;
}

export function sanitizeStudentAuthRecord(record: ServerStudentAuthRecord) {
  const isCurrentlyLocked = Boolean(record.lockedUntil && Date.now() < record.lockedUntil);
  return {
    student_id: record.studentId,
    student_doc_id: record.studentDocId,
    student_name: record.studentName,
    email: record.email,
    phone: record.phone,
    department: record.department,
    course: record.course,
    semester: record.semester,
    organization_id: record.organizationId,
    auth_uid: record.authUid,
    role: record.role,
    provisioning_status: record.provisioningStatus,
    login_status: isCurrentlyLocked ? 'locked' : record.loginStatus,
    raw_login_status: record.loginStatus,
    activation_method: record.activationMethod,
    must_change_password: record.mustChangePassword,
    has_password_configured: Boolean(record.passwordHash && record.passwordSalt),
    has_pending_activation_token: Boolean(record.activationTokenHash && !record.activationTokenConsumedAt),
    failed_attempts: record.failedAttempts,
    locked_until: isCurrentlyLocked && record.lockedUntil ? new Date(record.lockedUntil).toISOString() : null,
    activated_at: record.activatedAt || undefined,
    last_login_at: record.lastLoginAt || undefined,
    last_password_reset_at: record.lastPasswordResetAt || undefined,
    created_by: record.createdBy,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
  };
}

export function findStudentAuthRecord(identifier: string): ServerStudentAuthRecord | undefined {
  const clean = String(identifier || '').trim();
  if (!clean) return undefined;
  const byId = studentAuthStore.get(normalizeStudentId(clean));
  if (byId) return byId;
  const mappedId = emailToStudentIdIndex.get(normalizeEmail(clean));
  if (mappedId) return studentAuthStore.get(mappedId);
  return undefined;
}

/**
 * Provisions a single or batch student account on the backend.
 * Enforces unique Student ID and email, generates salted activation token hash,
 * and sets bulk-uploaded accounts to 'pending_activation'.
 */
export function provisionStudentAuthAccount(params: {
  studentId: string;
  studentDocId?: string;
  studentName: string;
  email: string;
  phone?: string;
  department?: string;
  course?: string;
  semester?: string;
  organizationId: string;
  activationMethod: 'email_reset_link' | 'one_time_token' | 'temp_credential_handoff';
  isBulkUpload?: boolean;
  mode?: 'create_only' | 'update_existing' | 'dry_run';
  initialPassword?: string;
  actorId: string;
  actorRole: string;
  ipAddress?: string;
}): {
  success: boolean;
  httpStatus: number;
  error?: string;
  errorCode?: string;
  record?: ReturnType<typeof sanitizeStudentAuthRecord>;
  ephemeralActivationCode?: string;
  activationLink?: string;
} {
  const cleanId = normalizeStudentId(params.studentId);
  const cleanEmail = normalizeEmail(params.email);

  if (!cleanId) {
    return {
      success: false,
      httpStatus: 400,
      errorCode: 'MISSING_STUDENT_ID',
      error: 'A unique official Student ID is required to provision a student account.',
    };
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      success: false,
      httpStatus: 400,
      errorCode: 'INVALID_EMAIL',
      error: `A valid institutional email address is required for Student ID ${cleanId}.`,
    };
  }

  const existingById = studentAuthStore.get(cleanId);
  const existingIdByEmail = emailToStudentIdIndex.get(cleanEmail);
  const mode = params.mode || 'create_only';

  if (existingById && mode === 'create_only') {
    return {
      success: false,
      httpStatus: 409,
      errorCode: 'DUPLICATE_STUDENT_ID',
      error: `Duplicate Student ID rejected: ${cleanId} is already registered to ${existingById.studentName} (${existingById.email}).`,
    };
  }

  if (existingIdByEmail && existingIdByEmail !== cleanId && mode === 'create_only') {
    return {
      success: false,
      httpStatus: 409,
      errorCode: 'DUPLICATE_STUDENT_EMAIL',
      error: `Duplicate email rejected: ${cleanEmail} is already assigned to Student ID ${existingIdByEmail}.`,
    };
  }

  const deterministicSuffix = crypto
    .createHash('sha256')
    .update(`${params.organizationId}:${cleanId}:${cleanEmail}`)
    .digest('hex')
    .slice(0, 12);
  const authUid = existingById?.authUid || `uid-stu-${deterministicSuffix}`;

  if (mode === 'dry_run') {
    return {
      success: true,
      httpStatus: 200,
      record: {
        student_id: cleanId,
        student_doc_id: params.studentDocId || `stu-dryrun-${cleanId}`,
        student_name: params.studentName || cleanId,
        email: cleanEmail,
        phone: params.phone || '+91 98100 00000',
        department: params.department || 'School of Computing',
        course: params.course || 'B.S. in Computer Science & Artificial Intelligence',
        semester: params.semester || 'Semester 1 (Freshman)',
        organization_id: params.organizationId,
        auth_uid: authUid,
        role: 'student',
        provisioning_status: 'pending',
        login_status: 'pending_activation',
        raw_login_status: 'pending_activation',
        activation_method: params.activationMethod,
        must_change_password: true,
        has_password_configured: false,
        has_pending_activation_token: true,
        failed_attempts: 0,
        locked_until: null,
        activated_at: undefined,
        last_login_at: undefined,
        last_password_reset_at: undefined,
        created_by: params.actorId,
        created_at: nowIso(),
        updated_at: nowIso(),
      },
    };
  }

  // Update existing profile metadata without overwriting active credentials
  if (existingById && mode === 'update_existing') {
    if (existingById.email !== cleanEmail) {
      emailToStudentIdIndex.delete(existingById.email);
      emailToStudentIdIndex.set(cleanEmail, cleanId);
    }
    existingById.studentName = params.studentName || existingById.studentName;
    existingById.email = cleanEmail;
    existingById.phone = params.phone || existingById.phone;
    existingById.department = params.department || existingById.department;
    existingById.course = params.course || existingById.course;
    existingById.semester = params.semester || existingById.semester;
    existingById.updatedAt = nowIso();
    studentAuthStore.set(cleanId, existingById);
    return {
      success: true,
      httpStatus: 200,
      record: sanitizeStudentAuthRecord(existingById),
    };
  }

  // Generate a unique, cryptographically secure Activation Code (`ACT-...`)
  const rawActivationCode = `ACT-${crypto.randomBytes(6).toString('base64url').toUpperCase().replace(/[^A-Z0-9]/g, 'X').slice(0, 8)}`;
  const hashedActivation = hashTokenHmac(rawActivationCode);

  let passwordHash: string | null = null;
  let passwordSalt: string | null = null;
  let loginStatus: StudentAccountStatus = 'pending_activation';
  let mustChangePassword = true;
  let activatedAt: string | null = null;

  // Bulk uploads ALWAYS start in 'pending_activation'. Single creation only starts 'active' if an explicit initialPassword was set and not pending activation.
  if (!params.isBulkUpload && params.initialPassword) {
    const policy = validateStudentPasswordPolicy(params.initialPassword);
    if (!policy.valid) {
      return {
        success: false,
        httpStatus: 400,
        errorCode: 'WEAK_PASSWORD',
        error: policy.error,
      };
    }
    const hashedPw = hashPasswordPbkdf2(params.initialPassword);
    passwordHash = hashedPw.hash;
    passwordSalt = hashedPw.salt;
    loginStatus = 'active';
    mustChangePassword = false;
    activatedAt = nowIso();
  }

  const now = nowIso();
  const newRecord: ServerStudentAuthRecord = {
    studentId: cleanId,
    studentDocId: params.studentDocId || `stu-${Date.now()}`,
    studentName: params.studentName.trim() || cleanId,
    email: cleanEmail,
    phone: (params.phone || '+91 98100 00000').trim(),
    department: params.department || 'School of Computing',
    course: params.course || 'B.S. in Computer Science & Artificial Intelligence',
    semester: params.semester || 'Semester 1 (Freshman)',
    organizationId: params.organizationId || 'ORG-DU-SHIVAJI',
    authUid,
    role: 'student',
    provisioningStatus: 'active',
    loginStatus,
    activationMethod: params.activationMethod || 'one_time_token',
    mustChangePassword,
    passwordHash,
    passwordSalt,
    activationTokenHash: hashedActivation.hash,
    activationTokenSalt: hashedActivation.salt,
    activationTokenExpiresAt: Date.now() + ACTIVATION_TOKEN_VALIDITY_MS,
    activationTokenConsumedAt: null,
    failedAttempts: 0,
    lockedUntil: null,
    activatedAt,
    lastLoginAt: null,
    lastPasswordResetAt: null,
    createdBy: params.actorId || 'ADMIN',
    createdAt: now,
    updatedAt: now,
  };

  studentAuthStore.set(cleanId, newRecord);
  emailToStudentIdIndex.set(cleanEmail, cleanId);

  const activationLink = `/?student_activate=1&student_id=${encodeURIComponent(cleanId)}&email=${encodeURIComponent(cleanEmail)}&code=${encodeURIComponent(rawActivationCode)}`;

  recordAuthAudit(
    'STUDENT_ACCOUNT_PROVISIONED',
    cleanId,
    params.actorId,
    params.actorRole,
    params.ipAddress || '127.0.0.1',
    'success',
    `Provisioned student account ${cleanId} (${cleanEmail}) with status '${loginStatus}' [${params.activationMethod}].`
  );

  return {
    success: true,
    httpStatus: 201,
    record: sanitizeStudentAuthRecord(newRecord),
    ephemeralActivationCode: rawActivationCode,
    activationLink,
  };
}

/**
 * Syncs existing genuine student accounts from the client/Firestore state into the backend store
 * if the server restarted, without overwriting already-stored password hashes.
 */
export function syncStudentAccountsToBackendStore(
  accounts: Array<{
    student_id: string;
    student_doc_id?: string;
    student_name: string;
    email: string;
    phone?: string;
    department?: string;
    course?: string;
    semester?: string;
    organization_id?: string;
    auth_uid?: string;
    login_status?: string;
    activation_method?: 'email_reset_link' | 'one_time_token' | 'temp_credential_handoff';
    must_change_password?: boolean;
    created_by?: string;
    created_at?: string;
  }>
): number {
  let syncedCount = 0;
  for (const acc of accounts) {
    const cleanId = normalizeStudentId(acc.student_id);
    const cleanEmail = normalizeEmail(acc.email);
    if (!cleanId || !cleanEmail) continue;
    const existing = studentAuthStore.get(cleanId);
    if (!existing) {
      const rawActivationCode = `ACT-${crypto.randomBytes(6).toString('base64url').toUpperCase().replace(/[^A-Z0-9]/g, 'X').slice(0, 8)}`;
      const hashedActivation = hashTokenHmac(rawActivationCode);
      const now = nowIso();
      const rec: ServerStudentAuthRecord = {
        studentId: cleanId,
        studentDocId: acc.student_doc_id || `stu-${cleanId}`,
        studentName: acc.student_name || cleanId,
        email: cleanEmail,
        phone: acc.phone || '+91 98100 00000',
        department: acc.department || 'School of Computing',
        course: acc.course || 'B.S. in Computer Science & Artificial Intelligence',
        semester: acc.semester || 'Semester 1 (Freshman)',
        organizationId: acc.organization_id || 'ORG-DU-SHIVAJI',
        authUid: acc.auth_uid || `uid-stu-${cleanId.toLowerCase()}`,
        role: 'student',
        provisioningStatus: 'active',
        // Genuine accounts without a configured password hash must be activated first
        loginStatus: acc.login_status === 'suspended' ? 'suspended' : 'pending_activation',
        activationMethod: acc.activation_method || 'one_time_token',
        mustChangePassword: acc.must_change_password ?? true,
        passwordHash: null,
        passwordSalt: null,
        activationTokenHash: hashedActivation.hash,
        activationTokenSalt: hashedActivation.salt,
        activationTokenExpiresAt: Date.now() + ACTIVATION_TOKEN_VALIDITY_MS,
        activationTokenConsumedAt: null,
        failedAttempts: 0,
        lockedUntil: null,
        activatedAt: null,
        lastLoginAt: null,
        lastPasswordResetAt: null,
        createdBy: acc.created_by || 'SYSTEM_SYNC',
        createdAt: acc.created_at || now,
        updatedAt: now,
      };
      studentAuthStore.set(cleanId, rec);
      emailToStudentIdIndex.set(cleanEmail, cleanId);
      syncedCount += 1;
    } else if (acc.phone && existing.phone === '+91 98100 00000') {
      existing.phone = acc.phone;
      syncedCount += 1;
    }
  }
  if (syncedCount > 0) {
    persistStudentAuthStoreToDisk();
  }
  return syncedCount;
}

/**
 * Generates a unique, cryptographically secure 6-digit One-Time Token (OTP)
 * with 5-minute expiry, 60-second resend cooldown, and rate limiting.
 */
export function requestStudentOtpChallenge(params: {
  studentId: string;
  contactIdentifier?: string; // registered email or phone
  channel: OtpChannel;
  purpose: OtpPurpose;
  ipAddress?: string;
  bypassCooldownForTests?: boolean;
  customExpirySecondsForTests?: number;
}): {
  success: boolean;
  httpStatus: number;
  error?: string;
  errorCode?: string;
  retryAfterSeconds?: number;
  challengeId?: string;
  studentId?: string;
  maskedDestination?: string;
  channel?: OtpChannel;
  purpose?: OtpPurpose;
  expiresInSeconds?: number;
  resendCooldownSeconds?: number;
  providerStatus?: ReturnType<typeof getProviderDeliveryConfigStatus>;
  dispatchPreview?: {
    otpCode: string;
    activationCode?: string;
    activationLink?: string;
    expiresAtIso: string;
  };
} {
  const record = findStudentAuthRecord(params.studentId);
  if (!record) {
    return {
      success: false,
      httpStatus: 404,
      errorCode: 'INVALID_STUDENT_ID',
      error: 'No official student account found for the provided Student ID or email.',
    };
  }

  if (record.loginStatus === 'suspended') {
    return {
      success: false,
      httpStatus: 403,
      errorCode: 'ACCOUNT_SUSPENDED',
      error: 'This student account is suspended by University Administration. OTP generation is blocked.',
    };
  }

  if (params.purpose === 'activation' && record.loginStatus === 'active' && record.passwordHash) {
    return {
      success: false,
      httpStatus: 409,
      errorCode: 'ACCOUNT_ALREADY_ACTIVE',
      error: 'This student account is already Active. Please sign in with your Student ID and password, or use Forgot Password.',
    };
  }

  if (params.purpose === 'login_otp' && record.loginStatus === 'pending_activation') {
    return {
      success: false,
      httpStatus: 403,
      errorCode: 'ACCOUNT_PENDING_ACTIVATION',
      error: 'Account is Pending Activation. Please complete First-Time Account Activation to set your password before using OTP Sign-In.',
    };
  }

  // Verify contactIdentifier matches the student's registered email or mobile number when provided
  if (params.contactIdentifier && params.contactIdentifier.trim()) {
    const cleanContact = params.contactIdentifier.trim();
    const matchesEmail = normalizeEmail(cleanContact) === record.email;
    const matchesPhone = phonesMatch(record.phone, cleanContact);
    if (!matchesEmail && !matchesPhone) {
      recordAuthAudit(
        'STUDENT_OTP_FAILED',
        record.studentId,
        record.studentId,
        'student',
        params.ipAddress || '127.0.0.1',
        'failure',
        `Contact verification mismatch during ${params.purpose} OTP request.`
      );
      return {
        success: false,
        httpStatus: 403,
        errorCode: 'CONTACT_VERIFICATION_MISMATCH',
        error: 'The provided email address or mobile number does not match the official registration records for this Student ID.',
      };
    }
  }

  const nowMs = Date.now();
  const rateKey = `${record.studentId}:${params.purpose}`;
  const windowEntry = otpGenerationWindows.get(rateKey);

  if (windowEntry) {
    if (nowMs - windowEntry.windowStartMs > OTP_REQUEST_WINDOW_MS) {
      otpGenerationWindows.set(rateKey, { count: 0, windowStartMs: nowMs, lastRequestMs: 0 });
    } else {
      // Check 60-second resend cooldown
      const elapsedSeconds = Math.floor((nowMs - windowEntry.lastRequestMs) / 1000);
      if (!params.bypassCooldownForTests && windowEntry.lastRequestMs > 0 && elapsedSeconds < OTP_RESEND_COOLDOWN_SECONDS) {
        const retryAfter = OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds;
        return {
          success: false,
          httpStatus: 429,
          errorCode: 'OTP_COOLDOWN_ACTIVE',
          retryAfterSeconds: retryAfter,
          error: `Please wait ${retryAfter} second(s) before requesting another One-Time Token (OTP).`,
        };
      }

      // Check 15-minute window generation limit
      if (windowEntry.count >= MAX_OTP_REQUESTS_PER_WINDOW) {
        const windowRetry = Math.ceil((OTP_REQUEST_WINDOW_MS - (nowMs - windowEntry.windowStartMs)) / 1000);
        return {
          success: false,
          httpStatus: 429,
          errorCode: 'OTP_RATE_LIMIT_EXCEEDED',
          retryAfterSeconds: windowRetry,
          error: `Maximum OTP requests (${MAX_OTP_REQUESTS_PER_WINDOW} per 15 minutes) exceeded for Student ID ${record.studentId}. Please try again in ${Math.ceil(windowRetry / 60)} minute(s).`,
        };
      }
    }
  }

  // Generate cryptographically secure 6-digit OTP
  let rawOtp = crypto.randomInt(100000, 1000000).toString();
  // Ensure never colliding with a previously consumed OTP for this student
  while (consumedOtpDigests.has(computeGlobalOtpReplayKey(record.studentId, rawOtp))) {
    rawOtp = crypto.randomInt(100000, 1000000).toString();
  }

  const hashedOtp = hashTokenHmac(rawOtp);
  const expirySeconds =
    typeof params.customExpirySecondsForTests === 'number'
      ? params.customExpirySecondsForTests
      : OTP_EXPIRY_SECONDS;
  const expiresAtMs = nowMs + expirySeconds * 1000;
  const challengeId = `otp-ch-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

  const challenge: ServerOtpChallenge = {
    challengeId,
    studentId: record.studentId,
    email: record.email,
    phone: record.phone,
    channel: params.channel || 'email',
    purpose: params.purpose,
    otpHash: hashedOtp.hash,
    otpSalt: hashedOtp.salt,
    createdAtMs: nowMs,
    expiresAtMs,
    resendAvailableAtMs: nowMs + OTP_RESEND_COOLDOWN_SECONDS * 1000,
    maxAttempts: MAX_OTP_VERIFY_ATTEMPTS,
    attemptsUsed: 0,
    consumedAtMs: null,
    invalidatedReason: null,
  };

  otpChallengesByStudentKey.set(rateKey, challenge);

  const currentWindow = otpGenerationWindows.get(rateKey) || {
    count: 0,
    windowStartMs: nowMs,
    lastRequestMs: 0,
  };
  currentWindow.count += 1;
  currentWindow.lastRequestMs = nowMs;
  otpGenerationWindows.set(rateKey, currentWindow);

  // Also refresh one-time activation code if purpose is activation
  let rawActivationCode: string | undefined;
  let activationLink: string | undefined;
  if (params.purpose === 'activation') {
    rawActivationCode = `ACT-${crypto.randomBytes(6).toString('base64url').toUpperCase().replace(/[^A-Z0-9]/g, 'X').slice(0, 8)}`;
    const hashedAct = hashTokenHmac(rawActivationCode);
    record.activationTokenHash = hashedAct.hash;
    record.activationTokenSalt = hashedAct.salt;
    record.activationTokenExpiresAt = nowMs + ACTIVATION_TOKEN_VALIDITY_MS;
    record.activationTokenConsumedAt = null;
    record.updatedAt = nowIso();
    activationLink = `/?student_activate=1&student_id=${encodeURIComponent(record.studentId)}&email=${encodeURIComponent(record.email)}&code=${encodeURIComponent(rawActivationCode)}`;
  }

  const providerStatus = getProviderDeliveryConfigStatus(params.channel || 'email');
  const maskedEmail = record.email.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => `${a}${'*'.repeat(Math.min(5, b.length))}${c}`);
  const maskedPhone = record.phone.replace(/.(?=.{4})/g, '*');

  recordAuthAudit(
    'STUDENT_OTP_GENERATED',
    record.studentId,
    record.studentId,
    'student',
    params.ipAddress || '127.0.0.1',
    'success',
    `Generated 6-digit OTP challenge (${challengeId}) for ${params.purpose} via ${params.channel} [expires in ${expirySeconds}s].`
  );

  return {
    success: true,
    httpStatus: 200,
    challengeId,
    studentId: record.studentId,
    maskedDestination: params.channel === 'sms' ? maskedPhone : maskedEmail,
    channel: params.channel || 'email',
    purpose: params.purpose,
    expiresInSeconds: expirySeconds,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    providerStatus,
    dispatchPreview: {
      otpCode: rawOtp,
      activationCode: rawActivationCode,
      activationLink,
      expiresAtIso: new Date(expiresAtMs).toISOString(),
    },
  };
}

/**
 * Verifies a 6-digit OTP or One-Time Activation Code (`ACT-...`).
 * Enforces 5-minute expiry, max 5 incorrect attempts, and immediate single-use invalidation.
 */
export function verifyStudentOtpChallenge(params: {
  studentId: string;
  otpOrCode: string;
  purpose: OtpPurpose;
  ipAddress?: string;
}): {
  success: boolean;
  httpStatus: number;
  error?: string;
  errorCode?: string;
  remainingAttempts?: number;
  verificationGrantToken?: string;
  studentId?: string;
  purpose?: OtpPurpose;
} {
  const record = findStudentAuthRecord(params.studentId);
  if (!record) {
    return {
      success: false,
      httpStatus: 404,
      errorCode: 'INVALID_STUDENT_ID',
      error: 'No official student account found for the provided Student ID.',
    };
  }

  const cleanToken = String(params.otpOrCode || '').trim().toUpperCase();
  if (!cleanToken) {
    return {
      success: false,
      httpStatus: 400,
      errorCode: 'MISSING_OTP',
      error: 'Please enter the 6-digit One-Time Token (OTP) or Activation Code.',
    };
  }

  // Check if this exact OTP/token was already used previously (replay protection)
  const replayKey = computeGlobalOtpReplayKey(record.studentId, cleanToken);
  const previousUse = consumedOtpDigests.get(replayKey);
  if (previousUse) {
    recordAuthAudit(
      'STUDENT_OTP_FAILED',
      record.studentId,
      record.studentId,
      'student',
      params.ipAddress || '127.0.0.1',
      'blocked',
      `Blocked reused OTP replay attempt (previously consumed at ${previousUse.consumedAt}).`
    );
    return {
      success: false,
      httpStatus: 409,
      errorCode: 'OTP_ALREADY_USED',
      error: 'This One-Time Token (OTP) has already been used and is permanently invalidated. Each OTP works only once.',
    };
  }

  // Support `ACT-...` Activation Code verification when purpose === 'activation'
  if (params.purpose === 'activation' && cleanToken.startsWith('ACT-')) {
    if (record.activationTokenConsumedAt) {
      return {
        success: false,
        httpStatus: 409,
        errorCode: 'OTP_ALREADY_USED',
        error: 'This Activation Code has already been used and is permanently invalidated.',
      };
    }
    if (record.activationTokenExpiresAt && Date.now() > record.activationTokenExpiresAt) {
      return {
        success: false,
        httpStatus: 410,
        errorCode: 'OTP_EXPIRED',
        error: 'This Activation Code has expired. Please request a new OTP or Activation Code.',
      };
    }
    const isValidAct = verifyTokenHmac(cleanToken, record.activationTokenHash, record.activationTokenSalt);
    if (!isValidAct) {
      record.failedAttempts += 1;
      return {
        success: false,
        httpStatus: 401,
        errorCode: 'INVALID_OTP',
        error: 'Invalid Activation Code. Please verify your code or request a new 6-digit OTP.',
      };
    }

    // Consume activation code immediately
    record.activationTokenConsumedAt = nowIso();
    consumedOtpDigests.set(replayKey, {
      studentId: record.studentId,
      consumedAt: record.activationTokenConsumedAt,
      challengeId: 'activation-code',
    });

    const grantToken = `vgrant-${crypto.randomBytes(16).toString('hex')}`;
    verificationGrants.set(grantToken, {
      grantToken,
      challengeId: 'activation-code',
      studentId: record.studentId,
      purpose: 'activation',
      createdAtMs: Date.now(),
      expiresAtMs: Date.now() + 10 * 60 * 1000,
      consumedAtMs: null,
    });

    recordAuthAudit(
      'STUDENT_OTP_VERIFIED',
      record.studentId,
      record.studentId,
      'student',
      params.ipAddress || '127.0.0.1',
      'success',
      `Verified single-use Activation Code for ${record.studentId}.`
    );

    return {
      success: true,
      httpStatus: 200,
      verificationGrantToken: grantToken,
      studentId: record.studentId,
      purpose: 'activation',
    };
  }

  const rateKey = `${record.studentId}:${params.purpose}`;
  const challenge = otpChallengesByStudentKey.get(rateKey);

  if (!challenge) {
    return {
      success: false,
      httpStatus: 404,
      errorCode: 'NO_ACTIVE_OTP_CHALLENGE',
      error: 'No active OTP verification request found. Please request a new 6-digit OTP.',
    };
  }

  if (challenge.consumedAtMs !== null) {
    return {
      success: false,
      httpStatus: 409,
      errorCode: 'OTP_ALREADY_USED',
      error: 'This One-Time Token (OTP) has already been used and is permanently invalidated.',
    };
  }

  if (challenge.invalidatedReason) {
    return {
      success: false,
      httpStatus: 429,
      errorCode: 'OTP_LOCKED_MAX_ATTEMPTS',
      error: challenge.invalidatedReason,
    };
  }

  if (Date.now() > challenge.expiresAtMs) {
    recordAuthAudit(
      'STUDENT_OTP_FAILED',
      record.studentId,
      record.studentId,
      'student',
      params.ipAddress || '127.0.0.1',
      'failure',
      `Expired OTP verification attempt on challenge ${challenge.challengeId}.`
    );
    return {
      success: false,
      httpStatus: 410,
      errorCode: 'OTP_EXPIRED',
      error: 'This One-Time Token (OTP) has expired (5-minute validity window elapsed). Please request a new OTP.',
    };
  }

  const isMatch = verifyTokenHmac(cleanToken, challenge.otpHash, challenge.otpSalt);
  if (!isMatch) {
    challenge.attemptsUsed += 1;
    const remaining = Math.max(0, challenge.maxAttempts - challenge.attemptsUsed);
    if (remaining === 0) {
      challenge.invalidatedReason =
        'Maximum incorrect OTP attempts (5) reached. This OTP has been invalidated for security; please request a new OTP.';
    }
    recordAuthAudit(
      'STUDENT_OTP_FAILED',
      record.studentId,
      record.studentId,
      'student',
      params.ipAddress || '127.0.0.1',
       remaining === 0 ? 'blocked' : 'failure',
      `Incorrect OTP entered for ${record.studentId} (${challenge.attemptsUsed}/${challenge.maxAttempts} attempts used).`
    );
    return {
      success: false,
      httpStatus: remaining === 0 ? 429 : 401,
      errorCode: remaining === 0 ? 'OTP_LOCKED_MAX_ATTEMPTS' : 'INVALID_OTP',
      remainingAttempts: remaining,
      error:
        remaining === 0
          ? challenge.invalidatedReason!
          : `Incorrect One-Time Token (OTP). You have ${remaining} verification attempt(s) remaining.`,
    };
  }

  // Valid OTP: immediately mark consumed so it can NEVER be reused
  challenge.consumedAtMs = Date.now();
  consumedOtpDigests.set(replayKey, {
    studentId: record.studentId,
    consumedAt: nowIso(),
    challengeId: challenge.challengeId,
  });

  const grantToken = `vgrant-${crypto.randomBytes(16).toString('hex')}`;
  verificationGrants.set(grantToken, {
    grantToken,
    challengeId: challenge.challengeId,
    studentId: record.studentId,
    purpose: params.purpose,
    createdAtMs: Date.now(),
    expiresAtMs: Date.now() + 10 * 60 * 1000,
    consumedAtMs: null,
  });

  recordAuthAudit(
    'STUDENT_OTP_VERIFIED',
    record.studentId,
    record.studentId,
    'student',
    params.ipAddress || '127.0.0.1',
    'success',
    `Successfully verified single-use OTP (${challenge.challengeId}) for ${params.purpose}.`
  );

  return {
    success: true,
    httpStatus: 200,
    verificationGrantToken: grantToken,
    studentId: record.studentId,
    purpose: params.purpose,
  };
}

/**
 * Completes First-Time Student Account Activation:
 * Verifies the single-use verificationGrantToken (or OTP/Activation Code),
 * sets the student's salted PBKDF2-SHA256 password hash, and transitions
 * account status from 'pending_activation' to 'active'.
 */
export function completeStudentActivationBackend(params: {
  studentId: string;
  contactIdentifier?: string;
  verificationGrantToken?: string;
  otpOrActivationCode?: string;
  newPassword: string;
  ipAddress?: string;
}): {
  success: boolean;
  httpStatus: number;
  error?: string;
  errorCode?: string;
  record?: ReturnType<typeof sanitizeStudentAuthRecord>;
  sessionToken?: string;
} {
  const record = findStudentAuthRecord(params.studentId);
  if (!record) {
    return {
      success: false,
      httpStatus: 404,
      errorCode: 'INVALID_STUDENT_ID',
      error: 'No official student account found for the provided Student ID.',
    };
  }

  if (record.loginStatus === 'suspended') {
    return {
      success: false,
      httpStatus: 403,
      errorCode: 'ACCOUNT_SUSPENDED',
      error: 'This student account is suspended by University Administration and cannot be activated.',
    };
  }

  if (record.loginStatus === 'active' && record.passwordHash && !record.mustChangePassword) {
    return {
      success: false,
      httpStatus: 409,
      errorCode: 'ACCOUNT_ALREADY_ACTIVE',
      error: 'This student account has already been activated. Duplicate activation is blocked; please sign in with your Student ID and password.',
    };
  }

  if (params.contactIdentifier && params.contactIdentifier.trim()) {
    const cleanContact = params.contactIdentifier.trim();
    const matchesEmail = normalizeEmail(cleanContact) === record.email;
    const matchesPhone = phonesMatch(record.phone, cleanContact);
    if (!matchesEmail && !matchesPhone) {
      return {
        success: false,
        httpStatus: 403,
        errorCode: 'CONTACT_VERIFICATION_MISMATCH',
        error: 'The provided email or mobile number does not match the official registration record for this Student ID.',
      };
    }
  }

  const pwCheck = validateStudentPasswordPolicy(params.newPassword);
  if (!pwCheck.valid) {
    return {
      success: false,
      httpStatus: 400,
      errorCode: 'WEAK_PASSWORD',
      error: pwCheck.error,
    };
  }

  // Validate either verificationGrantToken or direct otpOrActivationCode
  let resolvedGrantToken = params.verificationGrantToken;
  if (!resolvedGrantToken && params.otpOrActivationCode) {
    const verifyRes = verifyStudentOtpChallenge({
      studentId: record.studentId,
      otpOrCode: params.otpOrActivationCode,
      purpose: 'activation',
      ipAddress: params.ipAddress,
    });
    if (!verifyRes.success || !verifyRes.verificationGrantToken) {
      return {
        success: false,
        httpStatus: verifyRes.httpStatus,
        errorCode: verifyRes.errorCode,
        error: verifyRes.error,
      };
    }
    resolvedGrantToken = verifyRes.verificationGrantToken;
  }

  if (!resolvedGrantToken) {
    return {
      success: false,
      httpStatus: 401,
      errorCode: 'MISSING_VERIFICATION_GRANT',
      error: 'Account activation requires OTP or Activation Code verification first.',
    };
  }

  const grant = verificationGrants.get(resolvedGrantToken);
  if (!grant || grant.studentId !== record.studentId || grant.purpose !== 'activation') {
    return {
      success: false,
      httpStatus: 401,
      errorCode: 'INVALID_VERIFICATION_GRANT',
      error: 'Invalid or mismatched activation verification token.',
    };
  }
  if (grant.consumedAtMs !== null) {
    return {
      success: false,
      httpStatus: 409,
      errorCode: 'VERIFICATION_GRANT_ALREADY_USED',
      error: 'This activation verification token has already been used.',
    };
  }
  if (Date.now() > grant.expiresAtMs) {
    return {
      success: false,
      httpStatus: 410,
      errorCode: 'VERIFICATION_GRANT_EXPIRED',
      error: 'Your activation verification session expired. Please verify a new OTP.',
    };
  }

  // Consume grant and set salted PBKDF2 password hash
  grant.consumedAtMs = Date.now();
  const hashedPw = hashPasswordPbkdf2(params.newPassword);
  const now = nowIso();

  record.passwordHash = hashedPw.hash;
  record.passwordSalt = hashedPw.salt;
  record.loginStatus = 'active';
  record.mustChangePassword = false;
  record.activationTokenHash = null;
  record.activationTokenSalt = null;
  record.activationTokenConsumedAt = now;
  record.failedAttempts = 0;
  record.lockedUntil = null;
  record.activatedAt = now;
  record.lastLoginAt = now;
  record.updatedAt = now;

  studentAuthStore.set(record.studentId, record);

  const sessionToken = `stu-sess-${crypto.randomBytes(16).toString('hex')}`;

  recordAuthAudit(
    'STUDENT_ACCOUNT_ACTIVATED',
    record.studentId,
    record.studentId,
    'student',
    params.ipAddress || '127.0.0.1',
    'success',
    `Student account ${record.studentId} (${record.email}) activated and personal password hash configured.`
  );

  return {
    success: true,
    httpStatus: 200,
    record: sanitizeStudentAuthRecord(record),
    sessionToken,
  };
}

/**
 * Authenticates a Student using Student ID (or email) + Password,
 * OR using a verified single-use OTP grant token (`login_otp`).
 * Prevents inactive (`pending_activation`) or blocked (`suspended` / `locked`) students from accessing the ERP.
 */
export function authenticateStudentCredentialsBackend(params: {
  identifier: string;
  password?: string;
  otpGrantToken?: string;
  otpCode?: string;
  ipAddress?: string;
}): {
  success: boolean;
  httpStatus: number;
  error?: string;
  errorCode?:
    | 'INVALID_STUDENT_ID'
    | 'ACCOUNT_PENDING_ACTIVATION'
    | 'ACCOUNT_SUSPENDED'
    | 'ACCOUNT_LOCKED'
    | 'INVALID_PASSWORD'
    | 'INVALID_OTP';
  remainingAttempts?: number;
  retryAfterSeconds?: number;
  record?: ReturnType<typeof sanitizeStudentAuthRecord>;
  sessionToken?: string;
} {
  const record = findStudentAuthRecord(params.identifier);
  if (!record) {
    recordAuthAudit(
      'STUDENT_LOGIN_FAILED',
      params.identifier || 'UNKNOWN',
      params.identifier || 'UNKNOWN',
      'student',
      params.ipAddress || '127.0.0.1',
      'failure',
      `Login rejected: Student ID or email '${params.identifier}' not found.`
    );
    return {
      success: false,
      httpStatus: 404,
      errorCode: 'INVALID_STUDENT_ID',
      error: 'Invalid Student ID or email. No official student account matches this identifier.',
    };
  }

  // 1. Check brute-force lockout
  if (record.lockedUntil && Date.now() < record.lockedUntil) {
    const retryAfterSeconds = Math.ceil((record.lockedUntil - Date.now()) / 1000);
    recordAuthAudit(
      'STUDENT_LOGIN_FAILED',
      record.studentId,
      record.studentId,
      'student',
      params.ipAddress || '127.0.0.1',
      'blocked',
      `Login blocked: Account ${record.studentId} is temporarily locked (${retryAfterSeconds}s remaining).`
    );
    return {
      success: false,
      httpStatus: 429,
      errorCode: 'ACCOUNT_LOCKED',
      retryAfterSeconds,
      error: `Account temporarily locked due to multiple failed authentication attempts. Please try again in ${Math.ceil(retryAfterSeconds / 60)} minute(s) or reset your password via OTP.`,
    };
  }

  // Clear expired lockout if elapsed
  if (record.lockedUntil && Date.now() >= record.lockedUntil) {
    record.lockedUntil = null;
    record.failedAttempts = 0;
  }

  // 2. Check Suspended / Blocked status
  if (record.loginStatus === 'suspended') {
    recordAuthAudit(
      'STUDENT_LOGIN_FAILED',
      record.studentId,
      record.studentId,
      'student',
      params.ipAddress || '127.0.0.1',
      'blocked',
      `Login blocked: Account ${record.studentId} is suspended.`
    );
    return {
      success: false,
      httpStatus: 403,
      errorCode: 'ACCOUNT_SUSPENDED',
      error: 'Access Denied: Your student account has been suspended/blocked by University Administration. Please contact the Office of the Registrar.',
    };
  }

  // 3. Check Pending Activation status (Inactive students MUST NOT access the ERP)
  if (record.loginStatus === 'pending_activation' || !record.passwordHash || record.mustChangePassword) {
    recordAuthAudit(
      'STUDENT_LOGIN_FAILED',
      record.studentId,
      record.studentId,
      'student',
      params.ipAddress || '127.0.0.1',
      'blocked',
      `Login blocked: Account ${record.studentId} is Pending Activation.`
    );
    return {
      success: false,
      httpStatus: 403,
      errorCode: 'ACCOUNT_PENDING_ACTIVATION',
      error: 'Account Pending Activation: Your student account has not been activated yet. Please switch to the "Activate Account" tab to verify your registered email/mobile via OTP and set your password.',
    };
  }

  // 4. Authenticate via OTP Grant Token or OTP Code if requested
  if (params.otpGrantToken || params.otpCode) {
    let grantToken = params.otpGrantToken;
    if (!grantToken && params.otpCode) {
      const otpVerify = verifyStudentOtpChallenge({
        studentId: record.studentId,
        otpOrCode: params.otpCode,
        purpose: 'login_otp',
        ipAddress: params.ipAddress,
      });
      if (!otpVerify.success || !otpVerify.verificationGrantToken) {
        return {
          success: false,
          httpStatus: otpVerify.httpStatus,
          errorCode: 'INVALID_OTP',
          error: otpVerify.error || 'Invalid or expired One-Time Token (OTP).',
        };
      }
      grantToken = otpVerify.verificationGrantToken;
    }

    const grant = grantToken ? verificationGrants.get(grantToken) : undefined;
    if (!grant || grant.studentId !== record.studentId || grant.purpose !== 'login_otp' || grant.consumedAtMs !== null || Date.now() > grant.expiresAtMs) {
      return {
        success: false,
        httpStatus: 401,
        errorCode: 'INVALID_OTP',
        error: 'Invalid, expired, or already-used OTP login verification grant.',
      };
    }

    grant.consumedAtMs = Date.now();
    record.failedAttempts = 0;
    record.lockedUntil = null;
    record.lastLoginAt = nowIso();
    record.updatedAt = record.lastLoginAt;

    const sessionToken = `stu-sess-${crypto.randomBytes(16).toString('hex')}`;
    recordAuthAudit(
      'STUDENT_LOGIN_SUCCESS',
      record.studentId,
      record.studentId,
      'student',
      params.ipAddress || '127.0.0.1',
      'success',
      `Student ${record.studentId} authenticated via single-use OTP login.`
    );

    return {
      success: true,
      httpStatus: 200,
      record: sanitizeStudentAuthRecord(record),
      sessionToken,
    };
  }

  // 5. Authenticate via Student ID + Password
  const plainPassword = String(params.password || '');
  if (!plainPassword) {
    return {
      success: false,
      httpStatus: 400,
      errorCode: 'INVALID_PASSWORD',
      error: 'Please enter your student account password.',
    };
  }

  const isPasswordValid = verifyPasswordPbkdf2(plainPassword, record.passwordHash, record.passwordSalt);
  if (!isPasswordValid) {
    record.failedAttempts += 1;
    const remaining = Math.max(0, MAX_LOGIN_FAILED_ATTEMPTS - record.failedAttempts);
    if (remaining === 0) {
      record.lockedUntil = Date.now() + LOGIN_LOCKOUT_DURATION_MS;
    }
    record.updatedAt = nowIso();

    recordAuthAudit(
      'STUDENT_LOGIN_FAILED',
      record.studentId,
      record.studentId,
      'student',
      params.ipAddress || '127.0.0.1',
      remaining === 0 ? 'blocked' : 'failure',
      `Invalid password for ${record.studentId} (${record.failedAttempts}/${MAX_LOGIN_FAILED_ATTEMPTS} failed attempts).`
    );

    return {
      success: false,
      httpStatus: remaining === 0 ? 429 : 401,
      errorCode: remaining === 0 ? 'ACCOUNT_LOCKED' : 'INVALID_PASSWORD',
      remainingAttempts: remaining,
      error:
        remaining === 0
          ? 'Maximum failed login attempts (5) reached. Your account has been temporarily locked for 15 minutes. Use Forgot Password to recover access.'
          : `Incorrect password for Student ID ${record.studentId}. ${remaining} attempt(s) remaining before temporary lockout.`,
    };
  }

  // Password valid
  record.failedAttempts = 0;
  record.lockedUntil = null;
  record.lastLoginAt = nowIso();
  record.updatedAt = record.lastLoginAt;

  const sessionToken = `stu-sess-${crypto.randomBytes(16).toString('hex')}`;

  recordAuthAudit(
    'STUDENT_LOGIN_SUCCESS',
    record.studentId,
    record.studentId,
    'student',
    params.ipAddress || '127.0.0.1',
    'success',
    `Student ${record.studentId} (${record.email}) signed in with Student ID and password.`
  );

  return {
    success: true,
    httpStatus: 200,
    record: sanitizeStudentAuthRecord(record),
    sessionToken,
  };
}

/**
 * Forgot Password / Secure Password Reset using verified single-use OTP.
 */
export function resetStudentPasswordBackend(params: {
  studentId: string;
  contactIdentifier?: string;
  verificationGrantToken?: string;
  otpCode?: string;
  newPassword: string;
  ipAddress?: string;
}): {
  success: boolean;
  httpStatus: number;
  error?: string;
  errorCode?: string;
  record?: ReturnType<typeof sanitizeStudentAuthRecord>;
} {
  const record = findStudentAuthRecord(params.studentId);
  if (!record) {
    return {
      success: false,
      httpStatus: 404,
      errorCode: 'INVALID_STUDENT_ID',
      error: 'No official student account found for the provided Student ID or email.',
    };
  }

  if (record.loginStatus === 'suspended') {
    return {
      success: false,
      httpStatus: 403,
      errorCode: 'ACCOUNT_SUSPENDED',
      error: 'This student account is suspended by University Administration. Password reset is blocked.',
    };
  }

  const pwCheck = validateStudentPasswordPolicy(params.newPassword);
  if (!pwCheck.valid) {
    return {
      success: false,
      httpStatus: 400,
      errorCode: 'WEAK_PASSWORD',
      error: pwCheck.error,
    };
  }

  let grantToken = params.verificationGrantToken;
  if (!grantToken && params.otpCode) {
    const verifyRes = verifyStudentOtpChallenge({
      studentId: record.studentId,
      otpOrCode: params.otpCode,
      purpose: 'password_reset',
      ipAddress: params.ipAddress,
    });
    if (!verifyRes.success || !verifyRes.verificationGrantToken) {
      return {
        success: false,
        httpStatus: verifyRes.httpStatus,
        errorCode: verifyRes.errorCode,
        error: verifyRes.error,
      };
    }
    grantToken = verifyRes.verificationGrantToken;
  }

  if (!grantToken) {
    return {
      success: false,
      httpStatus: 401,
      errorCode: 'MISSING_VERIFICATION_GRANT',
      error: 'Password reset requires verifying a 6-digit One-Time Token (OTP) first.',
    };
  }

  const grant = verificationGrants.get(grantToken);
  if (!grant || grant.studentId !== record.studentId || grant.purpose !== 'password_reset') {
    return {
      success: false,
      httpStatus: 401,
      errorCode: 'INVALID_VERIFICATION_GRANT',
      error: 'Invalid password reset verification grant.',
    };
  }
  if (grant.consumedAtMs !== null) {
    return {
      success: false,
      httpStatus: 409,
      errorCode: 'VERIFICATION_GRANT_ALREADY_USED',
      error: 'This password reset verification token has already been used.',
    };
  }
  if (Date.now() > grant.expiresAtMs) {
    return {
      success: false,
      httpStatus: 410,
      errorCode: 'VERIFICATION_GRANT_EXPIRED',
      error: 'Password reset verification session expired. Please request a new OTP.',
    };
  }

  grant.consumedAtMs = Date.now();
  const hashedPw = hashPasswordPbkdf2(params.newPassword);
  const now = nowIso();

  record.passwordHash = hashedPw.hash;
  record.passwordSalt = hashedPw.salt;
  record.loginStatus = 'active';
  record.mustChangePassword = false;
  record.failedAttempts = 0;
  record.lockedUntil = null;
  if (!record.activatedAt) {
    record.activatedAt = now;
  }
  record.lastPasswordResetAt = now;
  record.updatedAt = now;

  recordAuthAudit(
    'STUDENT_PASSWORD_RESET',
    record.studentId,
    record.studentId,
    'student',
    params.ipAddress || '127.0.0.1',
    'success',
    `Password reset completed via verified OTP for Student ID ${record.studentId}.`
  );

  return {
    success: true,
    httpStatus: 200,
    record: sanitizeStudentAuthRecord(record),
  };
}

/**
 * Self-service password change for an authenticated student.
 * Verifies current password hash before saving the new salted PBKDF2 password hash.
 */
export function changeStudentPasswordBackend(params: {
  studentId: string;
  currentPassword: string;
  newPassword: string;
  ipAddress?: string;
}): {
  success: boolean;
  httpStatus: number;
  error?: string;
  errorCode?: string;
  record?: ReturnType<typeof sanitizeStudentAuthRecord>;
} {
  const record = findStudentAuthRecord(params.studentId);
  if (!record) {
    return {
      success: false,
      httpStatus: 404,
      errorCode: 'INVALID_STUDENT_ID',
      error: 'Student account not found.',
    };
  }

  if (record.loginStatus !== 'active' || !record.passwordHash) {
    return {
      success: false,
      httpStatus: 403,
      errorCode: 'ACCOUNT_NOT_ACTIVE',
      error: 'Only active student accounts can change their password.',
    };
  }

  if (!verifyPasswordPbkdf2(params.currentPassword, record.passwordHash, record.passwordSalt)) {
    recordAuthAudit(
      'STUDENT_PASSWORD_CHANGED',
      record.studentId,
      record.studentId,
      'student',
      params.ipAddress || '127.0.0.1',
      'failure',
      `Self-service password change rejected: current password incorrect for ${record.studentId}.`
    );
    return {
      success: false,
      httpStatus: 401,
      errorCode: 'INVALID_CURRENT_PASSWORD',
      error: 'Your current password is incorrect.',
    };
  }

  if (params.currentPassword === params.newPassword) {
    return {
      success: false,
      httpStatus: 400,
      errorCode: 'SAME_PASSWORD',
      error: 'New password must be different from your current password.',
    };
  }

  const pwCheck = validateStudentPasswordPolicy(params.newPassword);
  if (!pwCheck.valid) {
    return {
      success: false,
      httpStatus: 400,
      errorCode: 'WEAK_PASSWORD',
      error: pwCheck.error,
    };
  }

  const hashedPw = hashPasswordPbkdf2(params.newPassword);
  const now = nowIso();
  record.passwordHash = hashedPw.hash;
  record.passwordSalt = hashedPw.salt;
  record.mustChangePassword = false;
  record.lastPasswordResetAt = now;
  record.updatedAt = now;

  recordAuthAudit(
    'STUDENT_PASSWORD_CHANGED',
    record.studentId,
    record.studentId,
    'student',
    params.ipAddress || '127.0.0.1',
    'success',
    `Student ${record.studentId} changed their own password after authentication.`
  );

  return {
    success: true,
    httpStatus: 200,
    record: sanitizeStudentAuthRecord(record),
  };
}

/**
 * Administrative Student Account Recovery & Status Control
 * (Super Admin, Principal, and authorized Administration).
 */
export function adminManageStudentAuthBackend(params: {
  studentId: string;
  action:
    | 'send_activation'
    | 'generate_one_time_token'
    | 'trigger_password_reset'
    | 'reset_to_pending_activation'
    | 'suspend_account'
    | 'reactivate_account'
    | 'unlock_account'
    | 'retry_provisioning';
  actorId: string;
  actorRole: string;
  ipAddress?: string;
}): {
  success: boolean;
  httpStatus: number;
  error?: string;
  record?: ReturnType<typeof sanitizeStudentAuthRecord>;
  ephemeralActivationCode?: string;
  ephemeralOtpCode?: string;
  activationLink?: string;
} {
  const record = findStudentAuthRecord(params.studentId);
  if (!record) {
    return {
      success: false,
      httpStatus: 404,
      error: `Student account ${params.studentId} not found in authentication registry.`,
    };
  }

  const now = nowIso();
  let ephemeralActivationCode: string | undefined;
  let ephemeralOtpCode: string | undefined;
  let activationLink: string | undefined;

  if (
    params.action === 'send_activation' ||
    params.action === 'generate_one_time_token' ||
    params.action === 'reset_to_pending_activation'
  ) {
    ephemeralActivationCode = `ACT-${crypto.randomBytes(6).toString('base64url').toUpperCase().replace(/[^A-Z0-9]/g, 'X').slice(0, 8)}`;
    const hashedAct = hashTokenHmac(ephemeralActivationCode);
    record.activationTokenHash = hashedAct.hash;
    record.activationTokenSalt = hashedAct.salt;
    record.activationTokenExpiresAt = Date.now() + ACTIVATION_TOKEN_VALIDITY_MS;
    record.activationTokenConsumedAt = null;
    record.loginStatus = 'pending_activation';
    record.mustChangePassword = true;
    record.passwordHash = null;
    record.passwordSalt = null;
    record.failedAttempts = 0;
    record.lockedUntil = null;
    activationLink = `/?student_activate=1&student_id=${encodeURIComponent(record.studentId)}&email=${encodeURIComponent(record.email)}&code=${encodeURIComponent(ephemeralActivationCode)}`;
  } else if (params.action === 'trigger_password_reset') {
    const otpRes = requestStudentOtpChallenge({
      studentId: record.studentId,
      channel: 'email',
      purpose: 'password_reset',
      ipAddress: params.ipAddress,
      bypassCooldownForTests: true,
    });
    ephemeralOtpCode = otpRes.dispatchPreview?.otpCode;
  } else if (params.action === 'suspend_account') {
    record.loginStatus = 'suspended';
  } else if (params.action === 'reactivate_account') {
    record.loginStatus = record.passwordHash ? 'active' : 'pending_activation';
    record.failedAttempts = 0;
    record.lockedUntil = null;
  } else if (params.action === 'unlock_account') {
    record.failedAttempts = 0;
    record.lockedUntil = null;
    const otpLockKey = `${record.studentId}:activation`;
    const otpChallenge = otpChallengesByStudentKey.get(otpLockKey);
    if (otpChallenge) {
      otpChallenge.invalidatedReason = null;
      otpChallenge.attemptsUsed = 0;
    }
  } else if (params.action === 'retry_provisioning') {
    record.provisioningStatus = 'active';
  }

  record.updatedAt = now;
  studentAuthStore.set(record.studentId, record);

  recordAuthAudit(
    'STUDENT_ADMIN_RECOVERY',
    record.studentId,
    params.actorId,
    params.actorRole,
    params.ipAddress || '127.0.0.1',
    'success',
    `Admin (${params.actorRole}) executed '${params.action}' on Student ID ${record.studentId}.`
  );

  return {
    success: true,
    httpStatus: 200,
    record: sanitizeStudentAuthRecord(record),
    ephemeralActivationCode,
    ephemeralOtpCode,
    activationLink,
  };
}

export function getStudentAuthAuditLogs(): StudentAuthAuditEntry[] {
  return studentAuthAuditLogs.slice(0, 100);
}

export function getAllSanitizedStudentAuthRecords(): Array<ReturnType<typeof sanitizeStudentAuthRecord>> {
  return Array.from(studentAuthStore.values()).map(sanitizeStudentAuthRecord);
}

export function logoutStudentSessionBackend(params: {
  studentId?: string;
  sessionToken?: string;
  ipAddress?: string;
}): {
  success: boolean;
  httpStatus: number;
  studentId?: string;
  revokedAt: string;
} {
  const now = nowIso();
  if (params.sessionToken) {
    const existingSess = activeStudentSessions.get(params.sessionToken);
    if (existingSess) {
      existingSess.revokedAtMs = Date.now();
    } else {
      activeStudentSessions.set(params.sessionToken, {
        studentId: normalizeStudentId(params.studentId || 'UNKNOWN'),
        issuedAtMs: Date.now() - 1000,
        revokedAtMs: Date.now(),
      });
    }
  }
  const cleanId = normalizeStudentId(params.studentId || 'STUDENT_SESSION');
  recordAuthAudit(
    'STUDENT_LOGOUT',
    cleanId,
    cleanId,
    'student',
    params.ipAddress || '127.0.0.1',
    'success',
    `Student ${cleanId} signed out and session token invalidated.`
  );
  return {
    success: true,
    httpStatus: 200,
    studentId: cleanId,
    revokedAt: now,
  };
}

