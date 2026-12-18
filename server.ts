/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import {
  autoEnrollCohortStudentsForAllocation,
  calculateVerifiedStudentAttendance,
  calculateVerifiedTranscriptMetrics,
  computeDependentAttendanceFilterCascade,
  computeProfessorWorkloadSummary,
  detectClassAllocationConflicts,
  filterStudentsForAttendanceAllocation,
  getCollegeDateIST,
  normalizeClassAllocation,
  resolveProfessorAssignedAllocations,
  resolveStudentPortalProfile,
  toggleStudentSubjectEnrolmentCategory,
  validateAttendanceCorrectionRequest,
  validateAttendanceCorrectionReview,
  validateAttendanceFilterSelection,
  validateExamMarksSubmission,
  validateExamResultPublication,
  validateFinanceFeeVerification,
  validatePhotoApprovalReview,
  validateProfessorAttendanceSubmission,
  validateStudentFeePaymentSubmission,
  validateStudentPhotoSubmission,
  validateStudentSelfProfileUpdate,
} from './src/services/studentPortalGovernance';
import {
  buildDefaultFeatureFlagsMap,
  canRoleExecuteFeatureAction,
  FeatureConfigurationSnapshot,
  FeatureControlAuditEntry,
  FeatureControlItem,
  FRIENDLY_FEATURE_UNAVAILABLE_MESSAGE,
  isFeatureOperational,
  isFeatureVisibleForRole,
  normalizeFeatureFlagsMap,
  validateAndApplyFeatureControlUpdates,
} from './src/services/featureControlRegistry';
import {
  adminManageStudentAuthBackend,
  authenticateStudentCredentialsBackend,
  changeStudentPasswordBackend,
  completeStudentActivationBackend,
  findStudentAuthRecord,
  getAllSanitizedStudentAuthRecords,
  getProviderDeliveryConfigStatus,
  getStudentAuthAuditLogs,
  logoutStudentSessionBackend,
  provisionStudentAuthAccount,
  requestStudentOtpChallenge,
  resetStudentPasswordBackend,
  sanitizeStudentAuthRecord,
  syncStudentAccountsToBackendStore,
  verifyStudentOtpChallenge,
} from './src/services/studentAuthBackendService';
import {
  validateCourseUpdateRequest,
  validateCourseDeletionGuard,
  validateBulkImportCourseAgainstCentralRegistry,
  analyzeBulkImportCourseBatch,
  synchronizeCentralCoursesAndAllocations,
} from './src/services/courseRegistryService';
import {
  getCentralAttendanceCourseSyncState,
  recordAttendanceSubmissionBackend,
  syncBatchStudentsAndCoursesBackend,
  syncCentralCourseAndStudentRecordsBackend,
} from './src/services/attendanceCourseSyncBackend';
import {
  runComprehensive100BugAudit,
  runComprehensive500BugAudit,
} from './src/services/bugAudit100Service';
import {
  buildInitialSecurityAuditTimelineIncidents,
  computeSecurityTimelineSummary,
  createSimulatedSecurityIncident,
  resolveOrUpdateSecurityIncident,
} from './src/services/securityAuditTimelineService';
import {
  BatchRemediationPatchItem,
  BatchRemediationTransaction,
  CodebaseBugFinding,
  convertFindingToTimelineIncident,
  executeTransactionalBatchRemediation,
  getEligibleNonCriticalFindings,
  rollbackBatchRemediationTransaction,
  runFullStackCodebaseHealthScan,
  stageNonCriticalOpenBugsForBatch,
  synthesizeDeterministicBatchPatches,
} from './src/services/codebaseHealthScannerService';
import { buildCloudflareReadinessReport } from './src/services/cloudflareDeployService';
import { computeDeterministicHashHex } from './src/utils/auditLogger';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// In-memory rate-limiting & brute-force protection store for login & recovery endpoints
const rateLimitStore = new Map<string, { attempts: number; windowStart: number; lockedUntil?: number }>();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS_PER_WINDOW = 5;

function checkAndRecordRateLimit(key: string): { allowed: boolean; remaining: number; retryAfterSeconds?: number } {
  const now = Date.now();
  const entry = rateLimitStore.get(key);
  if (entry) {
    if (entry.lockedUntil && now < entry.lockedUntil) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
      };
    }
    if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
      rateLimitStore.set(key, { attempts: 1, windowStart: now });
      return { allowed: true, remaining: MAX_ATTEMPTS_PER_WINDOW - 1 };
    }
    entry.attempts += 1;
    if (entry.attempts > MAX_ATTEMPTS_PER_WINDOW) {
      entry.lockedUntil = now + RATE_LIMIT_WINDOW_MS;
      rateLimitStore.set(key, entry);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(RATE_LIMIT_WINDOW_MS / 1000),
      };
    }
    rateLimitStore.set(key, entry);
    return { allowed: true, remaining: Math.max(0, MAX_ATTEMPTS_PER_WINDOW - entry.attempts) };
  }
  rateLimitStore.set(key, { attempts: 1, windowStart: now });
  return { allowed: true, remaining: MAX_ATTEMPTS_PER_WINDOW - 1 };
}

function resetRateLimitKey(key: string) {
  rateLimitStore.delete(key);
}

const AUTHORIZED_ORGANIZATIONS: Record<string, string[]> = {
  super_admin: ['ORG-DU-SHIVAJI', 'ORG-DU-NORTH-CAMPUS'],
  principal: ['ORG-DU-SHIVAJI'],
  college_admin: ['ORG-DU-SHIVAJI'],
  staff: ['ORG-DU-SHIVAJI'],
  hod: ['ORG-DU-SHIVAJI'],
};

function verifyStudentManagementPermission(actorRole?: string, actorOrgId?: string, targetOrgId?: string) {
  if (actorRole !== 'super_admin' && actorRole !== 'principal' && actorRole !== 'college_admin') {
    return {
      authorized: false,
      status: 403,
      error:
        'Access Denied: Only authorized Super Admins, Principals, and College Administration may access Student Management & Account Provisioning functions.',
    };
  }
  const resolvedTargetOrg = targetOrgId || 'ORG-DU-SHIVAJI';
  const allowedOrgs = AUTHORIZED_ORGANIZATIONS[actorRole] || [];
  if (
    !allowedOrgs.includes(resolvedTargetOrg) ||
    ((actorRole === 'principal' || actorRole === 'college_admin') &&
      actorOrgId &&
      actorOrgId !== resolvedTargetOrg)
  ) {
    return {
      authorized: false,
      status: 403,
      error: `Organization Boundary Violation: Role '${actorRole}' is not authorized to manage records for organization '${resolvedTargetOrg}'.`,
    };
  }
  return { authorized: true, organizationId: resolvedTargetOrg };
}

function verifyBulkStudentEditPermission(actorRole?: string, actorStaffId?: string, actorOrgId?: string, targetOrgId?: string) {
  const isAuthorizedAdminStaff =
    actorRole === 'staff' &&
    (!actorStaffId || ['STF-OPS-204', 'DU-COL-ADMIN-02'].includes(actorStaffId));
  const allowedRole =
    actorRole === 'super_admin' ||
    actorRole === 'principal' ||
    actorRole === 'college_admin' ||
    isAuthorizedAdminStaff;

  if (!allowedRole) {
    return {
      authorized: false,
      status: 403,
      error:
        'Access Denied: Only Super Admin, Principal, and Authorized College Administration Staff may access Bulk Student Data Management.',
    };
  }
  const resolvedTargetOrg = targetOrgId || 'ORG-DU-SHIVAJI';
  const allowedOrgs = AUTHORIZED_ORGANIZATIONS[actorRole || ''] || [];
  if (!allowedOrgs.includes(resolvedTargetOrg) || (actorRole !== 'super_admin' && actorOrgId && actorOrgId !== resolvedTargetOrg)) {
    return {
      authorized: false,
      status: 403,
      error: `Organization Boundary Violation: Role '${actorRole}' is not authorized to edit records for organization '${resolvedTargetOrg}'.`,
    };
  }
  return { authorized: true, organizationId: resolvedTargetOrg };
}

