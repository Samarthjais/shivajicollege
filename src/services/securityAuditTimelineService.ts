/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Security Audit Timeline & Diagnostic Incident Dossier Service
 * for Shivaji College (University of Delhi) ERP Pro.
 *
 * Tracks detected and resolved bugs and security vulnerabilities with:
 * - Chronological detection and resolution timestamps + MTTR duration
 * - Responsible user attribution (ID, Name, Role, Department)
 * - Original Diagnostic Incident Report dossier (root-cause analysis, before/after guard diff, trigger payload)
 * - Bi-directional links to 100-Bug Diagnostic Audit checks (BUG-CHK-xxx) and SHA-256 Audit Trail entries
 */

import { AuditLogEntry, UserRole } from '../types/erp';
import {
  buildSignedAuditLogEntry,
  computeDeterministicHashHex,
} from '../utils/auditLogger';
import { BugAuditDomainId } from './bugAudit100Service';

export interface DiagnosticIncidentReportDossier {
  reportCode: string;
  affectedModule: string;
  affectedFileOrService: string;
  triggerPayload: string;
  rootCauseAnalysis: string;
  vulnerableBeforeSnippet: string;
  hardenedAfterSnippet: string;
  verificationAssertion: string;
  linkedAuditLogId: string;
  targetReference: string;
  integrityHash: string;
}

export interface IncidentResponsibleActor {
  id: string;
  name: string;
  role: UserRole;
  roleLabel: string;
  department: string;
}

export interface SecurityAuditTimelineIncident {
  incidentId: string;
  checkId: string;
  domain: BugAuditDomainId;
  domainLabel: string;
  category: string;
  title: string;
  severity: 'critical' | 'high' | 'medium';
  status: 'RESOLVED_VERIFIED' | 'DETECTED_OPEN';
  detectedAt: string;
  resolvedAt: string | null;
  resolutionDurationMinutes: number | null;
  resolvedBy: IncidentResponsibleActor;
  resolutionNote: string;
  diagnosticReport: DiagnosticIncidentReportDossier;
}

export interface SecurityAuditTimelineSummary {
  totalIncidents: number;
  resolvedCount: number;
  openCount: number;
  criticalCount: number;
  meanResolutionMinutes: number;
  byDomain: Record<BugAuditDomainId, { total: number; resolved: number; open: number }>;
}

const ROLE_DISPLAY_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  principal: 'Principal',
  college_admin: 'College Admin',
  hod: 'Head of Department',
  faculty: 'Professor / Faculty',
  exam_controller: 'Controller of Examinations',
  accounts: 'Accounts / Bursar',
  librarian: 'Chief Librarian',
  staff: 'Administrative Staff',
  student: 'Student',
  parent: 'Parent / Guardian',
  auditor: 'Statutory Auditor',
};

export function getRoleDisplayLabel(role: UserRole): string {
  return ROLE_DISPLAY_LABELS[role] || role.toUpperCase();
}

function buildDeterministicIncidentHash(incidentId: string, checkId: string, resolvedAt: string): string {
  return computeDeterministicHashHex(`SHIVAJI-SEC-INCIDENT|${incidentId}|${checkId}|${resolvedAt}`);
}

/**
 * Returns the initial chronological list of detected and fixed security/bug incidents
 * across the 4 ERP governance domains.
 */
