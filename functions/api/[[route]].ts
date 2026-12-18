/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cloudflare Pages Function — Catch-All Edge API Router (`/api/*`)
 * Provides 100% Web-Standard Request/Response Edge parity for Shivaji College (University of Delhi) ERP Pro.
 */

import {
  calculateVerifiedStudentAttendance,
  calculateVerifiedTranscriptMetrics,
  computeDependentAttendanceFilterCascade,
  getCollegeDateIST,
  resolveProfessorAssignedAllocations,
  resolveStudentPortalProfile,
  validateAttendanceFilterSelection,
  validateExamMarksSubmission,
  validateFinanceFeeVerification,
  validateProfessorAttendanceSubmission,
  validateStudentFeePaymentSubmission,
  validateStudentSelfProfileUpdate,
} from '../../src/services/studentPortalGovernance';
import {
  buildDefaultFeatureFlagsMap,
  FeatureConfigurationSnapshot,
  FeatureControlAuditEntry,
  FeatureControlItem,
  FRIENDLY_FEATURE_UNAVAILABLE_MESSAGE,
  isFeatureOperational,
  validateAndApplyFeatureControlUpdates,
} from '../../src/services/featureControlRegistry';
import { runComprehensive100BugAudit } from '../../src/services/bugAudit100Service';
import {
  buildInitialSecurityAuditTimelineIncidents,
  computeSecurityTimelineSummary,
  createSimulatedSecurityIncident,
  resolveOrUpdateSecurityIncident,
} from '../../src/services/securityAuditTimelineService';
import {
  BatchRemediationTransaction,
  CodebaseBugFinding,
  convertFindingToTimelineIncident,
  executeTransactionalBatchRemediation,
  getEligibleNonCriticalFindings,
  rollbackBatchRemediationTransaction,
  runFullStackCodebaseHealthScan,
  stageNonCriticalOpenBugsForBatch,
  synthesizeDeterministicBatchPatches,
} from '../../src/services/codebaseHealthScannerService';
import { buildCloudflareReadinessReport } from '../../src/services/cloudflareDeployService';
import { computeDeterministicHashHex } from '../../src/utils/auditLogger';

export interface CloudflarePagesEnv {
  GEMINI_API_KEY?: string;
  ERP_ENV?: string;
  INSTITUTION_NAME?: string;
  INSTITUTION_CODE?: string;
  FIRESTORE_DATABASE_ID?: string;
}

export interface CloudflarePagesContext {
  request: Request & { cf?: { colo?: string; country?: string } };
  env?: CloudflarePagesEnv;
  params?: { route?: string | string[] };
  waitUntil?: (promise: Promise<unknown>) => void;
  next?: () => Promise<Response>;
}

const EDGE_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Actor-Role, X-Actor-Id',
  'X-ERP-Edge-Runtime': 'Cloudflare-Pages-Functions',
  'X-Content-Type-Options': 'nosniff',
};

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...EDGE_CORS_HEADERS,
      ...(extraHeaders || {}),
    },
  });
}

async function parseJsonBody(request: Request): Promise<any> {
  try {
    const text = await request.text();
    if (!text) return {};
    return JSON.parse(text);
  } catch {
    return {};
  }
}

// Edge Isolate State
let edgeFeatureFlags: Record<string, FeatureControlItem> = buildDefaultFeatureFlagsMap();
const edgeSnapshots: FeatureConfigurationSnapshot[] = [
  {
    id: 'snap-edge-baseline',
    snapshotCode: 'CFG-SNAP-EDGE-001',
    label: 'Cloudflare Edge Production Baseline (All 21 Modules Operational)',
    versionLabel: 'v1.0 (Edge Default)',
    createdAt: '2026-10-28T09:00:00.000Z',
    createdBy: 'SUPER-ADMIN-01',
    createdByName: 'Samarth Jaiswal (Super Admin)',
    reason: 'Initial Cloudflare Edge baseline institutional feature configuration',
    flags: buildDefaultFeatureFlagsMap(),
  },
];
const edgeFeatureAuditLogs: FeatureControlAuditEntry[] = [];
let edgeTimelineIncidents = buildInitialSecurityAuditTimelineIncidents();
let edgeActiveScanReport = runFullStackCodebaseHealthScan();
let edgeLastBatchTransaction: BatchRemediationTransaction | null = null;