async function startServer(options?: { testMode?: boolean }) {
  const isTestMode = Boolean(options?.testMode || process.env.ERP_TEST_MODE === 'true');
  const app = express();
  const PORT = Number(process.env.ERP_PORT) || 3000;

  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.setHeader('X-ERP-Edge-Runtime', 'Node-Express / Cloudflare-Edge-Compatible');
    res.json({
      status: 'ok',
      service: 'Shivaji College (University of Delhi) ERP Pro',
      runtime: 'ai-studio-node-express',
      port: PORT,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/cloudflare/readiness', (_req, res) => {
    res.setHeader('X-ERP-Edge-Runtime', 'Node-Express / Cloudflare-Edge-Compatible');
    const report = buildCloudflareReadinessReport({
      detectedRuntime: 'ai-studio-node-express',
      edgeColo: 'ASIA-EAST1 (AI Studio Cloud Run + Cloudflare Ready)',
      geminiEdgeMode: 'GOOGLE_GENAI_SDK',
    });
    res.json({
      success: true,
      report,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/live-status', (_req, res) => {
    res.setHeader('X-ERP-Edge-Runtime', 'Node-Express / Cloudflare-Edge-Compatible');
    res.json({
      status: 'live',
      service: 'Shivaji College (University of Delhi) ERP Pro',
      runtime: 'ai-studio-node-express',
      firestoreProjectId: 'gen-lang-client-0468482154',
      firestoreDatabaseId: 'ai-studio-shivajicollegeer-2f1060ed-2329-413f-80bb-8ece045b49b0',
      sharedAppUrl: 'https://ais-pre-d5nsjlpjhx53muoafemnlg-427088604231.asia-east1.run.app',
      devAppUrl: 'https://ais-dev-d5nsjlpjhx53muoafemnlg-427088604231.asia-east1.run.app',
      cloudflarePagesProject: 'shivaji-college-erp-pro',
      timestamp: new Date().toISOString(),
    });
  });

  // Authoritative Server-Side Feature Control State, Snapshots & Audit Trail
  let serverFeatureFlags: Record<string, FeatureControlItem> = buildDefaultFeatureFlagsMap();
  let serverConfigLoadFailureSimulated = false;
  const serverSnapshots: FeatureConfigurationSnapshot[] = [
    {
      id: 'snap-initial-baseline',
      snapshotCode: 'CFG-SNAP-2026-001',
      label: 'Initial University Production Baseline (All 21 Modules Operational)',
      versionLabel: 'v1.0 (Institutional Default)',
      createdAt: '2026-10-28T09:00:00.000Z',
      createdBy: 'SUPER-ADMIN-01',
      createdByName: 'Samarth Jaiswal (Super Admin)',
      reason: 'Initial baseline institutional feature configuration',
      flags: buildDefaultFeatureFlagsMap(),
    },
  ];
  const serverFeatureAuditLogs: FeatureControlAuditEntry[] = [];

  function enforceServerFeatureEnabled(featureId: string): {
    allowed: boolean;
    status: number;
    error?: string;
  } {
    if (serverConfigLoadFailureSimulated) {
      return {
        allowed: false,
        status: 503,
        error: 'Feature configuration could not be loaded. Protected operation blocked (Fail-Closed Security).',
      };
    }
    if (!isFeatureOperational(featureId, serverFeatureFlags, false)) {
      return {
        allowed: false,
        status: 503,
        error: FRIENDLY_FEATURE_UNAVAILABLE_MESSAGE,
      };
    }
    return { allowed: true, status: 200 };
  }

  // Health & RBAC Verification Endpoint
  app.post('/api/security/verify-rbac', (req, res) => {
    const { role, staffId, studentId, action, targetOwnerId, targetAssignedStaffId, organizationId } = req.body || {};

    if (action === 'student_management_admin') {
      const check = verifyStudentManagementPermission(role, organizationId, organizationId);
      return res.status(check.authorized ? 200 : 403).json({
        authorized: check.authorized,
        scope: check.authorized ? 'STUDENT_MANAGEMENT_AUTHORIZED' : 'FORBIDDEN',
        reason: check.error,
        verifiedAt: new Date().toISOString(),
      });
    }

    if (action === 'bulk_student_edit') {
      const check = verifyBulkStudentEditPermission(role, staffId, organizationId, organizationId);
      return res.status(check.authorized ? 200 : 403).json({
        authorized: check.authorized,
        scope: check.authorized ? 'BULK_STUDENT_EDIT_AUTHORIZED' : 'FORBIDDEN',
        reason: check.error,
        verifiedAt: new Date().toISOString(),
      });
    }

    const isAdmin = ['super_admin', 'college_admin', 'principal'].includes(role);
    if (isAdmin) {
      return res.json({ authorized: true, scope: 'INSTITUTIONAL_ADMIN', verifiedAt: new Date().toISOString() });
    }

    if (role === 'auditor') {
      const readOnlyAllowed = action === 'read' || action === 'export';
      return res.json({
        authorized: readOnlyAllowed,
        scope: 'READ_ONLY_AUDITOR',
        reason: readOnlyAllowed ? 'Permitted audit read' : 'Read-only auditors cannot mutate ERP records.',
        verifiedAt: new Date().toISOString(),
      });
    }

    if (role === 'student' || role === 'parent') {
      const isSelfRecord = Boolean(studentId && targetOwnerId && studentId === targetOwnerId);
      const allowedAction = role === 'parent' ? ['read', 'pay_fee'].includes(action) : ['read', 'pay_fee', 'update_self'].includes(action);
      return res.json({
        authorized: isSelfRecord && allowedAction,
        scope: role === 'parent' ? 'PARENT_WARD_READONLY' : 'STUDENT_SELF_SERVICE',
        verifiedAt: new Date().toISOString(),
      });
    }

    // Staff roles: individual work privacy enforcement
    const isAssigned =
      Boolean(staffId) &&
      (staffId === targetAssignedStaffId || staffId === targetOwnerId);

    return res.json({
      authorized: isAssigned,
      scope: 'STAFF_INDIVIDUAL_WORK_ISOLATION',
      verifiedAt: new Date().toISOString(),
    });
  });

  // Privileged Backend Endpoint: Resumable Batch Student Account & Profile Provisioning
  app.post('/api/admin/students/provision-batch', (req, res) => {
    const {
      actorRole,
      actorId,
      actorOrgId,
      targetOrganizationId,
      mode,
      activationDelivery,
      isBulkUpload,
      rows,
    } = req.body || {};

    const perm = verifyStudentManagementPermission(actorRole, actorOrgId, targetOrganizationId);
    if (!perm.authorized) {
      return res.status(perm.status || 403).json({ error: perm.error });
    }

    const featCheck = enforceServerFeatureEnabled('feature.admissions.bulk_csv_import');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'No student rows provided for batch provisioning.' });
    }

    const provisionedItems: any[] = [];
    const duplicateErrors: any[] = [];

    for (const row of rows) {
      const cleanId = String(row.student_id || '').trim().toUpperCase();
      const cleanEmail = String(row.email || '').trim().toLowerCase();
      const studentName =
        String(row.student_name || `${row.first_name || ''} ${row.last_name || ''}`.trim() || cleanId).trim();

      const provRes = provisionStudentAuthAccount({
        studentId: cleanId,
        studentDocId: row.student_doc_id,
        studentName,
        email: cleanEmail,
        phone: row.phone,
        department: row.department,
        course: row.course,
        semester: row.semester,
        organizationId: perm.organizationId || 'ORG-DU-SHIVAJI',
        activationMethod: activationDelivery || 'one_time_token',
        isBulkUpload: isBulkUpload !== undefined ? Boolean(isBulkUpload) : rows.length > 1,
        mode: mode || 'create_only',
        initialPassword: row.initial_password,
        actorId: actorId || 'ADMIN',
        actorRole: actorRole || 'super_admin',
        ipAddress: req.ip || '127.0.0.1',
      });

      if (!provRes.success) {
        if (rows.length === 1 && (mode === 'create_only' || !mode)) {
          return res.status(provRes.httpStatus).json({
            error: provRes.error,
            errorCode: provRes.errorCode,
          });
        }
        duplicateErrors.push({
          row_number: row.row_number,
          student_id: cleanId,
          email: cleanEmail,
          error: provRes.error,
          errorCode: provRes.errorCode,
        });
        continue;
      }

      const rec = provRes.record!;
      provisionedItems.push({
        row_number: row.row_number,
        student_id: rec.student_id,
        email: rec.email,
        organization_id: rec.organization_id,
        auth_uid: rec.auth_uid,
        role: 'student',
        provisioning_status: rec.provisioning_status,
        // All newly created / bulk-uploaded student accounts start in 'pending_activation' until verified & password set
        login_status: rec.login_status,
        must_change_password: rec.must_change_password,
        activation_method: rec.activation_method,
        ephemeral_one_time_token: mode === 'dry_run' ? undefined : provRes.ephemeralActivationCode,
        activation_link: mode === 'dry_run' ? undefined : provRes.activationLink,
        provisioned_by: actorId || 'ADMIN',
        provisioned_at: new Date().toISOString(),
      });
    }

    const duplicateErrorIds = new Set(
      duplicateErrors.map((d) => String(d.student_id || '').trim().toUpperCase())
    );
    const validRowsForCourseSync = rows.filter(
      (r: any) => !duplicateErrorIds.has(String(r.student_id || '').trim().toUpperCase())
    );
    const syncedCentral = syncBatchStudentsAndCoursesBackend({
      rows: validRowsForCourseSync,
      mode: mode || 'create_only',
      organizationId: perm.organizationId || 'ORG-DU-SHIVAJI',
      actorId: actorId || 'ADMIN',
    });

    return res.json({
      success: true,
      mode: mode || 'create_only',
      organization_id: perm.organizationId,
      provisioned_count: provisionedItems.length,
      duplicate_errors: duplicateErrors,
      items: provisionedItems,
      upserted_students: syncedCentral.upsertedStudents,
      synchronized_programs: syncedCentral.programs,
      synchronized_courses: syncedCentral.courses,
      synchronized_students: syncedCentral.students,
      synchronized_allocations: syncedCentral.classAllocations,
      timestamp: new Date().toISOString(),
    });
  });

  // Privileged Backend Endpoint: Student Login Management Actions (Reset Link, Activation, Suspend, Unlock, Retry)
  app.post('/api/admin/students/login-action', (req, res) => {
    const {
      actorRole,
      actorId,
      actorOrgId,
      targetOrganizationId,
      studentId,
      studentName,
      email,
      phone,
      action,
    } = req.body || {};

    const perm = verifyStudentManagementPermission(actorRole, actorOrgId, targetOrganizationId);
    if (!perm.authorized) {
      return res.status(perm.status || 403).json({ error: perm.error });
    }

    const featCheck = enforceServerFeatureEnabled('feature.student_management.login_management');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }

    if (!studentId || !action) {
      return res.status(400).json({ error: 'studentId and action are required.' });
    }

    // Ensure record exists in backend store if admin acts on an existing Firestore student record
    if (!findStudentAuthRecord(studentId) && email) {
      provisionStudentAuthAccount({
        studentId,
        studentName: studentName || studentId,
        email,
        phone,
        organizationId: perm.organizationId || 'ORG-DU-SHIVAJI',
        activationMethod: 'one_time_token',
        isBulkUpload: true,
        mode: 'create_only',
        actorId: actorId || 'ADMIN',
        actorRole: actorRole || 'super_admin',
      });
    }

    if (action === 'unlock_account') {
      resetRateLimitKey(`login:${String(studentId).toUpperCase()}`);
      if (email) resetRateLimitKey(`login:${String(email).toLowerCase()}`);
    }

    const adminRes = adminManageStudentAuthBackend({
      studentId,
      action,
      actorId: actorId || 'ADMIN',
      actorRole: actorRole || 'super_admin',
      ipAddress: req.ip || '127.0.0.1',
    });

    if (!adminRes.success) {
      return res.status(adminRes.httpStatus).json({ error: adminRes.error });
    }

    const providerStatus = getProviderDeliveryConfigStatus('email');

    return res.json({
      success: true,
      student_id: studentId,
      action,
      organization_id: perm.organizationId,
      account: adminRes.record,
      ephemeral_one_time_token: adminRes.ephemeralActivationCode || adminRes.ephemeralOtpCode,
      activation_link: adminRes.activationLink,
      reset_link_dispatched:
        action === 'trigger_password_reset' || action === 'send_activation',
      provider_status: providerStatus,
      timestamp: new Date().toISOString(),
    });
  });

  // Privileged Backend Endpoint: Bulk Student Data Editing & Correction Batch Commit
  app.post('/api/admin/students/bulk-edit', (req, res) => {
    const {
      actorRole,
      actorStaffId,
      actorOrgId,
      targetOrganizationId,
      sourceMode,
      operationMode,
      reason,
      changes,
    } = req.body || {};

    const perm = verifyBulkStudentEditPermission(actorRole, actorStaffId, actorOrgId, targetOrganizationId);
    if (!perm.authorized) {
      return res.status(perm.status || 403).json({ error: perm.error });
    }

    const featCheck = enforceServerFeatureEnabled('feature.admissions.bulk_data_edit');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }

    if (!Array.isArray(changes) || changes.length === 0) {
      return res.status(400).json({ error: 'No student changes provided for bulk edit commit.' });
    }

    const PROTECTED_FIELDS = new Set([
      'auth_uid',
      'role',
      'organization_id',
      'password',
      'password_hash',
      'provisioning_status',
      'login_status',
    ]);

    const processed = changes.map((item: any) => {
      const safeDiffs = Array.isArray(item.diffs)
        ? item.diffs.filter((d: any) => !PROTECTED_FIELDS.has(String(d.field || '').toLowerCase()))
        : [];
      return {
        student_doc_id: item.student_doc_id,
        student_id: item.student_id,
        outcome: item.outcome || (safeDiffs.length > 0 ? 'Updated' : 'Unchanged'),
        applied_fields_count: safeDiffs.length,
      };
    });

    const syncedCentral = syncCentralCourseAndStudentRecordsBackend({
      studentUpdates: changes.map((item: any) => ({
        student_doc_id: item.student_doc_id,
        student_id: item.student_id,
        updates: item.updates,
        diffs: Array.isArray(item.diffs)
          ? item.diffs.filter((d: any) => !PROTECTED_FIELDS.has(String(d.field || '').toLowerCase()))
          : [],
      })),
    });

    return res.json({
      success: true,
      job_code: `BLK-EDIT-2026-${String(Math.floor(100 + Math.random() * 900))}`,
      organization_id: perm.organizationId,
      source_mode: sourceMode || 'inline_grid',
      operation_mode: operationMode || 'update_existing',
      reason: reason || 'Authorized Bulk Student Data Update',
      processed_count: processed.length,
      items: processed,
      synchronized_programs: syncedCentral.programs,
      synchronized_courses: syncedCentral.courses,
      synchronized_students: syncedCentral.students,
      synchronized_allocations: syncedCentral.classAllocations,
      timestamp: new Date().toISOString(),
    });
  });

  // Privileged Backend Endpoint: Protected Student Identifier (student_id / email) Update
  app.post('/api/admin/students/change-identifier', (req, res) => {
    const {
      actorRole,
      actorOrgId,
      targetOrganizationId,
      studentDocId,
      oldStudentId,
      newStudentId,
      oldEmail,
      newEmail,
      reason,
    } = req.body || {};

    const perm = verifyStudentManagementPermission(actorRole, actorOrgId, targetOrganizationId);
    if (!perm.authorized) {
      return res.status(perm.status || 403).json({
        error: 'Access Denied: Changing protected identifiers (student_id or login email) requires Super Admin or Principal authority.',
      });
    }

    const featCheck = enforceServerFeatureEnabled('feature.admissions.bulk_data_edit');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }

    if (!studentDocId || (!newStudentId && !newEmail)) {
      return res.status(400).json({ error: 'studentDocId and at least one updated identifier (newStudentId or newEmail) are required.' });
    }

    return res.json({
      success: true,
      student_doc_id: studentDocId,
      old_student_id: oldStudentId,
      new_student_id: newStudentId || oldStudentId,
      old_email: oldEmail,
      new_email: newEmail || oldEmail,
      organization_id: perm.organizationId,
      reason: reason || 'Authorized identifier correction',
      verification_token: `ID-VERIFY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      timestamp: new Date().toISOString(),
    });
  });

  // Privileged Backend Endpoint: Targeted Notification & Email Dispatch
  app.post('/api/admin/notifications/dispatch', (req, res) => {
    const {
      actorRole,
      actorOrgId,
      targetOrganizationId,
      title,
      channels,
      recipientsCount,
    } = req.body || {};

    const allowedRoles = ['super_admin', 'principal', 'college_admin', 'hod'];
    if (!allowedRoles.includes(actorRole)) {
      return res.status(403).json({
        error: 'Access Denied: Only Super Admin, Principal, College Admin, and Department HODs may dispatch targeted notification campaigns.',
      });
    }

    const featCheck = enforceServerFeatureEnabled('feature.notifications.campaign_dispatch');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }

    const resolvedOrg = targetOrganizationId || actorOrgId || 'ORG-DU-SHIVAJI';
    const campaignCode = `NTF-DU-2026-${String(Math.floor(100 + Math.random() * 900))}`;

    return res.json({
      success: true,
      campaign_code: campaignCode,
      organization_id: resolvedOrg,
      title,
      channels: channels || ['in_app', 'email'],
      dispatched_count: Number(recipientsCount) || 0,
      smtp_relay_batch_id: `smtp-du-${crypto.randomBytes(6).toString('hex')}`,
      timestamp: new Date().toISOString(),
    });
  });

  // ============================================================================
  // Authoritative Student Authentication, Activation, OTP & Password Endpoints
  // ============================================================================

  // Sync existing genuine student accounts from Firestore/Context into the backend auth registry
  app.post('/api/auth/student/sync-directory', (req, res) => {
    const { accounts = [] } = req.body || {};
    if (!Array.isArray(accounts)) {
      return res.status(400).json({ error: 'accounts array is required.' });
    }
    const syncedCount = syncStudentAccountsToBackendStore(accounts);
    return res.json({
      success: true,
      synced_count: syncedCount,
      accounts: getAllSanitizedStudentAuthRecords(),
      timestamp: new Date().toISOString(),
    });
  });

  // Inspect Student Account Status & External Provider Configuration
  app.get('/api/auth/student/status', (req, res) => {
    const identifier = String(req.query.identifier || req.query.studentId || '').trim();
    const emailProvider = getProviderDeliveryConfigStatus('email');
    const smsProvider = getProviderDeliveryConfigStatus('sms');
    if (!identifier) {
      return res.json({
        found: false,
        providers: { email: emailProvider, sms: smsProvider },
      });
    }
    const record = findStudentAuthRecord(identifier);
    return res.json({
      found: Boolean(record),
      account: record ? sanitizeStudentAuthRecord(record) : null,
      providers: { email: emailProvider, sms: smsProvider },
      audit_logs: getStudentAuthAuditLogs().slice(0, 20),
    });
  });

  // Request a 6-digit Cryptographic One-Time Token (OTP) for Activation, Login, or Password Reset
  app.post('/api/auth/student/request-otp', (req, res) => {
    const {
      studentId,
      identifier,
      contactIdentifier,
      channel = 'email',
      purpose = 'activation',
      studentFallbackRecord,
      bypassCooldownForTests,
      customExpirySecondsForTests,
    } = req.body || {};

    const targetId = String(studentId || identifier || '').trim();
    if (!targetId) {
      return res.status(400).json({ error: 'Student ID or institutional email is required.' });
    }

    // If the student was created in client/Firestore before a server restart, register them in the store
    if (!findStudentAuthRecord(targetId) && studentFallbackRecord?.student_id && studentFallbackRecord?.email) {
      syncStudentAccountsToBackendStore([studentFallbackRecord]);
    }

    const result = requestStudentOtpChallenge({
      studentId: targetId,
      contactIdentifier,
      channel: channel === 'sms' ? 'sms' : 'email',
      purpose:
        purpose === 'login_otp' || purpose === 'password_reset' ? purpose : 'activation',
      ipAddress: req.ip || '127.0.0.1',
      bypassCooldownForTests: Boolean(bypassCooldownForTests),
      customExpirySecondsForTests:
        typeof customExpirySecondsForTests === 'number' ? customExpirySecondsForTests : undefined,
    });

    if (!result.success) {
      return res.status(result.httpStatus).json({
        success: false,
        error: result.error,
        errorCode: result.errorCode,
        retryAfterSeconds: result.retryAfterSeconds,
      });
    }

    return res.json(result);
  });

  // Verify a 6-digit One-Time Token (OTP) or Activation Code (Single-Use Immediate Invalidation)
  app.post('/api/auth/student/verify-otp', (req, res) => {
    const { studentId, identifier, otp, code, purpose = 'activation' } = req.body || {};
    const targetId = String(studentId || identifier || '').trim();
    const token = String(otp || code || '').trim();

    const result = verifyStudentOtpChallenge({
      studentId: targetId,
      otpOrCode: token,
      purpose:
        purpose === 'login_otp' || purpose === 'password_reset' ? purpose : 'activation',
      ipAddress: req.ip || '127.0.0.1',
    });

    if (!result.success) {
      return res.status(result.httpStatus).json({
        success: false,
        error: result.error,
        errorCode: result.errorCode,
        remainingAttempts: result.remainingAttempts,
      });
    }

    return res.json(result);
  });

  // Complete Student Account Activation (Set Personal Password after OTP/Activation Code Verification)
  app.post('/api/auth/student/activate', (req, res) => {
    const {
      studentId,
      identifier,
      contactIdentifier,
      verificationGrantToken,
      otpOrActivationCode,
      newPassword,
      studentFallbackRecord,
    } = req.body || {};

    const targetId = String(studentId || identifier || '').trim();
    if (!findStudentAuthRecord(targetId) && studentFallbackRecord?.student_id && studentFallbackRecord?.email) {
      syncStudentAccountsToBackendStore([studentFallbackRecord]);
    }

    const result = completeStudentActivationBackend({
      studentId: targetId,
      contactIdentifier,
      verificationGrantToken,
      otpOrActivationCode,
      newPassword: String(newPassword || ''),
      ipAddress: req.ip || '127.0.0.1',
    });

    if (!result.success) {
      return res.status(result.httpStatus).json({
        success: false,
        error: result.error,
        errorCode: result.errorCode,
      });
    }

    return res.json({
      success: true,
      account: result.record,
      sessionToken: result.sessionToken,
      timestamp: new Date().toISOString(),
    });
  });

  // Authoritative Student ID & Password (or Single-Use OTP) Login Endpoint
  app.post('/api/auth/student-login', (req, res) => {
    const {
      identifier,
      studentId,
      password,
      otpGrantToken,
      otpCode,
      verificationMode,
      simulateInvalidAttempt,
      studentFallbackRecord,
    } = req.body || {};
    const cleanIdentifier = String(studentId || identifier || '').trim();
    if (!cleanIdentifier) {
      return res.status(400).json({
        error: 'Student ID or Verified Email is required.',
        errorCode: 'INVALID_STUDENT_ID',
      });
    }

    if (!findStudentAuthRecord(cleanIdentifier) && studentFallbackRecord?.student_id && studentFallbackRecord?.email) {
      syncStudentAccountsToBackendStore([studentFallbackRecord]);
    }

    // Legacy rate-limit simulation support if explicitly passed by audit diagnostics
    if (simulateInvalidAttempt) {
      const rateKey = `login:${cleanIdentifier.toUpperCase()}`;
      const rateStatus = checkAndRecordRateLimit(rateKey);
      return res.status(rateStatus.allowed ? 401 : 429).json({
        error: rateStatus.allowed
          ? `Invalid credentials. ${rateStatus.remaining} attempt(s) remaining before temporary security lockout.`
          : `Too many login attempts for '${cleanIdentifier}'. Try again in ${rateStatus.retryAfterSeconds}s.`,
        locked: !rateStatus.allowed,
        remainingAttempts: rateStatus.remaining,
        retryAfterSeconds: rateStatus.retryAfterSeconds,
      });
    }

    const authResult = authenticateStudentCredentialsBackend({
      identifier: cleanIdentifier,
      password,
      otpGrantToken,
      otpCode,
      ipAddress: req.ip || '127.0.0.1',
    });

    if (!authResult.success) {
      return res.status(authResult.httpStatus).json({
        authenticated: false,
        error: authResult.error,
        errorCode: authResult.errorCode,
        remainingAttempts: authResult.remainingAttempts,
        retryAfterSeconds: authResult.retryAfterSeconds,
        locked: authResult.errorCode === 'ACCOUNT_LOCKED',
      });
    }

    return res.json({
      authenticated: true,
      identifier: authResult.record?.student_id || cleanIdentifier,
      verificationMode: verificationMode || (otpGrantToken || otpCode ? 'otp' : 'password'),
      account: authResult.record,
      sessionToken: authResult.sessionToken,
      timestamp: new Date().toISOString(),
    });
  });

  // Forgot Password / Secure Password Reset via Verified OTP
  app.post('/api/auth/student/reset-password', (req, res) => {
    const {
      studentId,
      identifier,
      contactIdentifier,
      verificationGrantToken,
      otpCode,
      newPassword,
    } = req.body || {};

    const targetId = String(studentId || identifier || '').trim();
    const result = resetStudentPasswordBackend({
      studentId: targetId,
      contactIdentifier,
      verificationGrantToken,
      otpCode,
      newPassword: String(newPassword || ''),
      ipAddress: req.ip || '127.0.0.1',
    });

    if (!result.success) {
      return res.status(result.httpStatus).json({
        success: false,
        error: result.error,
        errorCode: result.errorCode,
      });
    }

    return res.json({
      success: true,
      account: result.record,
      timestamp: new Date().toISOString(),
    });
  });

  // Authenticated Student Self-Service Password Change
  app.post('/api/auth/student/change-password', (req, res) => {
    const { studentId, currentPassword, newPassword } = req.body || {};
    const result = changeStudentPasswordBackend({
      studentId: String(studentId || '').trim(),
      currentPassword: String(currentPassword || ''),
      newPassword: String(newPassword || ''),
      ipAddress: req.ip || '127.0.0.1',
    });

    if (!result.success) {
      return res.status(result.httpStatus).json({
        success: false,
        error: result.error,
        errorCode: result.errorCode,
      });
    }

    return res.json({
      success: true,
      account: result.record,
      timestamp: new Date().toISOString(),
    });
  });

  // Student Session Logout & Audit Recording
  app.post('/api/auth/student/logout', (req, res) => {
    const { studentId, sessionToken } = req.body || {};
    const result = logoutStudentSessionBackend({
      studentId: String(studentId || '').trim(),
      sessionToken: String(sessionToken || '').trim() || undefined,
      ipAddress: req.ip || '127.0.0.1',
    });
    return res.status(result.httpStatus).json(result);
  });

  // ============================================================================
  // Centralized Database-Driven Student Portal & Governance Endpoints
  // ============================================================================

  // 1. Authoritative Student Portal Profile Resolution (Immutable student_id + verified auth_uid)
  app.post('/api/student-portal/resolve', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.student_portal.dashboard');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const {
      actorRole,
      authenticatedStudentId,
      authenticatedAuthUid,
      requestedStudentId,
      students = [],
      attendanceRecords = [],
      examGrades = [],
    } = req.body || {};

    const result = resolveStudentPortalProfile({
      actorRole,
      authenticatedStudentId,
      authenticatedAuthUid,
      requestedStudentId,
      students,
    });

    if (!result.authorized || !result.student) {
      return res.status(result.status).json({ error: result.error });
    }

    const attendanceSummary = calculateVerifiedStudentAttendance(
      result.student.student_id,
      attendanceRecords
    );
    const transcriptMetrics = calculateVerifiedTranscriptMetrics(
      result.student.student_id,
      examGrades,
      result.student.semester
    );

    return res.json({
      success: true,
      student: result.student,
      attendanceSummary,
      transcriptMetrics,
      serverDateIST: getCollegeDateIST(),
      timestamp: new Date().toISOString(),
    });
  });

  // 2. Student Self-Profile Edit Protection (Blocks protected academic & identity fields)
  app.post('/api/student-portal/update-self', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.profile.self_contact_update');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const { actorRole, authenticatedStudentId, targetStudentId, updates } = req.body || {};
    const validation = validateStudentSelfProfileUpdate({
      actorRole,
      authenticatedStudentId,
      targetStudentId,
      updates: updates || {},
    });
    if (!validation.authorized) {
      return res.status(validation.status).json({
        error: validation.error,
        blockedFields: validation.blockedFields,
      });
    }
    return res.json({
      success: true,
      sanitizedUpdates: validation.sanitizedUpdates,
      timestamp: new Date().toISOString(),
    });
  });

  // 3A-0. Authoritative Central Course, Student Enrolment, Class Allocation & Attendance State Endpoints
  app.get('/api/attendance/central-sync-state', (_req, res) => {
    const state = getCentralAttendanceCourseSyncState();
    return res.json({
      success: true,
      programs: state.programs,
      courses: state.courses,
      students: state.students,
      classAllocations: state.classAllocations,
      attendanceRecords: state.attendanceRecords,
      updatedAt: state.updatedAt,
      officialServerDateIST: getCollegeDateIST(),
    });
  });

  app.post('/api/attendance/sync-course-records', (req, res) => {
    const {
      actorRole,
      actorStaffId,
      actorOrgId,
      targetOrganizationId,
      students,
      programs,
      courses,
      classAllocations,
      studentUpdates,
    } = req.body || {};

    // Enforce RBAC whenever explicit student/course updates are requested
    if (Array.isArray(studentUpdates) && studentUpdates.length > 0) {
      const perm = verifyBulkStudentEditPermission(
        actorRole,
        actorStaffId,
        actorOrgId,
        targetOrganizationId
      );
      if (!perm.authorized) {
        return res.status(perm.status || 403).json({ error: perm.error });
      }
    }

    const updatedStore = syncCentralCourseAndStudentRecordsBackend({
      students,
      programs,
      courses,
      classAllocations,
      studentUpdates,
    });

    return res.json({
      success: true,
      programs: updatedStore.programs,
      courses: updatedStore.courses,
      students: updatedStore.students,
      classAllocations: updatedStore.classAllocations,
      attendanceRecords: updatedStore.attendanceRecords,
      updatedAt: updatedStore.updatedAt,
      officialServerDateIST: getCollegeDateIST(),
    });
  });

  // 3A. Server-Side 8-Level Professor Attendance Filter & Student Roster Validation
  app.post('/api/attendance/filter-roster', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.attendance.viewing');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const {
      actorRole,
      actorStaffId,
      actorDepartment,
      selection = {},
      classAllocations = [],
      students = [],
    } = req.body || {};

    const centralState = getCentralAttendanceCourseSyncState();

    // Merge central backend students and allocations with any payload overrides,
    // ensuring central backend updates (bulk uploads & course updates) are always present
    const studentMap = new Map<string, any>();
    for (const s of students) {
      if (s?.student_id) studentMap.set(String(s.student_id).trim().toUpperCase(), s);
    }
    for (const s of centralState.students) {
      if (s?.student_id) studentMap.set(String(s.student_id).trim().toUpperCase(), s);
    }
    const mergedStudents = Array.from(studentMap.values());

    const allocMap = new Map<string, any>();
    for (const a of centralState.classAllocations) {
      if (a?.id) allocMap.set(a.id, a);
    }
    for (const a of classAllocations) {
      if (a?.id) allocMap.set(a.id, a);
    }
    const mergedSync = synchronizeCentralCoursesAndAllocations({
      students: mergedStudents,
      programs: centralState.programs,
      courses: centralState.courses,
      classAllocations: Array.from(allocMap.values()),
      faculty: centralState.faculty,
    });

    const effectiveAllocations = mergedSync.classAllocations;
    const effectiveStudents = mergedSync.students;

    const validation = validateAttendanceFilterSelection({
      actorRole,
      actorStaffId,
      actorDepartment,
      selection,
      classAllocations: effectiveAllocations,
      students: effectiveStudents,
    });

    if (!validation.authorized) {
      return res.status(validation.status).json({
        authorized: false,
        error: validation.error,
        officialServerDateIST: getCollegeDateIST(),
      });
    }

    const assignedAllocations = resolveProfessorAssignedAllocations({
      actorRole,
      actorStaffId,
      actorDepartment,
      classAllocations: effectiveAllocations,
    });
    const cascade = computeDependentAttendanceFilterCascade({
      assignedAllocations,
      currentSelection: selection,
      defaultDateIST: getCollegeDateIST(),
    });

    return res.json({
      success: true,
      authorized: true,
      allocation: validation.allocation,
      matchedAllocation: validation.matchedAllocation || validation.allocation,
      students: validation.enrolledStudents || validation.matchedStudents || [],
      matchedStudents: validation.matchedStudents || validation.enrolledStudents || [],
      matchedStudentIds: (validation.matchedStudents || validation.enrolledStudents || []).map((s) => s.student_id),
      centralPrograms: mergedSync.programs,
      centralCourses: mergedSync.courses,
      cascade: {
        courseOptions: cascade.courseOptions,
        academicYears: cascade.academicYears,
        programs: cascade.programs,
        yearsOfStudy: cascade.yearsOfStudy,
        semesters: cascade.semesters,
        departments: cascade.departments,
        sections: cascade.sections,
        subjects: cascade.subjects,
        resolvedSelection: cascade.resolvedSelection,
      },
      officialServerDateIST: getCollegeDateIST(),
      verified_at: new Date().toISOString(),
    });
  });

  // 3B. Principal / Admin Class Allocation Management Endpoint (Real-Time Sync, Conflict Detection, Auto-Enroll & Workload)
  app.post('/api/attendance/allocations', (req, res) => {
    const {
      actorRole,
      actorStaffId,
      actorName,
      actorDepartment,
      action = 'upsert',
      allocation,
      allocationId,
      existingAllocations = [],
      students = [],
      autoEnrollCohort = false,
      ignoreConflicts = false,
    } = req.body || {};

    const canManageAllocations =
      actorRole === 'super_admin' ||
      actorRole === 'principal' ||
      actorRole === 'college_admin' ||
      actorRole === 'hod';

    if (!canManageAllocations) {
      return res.status(403).json({
        error: `Access Denied: Role '${actorRole}' is not authorized to modify official professor class allocations. Only Principal, College Admin, Super Admin, or HOD may update allocations.`,
      });
    }

    const nowIso = new Date().toISOString();

    if (action === 'delete') {
      if (!allocationId) {
        return res.status(400).json({ error: 'allocationId is required to delete a class allocation.' });
      }
      const remaining = (existingAllocations || []).filter((a: any) => a.id !== allocationId);
      return res.json({
        success: true,
        action: 'delete',
        deletedId: allocationId,
        allocations: remaining,
        workloadSummaries: computeProfessorWorkloadSummary(remaining),
        updatedBy: actorName || actorStaffId || actorRole,
        timestamp: nowIso,
      });
    }

    if (action === 'toggle_active') {
      if (!allocationId) {
        return res.status(400).json({ error: 'allocationId is required to toggle class allocation status.' });
      }
      const list = Array.isArray(existingAllocations) ? [...existingAllocations] : [];
      const targetIdx = list.findIndex((a: any) => a.id === allocationId);
      if (targetIdx < 0) {
        return res.status(404).json({ error: `Class allocation '${allocationId}' not found.` });
      }
      const current = normalizeClassAllocation(list[targetIdx]);
      const toggled = normalizeClassAllocation({
        ...current,
        active: !current.active,
        updated_at: nowIso,
        updated_by: actorName || actorStaffId || actorRole,
      });
      list[targetIdx] = toggled;
      return res.json({
        success: true,
        action: 'toggle_active',
        allocation: toggled,
        allocations: list,
        workloadSummaries: computeProfessorWorkloadSummary(list),
        updatedBy: actorName || actorStaffId || actorRole,
        timestamp: nowIso,
      });
    }

    if (!allocation || !allocation.course_id || !allocation.professor_id || !allocation.program || !allocation.semester) {
      return res.status(400).json({
        error: 'Incomplete class allocation: course_id, professor_id, program, academic_year, year_of_study, semester, and section are required.',
      });
    }

    if (actorRole === 'hod' && actorDepartment && allocation.department && allocation.department !== actorDepartment) {
      return res.status(403).json({
        error: `Department Scope Violation: HOD (${actorDepartment}) cannot assign classes for ${allocation.department}.`,
      });
    }

    const normalized = normalizeClassAllocation({
      ...allocation,
      id: allocation.id || `alloc-${Date.now()}`,
      allocation_code: allocation.allocation_code || `ALLOC-2026-${Math.floor(100 + Math.random() * 900)}`,
      active: allocation.active ?? true,
      updated_at: nowIso,
      updated_by: actorName || actorStaffId || actorRole,
    });

    const conflicts = detectClassAllocationConflicts({
      candidate: normalized,
      existingAllocations: Array.isArray(existingAllocations) ? existingAllocations : [],
    });

    if (action === 'check_conflicts') {
      return res.json({
        success: true,
        action: 'check_conflicts',
        conflicts,
        hasBlockingConflicts: conflicts.some((c) => c.severity === 'error'),
      });
    }

    if (!ignoreConflicts && conflicts.some((c) => c.severity === 'error')) {
      return res.status(409).json({
        error: conflicts[0].message,
        conflicts,
      });
    }

    const list = Array.isArray(existingAllocations) ? [...existingAllocations] : [];
    const idx = list.findIndex((a: any) => a.id === normalized.id);
    if (idx >= 0) {
      list[idx] = normalized;
    } else {
      list.unshift(normalized);
    }

    let autoEnrollResult:
      | {
          updatedStudents: any[];
          newlyEnrolledCount: number;
          matchedCohortCount: number;
          enrolledStudentIds: string[];
        }
      | undefined;

    if (autoEnrollCohort && Array.isArray(students) && students.length > 0) {
      autoEnrollResult = autoEnrollCohortStudentsForAllocation({
        students,
        allocation: normalized,
      });
    }

    return res.json({
      success: true,
      action: 'upsert',
      allocation: normalized,
      allocations: list,
      conflicts,
      workloadSummaries: computeProfessorWorkloadSummary(list),
      ...(autoEnrollResult
        ? {
            updatedStudents: autoEnrollResult.updatedStudents,
            autoEnrollSummary: {
              newlyEnrolledCount: autoEnrollResult.newlyEnrolledCount,
              matchedCohortCount: autoEnrollResult.matchedCohortCount,
              enrolledStudentIds: autoEnrollResult.enrolledStudentIds,
            },
          }
        : {}),
      updatedBy: actorName || actorStaffId || actorRole,
      timestamp: nowIso,
    });
  });

  // 3C. Principal / Admin Student Subject Enrolment Category Toggle (Core <-> Elective)
  app.post('/api/attendance/student-enrolment-category', (req, res) => {
    const {
      actorRole,
      actorStaffId,
      actorName,
      student,
      courseId,
      courseCode,
      courseName,
      newCategory,
      academicYear,
      yearOfStudy,
      semester,
      section,
    } = req.body || {};

    if (!student || !courseId || !newCategory) {
      return res.status(400).json({
        error: 'student, courseId, and newCategory ("Core" | "Elective") are required.',
      });
    }

    const result = toggleStudentSubjectEnrolmentCategory({
      actorRole,
      student,
      courseId,
      courseCode,
      courseName,
      newCategory,
      academicYear,
      yearOfStudy,
      semester,
      section,
    });

    if (!result.authorized || !result.updatedStudent) {
      return res.status(result.status).json({
        error: result.error || 'Unauthorized subject enrolment category update.',
      });
    }

    return res.json({
      success: true,
      student: result.updatedStudent,
      student_id: result.updatedStudent.student_id,
      course_id: courseId,
      previousCategory: result.previousCategory,
      newCategory: result.newCategory,
      updatedBy: actorName || actorStaffId || actorRole,
      timestamp: new Date().toISOString(),
    });
  });

  // 3. Professor-Controlled Attendance Submission (Trusted Server Date IST + 8-Level Class Allocation Check + Duplicate Prevention)
  app.post('/api/attendance/submit', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.attendance.submission');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const {
      actorRole,
      actorStaffId,
      courseId,
      classDate,
      academicYear,
      programId,
      program,
      yearOfStudy,
      semester,
      department,
      section,
      allocationId,
      studentIds = [],
      records = [],
      students = [],
      courses = [],
      classAllocations = [],
      existingRecords = [],
      preventDuplicateSubmission = true,
    } = req.body || {};

    const centralState = getCentralAttendanceCourseSyncState();
    const effectiveStudents =
      Array.isArray(students) && students.length > 0 ? students : centralState.students;
    const effectiveCourses =
      Array.isArray(courses) && courses.length > 0 ? courses : centralState.courses;
    const effectiveAllocations =
      Array.isArray(classAllocations) && classAllocations.length > 0
        ? classAllocations
        : centralState.classAllocations;
    const effectiveExistingRecords =
      Array.isArray(existingRecords) && existingRecords.length > 0
        ? existingRecords
        : centralState.attendanceRecords;

    const validation = validateProfessorAttendanceSubmission({
      actorRole,
      actorStaffId,
      courseId,
      classDate,
      academicYear,
      program,
      yearOfStudy,
      semester,
      section,
      allocationId,
      studentIds,
      students: effectiveStudents,
      courses: effectiveCourses,
      classAllocations: effectiveAllocations,
      existingRecords: effectiveExistingRecords,
      serverNow: new Date(),
    });

    if (!validation.authorized) {
      return res.status(validation.status).json({
        error: validation.error,
        officialServerDateIST: validation.officialServerDateIST,
      });
    }

    const matchedAlloc = validation.allocation;
    const sessionId = matchedAlloc
      ? `${matchedAlloc.id}:${validation.officialServerDateIST}`
      : `${courseId}:${validation.officialServerDateIST}`;

    let persistedRecords: any[] = [];
    if (matchedAlloc && (studentIds.length > 0 || (Array.isArray(records) && records.length > 0))) {
      const saveResult = recordAttendanceSubmissionBackend({
        actorStaffId: actorStaffId || matchedAlloc.professor_id,
        allocation: {
          ...matchedAlloc,
          program_id: matchedAlloc.program_id || programId,
          program: matchedAlloc.program || program || matchedAlloc.course_name,
          department: matchedAlloc.department || department || 'School of Computing',
        },
        classDate: validation.officialServerDateIST,
        sessionId,
        studentIds,
        records: Array.isArray(records) && records.length > 0 ? records : undefined,
        preventDuplicateSubmission: Boolean(preventDuplicateSubmission),
      });

      if (!saveResult.success) {
        return res.status(saveResult.status).json({
          error: saveResult.error,
          errorCode: saveResult.errorCode,
          officialServerDateIST: validation.officialServerDateIST,
        });
      }
      persistedRecords = saveResult.savedRecords || [];
    }

    return res.json({
      success: true,
      officialServerDateIST: validation.officialServerDateIST,
      course_id: validation.course?.id || matchedAlloc?.course_id || courseId,
      subject_id: matchedAlloc?.course_id || validation.course?.id || courseId,
      course_code: validation.course?.course_code || matchedAlloc?.course_code,
      subject_code: matchedAlloc?.course_code || validation.course?.course_code,
      program_id: matchedAlloc?.program_id || programId,
      program: matchedAlloc?.program || program,
      department: matchedAlloc?.department || department,
      allocation_id: matchedAlloc?.id,
      session_id: sessionId,
      academic_year: matchedAlloc?.academic_year || academicYear || '2026-2027',
      year_of_study: matchedAlloc?.year_of_study || yearOfStudy,
      semester: matchedAlloc?.semester || semester,
      section: matchedAlloc?.section || section,
      professor_id: actorStaffId || matchedAlloc?.professor_id,
      saved_records: persistedRecords,
      verified_at: new Date().toISOString(),
    });
  });

  // 4. Exceptional Backdated Attendance Correction Request (Professor -> Principal Queue)
  app.post('/api/attendance/correction-request', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.attendance.corrections');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const {
      actorRole,
      actorStaffId,
      studentId,
      courseId,
      classDate,
      oldStatus,
      newStatus,
      reason,
    } = req.body || {};

    const validation = validateAttendanceCorrectionRequest({
      actorRole,
      actorStaffId,
      studentId,
      courseId,
      classDate,
      oldStatus,
      newStatus,
      reason,
    });

    if (!validation.authorized) {
      return res.status(validation.status).json({ error: validation.error });
    }

    return res.json({
      success: true,
      correction_code: `ATT-CORR-2026-${Math.floor(100 + Math.random() * 900)}`,
      status: 'Pending Principal Approval',
      timestamp: new Date().toISOString(),
    });
  });

  // 5. Principal-Authorized Backdated Attendance Correction Review
  app.post('/api/attendance/correction-review', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.attendance.corrections');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const {
      actorRole,
      decision,
      correctionRequest,
      existingRecord,
      reviewerId,
      reviewerName,
      reviewRemarks,
    } = req.body || {};

    const validation = validateAttendanceCorrectionReview({
      actorRole,
      decision,
      correctionRequest,
      existingRecord,
      reviewerId,
      reviewerName,
      reviewRemarks,
    });

    if (!validation.authorized) {
      return res.status(validation.status).json({ error: validation.error });
    }

    return res.json({
      success: true,
      updatedRequest: validation.updatedRequest,
      updatedAttendanceRecord: validation.updatedAttendanceRecord,
      auditMetadata: validation.auditMetadata,
      timestamp: new Date().toISOString(),
    });
  });

  // 6. Student Profile Photo Upload Validation & Pending Approval Submission
  app.post('/api/student/photo-upload', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.profile.photo_upload');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const {
      actorRole,
      actorId,
      targetStudentId,
      photoUrl,
      mimeType,
      fileSizeBytes,
    } = req.body || {};

    const validation = validateStudentPhotoSubmission({
      actorRole,
      actorId,
      targetStudentId,
      photoUrl,
      mimeType,
      fileSizeBytes,
    });

    if (!validation.authorized) {
      return res.status(validation.status).json({ error: validation.error });
    }

    return res.json({
      success: true,
      requiresApproval: validation.requiresApproval,
      photo_approval_status: validation.resultingStatus,
      request_code: `PHT-REQ-2026-${Math.floor(100 + Math.random() * 900)}`,
      timestamp: new Date().toISOString(),
    });
  });

  // 7. Admin/Principal Student Photo Approval Review
  app.post('/api/admin/photo-review', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.profile.photo_approval');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const {
      actorRole,
      decision,
      student,
      request,
      reviewerId,
      reviewerName,
      rejectionReason,
    } = req.body || {};

    const validation = validatePhotoApprovalReview({
      actorRole,
      decision,
      student,
      request,
      reviewerId,
      reviewerName,
      rejectionReason,
    });

    if (!validation.authorized) {
      return res.status(validation.status).json({ error: validation.error });
    }

    return res.json({
      success: true,
      updatedStudent: validation.updatedStudent,
      updatedRequest: validation.updatedRequest,
      timestamp: new Date().toISOString(),
    });
  });

  // 8. Student Fee Payment Submission (Always 'Payment Submitted / Pending Verification')
  app.post('/api/fees/submit-payment', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.fees.payment_submission');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const {
      actorRole,
      actorId,
      invoice,
      paymentMethod,
      transactionReference,
      payerIdentifier,
      proofUrl,
      existingReceipts = [],
      allInvoices = [],
    } = req.body || {};

    const validation = validateStudentFeePaymentSubmission({
      actorRole,
      actorId,
      invoice,
      paymentMethod,
      transactionReference,
      payerIdentifier,
      proofUrl,
      existingReceipts,
      allInvoices,
    });

    if (!validation.authorized) {
      return res.status(validation.status).json({ error: validation.error });
    }

    return res.json({
      success: true,
      updatedInvoice: validation.updatedInvoice,
      submission: validation.submission,
      timestamp: new Date().toISOString(),
    });
  });

  // 9. Finance / Accounts / Admin Official Fee Payment Verification
  app.post('/api/fees/verify-payment', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.fees.verification');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const {
      actorRole,
      verifierId,
      verifierName,
      invoice,
      decision,
      remarks,
      existingReceipts = [],
    } = req.body || {};

    const validation = validateFinanceFeeVerification({
      actorRole,
      verifierId,
      verifierName,
      invoice,
      decision,
      remarks,
      existingReceipts,
    });

    if (!validation.authorized) {
      return res.status(validation.status).json({ error: validation.error });
    }

    return res.json({
      success: true,
      updatedInvoice: validation.updatedInvoice,
      receipt: validation.receipt,
      timestamp: new Date().toISOString(),
    });
  });

  // 10. Professor / Examination Authority Marks Submission
  app.post('/api/exams/submit-marks', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.exams.marks_entry');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const {
      actorRole,
      actorStaffId,
      actorName,
      studentId,
      studentName,
      courseId,
      semester,
      internalMarks,
      midtermMarks,
      finalMarks,
      courses = [],
      classAllocations = [],
      publishImmediately = false,
    } = req.body || {};

    const validation = validateExamMarksSubmission({
      actorRole,
      actorStaffId,
      actorName,
      studentId,
      studentName,
      courseId,
      semester,
      internalMarks,
      midtermMarks,
      finalMarks,
      courses,
      classAllocations,
      publishImmediately,
    });

    if (!validation.authorized) {
      return res.status(validation.status).json({ error: validation.error });
    }

    return res.json({
      success: true,
      gradeRecord: validation.gradeRecord,
      timestamp: new Date().toISOString(),
    });
  });

  // 11. Official Examination Result Publication
  app.post('/api/exams/publish-results', (req, res) => {
    const featCheck = enforceServerFeatureEnabled('feature.exams.result_publication');
    if (!featCheck.allowed) {
      return res.status(featCheck.status).json({ error: featCheck.error, featureDisabled: true });
    }
    const { actorRole, actorName } = req.body || {};
    const validation = validateExamResultPublication({ actorRole, actorName });
    if (!validation.authorized) {
      return res.status(validation.status).json({ error: validation.error });
    }
    return res.json({
      success: true,
      published_by: actorName,
      published_at: new Date().toISOString(),
    });
  });

  // ============================================================================
  // Super Admin Feature Control Center Trusted Backend Endpoints
  // ============================================================================

  // 12. Fetch Authoritative Feature Control Configuration, Snapshots & Audit Trail
  app.get('/api/feature-control/config', (_req, res) => {
    if (serverConfigLoadFailureSimulated) {
      return res.status(503).json({
        error: 'Configuration service unavailable (Simulated Fail-Closed State).',
        failClosed: true,
      });
    }
    serverFeatureFlags = normalizeFeatureFlagsMap(serverFeatureFlags);
    return res.json({
      success: true,
      flags: serverFeatureFlags,
      snapshots: serverSnapshots,
      auditLogs: serverFeatureAuditLogs,
      timestamp: new Date().toISOString(),
    });
  });

  // 13. Update Single or Multiple Feature Flags (Strictly Super Admin Only)
  app.post('/api/feature-control/update', (req, res) => {
    const {
      actorRole,
      actorId = 'SUPER-ADMIN-01',
      actorName = 'Samarth Jaiswal (Super Admin)',
      actorEmail,
      updates = [],
      reason = 'Updated via Super Admin Feature Control Center',
      actionType = 'SINGLE_TOGGLE',
    } = req.body || {};

    const result = validateAndApplyFeatureControlUpdates({
      actorRole,
      actorId,
      actorName,
      actorEmail,
      currentFlags: serverFeatureFlags,
      updates,
      reason,
      actionType,
    });

    if (!result.authorized || !result.updatedFlags || !result.auditEntry) {
      return res.status(result.status).json({ error: result.error });
    }

    serverFeatureFlags = result.updatedFlags;
    const snapId = `SNAP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const snapshot: FeatureConfigurationSnapshot = {
      id: snapId,
      snapshotCode: `CFG-SNAP-2026-${String(serverSnapshots.length + 1).padStart(3, '0')}`,
      label: req.body?.createSnapshotLabel || `v1.${serverSnapshots.length} (${new Date().toLocaleTimeString('en-IN')})`,
      versionLabel: `v1.${serverSnapshots.length} (${new Date().toLocaleTimeString('en-IN')})`,
      createdAt: new Date().toISOString(),
      createdBy: actorId,
      createdByName: actorName,
      reason,
      flags: normalizeFeatureFlagsMap(serverFeatureFlags),
    };
    serverSnapshots.unshift(snapshot);
    if (serverSnapshots.length > 25) serverSnapshots.pop();

    const auditWithSnap: FeatureControlAuditEntry = {
      ...result.auditEntry,
      snapshotId: snapId,
    };
    serverFeatureAuditLogs.unshift(auditWithSnap);

    return res.json({
      success: true,
      flags: serverFeatureFlags,
      changes: result.changes || [],
      affectedDependents: result.affectedDependents || [],
      auditEntry: auditWithSnap,
      snapshot,
      snapshots: serverSnapshots,
      timestamp: new Date().toISOString(),
    });
  });

  // 14. Reset Module Category or All Non-Core Features to Defaults (Super Admin Only)
  app.post('/api/feature-control/reset-module', (req, res) => {
    const {
      actorRole,
      actorId = 'SUPER-ADMIN-01',
      actorName = 'Samarth Jaiswal (Super Admin)',
      category,
      reason = 'Reset module to institutional defaults',
    } = req.body || {};

    if (actorRole !== 'super_admin') {
      return res.status(403).json({
        error: `Access Denied: Only an authenticated Super Admin can reset feature configurations (Role '${actorRole}' blocked).`,
      });
    }

    const defaults = buildDefaultFeatureFlagsMap();
    const updates = Object.values(defaults)
      .filter((item) => !category || category === 'ALL' || item.category === category)
      .map((item) => ({
        featureId: item.id,
        enabled: item.enabled,
        visible: item.visible,
        roleVisibility: item.roleVisibility,
        maintenanceUntil: null,
      }));

    const result = validateAndApplyFeatureControlUpdates({
      actorRole,
      actorId,
      actorName,
      currentFlags: serverFeatureFlags,
      updates,
      reason,
      actionType: 'MODULE_RESET',
    });

    if (!result.authorized || !result.updatedFlags || !result.auditEntry) {
      return res.status(result.status).json({ error: result.error });
    }

    serverFeatureFlags = result.updatedFlags;
    const snapId = `SNAP-RST-${Date.now()}`;
    const snapshot: FeatureConfigurationSnapshot = {
      id: snapId,
      snapshotCode: `CFG-SNAP-2026-${String(serverSnapshots.length + 1).padStart(3, '0')}`,
      label: `Reset ${category || 'All'}`,
      versionLabel: `v1.${serverSnapshots.length} (Reset ${category || 'All'})`,
      createdAt: new Date().toISOString(),
      createdBy: actorId,
      createdByName: actorName,
      reason,
      flags: normalizeFeatureFlagsMap(serverFeatureFlags),
    };
    serverSnapshots.unshift(snapshot);
    serverFeatureAuditLogs.unshift({ ...result.auditEntry, snapshotId: snapId });

    return res.json({
      success: true,
      flags: serverFeatureFlags,
      changes: result.changes || [],
      auditEntry: result.auditEntry,
      snapshot,
      snapshots: serverSnapshots,
      timestamp: new Date().toISOString(),
    });
  });

  // 15. Restore Previous Feature Configuration Snapshot (Super Admin Only)
  app.post('/api/feature-control/restore-snapshot', (req, res) => {
    const {
      actorRole,
      actorId = 'SUPER-ADMIN-01',
      actorName = 'Samarth Jaiswal (Super Admin)',
      snapshotId,
      reason = 'Restored previous feature configuration snapshot',
    } = req.body || {};

    if (actorRole !== 'super_admin') {
      return res.status(403).json({
        error: `Access Denied: Only an authenticated Super Admin can restore feature snapshots (Role '${actorRole}' blocked).`,
      });
    }

    const targetSnap = serverSnapshots.find((s) => s.id === snapshotId || s.snapshotCode === snapshotId);
    if (!targetSnap) {
      return res.status(404).json({ error: `Snapshot '${snapshotId}' not found.` });
    }

    const updates = Object.values(targetSnap.flags).map((item) => ({
      featureId: item.id,
      enabled: item.enabled,
      visible: item.visible,
      roleVisibility: item.roleVisibility,
      maintenanceUntil: item.maintenanceUntil ?? null,
    }));

    const result = validateAndApplyFeatureControlUpdates({
      actorRole,
      actorId,
      actorName,
      currentFlags: serverFeatureFlags,
      updates,
      reason: `${reason} (${targetSnap.versionLabel || targetSnap.label || targetSnap.id})`,
      actionType: 'SNAPSHOT_RESTORE',
    });

    if (!result.authorized || !result.updatedFlags || !result.auditEntry) {
      return res.status(result.status).json({ error: result.error });
    }

    serverFeatureFlags = result.updatedFlags;
    serverFeatureAuditLogs.unshift({ ...result.auditEntry, snapshotId: targetSnap.id });

    return res.json({
      success: true,
      flags: serverFeatureFlags,
      restoredSnapshot: targetSnap,
      snapshots: serverSnapshots,
      changes: result.changes || [],
      auditEntry: result.auditEntry,
      timestamp: new Date().toISOString(),
    });
  });

  // 16. Evaluate Role Execution & Visibility Permission Server-Side
  app.post('/api/feature-control/evaluate', (req, res) => {
    const { featureId, actorRole } = req.body || {};
    const execResult = canRoleExecuteFeatureAction(
      featureId,
      actorRole,
      serverFeatureFlags,
      serverConfigLoadFailureSimulated
    );
    const visible = isFeatureVisibleForRole(
      featureId,
      actorRole,
      serverFeatureFlags,
      serverConfigLoadFailureSimulated
    );
    const operational = isFeatureOperational(
      featureId,
      serverFeatureFlags,
      serverConfigLoadFailureSimulated
    );

    return res.status(execResult.allowed ? 200 : execResult.status).json({
      featureId,
      actorRole,
      operational,
      visible,
      allowedToExecute: execResult.allowed,
      error: execResult.error,
      timestamp: new Date().toISOString(),
    });
  });

  // 17. Simulate Configuration Load Failure (For Fail-Closed Security Verification)
  app.post('/api/feature-control/simulate-failure', (req, res) => {
    const { actorRole, simulateFailure } = req.body || {};
    if (actorRole !== 'super_admin') {
      return res.status(403).json({ error: 'Only Super Admin can toggle fail-closed simulation.' });
    }
    serverConfigLoadFailureSimulated = Boolean(simulateFailure);
    return res.json({
      success: true,
      configLoadFailureSimulated: serverConfigLoadFailureSimulated,
      timestamp: new Date().toISOString(),
    });
  });

  // 18. University Master Configuration Update Endpoint (Server-Side Validation & RBAC)
  app.post('/api/admin/university/update', (req, res) => {
    const { actorRole, actorStaffId, actorName, university } = req.body || {};
    const canEditSettings =
      actorRole === 'super_admin' || actorRole === 'principal' || actorRole === 'college_admin';

    if (!canEditSettings) {
      return res.status(403).json({
        error: `Access Denied: Role '${actorRole}' is not authorized to modify university master configuration. Only Super Admin, Principal, or College Admin may update settings.`,
      });
    }

    if (
      !university ||
      typeof university !== 'object' ||
      !String(university.name || '').trim() ||
      !String(university.current_term || '').trim() ||
      !String(university.email || '').includes('@')
    ) {
      return res.status(400).json({
        error: 'Validation Error: University official name, current academic term, and a valid registrar email are required.',
      });
    }

    const sanitized = {
      ...university,
      name: String(university.name).trim(),
      campus: String(university.campus || 'Main Campus').trim(),
      current_term: String(university.current_term).trim(),
      tax_id: String(university.tax_id || '').trim(),
      currency: String(university.currency || 'INR').trim(),
      email: String(university.email).trim(),
      phone: String(university.phone || '').trim(),
      address: String(university.address || '').trim(),
    };

    return res.json({
      success: true,
      university: sanitized,
      updatedBy: actorName || actorStaffId || actorRole,
      timestamp: new Date().toISOString(),
    });
  });

  // 19. Institutional Backup & Restore Integrity Validation Endpoint (Super Admin & Principal Only)
  app.post('/api/admin/backup/validate', (req, res) => {
    const { actorRole, actorStaffId, actorName, mode = 'restore', snapshot } = req.body || {};
    const canBackupRestore = actorRole === 'super_admin' || actorRole === 'principal';

    if (!canBackupRestore) {
      return res.status(403).json({
        error: `Access Denied: Role '${actorRole}' is not authorized to execute institutional backup or restore operations. Only Super Admin or Principal may perform backup/restore.`,
      });
    }

    if (
      !snapshot ||
      typeof snapshot !== 'object' ||
      !Array.isArray(snapshot.students) ||
      !Array.isArray(snapshot.courses) ||
      snapshot.students.length === 0
    ) {
      return res.status(400).json({
        error: 'Invalid Backup Payload: Backup snapshot must contain valid non-empty students and courses collections.',
      });
    }

    // Deduplicate students by immutable student_id to guarantee 0 duplicate records on restore
    const seenStudentIds = new Set<string>();
    const deduplicatedStudents: any[] = [];
    let duplicateCount = 0;

    for (const s of snapshot.students) {
      const sid = String(s?.student_id || s?.id || '').trim().toUpperCase();
      if (!sid) {
        return res.status(400).json({
          error: 'Invalid Backup Payload: Every student record in the snapshot must have an official student_id.',
        });
      }
      if (seenStudentIds.has(sid)) {
        duplicateCount++;
        continue;
      }
      seenStudentIds.add(sid);
      deduplicatedStudents.push(s);
    }

    return res.json({
      success: true,
      mode,
      schemaVersion: snapshot.schemaVersion || 'erp_shivaji_v3',
      validatedCounts: {
        students: deduplicatedStudents.length,
        duplicatesRemoved: duplicateCount,
        courses: Array.isArray(snapshot.courses) ? snapshot.courses.length : 0,
        classAllocations: Array.isArray(snapshot.classAllocations) ? snapshot.classAllocations.length : 0,
        attendanceRecords: Array.isArray(snapshot.attendanceRecords) ? snapshot.attendanceRecords.length : 0,
        feeInvoices: Array.isArray(snapshot.feeInvoices) ? snapshot.feeInvoices.length : 0,
        examGrades: Array.isArray(snapshot.examGrades) ? snapshot.examGrades.length : 0,
      },
      deduplicatedStudents,
      verifiedBy: actorName || actorStaffId || actorRole,
      timestamp: new Date().toISOString(),
    });
  });

  // Centralized Course & Programme Registry — Authorized Edit Endpoint (Super Admin, Principal, Authorised Administration Only)
  app.post('/api/courses/update', (req, res) => {
    const {
      actorRole,
      actorId,
      actorName,
      targetType,
      targetId,
      courseName,
      courseCode,
      department,
      durationYears,
      academicYear,
      academicStructure,
      totalSemesters,
      status,
      existingCourses,
      existingPrograms,
    } = req.body || {};

    const entityType: 'course' | 'program' = targetType === 'program' ? 'program' : 'course';
    const fallbackCourse = {
      id: targetId || 'crs-1',
      course_code: courseCode || 'CS-101',
      course_name: courseName || 'Course',
      department: department || 'School of Computing',
      credits: 4,
      instructor: 'Faculty',
      enrolled_count: 0,
      max_capacity: 50,
      schedule: 'Mon/Wed',
      room: '101',
      term: 'Fall 2026',
    };
    const fallbackProgram = {
      id: targetId || 'prog-1',
      code: courseCode || 'BS-CS',
      name: courseName || 'Programme',
      degree_type: 'B.S.' as const,
      department: department || 'School of Computing',
      total_credits: 120,
      tuition_per_credit: 500,
      head_of_department: 'Dean',
      enrolled_students_count: 0,
    };

    const validation = validateCourseUpdateRequest({
      actorRole,
      entityType,
      targetId: String(targetId || ''),
      updates:
        entityType === 'course'
          ? {
              course_name: courseName,
              course_code: courseCode,
              department,
              duration_years: durationYears ? String(durationYears) : undefined,
              academic_year: academicYear,
              academic_structure: academicStructure,
              total_semesters: totalSemesters !== undefined ? Number(totalSemesters) : undefined,
              status,
            }
          : {
              name: courseName,
              code: courseCode,
              department,
              duration_years: durationYears ? String(durationYears) : undefined,
              academic_year: academicYear,
              academic_structure: academicStructure,
              total_semesters: totalSemesters !== undefined ? Number(totalSemesters) : undefined,
              status,
            },
      existingCourses: Array.isArray(existingCourses) ? existingCourses : [fallbackCourse],
      existingPrograms: Array.isArray(existingPrograms) ? existingPrograms : [fallbackProgram],
    });

    if (!validation.authorized || !validation.valid) {
      return res.status(validation.status).json({
        success: false,
        error: validation.error,
      });
    }

    return res.json({
      success: true,
      targetType: entityType,
      targetId,
      synchronizedFields: {
        courseName: String(courseName).trim(),
        courseCode: String(courseCode).trim().toUpperCase(),
        department: String(department).trim(),
        durationYears: durationYears ? String(durationYears) : '4 Years (NEP Honours)',
        academicYear: academicYear || '2026-2027',
        academicStructure: academicStructure || 'semester',
        totalSemesters: totalSemesters !== undefined ? Number(totalSemesters) : 8,
        status: status || 'Active',
      },
      updatedBy: {
        actorId: actorId || 'ADMIN',
        actorName: actorName || actorRole,
        actorRole,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Centralized Course & Programme Registry — Deletion Protection Guard (Blocks Deleting Courses with Enrolled Students)
  app.post('/api/courses/delete-guard', (req, res) => {
    const { actorRole, targetType, targetId, targetName, enrolledCount, students, courses, programs } =
      req.body || {};

    const entityType: 'course' | 'program' = targetType === 'program' ? 'program' : 'course';
    const syntheticCourse = {
      id: String(targetId || 'crs-1'),
      course_code: String(targetId || 'CRS-1').toUpperCase(),
      course_name: String(targetName || 'Course'),
      department: 'School of Computing',
      credits: 4,
      instructor: 'Faculty',
      enrolled_count: Number(enrolledCount || 0),
      max_capacity: 60,
      schedule: 'Mon/Wed',
      room: '101',
      term: 'Fall 2026',
    };

    const guard = validateCourseDeletionGuard({
      actorRole,
      entityType,
      targetId: String(targetId || 'crs-1'),
      students: Array.isArray(students) ? students : [],
      courses: Array.isArray(courses) ? courses : [syntheticCourse],
      programs: Array.isArray(programs) ? programs : [],
    });

    if (!guard.allowed) {
      return res.status(guard.status).json({
        success: false,
        error: guard.error,
        recommendedAction: guard.recommendedAction,
      });
    }

    return res.json({
      success: true,
      targetId,
      deleted: true,
      timestamp: new Date().toISOString(),
    });
  });

  // Centralized Course & Programme Registry — Bulk Student Upload Course Validation Endpoint
  app.post('/api/courses/validate-bulk-import', (req, res) => {
    const { rows, programs, courses } = req.body || {};
    if (!Array.isArray(rows)) {
      return res.status(400).json({ error: 'rows array is required for bulk course validation.' });
    }

    const safePrograms = Array.isArray(programs) ? programs : [];
    const safeCourses = Array.isArray(courses) ? courses : [];

    const results = rows.map((row: any, idx: number) => {
      const check = validateBulkImportCourseAgainstCentralRegistry({
        rawCourseInput: String(row.course || row.course_id || row.raw_course || ''),
        rawDepartmentInput: String(row.department || row.raw_department || ''),
        programs: safePrograms,
        courses: safeCourses,
      });
      return {
        row_number: row.row_number ?? idx + 1,
        student_id: row.student_id || '',
        raw_course: row.course || row.course_id || row.raw_course || '',
        valid: check.valid,
        reason_code: check.reasonCode,
        reason_badge_label: check.reasonBadgeLabel,
        severity: check.severity,
        remediation_hint: check.remediationHint || null,
        expected_registry_spec: check.expectedRegistrySpec || null,
        resolved_course_id: check.canonicalCourseId || null,
        resolved_course_code: check.canonicalCourseCode || null,
        resolved_course_name: check.canonicalCourseName || null,
        department_mismatch_warning: check.departmentMismatchWarning || null,
        recommended_course: check.recommendedCourse || null,
        error: check.error || null,
      };
    });

    const batchAnalysis = analyzeBulkImportCourseBatch({
      rows: rows.map((row: any, idx: number) => ({
        row_number: row.row_number ?? idx + 1,
        student_id: String(row.student_id || ''),
        student_name: String(row.student_name || row.first_name || ''),
        raw_course: String(row.course || row.course_id || row.raw_course || ''),
        raw_department: String(row.department || row.raw_department || ''),
      })),
      programs: safePrograms,
      courses: safeCourses,
    });

    return res.json({
      success: true,
      total_rows: results.length,
      valid_rows: results.filter((r) => r.valid).length,
      invalid_rows: results.filter((r) => !r.valid).length,
      results,
      batch_analysis: batchAnalysis,
      timestamp: new Date().toISOString(),
    });
  });

  // 500-Point Comprehensive Bug, Security, Invariant & Edge-Case Audit Endpoints (plus 100-Point alias)
  app.post('/api/governance/bug-audit-500', (_req, res) => {
    const report = runComprehensive500BugAudit();
    return res.json({
      success: report.failedCount === 0,
      ...report,
    });
  });

  app.get('/api/governance/bug-audit-500', (_req, res) => {
    const report = runComprehensive500BugAudit();
    return res.json({
      success: report.failedCount === 0,
      ...report,
    });
  });

  app.post('/api/governance/bug-audit-100', (_req, res) => {
    const report = runComprehensive100BugAudit();
    return res.json({
      success: report.failedCount === 0,
      ...report,
    });
  });

  app.get('/api/governance/bug-audit-100', (_req, res) => {
    const report = runComprehensive100BugAudit();
    return res.json({
      success: report.failedCount === 0,
      ...report,
    });
  });

  // Security Audit Timeline & Diagnostic Incident Dossier Endpoints
  let serverTimelineIncidents = buildInitialSecurityAuditTimelineIncidents();

  app.get('/api/governance/security-audit-timeline', (_req, res) => {
    const summary = computeSecurityTimelineSummary(serverTimelineIncidents);
    return res.json({
      success: true,
      summary,
      incidents: serverTimelineIncidents,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/governance/security-audit-timeline/simulate', (req, res) => {
    const { domain } = req.body || {};
    const simulated = createSimulatedSecurityIncident(
      serverTimelineIncidents,
      domain || 'STUDENT_PORTAL_RBAC'
    );
    serverTimelineIncidents = [simulated, ...serverTimelineIncidents];
    const summary = computeSecurityTimelineSummary(serverTimelineIncidents);
    return res.json({
      success: true,
      simulatedIncident: simulated,
      summary,
      incidents: serverTimelineIncidents,
    });
  });

  app.post('/api/governance/security-audit-timeline/resolve', (req, res) => {
    const { incidentId, actorId, actorName, actorRole, actorDepartment, resolutionNote } =
      req.body || {};
    const target = serverTimelineIncidents.find((i) => i.incidentId === incidentId);
    if (!target) {
      return res.status(404).json({
        success: false,
        error: `Security Audit Timeline incident '${incidentId}' not found.`,
      });
    }

    const { updatedIncident, signedAuditEntry } = resolveOrUpdateSecurityIncident({
      incident: target,
      actorId: actorId || 'SUPER-ADMIN-01',
      actorName: actorName || 'Samarth Jaiswal',
      actorRole: actorRole || 'super_admin',
      actorDepartment: actorDepartment || 'University ERP Governance & Security Cell',
      resolutionNote:
        resolutionNote || `Verified resolution and regression guard for ${target.checkId}.`,
      markResolved: true,
    });

    serverTimelineIncidents = serverTimelineIncidents.map((item) =>
      item.incidentId === updatedIncident.incidentId ? updatedIncident : item
    );

    const summary = computeSecurityTimelineSummary(serverTimelineIncidents);
    return res.json({
      success: true,
      updatedIncident,
      signedAuditEntry,
      summary,
      incidents: serverTimelineIncidents,
    });
  });

  // Full-Stack Codebase Health & Bug Scanner API Endpoints
  app.post('/api/governance/codebase-health-scan', (_req, res) => {
    const report = runFullStackCodebaseHealthScan();
    return res.json({
      success: true,
      ...report,
    });
  });

  app.post('/api/governance/codebase-health-scan/sync-timeline', (req, res) => {
    const { findingCode, actorId, actorName, actorRole, actorDepartment } = req.body || {};
    const report = runFullStackCodebaseHealthScan();

    const targetFindings = findingCode
      ? report.findings.filter((f) => f.findingCode === findingCode)
      : report.findings;

    if (targetFindings.length === 0) {
      return res.status(404).json({ error: `Codebase finding '${findingCode}' not found.` });
    }

    const syncedIncidents = [];
    const signedAuditEntries = [];

    for (const finding of targetFindings) {
      const { incident, signedAuditEntry } = convertFindingToTimelineIncident({
        finding,
        actorId: actorId || 'SUPER-ADMIN-01',
        actorName: actorName || 'Samarth Jaiswal',
        actorRole: actorRole || 'super_admin',
        actorDepartment: actorDepartment || 'University Governance & Codebase QA Cell',
      });
      syncedIncidents.push(incident);
      signedAuditEntries.push(signedAuditEntry);

      const existingIdx = serverTimelineIncidents.findIndex(
        (item) => item.incidentId === incident.incidentId
      );
      if (existingIdx >= 0) {
        serverTimelineIncidents[existingIdx] = incident;
      } else {
        serverTimelineIncidents = [incident, ...serverTimelineIncidents];
      }
    }

    const summary = computeSecurityTimelineSummary(serverTimelineIncidents);
    return res.json({
      success: true,
      syncedCount: syncedIncidents.length,
      syncedIncidents,
      signedAuditEntries,
      summary,
      incidents: serverTimelineIncidents,
    });
  });

  // Server-Side Transactional Batch Remediate Endpoint powered by Gemini 3.8 Flash
  let serverLastBatchTransaction: BatchRemediationTransaction | null = null;
  let serverActiveScanReport = runFullStackCodebaseHealthScan();

  app.post('/api/governance/batch-remediate', async (req, res) => {
    try {
      const {
        findings: incomingFindings,
        actorId = 'SUPER-ADMIN-01',
        actorName = 'Samarth Jaiswal',
        actorRole = 'super_admin',
        actorDepartment = 'University Governance & AI Remediation Cell',
        mode = 'synthesize_and_commit',
        simulateProbeFailureForFindingCode,
        includeCriticalControlDefect = false,
      } = req.body || {};

      // Use incoming findings if provided, or stage non-critical open defects if none are currently open
      let workingReport = serverActiveScanReport;
      if (Array.isArray(incomingFindings) && incomingFindings.length > 0) {
        workingReport = {
          ...serverActiveScanReport,
          findings: incomingFindings as CodebaseBugFinding[],
        };
      }

      let eligibleNonCritical = getEligibleNonCriticalFindings(workingReport.findings);
      if (eligibleNonCritical.length === 0) {
        workingReport = stageNonCriticalOpenBugsForBatch(workingReport, {
          includeCriticalControlDefect: Boolean(includeCriticalControlDefect),
        });
        eligibleNonCritical = getEligibleNonCriticalFindings(workingReport.findings);
      }

      const excludedCriticalCount = workingReport.findings.filter(
        (f) => f.status === 'OPEN_DEFECT' && f.severity === 'critical'
      ).length;

      // Baseline deterministic patches
      const deterministicResult = synthesizeDeterministicBatchPatches(workingReport.findings);
      let synthesizedPatches: BatchRemediationPatchItem[] = deterministicResult.patches;
      let transactionSummary = deterministicResult.transactionSummary;
      let aiModelUsed = 'gemini-3.8-flash';

      const apiKey = process.env.GEMINI_API_KEY;
      if (apiKey && !isTestMode && eligibleNonCritical.length > 0) {
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const promptPayload = eligibleNonCritical.map((f) => ({
            findingCode: f.findingCode,
            moduleName: f.moduleName,
            filePath: f.filePath,
            severity: f.severity,
            title: f.title,
            rootCause: f.rootCause,
            vulnerableBeforeCode: f.vulnerableBeforeCode,
            baselineAfterCode: f.remediatedAfterCode,
            runtimeProbeInput: f.runtimeProbeInput,
            runtimeProbeExpected: f.runtimeProbeExpected,
          }));

          const aiResponse = await ai.models.generateContent({
            model: 'gemini-3.8-flash',
            contents: `Synthesize an atomic, production-grade TypeScript/React batch remediation patch bundle for the following ${eligibleNonCritical.length} non-critical ERP codebase defects at Shivaji College (University of Delhi). Ensure null-safety, numeric boundary clamping, and zero regression.\n\nDefects JSON:\n${JSON.stringify(promptPayload, null, 2)}`,
            config: {
              systemInstruction:
                'You are the Principal Security & Codebase Remediation Engine for Shivaji College ERP. Generate clean, idiomatic TypeScript/React fixes and concise verification summaries for each non-critical finding.',
              temperature: 0.2,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  transactionSummary: {
                    type: Type.STRING,
                    description: 'Overall summary of the atomic non-critical batch remediation.',
                  },
                  patches: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        findingCode: { type: Type.STRING },
                        synthesizedAfterCode: { type: Type.STRING },
                        remediationSummary: { type: Type.STRING },
                        verificationAssertion: { type: Type.STRING },
                      },
                      required: [
                        'findingCode',
                        'synthesizedAfterCode',
                        'remediationSummary',
                        'verificationAssertion',
                      ],
                    },
                  },
                },
                required: ['transactionSummary', 'patches'],
              },
            },
          });

          if (aiResponse.text) {
            const parsed = JSON.parse(aiResponse.text);
            if (parsed && Array.isArray(parsed.patches) && parsed.patches.length > 0) {
              const aiMap = new Map<string, any>();
              for (const item of parsed.patches) {
                if (item?.findingCode) aiMap.set(item.findingCode, item);
              }
              synthesizedPatches = deterministicResult.patches.map((basePatch) => {
                const aiPatch = aiMap.get(basePatch.findingCode);
                if (!aiPatch) return basePatch;
                const finalCode =
                  typeof aiPatch.synthesizedAfterCode === 'string' &&
                  aiPatch.synthesizedAfterCode.trim().length > 0
                    ? aiPatch.synthesizedAfterCode
                    : basePatch.synthesizedAfterCode;
                return {
                  ...basePatch,
                  synthesizedAfterCode: finalCode,
                  remediationSummary: aiPatch.remediationSummary || basePatch.remediationSummary,
                  verificationAssertion:
                    aiPatch.verificationAssertion || basePatch.verificationAssertion,
                  patchHash: computeDeterministicHashHex(
                    `SHIVAJI-BATCH-PATCH|${basePatch.findingCode}|${basePatch.filePath}|${finalCode}`
                  ),
                };
              });
              if (parsed.transactionSummary) {
                transactionSummary = parsed.transactionSummary;
              }
            }
          }
        } catch (aiErr: any) {
          console.warn(
            'Gemini batch remediation fallback to deterministic engine:',
            aiErr?.message || aiErr
          );
        }
      }

      if (mode === 'preview_only') {
        const previewManifestHash = computeDeterministicHashHex(
          `SHIVAJI-BATCH-PREVIEW|${actorId}|${synthesizedPatches
            .map((p) => `${p.findingCode}:${p.patchHash}`)
            .join(',')}`
        );
        return res.json({
          success: true,
          mode: 'preview_only',
          aiModelUsed,
          transactionSummary,
          eligibleCount: synthesizedPatches.length,
          excludedCriticalCount,
          previewManifestHash,
          patches: synthesizedPatches,
          stagedFindings: workingReport.findings,
        });
      }

      // Execute atomic commit + runtime verification probes (with automatic rollback on probe failure)
      const execution = executeTransactionalBatchRemediation({
        currentReport: workingReport,
        currentTimelineIncidents: serverTimelineIncidents,
        patches: synthesizedPatches,
        actorId,
        actorName,
        actorRole,
        actorDepartment,
        aiModelUsed,
        transactionSummary,
        simulateProbeFailureForFindingCode,
      });

      serverActiveScanReport = execution.updatedReport;
      serverTimelineIncidents = execution.updatedTimelineIncidents;
      if (execution.success) {
        serverLastBatchTransaction = execution.transaction;
      }

      const timelineSummary = computeSecurityTimelineSummary(serverTimelineIncidents);

      return res.status(execution.success ? 200 : 422).json({
        success: execution.success,
        rolledBackOnFailure: execution.rolledBackOnFailure,
        aiModelUsed,
        transaction: execution.transaction,
        updatedReport: execution.updatedReport,
        updatedTimelineIncidents: execution.updatedTimelineIncidents,
        timelineSummary,
        signedAuditEntry: execution.signedAuditEntry,
      });
    } catch (error: any) {
      console.error('Batch remediate error:', error);
      return res.status(500).json({
        error: error?.message || 'Failed to execute batch remediation transaction.',
      });
    }
  });

  app.post('/api/governance/batch-remediate/rollback', (req, res) => {
    const {
      transaction: incomingTransaction,
      actorId = 'SUPER-ADMIN-01',
      actorName = 'Samarth Jaiswal',
      actorRole = 'super_admin',
    } = req.body || {};

    const targetTxn = (incomingTransaction || serverLastBatchTransaction) as BatchRemediationTransaction | null;
    if (!targetTxn) {
      return res.status(404).json({
        error: 'No committed batch remediation transaction available to roll back.',
      });
    }

    const rollbackResult = rollbackBatchRemediationTransaction({
      transaction: targetTxn,
      currentReport: serverActiveScanReport,
      actorId,
      actorName,
      actorRole,
    });

    serverActiveScanReport = rollbackResult.restoredReport;
    serverTimelineIncidents = rollbackResult.restoredTimelineIncidents;
    serverLastBatchTransaction = rollbackResult.rolledBackTransaction;

    const timelineSummary = computeSecurityTimelineSummary(serverTimelineIncidents);

    return res.json({
      success: true,
      rolledBackTransaction: rollbackResult.rolledBackTransaction,
      restoredReport: rollbackResult.restoredReport,
      restoredTimelineIncidents: rollbackResult.restoredTimelineIncidents,
      timelineSummary,
      signedAuditEntry: rollbackResult.signedAuditEntry,
    });
  });

  // Backend Gemini AI Academic & University Policy Assistant
  app.post('/api/ai/assistant', async (req, res) => {
    try {
      const { prompt, role, userName, contextSummary } = req.body || {};
      if (!prompt || typeof prompt !== 'string') {
        return res.status(400).json({ error: 'A valid question or prompt is required.' });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction = `You are the official Shivaji College (University of Delhi) ERP Pro Academic & Governance AI Assistant.
Current Authenticated Role: ${role || 'user'} (${userName || 'Campus Member'}).
Role-Scoped Permitted Context Summary: ${contextSummary || 'Standard University of Delhi ordinances, NEP 2020 UGCF curriculum, NAAC Grade A+ accreditation standards, minimum 75% attendance requirement under Ordinance VIII, and strict RBAC privacy.'}

Rules:
1. Respect Role-Based Access Control (RBAC): Only reference data provided in the user's permitted context summary or general University of Delhi / Shivaji College academic, examination, library, hostel, placement, and financial rules. Never fabricate private records of other staff or students.
2. Be concise, structured, and helpful. Use clear headings or bullet points where appropriate.
3. Format monetary figures in Indian Rupees (₹) and reference University of Delhi NEP-UGCF credit/grade point conventions where relevant.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          systemInstruction,
          temperature: 0.4,
        },
      });

      return res.json({
        reply: response.text || 'No response generated.',
        model: 'gemini-3.8-flash',
        timestamp: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('Gemini AI Assistant error:', error);
      return res.status(500).json({
        error: error?.message || 'Failed to generate AI response from server.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production' && !isTestMode) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true' ? true : false,
        watch:
          process.env.DISABLE_HMR === 'true'
            ? null
            : { ignored: ['**/node_modules/**', '**/.git/**', '**/dist/**'] },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (process.env.NODE_ENV === 'production' && !isTestMode) {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  if (!isTestMode) {
    const httpServer = app.listen(PORT, '0.0.0.0', () => {
      console.log(`  ➜  Local:   http://localhost:${PORT}/`);
      console.log(`  ➜  Network: http://0.0.0.0:${PORT}/`);
      console.log(`College ERP Pro server running on http://0.0.0.0:${PORT}`);
    });
    httpServer.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        console.warn(`Port ${PORT} is already in use by an active College ERP server instance.`);
      } else {
        console.error('Server listen error:', err);
      }
    });
  }

  return app;
}

export { startServer };

const isDirectEntryPoint = process.env.ERP_TEST_MODE !== 'true';

if (isDirectEntryPoint) {
  startServer().catch((err) => {
    console.error('Failed to start College ERP server:', err);
    process.exit(1);
  });
}