export function buildInitialSecurityAuditTimelineIncidents(): SecurityAuditTimelineIncident[] {
  const rawIncidents: Array<
    Omit<SecurityAuditTimelineIncident, 'diagnosticReport'> & {
      diagnosticReport: Omit<DiagnosticIncidentReportDossier, 'integrityHash'>;
    }
  > = [
    {
      incidentId: 'INC-2026-012',
      checkId: 'BUG-CHK-086',
      domain: 'AUDIT_HASH_EDGE_CASES',
      domainLabel: 'Domain IV: Firestore Rules, Sync, Audit Hash & Edge-Case Hardening',
      category: 'Financial Edge-Case Hardening',
      title: 'NaN, Infinity, and Negative Quantity/Rate Propagation in Financial & GPA Calculators',
      severity: 'critical',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-30 14:12:05 IST',
      resolvedAt: '2026-10-30 14:26:05 IST',
      resolutionDurationMinutes: 14,
      resolvedBy: {
        id: 'SUPER-ADMIN-01',
        name: 'Samarth Jaiswal',
        role: 'super_admin',
        roleLabel: 'Super Admin',
        department: 'University ERP Governance & Security Cell',
      },
      resolutionNote:
        'Added strict Number.isFinite() and non-negative boundary clamping across calculateLineItemAmount, calculateDocumentTotals, calculateTuitionSemesterTotal, calculateWeightedGPA, and formatCurrency.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-086',
        affectedModule: 'Finance & Academic Calculation Utilities',
        affectedFileOrService: 'src/utils/erpCalculations.ts',
        triggerPayload: 'calculateLineItemAmount(NaN, 500), calculateLineItemAmount(-4, 500), formatCurrency(1500, "INVALID_CURR")',
        rootCauseAnalysis:
          'Arithmetic utilities multiplied raw numeric arguments without checking Number.isFinite() or negative bounds, allowing NaN/Infinity or negative line items to corrupt invoice totals and throwing RangeError on malformed ISO currency strings.',
        vulnerableBeforeSnippet:
          'export function calculateLineItemAmount(qty: number, rate: number): number {\n  return Math.round(qty * rate * 100) / 100;\n}',
        hardenedAfterSnippet:
          'export function calculateLineItemAmount(qty: number, rate: number): number {\n  const q = Number(qty);\n  const r = Number(rate);\n  if (!Number.isFinite(q) || !Number.isFinite(r) || q < 0 || r < 0) return 0;\n  return Math.round(q * r * 100) / 100;\n}',
        verificationAssertion:
          'BUG-CHK-086 & BUG-CHK-091: calculateLineItemAmount returns 0 on NaN/Infinity/negative inputs; formatCurrency safely falls back to INR without throwing RangeError.',
        linkedAuditLogId: 'aud-sec-086',
        targetReference: 'erp_calculations/BUG-CHK-086',
      },
    },
    {
      incidentId: 'INC-2026-011',
      checkId: 'BUG-CHK-083',
      domain: 'AUDIT_HASH_EDGE_CASES',
      domainLabel: 'Domain IV: Firestore Rules, Sync, Audit Hash & Edge-Case Hardening',
      category: 'Date & Leap-Year Hardening',
      title: 'Silent Calendar Rollover on Impossible Dates (2025-02-29 & 31-02-2005) and Excel Serial Dates',
      severity: 'high',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-30 13:40:10 IST',
      resolvedAt: '2026-10-30 13:58:10 IST',
      resolutionDurationMinutes: 18,
      resolvedBy: {
        id: 'SUPER-ADMIN-01',
        name: 'Samarth Jaiswal',
        role: 'super_admin',
        roleLabel: 'Super Admin',
        department: 'University ERP Governance & Security Cell',
      },
      resolutionNote:
        'Implemented normalizeSpreadsheetDateStrict() with Gregorian leap-year validation, per-month day ceiling lookup, DD-MM-YYYY / DD/MM/YYYY parsing, and 5-digit Excel serial number conversion.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-083',
        affectedModule: 'Bulk Student Import & Spreadsheet Date Parser',
        affectedFileOrService: 'src/utils/erpCalculations.ts',
        triggerPayload: 'admission_date="2025-02-29" (non-leap year), dob="31-02-2005", excelSerial=38492',
        rootCauseAnalysis:
          'Standard JavaScript new Date("2025-02-29") silently rolls over to March 1st instead of rejecting impossible calendar dates, and 5-digit Excel serial numbers failed ISO regex checks.',
        vulnerableBeforeSnippet:
          'const parsed = new Date(rawDate);\n// Silently rolled 2025-02-29 over to 2025-03-01 without error',
        hardenedAfterSnippet:
          'const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;\nconst daysInMonths = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];\nif (day < 1 || day > daysInMonths[month - 1]) return { valid: false, normalized: "" };',
        verificationAssertion:
          'BUG-CHK-082, BUG-CHK-083 & BUG-CHK-084: Accepts 29-02-2024 (leap year), rejects 2025-02-29 & 31-02-2005, and converts Excel serial 38492 -> 2005-05-20.',
        linkedAuditLogId: 'aud-sec-083',
        targetReference: 'bulk_import/BUG-CHK-083',
      },
    },
    {
      incidentId: 'INC-2026-010',
      checkId: 'BUG-CHK-049',
      domain: 'STUDENT_PORTAL_RBAC',
      domainLabel: 'Domain II: Student Portal, RBAC & Auth Security Boundaries',
      category: 'Input Validation',
      title: 'Unvalidated Phone Format Accepted in Student Self-Service Contact Update',
      severity: 'medium',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-30 13:15:00 IST',
      resolvedAt: '2026-10-30 13:27:00 IST',
      resolutionDurationMinutes: 12,
      resolvedBy: {
        id: 'PRIN-01',
        name: 'Prof. S. K. Dubey',
        role: 'principal',
        roleLabel: 'Principal',
        department: 'Office of the Principal',
      },
      resolutionNote:
        'Hardened validateStudentSelfProfileUpdate() to validate phone and guardian_phone against /^[+0-9\\s()-]{7,20}$/ with at least 7 digits, returning HTTP 400 on malformed strings.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-049',
        affectedModule: 'Student Portal Self-Service Contact Update',
        affectedFileOrService: 'src/services/studentPortalGovernance.ts',
        triggerPayload: 'PATCH /api/student-portal/profile { studentId: "SHV-2024-001", updates: { phone: "abc-not-a-phone" } }',
        rootCauseAnalysis:
          'While STUDENT_SELF_EDITABLE_FIELDS blocked academic/identity field tampering, whitelisted phone fields were copied directly into sanitizedUpdates without telephone character or digit-count validation.',
        vulnerableBeforeSnippet:
          'if (STUDENT_SELF_EDITABLE_FIELDS.has(key)) {\n  sanitizedUpdates[key] = updates[key];\n}',
        hardenedAfterSnippet:
          'if ((key === "phone" || key === "guardian_phone") && val != null) {\n  const cleanPhone = String(val).trim();\n  if (!/^[+0-9\\s()-]{7,20}$/.test(cleanPhone) || !/\\d{7,}/.test(cleanPhone.replace(/\\D/g, ""))) {\n    return { authorized: false, status: 400, error: "Invalid phone format" };\n  }\n}',
        verificationAssertion:
          'BUG-CHK-049: validateStudentSelfProfileUpdate rejects { phone: "abc-not-a-phone" } with authorized=false, status=400.',
        linkedAuditLogId: 'aud-sec-049',
        targetReference: 'students/SHV-2024-001',
      },
    },
    {
      incidentId: 'INC-2026-009',
      checkId: 'BUG-CHK-022',
      domain: 'COURSE_REGISTRY_IMPORT',
      domainLabel: 'Domain I: Course Registry, Bulk Import & Error Diagnostics',
      category: 'Immutable ID Linking',
      title: 'Student-to-Registry Linker Skipped program_id Resolution When Subject course_id Existed',
      severity: 'high',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-30 12:48:20 IST',
      resolvedAt: '2026-10-30 13:04:20 IST',
      resolutionDurationMinutes: 16,
      resolvedBy: {
        id: 'SUPER-ADMIN-01',
        name: 'Samarth Jaiswal',
        role: 'super_admin',
        roleLabel: 'Super Admin',
        department: 'University ERP Governance & Security Cell',
      },
      resolutionNote:
        'Refactored linkStudentToCentralCourseRegistry() into a two-stage resolver that independently binds immutable program_id from degree programme names/aliases before resolving subject course_id.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-022',
        affectedModule: 'Centralized Course & Programme Registry Service',
        affectedFileOrService: 'src/services/courseRegistryService.ts',
        triggerPayload: '{ program_id: undefined, program: "B.Sc. (Hons.) Computer Science", course_id: "crs-cs301" }',
        rootCauseAnalysis:
          'Single-pass identifier fallback (student.program_id || student.course_id || student.program) short-circuited on course_id="crs-cs301", leaving program_id undefined when a student had both a subject course ID and an unlinked degree programme alias.',
        vulnerableBeforeSnippet:
          'const resolved = resolveCentralCourseOrProgram({\n  identifier: student.program_id || student.course_id || student.program || "",\n  programs, courses\n});',
        hardenedAfterSnippet:
          'const progResolved = resolveCentralCourseOrProgram({\n  identifier: updated.program || updated.course || updated.course_id || "",\n  programs, courses: []\n});\nif (progResolved.matched && progResolved.program) updated.program_id = progResolved.program.id;',
        verificationAssertion:
          'BUG-CHK-022: linkStudentToCentralCourseRegistry binds alias "B.Sc. (Hons.) Computer Science" to canonical program_id="prog-bscs".',
        linkedAuditLogId: 'aud-sec-022',
        targetReference: 'degree_programs/prog-bscs',
      },
    },
    {
      incidentId: 'INC-2026-008',
      checkId: 'BUG-CHK-069',
      domain: 'ATTENDANCE_EXAMS_FEES',
      domainLabel: 'Domain III: Attendance, Exams, Fees & Financial Calculations',
      category: 'Duplicate UTR Guard',
      title: 'Case-Insensitive Bank UTR Replay & Duplicate Fee Receipt Prevention',
      severity: 'critical',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-29 16:10:00 IST',
      resolvedAt: '2026-10-29 16:32:00 IST',
      resolutionDurationMinutes: 22,
      resolvedBy: {
        id: 'ADM-ACC-01',
        name: 'Meera Krishnan',
        role: 'accounts',
        roleLabel: 'Accounts / Bursar',
        department: 'University Accounts & Bursar Office',
      },
      resolutionNote:
        'Enforced case-insensitive UTR uniqueness check across all existing receipts and pending invoices (HTTP 409 Conflict) and locked student submissions in Pending Verification state until Accounts sign-off.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-069',
        affectedModule: 'Two-Stage Tuition Fee Settlement & Receipt Engine',
        affectedFileOrService: 'src/services/studentPortalGovernance.ts',
        triggerPayload: 'POST /api/student-portal/fees/submit { invoiceId: "inv-001", transactionReference: "utr2026duplicate01" }',
        rootCauseAnalysis:
          'Submitting an existing bank UTR in lowercase could bypass case-sensitive string comparison, and double-clicking Finance verification could issue two receipts for the same invoice.',
        vulnerableBeforeSnippet:
          'const isDup = existingReceipts.some(r => r.transaction_id === transactionReference);',
        hardenedAfterSnippet:
          'const normTx = cleanTxRef.toUpperCase();\nconst duplicateReceipt = existingReceipts.find(r => r.transaction_id.trim().toUpperCase() === normTx);\nif (duplicateReceipt) return { authorized: false, status: 409, error: "Duplicate Transaction Reference" };',
        verificationAssertion:
          'BUG-CHK-067, BUG-CHK-069 & BUG-CHK-073: Student submission keeps outstanding_amount intact; duplicate UTR or second verification returns HTTP 409.',
        linkedAuditLogId: 'aud-sec-069',
        targetReference: 'fee_invoices/inv-001',
      },
    },
    {
      incidentId: 'INC-2026-007',
      checkId: 'BUG-CHK-054',
      domain: 'ATTENDANCE_EXAMS_FEES',
      domainLabel: 'Domain III: Attendance, Exams, Fees & Financial Calculations',
      category: 'Same-Day IST Lock',
      title: 'Client Clock Tampering & Backdated Attendance Submission Bypass Blocked',
      severity: 'critical',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-29 14:05:00 IST',
      resolvedAt: '2026-10-29 14:24:00 IST',
      resolutionDurationMinutes: 19,
      resolvedBy: {
        id: 'PRIN-01',
        name: 'Prof. S. K. Dubey',
        role: 'principal',
        roleLabel: 'Principal',
        department: 'Office of the Principal',
      },
      resolutionNote:
        'Locked daily lecture attendance submissions to trusted server-side Asia/Kolkata date (getCollegeDateIST). Past-date edits return HTTP 403 and require a Principal-approved Attendance Correction Request preserving original_status.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-054',
        affectedModule: 'Professor Lecture Attendance & DU Ordinance VIII Compliance',
        affectedFileOrService: 'src/services/studentPortalGovernance.ts',
        triggerPayload: 'POST /api/student-portal/attendance/submit { courseId: "crs-cs301", classDate: "2025-01-15" }',
        rootCauseAnalysis:
          'Relying on browser local date allowed faculty or scripts to backdate attendance sessions without an audit trail or Principal approval.',
        vulnerableBeforeSnippet:
          'const today = new Date().toISOString().slice(0, 10); // UTC vs IST drift & client clock reliance',
        hardenedAfterSnippet:
          'const officialServerDateIST = getCollegeDateIST(serverNow);\nif (cleanDate < officialServerDateIST) return { authorized: false, status: 403, error: "Backdated Attendance Blocked" };',
        verificationAssertion:
          'BUG-CHK-054, BUG-CHK-055 & BUG-CHK-058: Past dates blocked (HTTP 403), future dates blocked (HTTP 400), and Principal approval preserves original_status.',
        linkedAuditLogId: 'aud-sec-054',
        targetReference: 'attendance_records/crs-cs301',
      },
    },
    {
      incidentId: 'INC-2026-006',
      checkId: 'BUG-CHK-074',
      domain: 'ATTENDANCE_EXAMS_FEES',
      domainLabel: 'Domain III: Attendance, Exams, Fees & Financial Calculations',
      category: 'Timetable Conflict Detection',
      title: 'Professor Schedule Overlap, Lecture Room Double-Booking & Cohort Duplicate Detection',
      severity: 'high',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-29 11:20:00 IST',
      resolvedAt: '2026-10-29 11:45:00 IST',
      resolutionDurationMinutes: 25,
      resolvedBy: {
        id: 'ADM-REG-01',
        name: 'Rajeshwari Iyer',
        role: 'college_admin',
        roleLabel: 'College Admin',
        department: 'Academic Administration & Timetable Cell',
      },
      resolutionNote:
        'Implemented 3-way conflict detection in detectClassAllocationConflicts() covering professor_schedule_overlap, room_schedule_overlap, and cohort_duplicate across the same Academic Year and Semester.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-074',
        affectedModule: 'Timetable & Principal Class Allocation Engine',
        affectedFileOrService: 'src/services/studentPortalGovernance.ts',
        triggerPayload: 'Allocate FAC-DU-101 & Room "Turing Lecture Hall 204" at "Mon/Wed 10:00 AM" in Semester 5',
        rootCauseAnalysis:
          'Creating class allocations without cross-checking active timetable slots allowed a professor or lecture hall to be booked for two sections simultaneously.',
        vulnerableBeforeSnippet:
          'classAllocations.push(newAllocation); // No schedule or room collision check',
        hardenedAfterSnippet:
          'const conflicts = detectClassAllocationConflicts({ candidate, existingAllocations });\n// Flags professor_schedule_overlap, room_schedule_overlap, and cohort_duplicate',
        verificationAssertion:
          'BUG-CHK-074: detectClassAllocationConflicts catches Professor, Room, and Cohort schedule overlaps.',
        linkedAuditLogId: 'aud-sec-074',
        targetReference: 'class_allocations/ALLOC-2026-CS301-A',
      },
    },
    {
      incidentId: 'INC-2026-005',
      checkId: 'BUG-CHK-065',
      domain: 'ATTENDANCE_EXAMS_FEES',
      domainLabel: 'Domain III: Attendance, Exams, Fees & Financial Calculations',
      category: 'Examination Publication Gate',
      title: 'Unpublished Draft Marks Leaking into Student Portal SGPA/CGPA Calculation',
      severity: 'critical',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-28 17:05:00 IST',
      resolvedAt: '2026-10-28 17:26:00 IST',
      resolutionDurationMinutes: 21,
      resolvedBy: {
        id: 'EXAM-CTRL-01',
        name: 'Dr. Arvind Deshmukh',
        role: 'exam_controller',
        roleLabel: 'Controller of Examinations',
        department: 'University Examination & Moderation Branch',
      },
      resolutionNote:
        'Enforced strict Draft state on professor marks entry (is_published=false) and filtered calculateVerifiedTranscriptMetrics() to include only Published records approved by Exam Controller / Principal.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-065',
        affectedModule: 'Examination Moderation & Official CBCS Transcript Engine',
        affectedFileOrService: 'src/services/studentPortalGovernance.ts',
        triggerPayload: 'Professor submits CS-305 marks with publishImmediately=true -> Student views transcript',
        rootCauseAnalysis:
          'Professor-submitted grades were immediately included in weighted GPA reducers before Examination Controller moderation and publication.',
        vulnerableBeforeSnippet:
          'const totalPoints = studentGrades.reduce((s, g) => s + g.grade_point * g.credits, 0);',
        hardenedAfterSnippet:
          'const publishedGrades = studentGrades.filter(g => g.is_published !== false && g.publication_status !== "Draft");',
        verificationAssertion:
          'BUG-CHK-064, BUG-CHK-065 & BUG-CHK-066: Professor marks stay Draft; unpublished grades excluded from SGPA/CGPA.',
        linkedAuditLogId: 'aud-sec-065',
        targetReference: 'exam_grades/grd-002-draft',
      },
    },
    {
      incidentId: 'INC-2026-004',
      checkId: 'BUG-CHK-046',
      domain: 'STUDENT_PORTAL_RBAC',
      domainLabel: 'Domain II: Student Portal, RBAC & Auth Security Boundaries',
      category: 'Super Admin Feature Control',
      title: 'Direct REST API Bypass When Feature Flag or Parent Module is Disabled',
      severity: 'critical',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-28 15:10:00 IST',
      resolvedAt: '2026-10-28 15:30:00 IST',
      resolutionDurationMinutes: 20,
      resolvedBy: {
        id: 'SUPER-ADMIN-01',
        name: 'Samarth Jaiswal',
        role: 'super_admin',
        roleLabel: 'Super Admin',
        department: 'University ERP Governance & Security Cell',
      },
      resolutionNote:
        'Wired canRoleExecuteFeatureAction() and parent-child dependency cascade into backend API endpoints, returning HTTP 503 when disabled or when config fails to load (fail-closed) while keeping Super Admin recovery active.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-046',
        affectedModule: 'Super Admin Feature Control Center & API Middleware',
        affectedFileOrService: 'src/services/featureControlRegistry.ts',
        triggerPayload: 'POST /api/student-portal/attendance/submit while feature.attendance.submission is disabled',
        rootCauseAnalysis:
          'Hiding a feature in the React UI alone did not block direct HTTP POST requests to the backend endpoint when a feature or its parent module was disabled.',
        vulnerableBeforeSnippet:
          '// UI hid button, but POST endpoint executed without checking feature operational state',
        hardenedAfterSnippet:
          'const execCheck = canRoleExecuteFeatureAction(featureId, actorRole, currentFlags, { configLoadFailed });\nif (!execCheck.allowed) return res.status(execCheck.status).json({ error: execCheck.message });',
        verificationAssertion:
          'BUG-CHK-042, BUG-CHK-043, BUG-CHK-044 & BUG-CHK-046: Protected core locked; fail-closed 503 verified; parent-child cascade enforced.',
        linkedAuditLogId: 'aud-sec-046',
        targetReference: 'feature_controls/feature.attendance.submission',
      },
    },
    {
      incidentId: 'INC-2026-003',
      checkId: 'BUG-CHK-028',
      domain: 'STUDENT_PORTAL_RBAC',
      domainLabel: 'Domain II: Student Portal, RBAC & Auth Security Boundaries',
      category: 'IDOR Isolation & Protected Fields',
      title: 'Cross-Student IDOR Profile Access & Index-0 Fallback on Unmatched Student Identity',
      severity: 'critical',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-28 11:30:00 IST',
      resolvedAt: '2026-10-28 11:48:00 IST',
      resolutionDurationMinutes: 18,
      resolvedBy: {
        id: 'SUPER-ADMIN-01',
        name: 'Samarth Jaiswal',
        role: 'super_admin',
        roleLabel: 'Super Admin',
        department: 'University ERP Governance & Security Cell',
      },
      resolutionNote:
        'Removed unsafe students[0] fallback in resolveStudentPortalProfile(), enforced immutable student_id + auth_uid verification, blocked cross-student IDOR requests with HTTP 403, and locked 35+ academic/identity fields.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-028',
        affectedModule: 'Centralized Student Portal Identity & Access Resolver',
        affectedFileOrService: 'src/services/studentPortalGovernance.ts',
        triggerPayload: 'Student SHV-2024-001 requests ?studentId=SHV-2024-002 or unknown student logs in',
        rootCauseAnalysis:
          'Fallback logic defaulted to students[0] when a session student_id was missing, and URL query parameter studentId was not cross-checked against the authenticated student identity.',
        vulnerableBeforeSnippet:
          'const student = students.find(s => s.name === userName) || students[0];',
        hardenedAfterSnippet:
          'if (actorRole === "student" && normRequested !== normAuth) {\n  return { authorized: false, status: 403, error: "Cross-student IDOR access blocked" };\n}\nif (!matched) return { authorized: false, status: 404 };',
        verificationAssertion:
          'BUG-CHK-026, BUG-CHK-028, BUG-CHK-029 & BUG-CHK-031: Immutable ID resolution, HTTP 403 on IDOR, HTTP 404 on unknown ID, HTTP 403 on GPA/fee field tampering.',
        linkedAuditLogId: 'aud-sec-028',
        targetReference: 'students/SHV-2024-002',
      },
    },
    {
      incidentId: 'INC-2026-002',
      checkId: 'BUG-CHK-016',
      domain: 'COURSE_REGISTRY_IMPORT',
      domainLabel: 'Domain I: Course Registry, Bulk Import & Error Diagnostics',
      category: 'Archive & Deletion Guard',
      title: 'Orphaned Student Transcripts & Allocations When Deleting Active Course with Enrolled Students',
      severity: 'critical',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-27 16:00:00 IST',
      resolvedAt: '2026-10-27 16:17:00 IST',
      resolutionDurationMinutes: 17,
      resolvedBy: {
        id: 'PRIN-01',
        name: 'Prof. S. K. Dubey',
        role: 'principal',
        roleLabel: 'Principal',
        department: 'Office of the Principal',
      },
      resolutionNote:
        'Added validateCourseDeletionGuard() to block deletion of any Course or DegreeProgram with enrolled students (HTTP 409 Conflict) and guide administrators to set status="Inactive" instead.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-016',
        affectedModule: 'Centralized Course Registry Deletion Guard',
        affectedFileOrService: 'src/services/courseRegistryService.ts',
        triggerPayload: 'DELETE /api/courses/crs-cs301 (58 enrolled students)',
        rootCauseAnalysis:
          'Hard-deleting a course with active student enrollments orphaned historical exam grades, attendance registers, and class allocations.',
        vulnerableBeforeSnippet:
          'courses = courses.filter(c => c.id !== targetId);',
        hardenedAfterSnippet:
          'const guard = validateCourseDeletionGuard({ actorRole, entityType, targetId, students, courses, programs });\nif (!guard.allowed) return res.status(409).json({ error: guard.error, recommendedAction: "set_inactive" });',
        verificationAssertion:
          'BUG-CHK-016 & BUG-CHK-017: Course with enrolled students blocked (HTTP 409); zero-enrollment course allowed (HTTP 200).',
        linkedAuditLogId: 'aud-sec-016',
        targetReference: 'courses/crs-cs301',
      },
    },
    {
      incidentId: 'INC-2026-001',
      checkId: 'BUG-CHK-004',
      domain: 'COURSE_REGISTRY_IMPORT',
      domainLabel: 'Domain I: Course Registry, Bulk Import & Error Diagnostics',
      category: 'Detailed Error Diagnostic',
      title: 'Unvalidated Course IDs & Missing Error Diagnostics During Bulk Student CSV Import',
      severity: 'critical',
      status: 'RESOLVED_VERIFIED',
      detectedAt: '2026-10-27 10:15:00 IST',
      resolvedAt: '2026-10-27 10:40:00 IST',
      resolutionDurationMinutes: 25,
      resolvedBy: {
        id: 'SUPER-ADMIN-01',
        name: 'Samarth Jaiswal',
        role: 'super_admin',
        roleLabel: 'Super Admin',
        department: 'University ERP Governance & Security Cell',
      },
      resolutionNote:
        'Integrated CourseValidationService with pre-flight cross-referencing against the Central Course Registry, 6 color-coded diagnostic badges (ID Not Found, Course Inactive, Department Mismatch, Missing Course ID, Alias Resolved, Verified Active), and 1-click inline remediation.',
      diagnosticReport: {
        reportCode: 'DIAG-REP-2026-004',
        affectedModule: 'Bulk Student Import & Course Validation Service',
        affectedFileOrService: 'src/services/courseRegistryService.ts',
        triggerPayload: 'CSV Row: { student_id: "SHV-2026-901", course: "B.Tech Quantum Astro 999", department: "School of Computing" }',
        rootCauseAnalysis:
          'Bulk CSV imports previously accepted free-text course names without cross-referencing the Central Course Registry, creating fragmented programme records and broken filter cascades.',
        vulnerableBeforeSnippet:
          'const studentCourse = row.course || "Unknown Course"; // Imported without registry validation',
        hardenedAfterSnippet:
          'const check = validateBulkImportCourseAgainstCentralRegistry({ rawCourseInput, rawDepartmentInput, programs, courses });\n// Returns reasonCode, reasonBadgeLabel, expectedRegistrySpec, and recommendedCourse',
        verificationAssertion:
          'BUG-CHK-001 through BUG-CHK-008: All 6 diagnostic badge states and batch analyzer counts verified.',
        linkedAuditLogId: 'aud-sec-004',
        targetReference: 'student_import_jobs/IMP-2026-001',
      },
    },
  ];

  return rawIncidents.map((inc) => ({
    ...inc,
    diagnosticReport: {
      ...inc.diagnosticReport,
      integrityHash: buildDeterministicIncidentHash(
        inc.incidentId,
        inc.checkId,
        inc.resolvedAt || inc.detectedAt
      ),
    },
  }));
}