const AUTHORIZED_ORGANIZATIONS: Record<string, string[]> = {
  super_admin: ['ORG-DU-SHIVAJI', 'ORG-DU-NORTH-CAMPUS'],
  principal: ['ORG-DU-SHIVAJI'],
  college_admin: ['ORG-DU-SHIVAJI'],
  staff: ['ORG-DU-SHIVAJI'],
  hod: ['ORG-DU-SHIVAJI'],
};

export const onRequest = async (context: CloudflarePagesContext): Promise<Response> => {
  const { request, env } = context;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: EDGE_CORS_HEADERS });
  }

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const colo = request.cf?.colo ? `${request.cf.colo} (Cloudflare Edge)` : 'DEL (New Delhi Cloudflare Edge)';

  // 1. GET /api/health
  if (method === 'GET' && pathname === '/api/health') {
    return jsonResponse({
      status: 'ok',
      service: env?.INSTITUTION_NAME || 'Shivaji College (University of Delhi) ERP Pro',
      runtime: 'cloudflare-pages-edge',
      edgeColo: colo,
      firestoreDatabaseId:
        env?.FIRESTORE_DATABASE_ID ||
        'ai-studio-shivajicollegeer-2f1060ed-2329-413f-80bb-8ece045b49b0',
      timestamp: new Date().toISOString(),
    });
  }

  // 1B. GET /api/live-status
  if (method === 'GET' && pathname === '/api/live-status') {
    return jsonResponse({
      status: 'live',
      service: env?.INSTITUTION_NAME || 'Shivaji College (University of Delhi) ERP Pro',
      runtime: 'cloudflare-pages-edge',
      edgeColo: colo,
      firestoreProjectId: 'gen-lang-client-0468482154',
      firestoreDatabaseId:
        env?.FIRESTORE_DATABASE_ID ||
        'ai-studio-shivajicollegeer-2f1060ed-2329-413f-80bb-8ece045b49b0',
      sharedAppUrl: 'https://ais-pre-d5nsjlpjhx53muoafemnlg-427088604231.asia-east1.run.app',
      devAppUrl: 'https://ais-dev-d5nsjlpjhx53muoafemnlg-427088604231.asia-east1.run.app',
      cloudflarePagesProject: 'shivaji-college-erp-pro',
      timestamp: new Date().toISOString(),
    });
  }

  // 2. GET /api/cloudflare/readiness
  if (method === 'GET' && pathname === '/api/cloudflare/readiness') {
    const report = buildCloudflareReadinessReport({
      detectedRuntime: 'cloudflare-pages-edge',
      edgeColo: colo,
      geminiEdgeMode: 'REST_FETCH_EDGE_SAFE',
    });
    return jsonResponse({
      success: true,
      report,
      timestamp: new Date().toISOString(),
    });
  }

  // 3. POST /api/security/verify-rbac
  if (method === 'POST' && pathname === '/api/security/verify-rbac') {
    const body = await parseJsonBody(request);
    const { role, staffId, studentId, action, targetOwnerId, targetAssignedStaffId, organizationId } =
      body;

    if (action === 'student_management_admin') {
      const resolvedTargetOrg = organizationId || 'ORG-DU-SHIVAJI';
      const allowed =
        (role === 'super_admin' || role === 'principal') &&
        (AUTHORIZED_ORGANIZATIONS[role] || []).includes(resolvedTargetOrg);
      return jsonResponse(
        {
          authorized: allowed,
          scope: allowed ? 'STUDENT_MANAGEMENT_AUTHORIZED' : 'FORBIDDEN',
          verifiedAt: new Date().toISOString(),
        },
        allowed ? 200 : 403
      );
    }

    const isAdmin = ['super_admin', 'college_admin', 'principal'].includes(role);
    if (isAdmin) {
      return jsonResponse({
        authorized: true,
        scope: 'INSTITUTIONAL_ADMIN',
        verifiedAt: new Date().toISOString(),
      });
    }

    if (role === 'auditor') {
      const readOnlyAllowed = action === 'read' || action === 'export';
      return jsonResponse({
        authorized: readOnlyAllowed,
        scope: 'READ_ONLY_AUDITOR',
        verifiedAt: new Date().toISOString(),
      });
    }

    if (role === 'student' || role === 'parent') {
      const isSelfRecord = Boolean(studentId && targetOwnerId && studentId === targetOwnerId);
      const allowedAction =
        role === 'parent'
          ? ['read', 'pay_fee'].includes(action)
          : ['read', 'pay_fee', 'update_self'].includes(action);
      return jsonResponse({
        authorized: isSelfRecord && allowedAction,
        scope: role === 'parent' ? 'PARENT_WARD_READONLY' : 'STUDENT_SELF_SERVICE',
        verifiedAt: new Date().toISOString(),
      });
    }

    const isAssigned =
      Boolean(staffId) && (staffId === targetAssignedStaffId || staffId === targetOwnerId);
    return jsonResponse({
      authorized: isAssigned,
      scope: 'STAFF_INDIVIDUAL_WORK_ISOLATION',
      verifiedAt: new Date().toISOString(),
    });
  }

  // 4. GET /api/feature-controls or /api/feature-control/config
  if (
    method === 'GET' &&
    (pathname === '/api/feature-controls' || pathname === '/api/feature-control/config')
  ) {
    return jsonResponse({
      success: true,
      flags: edgeFeatureFlags,
      snapshots: edgeSnapshots,
      auditLogs: edgeFeatureAuditLogs,
      timestamp: new Date().toISOString(),
    });
  }

  // 5. POST /api/feature-controls/update or /api/feature-control/update
  if (
    method === 'POST' &&
    (pathname === '/api/feature-controls/update' || pathname === '/api/feature-control/update')
  ) {
    const body = await parseJsonBody(request);
    const result = validateAndApplyFeatureControlUpdates({
      actorRole: body.actorRole,
      actorId: body.actorId || 'SUPER-ADMIN-01',
      actorName: body.actorName || 'Samarth Jaiswal',
      actorEmail: body.actorEmail,
      currentFlags: edgeFeatureFlags,
      updates: body.updates || [],
      reason: body.reason || 'Cloudflare Edge feature flag update',
    });
    if (!result.authorized) {
      return jsonResponse({ error: result.error }, result.status);
    }
    if (result.updatedFlags) {
      edgeFeatureFlags = result.updatedFlags;
    }
    if (result.auditEntry) {
      edgeFeatureAuditLogs.unshift(result.auditEntry);
    }
    return jsonResponse({
      success: true,
      flags: edgeFeatureFlags,
      snapshots: edgeSnapshots,
      auditEntry: result.auditEntry,
      timestamp: new Date().toISOString(),
    });
  }

  // 6. POST /api/student-portal/resolve
  if (method === 'POST' && pathname === '/api/student-portal/resolve') {
    if (!isFeatureOperational('feature.student_portal.dashboard', edgeFeatureFlags, false)) {
      return jsonResponse(
        { error: FRIENDLY_FEATURE_UNAVAILABLE_MESSAGE, featureDisabled: true },
        503
      );
    }
    const body = await parseJsonBody(request);
    const result = resolveStudentPortalProfile({
      actorRole: body.actorRole,
      authenticatedStudentId: body.authenticatedStudentId,
      authenticatedAuthUid: body.authenticatedAuthUid,
      requestedStudentId: body.requestedStudentId,
      students: body.students || [],
    });
    if (!result.authorized || !result.student) {
      return jsonResponse({ error: result.error }, result.status);
    }
    const attendanceSummary = calculateVerifiedStudentAttendance(
      result.student.student_id,
      body.attendanceRecords || []
    );
    const transcriptMetrics = calculateVerifiedTranscriptMetrics(
      result.student.student_id,
      body.examGrades || [],
      result.student.semester
    );
    return jsonResponse({
      success: true,
      student: result.student,
      attendanceSummary,
      transcriptMetrics,
      serverDateIST: getCollegeDateIST(),
      timestamp: new Date().toISOString(),
    });
  }

  // 7. POST /api/student-portal/update-self
  if (method === 'POST' && pathname === '/api/student-portal/update-self') {
    const body = await parseJsonBody(request);
    const validation = validateStudentSelfProfileUpdate({
      actorRole: body.actorRole,
      authenticatedStudentId: body.authenticatedStudentId,
      targetStudentId: body.targetStudentId,
      updates: body.updates || {},
    });
    if (!validation.authorized) {
      return jsonResponse(
        { error: validation.error, blockedFields: validation.blockedFields },
        validation.status
      );
    }
    return jsonResponse({
      success: true,
      sanitizedUpdates: validation.sanitizedUpdates,
      timestamp: new Date().toISOString(),
    });
  }

  // 8. POST /api/attendance/filter-roster
  if (method === 'POST' && pathname === '/api/attendance/filter-roster') {
    const body = await parseJsonBody(request);
    const validation = validateAttendanceFilterSelection({
      actorRole: body.actorRole,
      actorStaffId: body.actorStaffId,
      actorDepartment: body.actorDepartment,
      selection: body.selection || {},
      classAllocations: body.classAllocations || [],
      students: body.students || [],
    });
    if (!validation.authorized) {
      return jsonResponse(
        {
          authorized: false,
          error: validation.error,
          officialServerDateIST: getCollegeDateIST(),
        },
        validation.status
      );
    }
    const assignedAllocations = resolveProfessorAssignedAllocations({
      actorRole: body.actorRole,
      actorStaffId: body.actorStaffId,
      actorDepartment: body.actorDepartment,
      classAllocations: body.classAllocations || [],
    });
    const cascade = computeDependentAttendanceFilterCascade({
      assignedAllocations,
      currentSelection: body.selection || {},
      defaultDateIST: getCollegeDateIST(),
    });
    return jsonResponse({
      success: true,
      authorized: true,
      allocation: validation.allocation,
      matchedAllocation: validation.matchedAllocation || validation.allocation,
      students: validation.enrolledStudents || validation.matchedStudents || [],
      matchedStudents: validation.matchedStudents || validation.enrolledStudents || [],
      cascade,
      officialServerDateIST: getCollegeDateIST(),
      verified_at: new Date().toISOString(),
    });
  }

  // 9. POST /api/attendance/mark or /api/attendance/submit
  if (
    method === 'POST' &&
    (pathname === '/api/attendance/mark' || pathname === '/api/attendance/submit')
  ) {
    const body = await parseJsonBody(request);
    const validation = validateProfessorAttendanceSubmission({
      actorRole: body.actorRole,
      actorStaffId: body.actorStaffId,
      courseId: body.courseId,
      classDate: body.classDate,
      academicYear: body.academicYear,
      program: body.program,
      yearOfStudy: body.yearOfStudy,
      semester: body.semester,
      section: body.section,
      allocationId: body.allocationId,
      studentIds: body.studentIds || body.submittedStudentIds || [],
      students: body.students || [],
      courses: body.courses || [],
      classAllocations: body.classAllocations || [],
      existingRecords: body.existingRecords || [],
      serverNow: new Date(),
    });
    if (!validation.authorized) {
      return jsonResponse(
        { error: validation.error, officialServerDateIST: validation.officialServerDateIST },
        validation.status
      );
    }
    return jsonResponse({
      success: true,
      officialServerDateIST: validation.officialServerDateIST,
      allocation: validation.allocation,
      timestamp: new Date().toISOString(),
    });
  }

  // 10. POST /api/fees/submit-payment
  if (method === 'POST' && pathname === '/api/fees/submit-payment') {
    const body = await parseJsonBody(request);
    const validation = validateStudentFeePaymentSubmission({
      actorRole: body.actorRole,
      actorId: body.actorId,
      invoice: body.invoice,
      paymentMethod: body.paymentMethod,
      transactionReference: body.transactionReference,
      payerIdentifier: body.payerIdentifier,
      proofUrl: body.proofUrl,
      existingReceipts: body.existingReceipts || [],
      allInvoices: body.allInvoices || [],
    });
    if (!validation.authorized) {
      return jsonResponse({ error: validation.error }, validation.status);
    }
    return jsonResponse({
      success: true,
      updatedInvoice: validation.updatedInvoice,
      submission: validation.submission,
      timestamp: new Date().toISOString(),
    });
  }

  // 11. POST /api/fees/verify-payment
  if (method === 'POST' && pathname === '/api/fees/verify-payment') {
    const body = await parseJsonBody(request);
    const validation = validateFinanceFeeVerification({
      actorRole: body.actorRole,
      verifierId: body.verifierId,
      verifierName: body.verifierName,
      invoice: body.invoice,
      decision: body.decision,
      remarks: body.remarks,
      existingReceipts: body.existingReceipts || [],
    });
    if (!validation.authorized) {
      return jsonResponse({ error: validation.error }, validation.status);
    }
    return jsonResponse({
      success: true,
      updatedInvoice: validation.updatedInvoice,
      receipt: validation.receipt,
      timestamp: new Date().toISOString(),
    });
  }

  // 12. POST /api/exams/submit-marks
  if (method === 'POST' && pathname === '/api/exams/submit-marks') {
    const body = await parseJsonBody(request);
    const validation = validateExamMarksSubmission({
      actorRole: body.actorRole,
      actorStaffId: body.actorStaffId,
      actorName: body.actorName || 'Faculty',
      studentId: body.studentId,
      studentName: body.studentName || 'Student',
      courseId: body.courseId,
      semester: body.semester || 'Fall 2026',
      internalMarks: Number(body.internalMarks),
      midtermMarks: Number(body.midtermMarks),
      finalMarks: Number(body.finalMarks),
      courses: body.courses || [],
      classAllocations: body.classAllocations || [],
      publishImmediately: Boolean(body.publishImmediately),
    });
    if (!validation.authorized) {
      return jsonResponse({ error: validation.error }, validation.status);
    }
    return jsonResponse({
      success: true,
      gradeRecord: validation.gradeRecord,
      timestamp: new Date().toISOString(),
    });
  }

  // 13. GET or POST /api/governance/bug-audit-100
  if (pathname === '/api/governance/bug-audit-100') {
    const report = runComprehensive100BugAudit();
    return jsonResponse({
      success: report.failedCount === 0,
      ...report,
    });
  }

  // 14. GET /api/governance/security-audit-timeline
  if (method === 'GET' && pathname === '/api/governance/security-audit-timeline') {
    const summary = computeSecurityTimelineSummary(edgeTimelineIncidents);
    return jsonResponse({
      success: true,
      summary,
      incidents: edgeTimelineIncidents,
      timestamp: new Date().toISOString(),
    });
  }

  // 15. POST /api/governance/security-audit-timeline/simulate
  if (method === 'POST' && pathname === '/api/governance/security-audit-timeline/simulate') {
    const body = await parseJsonBody(request);
    const simulated = createSimulatedSecurityIncident(
      edgeTimelineIncidents,
      body.domain || 'STUDENT_PORTAL_RBAC'
    );
    edgeTimelineIncidents = [simulated, ...edgeTimelineIncidents];
    const summary = computeSecurityTimelineSummary(edgeTimelineIncidents);
    return jsonResponse({
      success: true,
      simulatedIncident: simulated,
      summary,
      incidents: edgeTimelineIncidents,
    });
  }

  // 16. POST /api/governance/security-audit-timeline/resolve
  if (method === 'POST' && pathname === '/api/governance/security-audit-timeline/resolve') {
    const body = await parseJsonBody(request);
    const target = edgeTimelineIncidents.find((i) => i.incidentId === body.incidentId);
    if (!target) {
      return jsonResponse(
        { success: false, error: `Incident '${body.incidentId}' not found.` },
        404
      );
    }
    const { updatedIncident, signedAuditEntry } = resolveOrUpdateSecurityIncident({
      incident: target,
      actorId: body.actorId || 'SUPER-ADMIN-01',
      actorName: body.actorName || 'Samarth Jaiswal',
      actorRole: body.actorRole || 'super_admin',
      actorDepartment: body.actorDepartment || 'University ERP Governance & Security Cell',
      resolutionNote:
        body.resolutionNote || `Verified resolution and regression guard for ${target.checkId}.`,
      markResolved: true,
    });
    edgeTimelineIncidents = edgeTimelineIncidents.map((item) =>
      item.incidentId === updatedIncident.incidentId ? updatedIncident : item
    );
    const summary = computeSecurityTimelineSummary(edgeTimelineIncidents);
    return jsonResponse({
      success: true,
      updatedIncident,
      signedAuditEntry,
      summary,
      incidents: edgeTimelineIncidents,
    });
  }

  // 17. POST /api/governance/codebase-health-scan
  if (method === 'POST' && pathname === '/api/governance/codebase-health-scan') {
    const report = runFullStackCodebaseHealthScan();
    return jsonResponse({
      success: true,
      ...report,
    });
  }

  // 18. POST /api/governance/codebase-health-scan/sync-timeline
  if (method === 'POST' && pathname === '/api/governance/codebase-health-scan/sync-timeline') {
    const body = await parseJsonBody(request);
    const report = runFullStackCodebaseHealthScan();
    const targetFindings = body.findingCode
      ? report.findings.filter((f) => f.findingCode === body.findingCode)
      : report.findings;
    if (targetFindings.length === 0) {
      return jsonResponse({ error: `Finding '${body.findingCode}' not found.` }, 404);
    }
    const syncedIncidents = [];
    const signedAuditEntries = [];
    for (const finding of targetFindings) {
      const { incident, signedAuditEntry } = convertFindingToTimelineIncident({
        finding,
        actorId: body.actorId || 'SUPER-ADMIN-01',
        actorName: body.actorName || 'Samarth Jaiswal',
        actorRole: body.actorRole || 'super_admin',
        actorDepartment: body.actorDepartment || 'University Governance & Codebase QA Cell',
      });
      syncedIncidents.push(incident);
      signedAuditEntries.push(signedAuditEntry);
      const existingIdx = edgeTimelineIncidents.findIndex(
        (item) => item.incidentId === incident.incidentId
      );
      if (existingIdx >= 0) {
        edgeTimelineIncidents[existingIdx] = incident;
      } else {
        edgeTimelineIncidents = [incident, ...edgeTimelineIncidents];
      }
    }
    const summary = computeSecurityTimelineSummary(edgeTimelineIncidents);
    return jsonResponse({
      success: true,
      syncedCount: syncedIncidents.length,
      syncedIncidents,
      signedAuditEntries,
      summary,
      incidents: edgeTimelineIncidents,
    });
  }

  // 19. POST /api/governance/batch-remediate
  if (method === 'POST' && pathname === '/api/governance/batch-remediate') {
    const body = await parseJsonBody(request);
    const {
      findings: incomingFindings,
      actorId = 'SUPER-ADMIN-01',
      actorName = 'Samarth Jaiswal',
      actorRole = 'super_admin',
      actorDepartment = 'University Governance & AI Remediation Cell',
      mode = 'synthesize_and_commit',
      simulateProbeFailureForFindingCode,
      includeCriticalControlDefect = false,
    } = body;

    let workingReport = edgeActiveScanReport;
    if (Array.isArray(incomingFindings) && incomingFindings.length > 0) {
      workingReport = {
        ...edgeActiveScanReport,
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

    const deterministicResult = synthesizeDeterministicBatchPatches(workingReport.findings);
    const synthesizedPatches = deterministicResult.patches;
    const transactionSummary = deterministicResult.transactionSummary;
    const aiModelUsed = 'gemini-3.8-flash';

    if (mode === 'preview_only') {
      const previewManifestHash = computeDeterministicHashHex(
        `SHIVAJI-BATCH-PREVIEW|${actorId}|${synthesizedPatches
          .map((p) => `${p.findingCode}:${p.patchHash}`)
          .join(',')}`
      );
      return jsonResponse({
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

    const execution = executeTransactionalBatchRemediation({
      currentReport: workingReport,
      currentTimelineIncidents: edgeTimelineIncidents,
      patches: synthesizedPatches,
      actorId,
      actorName,
      actorRole,
      actorDepartment,
      aiModelUsed,
      transactionSummary,
      simulateProbeFailureForFindingCode,
    });

    edgeActiveScanReport = execution.updatedReport;
    edgeTimelineIncidents = execution.updatedTimelineIncidents;
    if (execution.success) {
      edgeLastBatchTransaction = execution.transaction;
    }

    const timelineSummary = computeSecurityTimelineSummary(edgeTimelineIncidents);
    return jsonResponse(
      {
        success: execution.success,
        rolledBackOnFailure: execution.rolledBackOnFailure,
        aiModelUsed,
        transaction: execution.transaction,
        updatedReport: execution.updatedReport,
        updatedTimelineIncidents: execution.updatedTimelineIncidents,
        timelineSummary,
        signedAuditEntry: execution.signedAuditEntry,
      },
      execution.success ? 200 : 422
    );
  }

  // 20. POST /api/governance/batch-remediate/rollback
  if (method === 'POST' && pathname === '/api/governance/batch-remediate/rollback') {
    const body = await parseJsonBody(request);
    const targetTxn = (body.transaction || edgeLastBatchTransaction) as BatchRemediationTransaction | null;
    if (!targetTxn) {
      return jsonResponse(
        { error: 'No committed batch remediation transaction available to roll back.' },
        404
      );
    }
    const rollbackResult = rollbackBatchRemediationTransaction({
      transaction: targetTxn,
      currentReport: edgeActiveScanReport,
      actorId: body.actorId || 'SUPER-ADMIN-01',
      actorName: body.actorName || 'Samarth Jaiswal',
      actorRole: body.actorRole || 'super_admin',
    });
    edgeActiveScanReport = rollbackResult.restoredReport;
    edgeTimelineIncidents = rollbackResult.restoredTimelineIncidents;
    edgeLastBatchTransaction = rollbackResult.rolledBackTransaction;
    const timelineSummary = computeSecurityTimelineSummary(edgeTimelineIncidents);
    return jsonResponse({
      success: true,
      rolledBackTransaction: rollbackResult.rolledBackTransaction,
      restoredReport: rollbackResult.restoredReport,
      restoredTimelineIncidents: rollbackResult.restoredTimelineIncidents,
      timelineSummary,
      signedAuditEntry: rollbackResult.signedAuditEntry,
    });
  }

  // 21. POST /api/ai/assistant (Edge-safe Gemini 3.8 Flash REST invocation)
  if (method === 'POST' && pathname === '/api/ai/assistant') {
    const body = await parseJsonBody(request);
    const { prompt, role, userName, contextSummary } = body;
    if (!prompt || typeof prompt !== 'string') {
      return jsonResponse({ error: 'A valid question or prompt is required.' }, 400);
    }

    const apiKey = env?.GEMINI_API_KEY;
    if (apiKey) {
      try {
        const systemInstruction = `You are the official Shivaji College (University of Delhi) ERP Pro Academic & Governance AI Assistant running on Cloudflare Pages Edge.
Current Authenticated Role: ${role || 'user'} (${userName || 'Campus Member'}).
Role-Scoped Permitted Context Summary: ${contextSummary || 'Standard University of Delhi ordinances, NEP 2020 UGCF curriculum, NAAC Grade A+ accreditation standards, minimum 75% attendance requirement under Ordinance VIII, and strict RBAC privacy.'}`;

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(
            apiKey
          )}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': 'aistudio-build',
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemInstruction }] },
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.4 },
            }),
          }
        );

        if (geminiRes.ok) {
          const geminiData: any = await geminiRes.json();
          const replyText =
            geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response generated.';
          return jsonResponse({
            reply: replyText,
            model: 'gemini-3.8-flash',
            runtime: 'cloudflare-pages-edge',
            timestamp: new Date().toISOString(),
          });
        }
      } catch {
        // Fall through to deterministic institutional policy response
      }
    }

    return jsonResponse({
      reply: `### Shivaji College (University of Delhi) Edge Policy Response\n\n- **Authenticated Context**: ${userName || 'Campus Member'} (${(role || 'user').toUpperCase()})\n- **Ordinance VIII Attendance Rule**: Students must maintain a minimum of **75% attendance** across lectures, tutorials, and practicals to be eligible for University Semester Examinations.\n- **NEP-2020 UGCF Credits**: DSC (4 Credits), GE/DSE (4 Credits), SEC/AEC/VAC (2 Credits each) — 22 Credits per semester.\n- **NAAC Accreditation**: Grade A+ (CGPA 3.42) · NIRF Rank #18.`,
      model: 'gemini-3.8-flash-edge-fallback',
      runtime: 'cloudflare-pages-edge',
      timestamp: new Date().toISOString(),
    });
  }

  return jsonResponse(
    {
      error: `Cloudflare Edge Function route not found: ${method} ${pathname}`,
      availableRoutesCount: 18,
    },
    404
  );
};
