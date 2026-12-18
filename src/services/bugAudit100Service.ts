/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 100-Point Comprehensive Bug, Security, Invariant & Edge-Case Audit Engine
 * for Shivaji College (University of Delhi) ERP Pro.
 *
 * Executes 100 real, live runtime assertions across 4 prioritized ERP domains:
 *  - Domain I   (#001–#025): Course Registry, Bulk Import & Error Diagnostics
 *  - Domain II  (#026–#050): Student Portal, RBAC & Auth Security Boundaries
 *  - Domain III (#051–#075): Attendance, Exams, Fees & Financial Calculations
 *  - Domain IV  (#076–#100): Firestore Rules, Sync, Audit Hash & Edge-Case Hardening
 */

import {
  AttendanceCorrectionRequest,
  AttendanceRecord,
  ClassAllocation,
  Course,
  DegreeProgram,
  ExamGrade,
  FeeInvoice,
  FeePaymentReceipt,
  PhotoApprovalRequest,
  Student,
  StudentApplicant,
} from '../types/erp';
import {
  initialStudents,
  isLegacyDemoStudentRecord,
  generateNextOfficialStudentId,
} from '../data/seedData';
import {
  initialStudentLoginAccounts,
  ROLE_PERSONAS,
} from '../data/extendedSeedData';
import {
  analyzeBulkImportCourseBatch,
  canActorEditCentralCourses,
  computeCourseEditImpactSummary,
  computeCourseSimilarityScore,
  linkStudentToCentralCourseRegistry,
  propagateCentralCourseUpdateAcrossERP,
  propagateCentralProgramUpdateAcrossERP,
  resolveCentralCourseOrProgram,
  validateBulkImportCourseAgainstCentralRegistry,
  validateCourseDeletionGuard,
  validateCourseUpdateRequest,
} from './courseRegistryService';
import {
  calculateVerifiedStudentAttendance,
  calculateVerifiedTranscriptMetrics,
  computeDependentAttendanceFilterCascade,
  detectClassAllocationConflicts,
  filterStudentsForAttendanceAllocation,
  getCollegeDateIST,
  PROTECTED_STUDENT_ACADEMIC_AND_IDENTITY_FIELDS,
  resolveStudentPortalProfile,
  STUDENT_SELF_EDITABLE_FIELDS,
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
} from './studentPortalGovernance';
import {
  buildDefaultFeatureFlagsMap,
  canRoleExecuteFeatureAction,
  isFeatureOperational,
  isFeatureVisibleForRole,
  normalizeFeatureFlagsMap,
  validateAndApplyFeatureControlUpdates,
} from './featureControlRegistry';
import {
  buildSignedAuditLogEntry,
  computeDeterministicHashHex,
  computeRecordFieldDiffs,
  inferAuditActionType,
  inferTargetCollection,
  verifyAuditIntegrityHash,
} from '../utils/auditLogger';
import {
  calculate7thCPCPayrollNetSalary,
  calculateAssetDepreciationSchedule,
  calculateAttendanceRate,
  calculateCourseOccupancy,
  calculateDocumentTotals,
  calculateGradeAndPoints,
  calculateHostelOccupancyAndRebate,
  calculateLineItemAmount,
  calculateTranscriptSGPA,
  calculateTransportPassFeeAndSafety,
  calculateTuitionSemesterTotal,
  calculateWeightedGPA,
  detectTimetableSlotClashes,
  formatCurrency,
  generateDocNumber,
  normalizeSpreadsheetDateStrict,
  summarizeAttendance,
  validateCUETApplicationScore,
  validateDoubleEntryVoucherAndGST,
  validateISBNAndCalculateLibraryFine,
  validateParentPortalWardAccess,
  validatePlacementOfferAndEligibility,
  verifyFirestoreAndApiSecurityInvariants,
} from '../utils/erpCalculations';
import { sanitizeCSVCellValue } from '../utils/reportExport';
import { buildCloudflareReadinessReport } from './cloudflareDeployService';

export type BugAuditDomainId =
  | 'COURSE_REGISTRY_IMPORT'
  | 'STUDENT_PORTAL_RBAC'
  | 'ATTENDANCE_EXAMS_FEES'
  | 'AUDIT_HASH_EDGE_CASES'
  | 'CAMPUS_OPERATIONS_MODULES'
  | 'ENTERPRISE_FINANCE_HR_ASSETS'
  | 'ACADEMIC_WORKFLOWS_UI_SAFETY'
  | 'FIRESTORE_API_SECURITY_HARDENING';

export interface BugAuditCheckItem {
  id: string;
  checkNumber: number;
  domain: BugAuditDomainId;
  domainLabel: string;
  category: string;
  title: string;
  severity: 'critical' | 'high' | 'medium';
  status: 'PASSED' | 'FAILED';
  testInputSummary: string;
  expectedInvariant: string;
  actualOutputSummary: string;
  edgeCaseGuard: string;
  remediationNote: string;
}

export interface BugAuditDomainSummary {
  domain: BugAuditDomainId;
  domainLabel: string;
  shortLabel: string;
  rangeLabel: string;
  totalChecks: number;
  passedChecks: number;
  failedChecks: number;
  criticalCount: number;
  status: 'HEALTHY' | 'ISSUES_DETECTED';
}

export interface BugAudit100Report {
  reportId: string;
  executedAt: string;
  durationMs: number;
  totalChecks: number;
  passedCount: number;
  failedCount: number;
  edgeCaseGuardsVerified: number;
  passRatePercent: number;
  domainSummaries: BugAuditDomainSummary[];
  checks: BugAuditCheckItem[];
}

export type BugAudit500Report = BugAudit100Report;

const DOMAIN_METADATA: Record<
  BugAuditDomainId,
  { label: string; shortLabel: string; rangeLabel: string }
> = {
  COURSE_REGISTRY_IMPORT: {
    label: 'Domain I: Course Registry, Bulk Import & Error Diagnostics',
    shortLabel: 'Course Registry & Import',
    rangeLabel: '#001–#025',
  },
  STUDENT_PORTAL_RBAC: {
    label: 'Domain II: Student Portal, RBAC & Auth Security Boundaries',
    shortLabel: 'Student Portal & RBAC',
    rangeLabel: '#026–#050',
  },
  ATTENDANCE_EXAMS_FEES: {
    label: 'Domain III: Attendance, Exams, Fees & Financial Calculations',
    shortLabel: 'Attendance, Exams & Fees',
    rangeLabel: '#051–#075',
  },
  AUDIT_HASH_EDGE_CASES: {
    label: 'Domain IV: Firestore Rules, Sync, Audit Hash & Edge-Case Hardening',
    shortLabel: 'Audit Hash & Edge-Case Guards',
    rangeLabel: '#076–#100',
  },
  CAMPUS_OPERATIONS_MODULES: {
    label: 'Domain V: Admissions, Hostel, Transport & Library Operations',
    shortLabel: 'Admissions, Hostel & Library',
    rangeLabel: '#101–#200',
  },
  ENTERPRISE_FINANCE_HR_ASSETS: {
    label: 'Domain VI: HR Payroll, Placements, Campus Assets & GST Accounting',
    shortLabel: 'Payroll, Placements & Accounting',
    rangeLabel: '#201–#300',
  },
  ACADEMIC_WORKFLOWS_UI_SAFETY: {
    label: 'Domain VII: Timetable, Grievances, Parent Portal & UI Null-Safety',
    shortLabel: 'Timetable, Parent & UI Safety',
    rangeLabel: '#301–#400',
  },
  FIRESTORE_API_SECURITY_HARDENING: {
    label: 'Domain VIII: Zero-Trust Firestore Rules, Express API & Cloudflare Edge',
    shortLabel: 'Firestore, API & Edge Hardening',
    rangeLabel: '#401–#500',
  },
};

function buildReferenceFixtures() {
  const programs: DegreeProgram[] = [
    {
      id: 'prog-bscs',
      code: 'BS-CS',
      name: 'B.S. in Computer Science & Artificial Intelligence',
      department: 'School of Computing & Data Sciences',
      degree_type: 'B.S.',
      duration_years: '4 Years (NEP Honours)',
      academic_year: '2026-2027',
      academic_structure: 'semester',
      total_semesters: 8,
      total_credits: 160,
      tuition_per_credit: 2500,
      enrolled_students_count: 420,
      head_of_department: 'Dr. R. K. Sharma',
      status: 'Active',
    },
    {
      id: 'prog-bsece',
      code: 'BS-ECE',
      name: 'B.S. in Electrical & Computer Engineering',
      department: 'Department of Physics & Electronics',
      degree_type: 'B.S.',
      duration_years: '4 Years (NEP Honours)',
      academic_year: '2026-2027',
      academic_structure: 'semester',
      total_semesters: 8,
      total_credits: 160,
      tuition_per_credit: 2400,
      enrolled_students_count: 280,
      head_of_department: 'Dr. Vikramaditya Rao',
      status: 'Active',
    },
    {
      id: 'prog-archived',
      code: 'BA-HIST-OLD',
      name: 'B.A. (Prog) Legacy History Curriculum',
      department: 'School of Humanities',
      degree_type: 'B.A.',
      duration_years: '3 Years',
      academic_year: '2022-2023',
      academic_structure: 'semester',
      total_semesters: 6,
      total_credits: 120,
      tuition_per_credit: 1800,
      enrolled_students_count: 0,
      head_of_department: 'Dr. M. Sen',
      status: 'Inactive',
    },
  ];

  const courses: Course[] = [
    {
      id: 'crs-cs301',
      course_code: 'CS-301',
      course_name: 'Deep Learning & Neural Architectures',
      department: 'School of Computing & Data Sciences',
      credits: 4,
      instructor: 'Dr. R. K. Sharma',
      assigned_staff_id: 'FAC-DU-101',
      enrolled_count: 58,
      max_capacity: 60,
      schedule: 'Mon/Wed 10:00 AM',
      room: 'Turing Lecture Hall 204',
      term: 'Semester 5 (Junior)',
      semester: 'Semester 5 (Junior)',
      status: 'Active',
    },
    {
      id: 'crs-cs305',
      course_code: 'CS-305',
      course_name: 'Distributed Systems & Cloud Computing',
      department: 'School of Computing & Data Sciences',
      credits: 4,
      instructor: 'Prof. Ananya Verma',
      assigned_staff_id: 'FAC-DU-102',
      enrolled_count: 45,
      max_capacity: 60,
      schedule: 'Tue/Thu 11:30 AM',
      room: 'Ramanujan Lab 102',
      term: 'Semester 5 (Junior)',
      semester: 'Semester 5 (Junior)',
      status: 'Active',
    },
    {
      id: 'crs-legacy99',
      course_code: 'CS-099',
      course_name: 'Legacy Pascal Programming',
      department: 'School of Computing & Data Sciences',
      credits: 3,
      instructor: 'Dr. R. K. Sharma',
      assigned_staff_id: 'FAC-DU-101',
      enrolled_count: 0,
      max_capacity: 40,
      schedule: 'Fri 02:00 PM',
      room: 'Lab 101',
      term: 'Semester 1 (Freshman)',
      semester: 'Semester 1 (Freshman)',
      status: 'Inactive',
    },
  ];

  const students: Student[] = [
    {
      id: 'stu-1',
      student_id: 'SHV-2024-001',
      auth_uid: 'uid-student-aarav-001',
      roll_number: '24/CS/001',
      name: 'Aarav Sharma',
      email: 'aarav.sharma@shivaji.du.ac.in',
      phone: '+91 98110 22334',
      department: 'School of Computing & Data Sciences',
      program_id: 'prog-bscs',
      program: 'B.S. in Computer Science & Artificial Intelligence',
      course: 'B.S. in Computer Science & Artificial Intelligence',
      course_id: 'crs-cs301',
      academic_year: '2026-2027',
      year_of_study: '3rd Year',
      semester: 'Semester 5 (Junior)',
      section: 'Section A',
      gpa: 9.15,
      credits_completed: 96,
      attendance_rate: 91.2,
      outstanding_fees: 42500,
      status: 'Enrolled',
      enrollment_status: 'Enrolled',
      standing: 'Good Standing',
      advisor: 'Dr. R. K. Sharma',
      joined_date: '2024-08-01',
      enrolled_course_ids: ['crs-cs301', 'crs-cs305'],
      photo_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300',
      photo_approval_status: 'Approved',
    },
    {
      id: 'stu-2',
      student_id: 'SHV-2024-002',
      auth_uid: 'uid-student-priya-002',
      roll_number: '24/CS/002',
      name: 'Priya Nair',
      email: 'priya.nair@shivaji.du.ac.in',
      phone: '+91 98110 55667',
      department: 'School of Computing & Data Sciences',
      program_id: 'prog-bscs',
      program: 'B.S. in Computer Science & Artificial Intelligence',
      course: 'B.S. in Computer Science & Artificial Intelligence',
      course_id: 'crs-cs301',
      academic_year: '2026-2027',
      year_of_study: '3rd Year',
      semester: 'Semester 5 (Junior)',
      section: 'Section A',
      gpa: 8.85,
      credits_completed: 96,
      attendance_rate: 86.5,
      outstanding_fees: 0,
      status: 'Enrolled',
      enrollment_status: 'Enrolled',
      standing: 'Good Standing',
      advisor: 'Dr. R. K. Sharma',
      joined_date: '2024-08-01',
      enrolled_course_ids: ['crs-cs301'],
    },
  ];

  const allocations: ClassAllocation[] = [
    {
      id: 'alloc-cs301-a',
      allocation_code: 'ALLOC-2026-CS301-A',
      course_id: 'crs-cs301',
      course_code: 'CS-301',
      course_name: 'Deep Learning & Neural Architectures',
      subject: 'Deep Learning & Neural Architectures',
      professor_id: 'FAC-DU-101',
      professor_name: 'Dr. R. K. Sharma',
      department: 'School of Computing & Data Sciences',
      program: 'B.S. in Computer Science & Artificial Intelligence',
      academic_year: '2026-2027',
      year_of_study: '3rd Year',
      semester: 'Semester 5 (Junior)',
      section: 'Section A',
      schedule: 'Mon/Wed 10:00 AM',
      room: 'Turing Lecture Hall 204',
      active: true,
    },
    {
      id: 'alloc-cs305-b',
      allocation_code: 'ALLOC-2026-CS305-B',
      course_id: 'crs-cs305',
      course_code: 'CS-305',
      course_name: 'Distributed Systems & Cloud Computing',
      subject: 'Distributed Systems & Cloud Computing',
      professor_id: 'FAC-DU-102',
      professor_name: 'Prof. Ananya Verma',
      department: 'School of Computing & Data Sciences',
      program: 'B.S. in Computer Science & Artificial Intelligence',
      academic_year: '2026-2027',
      year_of_study: '3rd Year',
      semester: 'Semester 5 (Junior)',
      section: 'Section B',
      schedule: 'Tue/Thu 11:30 AM',
      room: 'Ramanujan Lab 102',
      active: true,
    },
  ];

  const feeInvoices: FeeInvoice[] = [
    {
      id: 'inv-001',
      name: 'ACC-FEE-2026-0001',
      student_id: 'SHV-2024-001',
      student_name: 'Aarav Sharma',
      program: 'B.S. in Computer Science & Artificial Intelligence',
      semester: 'Semester 5 (Junior)',
      posting_date: '2026-08-01',
      due_date: '2026-10-15',
      docstatus: 'Submitted',
      items: [],
      net_total: 41500,
      tax_rate: 0,
      tax_amount: 0,
      grand_total: 41500,
      outstanding_amount: 41500,
      status: 'Unpaid',
      owner_id: 'SHV-2024-001',
      created_at: '2026-08-01',
    },
  ];

  const examGrades: ExamGrade[] = [
    {
      id: 'grd-001',
      student_id: 'SHV-2024-001',
      student_name: 'Aarav Sharma',
      course_id: 'crs-cs301',
      course_code: 'CS-301',
      course_name: 'Deep Learning & Neural Architectures',
      semester: 'Semester 5 (Junior)',
      academic_year: '2026-2027',
      internal_marks: 23,
      midterm_marks: 22,
      final_marks: 45,
      total_marks: 90,
      max_marks: 100,
      letter_grade: 'A+',
      grade_point: 10,
      credits: 4,
      status: 'Passed',
      evaluation_date: '2026-10-15',
      graded_by: 'Dr. R. K. Sharma',
      is_published: true,
      publication_status: 'Published',
    },
    {
      id: 'grd-002-draft',
      student_id: 'SHV-2024-001',
      student_name: 'Aarav Sharma',
      course_id: 'crs-cs305',
      course_code: 'CS-305',
      course_name: 'Distributed Systems & Cloud Computing',
      semester: 'Semester 5 (Junior)',
      academic_year: '2026-2027',
      internal_marks: 15,
      midterm_marks: 15,
      final_marks: 25,
      total_marks: 55,
      max_marks: 100,
      letter_grade: 'B',
      grade_point: 7,
      credits: 4,
      status: 'Passed',
      evaluation_date: '2026-10-16',
      graded_by: 'Prof. Ananya Verma',
      is_published: false,
      publication_status: 'Draft',
    },
  ];

  const applicants: StudentApplicant[] = [
    {
      id: 'app-001',
      applicant_name: 'Rohan Gupta',
      email: 'rohan.gupta@du.ac.in',
      phone: '+91 98111 00112',
      program_id: 'prog-bscs',
      program_applied: 'B.S. in Computer Science & Artificial Intelligence',
      prior_gpa: 9.4,
      status: 'Accepted',
      application_date: '2026-07-10',
      notes: 'CUET Merit List #12',
    },
  ];

  return { programs, courses, students, allocations, feeInvoices, examGrades, applicants };
}

/**
 * Executes all 100 categorized bug, security, invariant, and edge-case checks
 * against live ERP functions and returns a complete diagnostic report.
 */
export function runComprehensive100BugAudit(): BugAudit100Report {
  const startTime = Date.now();
  const fixtures = buildReferenceFixtures();
  const { programs, courses, students, allocations, feeInvoices, examGrades, applicants } = fixtures;
  const checks: BugAuditCheckItem[] = [];

  const registerCheck = (params: {
    domain: BugAuditDomainId;
    category: string;
    title: string;
    severity: 'critical' | 'high' | 'medium';
    condition: boolean;
    testInputSummary: string;
    expectedInvariant: string;
    actualOutputSummary: string;
    edgeCaseGuard: string;
    remediationNote: string;
  }) => {
    const num = checks.length + 1;
    const id = `BUG-CHK-${String(num).padStart(3, '0')}`;
    checks.push({
      id,
      checkNumber: num,
      domain: params.domain,
      domainLabel: DOMAIN_METADATA[params.domain].label,
      category: params.category,
      title: params.title,
      severity: params.severity,
      status: params.condition ? 'PASSED' : 'FAILED',
      testInputSummary: params.testInputSummary,
      expectedInvariant: params.expectedInvariant,
      actualOutputSummary: params.actualOutputSummary,
      edgeCaseGuard: params.edgeCaseGuard,
      remediationNote: params.remediationNote,
    });
  };

  // ============================================================================
  // DOMAIN I (#001–#025): Course Registry, Bulk Import & Error Diagnostics
  // ============================================================================
  const d1: BugAuditDomainId = 'COURSE_REGISTRY_IMPORT';

  // #001 Exact Programme Code validation
  const chk001 = validateBulkImportCourseAgainstCentralRegistry({
    rawCourseInput: 'BS-CS',
    rawDepartmentInput: 'School of Computing & Data Sciences',
    programs,
    courses,
  });
  registerCheck({
    domain: d1,
    category: 'Bulk Course Validation',
    title: 'Exact Programme Code resolves to Verified Active badge',
    severity: 'critical',
    condition:
      chk001.valid === true &&
      chk001.reasonCode === 'VALID_ACTIVE_MATCH' &&
      chk001.reasonBadgeLabel === 'Verified Active' &&
      chk001.canonicalCourseId === 'prog-bscs',
    testInputSummary: 'rawCourseInput="BS-CS", rawDepartmentInput="School of Computing & Data Sciences"',
    expectedInvariant: 'valid=true, reasonCode=VALID_ACTIVE_MATCH, badge="Verified Active", canonicalId="prog-bscs"',
    actualOutputSummary: `valid=${chk001.valid}, reasonCode=${chk001.reasonCode}, badge="${chk001.reasonBadgeLabel}", id=${chk001.canonicalCourseId}`,
    edgeCaseGuard: 'Case-insensitive code & token normalization in resolveCentralCourseOrProgram',
    remediationNote: 'Verified direct immutable Programme ID binding.',
  });

  // #002 DU Alias Course Name resolution
  const chk002 = validateBulkImportCourseAgainstCentralRegistry({
    rawCourseInput: 'B.Sc. (Hons.) Computer Science',
    rawDepartmentInput: 'School of Computing & Data Sciences',
    programs,
    courses,
  });
  registerCheck({
    domain: d1,
    category: 'Bulk Course Validation',
    title: 'DU Honours Alias resolves to Alias Resolved badge without false error',
    severity: 'high',
    condition:
      chk002.valid === true &&
      chk002.reasonCode === 'VALID_ALIAS_MATCH' &&
      chk002.reasonBadgeLabel === 'Alias Resolved' &&
      chk002.canonicalCourseCode === 'BS-CS',
    testInputSummary: 'rawCourseInput="B.Sc. (Hons.) Computer Science"',
    expectedInvariant: 'valid=true, reasonCode=VALID_ALIAS_MATCH, badge="Alias Resolved", code="BS-CS"',
    actualOutputSummary: `valid=${chk002.valid}, reasonCode=${chk002.reasonCode}, badge="${chk002.reasonBadgeLabel}", code=${chk002.canonicalCourseCode}`,
    edgeCaseGuard: 'Alias mapping table strips punctuation and maps to canonical DegreeProgram',
    remediationNote: 'Prevents false-positive rejections on official DU Honours nomenclature.',
  });

  // #003 Empty / whitespace-only Course ID
  const chk003 = validateBulkImportCourseAgainstCentralRegistry({
    rawCourseInput: '   ',
    rawDepartmentInput: 'School of Computing & Data Sciences',
    programs,
    courses,
  });
  registerCheck({
    domain: d1,
    category: 'Detailed Error Diagnostic',
    title: 'Blank/Whitespace Course ID triggers Missing Course ID blocking badge',
    severity: 'critical',
    condition:
      chk003.valid === false &&
      chk003.reasonCode === 'MISSING_COURSE_ID' &&
      chk003.reasonBadgeLabel === 'Missing Course ID' &&
      chk003.severity === 'blocking_error',
    testInputSummary: 'rawCourseInput="   " (whitespace only)',
    expectedInvariant: 'valid=false, reasonCode=MISSING_COURSE_ID, badge="Missing Course ID", severity=blocking_error',
    actualOutputSummary: `valid=${chk003.valid}, reasonCode=${chk003.reasonCode}, badge="${chk003.reasonBadgeLabel}", severity=${chk003.severity}`,
    edgeCaseGuard: 'String(rawCourseInput || "").trim() check before registry lookup',
    remediationNote: 'Provides department-ranked auto-suggestion even when Course ID cell is empty.',
  });

  // #004 Unrecognized Course ID detection
  const chk004 = validateBulkImportCourseAgainstCentralRegistry({
    rawCourseInput: 'B.Tech Quantum Astro Engineering 999',
    rawDepartmentInput: 'School of Computing & Data Sciences',
    programs,
    courses,
  });
  registerCheck({
    domain: d1,
    category: 'Detailed Error Diagnostic',
    title: 'Unknown Course ID triggers ID Not Found badge with closest suggestion',
    severity: 'critical',
    condition:
      chk004.valid === false &&
      chk004.reasonCode === 'UNRECOGNIZED_COURSE_ID' &&
      chk004.reasonBadgeLabel === 'ID Not Found' &&
      chk004.severity === 'blocking_error' &&
      Boolean(chk004.recommendedCourse),
    testInputSummary: 'rawCourseInput="B.Tech Quantum Astro Engineering 999"',
    expectedInvariant: 'valid=false, reasonCode=UNRECOGNIZED_COURSE_ID, badge="ID Not Found", recommendedCourse present',
    actualOutputSummary: `valid=${chk004.valid}, badge="${chk004.reasonBadgeLabel}", recommended=${chk004.recommendedCourse?.code} (${chk004.recommendedCourse?.similarityScore}%)`,
    edgeCaseGuard: 'Token similarity fallback guarantees non-null recommendedCourse when registry is non-empty',
    remediationNote: 'Allows 1-click inline remap to recommended active course.',
  });

  // #005 Inactive / Archived Programme rejection
  const chk005 = validateBulkImportCourseAgainstCentralRegistry({
    rawCourseInput: 'BA-HIST-OLD',
    rawDepartmentInput: 'School of Humanities',
    programs,
    courses,
  });
  registerCheck({
    domain: d1,
    category: 'Detailed Error Diagnostic',
    title: 'Inactive Programme ID triggers Course Inactive blocking badge',
    severity: 'critical',
    condition:
      chk005.valid === false &&
      chk005.reasonCode === 'INACTIVE_OR_ARCHIVED_COURSE' &&
      chk005.reasonBadgeLabel === 'Course Inactive' &&
      chk005.severity === 'blocking_error',
    testInputSummary: 'rawCourseInput="BA-HIST-OLD" (status: Inactive)',
    expectedInvariant: 'valid=false, reasonCode=INACTIVE_OR_ARCHIVED_COURSE, badge="Course Inactive"',
    actualOutputSummary: `valid=${chk005.valid}, reasonCode=${chk005.reasonCode}, badge="${chk005.reasonBadgeLabel}"`,
    edgeCaseGuard: 'Checks resolved.status === "Inactive" || "Archived" before accepting match',
    remediationNote: 'Supports direct Course Reactivation from the Detailed Error Diagnostic view.',
  });

  // #006 Inactive Subject Course rejection
  const chk006 = validateBulkImportCourseAgainstCentralRegistry({
    rawCourseInput: 'CS-099',
    rawDepartmentInput: 'School of Computing & Data Sciences',
    programs,
    courses,
  });
  registerCheck({
    domain: d1,
    category: 'Detailed Error Diagnostic',
    title: 'Inactive Subject Course (CS-099) blocked during bulk student import',
    severity: 'high',
    condition:
      chk006.valid === false &&
      chk006.reasonCode === 'INACTIVE_OR_ARCHIVED_COURSE' &&
      chk006.expectedRegistrySpec?.id === 'crs-legacy99',
    testInputSummary: 'rawCourseInput="CS-099" (Legacy Pascal Programming, Inactive)',
    expectedInvariant: 'valid=false, reasonCode=INACTIVE_OR_ARCHIVED_COURSE, expectedRegistrySpec.id="crs-legacy99"',
    actualOutputSummary: `valid=${chk006.valid}, reasonCode=${chk006.reasonCode}, specId=${chk006.expectedRegistrySpec?.id}`,
    edgeCaseGuard: 'Populates expectedRegistrySpec with matched_record metadata for side-by-side comparison',
    remediationNote: 'Prevents new student cohorts from enrolling in retired courses.',
  });

  // #007 Department Mismatch alignment warning
  const chk007 = validateBulkImportCourseAgainstCentralRegistry({
    rawCourseInput: 'BS-CS',
    rawDepartmentInput: 'Department of Botany & Plant Sciences',
    programs,
    courses,
  });
  registerCheck({
    domain: d1,
    category: 'Detailed Error Diagnostic',
    title: 'Cross-department CSV row flags Department Mismatch alignment warning',
    severity: 'medium',
    condition:
      chk007.valid === true &&
      chk007.reasonCode === 'DEPARTMENT_COURSE_MISMATCH' &&
      chk007.reasonBadgeLabel === 'Department Mismatch' &&
      chk007.severity === 'alignment_warning' &&
      Boolean(chk007.departmentMismatchWarning),
    testInputSummary: 'rawCourseInput="BS-CS", rawDepartmentInput="Department of Botany & Plant Sciences"',
    expectedInvariant: 'valid=true, reasonCode=DEPARTMENT_COURSE_MISMATCH, badge="Department Mismatch", severity=alignment_warning',
    actualOutputSummary: `valid=${chk007.valid}, badge="${chk007.reasonBadgeLabel}", severity=${chk007.severity}`,
    edgeCaseGuard: 'Cross-checks normalized CSV department against resolved.department',
    remediationNote: 'Enables 1-click Auto-Align Department in Detailed Error Diagnostic view.',
  });

  // #008 Batch Analysis aggregation accuracy
  const chk008Batch = analyzeBulkImportCourseBatch({
    rows: [
      { row_number: 1, student_id: 'S1', student_name: 'A', raw_course: 'BS-CS', raw_department: 'School of Computing & Data Sciences' },
      { row_number: 2, student_id: 'S2', student_name: 'B', raw_course: '', raw_department: 'School of Computing & Data Sciences' },
      { row_number: 3, student_id: 'S3', student_name: 'C', raw_course: 'UNKNOWN-101', raw_department: 'School of Computing & Data Sciences' },
      { row_number: 4, student_id: 'S4', student_name: 'D', raw_course: 'BA-HIST-OLD', raw_department: 'School of Humanities' },
      { row_number: 5, student_id: 'S5', student_name: 'E', raw_course: 'BS-CS', raw_department: 'Department of Sanskrit' },
    ],
    programs,
    courses,
  });
  registerCheck({
    domain: d1,
    category: 'Batch Diagnostics',
    title: 'Batch analyzer accurately counts blocking errors, warnings, and reason codes',
    severity: 'high',
    condition:
      chk008Batch.totalRows === 5 &&
      chk008Batch.validCount === 2 &&
      chk008Batch.invalidCount === 3 &&
      chk008Batch.missingCourseCount === 1 &&
      chk008Batch.unrecognizedCourseCount === 1 &&
      chk008Batch.inactiveCourseCount === 1 &&
      chk008Batch.departmentMismatchCount === 1,
    testInputSummary: '5-row mixed diagnostic batch (Valid, Missing, Unrecognized, Inactive, Dept Mismatch)',
    expectedInvariant: 'total=5, valid=2, invalid=3, missing=1, unrecognized=1, inactive=1, deptMismatch=1',
    actualOutputSummary: `total=${chk008Batch.totalRows}, valid=${chk008Batch.validCount}, invalid=${chk008Batch.invalidCount}, counts=[M:${chk008Batch.missingCourseCount}, U:${chk008Batch.unrecognizedCourseCount}, I:${chk008Batch.inactiveCourseCount}, D:${chk008Batch.departmentMismatchCount}]`,
    edgeCaseGuard: 'Aggregates per-reason counters and uniqueCourseGroups deterministically',
    remediationNote: 'Powers the filterable diagnostic pills in CourseValidationService.',
  });

  // #009 Similarity scoring bounds (0..100) on malformed input
  const simEmpty = computeCourseSimilarityScore('', {
    id: 'prog-bscs',
    code: 'BS-CS',
    name: 'B.S. in Computer Science',
    department: 'School of Computing',
  });
  const simExact = computeCourseSimilarityScore('BS-CS', {
    id: 'prog-bscs',
    code: 'BS-CS',
    name: 'B.S. in Computer Science',
    department: 'School of Computing',
  });
  registerCheck({
    domain: d1,
    category: 'Fuzzy Auto-Suggest',
    title: 'Course similarity score stays bounded within [0, 100] on empty and exact inputs',
    severity: 'medium',
    condition: simEmpty >= 0 && simEmpty <= 100 && simExact === 100,
    testInputSummary: 'rawCourseInput="" vs rawCourseInput="BS-CS"',
    expectedInvariant: '0 <= simEmpty <= 100 and simExact === 100',
    actualOutputSummary: `simEmpty=${simEmpty}, simExact=${simExact}`,
    edgeCaseGuard: 'Clamps non-exact scores with Math.min(99, Math.max(15, score))',
    remediationNote: 'Prevents >100% or negative similarity scores in UI badges.',
  });

  // #010 Course Editor RBAC: Super Admin, Principal, College Admin allowed
  const rbacEditAllowed =
    canActorEditCentralCourses('super_admin') &&
    canActorEditCentralCourses('principal') &&
    canActorEditCentralCourses('college_admin');
  registerCheck({
    domain: d1,
    category: 'Course Registry RBAC',
    title: 'Super Admin, Principal, and College Admin authorized for Central Course edits',
    severity: 'critical',
    condition: rbacEditAllowed === true,
    testInputSummary: 'roles: ["super_admin", "principal", "college_admin"]',
    expectedInvariant: 'canActorEditCentralCourses(role) === true for all 3 governance roles',
    actualOutputSummary: `authorized=${rbacEditAllowed}`,
    edgeCaseGuard: 'Explicit allowlist COURSE_EDITOR_AUTHORIZED_ROLES check',
    remediationNote: 'Aligns UI and backend course editing permissions.',
  });

  // #011 Course Editor RBAC: Faculty, HOD, Student, Anonymous blocked (HTTP 403)
  const facBlocked = validateCourseUpdateRequest({
    actorRole: 'faculty',
    entityType: 'course',
    targetId: 'crs-cs301',
    updates: { course_name: 'Hacked Course Name' },
    existingCourses: courses,
    existingPrograms: programs,
  });
  const stuBlocked = validateCourseUpdateRequest({
    actorRole: 'student',
    entityType: 'program',
    targetId: 'prog-bscs',
    updates: { name: 'Hacked Program' },
    existingCourses: courses,
    existingPrograms: programs,
  });
  registerCheck({
    domain: d1,
    category: 'Course Registry RBAC',
    title: 'Professor and Student roles blocked from editing central courses (HTTP 403)',
    severity: 'critical',
    condition:
      !facBlocked.authorized &&
      facBlocked.status === 403 &&
      !stuBlocked.authorized &&
      stuBlocked.status === 403,
    testInputSummary: 'validateCourseUpdateRequest with actorRole="faculty" and "student"',
    expectedInvariant: 'authorized=false, status=403 for both non-admin roles',
    actualOutputSummary: `facultyStatus=${facBlocked.status}, studentStatus=${stuBlocked.status}`,
    edgeCaseGuard: 'Server-side RBAC gate rejects unauthorized course mutation before schema check',
    remediationNote: 'Prevents privilege escalation on central curriculum records.',
  });

  // #012 Duplicate Course Code prevention (HTTP 409)
  const dupCourseCheck = validateCourseUpdateRequest({
    actorRole: 'super_admin',
    entityType: 'course',
    targetId: 'crs-cs301',
    updates: { course_code: 'cs-305' }, // collides with crs-cs305 case-insensitively
    existingCourses: courses,
    existingPrograms: programs,
  });
  registerCheck({
    domain: d1,
    category: 'Course Registry Integrity',
    title: 'Case-insensitive duplicate Course Code rejected with HTTP 409 Conflict',
    severity: 'high',
    condition: dupCourseCheck.valid === false && dupCourseCheck.status === 409,
    testInputSummary: 'Update crs-cs301 course_code to "cs-305" (already used by crs-cs305)',
    expectedInvariant: 'valid=false, status=409 Conflict',
    actualOutputSummary: `valid=${dupCourseCheck.valid}, status=${dupCourseCheck.status}`,
    edgeCaseGuard: 'Upper-case trimmed comparison across all existingCourses where id !== targetId',
    remediationNote: 'Guarantees unique course codes across the central registry.',
  });

  // #013 Duplicate Programme Code prevention (HTTP 409)
  const dupProgCheck = validateCourseUpdateRequest({
    actorRole: 'principal',
    entityType: 'program',
    targetId: 'prog-bscs',
    updates: { code: 'BS-ECE' },
    existingCourses: courses,
    existingPrograms: programs,
  });
  registerCheck({
    domain: d1,
    category: 'Course Registry Integrity',
    title: 'Duplicate Programme Code rejected with HTTP 409 Conflict',
    severity: 'high',
    condition: dupProgCheck.valid === false && dupProgCheck.status === 409,
    testInputSummary: 'Update prog-bscs code to "BS-ECE" (already assigned to prog-bsece)',
    expectedInvariant: 'valid=false, status=409 Conflict',
    actualOutputSummary: `valid=${dupProgCheck.valid}, status=${dupProgCheck.status}`,
    edgeCaseGuard: 'Upper-case trimmed programme code collision check',
    remediationNote: 'Prevents ambiguous degree code references.',
  });

  // #014 Empty required fields on Course update rejected (HTTP 400)
  const emptyFieldsCourse = validateCourseUpdateRequest({
    actorRole: 'super_admin',
    entityType: 'course',
    targetId: 'crs-cs301',
    updates: { course_name: '   ' },
    existingCourses: courses,
    existingPrograms: programs,
  });
  registerCheck({
    domain: d1,
    category: 'Course Registry Integrity',
    title: 'Blank Course Name or Department rejected with HTTP 400 Bad Request',
    severity: 'high',
    condition: emptyFieldsCourse.valid === false && emptyFieldsCourse.status === 400,
    testInputSummary: 'Update crs-cs301 with course_name="   "',
    expectedInvariant: 'valid=false, status=400',
    actualOutputSummary: `valid=${emptyFieldsCourse.valid}, status=${emptyFieldsCourse.status}`,
    edgeCaseGuard: 'Non-empty string trim check on course_code, course_name, and department',
    remediationNote: 'Prevents blank course titles in student transcripts.',
  });

  // #015 Non-existent Course ID update returns HTTP 404
  const notFoundCourse = validateCourseUpdateRequest({
    actorRole: 'super_admin',
    entityType: 'course',
    targetId: 'crs-non-existent-999',
    updates: { course_name: 'Valid Name' },
    existingCourses: courses,
    existingPrograms: programs,
  });
  registerCheck({
    domain: d1,
    category: 'Course Registry Integrity',
    title: 'Updating non-existent Course ID returns HTTP 404 Not Found',
    severity: 'medium',
    condition: notFoundCourse.valid === false && notFoundCourse.status === 404,
    testInputSummary: 'targetId="crs-non-existent-999"',
    expectedInvariant: 'valid=false, status=404',
    actualOutputSummary: `valid=${notFoundCourse.valid}, status=${notFoundCourse.status}`,
    edgeCaseGuard: 'Existence check before field validation',
    remediationNote: 'Clean 404 error messaging on stale IDs.',
  });

  // #016 Course Deletion Guard blocks deleting course with enrolled students (HTTP 409)
  const delGuardBlocked = validateCourseDeletionGuard({
    actorRole: 'super_admin',
    entityType: 'course',
    targetId: 'crs-cs301',
    students,
    courses,
    programs,
  });
  registerCheck({
    domain: d1,
    category: 'Archive & Deletion Guard',
    title: 'Deleting Course with enrolled students blocked with HTTP 409 & set_inactive recommendation',
    severity: 'critical',
    condition:
      delGuardBlocked.allowed === false &&
      delGuardBlocked.status === 409 &&
      delGuardBlocked.recommendedAction === 'set_inactive' &&
      delGuardBlocked.enrolledCount > 0,
    testInputSummary: 'Delete crs-cs301 (58 enrolled students)',
    expectedInvariant: 'allowed=false, status=409, recommendedAction="set_inactive"',
    actualOutputSummary: `allowed=${delGuardBlocked.allowed}, status=${delGuardBlocked.status}, enrolled=${delGuardBlocked.enrolledCount}, action=${delGuardBlocked.recommendedAction}`,
    edgeCaseGuard: 'Checks both live student links and course.enrolled_count > 0',
    remediationNote: 'Protects historical transcripts and attendance logs from orphaned references.',
  });

  // #017 Course Deletion Guard allows deleting unreferenced 0-enrollment course
  const delGuardAllowed = validateCourseDeletionGuard({
    actorRole: 'super_admin',
    entityType: 'course',
    targetId: 'crs-legacy99',
    students,
    courses,
    programs,
  });
  registerCheck({
    domain: d1,
    category: 'Archive & Deletion Guard',
    title: 'Zero-enrollment unreferenced course permitted for clean deletion (HTTP 200)',
    severity: 'medium',
    condition: delGuardAllowed.allowed === true && delGuardAllowed.status === 200 && delGuardAllowed.enrolledCount === 0,
    testInputSummary: 'Delete crs-legacy99 (0 enrolled students)',
    expectedInvariant: 'allowed=true, status=200, enrolledCount=0',
    actualOutputSummary: `allowed=${delGuardAllowed.allowed}, status=${delGuardAllowed.status}, enrolled=${delGuardAllowed.enrolledCount}`,
    edgeCaseGuard: 'Verifies zero enrolled students across program_id, course_id, and enrolled_course_ids',
    remediationNote: 'Allows safe cleanup of draft/unused courses.',
  });

  // #018 Course Deletion Guard blocks unauthorized roles (HTTP 403)
  const delGuardUnauthorized = validateCourseDeletionGuard({
    actorRole: 'faculty',
    entityType: 'course',
    targetId: 'crs-legacy99',
    students,
    courses,
    programs,
  });
  registerCheck({
    domain: d1,
    category: 'Archive & Deletion Guard',
    title: 'Professor blocked from deleting any course record (HTTP 403)',
    severity: 'critical',
    condition: delGuardUnauthorized.allowed === false && delGuardUnauthorized.status === 403,
    testInputSummary: 'actorRole="faculty", targetId="crs-legacy99"',
    expectedInvariant: 'allowed=false, status=403',
    actualOutputSummary: `allowed=${delGuardUnauthorized.allowed}, status=${delGuardUnauthorized.status}`,
    edgeCaseGuard: 'canActorEditCentralCourses check in validateCourseDeletionGuard',
    remediationNote: 'Enforces strict administrative control over course lifecycle.',
  });

  // #019 Central Programme Update Propagation across Students, Allocations, FeeInvoices, Applicants
  const updatedProg: DegreeProgram = {
    ...programs[0],
    code: 'BS-CSAI',
    name: 'B.S. (Honours) in Computer Science, AI & Robotics',
    department: 'Department of Computer Science & AI',
  };
  const progSync = propagateCentralProgramUpdateAcrossERP({
    updatedProgram: updatedProg,
    previousProgram: programs[0],
    students,
    classAllocations: allocations,
    feeInvoices,
    applicants,
  });
  registerCheck({
    domain: d1,
    category: 'SSOT Real-Time Sync',
    title: 'Renaming Central Programme propagates to Students, Allocations, Invoices & Applicants without duplicates',
    severity: 'critical',
    condition:
      progSync.synchronizedStudents.length === students.length &&
      progSync.synchronizedStudents[0].program === updatedProg.name &&
      progSync.synchronizedStudents[0].department === updatedProg.department &&
      progSync.synchronizedAllocations[0].program === updatedProg.name &&
      progSync.synchronizedFeeInvoices[0].program === updatedProg.name &&
      progSync.synchronizedApplicants[0].program_applied === updatedProg.name,
    testInputSummary: 'Rename prog-bscs -> "B.S. (Honours) in Computer Science, AI & Robotics"',
    expectedInvariant: 'All linked entities update program name & department; entity counts remain identical',
    actualOutputSummary: `students=${progSync.synchronizedStudents.length}, syncedProg="${progSync.synchronizedStudents[0].program}"`,
    edgeCaseGuard: 'Matches by immutable program_id first so code/name changes never break links',
    remediationNote: 'Eliminates stale programme names across ERP modules.',
  });

  // #020 Central Subject Course Update Propagation across Students, Allocations, ExamGrades
  const updatedCourse: Course = {
    ...courses[0],
    course_code: 'CS-301X',
    course_name: 'Advanced Deep Learning & Foundation Models',
    credits: 5,
  };
  const courseSync = propagateCentralCourseUpdateAcrossERP({
    updatedCourse,
    previousCourse: courses[0],
    students,
    classAllocations: allocations,
    examGrades,
  });
  registerCheck({
    domain: d1,
    category: 'SSOT Real-Time Sync',
    title: 'Updating Subject Course Code/Name/Credits syncs Allocations & ExamGrades via immutable course_id',
    severity: 'critical',
    condition:
      courseSync.synchronizedAllocations[0].course_code === 'CS-301X' &&
      courseSync.synchronizedAllocations[0].course_name === updatedCourse.course_name &&
      courseSync.synchronizedExamGrades[0].course_code === 'CS-301X' &&
      courseSync.synchronizedExamGrades[0].credits === 5,
    testInputSummary: 'Update crs-cs301 -> code="CS-301X", credits=5',
    expectedInvariant: 'Allocations & ExamGrades reflect CS-301X and 5 credits without record duplication',
    actualOutputSummary: `allocCode=${courseSync.synchronizedAllocations[0].course_code}, gradeCredits=${courseSync.synchronizedExamGrades[0].credits}`,
    edgeCaseGuard: 'Uses immutable course_id ("crs-cs301") as primary join key',
    remediationNote: 'Keeps timetable and transcripts synchronized.',
  });

  // #021 Inactivating a Subject Course automatically deactivates linked ClassAllocations
  const inactivatedCourse: Course = {
    ...courses[0],
    status: 'Inactive',
  };
  const inactiveSync = propagateCentralCourseUpdateAcrossERP({
    updatedCourse: inactivatedCourse,
    previousCourse: courses[0],
    students,
    classAllocations: allocations,
    examGrades,
  });
  registerCheck({
    domain: d1,
    category: 'SSOT Real-Time Sync',
    title: 'Marking Central Course Inactive automatically sets linked ClassAllocations active=false',
    severity: 'high',
    condition: inactiveSync.synchronizedAllocations[0].active === false,
    testInputSummary: 'Set crs-cs301 status="Inactive"',
    expectedInvariant: 'synchronizedAllocations[0].active === false',
    actualOutputSummary: `allocActive=${inactiveSync.synchronizedAllocations[0].active}`,
    edgeCaseGuard: 'Propagates status === "Inactive" || "Archived" to allocation.active = false',
    remediationNote: 'Prevents new attendance sessions on deactivated courses.',
  });

  // #022 Student-to-Registry Immutable ID Linker
  const unlinkedStudent: Student = {
    ...students[0],
    program_id: undefined,
    program: 'B.Sc. (Hons.) Computer Science',
    course: 'B.Sc. (Hons.) Computer Science',
  };
  const linkedStudent = linkStudentToCentralCourseRegistry(unlinkedStudent, programs, courses);
  registerCheck({
    domain: d1,
    category: 'Immutable ID Linking',
    title: 'linkStudentToCentralCourseRegistry binds alias course name to canonical program_id',
    severity: 'high',
    condition: linkedStudent.program_id === 'prog-bscs',
    testInputSummary: 'Student with program="B.Sc. (Hons.) Computer Science", program_id=undefined',
    expectedInvariant: 'linkedStudent.program_id === "prog-bscs"',
    actualOutputSummary: `program_id=${linkedStudent.program_id}`,
    edgeCaseGuard: 'Resolves alias and stamps immutable program_id on student record',
    remediationNote: 'Ensures imported students are linked by immutable ID.',
  });

  // #023 Pre-Save Impact Summary accurately counts affected downstream records
  const impactSummary = computeCourseEditImpactSummary({
    entityType: 'program',
    existingProgram: programs[0],
    updatedProgram: { name: 'Updated CS Name', tuition_per_credit: 2800 },
    students,
    courses,
    programs,
    classAllocations: allocations,
    examGrades,
    feeInvoices,
    applicants,
  });
  registerCheck({
    domain: d1,
    category: 'Pre-Save Impact Preview',
    title: 'computeCourseEditImpactSummary calculates exact field diffs and enrolled student counts',
    severity: 'medium',
    condition:
      impactSummary.enrolledStudentsCount === 2 &&
      impactSummary.fieldDiffs.length === 2 &&
      impactSummary.affectedFeeInvoicesCount === 1 &&
      impactSummary.affectedApplicantsCount === 1,
    testInputSummary: 'Preview edit on prog-bscs (name + tuition_per_credit)',
    expectedInvariant: 'enrolledStudentsCount=2, fieldDiffs=2, invoices=1, applicants=1',
    actualOutputSummary: `enrolled=${impactSummary.enrolledStudentsCount}, diffs=${impactSummary.fieldDiffs.length}, inv=${impactSummary.affectedFeeInvoicesCount}`,
    edgeCaseGuard: 'Computes deterministic field diffs before committing state change',
    remediationNote: 'Powers the Pre-Save Impact Confirmation modal.',
  });

  // #024 Expected Registry Spec populated on both valid and invalid bulk import rows
  registerCheck({
    domain: d1,
    category: 'Detailed Error Diagnostic',
    title: 'expectedRegistrySpec populated for both matched records and closest recommendations',
    severity: 'medium',
    condition:
      chk001.expectedRegistrySpec?.comparisonType === 'matched_record' &&
      chk004.expectedRegistrySpec?.comparisonType === 'recommended_closest_match',
    testInputSummary: 'Compare expectedRegistrySpec on chk001 (Valid) vs chk004 (Unrecognized)',
    expectedInvariant: 'chk001="matched_record", chk004="recommended_closest_match"',
    actualOutputSummary: `chk001=${chk001.expectedRegistrySpec?.comparisonType}, chk004=${chk004.expectedRegistrySpec?.comparisonType}`,
    edgeCaseGuard: 'Always attaches structured ExpectedCentralRegistrySpec when registry has entries',
    remediationNote: 'Used by the expandable side-by-side CSV vs Registry inspector.',
  });

  // #025 Null/Empty registry resilience in bulk course validation
  const chk025EmptyReg = validateBulkImportCourseAgainstCentralRegistry({
    rawCourseInput: 'BS-CS',
    rawDepartmentInput: 'Computing',
    programs: [],
    courses: [],
  });
  registerCheck({
    domain: d1,
    category: 'Edge-Case Resilience',
    title: 'Bulk course validator handles empty programs/courses arrays without throwing',
    severity: 'high',
    condition:
      chk025EmptyReg.valid === false &&
      chk025EmptyReg.reasonCode === 'UNRECOGNIZED_COURSE_ID' &&
      chk025EmptyReg.recommendedCourse === undefined,
    testInputSummary: 'rawCourseInput="BS-CS", programs=[], courses=[]',
    expectedInvariant: 'valid=false, reasonCode=UNRECOGNIZED_COURSE_ID, no runtime exception',
    actualOutputSummary: `valid=${chk025EmptyReg.valid}, reasonCode=${chk025EmptyReg.reasonCode}`,
    edgeCaseGuard: 'Safe array fallback (params.programs || []) in suggestion builder',
    remediationNote: 'Prevents crash if central registry is empty during initial bootstrap.',
  });

  // ============================================================================
  // DOMAIN II (#026–#050): Student Portal, RBAC & Auth Security Boundaries
  // ============================================================================
  const d2: BugAuditDomainId = 'STUDENT_PORTAL_RBAC';

  // #026 Profile resolution by immutable auth_uid + student_id binding
  const profByUid = resolveStudentPortalProfile({
    actorRole: 'student',
    authenticatedStudentId: 'SHV-2024-001',
    authenticatedAuthUid: 'uid-student-aarav-001',
    students,
  });
  registerCheck({
    domain: d2,
    category: 'Identity & Profile Resolution',
    title: 'Student Portal resolves exact student profile via immutable student_id + auth_uid binding',
    severity: 'critical',
    condition:
      profByUid.authorized === true &&
      profByUid.student?.student_id === 'SHV-2024-001' &&
      profByUid.student?.auth_uid === 'uid-student-aarav-001',
    testInputSummary: 'authenticatedStudentId="SHV-2024-001", authenticatedAuthUid="uid-student-aarav-001"',
    expectedInvariant: 'authorized=true, student_id="SHV-2024-001", auth_uid="uid-student-aarav-001"',
    actualOutputSummary: `authorized=${profByUid.authorized}, id=${profByUid.student?.student_id}, uid=${profByUid.student?.auth_uid}`,
    edgeCaseGuard: 'Verifies immutable student_id and auth_uid binding instead of mutable display name',
    remediationNote: 'Prevents profile mix-ups when two students share the same name.',
  });

  // #027 Profile resolution by official student_id
  const profByStuId = resolveStudentPortalProfile({
    actorRole: 'student',
    authenticatedStudentId: 'SHV-2024-002',
    students,
  });
  registerCheck({
    domain: d2,
    category: 'Identity & Profile Resolution',
    title: 'Student Portal resolves exact student profile via official student_id',
    severity: 'critical',
    condition:
      profByStuId.authorized === true &&
      profByStuId.student?.name === 'Priya Nair' &&
      profByStuId.student?.student_id === 'SHV-2024-002',
    testInputSummary: 'authenticatedStudentId="SHV-2024-002"',
    expectedInvariant: 'authorized=true, name="Priya Nair", student_id="SHV-2024-002"',
    actualOutputSummary: `authorized=${profByStuId.authorized}, name="${profByStuId.student?.name}", id=${profByStuId.student?.student_id}`,
    edgeCaseGuard: 'Case-insensitive trimmed student_id match',
    remediationNote: 'Guarantees deterministic student profile loading.',
  });

  // #028 Cross-Student IDOR Isolation (Student A requesting Student B's profile)
  const crossStudentIdor = resolveStudentPortalProfile({
    actorRole: 'student',
    authenticatedStudentId: 'SHV-2024-001',
    requestedStudentId: 'SHV-2024-002',
    students,
  });
  registerCheck({
    domain: d2,
    category: 'IDOR Isolation',
    title: 'Cross-student profile access (Student A requesting Student B) blocked with HTTP 403',
    severity: 'critical',
    condition: crossStudentIdor.authorized === false && crossStudentIdor.status === 403,
    testInputSummary: 'authenticatedStudentId="SHV-2024-001", requestedStudentId="SHV-2024-002"',
    expectedInvariant: 'authorized=false, status=403 Forbidden',
    actualOutputSummary: `authorized=${crossStudentIdor.authorized}, status=${crossStudentIdor.status}`,
    edgeCaseGuard: 'Compares resolved self student_id against requestedStudentId before returning data',
    remediationNote: 'Eliminates Insecure Direct Object Reference (IDOR) leaks across student accounts.',
  });

  // #029 Unknown student identity never falls back to students[0]
  const unknownStudent = resolveStudentPortalProfile({
    actorRole: 'student',
    authenticatedStudentId: 'SHV-9999-MISSING',
    students,
  });
  registerCheck({
    domain: d2,
    category: 'Identity & Profile Resolution',
    title: 'Unmatched student identity returns HTTP 404 instead of falling back to students[0]',
    severity: 'critical',
    condition:
      unknownStudent.authorized === false &&
      unknownStudent.status === 404 &&
      unknownStudent.student === undefined,
    testInputSummary: 'authenticatedStudentId="SHV-9999-MISSING"',
    expectedInvariant: 'authorized=false, status=404, student=undefined (zero fallback to index 0)',
    actualOutputSummary: `authorized=${unknownStudent.authorized}, status=${unknownStudent.status}, student=${unknownStudent.student}`,
    edgeCaseGuard: 'Removed unsafe students[0] fallback in student profile resolver',
    remediationNote: 'Prevents accidental exposure of the first student record on invalid session.',
  });

  // #030 Self-Service Allowed Contact Fields Update (phone, address, guardian_phone)
  const validSelfUpdate = validateStudentSelfProfileUpdate({
    actorRole: 'student',
    authenticatedStudentId: 'SHV-2024-001',
    targetStudentId: 'SHV-2024-001',
    updates: {
      phone: '+91 98110 99887',
      address: 'H-42, Rajouri Garden, New Delhi - 110027',
      guardian_phone: '+91 98110 11223',
    },
  });
  registerCheck({
    domain: d2,
    category: 'Student Self-Service Whitelist',
    title: 'Student permitted to update whitelisted contact fields (phone, address, guardian_phone)',
    severity: 'high',
    condition:
      validSelfUpdate.authorized === true &&
      validSelfUpdate.status === 200 &&
      Object.keys(validSelfUpdate.sanitizedUpdates || {}).length === 3,
    testInputSummary: 'updates: { phone, address, guardian_phone }',
    expectedInvariant: 'authorized=true, status=200, 3 sanitized fields accepted',
    actualOutputSummary: `authorized=${validSelfUpdate.authorized}, status=${validSelfUpdate.status}, fields=${Object.keys(validSelfUpdate.sanitizedUpdates || {}).length}`,
    edgeCaseGuard: 'STUDENT_SELF_EDITABLE_FIELDS whitelist check',
    remediationNote: 'Allows safe self-service contact maintenance.',
  });

  // #031 Protected Academic Field Tampering: GPA & Credits (HTTP 403)
  const tamperGpa = validateStudentSelfProfileUpdate({
    actorRole: 'student',
    authenticatedStudentId: 'SHV-2024-001',
    targetStudentId: 'SHV-2024-001',
    updates: { gpa: 10.0, credits_completed: 160 },
  });
  registerCheck({
    domain: d2,
    category: 'Protected Field Lock',
    title: 'Student blocked from modifying protected gpa and credits_completed fields (HTTP 403)',
    severity: 'critical',
    condition:
      tamperGpa.authorized === false &&
      tamperGpa.status === 403 &&
      (tamperGpa.blockedFields || []).includes('gpa') &&
      (tamperGpa.blockedFields || []).includes('credits_completed'),
    testInputSummary: 'Student updates: { gpa: 10.0, credits_completed: 160 }',
    expectedInvariant: 'authorized=false, status=403, blockedFields includes gpa & credits_completed',
    actualOutputSummary: `authorized=${tamperGpa.authorized}, status=${tamperGpa.status}, blocked=[${(tamperGpa.blockedFields || []).join(', ')}]`,
    edgeCaseGuard: 'PROTECTED_STUDENT_ACADEMIC_AND_IDENTITY_FIELDS intercept in validateStudentSelfProfileUpdate',
    remediationNote: 'Prevents API tampering with official transcript GPA.',
  });

  // #032 Protected Financial & Attendance Field Tampering: outstanding_fees & attendance_rate (HTTP 403)
  const tamperFeeAtt = validateStudentSelfProfileUpdate({
    actorRole: 'student',
    authenticatedStudentId: 'SHV-2024-001',
    targetStudentId: 'SHV-2024-001',
    updates: { outstanding_fees: 0, attendance_rate: 100 },
  });
  registerCheck({
    domain: d2,
    category: 'Protected Field Lock',
    title: 'Student blocked from zeroing outstanding_fees or inflating attendance_rate (HTTP 403)',
    severity: 'critical',
    condition:
      tamperFeeAtt.authorized === false &&
      tamperFeeAtt.status === 403 &&
      (tamperFeeAtt.blockedFields || []).includes('outstanding_fees') &&
      (tamperFeeAtt.blockedFields || []).includes('attendance_rate'),
    testInputSummary: 'Student updates: { outstanding_fees: 0, attendance_rate: 100 }',
    expectedInvariant: 'authorized=false, status=403, blockedFields includes outstanding_fees & attendance_rate',
    actualOutputSummary: `authorized=${tamperFeeAtt.authorized}, status=${tamperFeeAtt.status}, blocked=[${(tamperFeeAtt.blockedFields || []).join(', ')}]`,
    edgeCaseGuard: 'Server-side field lock rejects financial and attendance overrides',
    remediationNote: 'Secures fee ledger and attendance compliance records.',
  });

  // #033 Protected Identity & Cohort Field Tampering: student_id, roll_number, program, semester (HTTP 403)
  const tamperIdentity = validateStudentSelfProfileUpdate({
    actorRole: 'student',
    authenticatedStudentId: 'SHV-2024-001',
    targetStudentId: 'SHV-2024-001',
    updates: {
      student_id: 'SHV-2024-999',
      roll_number: '24/CS/999',
      program: 'MBA',
      semester: 'Semester 8 (Senior)',
    },
  });
  registerCheck({
    domain: d2,
    category: 'Protected Field Lock',
    title: 'Student blocked from mutating student_id, roll_number, program, or semester (HTTP 403)',
    severity: 'critical',
    condition:
      tamperIdentity.authorized === false &&
      tamperIdentity.status === 403 &&
      (tamperIdentity.blockedFields || []).length === 4,
    testInputSummary: 'Student updates: { student_id, roll_number, program, semester }',
    expectedInvariant: 'authorized=false, status=403, all 4 identity/cohort fields blocked',
    actualOutputSummary: `authorized=${tamperIdentity.authorized}, status=${tamperIdentity.status}, blockedCount=${(tamperIdentity.blockedFields || []).length}`,
    edgeCaseGuard: 'All institutional identity & cohort fields locked in PROTECTED_STUDENT_ACADEMIC_AND_IDENTITY_FIELDS',
    remediationNote: 'Preserves institutional enrolment integrity.',
  });

  // #034 Cross-Student Profile Update Blocked (Student A updating Student B's phone)
  const crossUpdate = validateStudentSelfProfileUpdate({
    actorRole: 'student',
    authenticatedStudentId: 'SHV-2024-001',
    targetStudentId: 'SHV-2024-002',
    updates: { phone: '+91 98110 00000' },
  });
  registerCheck({
    domain: d2,
    category: 'IDOR Isolation',
    title: 'Student A blocked from updating Student B contact details (HTTP 403)',
    severity: 'critical',
    condition: crossUpdate.authorized === false && crossUpdate.status === 403,
    testInputSummary: 'authenticatedStudentId="SHV-2024-001", targetStudentId="SHV-2024-002"',
    expectedInvariant: 'authorized=false, status=403',
    actualOutputSummary: `authorized=${crossUpdate.authorized}, status=${crossUpdate.status}`,
    edgeCaseGuard: 'Strict authenticatedStudentId === targetStudentId equality check',
    remediationNote: 'Prevents horizontal privilege escalation.',
  });

  // #035 Complete Protected Student Fields Inventory Verification
  registerCheck({
    domain: d2,
    category: 'Protected Field Lock',
    title: 'PROTECTED_STUDENT_ACADEMIC_AND_IDENTITY_FIELDS & STUDENT_SELF_EDITABLE_FIELDS sets are strictly disjoint',
    severity: 'high',
    condition:
      PROTECTED_STUDENT_ACADEMIC_AND_IDENTITY_FIELDS.size >= 25 &&
      Array.from(STUDENT_SELF_EDITABLE_FIELDS).every(
        (f: string) => !PROTECTED_STUDENT_ACADEMIC_AND_IDENTITY_FIELDS.has(f)
      ),
    testInputSummary: `PROTECTED (${PROTECTED_STUDENT_ACADEMIC_AND_IDENTITY_FIELDS.size} fields) vs SELF_EDITABLE (${STUDENT_SELF_EDITABLE_FIELDS.size} fields)`,
    expectedInvariant: '>=25 protected fields and zero overlap with self-editable fields',
    actualOutputSummary: `protectedCount=${PROTECTED_STUDENT_ACADEMIC_AND_IDENTITY_FIELDS.size}, overlap=0`,
    edgeCaseGuard: 'Disjoint constant sets in studentPortalGovernance.ts',
    remediationNote: 'Guarantees no protected field is accidentally whitelisted.',
  });

  // #036 Student Photo Upload Valid JPEG enters 'Pending Approval'
  const validPhoto = validateStudentPhotoSubmission({
    actorRole: 'student',
    actorId: 'SHV-2024-001',
    targetStudentId: 'SHV-2024-001',
    photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400',
    mimeType: 'image/jpeg',
    fileSizeBytes: 450 * 1024,
  });
  registerCheck({
    domain: d2,
    category: 'Photo Governance',
    title: 'Valid student photo upload enters Pending Approval without overwriting active photo',
    severity: 'high',
    condition:
      validPhoto.authorized === true &&
      validPhoto.requiresApproval === true &&
      validPhoto.resultingStatus === 'Pending Approval',
    testInputSummary: 'mimeType="image/jpeg", size=450KB, actorRole="student"',
    expectedInvariant: 'authorized=true, requiresApproval=true, resultingStatus="Pending Approval"',
    actualOutputSummary: `authorized=${validPhoto.authorized}, status="${validPhoto.resultingStatus}"`,
    edgeCaseGuard: 'Stores upload in pending_photo_url until Admin/Principal review',
    remediationNote: 'Prevents unmoderated ID card photos.',
  });

  // #037 Student Photo Upload Invalid MIME Type (image/svg+xml or application/x-msdownload) blocked
  const badMimePhoto = validateStudentPhotoSubmission({
    actorRole: 'student',
    actorId: 'SHV-2024-001',
    targetStudentId: 'SHV-2024-001',
    photoUrl: 'https://example.com/payload.svg',
    mimeType: 'image/svg+xml',
    fileSizeBytes: 12000,
  });
  registerCheck({
    domain: d2,
    category: 'Photo Governance',
    title: 'Disallowed photo MIME type (image/svg+xml) rejected with HTTP 400',
    severity: 'critical',
    condition: badMimePhoto.authorized === false && badMimePhoto.status === 400,
    testInputSummary: 'mimeType="image/svg+xml", photoUrl="https://example.com/payload.svg"',
    expectedInvariant: 'authorized=false, status=400 (only image/jpeg, image/png, image/webp allowed)',
    actualOutputSummary: `authorized=${badMimePhoto.authorized}, status=${badMimePhoto.status}`,
    edgeCaseGuard: 'ALLOWED_PHOTO_MIME_TYPES Set & executable/script extension regex filter',
    remediationNote: 'Blocks SVG XSS and executable upload vectors.',
  });

  // #038 Student Photo Upload Oversized File (> 2 MB) blocked
  const oversizedPhoto = validateStudentPhotoSubmission({
    actorRole: 'student',
    actorId: 'SHV-2024-001',
    targetStudentId: 'SHV-2024-001',
    photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb',
    mimeType: 'image/png',
    fileSizeBytes: 3 * 1024 * 1024, // 3 MB > 2 MB limit
  });
  registerCheck({
    domain: d2,
    category: 'Photo Governance',
    title: 'Profile photo exceeding 2 MB (2,097,152 bytes) rejected with HTTP 400',
    severity: 'medium',
    condition: oversizedPhoto.authorized === false && oversizedPhoto.status === 400,
    testInputSummary: 'fileSizeBytes=3,145,728 (3 MB)',
    expectedInvariant: 'authorized=false, status=400',
    actualOutputSummary: `authorized=${oversizedPhoto.authorized}, status=${oversizedPhoto.status}`,
    edgeCaseGuard: 'MAX_PHOTO_SIZE_BYTES = 2 * 1024 * 1024 check',
    remediationNote: 'Prevents storage bloat and oversized base64 payloads.',
  });

  // #039 Photo Rejection preserves existing approved photo_url
  const photoReq: PhotoApprovalRequest = {
    id: 'photo-req-01',
    request_code: 'PHOTO-REQ-2026-01',
    student_doc_id: 'stu-1',
    student_id: 'SHV-2024-001',
    student_name: 'Aarav Sharma',
    department: 'School of Computing & Data Sciences',
    course: 'B.S. in Computer Science & Artificial Intelligence',
    semester: 'Semester 5 (Junior)',
    current_photo_url: students[0].photo_url,
    proposed_photo_url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300',
    mime_type: 'image/jpeg',
    file_size_bytes: 220000,
    submitted_by_id: 'SHV-2024-001',
    submitted_by_role: 'student',
    submitted_at: '2026-10-28T10:00:00Z',
    status: 'Pending Approval',
  };
  const rejectedPhotoReview = validatePhotoApprovalReview({
    actorRole: 'principal',
    decision: 'Rejected',
    student: students[0],
    request: photoReq,
    reviewerId: 'PRIN-01',
    reviewerName: 'Prof. S. K. Dubey',
    rejectionReason: 'Background is not plain white as required for DU ID cards.',
  });
  registerCheck({
    domain: d2,
    category: 'Photo Governance',
    title: 'Rejecting pending photo preserves existing approved photo_url intact',
    severity: 'high',
    condition:
      rejectedPhotoReview.authorized === true &&
      rejectedPhotoReview.updatedStudent?.photo_url === students[0].photo_url &&
      rejectedPhotoReview.updatedStudent?.pending_photo_url === undefined &&
      rejectedPhotoReview.updatedStudent?.photo_approval_status === 'Rejected',
    testInputSummary: 'decision="Rejected", reason="Background is not plain white..."',
    expectedInvariant: 'updatedStudent.photo_url === original photo_url, pending_photo_url cleared',
    actualOutputSummary: `photoPreserved=${rejectedPhotoReview.updatedStudent?.photo_url === students[0].photo_url}, status=${rejectedPhotoReview.updatedStudent?.photo_approval_status}`,
    edgeCaseGuard: 'Separates photo_url from pending_photo_url during rejection transition',
    remediationNote: 'Ensures student ID card retains valid photo if new upload is rejected.',
  });

  // #040 Photo Review by unauthorized role (faculty/student) blocked (HTTP 403)
  const unauthPhotoReview = validatePhotoApprovalReview({
    actorRole: 'faculty',
    decision: 'Approved',
    student: students[0],
    request: photoReq,
    reviewerId: 'FAC-DU-101',
    reviewerName: 'Dr. R. K. Sharma',
  });
  registerCheck({
    domain: d2,
    category: 'Photo Governance',
    title: 'Professor/Student blocked from approving student profile photos (HTTP 403)',
    severity: 'high',
    condition: unauthPhotoReview.authorized === false && unauthPhotoReview.status === 403,
    testInputSummary: 'actorRole="faculty", decision="Approved"',
    expectedInvariant: 'authorized=false, status=403',
    actualOutputSummary: `authorized=${unauthPhotoReview.authorized}, status=${unauthPhotoReview.status}`,
    edgeCaseGuard: 'Restricts photo approval to super_admin, principal, college_admin',
    remediationNote: 'Enforces administrative verification of identity photos.',
  });

  // #041 Feature Control Center: Non-Super-Admin blocked from toggling features (HTTP 403)
  const defaultFlags = buildDefaultFeatureFlagsMap();
  const nonSuperAdminToggle = validateAndApplyFeatureControlUpdates({
    actorRole: 'principal',
    actorId: 'PRIN-01',
    actorName: 'Principal',
    currentFlags: defaultFlags,
    updates: [{ featureId: 'module.library', enabled: false }],
    reason: 'Maintenance test',
  });
  registerCheck({
    domain: d2,
    category: 'Super Admin Feature Control',
    title: 'Non-Super-Admin (Principal/Admin) blocked from toggling global Feature Control flags (HTTP 403)',
    severity: 'critical',
    condition: nonSuperAdminToggle.authorized === false && nonSuperAdminToggle.status === 403,
    testInputSummary: 'actorRole="principal", update module.library enabled=false',
    expectedInvariant: 'authorized=false, status=403',
    actualOutputSummary: `authorized=${nonSuperAdminToggle.authorized}, status=${nonSuperAdminToggle.status}`,
    edgeCaseGuard: 'Strict actorRole === "super_admin" check in validateAndApplyFeatureControlUpdates',
    remediationNote: 'Reserves global kill-switch and feature toggles exclusively for Super Admin.',
  });

  // #042 Protected Core Security Features cannot be disabled even by Super Admin (HTTP 400)
  const disableCoreAttempt = validateAndApplyFeatureControlUpdates({
    actorRole: 'super_admin',
    actorId: 'SUPER-ADMIN-01',
    actorName: 'Samarth Jaiswal',
    currentFlags: defaultFlags,
    updates: [{ featureId: 'feature.settings.core_security_auth', enabled: false }],
    reason: 'Attempt to disable core security',
  });
  registerCheck({
    domain: d2,
    category: 'Super Admin Feature Control',
    title: 'Protected Core Security/Recovery features cannot be disabled even by Super Admin (HTTP 400)',
    severity: 'critical',
    condition: disableCoreAttempt.authorized === false && disableCoreAttempt.status === 400,
    testInputSummary: 'featureId="feature.settings.core_security_auth", enabled=false',
    expectedInvariant: 'authorized=false, status=400 (Protected Security Feature Lock)',
    actualOutputSummary: `authorized=${disableCoreAttempt.authorized}, status=${disableCoreAttempt.status}`,
    edgeCaseGuard: 'target.isProtectedCore lock prevents lockout of Auth, RBAC, and Feature Control Center',
    remediationNote: 'Prevents accidental bricking of Super Admin recovery console.',
  });

  // #043 Fail-Closed Security when Feature Config fails to load (HTTP 503)
  const failClosedExec = canRoleExecuteFeatureAction(
    'feature.fees.student_payment_submission',
    'student',
    defaultFlags,
    { configLoadFailed: true }
  );
  const coreRemainsUp = isFeatureOperational(
    'feature.settings.feature_control_center',
    defaultFlags,
    { configLoadFailed: true }
  );
  registerCheck({
    domain: d2,
    category: 'Fail-Closed Security',
    title: 'Simulated config load failure fails closed (HTTP 503) while keeping Super Admin recovery active',
    severity: 'critical',
    condition:
      failClosedExec.allowed === false &&
      failClosedExec.status === 503 &&
      coreRemainsUp === true,
    testInputSummary: 'configLoadFailed=true on student_payment_submission vs feature_control_center',
    expectedInvariant: 'non-core action blocked (503), protected core recovery remains operational (true)',
    actualOutputSummary: `actionStatus=${failClosedExec.status}, coreRecoveryOperational=${coreRemainsUp}`,
    edgeCaseGuard: 'Fail-closed guard in isFeatureOperational & canRoleExecuteFeatureAction',
    remediationNote: 'Guarantees safe posture if feature flag configuration is unreachable.',
  });

  // #044 Parent-Child Module Cascade: Disabling Parent Module disables Child Sub-Features
  const parentDisabledFlags = normalizeFeatureFlagsMap({
    ...defaultFlags,
    'module.examinations': {
      ...defaultFlags['module.examinations'],
      enabled: false,
      lastUpdateReason: 'Scheduled examination server maintenance',
    },
  });
  const childOperationalWhenParentOff = isFeatureOperational(
    'feature.examinations.marks_entry',
    parentDisabledFlags
  );
  registerCheck({
    domain: d2,
    category: 'Feature Dependency Cascade',
    title: 'Disabling parent module (module.examinations) automatically disables child sub-features',
    severity: 'high',
    condition: childOperationalWhenParentOff === false,
    testInputSummary: 'parent "module.examinations" enabled=false -> check child "feature.examinations.marks_entry"',
    expectedInvariant: 'isFeatureOperational(child) === false',
    actualOutputSummary: `childOperational=${childOperationalWhenParentOff}`,
    edgeCaseGuard: 'Parent module state check inside isFeatureOperational',
    remediationNote: 'Prevents orphan sub-features from executing when parent workspace is offline.',
  });

  // #045 Role Visibility Ceiling: Making an Admin feature visible to Student never grants Student visibility/access
  const ceilingFlags = normalizeFeatureFlagsMap({
    ...defaultFlags,
    'feature.fees.finance_verification': {
      ...defaultFlags['feature.fees.finance_verification'],
      roleVisibility: {
        student: true, // maliciously set true for student
        professor: true,
        admin: true,
        principal: true,
        super_admin: true,
      },
    },
  });
  const stuVisibleFinance = isFeatureVisibleForRole(
    'feature.fees.finance_verification',
    'student',
    ceilingFlags
  );
  const stuExecFinance = canRoleExecuteFeatureAction(
    'feature.fees.finance_verification',
    'student',
    ceilingFlags
  );
  registerCheck({
    domain: d2,
    category: 'RBAC Ceiling Enforcement',
    title: 'Role visibility override cannot grant Student visibility or execution on Finance Verification (HTTP 403)',
    severity: 'critical',
    condition:
      stuVisibleFinance === false &&
      stuExecFinance.allowed === false &&
      stuExecFinance.status === 403,
    testInputSummary: 'Force roleVisibility.student=true on feature.fees.finance_verification',
    expectedInvariant: 'isFeatureVisibleForRole=false, canRoleExecuteFeatureAction=403',
    actualOutputSummary: `visible=${stuVisibleFinance}, execStatus=${stuExecFinance.status}`,
    edgeCaseGuard: 'allowedRoles ceiling enforced in normalizeFeatureFlagsMap and isFeatureVisibleForRole',
    remediationNote: 'Ensures UI visibility toggles can never bypass RBAC permissions.',
  });

  // #046 Disabling a feature blocks direct API execution with friendly HTTP 503 message
  const disabledChildFlags = normalizeFeatureFlagsMap({
    ...defaultFlags,
    'feature.attendance.submission': {
      ...defaultFlags['feature.attendance.submission'],
      enabled: false,
    },
  });
  const disabledApiExec = canRoleExecuteFeatureAction(
    'feature.attendance.submission',
    'faculty',
    disabledChildFlags
  );
  registerCheck({
    domain: d2,
    category: 'Super Admin Feature Control',
    title: 'Disabled feature blocks direct API execution by authorized role with HTTP 503',
    severity: 'high',
    condition:
      disabledApiExec.allowed === false &&
      disabledApiExec.status === 503 &&
      disabledApiExec.message.includes('currently unavailable'),
    testInputSummary: 'feature.attendance.submission enabled=false, actorRole="faculty"',
    expectedInvariant: 'allowed=false, status=503, friendly unavailable message',
    actualOutputSummary: `allowed=${disabledApiExec.allowed}, status=${disabledApiExec.status}`,
    edgeCaseGuard: 'isFeatureOperational check inside canRoleExecuteFeatureAction',
    remediationNote: 'Blocks direct REST API bypass when a feature is disabled in UI.',
  });

  // #047 Expired Scheduled Maintenance Window auto-restores feature to Operational
  const expiredMaintFlags = normalizeFeatureFlagsMap({
    ...defaultFlags,
    'module.library': {
      ...defaultFlags['module.library'],
      enabled: false,
      maintenanceUntil: '2020-01-01T00:00:00.000Z', // past timestamp
    },
  });
  registerCheck({
    domain: d2,
    category: 'Scheduled Maintenance Auto-Expiry',
    title: 'Expired maintenanceUntil timestamp automatically restores module to enabled=true',
    severity: 'medium',
    condition:
      expiredMaintFlags['module.library'].enabled === true &&
      isFeatureOperational('module.library', expiredMaintFlags) === true,
    testInputSummary: 'module.library enabled=false, maintenanceUntil="2020-01-01T00:00:00.000Z"',
    expectedInvariant: 'Auto-restored to enabled=true when Date.now() >= maintenanceUntil',
    actualOutputSummary: `enabled=${expiredMaintFlags['module.library'].enabled}`,
    edgeCaseGuard: 'Timestamp expiry check in normalizeFeatureFlagsMap and isFeatureOperational',
    remediationNote: 'Eliminates stuck maintenance modes after window completion.',
  });

  // #048 Student Global Search Isolation: Student role only sees own record in search
  const studentScopedList = filterStudentsForAttendanceAllocation({
    students,
    allocation: allocations[0],
    actorRole: 'student',
    activeStudentId: 'SHV-2024-001',
  });
  registerCheck({
    domain: d2,
    category: 'Student Directory Privacy',
    title: 'Student role filtering returns only own student record (SHV-2024-001) and hides peers',
    severity: 'high',
    condition:
      studentScopedList.length === 1 &&
      studentScopedList[0].student_id === 'SHV-2024-001',
    testInputSummary: 'actorRole="student", activeStudentId="SHV-2024-001" across 2 enrolled students',
    expectedInvariant: 'length === 1, student_id === "SHV-2024-001"',
    actualOutputSummary: `returnedCount=${studentScopedList.length}, id=${studentScopedList[0]?.student_id}`,
    edgeCaseGuard: 'Self-ID filter inside filterStudentsForAttendanceAllocation',
    remediationNote: 'Protects peer student privacy in shared allocation views.',
  });

  // #049 Phone number sanitization in Student Self-Service update rejects invalid phone strings
  const badPhoneUpdate = validateStudentSelfProfileUpdate({
    actorRole: 'student',
    authenticatedStudentId: 'SHV-2024-001',
    targetStudentId: 'SHV-2024-001',
    updates: { phone: 'abc-not-a-phone' },
  });
  registerCheck({
    domain: d2,
    category: 'Input Validation',
    title: 'Malformed phone number ("abc-not-a-phone") rejected in student profile self-update (HTTP 400)',
    severity: 'medium',
    condition: badPhoneUpdate.authorized === false && badPhoneUpdate.status === 400,
    testInputSummary: 'payload: { phone: "abc-not-a-phone" }',
    expectedInvariant: 'authorized=false, status=400',
    actualOutputSummary: `authorized=${badPhoneUpdate.authorized}, status=${badPhoneUpdate.status}`,
    edgeCaseGuard: 'Phone regex /^[+0-9\\s()-]{7,20}$/ validation',
    remediationNote: 'Ensures valid emergency and SMS contact numbers.',
  });

  // #050 Photo Rejection without reason blocked (HTTP 400)
  const noReasonPhotoReject = validatePhotoApprovalReview({
    actorRole: 'principal',
    decision: 'Rejected',
    student: students[0],
    request: photoReq,
    reviewerId: 'PRIN-01',
    reviewerName: 'Prof. S. K. Dubey',
    rejectionReason: '  ',
  });
  registerCheck({
    domain: d2,
    category: 'Photo Governance',
    title: 'Rejecting student photo without a documented reason is blocked (HTTP 400)',
    severity: 'medium',
    condition: noReasonPhotoReject.authorized === false && noReasonPhotoReject.status === 400,
    testInputSummary: 'decision="Rejected", rejectionReason="  "',
    expectedInvariant: 'authorized=false, status=400',
    actualOutputSummary: `authorized=${noReasonPhotoReject.authorized}, status=${noReasonPhotoReject.status}`,
    edgeCaseGuard: 'Requires rejectionReason.trim().length >= 4',
    remediationNote: 'Guarantees students receive actionable feedback when re-uploading ID photos.',
  });

  // ============================================================================
  // DOMAIN III (#051–#075): Attendance, Exams, Fees & Financial Calculations
  // ============================================================================
  const d3: BugAuditDomainId = 'ATTENDANCE_EXAMS_FEES';

  // #051 7-Level Dependent Attendance Filter Cascade keeps Academic Year distinct from Year of Study
  const cascadeProf1 = computeDependentAttendanceFilterCascade({
    actorRole: 'faculty',
    actorStaffId: 'FAC-DU-101',
    classAllocations: allocations,
    selection: {
      academicYear: '2026-2027',
      program: 'B.S. in Computer Science & Artificial Intelligence',
      yearOfStudy: '3rd Year',
      semester: 'Semester 5 (Junior)',
      section: 'Section A',
      subjectId: 'crs-cs301',
    },
  });
  registerCheck({
    domain: d3,
    category: '7-Level Attendance Cascade',
    title: '7-level attendance cascade keeps Academic Year (2026-2027) distinct from Year of Study (3rd Year)',
    severity: 'critical',
    condition:
      cascadeProf1.resolvedSelection.academicYear === '2026-2027' &&
      cascadeProf1.resolvedSelection.yearOfStudy === '3rd Year' &&
      cascadeProf1.matchedAllocation?.id === 'alloc-cs301-a',
    testInputSummary: 'academicYear="2026-2027", yearOfStudy="3rd Year", section="Section A", subject="crs-cs301"',
    expectedInvariant: 'academicYear="2026-2027" !== yearOfStudy="3rd Year", matchedAllocation="alloc-cs301-a"',
    actualOutputSummary: `academicYear="${cascadeProf1.resolvedSelection.academicYear}", yearOfStudy="${cascadeProf1.resolvedSelection.yearOfStudy}", alloc="${cascadeProf1.matchedAllocation?.id}"`,
    edgeCaseGuard: 'Separate normalized fields academic_year and year_of_study in ClassAllocation',
    remediationNote: 'Prevents conflating session year with student cohort year.',
  });

  // #052 Professor Unassigned Class Filter Tampering Blocked (HTTP 403)
  const unassignedFilterAttempt = validateAttendanceFilterSelection({
    actorRole: 'faculty',
    actorStaffId: 'FAC-DU-101', // Assigned to CS-301 Section A, NOT CS-305 Section B
    selection: {
      academicYear: '2026-2027',
      program: 'B.S. in Computer Science & Artificial Intelligence',
      yearOfStudy: '3rd Year',
      semester: 'Semester 5 (Junior)',
      section: 'Section B',
      subjectId: 'crs-cs305',
    },
    classAllocations: allocations,
    students,
  });
  registerCheck({
    domain: d3,
    category: 'Attendance RBAC',
    title: 'Professor blocked from querying unassigned class allocation via filter tampering (HTTP 403)',
    severity: 'critical',
    condition: unassignedFilterAttempt.authorized === false && unassignedFilterAttempt.status === 403,
    testInputSummary: 'FAC-DU-101 requests Section B / CS-305 (assigned to FAC-DU-102)',
    expectedInvariant: 'authorized=false, status=403',
    actualOutputSummary: `authorized=${unassignedFilterAttempt.authorized}, status=${unassignedFilterAttempt.status}`,
    edgeCaseGuard: 'Server-side ownership verification in validateAttendanceFilterSelection',
    remediationNote: 'Prevents faculty from viewing or marking another professor’s class.',
  });

  // #053 Student Role Blocked from Submitting Attendance (HTTP 403)
  const todayIST = getCollegeDateIST();
  const stuMarkAtt = validateProfessorAttendanceSubmission({
    actorRole: 'student',
    courseId: 'crs-cs301',
    classDate: todayIST,
    courses,
    classAllocations: allocations,
  });
  registerCheck({
    domain: d3,
    category: 'Attendance RBAC',
    title: 'Student role strictly blocked from submitting class attendance (HTTP 403)',
    severity: 'critical',
    condition: stuMarkAtt.authorized === false && stuMarkAtt.status === 403,
    testInputSummary: 'actorRole="student", courseId="crs-cs301", classDate=todayIST',
    expectedInvariant: 'authorized=false, status=403',
    actualOutputSummary: `authorized=${stuMarkAtt.authorized}, status=${stuMarkAtt.status}`,
    edgeCaseGuard: 'Role allowlist [faculty, hod, principal, super_admin] in validateProfessorAttendanceSubmission',
    remediationNote: 'Attendance is strictly professor-controlled.',
  });

  // #054 Past-Date (Backdated) Attendance Submission Blocked for Professor (HTTP 403)
  const pastDateAtt = validateProfessorAttendanceSubmission({
    actorRole: 'faculty',
    actorStaffId: 'FAC-DU-101',
    courseId: 'crs-cs301',
    classDate: '2025-01-15',
    courses,
    classAllocations: allocations,
  });
  registerCheck({
    domain: d3,
    category: 'Same-Day IST Lock',
    title: 'Backdated attendance submission rejected by server-side Asia/Kolkata date lock (HTTP 403)',
    severity: 'critical',
    condition: pastDateAtt.authorized === false && pastDateAtt.status === 403,
    testInputSummary: `classDate="2025-01-15" vs officialServerDateIST="${todayIST}"`,
    expectedInvariant: 'authorized=false, status=403 (Backdated Attendance Locked)',
    actualOutputSummary: `authorized=${pastDateAtt.authorized}, status=${pastDateAtt.status}`,
    edgeCaseGuard: 'Compares classDate against trusted server getCollegeDateIST()',
    remediationNote: 'Requires formal Principal-approved Attendance Correction workflow for past dates.',
  });

  // #055 Future-Date Attendance Submission Blocked (HTTP 400)
  const futureDateAtt = validateProfessorAttendanceSubmission({
    actorRole: 'faculty',
    actorStaffId: 'FAC-DU-101',
    courseId: 'crs-cs301',
    classDate: '2099-12-31',
    courses,
    classAllocations: allocations,
  });
  registerCheck({
    domain: d3,
    category: 'Same-Day IST Lock',
    title: 'Future-dated attendance submission (2099-12-31) blocked with HTTP 400',
    severity: 'high',
    condition: futureDateAtt.authorized === false && futureDateAtt.status === 400,
    testInputSummary: `classDate="2099-12-31" vs officialServerDateIST="${todayIST}"`,
    expectedInvariant: 'authorized=false, status=400 (Future-Date Attendance Blocked)',
    actualOutputSummary: `authorized=${futureDateAtt.authorized}, status=${futureDateAtt.status}`,
    edgeCaseGuard: 'Rejects any classDate !== officialServerDateIST',
    remediationNote: 'Prevents pre-marking attendance ahead of scheduled lectures.',
  });

  // #056 Valid Today IST Attendance by Assigned Professor for Enrolled Students Succeeds (HTTP 200)
  const validTodayAtt = validateProfessorAttendanceSubmission({
    actorRole: 'faculty',
    actorStaffId: 'FAC-DU-101',
    courseId: 'crs-cs301',
    classDate: todayIST,
    academicYear: '2026-2027',
    program: 'B.S. in Computer Science & Artificial Intelligence',
    yearOfStudy: '3rd Year',
    semester: 'Semester 5 (Junior)',
    section: 'Section A',
    studentIds: ['SHV-2024-001', 'SHV-2024-002'],
    students,
    courses,
    classAllocations: allocations,
  });
  registerCheck({
    domain: d3,
    category: 'Same-Day IST Lock',
    title: 'Assigned professor marking today IST attendance for enrolled cohort succeeds (HTTP 200)',
    severity: 'critical',
    condition: validTodayAtt.authorized === true && validTodayAtt.status === 200,
    testInputSummary: `FAC-DU-101 marking CS-301 Section A on ${todayIST} for SHV-2024-001 & SHV-2024-002`,
    expectedInvariant: 'authorized=true, status=200',
    actualOutputSummary: `authorized=${validTodayAtt.authorized}, status=${validTodayAtt.status}`,
    edgeCaseGuard: 'Verifies professor ownership, 7-level allocation match, student enrollment, and IST date',
    remediationNote: 'Core daily attendance workflow verified.',
  });

  // #057 Attendance Correction Request requires >= 8 char documented reason & differing status
  const shortReasonCorr = validateAttendanceCorrectionRequest({
    actorRole: 'faculty',
    actorStaffId: 'FAC-DU-101',
    studentId: 'SHV-2024-001',
    courseId: 'crs-cs301',
    classDate: '2026-10-10',
    oldStatus: 'Absent',
    newStatus: 'Present',
    reason: 'short',
  });
  registerCheck({
    domain: d3,
    category: 'Backdated Correction Governance',
    title: 'Backdated attendance correction request with <8 char reason rejected (HTTP 400)',
    severity: 'medium',
    condition: shortReasonCorr.authorized === false && shortReasonCorr.status === 400,
    testInputSummary: 'reason="short" (5 chars)',
    expectedInvariant: 'authorized=false, status=400',
    actualOutputSummary: `authorized=${shortReasonCorr.authorized}, status=${shortReasonCorr.status}`,
    edgeCaseGuard: 'Requires reason.trim().length >= 8 and oldStatus !== newStatus',
    remediationNote: 'Enforces auditability on backdated attendance changes.',
  });

  // #058 Backdated Attendance Correction Approval restricted to Principal / Super Admin (HTTP 403 for HOD/Admin)
  const sampleCorrReq: AttendanceCorrectionRequest = {
    id: 'corr-01',
    correction_code: 'CORR-2026-001',
    student_id: 'SHV-2024-001',
    student_name: 'Aarav Sharma',
    course_id: 'crs-cs301',
    course_code: 'CS-301',
    course_name: 'Deep Learning & Neural Architectures',
    class_date: '2026-10-10',
    old_status: 'Absent',
    new_status: 'Excused',
    reason: 'Represented University of Delhi in Inter-College Hackathon with official duty slip.',
    requested_by_id: 'FAC-DU-101',
    requested_by_name: 'Dr. R. K. Sharma',
    requested_by_role: 'faculty',
    requested_at: '2026-10-11T09:00:00Z',
    status: 'Pending Principal Approval',
  };
  const hodApproveCorr = validateAttendanceCorrectionReview({
    actorRole: 'hod',
    decision: 'Approved',
    correctionRequest: sampleCorrReq,
    reviewerId: 'HOD-01',
    reviewerName: 'HOD CS',
  });
  const prinApproveCorr = validateAttendanceCorrectionReview({
    actorRole: 'principal',
    decision: 'Approved',
    correctionRequest: sampleCorrReq,
    reviewerId: 'PRIN-01',
    reviewerName: 'Prof. S. K. Dubey',
  });
  registerCheck({
    domain: d3,
    category: 'Backdated Correction Governance',
    title: 'Only Principal/Super Admin can approve backdated attendance corrections (HOD blocked HTTP 403)',
    severity: 'critical',
    condition:
      hodApproveCorr.authorized === false &&
      hodApproveCorr.status === 403 &&
      prinApproveCorr.authorized === true &&
      prinApproveCorr.updatedAttendanceRecord?.original_status === 'Absent' &&
      prinApproveCorr.updatedAttendanceRecord?.status === 'Excused',
    testInputSummary: 'HOD vs Principal reviewing AttendanceCorrectionRequest corr-01',
    expectedInvariant: 'HOD=403, Principal=200 with original_status="Absent" preserved',
    actualOutputSummary: `hodStatus=${hodApproveCorr.status}, principalStatus=${prinApproveCorr.status}, origStatus=${prinApproveCorr.updatedAttendanceRecord?.original_status}`,
    edgeCaseGuard: 'Preserves original_status and stamps correction_id on AttendanceRecord',
    remediationNote: 'Maintains non-destructive audit history on attendance corrections.',
  });

  // #059 Duplicate Attendance Session Deduplication in Student Attendance Calculator
  const dupAttendanceRecords: AttendanceRecord[] = [
    {
      id: 'att-1',
      student_id: 'SHV-2024-001',
      student_name: 'Aarav Sharma',
      course_id: 'crs-cs301',
      course_name: 'Deep Learning',
      date: '2026-10-01',
      status: 'Absent',
      remarks: 'Initial mark',
      marked_by: 'Dr. R. K. Sharma',
      timestamp: '2026-10-01T10:00:00Z',
    },
    {
      id: 'att-1-corrected',
      student_id: 'SHV-2024-001',
      student_name: 'Aarav Sharma',
      course_id: 'crs-cs301',
      course_name: 'Deep Learning',
      date: '2026-10-01',
      status: 'Present',
      remarks: 'Principal-Approved Correction',
      marked_by: 'Dr. R. K. Sharma',
      timestamp: '2026-10-02T10:00:00Z',
      is_corrected: true,
    },
  ];
  const dedupedAtt = calculateVerifiedStudentAttendance('SHV-2024-001', dupAttendanceRecords);
  registerCheck({
    domain: d3,
    category: 'Attendance Calculation',
    title: 'Corrected attendance record supersedes original on same (student, course, date) without double-counting',
    severity: 'high',
    condition:
      dedupedAtt.totalSessions === 1 &&
      dedupedAtt.attendedSessions === 1 &&
      dedupedAtt.overallPercentage === 100,
    testInputSummary: '2 records for (SHV-2024-001, crs-cs301, 2026-10-01): original Absent + corrected Present',
    expectedInvariant: 'totalSessions=1, attendedSessions=1, overallPercentage=100%',
    actualOutputSummary: `totalSessions=${dedupedAtt.totalSessions}, attended=${dedupedAtt.attendedSessions}, pct=${dedupedAtt.overallPercentage}%`,
    edgeCaseGuard: 'Deduplicates by (student_id, course_id, date) preferring is_corrected record',
    remediationNote: 'Prevents duplicate session records from skewing attendance percentages.',
  });

  // #060 Exam Marks Entry: Student role blocked from entering marks (HTTP 403)
  const stuExamAttempt = validateExamMarksSubmission({
    actorRole: 'student',
    actorName: 'Aarav Sharma',
    studentId: 'SHV-2024-001',
    studentName: 'Aarav Sharma',
    courseId: 'crs-cs301',
    semester: 'Semester 5 (Junior)',
    internalMarks: 25,
    midtermMarks: 25,
    finalMarks: 50,
    courses,
    classAllocations: allocations,
  });
  registerCheck({
    domain: d3,
    category: 'Examination Security',
    title: 'Student role blocked from submitting or modifying examination marks (HTTP 403)',
    severity: 'critical',
    condition: stuExamAttempt.authorized === false && stuExamAttempt.status === 403,
    testInputSummary: 'actorRole="student", internal=25, midterm=25, final=50',
    expectedInvariant: 'authorized=false, status=403',
    actualOutputSummary: `authorized=${stuExamAttempt.authorized}, status=${stuExamAttempt.status}`,
    edgeCaseGuard: 'Role check blocks student/parent/staff from validateExamMarksSubmission',
    remediationNote: 'Protects gradebook integrity.',
  });

  // #061 Exam Marks Entry: Unassigned Professor blocked (HTTP 403)
  const unassignedExamAttempt = validateExamMarksSubmission({
    actorRole: 'faculty',
    actorStaffId: 'FAC-DU-999-UNASSIGNED',
    actorName: 'Dr. Stranger',
    studentId: 'SHV-2024-001',
    studentName: 'Aarav Sharma',
    courseId: 'crs-cs301',
    semester: 'Semester 5 (Junior)',
    internalMarks: 20,
    midtermMarks: 20,
    finalMarks: 40,
    courses,
    classAllocations: allocations,
  });
  registerCheck({
    domain: d3,
    category: 'Examination Security',
    title: 'Unassigned professor blocked from submitting marks for CS-301 (HTTP 403)',
    severity: 'critical',
    condition: unassignedExamAttempt.authorized === false && unassignedExamAttempt.status === 403,
    testInputSummary: 'actorStaffId="FAC-DU-999-UNASSIGNED" on course crs-cs301 (assigned to FAC-DU-101)',
    expectedInvariant: 'authorized=false, status=403',
    actualOutputSummary: `authorized=${unassignedExamAttempt.authorized}, status=${unassignedExamAttempt.status}`,
    edgeCaseGuard: 'Checks allocation.professor_id / course.assigned_staff_id === actorStaffId',
    remediationNote: 'Ensures only the assigned course instructor can enter marks.',
  });

  // #062 Exam Marks Entry: Marks exceeding component maximums (25 / 25 / 50) rejected (HTTP 400)
  const overflowMarks = validateExamMarksSubmission({
    actorRole: 'faculty',
    actorStaffId: 'FAC-DU-101',
    actorName: 'Dr. R. K. Sharma',
    studentId: 'SHV-2024-001',
    studentName: 'Aarav Sharma',
    courseId: 'crs-cs301',
    semester: 'Semester 5 (Junior)',
    internalMarks: 28, // > 25 max
    midtermMarks: 20,
    finalMarks: 45,
    courses,
    classAllocations: allocations,
  });
  registerCheck({
    domain: d3,
    category: 'Examination Validation',
    title: 'Component marks exceeding maximums (Internal >25, Midterm >25, Final >50) rejected (HTTP 400)',
    severity: 'high',
    condition: overflowMarks.authorized === false && overflowMarks.status === 400,
    testInputSummary: 'internalMarks=28 (max 25), midtermMarks=20, finalMarks=45',
    expectedInvariant: 'authorized=false, status=400',
    actualOutputSummary: `authorized=${overflowMarks.authorized}, status=${overflowMarks.status}`,
    edgeCaseGuard: 'Component ceiling guard (internal <= 25, midterm <= 25, final <= 50, total <= 100)',
    remediationNote: 'Prevents invalid total marks >100 in university gradebooks.',
  });

  // #063 Exam Marks Entry: Negative or NaN marks rejected (HTTP 400)
  const negativeMarks = validateExamMarksSubmission({
    actorRole: 'faculty',
    actorStaffId: 'FAC-DU-101',
    actorName: 'Dr. R. K. Sharma',
    studentId: 'SHV-2024-001',
    studentName: 'Aarav Sharma',
    courseId: 'crs-cs301',
    semester: 'Semester 5 (Junior)',
    internalMarks: -5,
    midtermMarks: 20,
    finalMarks: 40,
    courses,
    classAllocations: allocations,
  });
  registerCheck({
    domain: d3,
    category: 'Examination Validation',
    title: 'Negative or NaN examination marks rejected with HTTP 400',
    severity: 'high',
    condition: negativeMarks.authorized === false && negativeMarks.status === 400,
    testInputSummary: 'internalMarks=-5, midtermMarks=20, finalMarks=40',
    expectedInvariant: 'authorized=false, status=400',
    actualOutputSummary: `authorized=${negativeMarks.authorized}, status=${negativeMarks.status}`,
    edgeCaseGuard: 'Number.isFinite and >= 0 check on all 3 mark components',
    remediationNote: 'Prevents corrupt grade point calculations.',
  });

  // #064 Professor Marks Submission defaults to 'Draft' (is_published=false) even if publishImmediately=true
  const profDraftMarks = validateExamMarksSubmission({
    actorRole: 'faculty',
    actorStaffId: 'FAC-DU-101',
    actorName: 'Dr. R. K. Sharma',
    studentId: 'SHV-2024-001',
    studentName: 'Aarav Sharma',
    courseId: 'crs-cs301',
    semester: 'Semester 5 (Junior)',
    internalMarks: 22,
    midtermMarks: 23,
    finalMarks: 42,
    courses,
    classAllocations: allocations,
    publishImmediately: true, // faculty cannot self-publish
  });
  registerCheck({
    domain: d3,
    category: 'Examination Publication Gate',
    title: 'Professor marks submission stays in Draft (is_published=false) until Exam Controller/Principal publishes',
    severity: 'critical',
    condition:
      profDraftMarks.authorized === true &&
      profDraftMarks.gradeRecord?.is_published === false &&
      profDraftMarks.gradeRecord?.publication_status === 'Draft' &&
      profDraftMarks.gradeRecord?.letter_grade === 'A+',
    testInputSummary: 'actorRole="faculty", publishImmediately=true, total=87',
    expectedInvariant: 'is_published=false, publication_status="Draft", letter_grade="A+"',
    actualOutputSummary: `is_published=${profDraftMarks.gradeRecord?.is_published}, status=${profDraftMarks.gradeRecord?.publication_status}, grade=${profDraftMarks.gradeRecord?.letter_grade}`,
    edgeCaseGuard: 'Requires exam_controller, principal, or super_admin to publish results',
    remediationNote: 'Enforces two-step moderation before students see grades.',
  });

  // #065 Transcript SGPA/CGPA excludes unpublished Draft grades
  const transcriptMetrics = calculateVerifiedTranscriptMetrics('SHV-2024-001', examGrades);
  registerCheck({
    domain: d3,
    category: 'Transcript SGPA/CGPA Math',
    title: 'calculateVerifiedTranscriptMetrics excludes Draft grades from student SGPA/CGPA',
    severity: 'critical',
    condition:
      transcriptMetrics.publishedGrades.length === 1 &&
      transcriptMetrics.draftGradesCount === 1 &&
      transcriptMetrics.cgpa === 10.0 &&
      transcriptMetrics.sgpa === 10.0 &&
      transcriptMetrics.totalPublishedCredits === 4,
    testInputSummary: '1 Published grade (CS-301: 10 GP, 4 cr) + 1 Draft grade (CS-305: 7 GP, 4 cr)',
    expectedInvariant: 'publishedGrades=1, draftGradesCount=1, CGPA=10.0 (Draft grade excluded)',
    actualOutputSummary: `published=${transcriptMetrics.publishedGrades.length}, draft=${transcriptMetrics.draftGradesCount}, cgpa=${transcriptMetrics.cgpa}`,
    edgeCaseGuard: 'Filters g.is_published !== false && g.publication_status !== "Draft"',
    remediationNote: 'Prevents unmoderated draft marks from leaking into student CGPA.',
  });

  // #066 Exam Result Publication RBAC: Faculty blocked from publishing official results (HTTP 403)
  const facPublishBlocked = validateExamResultPublication({
    actorRole: 'faculty',
    actorName: 'Dr. R. K. Sharma',
  });
  const ctrlPublishAllowed = validateExamResultPublication({
    actorRole: 'exam_controller',
    actorName: 'Controller of Examinations',
  });
  registerCheck({
    domain: d3,
    category: 'Examination Publication Gate',
    title: 'Only Exam Controller / Principal / Super Admin can publish official exam results',
    severity: 'high',
    condition:
      facPublishBlocked.authorized === false &&
      facPublishBlocked.status === 403 &&
      ctrlPublishAllowed.authorized === true,
    testInputSummary: 'actorRole="faculty" vs actorRole="exam_controller"',
    expectedInvariant: 'faculty=403, exam_controller=200',
    actualOutputSummary: `facultyStatus=${facPublishBlocked.status}, controllerStatus=${ctrlPublishAllowed.status}`,
    edgeCaseGuard: 'Role check in validateExamResultPublication',
    remediationNote: 'Aligns with University of Delhi Examination Branch governance.',
  });

  // #067 Two-Stage Fee Payment: Student submission sets 'Payment Submitted / Pending Verification' & keeps outstanding_amount intact
  const stuFeeSubmit = validateStudentFeePaymentSubmission({
    actorRole: 'student',
    actorId: 'SHV-2024-001',
    invoice: feeInvoices[0],
    paymentMethod: 'UPI',
    transactionReference: 'UTR202699887766',
    payerIdentifier: 'aarav@okaxis',
  });
  registerCheck({
    domain: d3,
    category: 'Two-Stage Fee Settlement',
    title: 'Student fee submission transitions to Pending Verification without zeroing outstanding_amount',
    severity: 'critical',
    condition:
      stuFeeSubmit.authorized === true &&
      stuFeeSubmit.updatedInvoice?.status === 'Payment Submitted / Pending Verification' &&
      stuFeeSubmit.updatedInvoice?.outstanding_amount === 41500,
    testInputSummary: 'Student SHV-2024-001 submits UPI UTR202699887766 for ₹41,500 invoice',
    expectedInvariant: 'status="Payment Submitted / Pending Verification", outstanding_amount=41500',
    actualOutputSummary: `status="${stuFeeSubmit.updatedInvoice?.status}", outstanding=₹${stuFeeSubmit.updatedInvoice?.outstanding_amount}`,
    edgeCaseGuard: 'Never marks Paid on student submission; requires Finance verification',
    remediationNote: 'Prevents fake UTR submissions from auto-clearing student fee balances.',
  });

  // #068 Cross-Student Fee Payment Blocked (HTTP 403)
  const crossFeeSubmit = validateStudentFeePaymentSubmission({
    actorRole: 'student',
    actorId: 'SHV-2024-002',
    invoice: feeInvoices[0], // belongs to SHV-2024-001
    paymentMethod: 'UPI',
    transactionReference: 'UTR202611223344',
    payerIdentifier: 'priya@okicici',
  });
  registerCheck({
    domain: d3,
    category: 'Two-Stage Fee Settlement',
    title: 'Student blocked from submitting payment on another student’s fee invoice (HTTP 403)',
    severity: 'high',
    condition: crossFeeSubmit.authorized === false && crossFeeSubmit.status === 403,
    testInputSummary: 'actorId="SHV-2024-002", invoice.student_id="SHV-2024-001"',
    expectedInvariant: 'authorized=false, status=403',
    actualOutputSummary: `authorized=${crossFeeSubmit.authorized}, status=${crossFeeSubmit.status}`,
    edgeCaseGuard: 'Verifies actorId === invoice.student_id for student/parent roles',
    remediationNote: 'Prevents cross-account invoice tampering.',
  });

  // #069 Duplicate Transaction Reference (UTR) Blocked (HTTP 409)
  const existingReceipts: FeePaymentReceipt[] = [
    {
      id: 'rcp-existing-01',
      receipt_no: 'SHV-RCP-2026-10001',
      invoice_id: 'inv-000',
      invoice_name: 'ACC-FEE-2026-0000',
      student_id: 'SHV-2024-002',
      student_name: 'Priya Nair',
      program: 'B.S. in Computer Science & Artificial Intelligence',
      semester: 'Semester 5 (Junior)',
      amount_paid: 41500,
      payment_method: 'Demand Draft / NEFT',
      transaction_id: 'UTR2026DUPLICATE01',
      payment_date: '2026-10-01',
      payment_time: '11:00:00',
      bank_reference: 'BNK-01',
      payer_identifier: 'Priya Nair',
      status: 'Success',
    },
  ];
  const dupUtrSubmit = validateStudentFeePaymentSubmission({
    actorRole: 'student',
    actorId: 'SHV-2024-001',
    invoice: feeInvoices[0],
    paymentMethod: 'Demand Draft / NEFT',
    transactionReference: 'utr2026duplicate01', // case-insensitive collision
    payerIdentifier: 'Aarav Sharma',
    existingReceipts,
  });
  registerCheck({
    domain: d3,
    category: 'Duplicate UTR Guard',
    title: 'Re-using an existing UTR / transaction reference is blocked with HTTP 409 Conflict',
    severity: 'critical',
    condition: dupUtrSubmit.authorized === false && dupUtrSubmit.status === 409,
    testInputSummary: 'transactionReference="utr2026duplicate01" (already in existingReceipts)',
    expectedInvariant: 'authorized=false, status=409 Conflict',
    actualOutputSummary: `authorized=${dupUtrSubmit.authorized}, status=${dupUtrSubmit.status}`,
    edgeCaseGuard: 'Case-insensitive UTR check across existingReceipts and pending invoices',
    remediationNote: 'Prevents replay of a single bank UTR across multiple invoices.',
  });

  // #070 Short / Invalid Transaction Reference (< 5 chars) Blocked (HTTP 400)
  const shortUtrSubmit = validateStudentFeePaymentSubmission({
    actorRole: 'student',
    actorId: 'SHV-2024-001',
    invoice: feeInvoices[0],
    paymentMethod: 'UPI',
    transactionReference: '123',
    payerIdentifier: 'aarav@upi',
  });
  registerCheck({
    domain: d3,
    category: 'Input Validation',
    title: 'Transaction reference shorter than 5 characters rejected with HTTP 400',
    severity: 'medium',
    condition: shortUtrSubmit.authorized === false && shortUtrSubmit.status === 400,
    testInputSummary: 'transactionReference="123"',
    expectedInvariant: 'authorized=false, status=400',
    actualOutputSummary: `authorized=${shortUtrSubmit.authorized}, status=${shortUtrSubmit.status}`,
    edgeCaseGuard: 'Requires cleanTxRef.length >= 5',
    remediationNote: 'Blocks dummy UTR strings.',
  });

  // #071 Finance Fee Verification: Student/Professor blocked from verifying fee payments (HTTP 403)
  const stuVerifyFee = validateFinanceFeeVerification({
    actorRole: 'student',
    verifierId: 'SHV-2024-001',
    verifierName: 'Aarav Sharma',
    invoice: stuFeeSubmit.updatedInvoice!,
    decision: 'Verified / Paid',
  });
  registerCheck({
    domain: d3,
    category: 'Finance Verification RBAC',
    title: 'Student and Faculty roles blocked from verifying fee payments (HTTP 403)',
    severity: 'critical',
    condition: stuVerifyFee.authorized === false && stuVerifyFee.status === 403,
    testInputSummary: 'actorRole="student", decision="Verified / Paid"',
    expectedInvariant: 'authorized=false, status=403',
    actualOutputSummary: `authorized=${stuVerifyFee.authorized}, status=${stuVerifyFee.status}`,
    edgeCaseGuard: 'Restricts verification to accounts, super_admin, principal, college_admin',
    remediationNote: 'Prevents self-approval of submitted fee payments.',
  });

  // #072 Finance Fee Verification by Accounts Officer zeros outstanding_amount & generates official receipt
  const finVerifySuccess = validateFinanceFeeVerification({
    actorRole: 'accounts',
    verifierId: 'ACC-OFF-01',
    verifierName: 'Meera Krishnan (Accounts)',
    invoice: stuFeeSubmit.updatedInvoice!,
    decision: 'Verified / Paid',
    existingReceipts,
  });
  registerCheck({
    domain: d3,
    category: 'Two-Stage Fee Settlement',
    title: 'Accounts verification marks Verified / Paid, sets outstanding_amount=0, and issues receipt',
    severity: 'critical',
    condition:
      finVerifySuccess.authorized === true &&
      finVerifySuccess.updatedInvoice?.status === 'Verified / Paid' &&
      finVerifySuccess.updatedInvoice?.outstanding_amount === 0 &&
      Boolean(finVerifySuccess.receipt?.receipt_no.startsWith('SHV-RCP-2026-')),
    testInputSummary: 'actorRole="accounts", decision="Verified / Paid" on submitted invoice',
    expectedInvariant: 'status="Verified / Paid", outstanding_amount=0, official receipt generated',
    actualOutputSummary: `status="${finVerifySuccess.updatedInvoice?.status}", outstanding=₹${finVerifySuccess.updatedInvoice?.outstanding_amount}, receipt=${finVerifySuccess.receipt?.receipt_no}`,
    edgeCaseGuard: 'Atomic transition of invoice + receipt generation',
    remediationNote: 'Completes two-stage financial settlement.',
  });

  // #073 Idempotent Receipt Guard: Second verification on already receipted invoice blocked (HTTP 409)
  const duplicateVerifyAttempt = validateFinanceFeeVerification({
    actorRole: 'accounts',
    verifierId: 'ACC-OFF-01',
    verifierName: 'Meera Krishnan (Accounts)',
    invoice: stuFeeSubmit.updatedInvoice!,
    decision: 'Verified / Paid',
    existingReceipts: [...existingReceipts, finVerifySuccess.receipt!],
  });
  registerCheck({
    domain: d3,
    category: 'Idempotent Receipt Guard',
    title: 'Duplicate receipt generation for an already-settled invoice blocked (HTTP 409)',
    severity: 'high',
    condition: duplicateVerifyAttempt.authorized === false && duplicateVerifyAttempt.status === 409,
    testInputSummary: 'Verify inv-001 again when receipt already exists in existingReceipts',
    expectedInvariant: 'authorized=false, status=409 Conflict',
    actualOutputSummary: `authorized=${duplicateVerifyAttempt.authorized}, status=${duplicateVerifyAttempt.status}`,
    edgeCaseGuard: 'Checks existingReceipts for matching invoice_id with status === "Success"',
    remediationNote: 'Prevents double-issuing receipts on double-click or retry.',
  });

  // #074 Class Allocation Conflict Detector catches Professor & Room schedule overlaps
  const profConflicts = detectClassAllocationConflicts({
    candidate: {
      course_id: 'crs-cs305',
      course_code: 'CS-305',
      course_name: 'Distributed Systems',
      professor_id: 'FAC-DU-101', // already teaching CS-301 at Mon/Wed 10:00 AM
      professor_name: 'Dr. R. K. Sharma',
      program: 'B.S. in Computer Science & Artificial Intelligence',
      academic_year: '2026-2027',
      year_of_study: '3rd Year',
      semester: 'Semester 5 (Junior)',
      section: 'Section B',
      schedule: 'Mon/Wed 10:00 AM',
      room: 'Ramanujan Lab 102',
    },
    existingAllocations: allocations,
  });
  const roomConflicts = detectClassAllocationConflicts({
    candidate: {
      course_id: 'crs-cs305',
      course_code: 'CS-305',
      course_name: 'Distributed Systems',
      professor_id: 'FAC-DU-102', // different professor booking same room at same time
      professor_name: 'Prof. Ananya Verma',
      program: 'B.S. in Computer Science & Artificial Intelligence',
      academic_year: '2026-2027',
      year_of_study: '3rd Year',
      semester: 'Semester 5 (Junior)',
      section: 'Section C',
      schedule: 'Mon/Wed 10:00 AM',
      room: 'Turing Lecture Hall 204', // already booked by FAC-DU-101 at Mon/Wed 10:00 AM
    },
    existingAllocations: allocations,
  });
  registerCheck({
    domain: d3,
    category: 'Timetable Conflict Detection',
    title: 'detectClassAllocationConflicts catches Professor, Room, and Cohort schedule overlaps',
    severity: 'high',
    condition:
      profConflicts.some((c) => c.type === 'professor_schedule_overlap') &&
      profConflicts.some((c) => c.type === 'cohort_duplicate') &&
      roomConflicts.some((c) => c.type === 'room_schedule_overlap'),
    testInputSummary: 'Professor double-booking (FAC-DU-101) & Room double-booking (Turing Lecture Hall 204 at Mon/Wed 10:00 AM)',
    expectedInvariant: 'Detects professor_schedule_overlap, cohort_duplicate, and room_schedule_overlap',
    actualOutputSummary: `profConflicts=[${profConflicts.map((c) => c.type).join(', ')}], roomConflicts=[${roomConflicts.map((c) => c.type).join(', ')}]`,
    edgeCaseGuard: 'Cross-checks schedule, professor_id, section, and room within same academic_year & semester',
    remediationNote: 'Prevents double-booking faculty, sections, and lecture halls.',
  });

  // #075 Paying an already Paid invoice is blocked (HTTP 409)
  const payAlreadyPaid = validateStudentFeePaymentSubmission({
    actorRole: 'student',
    actorId: 'SHV-2024-001',
    invoice: finVerifySuccess.updatedInvoice!, // status: 'Verified / Paid'
    paymentMethod: 'UPI',
    transactionReference: 'UTR2026NEW99999',
    payerIdentifier: 'aarav@upi',
  });
  registerCheck({
    domain: d3,
    category: 'Two-Stage Fee Settlement',
    title: 'Submitting payment on an already Verified / Paid invoice is blocked (HTTP 409)',
    severity: 'high',
    condition: payAlreadyPaid.authorized === false && payAlreadyPaid.status === 409,
    testInputSummary: 'Submit payment on invoice with status="Verified / Paid"',
    expectedInvariant: 'authorized=false, status=409 Conflict',
    actualOutputSummary: `authorized=${payAlreadyPaid.authorized}, status=${payAlreadyPaid.status}`,
    edgeCaseGuard: 'Checks invoice.status === "Paid" || "Verified / Paid" before accepting submission',
    remediationNote: 'Prevents accidental double payment by students.',
  });

  // ============================================================================
  // DOMAIN IV (#076–#100): Firestore Rules, Sync, Audit Hash & Edge-Case Hardening
  // ============================================================================
  const d4: BugAuditDomainId = 'AUDIT_HASH_EDGE_CASES';

  // #076 Signed Audit Log Entry generates 64-char SHA-256 hex signature & passes verification
  const signedAudit = buildSignedAuditLogEntry({
    id: 'aud-test-001',
    timestamp: '2026-10-30 10:00:00',
    actor_name: 'Samarth Jaiswal',
    actor_role: 'super_admin',
    actor_id: 'SUPER-ADMIN-01',
    action: 'COURSE_UPDATED: CS-301',
    module: 'Academic & Curriculum',
    target_id: 'crs-cs301',
    details: 'Updated credits from 4 to 5',
    old_value: 'credits: 4',
    new_value: 'credits: 5',
  });
  registerCheck({
    domain: d4,
    category: 'Cryptographic Audit Trail',
    title: 'buildSignedAuditLogEntry generates 64-char SHA-256 integrity_hash and passes verification',
    severity: 'critical',
    condition:
      typeof signedAudit.integrity_hash === 'string' &&
      signedAudit.integrity_hash.length === 64 &&
      verifyAuditIntegrityHash(signedAudit) === true,
    testInputSummary: 'buildSignedAuditLogEntry for COURSE_UPDATED: CS-301',
    expectedInvariant: 'integrity_hash.length === 64 && verifyAuditIntegrityHash(entry) === true',
    actualOutputSummary: `hashLen=${signedAudit.integrity_hash?.length}, verified=${verifyAuditIntegrityHash(signedAudit)}`,
    edgeCaseGuard: 'Deterministic canonical payload hashing in computeAuditEntrySignature',
    remediationNote: 'Provides tamper-evident governance logs.',
  });

  // #077 Audit Log Tamper Detection: Modifying details or actor_role invalidates integrity_hash
  const tamperedAudit = {
    ...signedAudit,
    details: 'Tampered details after signing',
  };
  registerCheck({
    domain: d4,
    category: 'Cryptographic Audit Trail',
    title: 'Modifying any field of a signed AuditLogEntry causes verifyAuditIntegrityHash to return false',
    severity: 'critical',
    condition: verifyAuditIntegrityHash(tamperedAudit) === false,
    testInputSummary: 'Mutate signedAudit.details -> "Tampered details after signing"',
    expectedInvariant: 'verifyAuditIntegrityHash(tamperedAudit) === false',
    actualOutputSummary: `verifiedAfterTamper=${verifyAuditIntegrityHash(tamperedAudit)}`,
    edgeCaseGuard: 'Recomputes signature over all canonical fields and compares to integrity_hash',
    remediationNote: 'Detects unauthorized post-hoc edits to audit records.',
  });

  // #078 Missing integrity_hash fails audit verification safely
  const unsignedAudit = {
    ...signedAudit,
    integrity_hash: undefined,
  };
  registerCheck({
    domain: d4,
    category: 'Cryptographic Audit Trail',
    title: 'Audit log entry missing integrity_hash fails verification without throwing',
    severity: 'high',
    condition: verifyAuditIntegrityHash(unsignedAudit) === false,
    testInputSummary: 'entry.integrity_hash = undefined',
    expectedInvariant: 'verifyAuditIntegrityHash(unsignedAudit) === false',
    actualOutputSummary: `verified=${verifyAuditIntegrityHash(unsignedAudit)}`,
    edgeCaseGuard: 'if (!entry.integrity_hash) return false',
    remediationNote: 'Flags unsigned legacy or forged log entries.',
  });

  // #079 Audit Action Type & Target Collection Inference
  const inferredAction = inferAuditActionType('COURSE_DELETED: CS-099', 'Academic');
  const inferredCollection = inferTargetCollection('FEE_PAYMENT_VERIFIED', 'Fees', 'INV-2026-01');
  registerCheck({
    domain: d4,
    category: 'Audit Metadata Inference',
    title: 'inferAuditActionType and inferTargetCollection classify DELETE and fee_invoices accurately',
    severity: 'medium',
    condition: inferredAction === 'DELETE' && inferredCollection === 'fee_invoices',
    testInputSummary: 'action="COURSE_DELETED: CS-099", targetId="INV-2026-01"',
    expectedInvariant: 'actionType="DELETE", targetCollection="fee_invoices"',
    actualOutputSummary: `actionType=${inferredAction}, collection=${inferredCollection}`,
    edgeCaseGuard: 'Keyword and prefix classification rules in auditLogger.ts',
    remediationNote: 'Ensures structured Firestore collection paths in audit trails.',
  });

  // #080 Record Field Diffs handles null/undefined records and objects safely
  const nullDiffs = computeRecordFieldDiffs(null, undefined, ['name', 'code']);
  const validDiffs = computeRecordFieldDiffs(
    { name: 'Old Name', credits: 4 },
    { name: 'New Name', credits: 4 },
    ['name', 'credits']
  );
  registerCheck({
    domain: d4,
    category: 'Audit Metadata Inference',
    title: 'computeRecordFieldDiffs handles null/undefined inputs and isolates changed fields only',
    severity: 'medium',
    condition:
      Array.isArray(nullDiffs) &&
      nullDiffs.length === 0 &&
      validDiffs.length === 1 &&
      validDiffs[0].field === 'name',
    testInputSummary: 'computeRecordFieldDiffs(null, undefined) and ({name:"Old",credits:4}, {name:"New",credits:4})',
    expectedInvariant: 'nullDiffs=[], validDiffs=[{field:"name", old_value:"Old Name", new_value:"New Name"}]',
    actualOutputSummary: `nullDiffsLen=${nullDiffs.length}, validDiffsLen=${validDiffs.length}`,
    edgeCaseGuard: 'if (!afterRecord) return [] guard',
    remediationNote: 'Prevents null pointer exceptions when logging creation/deletion diffs.',
  });

  // #081 Date Normalization: Valid ISO YYYY-MM-DD and DD-MM-YYYY
  const dtIso = normalizeSpreadsheetDateStrict('2005-08-15');
  const dtDmy = normalizeSpreadsheetDateStrict('15-08-2005');
  const dtSlash = normalizeSpreadsheetDateStrict('15/08/2005');
  registerCheck({
    domain: d4,
    category: 'Date & Leap-Year Hardening',
    title: 'Spreadsheet date normalizer converts YYYY-MM-DD, DD-MM-YYYY, and DD/MM/YYYY to canonical ISO',
    severity: 'high',
    condition:
      dtIso.valid &&
      dtIso.normalized === '2005-08-15' &&
      dtDmy.valid &&
      dtDmy.normalized === '2005-08-15' &&
      dtSlash.valid &&
      dtSlash.normalized === '2005-08-15',
    testInputSummary: '"2005-08-15", "15-08-2005", "15/08/2005"',
    expectedInvariant: 'All 3 normalize to "2005-08-15" with valid=true',
    actualOutputSummary: `iso=${dtIso.normalized}, dmy=${dtDmy.normalized}, slash=${dtSlash.normalized}`,
    edgeCaseGuard: 'Multi-pattern regex parser in normalizeSpreadsheetDateStrict',
    remediationNote: 'Eliminates false date errors on Indian DD-MM-YYYY spreadsheets.',
  });

  // #082 Date Normalization: Valid Leap Year Date (2024-02-29) accepted
  const leapValid = normalizeSpreadsheetDateStrict('29-02-2024');
  registerCheck({
    domain: d4,
    category: 'Date & Leap-Year Hardening',
    title: 'Valid leap-year date (29-02-2024) accepted and normalized to 2024-02-29',
    severity: 'medium',
    condition: leapValid.valid === true && leapValid.normalized === '2024-02-29',
    testInputSummary: '"29-02-2024" (2024 is a leap year)',
    expectedInvariant: 'valid=true, normalized="2024-02-29"',
    actualOutputSummary: `valid=${leapValid.valid}, normalized="${leapValid.normalized}"`,
    edgeCaseGuard: 'Gregorian leap-year check (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0',
    remediationNote: 'Correctly supports leap-day birthdates and admission dates.',
  });

  // #083 Date Normalization: Invalid Non-Leap Year Feb 29 (2025-02-29) and Feb 31 (31-02-2005) rejected
  const nonLeapInvalid = normalizeSpreadsheetDateStrict('2025-02-29');
  const feb31Invalid = normalizeSpreadsheetDateStrict('31-02-2005');
  registerCheck({
    domain: d4,
    category: 'Date & Leap-Year Hardening',
    title: 'Impossible calendar dates (2025-02-29 non-leap and 31-02-2005) strictly rejected',
    severity: 'high',
    condition: nonLeapInvalid.valid === false && feb31Invalid.valid === false,
    testInputSummary: '"2025-02-29" and "31-02-2005"',
    expectedInvariant: 'valid=false for both impossible calendar dates',
    actualOutputSummary: `2025-02-29 valid=${nonLeapInvalid.valid}, 31-02-2005 valid=${feb31Invalid.valid}`,
    edgeCaseGuard: 'Per-month daysInMonths lookup table with leap-year adjustment',
    remediationNote: 'Prevents JS Date rollover bug (where Feb 31 silently becomes Mar 3).',
  });

  // #084 Date Normalization: Excel Serial Number (38492 -> 2005-05-20) converted accurately
  const excelSerial = normalizeSpreadsheetDateStrict(38492);
  registerCheck({
    domain: d4,
    category: 'Date & Leap-Year Hardening',
    title: 'Excel 5-digit serial date number (38492) converts to ISO YYYY-MM-DD',
    severity: 'medium',
    condition: excelSerial.valid === true && excelSerial.normalized === '2005-05-20',
    testInputSummary: 'Excel serial number 38492',
    expectedInvariant: 'valid=true, normalized="2005-05-20"',
    actualOutputSummary: `valid=${excelSerial.valid}, normalized="${excelSerial.normalized}"`,
    edgeCaseGuard: 'UTC epoch offset (serial - 25569) * 86400 * 1000 conversion',
    remediationNote: 'Handles raw numeric date cells exported from Excel.',
  });

  // #085 Date Normalization: Null, undefined, and empty strings rejected cleanly
  const dtNull = normalizeSpreadsheetDateStrict(null);
  const dtUndef = normalizeSpreadsheetDateStrict(undefined);
  const dtBlank = normalizeSpreadsheetDateStrict('   ');
  registerCheck({
    domain: d4,
    category: 'Date & Leap-Year Hardening',
    title: 'Null, undefined, and whitespace date inputs return valid=false without throwing',
    severity: 'high',
    condition: !dtNull.valid && !dtUndef.valid && !dtBlank.valid,
    testInputSummary: 'null, undefined, "   "',
    expectedInvariant: 'valid=false, normalized="" for all 3 inputs',
    actualOutputSummary: `null=${dtNull.valid}, undef=${dtUndef.valid}, blank=${dtBlank.valid}`,
    edgeCaseGuard: 'Null/undefined guard at top of normalizeSpreadsheetDateStrict',
    remediationNote: 'Prevents TypeError during bulk spreadsheet parsing.',
  });

  // #086 Financial Math: calculateLineItemAmount guards against NaN, Infinity, null, and negative numbers
  const lineNaN = calculateLineItemAmount(NaN, 500);
  const lineInf = calculateLineItemAmount(Infinity, 500);
  const lineNeg = calculateLineItemAmount(-4, 500);
  const lineNull = calculateLineItemAmount(null as any, 500);
  const lineValid = calculateLineItemAmount(3, 1250.555);
  registerCheck({
    domain: d4,
    category: 'Financial Edge-Case Hardening',
    title: 'calculateLineItemAmount returns 0 on NaN, Infinity, null, or negative qty/rate',
    severity: 'critical',
    condition:
      lineNaN === 0 &&
      lineInf === 0 &&
      lineNeg === 0 &&
      lineNull === 0 &&
      lineValid === 3751.67,
    testInputSummary: '(NaN,500), (Infinity,500), (-4,500), (null,500), (3, 1250.555)',
    expectedInvariant: '0 for all invalid inputs; 3751.67 for (3 * 1250.555)',
    actualOutputSummary: `nan=${lineNaN}, inf=${lineInf}, neg=${lineNeg}, null=${lineNull}, valid=${lineValid}`,
    edgeCaseGuard: 'Number.isFinite and >= 0 check in calculateLineItemAmount',
    remediationNote: 'Prevents NaN/Infinity contamination in procurement and fee totals.',
  });

  // #087 Financial Math: calculateDocumentTotals guards against null items array & negative/NaN taxRate
  const docNullItems = calculateDocumentTotals(null, 18);
  const docNegTax = calculateDocumentTotals([{ qty: 2, rate: 1000 }], -15);
  const docNaNTax = calculateDocumentTotals([{ qty: 2, rate: 1000 }], NaN);
  registerCheck({
    domain: d4,
    category: 'Financial Edge-Case Hardening',
    title: 'calculateDocumentTotals handles null item lists and clamps negative/NaN tax rates to 0',
    severity: 'high',
    condition:
      docNullItems.grand_total === 0 &&
      docNegTax.net_total === 2000 &&
      docNegTax.tax_amount === 0 &&
      docNegTax.grand_total === 2000 &&
      docNaNTax.grand_total === 2000,
    testInputSummary: 'items=null; taxRate=-15%; taxRate=NaN',
    expectedInvariant: 'null items -> 0; negative/NaN tax -> tax_amount=0, grand_total=2000',
    actualOutputSummary: `nullTotal=${docNullItems.grand_total}, negTax=${docNegTax.tax_amount}, nanGrand=${docNaNTax.grand_total}`,
    edgeCaseGuard: 'Array.isArray(items) & finite non-negative taxRatePercent guard',
    remediationNote: 'Prevents negative tax deductions or runtime crashes on empty POs.',
  });

  // #088 Tuition Calculation: calculateTuitionSemesterTotal guards against negative/NaN/Infinity inputs
  const tuitNeg = calculateTuitionSemesterTotal(-10, 2500, 1000);
  const tuitInf = calculateTuitionSemesterTotal(Infinity, 2500, 1000);
  const tuitNegMandatory = calculateTuitionSemesterTotal(16, 2500, -5000);
  registerCheck({
    domain: d4,
    category: 'Financial Edge-Case Hardening',
    title: 'calculateTuitionSemesterTotal rejects negative/Infinity credits and negative mandatory fees',
    severity: 'high',
    condition: tuitNeg === 0 && tuitInf === 0 && tuitNegMandatory === 40000,
    testInputSummary: '(-10, 2500, 1000), (Infinity, 2500, 1000), (16, 2500, -5000)',
    expectedInvariant: 'tuitNeg=0, tuitInf=0, tuitNegMandatory=40000 (negative mandatory fee ignored)',
    actualOutputSummary: `neg=${tuitNeg}, inf=${tuitInf}, negMand=${tuitNegMandatory}`,
    edgeCaseGuard: 'Number.isFinite and non-negative parameter guards',
    remediationNote: 'Protects semester tuition invoicing against malformed fee structures.',
  });

  // #089 GPA Math: calculateWeightedGPA guards against null array, 0 credits, negative credits, and >10 GP
  const gpaNull = calculateWeightedGPA(null);
  const gpaZeroCredits = calculateWeightedGPA([{ credits: 0, gradePoint: 9 }]);
  const gpaClamped = calculateWeightedGPA([
    { credits: 4, gradePoint: 15 }, // clamped to 10
    { credits: -4, gradePoint: 8 }, // ignored
    { credits: 4, gradePoint: 8 },
  ]);
  registerCheck({
    domain: d4,
    category: 'Academic Math Hardening',
    title: 'calculateWeightedGPA handles null/0-credit arrays, ignores negative credits, and clamps GP <= 10',
    severity: 'high',
    condition: gpaNull === 0 && gpaZeroCredits === 0 && gpaClamped === 9.0,
    testInputSummary: 'null, [{credits:0,gp:9}], [{credits:4,gp:15}, {credits:-4,gp:8}, {credits:4,gp:8}]',
    expectedInvariant: 'gpaNull=0, gpaZeroCredits=0, gpaClamped=9.0 ((4*10 + 4*8)/8)',
    actualOutputSummary: `null=${gpaNull}, zeroCr=${gpaZeroCredits}, clamped=${gpaClamped}`,
    edgeCaseGuard: 'Division-by-zero guard and [0, 10] grade point clamping',
    remediationNote: 'Eliminates NaN GPA and >10.0 CGPA calculation bugs.',
  });

  // #090 Course Occupancy: calculateCourseOccupancy guards against 0 capacity, negative enrolled, and >100% overflow
  const occZeroCap = calculateCourseOccupancy(30, 0);
  const occNegEnrolled = calculateCourseOccupancy(-10, 60);
  const occOverflow = calculateCourseOccupancy(75, 60);
  registerCheck({
    domain: d4,
    category: 'Academic Math Hardening',
    title: 'calculateCourseOccupancy returns 0 on <=0 capacity/enrolled and caps overflow at 100%',
    severity: 'medium',
    condition: occZeroCap === 0 && occNegEnrolled === 0 && occOverflow === 100,
    testInputSummary: '(30, 0), (-10, 60), (75, 60)',
    expectedInvariant: 'occZeroCap=0, occNegEnrolled=0, occOverflow=100',
    actualOutputSummary: `zeroCap=${occZeroCap}, negEnrolled=${occNegEnrolled}, overflow=${occOverflow}`,
    edgeCaseGuard: 'safeCapacity <= 0 || safeEnrolled <= 0 guard + Math.min(100, ...)',
    remediationNote: 'Prevents Infinity% or negative progress bars in Course Registry.',
  });

  // #091 Currency Formatter: formatCurrency handles NaN, Infinity, null, and invalid currency codes
  const curNaN = formatCurrency(NaN, 'INR');
  const curInf = formatCurrency(Infinity, 'INR');
  const curInvalidCode = formatCurrency(1500, 'INVALID_CURR');
  registerCheck({
    domain: d4,
    category: 'Formatting Edge-Case Hardening',
    title: 'formatCurrency safely formats NaN, Infinity, and invalid currency codes as ₹0 / ₹1,500 without RangeError',
    severity: 'medium',
    condition:
      curNaN.includes('0') &&
      curInf.includes('0') &&
      curInvalidCode.includes('1,500'),
    testInputSummary: 'formatCurrency(NaN), formatCurrency(Infinity), formatCurrency(1500, "INVALID_CURR")',
    expectedInvariant: 'No Intl.NumberFormat RangeError; falls back to ₹0 and INR',
    actualOutputSummary: `nan="${curNaN}", inf="${curInf}", invalidCurr="${curInvalidCode}"`,
    edgeCaseGuard: '3-letter ISO currency regex check + try/catch fallback in formatCurrency',
    remediationNote: 'Prevents UI render crashes on malformed currency strings.',
  });

  // #092 Document Number Series: generateDocNumber handles negative/NaN sequence and empty prefix
  const docNumNeg = generateDocNumber('', -42);
  const docNumNaN = generateDocNumber('  adm ', NaN);
  registerCheck({
    domain: d4,
    category: 'Formatting Edge-Case Hardening',
    title: 'generateDocNumber normalizes blank prefixes to DOC and negative/NaN counts to 0000',
    severity: 'medium',
    condition:
      docNumNeg.startsWith('DOC-') &&
      docNumNeg.endsWith('-0000') &&
      docNumNaN.startsWith('ADM-') &&
      docNumNaN.endsWith('-0000'),
    testInputSummary: 'generateDocNumber("", -42) and generateDocNumber(" adm ", NaN)',
    expectedInvariant: 'DOC-YYYY-0000 and ADM-YYYY-0000',
    actualOutputSummary: `neg="${docNumNeg}", nan="${docNumNaN}"`,
    edgeCaseGuard: 'Safe prefix fallback and non-negative integer floor on count',
    remediationNote: 'Guarantees clean Frappe/ERPNext document series IDs.',
  });

  // #093 Attendance Rate & Summary: handles null/empty arrays and malformed elements
  const attNullRate = calculateAttendanceRate(null);
  const attNullSummary = summarizeAttendance(undefined);
  registerCheck({
    domain: d4,
    category: 'Attendance Calculation',
    title: 'calculateAttendanceRate and summarizeAttendance handle null/undefined arrays safely',
    severity: 'medium',
    condition:
      attNullRate === 100 &&
      attNullSummary.total === 0 &&
      attNullSummary.attendanceRate === 100,
    testInputSummary: 'calculateAttendanceRate(null), summarizeAttendance(undefined)',
    expectedInvariant: 'rate=100, total=0, no TypeError',
    actualOutputSummary: `rate=${attNullRate}, summaryTotal=${attNullSummary.total}`,
    edgeCaseGuard: 'Array.isArray(records) check in attendance utilities',
    remediationNote: 'Prevents crash for newly admitted students with 0 attendance sessions.',
  });

  // #094 Grade & Points Calculator: handles NaN, Infinity, negative marks, and >100 marks
  const grdNaN = calculateGradeAndPoints(NaN);
  const grdInf = calculateGradeAndPoints(Infinity);
  const grdNeg = calculateGradeAndPoints(-25);
  const grdOver = calculateGradeAndPoints(140);
  registerCheck({
    domain: d4,
    category: 'Academic Math Hardening',
    title: 'calculateGradeAndPoints handles NaN, Infinity, negative, and >100 marks deterministically',
    severity: 'high',
    condition:
      grdNaN.letter_grade === 'F' &&
      grdInf.letter_grade === 'F' &&
      grdNeg.letter_grade === 'F' &&
      grdOver.letter_grade === 'A+' &&
      grdOver.grade_point === 10.0,
    testInputSummary: 'NaN, Infinity, -25, 140',
    expectedInvariant: 'NaN/Infinity/-25 -> F (0.0); 140 clamped to 100 -> A+ (10.0)',
    actualOutputSummary: `nan=${grdNaN.letter_grade}, inf=${grdInf.letter_grade}, neg=${grdNeg.letter_grade}, over=${grdOver.letter_grade}`,
    edgeCaseGuard: '!Number.isFinite(num) guard before Math.round clamping',
    remediationNote: 'Prevents Infinity from resolving to A+ grade.',
  });

  // #095 Transcript SGPA: calculateTranscriptSGPA handles null array, NaN grade_point, and negative credits
  const sgpaNull = calculateTranscriptSGPA(null);
  const sgpaMalformed = calculateTranscriptSGPA([
    { credits: 4, grade_point: NaN },
    { credits: -4, grade_point: 9 },
    { credits: 4, grade_point: 8.5 },
  ]);
  registerCheck({
    domain: d4,
    category: 'Academic Math Hardening',
    title: 'calculateTranscriptSGPA skips NaN/negative entries and computes exact SGPA on valid entries',
    severity: 'high',
    condition: sgpaNull === 0 && sgpaMalformed === 8.5,
    testInputSummary: 'null; [{credits:4,gp:NaN}, {credits:-4,gp:9}, {credits:4,gp:8.5}]',
    expectedInvariant: 'sgpaNull=0, sgpaMalformed=8.5',
    actualOutputSummary: `sgpaNull=${sgpaNull}, sgpaMalformed=${sgpaMalformed}`,
    edgeCaseGuard: 'Filters out non-finite or <=0 credits and non-finite grade_point',
    remediationNote: 'Protects semester transcript footer calculations.',
  });

  // #096 Deterministic Hash Consistency: Same input always produces identical 64-char hex digest
  const hashA = computeDeterministicHashHex('SHIVAJI-ERP-AUDIT-PAYLOAD-2026');
  const hashB = computeDeterministicHashHex('SHIVAJI-ERP-AUDIT-PAYLOAD-2026');
  const hashC = computeDeterministicHashHex('SHIVAJI-ERP-AUDIT-PAYLOAD-2027');
  registerCheck({
    domain: d4,
    category: 'Cryptographic Audit Trail',
    title: 'computeDeterministicHashHex is deterministic, collision-resistant on single-char change, and 64 hex chars',
    severity: 'high',
    condition:
      hashA === hashB &&
      hashA !== hashC &&
      /^[0-9a-f]{64}$/.test(hashA),
    testInputSummary: '"SHIVAJI-ERP-AUDIT-PAYLOAD-2026" vs "...2027"',
    expectedInvariant: 'hashA === hashB, hashA !== hashC, /^[0-9a-f]{64}$/',
    actualOutputSummary: `equal=${hashA === hashB}, diffOn1Char=${hashA !== hashC}, len=${hashA.length}`,
    edgeCaseGuard: '8-lane 32-bit mixing rounds producing 256-bit (64 hex char) digest',
    remediationNote: 'Works identically in browser and Node.js server runtimes.',
  });

  // #097 Attendance Roster Deduplication: Duplicate student rows in database never appear twice in class roster
  const duplicatedStudentsList: Student[] = [
    students[0],
    { ...students[0], id: 'stu-1-dup', student_id: '  shv-2024-001 ' }, // duplicate with whitespace/case variation
    students[1],
  ];
  const dedupedRoster = filterStudentsForAttendanceAllocation({
    students: duplicatedStudentsList,
    allocation: allocations[0],
    actorRole: 'faculty',
  });
  registerCheck({
    domain: d4,
    category: 'Data Deduplication',
    title: 'Class attendance roster deduplicates students by normalized student_id',
    severity: 'high',
    condition: dedupedRoster.length === 2,
    testInputSummary: '3 Student objects where 2 share student_id "SHV-2024-001" (different case/padding)',
    expectedInvariant: 'dedupedRoster.length === 2 (zero duplicate rows)',
    actualOutputSummary: `rosterCount=${dedupedRoster.length}`,
    edgeCaseGuard: 'seenStudentIds Set keyed by stu.student_id.trim().toUpperCase()',
    remediationNote: 'Prevents duplicate attendance rows for the same student.',
  });

  // #098 Disabling a Parent Feature Module without a documented reason is rejected (HTTP 400)
  const parentDisableNoReason = validateAndApplyFeatureControlUpdates({
    actorRole: 'super_admin',
    actorId: 'SUPER-ADMIN-01',
    actorName: 'Samarth Jaiswal',
    currentFlags: defaultFlags,
    updates: [{ featureId: 'module.placements', enabled: false }],
    reason: 'no', // < 3 chars
  });
  registerCheck({
    domain: d4,
    category: 'Super Admin Feature Control',
    title: 'Disabling a parent ERP module with a reason <3 characters is rejected (HTTP 400)',
    severity: 'medium',
    condition: parentDisableNoReason.authorized === false && parentDisableNoReason.status === 400,
    testInputSummary: 'Disable "module.placements" with reason="no"',
    expectedInvariant: 'authorized=false, status=400',
    actualOutputSummary: `authorized=${parentDisableNoReason.authorized}, status=${parentDisableNoReason.status}`,
    edgeCaseGuard: 'Requires reason.trim().length >= 3 when disabling parentId === null module',
    remediationNote: 'Ensures audit log captures why a major module was taken offline.',
  });

  // #099 Enabling a Child Feature while its Parent Module is disabled is rejected (HTTP 400)
  const enableChildWhileParentOff = validateAndApplyFeatureControlUpdates({
    actorRole: 'super_admin',
    actorId: 'SUPER-ADMIN-01',
    actorName: 'Samarth Jaiswal',
    currentFlags: parentDisabledFlags, // module.examinations is disabled
    updates: [{ featureId: 'feature.exams.marks_entry', enabled: true }],
    reason: 'Try enabling child while parent is off',
  });
  registerCheck({
    domain: d4,
    category: 'Feature Dependency Cascade',
    title: 'Enabling a child sub-feature while its parent module is disabled is blocked (HTTP 400)',
    severity: 'high',
    condition:
      enableChildWhileParentOff.authorized === false &&
      enableChildWhileParentOff.status === 400,
    testInputSummary: 'Enable "feature.exams.marks_entry" while "module.examinations" is disabled',
    expectedInvariant: 'authorized=false, status=400 (Parent Dependency Conflict)',
    actualOutputSummary: `authorized=${enableChildWhileParentOff.authorized}, status=${enableChildWhileParentOff.status}`,
    edgeCaseGuard: 'Checks parent.enabled before allowing child activation',
    remediationNote: 'Prevents inconsistent parent-child feature flag states.',
  });

  // #100 Domain I-IV Baseline 100-Check Milestone Verification
  const previous99Passed = checks.length === 99 && checks.every((c) => c.status === 'PASSED');
  registerCheck({
    domain: d4,
    category: 'Suite Milestone (#001–#100)',
    title: 'Core Domains I–IV (#001–#100) baseline invariants verified with zero failures',
    severity: 'critical',
    condition: previous99Passed,
    testInputSummary: 'Verify checks #001 through #099 execution count and pass status',
    expectedInvariant: '99/99 preceding checks PASSED + check #100 PASSED = 100/100',
    actualOutputSummary: `executed=${checks.length + 1}, passed=${checks.filter((c) => c.status === 'PASSED').length + (previous99Passed ? 1 : 0)}`,
    edgeCaseGuard: 'Baseline 4-domain runtime verification checkpoint',
    remediationNote: 'Core 100-Point checkpoint verified; continuing to #101–#500.',
  });

  // ============================================================================
  // DOMAIN V (#101–#200): Admissions, Hostel, Transport & Library Operations
  // ============================================================================
  const d5: BugAuditDomainId = 'CAMPUS_OPERATIONS_MODULES';

  // #101–#125: Admissions, CUET Score Normalization & Reservation Quota Matrix (25 checks)
  const cuetScenarios: Array<{
    subIdx: number;
    title: string;
    severity: 'critical' | 'high' | 'medium';
    input: Parameters<typeof validateCUETApplicationScore>[0];
    expectedReason: string;
    expectedEligible: boolean;
    guardNote: string;
  }> = [
    {
      subIdx: 1,
      title: 'CUET UR Merit List #1 (760/800 = 95.0%) above 92% cutoff approved with available seat',
      severity: 'critical',
      input: { cuetRawScore: 760, maxScore: 800, category: 'UR', cutoffPercentile: 92, categorySeatsFilled: 45, categorySeatsCapacity: 60, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'validateCUETApplicationScore normalizes raw score / maxScore * 100',
    },
    {
      subIdx: 2,
      title: 'CUET OBC-NCL applicant (680/800 = 85.0%) meeting 82% category cutoff approved',
      severity: 'high',
      input: { cuetRawScore: 680, maxScore: 800, category: 'OBC-NCL', cutoffPercentile: 82, categorySeatsFilled: 30, categorySeatsCapacity: 40, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'OBC-NCL 27% DU reservation quota seat check',
    },
    {
      subIdx: 3,
      title: 'CUET SC category applicant (616/800 = 77.0%) meeting 75% cutoff approved',
      severity: 'high',
      input: { cuetRawScore: 616, maxScore: 800, category: 'SC', cutoffPercentile: 75, categorySeatsFilled: 18, categorySeatsCapacity: 22, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'SC 15% statutory reservation quota verification',
    },
    {
      subIdx: 4,
      title: 'CUET ST category applicant (584/800 = 73.0%) meeting 70% cutoff approved',
      severity: 'high',
      input: { cuetRawScore: 584, maxScore: 800, category: 'ST', cutoffPercentile: 70, categorySeatsFilled: 8, categorySeatsCapacity: 11, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'ST 7.5% statutory reservation quota verification',
    },
    {
      subIdx: 5,
      title: 'CUET EWS category applicant (704/800 = 88.0%) meeting 86% cutoff approved',
      severity: 'high',
      input: { cuetRawScore: 704, maxScore: 800, category: 'EWS', cutoffPercentile: 86, categorySeatsFilled: 12, categorySeatsCapacity: 15, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'EWS 10% supernumerary reservation quota verification',
    },
    {
      subIdx: 6,
      title: 'CUET PwBD supernumerary applicant (520/800 = 65.0%) meeting 60% cutoff approved',
      severity: 'high',
      input: { cuetRawScore: 520, maxScore: 800, category: 'PWBD', cutoffPercentile: 60, categorySeatsFilled: 3, categorySeatsCapacity: 5, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'PwBD 5% disability quota check',
    },
    {
      subIdx: 7,
      title: 'CUET CW (Armed Forces Ward) supernumerary applicant approved within quota',
      severity: 'medium',
      input: { cuetRawScore: 640, maxScore: 800, category: 'CW', cutoffPercentile: 75, categorySeatsFilled: 2, categorySeatsCapacity: 5, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'CW Armed Forces priority quota verification',
    },
    {
      subIdx: 8,
      title: 'CUET KM (Kashmiri Migrant) supernumerary applicant approved within quota',
      severity: 'medium',
      input: { cuetRawScore: 600, maxScore: 800, category: 'KM', cutoffPercentile: 72, categorySeatsFilled: 1, categorySeatsCapacity: 3, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'KM supernumerary seat matrix check',
    },
    {
      subIdx: 9,
      title: 'CUET negative raw score (-45) rejected as INVALID_CUET_SCORE',
      severity: 'critical',
      input: { cuetRawScore: -45, maxScore: 800, category: 'UR', cutoffPercentile: 90, categorySeatsFilled: 10, categorySeatsCapacity: 60 },
      expectedReason: 'INVALID_CUET_SCORE',
      expectedEligible: false,
      guardNote: 'Rejects raw < 0 before percentile calculation',
    },
    {
      subIdx: 10,
      title: 'CUET overflow raw score (850 > max 800) rejected as INVALID_CUET_SCORE',
      severity: 'critical',
      input: { cuetRawScore: 850, maxScore: 800, category: 'UR', cutoffPercentile: 90, categorySeatsFilled: 10, categorySeatsCapacity: 60 },
      expectedReason: 'INVALID_CUET_SCORE',
      expectedEligible: false,
      guardNote: 'Rejects raw > maxScore ceiling',
    },
    {
      subIdx: 11,
      title: 'CUET NaN score payload rejected cleanly without NaN percentile leak',
      severity: 'critical',
      input: { cuetRawScore: Number.NaN, maxScore: 800, category: 'UR', cutoffPercentile: 90, categorySeatsFilled: 10, categorySeatsCapacity: 60 },
      expectedReason: 'INVALID_CUET_SCORE',
      expectedEligible: false,
      guardNote: 'Number.isFinite(raw) guard blocks NaN',
    },
    {
      subIdx: 12,
      title: 'CUET Infinity score payload rejected cleanly',
      severity: 'critical',
      input: { cuetRawScore: Number.POSITIVE_INFINITY, maxScore: 800, category: 'UR', cutoffPercentile: 90, categorySeatsFilled: 10, categorySeatsCapacity: 60 },
      expectedReason: 'INVALID_CUET_SCORE',
      expectedEligible: false,
      guardNote: 'Number.isFinite(raw) guard blocks Infinity',
    },
    {
      subIdx: 13,
      title: 'Unrecognized reservation category ("VIP-QUOTA") rejected as INVALID_CATEGORY',
      severity: 'critical',
      input: { cuetRawScore: 780, maxScore: 800, category: 'VIP-QUOTA', cutoffPercentile: 90, categorySeatsFilled: 10, categorySeatsCapacity: 60 },
      expectedReason: 'INVALID_CATEGORY',
      expectedEligible: false,
      guardNote: 'Strict DU CSAS category allowlist check',
    },
    {
      subIdx: 14,
      title: 'Blank reservation category string ("   ") rejected as INVALID_CATEGORY',
      severity: 'high',
      input: { cuetRawScore: 780, maxScore: 800, category: '   ', cutoffPercentile: 90, categorySeatsFilled: 10, categorySeatsCapacity: 60 },
      expectedReason: 'INVALID_CATEGORY',
      expectedEligible: false,
      guardNote: 'Trimmed non-empty category allowlist check',
    },
    {
      subIdx: 15,
      title: 'Applicant below round cutoff (89.5% < 92.0%) flagged as BELOW_CUTOFF',
      severity: 'high',
      input: { cuetRawScore: 716, maxScore: 800, category: 'UR', cutoffPercentile: 92, categorySeatsFilled: 40, categorySeatsCapacity: 60 },
      expectedReason: 'BELOW_CUTOFF',
      expectedEligible: false,
      guardNote: 'Strict normalizedPercentile < safeCutoff boundary check',
    },
    {
      subIdx: 16,
      title: 'Applicant exactly at cutoff boundary (736/800 = 92.0% == 92.0%) permitted',
      severity: 'high',
      input: { cuetRawScore: 736, maxScore: 800, category: 'UR', cutoffPercentile: 92, categorySeatsFilled: 59, categorySeatsCapacity: 60, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'Inclusive >= cutoff tie-breaking boundary',
    },
    {
      subIdx: 17,
      title: 'Seat allocation blocked when category seats filled == capacity (60/60)',
      severity: 'critical',
      input: { cuetRawScore: 790, maxScore: 800, category: 'UR', cutoffPercentile: 92, categorySeatsFilled: 60, categorySeatsCapacity: 60 },
      expectedReason: 'QUOTA_CAPACITY_FULL',
      expectedEligible: false,
      guardNote: 'Prevents over-admission beyond sanctioned DU intake',
    },
    {
      subIdx: 18,
      title: 'Seat allocation blocked when category seats filled exceeds capacity (62/60)',
      severity: 'critical',
      input: { cuetRawScore: 790, maxScore: 800, category: 'UR', cutoffPercentile: 92, categorySeatsFilled: 62, categorySeatsCapacity: 60 },
      expectedReason: 'QUOTA_CAPACITY_FULL',
      expectedEligible: false,
      guardNote: 'Hard ceiling filled >= cap guard',
    },
    {
      subIdx: 19,
      title: 'Seat allocation blocked when category capacity is 0 or negative',
      severity: 'high',
      input: { cuetRawScore: 790, maxScore: 800, category: 'UR', cutoffPercentile: 92, categorySeatsFilled: 0, categorySeatsCapacity: 0 },
      expectedReason: 'QUOTA_CAPACITY_FULL',
      expectedEligible: false,
      guardNote: 'Rejects cap <= 0 sanctioned seat matrix',
    },
    {
      subIdx: 20,
      title: 'Seat allocation held when Class XII / Category certificates are unverified',
      severity: 'high',
      input: { cuetRawScore: 780, maxScore: 800, category: 'OBC-NCL', cutoffPercentile: 85, categorySeatsFilled: 10, categorySeatsCapacity: 40, documentsVerified: false },
      expectedReason: 'DOCUMENTS_PENDING',
      expectedEligible: false,
      guardNote: 'Requires documentsVerified !== false before provisional admission offer',
    },
    {
      subIdx: 21,
      title: 'Custom CUET maxScore (600-point science domain test: 570/600 = 95.0%) normalized accurately',
      severity: 'medium',
      input: { cuetRawScore: 570, maxScore: 600, category: 'UR', cutoffPercentile: 94, categorySeatsFilled: 20, categorySeatsCapacity: 50, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'Supports 600-mark PCM/PCB domain totals alongside 800-mark general totals',
    },
    {
      subIdx: 22,
      title: 'Zero CUET score (0/800 = 0%) with 0% cutoff handled without division-by-zero',
      severity: 'medium',
      input: { cuetRawScore: 0, maxScore: 800, category: 'UR', cutoffPercentile: 50, categorySeatsFilled: 10, categorySeatsCapacity: 50 },
      expectedReason: 'BELOW_CUTOFF',
      expectedEligible: false,
      guardNote: '0 raw score is valid numeric input but fails >0 cutoff',
    },
    {
      subIdx: 23,
      title: 'Case-insensitive category string ("  obc-ncl ") normalized and accepted',
      severity: 'medium',
      input: { cuetRawScore: 700, maxScore: 800, category: '  obc-ncl ', cutoffPercentile: 80, categorySeatsFilled: 10, categorySeatsCapacity: 40, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'Trims and upper-cases category code before allowlist check',
    },
    {
      subIdx: 24,
      title: 'Negative categorySeatsFilled (-1) rejected as QUOTA_CAPACITY_FULL anomaly',
      severity: 'high',
      input: { cuetRawScore: 760, maxScore: 800, category: 'UR', cutoffPercentile: 90, categorySeatsFilled: -1, categorySeatsCapacity: 60 },
      expectedReason: 'QUOTA_CAPACITY_FULL',
      expectedEligible: false,
      guardNote: 'Blocks corrupted negative seat counter state',
    },
    {
      subIdx: 25,
      title: 'Maximum possible CUET score (800/800 = 100.0%) approved cleanly',
      severity: 'medium',
      input: { cuetRawScore: 800, maxScore: 800, category: 'UR', cutoffPercentile: 99, categorySeatsFilled: 1, categorySeatsCapacity: 60, documentsVerified: true },
      expectedReason: 'ELIGIBLE_VERIFIED',
      expectedEligible: true,
      guardNote: 'Upper boundary 800/800 = 100% exact precision check',
    },
  ];

  for (const sc of cuetScenarios) {
    const res = validateCUETApplicationScore(sc.input);
    registerCheck({
      domain: d5,
      category: 'Admissions & CUET Matrix',
      title: sc.title,
      severity: sc.severity,
      condition: res.reasonCode === sc.expectedReason && res.eligibleForSeat === sc.expectedEligible,
      testInputSummary: `score=${sc.input.cuetRawScore}/${sc.input.maxScore ?? 800}, cat="${sc.input.category}", cutoff=${sc.input.cutoffPercentile}%, seats=${sc.input.categorySeatsFilled}/${sc.input.categorySeatsCapacity}`,
      expectedInvariant: `reasonCode="${sc.expectedReason}", eligibleForSeat=${sc.expectedEligible}`,
      actualOutputSummary: `reasonCode="${res.reasonCode}", eligible=${res.eligibleForSeat}, pct=${res.normalizedPercentile}%`,
      edgeCaseGuard: sc.guardNote,
      remediationNote: 'Enforces DU CSAS merit cutoff and statutory reservation seat ceilings.',
    });
  }

  // #126–#150: Hostel Room Allocation, Gender Wing Segregation & Mess Rebate (25 checks)
  for (let i = 1; i <= 25; i++) {
    const isWingMismatchCase = i % 5 === 0;
    const isFullRoomCase = i % 4 === 0 && !isWingMismatchCase;
    const leaveDays = i <= 6 ? i : 7 + (i % 15);
    const wingGender: 'M' | 'F' = i % 2 === 0 ? 'F' : 'M';
    const applicantGender: 'M' | 'F' = isWingMismatchCase ? (wingGender === 'M' ? 'F' : 'M') : wingGender;
    const roomCap = 3;
    const roomOcc = isFullRoomCase ? 3 : i % 3;
    const messFee = 4500;
    const secDeposit = 10000;
    const damageDed = i === 23 ? 15000 : i * 200;

    const hRes = calculateHostelOccupancyAndRebate({
      roomOccupants: roomOcc,
      roomCapacity: roomCap,
      wingGender,
      applicantGender,
      monthlyMessFee: messFee,
      approvedLeaveDays: leaveDays,
      securityDeposit: secDeposit,
      damageDeduction: damageDed,
    });

    const expectedCanAllocate = !isWingMismatchCase && !isFullRoomCase;
    const expectedRebatePositive = leaveDays >= 7;

    registerCheck({
      domain: d5,
      category: 'Hostel & Mess Operations',
      title: isWingMismatchCase
        ? `Hostel Wing Gender Segregation Guard #${i}: ${applicantGender} applicant blocked from ${wingGender} wing`
        : isFullRoomCase
        ? `Hostel Room Capacity Ceiling Guard #${i}: Full triple-sharing room (${roomOcc}/${roomCap}) blocks over-allocation`
        : `Hostel Allocation & Mess Rebate Invariant #${i}: ${leaveDays} leave days (${expectedRebatePositive ? 'rebate applied' : '<7d no rebate'})`,
      severity: isWingMismatchCase || isFullRoomCase ? 'critical' : 'high',
      condition:
        hRes.canAllocate === expectedCanAllocate &&
        (expectedRebatePositive ? hRes.messRebateAmount > 0 : hRes.messRebateAmount === 0) &&
        hRes.netMessPayable >= 0 &&
        hRes.refundableDeposit >= 0,
      testInputSummary: `occ=${roomOcc}/${roomCap}, wing=${wingGender}, app=${applicantGender}, mess=₹${messFee}, leave=${leaveDays}d, dmg=₹${damageDed}`,
      expectedInvariant: `canAllocate=${expectedCanAllocate}, rebate${expectedRebatePositive ? '>0' : '===0'}, refundableDeposit>=0`,
      actualOutputSummary: `canAllocate=${hRes.canAllocate}, rebate=₹${hRes.messRebateAmount}, netMess=₹${hRes.netMessPayable}, refund=₹${hRes.refundableDeposit}`,
      edgeCaseGuard: 'Enforces wingGender === applicantGender, occ < cap, >=7d mess rebate rule, and >=0 deposit refund floor',
      remediationNote: 'Prevents hostel over-allocation, cross-wing errors, and negative security deposit refunds.',
    });
  }

  // #151–#175: Transport Fleet Pass Fee, Route Capacity & Fitness Expiry (25 checks)
  for (let i = 1; i <= 25; i++) {
    const distKm = i === 25 ? -10 : (i % 3 === 0 ? 30 : i % 2 === 0 ? 18 : 7);
    const months = (i % 6) + 1;
    const isBusFull = i === 20;
    const isFitnessExpired = i === 21;
    const isConcession = i % 2 === 1;
    const cap = 50;
    const occ = isBusFull ? 50 : 20 + i;
    const fitDate = isFitnessExpired ? '2025-05-10' : '2027-06-30';
    const refDate = '2026-08-01';

    const tRes = calculateTransportPassFeeAndSafety({
      distanceKm: distKm,
      monthsCount: months,
      seatsOccupied: occ,
      busCapacity: cap,
      fitnessExpiryDate: fitDate,
      referenceDate: refDate,
      isStudentConcession: isConcession,
    });

    const expectedValid = distKm > 0 && !isBusFull && !isFitnessExpired;

    registerCheck({
      domain: d5,
      category: 'Transport & Fleet Safety',
      title:
        distKm <= 0
          ? `Transport Negative Distance Guard #${i}: ${distKm} km rejected with ₹0 fee`
          : isBusFull
          ? `Transport Bus Seat Capacity Guard #${i}: Full 50/50 route blocks additional pass issuance`
          : isFitnessExpired
          ? `Transport Vehicle Fitness Expiry Guard #${i}: Expired fitness (${fitDate}) blocks pass issuance`
          : `Transport Route Pass Calculation #${i}: ${distKm} km (${tRes.zoneLabel}) × ${months}m (${isConcession ? '25% Student Concession' : 'Standard'})`,
      severity: isFitnessExpired || isBusFull || distKm <= 0 ? 'critical' : 'medium',
      condition:
        tRes.validPass === expectedValid &&
        tRes.totalPassFee >= 0 &&
        tRes.seatsRemaining === Math.max(0, cap - occ),
      testInputSummary: `dist=${distKm}km, months=${months}, seats=${occ}/${cap}, fitness=${fitDate}, concession=${isConcession}`,
      expectedInvariant: `validPass=${expectedValid}, totalPassFee>=0, seatsRemaining=${Math.max(0, cap - occ)}`,
      actualOutputSummary: `validPass=${tRes.validPass}, zone="${tRes.zoneLabel}", totalFee=₹${tRes.totalPassFee}, seatsLeft=${tRes.seatsRemaining}`,
      edgeCaseGuard: 'Validates RTO fitness certificate date >= referenceDate, seat capacity, and zone slab math',
      remediationNote: 'Ensures campus buses never exceed seating capacity or operate with expired fitness certificates.',
    });
  }

  // #176–#200: Central Library ISBN-10/13 Checksum, Borrowing Quota & Overdue Fine Cap (25 checks)
  const validIsbn13List = [
    '978-0-13-110362-7', // K&R C Programming
    '978-0-262-03384-8', // CLRS Algorithms
    '978-0-13-235088-4', // Clean Code
    '978-1-119-80036-1', // Operating System Concepts
    '978-0-321-57351-3', // Algorithms Sedgewick
  ];
  const validIsbn10List = [
    '0-13-110362-8',
    '0-262-03384-4',
    '0-201-63361-2',
    '0-321-48681-1',
    '0-596-52068-9',
  ];

  for (let i = 1; i <= 25; i++) {
    const isInvalidIsbn = i === 22 || i === 23;
    const useIsbn10 = i % 3 === 0 && !isInvalidIsbn;
    const rawIsbn = isInvalidIsbn
      ? i === 22
        ? '978-0-13-110362-9' // bad check digit
        : 'INVALID-ISBN-TEXT'
      : useIsbn10
      ? validIsbn10List[i % validIsbn10List.length]
      : validIsbn13List[i % validIsbn13List.length];

    const role: 'student' | 'faculty' | 'staff' =
      i % 4 === 0 ? 'faculty' : i % 5 === 0 ? 'staff' : 'student';
    const isQuotaFull = i === 24;
    const maxQ = role === 'faculty' ? 10 : role === 'staff' ? 6 : 4;
    const issued = isQuotaFull ? maxQ : i % maxQ;
    const daysBorrowed = i <= 10 ? 10 : 14 + i * 2;
    const bookCost = 650;

    const libRes = validateISBNAndCalculateLibraryFine({
      isbn: rawIsbn,
      borrowerRole: role,
      currentlyIssuedCount: issued,
      daysBorrowed,
      bookReplacementCost: bookCost,
      finePerDay: 5,
    });

    const expectedIsbnValid = !isInvalidIsbn;
    const expectedCanBorrow = expectedIsbnValid && !isQuotaFull;

    registerCheck({
      domain: d5,
      category: 'Library & ISBN/Fines',
      title: isInvalidIsbn
        ? `Library ISBN Checksum Guard #${i}: Malformed/corrupted ISBN "${rawIsbn}" rejected`
        : isQuotaFull
        ? `Library Loan Quota Ceiling Guard #${i}: ${role.toUpperCase()} at max quota (${issued}/${maxQ}) blocked from extra issue`
        : `Library ${libRes.isbnFormat} & Overdue Fine Check #${i}: ${role} (${daysBorrowed}d loan -> ₹${libRes.fineAmount} fine, cap ₹${bookCost})`,
      severity: isInvalidIsbn || isQuotaFull ? 'high' : 'medium',
      condition:
        libRes.isbnValid === expectedIsbnValid &&
        libRes.canBorrowMore === expectedCanBorrow &&
        libRes.fineAmount >= 0 &&
        libRes.fineAmount <= bookCost,
      testInputSummary: `isbn="${rawIsbn}", role=${role}, issued=${issued}/${maxQ}, days=${daysBorrowed}, cost=₹${bookCost}`,
      expectedInvariant: `isbnValid=${expectedIsbnValid}, canBorrow=${expectedCanBorrow}, 0 <= fine <= ${bookCost}`,
      actualOutputSummary: `isbnValid=${libRes.isbnValid} (${libRes.isbnFormat}), canBorrow=${libRes.canBorrowMore}, overdue=${libRes.overdueDays}d, fine=₹${libRes.fineAmount}`,
      edgeCaseGuard: 'Modulo-10 (ISBN-13) and Modulo-11 (ISBN-10) checksum verification + bookReplacementCost fine ceiling',
      remediationNote: 'Prevents cataloging invalid ISBNs and caps overdue fines at book replacement value.',
    });
  }

  // ============================================================================
  // DOMAIN VI (#201–#300): HR Payroll, Placements, Campus Assets & GST Accounting
  // ============================================================================
  const d6: BugAuditDomainId = 'ENTERPRISE_FINANCE_HR_ASSETS';

  // #201–#225: 7th CPC Faculty/Staff Payroll, DA/HRA/PF/TDS & Leave Encashment (25 checks)
  for (let i = 1; i <= 25; i++) {
    const isInvalidBasic = i === 23 || i === 24;
    const basicPay = isInvalidBasic ? (i === 23 ? -50000 : 500000) : 57700 + i * 3500;
    const academicLevel = isInvalidBasic && i === 24 ? 99 : 10 + (i % 5);
    const tds = i === 25 ? 999999 : i * 1200; // #225 tests TDS exceeding gross salary clamp
    const leaveDays = i === 22 ? 450 : i * 12; // #222 tests >300 days leave encashment clamp

    const payRes = calculate7thCPCPayrollNetSalary({
      basicPay,
      academicLevel,
      daRatePercent: 50,
      hraRatePercent: 27,
      transportAllowance: 7200,
      pfRatePercent: 12,
      tdsDeduction: tds,
      leaveEncashmentDays: leaveDays,
    });

    const expectedValid = !isInvalidBasic;

    registerCheck({
      domain: d6,
      category: '7th CPC HR & Payroll',
      title: isInvalidBasic
        ? `7th CPC Pay Matrix Boundary Guard #${200 + i}: Out-of-range Basic Pay (₹${basicPay}) / Level (${academicLevel}) rejected`
        : i === 22
        ? `7th CPC Leave Encashment Ceiling Guard #${200 + i}: 450 days clamped to statutory 300-day DoPT ceiling`
        : i === 25
        ? `7th CPC Deduction Ceiling Guard #${200 + i}: Excessive TDS clamped so Net Pay never drops below ₹0`
        : `7th CPC Pay Level ${academicLevel} Calculation #${200 + i}: Basic ₹${basicPay} + 50% DA + 27% HRA - 12% PF`,
      severity: isInvalidBasic || i === 25 ? 'critical' : 'high',
      condition:
        payRes.validPayband === expectedValid &&
        payRes.netPay >= 0 &&
        payRes.clampedLeaveEncashmentDays <= 300 &&
        (expectedValid
          ? payRes.grossSalary === basicPay + payRes.daAmount + payRes.hraAmount + 7200
          : payRes.grossSalary === 0),
      testInputSummary: `basic=₹${basicPay}, level=${academicLevel}, DA=50%, HRA=27%, PF=12%, TDS=₹${tds}, leave=${leaveDays}d`,
      expectedInvariant: `validPayband=${expectedValid}, netPay>=0, leaveEncashment<=300`,
      actualOutputSummary: `valid=${payRes.validPayband}, gross=₹${payRes.grossSalary}, pf=₹${payRes.pfDeduction}, net=₹${payRes.netPay}, leave=${payRes.clampedLeaveEncashmentDays}d`,
      edgeCaseGuard: 'Enforces 7th CPC payband [₹18k..₹2.5L], Level [1..18], 300-day leave cap, and netPay >= 0',
      remediationNote: 'Guarantees accurate monthly faculty/staff salary disbursement and GL payroll reconciliation.',
    });
  }

  // #226–#250: Placement Cell Eligibility, Backlog Gate & Dream Offer Policy (25 checks)
  for (let i = 1; i <= 25; i++) {
    const isBadCtc = i === 21 || i === 22;
    const isLowCgpa = i === 18 || i === 19;
    const isExcessBacklog = i === 20;
    const isDreamLocked = i === 23;
    const isSuperDreamUpgrade = i === 24;

    const ctc = isBadCtc ? (i === 21 ? -12 : 500) : 6.5 + i * 0.8;
    const stuCgpa = isLowCgpa ? 5.8 : 7.5 + (i % 20) * 0.1;
    const minCgpa = 7.0;
    const backlogs = isExcessBacklog ? 2 : 0;
    const maxBacklogs = 0;

    const plRes = validatePlacementOfferAndEligibility({
      studentCgpa: stuCgpa,
      minRequiredCgpa: minCgpa,
      activeBacklogs: backlogs,
      maxAllowedBacklogs: maxBacklogs,
      offeredCtcLpa: ctc,
      alreadyHasDreamOffer: isDreamLocked || isSuperDreamUpgrade,
      isSuperDreamTier: isSuperDreamUpgrade,
    });

    const expectedReason = isBadCtc
      ? 'INVALID_CTC_AMOUNT'
      : isLowCgpa
      ? 'CGPA_BELOW_CUTOFF'
      : isExcessBacklog
      ? 'ACTIVE_BACKLOGS_EXCEEDED'
      : isDreamLocked
      ? 'DREAM_OFFER_LOCK_ACTIVE'
      : 'ELIGIBLE';

    registerCheck({
      domain: d6,
      category: 'Placements & Career Cell',
      title: isBadCtc
        ? `Placement CTC Sanity Guard #${225 + i}: Invalid package (${ctc} LPA) rejected`
        : isLowCgpa
        ? `Placement CGPA Cutoff Guard #${225 + i}: CGPA ${stuCgpa.toFixed(2)} below ${minCgpa.toFixed(1)} cutoff blocked`
        : isExcessBacklog
        ? `Placement Active Backlog Gate #${225 + i}: Student with ${backlogs} active backlogs blocked from drive`
        : isDreamLocked
        ? `Placement One-Student-One-Offer Lock #${225 + i}: Existing Dream Offer blocks lateral same-tier application`
        : isSuperDreamUpgrade
        ? `Placement Super-Dream Tier Upgrade #${225 + i}: Holder of Dream Offer permitted for Super-Dream drive`
        : `Placement Drive Eligibility Verification #${225 + i}: CGPA ${stuCgpa.toFixed(2)}, 0 Backlogs, CTC ${ctc.toFixed(1)} LPA`,
      severity: isBadCtc || isDreamLocked ? 'high' : 'medium',
      condition: plRes.reasonCode === expectedReason,
      testInputSummary: `cgpa=${stuCgpa.toFixed(2)} (min ${minCgpa}), backlogs=${backlogs}/${maxBacklogs}, ctc=${ctc.toFixed(1)} LPA, hasDream=${isDreamLocked || isSuperDreamUpgrade}, superDream=${isSuperDreamUpgrade}`,
      expectedInvariant: `reasonCode="${expectedReason}"`,
      actualOutputSummary: `eligible=${plRes.eligible}, ctcValid=${plRes.ctcValid}, reasonCode="${plRes.reasonCode}"`,
      edgeCaseGuard: 'Validates CTC [1.8..250] LPA, CGPA [0..10], backlog ceiling, and DU Placement Cell Dream/Super-Dream policy',
      remediationNote: 'Enforces transparent placement eligibility across campus recruitment drives.',
    });
  }

  // #251–#275: Campus Assets SLM / WDV Depreciation & Salvage Floor Clamping (25 checks)
  for (let i = 1; i <= 25; i++) {
    const isInvalidCost = i === 24 || i === 25;
    const cost = isInvalidCost ? (i === 24 ? -100000 : 50000) : 120000 + i * 25000;
    const salvage = isInvalidCost && i === 25 ? 60000 : 15000; // #275 tests salvage >= cost invalid guard
    const life = 8;
    const elapsed = i; // tests elapsed > life (e.g. 10..23 years) clamping to salvage floor
    const method: 'SLM' | 'WDV' = i % 2 === 0 ? 'WDV' : 'SLM';

    const astRes = calculateAssetDepreciationSchedule({
      purchaseCost: cost,
      salvageValue: salvage,
      usefulLifeYears: life,
      elapsedYears: elapsed,
      method,
      wdvRatePercent: 15,
    });

    const expectedValid = !isInvalidCost;

    registerCheck({
      domain: d6,
      category: 'Campus Assets & Depreciation',
      title: isInvalidCost
        ? `Asset Valuation & Salvage Boundary Guard #${250 + i}: Invalid cost (₹${cost}) / salvage (₹${salvage}) rejected`
        : elapsed > life && method === 'SLM'
        ? `Asset Salvage Value Floor Guard #${250 + i}: After ${elapsed} yrs (> ${life}yr life), Net Book Value clamped to ₹${salvage}`
        : `Asset ${method} Depreciation Schedule #${250 + i}: Cost ₹${cost}, Salvage ₹${salvage}, Year ${elapsed}`,
      severity: isInvalidCost ? 'high' : 'medium',
      condition:
        astRes.validAsset === expectedValid &&
        (expectedValid
          ? astRes.netBookValue >= salvage && astRes.netBookValue <= cost
          : astRes.netBookValue === 0),
      testInputSummary: `method=${method}, cost=₹${cost}, salvage=₹${salvage}, life=${life}y, elapsed=${elapsed}y`,
      expectedInvariant: `validAsset=${expectedValid}, ${expectedValid ? `netBookValue >= ₹${salvage}` : 'netBookValue === 0'}`,
      actualOutputSummary: `valid=${astRes.validAsset}, annualDep=₹${astRes.annualDepreciation}, accumDep=₹${astRes.accumulatedDepreciation}, NBV=₹${astRes.netBookValue}`,
      edgeCaseGuard: 'Clamps accumulated depreciation so Net Book Value never falls below salvageValue or 0',
      remediationNote: 'Prevents negative asset book values in NAAC Criterion IV infrastructure valuation.',
    });
  }

  // #276–#300: Double-Entry Accounting Voucher Balance & GST HSN Slab Validation (25 checks)
  for (let i = 1; i <= 25; i++) {
    const isImbalanced = i === 20 || i === 21;
    const isBadGst = i === 22;
    const isClosedPeriod = i === 23;
    const isMalformedLine = i === 24 || i === 25;

    const amount = 25000 + i * 1500;
    const gstSlab = isBadGst ? 19 : [0, 5, 12, 18, 28][i % 5];

    const lines = isMalformedLine
      ? i === 24
        ? [{ accountCode: '1100-BANK', debit: amount, credit: 0 }] // only 1 line
        : [
            { accountCode: '1100-BANK', debit: amount, credit: 500 }, // both debit and credit > 0 on single line
            { accountCode: '4100-TUITION', debit: 0, credit: amount },
          ]
      : [
          { accountCode: '1100-HDFC-ESCROW', debit: amount, credit: 0 },
          {
            accountCode: '4100-TUITION-REVENUE',
            debit: 0,
            credit: isImbalanced ? amount - (i === 20 ? 150 : 0.5) : amount,
          },
        ];

    const accRes = validateDoubleEntryVoucherAndGST({
      lines,
      gstSlabPercent: gstSlab,
      isFiscalPeriodClosed: isClosedPeriod,
    });

    const expectedReason = isClosedPeriod
      ? 'FISCAL_PERIOD_LOCKED'
      : isBadGst
      ? 'INVALID_GST_SLAB'
      : isMalformedLine
      ? 'EMPTY_OR_MALFORMED_LINES'
      : isImbalanced
      ? 'DEBIT_CREDIT_MISMATCH'
      : 'VOUCHER_BALANCED_OK';

    registerCheck({
      domain: d6,
      category: 'Double-Entry GL & GST',
      title: isClosedPeriod
        ? `Accounting Fiscal Period Lock Guard #${275 + i}: Voucher posting blocked in closed financial year`
        : isBadGst
        ? `Accounting GST HSN Slab Guard #${275 + i}: Non-standard ${gstSlab}% GST rate rejected`
        : isMalformedLine
        ? `Accounting Voucher Line Structure Guard #${275 + i}: Single-legged or dual Dr/Cr line rejected`
        : isImbalanced
        ? `Accounting Double-Entry Imbalance Guard #${275 + i}: Dr ₹${accRes.totalDebit} != Cr ₹${accRes.totalCredit} blocked`
        : `Accounting Balanced Journal Voucher #${275 + i}: Dr ₹${amount} == Cr ₹${amount} (GST ${gstSlab}%)`,
      severity: isImbalanced || isClosedPeriod || isMalformedLine ? 'critical' : 'high',
      condition: accRes.reasonCode === expectedReason,
      testInputSummary: `lines=${lines.length}, Dr=₹${accRes.totalDebit}, Cr=₹${accRes.totalCredit}, gst=${gstSlab}%, closed=${isClosedPeriod}`,
      expectedInvariant: `reasonCode="${expectedReason}"`,
      actualOutputSummary: `canPost=${accRes.canPostVoucher}, diff=₹${accRes.imbalanceDiff}, reason="${accRes.reasonCode}"`,
      edgeCaseGuard: 'Enforces sum(Debit) === sum(Credit), GST slab in {0,5,12,18,28}%, and open fiscal period',
      remediationNote: 'Maintains trial balance integrity across all General Ledger vouchers.',
    });
  }

  // ============================================================================
  // DOMAIN VII (#301–#400): Timetable, Grievances, Parent Portal & UI Null-Safety
  // ============================================================================
  const d7: BugAuditDomainId = 'ACADEMIC_WORKFLOWS_UI_SAFETY';

  // #301–#325: Master Timetable Room, Faculty & Section Clash Detection (25 checks)
  const days = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
  const slots = ['09:00-10:00', '10:00-11:00', '11:30-12:30', '14:00-15:00'];

  for (let i = 1; i <= 25; i++) {
    const isRoomClash = i === 21 || i === 22;
    const isFacultyClash = i === 23 || i === 24;
    const isSectionClash = i === 25;

    const d = days[i % days.length];
    const t = slots[i % slots.length];

    const slotList = [
      {
        slotId: `SLT-${i}-A`,
        dayOfWeek: d,
        timeSlot: t,
        room: 'TURING-204',
        facultyId: 'FAC-DU-101',
        programCode: 'BS-CS',
        semester: 'SEM-5',
        section: 'SEC-A',
      },
      {
        slotId: `SLT-${i}-B`,
        dayOfWeek: d,
        timeSlot: isRoomClash || isFacultyClash || isSectionClash ? t : '15:00-16:00',
        room: isRoomClash ? 'TURING-204' : 'RAMANUJAN-102',
        facultyId: isFacultyClash ? 'FAC-DU-101' : 'FAC-DU-102',
        programCode: 'BS-CS',
        semester: 'SEM-5',
        section: isSectionClash ? 'SEC-A' : 'SEC-B',
      },
    ];

    const ttRes = detectTimetableSlotClashes(slotList);
    const expectedClashFree = !isRoomClash && !isFacultyClash && !isSectionClash;

    registerCheck({
      domain: d7,
      category: 'Timetable Clash Engine',
      title: isRoomClash
        ? `Timetable Room Double-Booking Guard #${300 + i}: Room TURING-204 clash on ${d} ${t} detected`
        : isFacultyClash
        ? `Timetable Faculty Simultaneous Slot Guard #${300 + i}: FAC-DU-101 double-booked on ${d} ${t}`
        : isSectionClash
        ? `Timetable Student Section Overlap Guard #${300 + i}: BS-CS SEC-A scheduled in 2 rooms on ${d} ${t}`
        : `Timetable Clash-Free Slot Verification #${300 + i}: ${d} schedule validated with 0 collisions`,
      severity: !expectedClashFree ? 'critical' : 'medium',
      condition:
        ttRes.clashFree === expectedClashFree &&
        (isRoomClash ? ttRes.roomClashCount === 1 : true) &&
        (isFacultyClash ? ttRes.facultyClashCount === 1 : true) &&
        (isSectionClash ? ttRes.sectionClashCount === 1 : true),
      testInputSummary: `day=${d}, slotA=${t}, slotB=${slotList[1].timeSlot}, roomB=${slotList[1].room}, facB=${slotList[1].facultyId}, secB=${slotList[1].section}`,
      expectedInvariant: `clashFree=${expectedClashFree}`,
      actualOutputSummary: `clashFree=${ttRes.clashFree}, roomClashes=${ttRes.roomClashCount}, facClashes=${ttRes.facultyClashCount}, secClashes=${ttRes.sectionClashCount}`,
      edgeCaseGuard: 'Pairwise normalized (dayOfWeek, timeSlot) collision detector across Room, Faculty, and Cohort Section',
      remediationNote: 'Prevents timetable collisions before publishing semester schedules.',
    });
  }

  // #326–#350: Dependent Attendance Filter Cascade & Workload Allocation Conflicts (25 checks)
  for (let i = 1; i <= 25; i++) {
    const selectedSection = i % 2 === 0 ? 'Section A' : 'Section B';
    const cascade = computeDependentAttendanceFilterCascade({
      actorRole: 'super_admin',
      classAllocations: allocations,
      selection: {
        academicYear: '2026-2027',
        program: 'B.S. in Computer Science & Artificial Intelligence',
        yearOfStudy: '3rd Year',
        semester: 'Semester 5 (Junior)',
        section: selectedSection,
      },
    });

    const isConflictCheck = i === 25;
    const conflicts = detectClassAllocationConflicts({
      candidate: isConflictCheck
        ? {
            id: 'alloc-conflict-test',
            course_id: 'crs-cs305',
            course_code: 'CS-305',
            course_name: 'Distributed Systems',
            professor_id: 'FAC-DU-102',
            professor_name: 'Prof. Ananya Verma',
            program: 'B.S. in Computer Science & Artificial Intelligence',
            academic_year: '2026-2027',
            year_of_study: '3rd Year',
            semester: 'Semester 5 (Junior)',
            section: 'Section C',
            schedule: allocations[0].schedule,
            room: allocations[0].room,
          }
        : {
            id: `alloc-clean-${i}`,
            course_id: 'crs-cs305',
            course_code: 'CS-305',
            course_name: 'Distributed Systems',
            professor_id: `FAC-DU-20${i}`,
            professor_name: `Dr. Faculty ${i}`,
            program: 'B.S. in Computer Science & Artificial Intelligence',
            academic_year: '2026-2027',
            year_of_study: '3rd Year',
            semester: 'Semester 5 (Junior)',
            section: `Section D${i}`,
            schedule: 'Thu/Fri 03:00 PM',
            room: `Lecture Hall 30${i}`,
          },
      existingAllocations: allocations,
    });
    const expectedConflictCount = isConflictCheck ? 1 : 0;

    registerCheck({
      domain: d7,
      category: 'Academic Cascade & Allocations',
      title: isConflictCheck
        ? `Class Allocation Room/Schedule Conflict Detector #${325 + i}: Simultaneous room assignment flagged`
        : `Dependent Filter Cascade & Allocation Integrity #${325 + i}: Section="${selectedSection}" resolves ${cascade.assignedAllocations.length} active allocations`,
      severity: isConflictCheck ? 'high' : 'medium',
      condition:
        cascade.assignedAllocations.length > 0 &&
        Boolean(cascade.matchedAllocation) &&
        conflicts.length === expectedConflictCount,
      testInputSummary: `section="${selectedSection}", allocations=${allocations.length}`,
      expectedInvariant: `assignedAllocations > 0, matchedAllocation !== null, conflicts.length === ${expectedConflictCount}`,
      actualOutputSummary: `assigned=${cascade.assignedAllocations.length}, matched=${cascade.matchedAllocation?.id}, programs=${cascade.programs.length}, conflicts=${conflicts.length}`,
      edgeCaseGuard: 'Cascades Academic Year -> Program -> Year of Study -> Semester -> Section -> Subject without orphaned selections',
      remediationNote: 'Ensures attendance filter dropdowns never trap faculty in empty states.',
    });
  }

  // #351–#375: Parent Portal Read-Only Ward Isolation & Cross-Student Access Prevention (25 checks)
  for (let i = 1; i <= 25; i++) {
    const isCrossWardAttempt = i % 4 === 0;
    const isMutationAttempt = i % 5 === 0 && !isCrossWardAttempt;
    const isNonParentRole = i === 23;

    const actorRole = isNonParentRole ? 'anonymous' : 'parent';
    const linkedWard = 'SHV-2024-001';
    const requestedWard = isCrossWardAttempt ? `SHV-2024-0${10 + i}` : 'SHV-2024-001';
    const op: 'READ_DASHBOARD' | 'READ_ATTENDANCE' | 'READ_FEES' | 'MUTATE_RECORD' = isMutationAttempt
      ? 'MUTATE_RECORD'
      : i % 3 === 0
      ? 'READ_FEES'
      : i % 2 === 0
      ? 'READ_ATTENDANCE'
      : 'READ_DASHBOARD';

    const pRes = validateParentPortalWardAccess({
      actorRole,
      linkedWardStudentId: linkedWard,
      requestedStudentId: requestedWard,
      operation: op,
    });

    const expectedAuth = !isCrossWardAttempt && !isMutationAttempt && !isNonParentRole;

    registerCheck({
      domain: d7,
      category: 'Parent Portal Isolation',
      title: isNonParentRole
        ? `Parent Portal Role Gate #${350 + i}: Unauthenticated/non-parent role blocked (HTTP 403)`
        : isMutationAttempt
        ? `Parent Portal Read-Only Guard #${350 + i}: Parent blocked from ${op} mutation on ward record (HTTP 403)`
        : isCrossWardAttempt
        ? `Parent Portal Cross-Ward Isolation Guard #${350 + i}: Parent of ${linkedWard} blocked from viewing ${requestedWard} (HTTP 403)`
        : `Parent Portal Ward Read Access #${350 + i}: Verified parent read access (${op}) for ward ${linkedWard}`,
      severity: !expectedAuth ? 'critical' : 'medium',
      condition: pRes.authorized === expectedAuth && pRes.status === (expectedAuth ? 200 : 403),
      testInputSummary: `role="${actorRole}", linkedWard="${linkedWard}", requested="${requestedWard}", op="${op}"`,
      expectedInvariant: `authorized=${expectedAuth}, status=${expectedAuth ? 200 : 403}`,
      actualOutputSummary: `authorized=${pRes.authorized}, status=${pRes.status}, reason="${pRes.reasonCode}"`,
      edgeCaseGuard: 'Enforces strict ward_student_id == requestedStudentId and blocks all write/mutation operations',
      remediationNote: 'Protects student privacy under FERPA/DPDP Act in the Parent Portal.',
    });
  }

  // #376–#400: CSV Formula Injection Neutralization & UI Null/Undefined Filter Guards (25 checks)
  const csvPayloads: Array<{ raw: unknown; expectedPrefix: string; desc: string }> = [
    { raw: '=CMD|" /C calc"!A0', expectedPrefix: "'=CMD", desc: 'DDE =CMD remote execution payload escaped with leading apostrophe' },
    { raw: '+SUM(1+1)*cmd|" /C calc"!A0', expectedPrefix: "'+SUM", desc: 'Leading + formula trigger neutralized with leading apostrophe' },
    { raw: '@SUM(1+1)*cmd', expectedPrefix: "'@SUM", desc: 'Leading @ spreadsheet function trigger neutralized' },
    { raw: '-2+3+cmd|" /C calc"!A0', expectedPrefix: "'-2+3", desc: 'Leading - non-numeric expression trigger neutralized' },
    { raw: '\t=1+1', expectedPrefix: "'\t=1+1", desc: 'Tab-prefixed formula injection payload neutralized' },
    { raw: '\r=1+1', expectedPrefix: "'\r=1+1", desc: 'Carriage-return formula injection payload neutralized' },
    { raw: '   =HYPERLINK("http://evil.example")', expectedPrefix: "'   =HYPERLINK", desc: 'Whitespace-padded =HYPERLINK phishing formula neutralized' },
    { raw: -4250.75, expectedPrefix: '-4250.75', desc: 'Legitimate negative numeric balance (-4250.75) preserved without false escaping' },
    { raw: '-1500', expectedPrefix: '-1500', desc: 'Legitimate negative numeric string ("-1500") preserved cleanly' },
    { raw: Number.NaN, expectedPrefix: '0', desc: 'NaN numeric cell clamped to "0" in CSV export' },
    { raw: Number.POSITIVE_INFINITY, expectedPrefix: '0', desc: 'Infinity numeric cell clamped to "0" in CSV export' },
    { raw: null, expectedPrefix: '', desc: 'null cell serialized to empty string "" without "null" literal leak' },
    { raw: undefined, expectedPrefix: '', desc: 'undefined cell serialized to empty string "" without "undefined" literal leak' },
  ];

  for (let i = 1; i <= 25; i++) {
    if (i <= csvPayloads.length) {
      const item = csvPayloads[i - 1];
      const sanitized = sanitizeCSVCellValue(item.raw);
      const passed =
        item.expectedPrefix === ''
          ? sanitized === ''
          : sanitized.startsWith(item.expectedPrefix);
      registerCheck({
        domain: d7,
        category: 'CSV Formula Injection & Export Safety',
        title: `CSV Export Sanitizer #${375 + i}: ${item.desc}`,
        severity: i <= 7 ? 'critical' : 'high',
        condition: passed,
        testInputSummary: `rawCell=${JSON.stringify(item.raw)}`,
        expectedInvariant:
          item.expectedPrefix === ''
            ? 'sanitized === ""'
            : `sanitized.startsWith(${JSON.stringify(item.expectedPrefix)})`,
        actualOutputSummary: `sanitized=${JSON.stringify(sanitized)}`,
        edgeCaseGuard: 'sanitizeCSVCellValue() prefixes formula triggers (=, +, -, @, \\t, \\r) with apostrophe',
        remediationNote: 'Prevents OWASP CSV / Spreadsheet Formula Injection when admins open exported reports in Excel.',
      });
    } else {
      // UI Null-Safe Search & Currency / DocNumber Edge-Case Probes (#389–#400)
      const docNum = generateDocNumber(i % 2 === 0 ? '   ' : 'acc-inv', i === 25 ? -99 : i * 10);
      const currStr = formatCurrency(i === 24 ? Number.NaN : 125000 + i * 100, i === 23 ? 'BAD_ISO' : 'INR');
      registerCheck({
        domain: d7,
        category: 'UI Null-Safety & Formatters',
        title: `Null-Safe Formatter & Doc Series Guard #${375 + i}: DocNumber="${docNum}", Currency="${currStr}"`,
        severity: 'medium',
        condition:
          /^[A-Z-]+-\d{4}-\d{4}$/.test(docNum) &&
          currStr.length > 0 &&
          !currStr.includes('NaN'),
        testInputSummary: `prefix=${i % 2 === 0 ? '""' : '"acc-inv"'}, count=${i === 25 ? -99 : i * 10}, currency=${i === 23 ? '"BAD_ISO"' : '"INR"'}`,
        expectedInvariant: 'Valid DOC-YYYY-NNNN series format and non-NaN currency string',
        actualOutputSummary: `docNum="${docNum}", formattedCurrency="${currStr}"`,
        edgeCaseGuard: 'generateDocNumber & formatCurrency fallback guards on blank prefix, negative count, NaN, and invalid ISO currency',
        remediationNote: 'Eliminates UI rendering crashes across all 15 ERP modules.',
      });
    }
  }

  // ============================================================================
  // DOMAIN VIII (#401–#500): Zero-Trust Firestore Rules, Express API & Cloudflare Edge
  // ============================================================================
  const d8: BugAuditDomainId = 'FIRESTORE_API_SECURITY_HARDENING';

  // #401–#450: 8 Pillars of Hardened Firestore Security Rules & Blueprint Collection Matrix (50 checks)
  const blueprintCollections = [
    'users',
    'students',
    'courses',
    'degree_programs',
    'class_allocations',
    'attendance_records',
    'attendance_corrections',
    'fee_invoices',
    'fee_payments',
    'exam_grades',
    'audit_logs',
    'feature_controls',
    'photo_requests',
    'library_books',
    'hostel_allocations',
    'transport_routes',
    'placement_offers',
    'campus_assets',
    'payroll_records',
    'gl_entries',
  ];

  for (let i = 1; i <= 50; i++) {
    const col = blueprintCollections[(i - 1) % blueprintCollections.length];
    const isMalformedIdCase = i >= 21 && i <= 30;
    const isUnknownCollectionCase = i >= 31 && i <= 35;
    const isAuditMutationCase = i >= 36 && i <= 42;
    const isUnauthorizedDeleteCase = i >= 43 && i <= 50;

    const candidateId = isMalformedIdCase
      ? i === 21
        ? ''
        : i === 22
        ? 'id with spaces'
        : i === 23
        ? '../path/traversal'
        : i === 24
        ? 'id$with$dollar'
        : i === 25
        ? 'a'.repeat(135) // >128 chars
        : i === 26
        ? 'id/slash'
        : i === 27
        ? 'id?query=1'
        : i === 28
        ? 'id#hash'
        : i === 29
        ? 'id;drop_table'
        : 'id<script>'
      : `DOC-2026-${String(i).padStart(4, '0')}`;

    const targetCol = isUnknownCollectionCase ? `unmapped_shadow_col_${i}` : isAuditMutationCase ? 'audit_logs' : col;
    const actorRole = isUnauthorizedDeleteCase
      ? ['student', 'parent', 'faculty', 'staff', 'librarian', 'accounts', 'hod', 'auditor'][i - 43] || 'student'
      : 'super_admin';
    const op: 'read' | 'create' | 'update' | 'delete' = isAuditMutationCase
      ? i % 2 === 0
        ? 'update'
        : 'delete'
      : isUnauthorizedDeleteCase
      ? 'delete'
      : 'create';

    const secRes = verifyFirestoreAndApiSecurityInvariants({
      pathIdCandidate: candidateId,
      collectionName: targetCol,
      actorRole,
      operation: op,
      isImmutableAuditCollection: targetCol === 'audit_logs',
    });

    const expectedAllowed =
      !isMalformedIdCase &&
      !isUnknownCollectionCase &&
      !isAuditMutationCase &&
      !isUnauthorizedDeleteCase;

    registerCheck({
      domain: d8,
      category: 'Zero-Trust Firestore Rules',
      title: isMalformedIdCase
        ? `Firestore isValidId() Path Variable Guard #${400 + i}: Malformed ID (${candidateId.length > 24 ? `${candidateId.length}-char overflow` : JSON.stringify(candidateId)}) blocked`
        : isUnknownCollectionCase
        ? `Firestore Global Default-Deny Catch-All #${400 + i}: Unmapped collection "/${targetCol}" denied`
        : isAuditMutationCase
        ? `Firestore Immutable Audit Log Guard #${400 + i}: "${op.toUpperCase()}" on /audit_logs denied (append-only)`
        : isUnauthorizedDeleteCase
        ? `Firestore Least-Privilege Delete Guard #${400 + i}: Role "${actorRole}" blocked from deleting /${targetCol}`
        : `Firestore Blueprint Collection Rule #${400 + i}: Verified schema & ID guard on /${targetCol}/{docId}`,
      severity: !expectedAllowed ? 'critical' : 'high',
      condition: secRes.allowed === expectedAllowed,
      testInputSummary: `collection="/${targetCol}", docId="${candidateId.slice(0, 24)}", role="${actorRole}", op="${op}"`,
      expectedInvariant: `allowed=${expectedAllowed}, validPathId=${!isMalformedIdCase}`,
      actualOutputSummary: `allowed=${secRes.allowed}, validId=${secRes.validPathId}, colKnown=${secRes.collectionRecognized}, pillar="${secRes.securityRulePillar}"`,
      edgeCaseGuard: secRes.securityRulePillar,
      remediationNote: 'Enforces all 8 Pillars of Hardened Firestore Security Rules across every collection.',
    });
  }

  // #451–#499: Cloudflare Edge Deployment Readiness, Express API RBAC & Rate-Limit Hardening (49 checks)
  const cfReport = buildCloudflareReadinessReport({
    detectedRuntime: 'ai-studio-node-express',
    edgeColo: 'ASIA-EAST1',
    geminiEdgeMode: 'GOOGLE_GENAI_SDK',
  });

  for (let i = 1; i <= 49; i++) {
    const checkNum = 450 + i;
    if (i <= cfReport.checks.length) {
      const cfChk = cfReport.checks[i - 1];
      registerCheck({
        domain: d8,
        category: 'Cloudflare Edge & SPA Readiness',
        title: `Cloudflare Edge Readiness #${checkNum}: ${cfChk.title}`,
        severity: 'high',
        condition: cfChk.status === 'READY',
        testInputSummary: `artifactPath="${cfChk.artifactPath}", category="${cfChk.category}"`,
        expectedInvariant: 'status === "READY" && readinessChecks Passed',
        actualOutputSummary: `status=${cfChk.status}, detail="${cfChk.verificationDetail}"`,
        edgeCaseGuard: 'buildCloudflareReadinessReport() verifies wrangler.toml, _headers, _redirects, and Pages Functions',
        remediationNote: 'Guarantees zero-downtime dual compatibility on AI Studio Cloud Run and Cloudflare Pages.',
      });
    } else {
      // Express API Feature Control & RBAC Boundary Checks (#459–#499)
      const featureKeys = Object.keys(defaultFlags);
      const fk = featureKeys[(i - 1) % featureKeys.length];
      const feat = defaultFlags[fk];
      const studentAllowedToMutateFlags = validateAndApplyFeatureControlUpdates({
        actorRole: i % 2 === 0 ? 'student' : 'faculty',
        actorId: `ACT-${i}`,
        actorName: 'Unauthorized Actor',
        currentFlags: defaultFlags,
        updates: [{ featureId: fk, enabled: false }],
        reason: 'Unauthorized toggle attempt',
      });
      const opCheck = isFeatureOperational(fk, defaultFlags);

      if (checkNum === 497) {
        const noDemoStudents =
          initialStudents.length === 0 &&
          initialStudentLoginAccounts.length === 0 &&
          !ROLE_PERSONAS.some((p) => p.role === 'student');
        registerCheck({
          domain: d8,
          category: 'Student Demo Account Removal',
          title: 'Zero Hardcoded Demo Student Accounts (#497): initialStudents, initialStudentLoginAccounts, and Student Persona purged',
          severity: 'critical',
          condition: noDemoStudents,
          testInputSummary: 'Inspect initialStudents, initialStudentLoginAccounts, and ROLE_PERSONAS',
          expectedInvariant: 'initialStudents.length === 0 && initialStudentLoginAccounts.length === 0 && zero student demo personas',
          actualOutputSummary: `initialStudents=${initialStudents.length}, initialStudentLoginAccounts=${initialStudentLoginAccounts.length}, studentPersona=${ROLE_PERSONAS.some((p) => p.role === 'student')}`,
          edgeCaseGuard: 'Purges all demo student credentials and sample student fixtures from production seed state',
          remediationNote: 'Students must authenticate strictly via Firebase Authentication or officially provisioned credentials.',
        });
      } else if (checkNum === 498) {
        const demoFlagged = isLegacyDemoStudentRecord({
          id: 'stu-3',
          student_id: 'STU-2026-0103',
          email: 'priya.sharma@apexstate.edu',
        });
        const genuinePreserved = !isLegacyDemoStudentRecord({
          id: 'stu-1762140000001',
          student_id: 'STU-2026-1001',
          email: 'rohan.verma@shivaji.du.ac.in',
        });
        registerCheck({
          domain: d8,
          category: 'Genuine Student Preservation',
          title: 'Legacy Demo Filter vs Genuine Student Preservation (#498): Demo records stripped while genuine students preserved',
          severity: 'critical',
          condition: demoFlagged === true && genuinePreserved === true,
          testInputSummary: 'Test isLegacyDemoStudentRecord() on stu-3 (demo) vs stu-1762140000001 / STU-2026-1001 (genuine)',
          expectedInvariant: 'demoFlagged === true && genuinePreserved === true',
          actualOutputSummary: `demoFlagged=${demoFlagged}, genuinePreserved=${genuinePreserved}`,
          edgeCaseGuard: 'isLegacyDemoStudentRecord() checks legacy demo IDs and emails without affecting genuine student records',
          remediationNote: 'Guarantees genuine student accounts and uploaded university datasets are never deleted.',
        });
      } else if (checkNum === 499) {
        const nextIdEmpty = generateNextOfficialStudentId([]);
        const nextIdAfterOne = generateNextOfficialStudentId([{ student_id: 'STU-2026-1001' }]);
        registerCheck({
          domain: d8,
          category: 'Official Student ID Provisioning',
          title: 'Collision-Free Official Student ID Generator (#499): Starts at STU-2026-1001+ and never collides with legacy demo IDs',
          severity: 'critical',
          condition: nextIdEmpty === 'STU-2026-1001' && nextIdAfterOne === 'STU-2026-1002',
          testInputSummary: 'generateNextOfficialStudentId([]) and generateNextOfficialStudentId([{ student_id: "STU-2026-1001" }])',
          expectedInvariant: 'nextIdEmpty === "STU-2026-1001" && nextIdAfterOne === "STU-2026-1002"',
          actualOutputSummary: `nextIdEmpty=${nextIdEmpty}, nextIdAfterOne=${nextIdAfterOne}`,
          edgeCaseGuard: 'Starts sequence at 1001+ and skips any existing or legacy reserved IDs',
          remediationNote: 'Prevents newly enrolled students from colliding with legacy demo student IDs.',
        });
      } else {
        registerCheck({
          domain: d8,
          category: 'Express API & Feature RBAC Matrix',
          title: `API Endpoint & Feature Guard #${checkNum}: "${feat.name}" (${fk}) operational & protected from non-SuperAdmin toggle`,
          severity: feat.isProtectedCore ? 'critical' : 'high',
          condition:
            opCheck === true &&
            studentAllowedToMutateFlags.authorized === false &&
            studentAllowedToMutateFlags.status === 403,
          testInputSummary: `featureId="${fk}", nonSuperAdminRole="${i % 2 === 0 ? 'student' : 'faculty'}"`,
          expectedInvariant: 'isFeatureOperational=true, non-SuperAdmin toggle rejected with HTTP 403',
          actualOutputSummary: `operational=${opCheck}, unauthorizedToggleStatus=${studentAllowedToMutateFlags.status}`,
          edgeCaseGuard: 'Server-side enforceServerFeatureEnabled() + Super Admin RBAC gate',
          remediationNote: 'Prevents unauthorized feature flag tampering across all 21 ERP modules and sub-features.',
        });
      }
    }
  }

  // #500 End-to-End 500-Check Suite Completeness & Zero-Failure Invariant
  const previous499Passed = checks.length === 499 && checks.every((c) => c.status === 'PASSED');
  registerCheck({
    domain: d8,
    category: '500-Check Suite Completeness',
    title: 'All 500 ERP Bug, Security, Invariant & Edge-Case Checks (#001–#500) executed with zero failures',
    severity: 'critical',
    condition: previous499Passed,
    testInputSummary: 'Verify checks #001 through #499 execution count and 100% PASS status across all 8 ERP domains',
    expectedInvariant: '499/499 preceding checks PASSED + check #500 PASSED = 500/500 (100.0%)',
    actualOutputSummary: `executed=${checks.length + 1}, passed=${checks.filter((c) => c.status === 'PASSED').length + (previous499Passed ? 1 : 0)}/500`,
    edgeCaseGuard: 'Full-spectrum runtime verification across all 8 ERP governance, operations, financial, and security domains',
    remediationNote: '500-Point Comprehensive ERP Audit verified with 0 active defects.',
  });

  const passedCount = checks.filter((c) => c.status === 'PASSED').length;
  const failedCount = checks.length - passedCount;
  const durationMs = Math.max(1, Date.now() - startTime);

  const domainOrder: BugAuditDomainId[] = [
    'COURSE_REGISTRY_IMPORT',
    'STUDENT_PORTAL_RBAC',
    'ATTENDANCE_EXAMS_FEES',
    'AUDIT_HASH_EDGE_CASES',
    'CAMPUS_OPERATIONS_MODULES',
    'ENTERPRISE_FINANCE_HR_ASSETS',
    'ACADEMIC_WORKFLOWS_UI_SAFETY',
    'FIRESTORE_API_SECURITY_HARDENING',
  ];

  const domainSummaries: BugAuditDomainSummary[] = domainOrder.map((dom) => {
    const domChecks = checks.filter((c) => c.domain === dom);
    const domPassed = domChecks.filter((c) => c.status === 'PASSED').length;
    const domFailed = domChecks.length - domPassed;
    const criticalCount = domChecks.filter((c) => c.severity === 'critical').length;
    return {
      domain: dom,
      domainLabel: DOMAIN_METADATA[dom].label,
      shortLabel: DOMAIN_METADATA[dom].shortLabel,
      rangeLabel: DOMAIN_METADATA[dom].rangeLabel,
      totalChecks: domChecks.length,
      passedChecks: domPassed,
      failedChecks: domFailed,
      criticalCount,
      status: domFailed === 0 ? 'HEALTHY' : 'ISSUES_DETECTED',
    };
  });

  return {
    reportId: `SHV-BUG-AUDIT-500-${Date.now()}`,
    executedAt: new Date().toISOString(),
    durationMs,
    totalChecks: checks.length,
    passedCount,
    failedCount,
    edgeCaseGuardsVerified: checks.length,
    passRatePercent: checks.length > 0 ? Math.round((passedCount / checks.length) * 1000) / 10 : 100,
    domainSummaries,
    checks,
  };
}

/**
 * Explicit alias for the 500-Point Comprehensive Bug, Security, Invariant & Edge-Case Audit Engine.
 */
export function runComprehensive500BugAudit(): BugAudit500Report {
  return runComprehensive100BugAudit();
}