/**
 * Computes aggregate KPIs and domain breakdown for the Security Audit Timeline.
 */
export function computeSecurityTimelineSummary(
  incidents: SecurityAuditTimelineIncident[]
): SecurityAuditTimelineSummary {
  const safeList = Array.isArray(incidents) ? incidents : [];
  const resolved = safeList.filter((i) => i.status === 'RESOLVED_VERIFIED');
  const open = safeList.filter((i) => i.status === 'DETECTED_OPEN');
  const criticalCount = safeList.filter((i) => i.severity === 'critical').length;

  const durations = resolved
    .map((i) => i.resolutionDurationMinutes)
    .filter((d): d is number => typeof d === 'number' && Number.isFinite(d) && d > 0);

  const meanResolutionMinutes =
    durations.length > 0
      ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10
      : 0;

  const byDomain: Record<BugAuditDomainId, { total: number; resolved: number; open: number }> = {
    COURSE_REGISTRY_IMPORT: { total: 0, resolved: 0, open: 0 },
    STUDENT_PORTAL_RBAC: { total: 0, resolved: 0, open: 0 },
    ATTENDANCE_EXAMS_FEES: { total: 0, resolved: 0, open: 0 },
    AUDIT_HASH_EDGE_CASES: { total: 0, resolved: 0, open: 0 },
    CAMPUS_OPERATIONS_MODULES: { total: 0, resolved: 0, open: 0 },
    ENTERPRISE_FINANCE_HR_ASSETS: { total: 0, resolved: 0, open: 0 },
    ACADEMIC_WORKFLOWS_UI_SAFETY: { total: 0, resolved: 0, open: 0 },
    FIRESTORE_API_SECURITY_HARDENING: { total: 0, resolved: 0, open: 0 },
  };

  for (const item of safeList) {
    const bucket = byDomain[item.domain];
    if (bucket) {
      bucket.total += 1;
      if (item.status === 'RESOLVED_VERIFIED') {
        bucket.resolved += 1;
      } else {
        bucket.open += 1;
      }
    }
  }

  return {
    totalIncidents: safeList.length,
    resolvedCount: resolved.length,
    openCount: open.length,
    criticalCount,
    meanResolutionMinutes,
    byDomain,
  };
}

/**
 * Creates a simulated open security/bug incident for live testing of the
 * detection-to-resolution timeline workflow.
 */
export function createSimulatedSecurityIncident(
  existingIncidents: SecurityAuditTimelineIncident[],
  domain: BugAuditDomainId = 'STUDENT_PORTAL_RBAC'
): SecurityAuditTimelineIncident {
  const nextNumber = (existingIncidents?.length || 12) + 1;
  const incidentId = `INC-2026-${String(nextNumber).padStart(3, '0')}`;
  const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ') + ' IST';

  const templates: Record<
    BugAuditDomainId,
    {
      checkId: string;
      domainLabel: string;
      category: string;
      title: string;
      severity: 'critical' | 'high' | 'medium';
      affectedModule: string;
      affectedFileOrService: string;
      triggerPayload: string;
      rootCauseAnalysis: string;
      vulnerableBeforeSnippet: string;
      hardenedAfterSnippet: string;
      verificationAssertion: string;
      targetReference: string;
    }
  > = {
    COURSE_REGISTRY_IMPORT: {
      checkId: 'BUG-CHK-005',
      domainLabel: 'Domain I: Course Registry, Bulk Import & Error Diagnostics',
      category: 'Detailed Error Diagnostic',
      title: 'Simulated Regression: Inactive Course ID (BA-HIST-OLD) Attempted in Bulk Student CSV Import',
      severity: 'high',
      affectedModule: 'Bulk Student Import & Course Validation Service',
      affectedFileOrService: 'src/services/courseRegistryService.ts',
      triggerPayload: 'CSV Row #14: { student_id: "SHV-2026-884", course: "BA-HIST-OLD", status: "Inactive" }',
      rootCauseAnalysis:
        'Simulated test case verifying that retired/inactive curriculum codes are intercepted during pre-flight validation before student provisioning.',
      vulnerableBeforeSnippet: 'if (matchedCourse) allowImport(row); // Ignored status === "Inactive"',
      hardenedAfterSnippet:
        'if (resolved.status === "Inactive" || resolved.status === "Archived") return { valid: false, reasonCode: "INACTIVE_OR_ARCHIVED_COURSE" };',
      verificationAssertion: 'BUG-CHK-005: Inactive Programme ID triggers Course Inactive blocking badge.',
      targetReference: 'degree_programs/prog-archived',
    },
    STUDENT_PORTAL_RBAC: {
      checkId: 'BUG-CHK-037',
      domainLabel: 'Domain II: Student Portal, RBAC & Auth Security Boundaries',
      category: 'Photo Governance',
      title: 'Simulated Security Alert: SVG Script Payload Attempted in Student ID Photo Upload',
      severity: 'critical',
      affectedModule: 'Student Profile Photo Moderation Pipeline',
      affectedFileOrService: 'src/services/studentPortalGovernance.ts',
      triggerPayload: 'POST /api/student-portal/photo { studentId: "SHV-2024-001", mimeType: "image/svg+xml", photoUrl: "payload.svg" }',
      rootCauseAnalysis:
        'Simulated penetration test verifying that non-raster image uploads (image/svg+xml) are blocked at the validation boundary to prevent stored XSS.',
      vulnerableBeforeSnippet: 'if (mimeType.startsWith("image/")) acceptPhotoUpload(photoUrl);',
      hardenedAfterSnippet:
        'const ALLOWED_PHOTO_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);\nif (!ALLOWED_PHOTO_MIME_TYPES.has(mimeType)) return { authorized: false, status: 400 };',
      verificationAssertion: 'BUG-CHK-037: Disallowed photo MIME type (image/svg+xml) rejected with HTTP 400.',
      targetReference: 'photo_requests/PHOTO-REQ-SIM',
    },
    ATTENDANCE_EXAMS_FEES: {
      checkId: 'BUG-CHK-062',
      domainLabel: 'Domain III: Attendance, Exams, Fees & Financial Calculations',
      category: 'Examination Validation',
      title: 'Simulated Gradebook Anomaly: Internal Assessment Marks Overflow (>25 Max) Intercepted',
      severity: 'high',
      affectedModule: 'Examination Marks Entry & CBCS Grade Calculator',
      affectedFileOrService: 'src/services/studentPortalGovernance.ts',
      triggerPayload: 'POST /api/student-portal/exams/marks { courseId: "crs-cs301", internalMarks: 28, midtermMarks: 20, finalMarks: 45 }',
      rootCauseAnalysis:
        'Simulated boundary test verifying component ceiling enforcement (Internal <= 25, Midterm <= 25, Final <= 50) prior to saving draft grades.',
      vulnerableBeforeSnippet: 'const total = internalMarks + midtermMarks + finalMarks; // Allowed 28/25 internal',
      hardenedAfterSnippet:
        'if (internalMarks < 0 || internalMarks > 25) return { authorized: false, status: 400, error: "Internal marks cannot exceed 25" };',
      verificationAssertion: 'BUG-CHK-062: Component marks exceeding maximums rejected with HTTP 400.',
      targetReference: 'exam_grades/crs-cs301',
    },
    AUDIT_HASH_EDGE_CASES: {
      checkId: 'BUG-CHK-077',
      domainLabel: 'Domain IV: Firestore Rules, Sync, Audit Hash & Edge-Case Hardening',
      category: 'Cryptographic Audit Trail',
      title: 'Simulated Tamper Alert: Post-Sign Audit Log Payload Mutation Detected by SHA-256 Verifier',
      severity: 'critical',
      affectedModule: 'Immutable CRUD Audit Logger & Hash Verifier',
      affectedFileOrService: 'src/utils/auditLogger.ts',
      triggerPayload: 'Mutated AuditLogEntry.details after signing -> verifyAuditIntegrityHash(entry)',
      rootCauseAnalysis:
        'Simulated audit integrity test verifying that any post-hoc modification to an audit log entry invalidates its 64-character SHA-256 signature.',
      vulnerableBeforeSnippet: 'return Boolean(entry.integrity_hash); // Checked presence only',
      hardenedAfterSnippet:
        'const expected = computeAuditEntrySignature(entry);\nreturn entry.integrity_hash === expected;',
      verificationAssertion: 'BUG-CHK-077: Modifying any field of a signed AuditLogEntry causes verifyAuditIntegrityHash to return false.',
      targetReference: 'audit_logs/aud-test-001',
    },
    CAMPUS_OPERATIONS_MODULES: {
      checkId: 'BUG-CHK-130',
      domainLabel: 'Domain V: Admissions, Hostel, Transport & Library Operations',
      category: 'Hostel & Mess Operations',
      title: 'Simulated Hostel Allocation Alert: Cross-Wing Gender Mismatch Blocked',
      severity: 'critical',
      affectedModule: 'Hostel & Mess Allocation Service',
      affectedFileOrService: 'src/utils/erpCalculations.ts',
      triggerPayload: 'calculateHostelOccupancyAndRebate({ wingGender: "F", applicantGender: "M", roomOccupants: 1, roomCapacity: 3 })',
      rootCauseAnalysis:
        'Simulated boundary test verifying that hostel room allocation enforces strict wing gender segregation and room capacity ceilings.',
      vulnerableBeforeSnippet: 'const canAllocate = roomOccupants < roomCapacity;',
      hardenedAfterSnippet:
        'const wingMatch = params.wingGender === params.applicantGender;\nconst canAllocate = Boolean(wingMatch && safeOcc < safeCap);',
      verificationAssertion: 'BUG-CHK-130: Cross-wing hostel room allocation blocked with WING_GENDER_MISMATCH.',
      targetReference: 'hostel_allocations/HST-SIM-130',
    },
    ENTERPRISE_FINANCE_HR_ASSETS: {
      checkId: 'BUG-CHK-295',
      domainLabel: 'Domain VI: HR Payroll, Placements, Campus Assets & GST Accounting',
      category: 'Double-Entry GL & GST',
      title: 'Simulated Voucher Imbalance Alert: Unbalanced Journal Entry (Dr != Cr) Rejected',
      severity: 'critical',
      affectedModule: 'Double-Entry General Ledger & GST Validator',
      affectedFileOrService: 'src/utils/erpCalculations.ts',
      triggerPayload: 'validateDoubleEntryVoucherAndGST({ lines: [{ debit: 55000, credit: 0 }, { debit: 0, credit: 54850 }] })',
      rootCauseAnalysis:
        'Simulated accounting invariant check ensuring that journal vouchers with unequal Debit and Credit totals cannot be posted to the General Ledger.',
      vulnerableBeforeSnippet: 'glEntries.push(...voucherLines);',
      hardenedAfterSnippet:
        'const imbalanceDiff = Math.round(Math.abs(totalDebit - totalCredit) * 100) / 100;\nconst balanced = totalDebit > 0 && imbalanceDiff === 0;',
      verificationAssertion: 'BUG-CHK-295: Imbalanced journal voucher rejected with DEBIT_CREDIT_MISMATCH.',
      targetReference: 'gl_entries/JV-SIM-295',
    },
    ACADEMIC_WORKFLOWS_UI_SAFETY: {
      checkId: 'BUG-CHK-376',
      domainLabel: 'Domain VII: Timetable, Grievances, Parent Portal & UI Null-Safety',
      category: 'CSV Formula Injection & Export Safety',
      title: 'Simulated CSV Export Alert: DDE Formula Injection Payload (=CMD) Neutralized',
      severity: 'critical',
      affectedModule: 'CSV & PDF Report Export Utility',
      affectedFileOrService: 'src/utils/reportExport.ts',
      triggerPayload: 'sanitizeCSVCellValue("=CMD|\' /C calc\'!A0")',
      rootCauseAnalysis:
        'Simulated spreadsheet injection check ensuring cells starting with =, +, -, @, tab, or CR are prefixed with a leading apostrophe.',
      vulnerableBeforeSnippet: 'const str = String(cell); return str;',
      hardenedAfterSnippet:
        'return startsWithFormulaTrigger ? `\'${str}` : str;',
      verificationAssertion: 'BUG-CHK-376: DDE =CMD payload escaped with leading apostrophe in CSV export.',
      targetReference: 'report_export/CSV-SIM-376',
    },
    FIRESTORE_API_SECURITY_HARDENING: {
      checkId: 'BUG-CHK-423',
      domainLabel: 'Domain VIII: Zero-Trust Firestore Rules, Express API & Cloudflare Edge',
      category: 'Zero-Trust Firestore Rules',
      title: 'Simulated Path Traversal Alert: Document ID "../path/traversal" Blocked by isValidId()',
      severity: 'critical',
      affectedModule: 'Firestore Zero-Trust Security Rules',
      affectedFileOrService: 'firestore.rules & src/utils/erpCalculations.ts',
      triggerPayload: 'verifyFirestoreAndApiSecurityInvariants({ pathIdCandidate: "../path/traversal", collectionName: "students" })',
      rootCauseAnalysis:
        'Simulated Firestore path guard check verifying that document IDs containing slashes, dots, or special characters are rejected by isValidId().',
      vulnerableBeforeSnippet: 'match /students/{studentId} { allow read: if isAuthenticated(); }',
      hardenedAfterSnippet:
        'function isValidId(id) { return id is string && id.size() >= 1 && id.size() <= 128 && id.matches("^[a-zA-Z0-9_\\\\-]+$"); }',
      verificationAssertion: 'BUG-CHK-423: Malformed document ID rejected by Pillar 2 isValidId() guard.',
      targetReference: 'firestore_rules/SIM-423',
    },
  };

  const tpl = templates[domain];
  const reportCode = `DIAG-REP-2026-${String(nextNumber).padStart(3, '0')}`;

  return {
    incidentId,
    checkId: tpl.checkId,
    domain,
    domainLabel: tpl.domainLabel,
    category: tpl.category,
    title: tpl.title,
    severity: tpl.severity,
    status: 'DETECTED_OPEN',
    detectedAt: nowIso,
    resolvedAt: null,
    resolutionDurationMinutes: null,
    resolvedBy: {
      id: 'PENDING-TRIAGE',
      name: 'Unassigned (Awaiting Resolution)',
      role: 'super_admin',
      roleLabel: 'Pending Triage',
      department: 'University ERP Security Response Queue',
    },
    resolutionNote:
      'Simulated incident open for triage. Click "Resolve & Verify Fix" to assign the responsible resolver, document the fix note, and record a signed SHA-256 audit log entry.',
    diagnosticReport: {
      reportCode,
      affectedModule: tpl.affectedModule,
      affectedFileOrService: tpl.affectedFileOrService,
      triggerPayload: tpl.triggerPayload,
      rootCauseAnalysis: tpl.rootCauseAnalysis,
      vulnerableBeforeSnippet: tpl.vulnerableBeforeSnippet,
      hardenedAfterSnippet: tpl.hardenedAfterSnippet,
      verificationAssertion: tpl.verificationAssertion,
      linkedAuditLogId: `aud-sim-${nextNumber}`,
      targetReference: tpl.targetReference,
      integrityHash: buildDeterministicIncidentHash(incidentId, tpl.checkId, nowIso),
    },
  };
}

/**
 * Resolves an open security incident or updates the resolution note & responsible actor
 * on an existing incident, producing an updated incident and a signed SHA-256 AuditLogEntry.
 */
export function resolveOrUpdateSecurityIncident(params: {
  incident: SecurityAuditTimelineIncident;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  actorDepartment?: string;
  resolutionNote: string;
  markResolved?: boolean;
}): {
  updatedIncident: SecurityAuditTimelineIncident;
  signedAuditEntry: AuditLogEntry;
} {
  const {
    incident,
    actorId,
    actorName,
    actorRole,
    actorDepartment = 'University Governance & Security Cell',
    resolutionNote,
    markResolved = true,
  } = params;

  const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ') + ' IST';
  const cleanNote =
    String(resolutionNote || '').trim() ||
    `Verified fix and regression guard for ${incident.checkId} (${incident.title}).`;

  const resolvedAt = markResolved ? incident.resolvedAt || nowIso : incident.resolvedAt;
  const durationMinutes = markResolved
    ? incident.resolutionDurationMinutes || 6
    : incident.resolutionDurationMinutes;

  const updatedHash = buildDeterministicIncidentHash(
    incident.incidentId,
    incident.checkId,
    resolvedAt || nowIso
  );

  const updatedIncident: SecurityAuditTimelineIncident = {
    ...incident,
    status: markResolved ? 'RESOLVED_VERIFIED' : incident.status,
    resolvedAt,
    resolutionDurationMinutes: durationMinutes,
    resolvedBy: {
      id: actorId || 'SUPER-ADMIN-01',
      name: actorName || 'Samarth Jaiswal',
      role: actorRole,
      roleLabel: getRoleDisplayLabel(actorRole),
      department: actorDepartment,
    },
    resolutionNote: cleanNote,
    diagnosticReport: {
      ...incident.diagnosticReport,
      integrityHash: updatedHash,
    },
  };

  const signedAuditEntry = buildSignedAuditLogEntry({
    id: `aud-inc-${incident.incidentId.toLowerCase()}-${Date.now()}`,
    timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
    actor_id: updatedIncident.resolvedBy.id,
    actor_name: updatedIncident.resolvedBy.name,
    actor_role: actorRole,
    action: `SECURITY_INCIDENT_RESOLVED: ${incident.incidentId} (${incident.checkId})`,
    action_type: 'UPDATE',
    module: 'Security Audit Timeline',
    target_id: incident.incidentId,
    target_collection: 'audit_logs',
    target_reference: incident.diagnosticReport.targetReference,
    details: `${cleanNote} [Diagnostic Report: ${incident.diagnosticReport.reportCode}]`,
    old_value: `status: ${incident.status}`,
    new_value: `status: ${updatedIncident.status} (by ${updatedIncident.resolvedBy.name})`,
    severity: incident.severity === 'critical' ? 'critical' : 'info',
  });

  return {
    updatedIncident,
    signedAuditEntry,
  };
}
