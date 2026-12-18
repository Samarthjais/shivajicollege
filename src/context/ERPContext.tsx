/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useMemo } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  AppearanceMode,
  ModuleThemeConfig,
  ModuleThemeId,
  MODULE_THEMES,
  resolveModuleThemeId,
  applyThemeTokensToDOM,
} from '../config/moduleThemes';
import {
  auth,
  db,
  doc,
  setDoc,
  getDoc,
  collection,
  onSnapshot,
  signInWithGooglePopup,
  signInWithFirebaseEmail,
  registerOrSignInStudentFirebase,
  updateCurrentStudentFirebasePassword,
  sendFirebasePasswordReset,
  signOutFirebase,
  writeAuditLogToFirestore,
  persistEntityMutationToFirestore,
  writeFeatureConfigToFirestore,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  University,
  Student,
  Course,
  DegreeProgram,
  StudentApplicant,
  FacultyMember,
  CampusAsset,
  FeeInvoice,
  Account,
  GeneralLedgerEntry,
  ERPWorkspace,
  AdmissionStatus,
  AttendanceRecord,
  AttendanceStatus,
  AdminOfficer,
  UserRole,
  ExamGrade,
  PaymentMethod,
  FeePaymentReceipt,
  AcademicDeadline,
  PrincipalCircular,
  StaffWorkTask,
  LibraryBook,
  BookLoan,
  HostelRoom,
  TransportRoute,
  PlacementDrive,
  LeaveRequest,
  PayrollRecord,
  AuditActionType,
  AuditFieldDiff,
  AuditLogEntry,
  StudentLoginAccount,
  StudentImportJob,
  StudentImportRowData,
  StudentAssignment,
  StudentManagementSubView,
  BulkEditSubView,
  ProvisioningStatus,
  StudentLoginStatus,
  NotificationCategory,
  NotificationTemplate,
  NotificationRecipientDelivery,
  NotificationCampaign,
  BulkStudentFieldDiff,
  BulkStudentStudentChangeRecord,
  BulkStudentEditJob,
  ClassAllocation,
  AttendanceCorrectionRequest,
  PhotoApprovalRequest,
} from '../types/erp';
import {
  initialUniversity,
  initialStudents,
  LEGACY_DEMO_STUDENT_IDS,
  isLegacyDemoStudentRecord,
  generateNextOfficialStudentId,
  initialCourses,
  initialDegreePrograms,
  initialApplicants,
  initialFaculty,
  initialCampusAssets,
  initialFeeInvoices,
  initialAccounts,
  initialLedgerEntries,
  initialAttendanceRecords,
  initialAdminOfficers,
  initialExamGrades,
  initialPaymentReceipts,
  initialAcademicDeadlines,
  initialPrincipalCirculars,
  initialStaffWorkTasks,
} from '../data/seedData';
import {
  initialLibraryBooks,
  initialBookLoans,
  initialHostelRooms,
  initialTransportRoutes,
  initialPlacementDrives,
  initialLeaveRequests,
  initialPayrollRecords,
  initialAuditLogs,
  initialStudentLoginAccounts,
  LEGACY_DEMO_STUDENT_ACCOUNT_IDS,
  initialStudentImportJobs,
  initialStudentAssignments,
  initialNotificationTemplates,
  initialNotificationCampaigns,
  initialBulkStudentEditJobs,
} from '../data/extendedSeedData';
import {
  generateDocNumber,
  calculateDocumentTotals,
  calculateAttendanceRate,
  calculateGradeAndPoints,
} from '../utils/erpCalculations';
import {
  buildSignedAuditLogEntry,
  computeRecordFieldDiffs,
} from '../utils/auditLogger';
import {
  getCollegeDateIST,
  enrichAuthoritativeStudentRecord,
  normalizeClassAllocation,
  doesStudentMatchAttendanceAllocation,
  filterStudentsForAttendanceAllocation,
  validateStudentSelfProfileUpdate,
  validateProfessorAttendanceSubmission,
  calculateVerifiedStudentAttendance,
  validateAttendanceCorrectionRequest,
  validateAttendanceCorrectionReview,
  validateStudentPhotoSubmission,
  validatePhotoApprovalReview,
  validateStudentFeePaymentSubmission,
  validateFinanceFeeVerification,
  validateExamMarksSubmission,
  validateExamResultPublication,
  calculateVerifiedTranscriptMetrics,
  detectClassAllocationConflicts,
  autoEnrollCohortStudentsForAllocation,
  toggleStudentSubjectEnrolmentCategory,
} from '../services/studentPortalGovernance';
import {
  canActorEditCentralCourses,
  enrichCentralCourseRecord,
  enrichCentralProgramRecord,
  linkStudentToCentralCourseRegistry,
  validateCourseUpdateRequest,
  validateCourseDeletionGuard,
  propagateCentralCourseUpdateAcrossERP,
  propagateCentralProgramUpdateAcrossERP,
  synchronizeCentralCoursesAndAllocations,
} from '../services/courseRegistryService';
import {
  FeatureControlItem,
  FeatureControlAuditEntry,
  FeatureConfigurationSnapshot,
  FeatureCategoryName,
  FeatureRoleGroup,
  ModuleRuntimeDiagnosticReport,
  FRIENDLY_FEATURE_UNAVAILABLE_MESSAGE,
  buildDefaultFeatureFlagsMap,
  normalizeFeatureFlagsMap,
  isFeatureOperational,
  isFeatureVisibleForRole,
  canRoleExecuteFeatureAction,
  validateAndApplyFeatureControlUpdates,
  runExhaustiveModuleDiagnostics,
} from '../services/featureControlRegistry';

export interface ERPNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type: 'info' | 'success' | 'warning' | 'alert';
  category?: 'deadline' | 'fee' | 'circular' | 'attendance' | 'system';
  priority?: 'critical' | 'high' | 'normal';
  due_date?: string;
  days_remaining?: number;
  amount?: number;
  student_id?: string;
  reference_code?: string;
  action_label?: string;
  action_workspace?: ERPWorkspace;
  action_doc_type?: string | null;
  action_doc_id?: string | null;
  is_auto_generated?: boolean;
}

interface ERPContextType {
  university: University;
  students: Student[];
  loginStudentOptions: Pick<Student, 'id' | 'student_id' | 'name' | 'program' | 'semester' | 'photo_url'>[];
  courses: Course[];
  programs: DegreeProgram[];
  applicants: StudentApplicant[];
  faculty: FacultyMember[];
  campusAssets: CampusAsset[];
  feeInvoices: FeeInvoice[];
  accounts: Account[];
  ledgerEntries: GeneralLedgerEntry[];
  attendanceRecords: AttendanceRecord[];
  adminOfficers: AdminOfficer[];
  examGrades: ExamGrade[];
  paymentReceipts: FeePaymentReceipt[];
  academicDeadlines: AcademicDeadline[];
  principalCirculars: PrincipalCircular[];
  staffWorkTasks: StaffWorkTask[];
  libraryBooks: LibraryBook[];
  bookLoans: BookLoan[];
  hostelRooms: HostelRoom[];
  transportRoutes: TransportRoute[];
  placementDrives: PlacementDrive[];
  leaveRequests: LeaveRequest[];
  payrollRecords: PayrollRecord[];
  auditLogs: AuditLogEntry[];
  studentLoginAccounts: StudentLoginAccount[];
  studentImportJobs: StudentImportJob[];
  studentAssignments: StudentAssignment[];
  notificationTemplates: NotificationTemplate[];
  notificationCampaigns: NotificationCampaign[];
  bulkStudentEditJobs: BulkStudentEditJob[];
  classAllocations: ClassAllocation[];
  attendanceCorrections: AttendanceCorrectionRequest[];
  photoApprovals: PhotoApprovalRequest[];
  serverDateIST: string;
  notifications: ERPNotification[];

  // Theme, Dynamic Module Accent & AI Assistant Drawer
  appearanceMode: AppearanceMode;
  setAppearanceMode: (mode: AppearanceMode) => void;
  themeMode: 'light' | 'dark';
  toggleThemeMode: () => void;
  activeModuleSubTab: string | null;
  setActiveModuleSubTab: (subTab: string | null) => void;
  activeModuleTheme: ModuleThemeConfig;
  navigateToModuleSubTab: (workspace: ERPWorkspace, subTab?: string | null) => void;
  isAIAssistantOpen: boolean;
  setIsAIAssistantOpen: (open: boolean) => void;
  firebaseConnected: boolean;
  firebaseUserEmail: string | null;
  loginWithGoogle: (portalContext?: 'student' | 'staff' | 'parent') => Promise<void>;

  // Role-Based Access Control (12 Roles)
  isAuthenticated: boolean;
  setIsAuthenticated: (auth: boolean) => void;
  logout: () => void;
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  activeStudentId: string;
  setActiveStudentId: (id: string) => void;
  currentStudent: Student | undefined;
  isLoginPortalOpen: boolean;
  setIsLoginPortalOpen: (open: boolean) => void;
  activeStaffProfile: { name: string; staffId: string; designation: string; department?: string };
  activeOrganizationId: string;
  loginAsStaff: (
    role: UserRole,
    name: string,
    staffId: string,
    designation: string,
    department?: string
  ) => void;
  loginAsStudent: (studentId: string) => void;
  loginAsParent: (wardStudentId: string, parentName?: string) => void;

  // Permissions & Ownership Checks
  canEditOverall: boolean;
  canEditCourses: boolean;
  canManageStudentsAdmin: boolean;
  canBulkEditStudents: boolean;
  canSendTargetedNotifications: boolean;
  canEditAccounts: boolean;
  canGrade: boolean;
  canMarkAttendance: boolean;
  canApproveStudentPhoto: boolean;
  isReadOnlyRole: boolean;
  canEditStudentProfile: (targetStudentId: string) => boolean;
  canModifyStaffWork: (
    recordOrOwnerId?: { owner_id?: string; assigned_staff_id?: string; department?: string } | string,
    assignedStaffId?: string
  ) => boolean;

  activeWorkspace: ERPWorkspace;
  setActiveWorkspace: (ws: ERPWorkspace) => void;
  studentManagementSubView: StudentManagementSubView;
  setStudentManagementSubView: (view: StudentManagementSubView) => void;
  bulkEditSubView: BulkEditSubView;
  setBulkEditSubView: (view: BulkEditSubView) => void;
  activeDocType: string | null;
  setActiveDocType: (doctype: string | null) => void;
  activeDocId: string | null;
  setActiveDocId: (id: string | null) => void;

  isAwesomebarOpen: boolean;
  setIsAwesomebarOpen: (open: boolean) => void;
  isMobileSidebarOpen: boolean;
  setIsMobileSidebarOpen: (open: boolean) => void;

  printPreviewDoc: { type: string; data: any } | null;
  setPrintPreviewDoc: (doc: { type: string; data: any } | null) => void;

  // Student Actions & Bulk Import / Account Provisioning
  createStudent: (student: Omit<Student, 'id' | 'outstanding_fees'>) => Student;
  updateStudent: (id: string, partial: Partial<Student>) => void;
  updateStudentPhoto: (studentId: string, photoUrl: string) => void;
  updateStudentProfile: (studentId: string, updates: Partial<Student>) => void;
  provisionSingleStudent: (params: {
    student_id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    date_of_birth?: string;
    gender?: string;
    department: string;
    course: string;
    semester: string;
    academic_year?: string;
    admission_date?: string;
    guardian_name?: string;
    guardian_phone?: string;
    address?: string;
    enrollment_status?: string;
    activation_method: 'email_reset_link' | 'one_time_token' | 'temp_credential_handoff';
    initial_password?: string;
  }) => Promise<{ student: Student; account: StudentLoginAccount; ephemeralToken?: string; activationLink?: string } | null>;
  executeBulkStudentImport: (params: {
    file_name: string;
    file_type: 'CSV' | 'XLSX';
    mode: 'create_only' | 'update_existing' | 'dry_run';
    activation_delivery: 'email_reset_link' | 'one_time_token' | 'temp_credential_handoff';
    rows: StudentImportRowData[];
    invalid_rows_report: {
      row_number: number;
      student_id: string;
      email: string;
      status: string;
      errors: string;
    }[];
    duplicate_count: number;
  }) => Promise<{
    job: StudentImportJob;
    ephemeralHandoffTokens: { student_id: string; student_name: string; email: string; one_time_token: string }[];
  } | null>;
  retryFailedImportProvisioning: (studentId: string) => Promise<boolean>;
  manageStudentLoginAccount: (
    studentId: string,
    action:
      | 'send_activation'
      | 'reset_to_pending_activation'
      | 'trigger_password_reset'
      | 'generate_one_time_token'
      | 'toggle_suspend'
      | 'unlock_account'
      | 'retry_provisioning'
  ) => Promise<{ success: boolean; message: string; ephemeralToken?: string; activationLink?: string }>;
  activateStudentAccountFirstLogin: (identifier: string) => boolean;
  authenticateStudentWithBackend: (params: {
    identifier: string;
    password?: string;
    otpGrantToken?: string;
    otpCode?: string;
  }) => Promise<{
    success: boolean;
    error?: string;
    errorCode?: string;
    remainingAttempts?: number;
    retryAfterSeconds?: number;
    student?: Student;
  }>;
  requestStudentOtpFromBackend: (params: {
    identifier: string;
    contactIdentifier?: string;
    channel: 'email' | 'sms';
    purpose: 'activation' | 'login_otp' | 'password_reset';
  }) => Promise<{
    success: boolean;
    error?: string;
    errorCode?: string;
    retryAfterSeconds?: number;
    challengeId?: string;
    studentId?: string;
    maskedDestination?: string;
    expiresInSeconds?: number;
    resendCooldownSeconds?: number;
    providerStatus?: {
      providerConfigured: boolean;
      providerName: string;
      missingEnvVars: string[];
      setupNotice: string;
    };
    dispatchPreview?: {
      otpCode: string;
      activationCode?: string;
      activationLink?: string;
      expiresAtIso: string;
    };
  }>;
  verifyStudentOtpWithBackend: (params: {
    identifier: string;
    otpOrCode: string;
    purpose: 'activation' | 'login_otp' | 'password_reset';
  }) => Promise<{
    success: boolean;
    error?: string;
    errorCode?: string;
    remainingAttempts?: number;
    verificationGrantToken?: string;
    studentId?: string;
  }>;
  completeStudentAccountActivationWithBackend: (params: {
    identifier: string;
    contactIdentifier?: string;
    verificationGrantToken?: string;
    otpOrActivationCode?: string;
    newPassword: string;
  }) => Promise<{
    success: boolean;
    error?: string;
    errorCode?: string;
    student?: Student;
  }>;
  resetStudentPasswordWithBackend: (params: {
    identifier: string;
    contactIdentifier?: string;
    verificationGrantToken?: string;
    otpCode?: string;
    newPassword: string;
  }) => Promise<{
    success: boolean;
    error?: string;
    errorCode?: string;
  }>;
  changeOwnStudentPassword: (params: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<{
    success: boolean;
    error?: string;
  }>;
  submitStudentAssignment: (assignmentId: string) => void;

  // Bulk Student Data Editing & Correction Actions
  executeBulkStudentEdit: (params: {
    source_mode: BulkStudentEditJob['source_mode'];
    operation_mode: 'update_existing' | 'import_new';
    file_name?: string;
    reason: string;
    updates: {
      student_doc_id: string;
      diffs: BulkStudentFieldDiff[];
      previous_updated_at?: string;
    }[];
    new_students?: StudentImportRowData[];
    unchanged_records?: {
      student_doc_id: string;
      student_id: string;
      student_name: string;
      email: string;
      department: string;
      course: string;
      semester: string;
    }[];
    skipped_records?: {
      student_id: string;
      student_name: string;
      email: string;
      department?: string;
      course?: string;
      semester?: string;
      reason: string;
    }[];
    failed_records?: {
      student_id: string;
      student_name: string;
      email: string;
      error: string;
    }[];
  }) => Promise<BulkStudentEditJob | null>;
  rollbackBulkStudentEditJob: (jobId: string) => Promise<{ restoredCount: number; skippedConflictsCount: number }>;
  changeStudentProtectedIdentifier: (params: {
    student_doc_id: string;
    new_student_id?: string;
    new_email?: string;
    reason: string;
  }) => Promise<{ success: boolean; message: string }>;

  // Targeted Notification & Email Dispatch Actions
  sendTargetedNotificationCampaign: (params: {
    title: string;
    message: string;
    category: NotificationCategory;
    priority: 'critical' | 'high' | 'normal';
    channels: ('in_app' | 'email')[];
    target_audience: 'students' | 'faculty' | 'both';
    target_departments: string[];
    target_academic_years: string[];
    target_semesters: string[];
    individual_recipient_ids?: string[];
    action_workspace?: ERPWorkspace;
    action_label?: string;
  }) => Promise<NotificationCampaign | null>;
  acknowledgeNotificationCampaign: (campaignId: string) => void;
  saveNotificationTemplate: (template: Omit<NotificationTemplate, 'id'>) => NotificationTemplate;

  // Attendance Actions, 7-Level Class Allocation Governance & Principal-Approved Backdated Correction Workflow
  markAttendance: (record: Omit<AttendanceRecord, 'id' | 'timestamp'>, allocation?: ClassAllocation) => void;
  bulkMarkAttendance: (
    date: string,
    courseId: string,
    courseName: string,
    status: AttendanceStatus,
    allocation?: ClassAllocation,
    scopedStudentsOverride?: Student[]
  ) => void;
  upsertClassAllocation: (
    allocation: Partial<ClassAllocation> & {
      course_id: string;
      professor_id: string;
      program: string;
      semester: string;
    },
    options?: {
      autoEnrollCohort?: boolean;
      ignoreConflicts?: boolean;
    }
  ) => Promise<ClassAllocation | null>;
  toggleClassAllocationActive: (allocationId: string) => Promise<ClassAllocation | null>;
  deleteClassAllocation: (allocationId: string) => Promise<boolean>;
  updateStudentSubjectCategory: (
    studentId: string,
    courseId: string,
    newCategory: 'Core' | 'Elective',
    context?: {
      course_code?: string;
      course_name?: string;
      academic_year?: string;
      year_of_study?: string;
      semester?: string;
      section?: string;
    }
  ) => Promise<boolean>;
  lockAttendanceSession: (courseId: string, classDate: string) => void;
  requestAttendanceCorrection: (params: {
    student_id: string;
    student_name: string;
    course_id: string;
    course_code: string;
    course_name: string;
    class_date: string;
    old_status: AttendanceStatus;
    new_status: AttendanceStatus;
    reason: string;
  }) => Promise<AttendanceCorrectionRequest | null>;
  reviewAttendanceCorrection: (
    correctionId: string,
    decision: 'Approved' | 'Rejected',
    remarks?: string
  ) => Promise<boolean>;

  // Student Profile Photo Approval Workflow
  submitStudentPhotoForApproval: (params: {
    student_id: string;
    photo_url: string;
    mime_type: 'image/jpeg' | 'image/png' | 'image/webp';
    file_size_bytes: number;
  }) => Promise<PhotoApprovalRequest | null>;
  reviewStudentPhotoApproval: (
    requestId: string,
    decision: 'Approved' | 'Rejected',
    rejectionReason?: string
  ) => Promise<boolean>;

  // Course & Academic Actions (Centralized Course Management & SSOT Synchronization)
  createCourse: (course: Omit<Course, 'id'>) => Course;
  updateCourse: (id: string, partial: Partial<Course>) => boolean;
  deleteOrArchiveCourse: (id: string) => { success: boolean; archivedInstead?: boolean; message: string };
  createDegreeProgram: (program: Omit<DegreeProgram, 'id'>) => DegreeProgram;
  updateDegreeProgram: (id: string, partial: Partial<DegreeProgram>) => boolean;
  deleteOrArchiveDegreeProgram: (id: string) => { success: boolean; archivedInstead?: boolean; message: string };
  enrollStudentInCourse: (courseId: string) => void;

  // Grading & Examinations Actions
  recordExamGrade: (grade: Omit<ExamGrade, 'id' | 'evaluation_date'>) => ExamGrade;
  bulkUpdateGrades: (grades: ExamGrade[]) => void;
  publishExamResults: (courseIdOrSemester?: string, semester?: string) => void;

  // Staff Assigned Work Task Actions
  createStaffWorkTask: (task: Omit<StaffWorkTask, 'id' | 'updated_at' | 'last_updated'>) => StaffWorkTask | null;
  updateStaffWorkTask: (taskId: string, updates: Partial<StaffWorkTask>) => boolean;
  deleteStaffWorkTask: (taskId: string) => boolean;

  // Admissions Actions
  createApplicant: (applicant: Omit<StudentApplicant, 'id' | 'application_date'>) => StudentApplicant;
  updateApplicantStatus: (id: string, status: AdmissionStatus) => void;
  admitApplicantToStudent: (applicantId: string) => void;

  // Faculty & Administration Actions
  createFacultyMember: (member: Omit<FacultyMember, 'id'>) => FacultyMember;
  createAdminOfficer: (officer: Omit<AdminOfficer, 'id'>) => AdminOfficer;
  updateAdminOfficer: (id: string, updates: Partial<AdminOfficer>) => void;

  // Campus Asset Actions
  createCampusAsset: (asset: Omit<CampusAsset, 'id'>) => CampusAsset;
  updateCampusAssetStatus: (id: string, status: CampusAsset['status']) => void;

  // Tuition Fee Actions & Verified Payment Workflow
  createFeeInvoice: (invoiceData: Partial<FeeInvoice>, autoSubmit?: boolean) => FeeInvoice;
  updateFeeInvoice: (id: string, partial: Partial<FeeInvoice>) => void;
  submitFeeInvoice: (id: string) => void;
  markFeeInvoicePaid: (id: string) => void;
  cancelFeeInvoice: (id: string) => void;
  payCollegeFee: (
    invoiceId: string,
    paymentMethod: PaymentMethod,
    payerDetails?: { identifier?: string; bankReference?: string; proofUrl?: string }
  ) => FeePaymentReceipt;
  submitStudentFeePayment: (params: {
    invoice_id: string;
    payment_method: PaymentMethod;
    transaction_reference: string;
    payer_identifier: string;
    proof_url?: string;
  }) => Promise<FeeInvoice | null>;
  verifyStudentFeePayment: (params: {
    invoice_id: string;
    decision: 'Verified / Paid' | 'Rejected' | 'Refund Pending' | 'Refunded';
    remarks?: string;
  }) => Promise<{ invoice: FeeInvoice; receipt?: FeePaymentReceipt } | null>;

  // Library, Hostel, Transport, Placement, HR/Payroll & Audit Actions
  issueLibraryBook: (bookId: string, borrowerId: string, borrowerName: string) => void;
  returnLibraryBook: (loanId: string) => void;
  allocateHostelRoom: (roomId: string, studentId: string) => void;
  enrollTransportRoute: (routeId: string, passengerId: string, passengerName: string, role: string) => void;
  applyToPlacementDrive: (driveId: string, studentId: string) => void;
  updatePlacementStatus: (driveId: string, studentId: string, status: 'Shortlisted' | 'Selected' | 'Rejected') => void;
  submitLeaveRequest: (data: Omit<LeaveRequest, 'id' | 'leave_code' | 'status'>) => void;
  updateLeaveStatus: (leaveId: string, status: 'Approved' | 'Rejected') => void;
  disbursePayroll: (payrollId: string) => void;
  logAuditAction: (
    action: string,
    module: string,
    targetId: string,
    details: string,
    severity?: 'info' | 'warning' | 'critical',
    extra?: { reason?: string; old_value?: string; new_value?: string }
  ) => void;

  // Academic Deadlines & Principal Circulars
  createAcademicDeadline: (deadline: Omit<AcademicDeadline, 'id'>) => AcademicDeadline;
  deleteAcademicDeadline: (id: string) => void;
  broadcastCircular: (params: {
    title: string;
    message: string;
    due_date?: string;
    priority: 'critical' | 'high' | 'normal';
    department?: string;
    target_roles?: UserRole[];
    action_workspace?: ERPWorkspace;
  }) => void;
  createPrincipalCircular: (
    data: Omit<PrincipalCircular, 'id' | 'acknowledged_by' | 'published_date'>
  ) => PrincipalCircular;
  acknowledgePrincipalCircular: (circularId: string) => void;
  deletePrincipalCircular: (circularId: string) => void;

  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;
  clearAllNotifications: () => void;
  resetAllData: () => void;
  updateUniversity: (updates: Partial<University>) => Promise<{ ok: boolean; error?: string }>;
  exportInstitutionalBackup: () => string;
  restoreInstitutionalBackup: (jsonPayload: string) => Promise<{ ok: boolean; message: string }>;
  networkStatus: { isOffline: boolean; lastNetworkError: string | null };
  clearNetworkError: () => void;

  // Computed Campus KPIs
  kpis: {
    totalStudentsEnrolled: number;
    totalTuitionBilled: number;
    outstandingTuitionDues: number;
    totalFacultyCount: number;
    totalAssetsValuation: number;
    openApplicationsCount: number;
    coursesCount: number;
    campusAttendanceRate: number;
  };

  // Super Admin Feature Control Center & Module Diagnostics
  featureFlags: Record<string, FeatureControlItem>;
  featureSnapshots: FeatureConfigurationSnapshot[];
  featureAuditLogs: FeatureControlAuditEntry[];
  moduleDiagnostics: ModuleRuntimeDiagnosticReport[];
  configLoadFailed: boolean;
  setSimulateConfigLoadFailure: (simulate: boolean) => Promise<void>;
  isFeatureEnabled: (featureId: string) => boolean;
  isFeatureVisible: (featureId: string, roleOverride?: UserRole | FeatureRoleGroup) => boolean;
  canExecuteFeature: (featureId: string, roleOverride?: UserRole) => { allowed: boolean; code: 200 | 403 | 503; message: string };
  updateFeatureControls: (params: {
    updates: Array<{
      featureId: string;
      enabled?: boolean;
      visible?: boolean;
      roleVisibility?: Partial<Record<FeatureRoleGroup, boolean>>;
      maintenanceUntil?: string | null;
    }>;
    reason?: string;
    createSnapshotLabel?: string;
  }) => Promise<{ success: boolean; message: string }>;
  resetModuleFeatures: (category: FeatureCategoryName | 'ALL', reason?: string) => Promise<{ success: boolean; message: string }>;
  restoreFeatureSnapshot: (snapshotId: string, reason?: string) => Promise<{ success: boolean; message: string }>;
}

const STORAGE_PREFIX = 'erpnext_campus_';

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const val = localStorage.getItem(STORAGE_PREFIX + key);
    return val ? JSON.parse(val) : fallback;
  } catch {
    return fallback;
  }
}

function saveToStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch (e) {
    console.error('Failed to save to localStorage', e);
  }
}

const ADMIN_ROLES: UserRole[] = ['super_admin', 'college_admin', 'principal'];

const ERPContext = createContext<ERPContextType | undefined>(undefined);

export const ERPProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appearanceMode, setAppearanceModeState] = useState<AppearanceMode>(() => {
    const savedAppearance = loadFromStorage<AppearanceMode | null>('appearanceMode', null);
    if (savedAppearance === 'light' || savedAppearance === 'dark' || savedAppearance === 'system') {
      return savedAppearance;
    }
    const legacyTheme = loadFromStorage<'light' | 'dark'>('themeMode', 'light');
    return legacyTheme === 'dark' ? 'dark' : 'light';
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  const themeMode: 'light' | 'dark' =
    appearanceMode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : appearanceMode;

  const setAppearanceMode = (mode: AppearanceMode) => {
    setAppearanceModeState(mode);
    saveToStorage('appearanceMode', mode);
    const resolved = mode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : mode;
    saveToStorage('themeMode', resolved);
  };

  const toggleThemeMode = () => {
    setAppearanceMode(themeMode === 'light' ? 'dark' : 'light');
  };

  const [isAIAssistantOpen, setIsAIAssistantOpen] = useState<boolean>(false);
  const [firebaseConnected, setFirebaseConnected] = useState<boolean>(false);
  const [firebaseUserEmail, setFirebaseUserEmail] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [lastNetworkError, setLastNetworkError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setIsOffline(false);
      setLastNetworkError(null);
    };
    const handleOffline = () => {
      setIsOffline(true);
      setLastNetworkError('Browser offline: Changes are saved locally and will sync when connectivity returns.');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const clearNetworkError = () => setLastNetworkError(null);

  const [university, setUniversity] = useState<University>(() => {
    const loaded = loadFromStorage('university', initialUniversity);
    if (!loaded || loaded.name.includes('Apex State')) {
      return initialUniversity;
    }
    return loaded;
  });

  const [rawStudents, setStudents] = useState<Student[]>(() => {
    const loaded = loadFromStorage('students', initialStudents);
    // Purge legacy hardcoded demo students while preserving all genuine or uploaded student records
    const genuineStudents = loaded.filter((s) => s && !isLegacyDemoStudentRecord(s));
    return genuineStudents.map((s) => {
      const enriched = enrichAuthoritativeStudentRecord({
        ...s,
        attendance_rate: s.attendance_rate ?? 95,
        year_level: s.year_level || s.semester,
        academic_year: s.academic_year || '2026-2027',
        owner_id: s.owner_id || s.id,
        assigned_staff_id: s.assigned_staff_id || 'FAC-1001',
        assigned_staff_ids: s.assigned_staff_ids || ['FAC-1001', 'BUR-DU-05'],
      });
      return linkStudentToCentralCourseRegistry(enriched, initialDegreePrograms, initialCourses);
    });
  });

  const [rawCourses, setCourses] = useState<Course[]>(() => {
    const loaded = loadFromStorage('courses', initialCourses);
    return loaded.map((c) => {
      const init = initialCourses.find((ic) => ic.id === c.id || ic.course_code === c.course_code);
      return enrichCentralCourseRecord({
        ...c,
        assigned_staff_id: c.assigned_staff_id || init?.assigned_staff_id || 'FAC-1001',
        owner_id: c.owner_id || init?.owner_id || c.assigned_staff_id || init?.assigned_staff_id || 'FAC-1001',
      });
    });
  });

  const [programs, setPrograms] = useState<DegreeProgram[]>(() =>
    loadFromStorage('programs', initialDegreePrograms).map(enrichCentralProgramRecord)
  );
  const [rawApplicants, setApplicants] = useState<StudentApplicant[]>(() => loadFromStorage('applicants', initialApplicants));
  const [rawFaculty, setFaculty] = useState<FacultyMember[]>(() => loadFromStorage('faculty', initialFaculty));
  const [rawCampusAssets, setCampusAssets] = useState<CampusAsset[]>(() => loadFromStorage('campusAssets', initialCampusAssets));
  const [rawFeeInvoices, setFeeInvoices] = useState<FeeInvoice[]>(() => {
    const loaded = loadFromStorage('feeInvoices', initialFeeInvoices);
    const existingIds = new Set(loaded.map((i) => i.id));
    const missingFixtures = initialFeeInvoices.filter((i) => !existingIds.has(i.id));
    const merged = [...loaded, ...missingFixtures];
    return merged.map((inv, idx) => {
      const init = initialFeeInvoices.find((ii) => ii.id === inv.id || ii.name === inv.name);
      const defaultStaff = inv.id === 'fee-3' || inv.id === 'fee-5' ? 'BUR-DU-06' : 'BUR-DU-05';
      return {
        ...inv,
        owner_id: inv.owner_id || init?.owner_id || inv.student_id,
        assigned_staff_id: inv.assigned_staff_id || init?.assigned_staff_id || (idx % 2 === 0 ? defaultStaff : 'BUR-DU-05'),
      };
    });
  });

  const [rawAccounts, setAccounts] = useState<Account[]>(() => loadFromStorage('accounts', initialAccounts));
  const [rawLedgerEntries, setLedgerEntries] = useState<GeneralLedgerEntry[]>(() => loadFromStorage('ledgerEntries', initialLedgerEntries));
  const [rawAttendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() => {
    const loaded = loadFromStorage('attendanceRecords', initialAttendanceRecords);
    return loaded.map((r) => {
      const courseStaff =
        r.course_id === 'crs-1'
          ? 'FAC-1001'
          : r.course_id === 'crs-2'
          ? 'FAC-1002'
          : r.course_id === 'crs-3'
          ? 'FAC-1003'
          : r.course_id === 'crs-4'
          ? 'FAC-1004'
          : 'FAC-1005';
      return {
        ...r,
        owner_id: r.owner_id || courseStaff,
        assigned_staff_id: r.assigned_staff_id || courseStaff,
      };
    });
  });

  const [adminOfficers, setAdminOfficers] = useState<AdminOfficer[]>(() => loadFromStorage('adminOfficers', initialAdminOfficers));
  const [rawExamGrades, setExamGrades] = useState<ExamGrade[]>(() => {
    const loaded = loadFromStorage('examGrades', initialExamGrades);
    return loaded.map((g) => {
      const courseStaff =
        g.course_id === 'crs-1'
          ? 'FAC-1001'
          : g.course_id === 'crs-2'
          ? 'FAC-1002'
          : g.course_id === 'crs-3'
          ? 'FAC-1003'
          : g.course_id === 'crs-4'
          ? 'FAC-1004'
          : 'FAC-1005';
      return {
        ...g,
        external_marks: g.external_marks ?? g.midterm_marks + g.final_marks,
        grade_points: g.grade_points ?? g.grade_point,
        owner_id: g.owner_id || courseStaff,
        assigned_staff_id: g.assigned_staff_id || courseStaff,
        is_published: g.is_published ?? true,
      };
    });
  });

  const [rawPaymentReceipts, setPaymentReceipts] = useState<FeePaymentReceipt[]>(() => loadFromStorage('paymentReceipts', initialPaymentReceipts));
  const [academicDeadlines, setAcademicDeadlines] = useState<AcademicDeadline[]>(() =>
    loadFromStorage('academicDeadlines', initialAcademicDeadlines)
  );
  const [principalCirculars, setPrincipalCirculars] = useState<PrincipalCircular[]>(() => {
    const loaded = loadFromStorage('principalCirculars', initialPrincipalCirculars);
    return loaded.map((c) => ({
      ...c,
      reference_code: c.reference_code || c.reference_no,
      content: c.content || c.body,
    }));
  });

  const [rawStaffWorkTasks, setStaffWorkTasks] = useState<StaffWorkTask[]>(() => {
    const loaded = loadFromStorage('staffWorkTasks', initialStaffWorkTasks);
    const existingIds = new Set(loaded.map((t) => t.id));
    const missing = initialStaffWorkTasks.filter((t) => !existingIds.has(t.id));
    return [...loaded, ...missing].map((t) => ({
      ...t,
      updated_at: t.updated_at || t.last_updated || '2026-10-26',
      last_updated: t.last_updated || t.updated_at || '2026-10-26',
    }));
  });

  // Extended University Modules State
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>(() => loadFromStorage('libraryBooks', initialLibraryBooks));
  const [rawBookLoans, setBookLoans] = useState<BookLoan[]>(() => loadFromStorage('bookLoans', initialBookLoans));
  const [hostelRooms, setHostelRooms] = useState<HostelRoom[]>(() => loadFromStorage('hostelRooms', initialHostelRooms));
  const [transportRoutes, setTransportRoutes] = useState<TransportRoute[]>(() => loadFromStorage('transportRoutes', initialTransportRoutes));
  const [placementDrives, setPlacementDrives] = useState<PlacementDrive[]>(() => loadFromStorage('placementDrives', initialPlacementDrives));
  const [rawLeaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(() => loadFromStorage('leaveRequests', initialLeaveRequests));
  const [rawPayrollRecords, setPayrollRecords] = useState<PayrollRecord[]>(() => loadFromStorage('payrollRecords', initialPayrollRecords));
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => {
    const loaded = loadFromStorage('auditLogs', initialAuditLogs);
    return loaded.map((log) =>
      buildSignedAuditLogEntry({
        id: log.id,
        timestamp: log.timestamp,
        actor_name: log.actor_name,
        actor_role: log.actor_role,
        actor_id: log.actor_id,
        action_type: log.action_type,
        action: log.action,
        module: log.module,
        target_collection: log.target_collection,
        target_id: log.target_id,
        target_reference: log.target_reference,
        details: log.details,
        severity: log.severity,
        reason: log.reason,
        old_value: log.old_value,
        new_value: log.new_value,
        field_diffs: log.field_diffs,
      })
    );
  });
  const [rawStudentLoginAccounts, setStudentLoginAccounts] = useState<StudentLoginAccount[]>(() => {
    const loaded = loadFromStorage('studentLoginAccounts', initialStudentLoginAccounts);
    return loaded.filter(
      (acc) =>
        acc &&
        !LEGACY_DEMO_STUDENT_ACCOUNT_IDS.has(acc.id) &&
        !LEGACY_DEMO_STUDENT_ACCOUNT_IDS.has(acc.student_id) &&
        !LEGACY_DEMO_STUDENT_IDS.has(acc.student_doc_id)
    );
  });
  const [rawStudentImportJobs, setStudentImportJobs] = useState<StudentImportJob[]>(() =>
    loadFromStorage('studentImportJobs', initialStudentImportJobs)
  );
  const [rawStudentAssignments, setStudentAssignments] = useState<StudentAssignment[]>(() =>
    loadFromStorage('studentAssignments', initialStudentAssignments)
  );
  const [notificationTemplates, setNotificationTemplates] = useState<NotificationTemplate[]>(() =>
    loadFromStorage('notificationTemplates', initialNotificationTemplates)
  );
  const [rawNotificationCampaigns, setNotificationCampaigns] = useState<NotificationCampaign[]>(() =>
    loadFromStorage('notificationCampaigns', initialNotificationCampaigns)
  );
  const [rawBulkStudentEditJobs, setBulkStudentEditJobs] = useState<BulkStudentEditJob[]>(() =>
    loadFromStorage('bulkStudentEditJobs', initialBulkStudentEditJobs)
  );

  const serverDateIST = useMemo(() => getCollegeDateIST(), []);

  const DEFAULT_CLASS_ALLOCATIONS: ClassAllocation[] = useMemo(
    () => [
      normalizeClassAllocation({
        id: 'alloc-crs-1',
        allocation_code: 'ALLOC-2026-001',
        course_id: 'crs-1',
        course_code: 'CS-301',
        course_name: 'Operating Systems & Distributed Architecture',
        subject: 'Operating Systems & Distributed Architecture',
        subject_category: 'Core',
        department: 'School of Computing',
        program: 'B.S. in Computer Science & Artificial Intelligence',
        academic_year: '2026-2027',
        year_of_study: '3rd Year',
        semester: 'Semester 5 (Junior)',
        section: 'Section A',
        academic_structure: 'semester',
        professor_id: 'FAC-1001',
        professor_name: 'Dr. Robert Vance',
        schedule: 'Mon / Wed 10:00 - 11:30 AM',
        room: 'Turing Hall 204',
        submission_window_hours: 24,
        active: true,
      }),
      normalizeClassAllocation({
        id: 'alloc-crs-1-sec-b',
        allocation_code: 'ALLOC-2026-002',
        course_id: 'crs-1',
        course_code: 'CS-301',
        course_name: 'Operating Systems & Distributed Architecture',
        subject: 'Operating Systems & Distributed Architecture',
        subject_category: 'Core',
        department: 'School of Computing',
        program: 'B.S. in Computer Science & Artificial Intelligence',
        academic_year: '2026-2027',
        year_of_study: '3rd Year',
        semester: 'Semester 5 (Junior)',
        section: 'Section B',
        academic_structure: 'semester',
        professor_id: 'FAC-1001',
        professor_name: 'Dr. Robert Vance',
        schedule: 'Tue / Thu 10:00 - 11:30 AM',
        room: 'Turing Hall 206',
        submission_window_hours: 24,
        active: true,
      }),
      normalizeClassAllocation({
        id: 'alloc-crs-1-yr1',
        allocation_code: 'ALLOC-2026-003',
        course_id: 'crs-1',
        course_code: 'CS-301',
        course_name: 'Operating Systems & Distributed Architecture',
        subject: 'Operating Systems & Distributed Architecture',
        subject_category: 'Elective',
        department: 'School of Computing',
        program: 'B.S. in Computer Science & Artificial Intelligence',
        academic_year: '2026-2027',
        year_of_study: '1st Year',
        semester: 'Semester 1 (Freshman)',
        section: 'Section A',
        academic_structure: 'semester',
        professor_id: 'FAC-1001',
        professor_name: 'Dr. Robert Vance',
        schedule: 'Fri 10:00 - 11:30 AM',
        room: 'Turing Hall 101',
        submission_window_hours: 24,
        active: true,
      }),
      normalizeClassAllocation({
        id: 'alloc-crs-1-2025',
        allocation_code: 'ALLOC-2025-004',
        course_id: 'crs-1',
        course_code: 'CS-301',
        course_name: 'Operating Systems & Distributed Architecture',
        subject: 'Operating Systems & Distributed Architecture',
        subject_category: 'Core',
        department: 'School of Computing',
        program: 'B.S. in Computer Science & Artificial Intelligence',
        academic_year: '2025-2026',
        year_of_study: '2nd Year',
        semester: 'Semester 3 (Sophomore)',
        section: 'Section A',
        academic_structure: 'semester',
        professor_id: 'FAC-1001',
        professor_name: 'Dr. Robert Vance',
        schedule: 'Mon / Wed 02:00 - 03:30 PM',
        room: 'Turing Hall 204',
        submission_window_hours: 24,
        active: true,
      }),
      normalizeClassAllocation({
        id: 'alloc-crs-2',
        allocation_code: 'ALLOC-2026-005',
        course_id: 'crs-2',
        course_code: 'CS-480',
        course_name: 'Deep Neural Networks & Transformer Models',
        subject: 'Deep Neural Networks & Transformer Models',
        subject_category: 'Core',
        department: 'School of Computing',
        program: 'M.S. in Data Science & Machine Learning',
        academic_year: '2026-2027',
        year_of_study: '1st Year',
        semester: 'Semester 2 (Graduate)',
        section: 'Section A',
        academic_structure: 'semester',
        professor_id: 'FAC-1002',
        professor_name: 'Dr. Sarah Chen',
        schedule: 'Tue / Thu 02:00 - 03:30 PM',
        room: 'Nvidia AI Lab 310',
        submission_window_hours: 24,
        active: true,
      }),
      normalizeClassAllocation({
        id: 'alloc-crs-2-ug',
        allocation_code: 'ALLOC-2026-006',
        course_id: 'crs-2',
        course_code: 'CS-480',
        course_name: 'Deep Neural Networks & Transformer Models',
        subject: 'Deep Neural Networks & Transformer Models',
        subject_category: 'Elective',
        department: 'School of Computing',
        program: 'B.S. in Computer Science & Artificial Intelligence',
        academic_year: '2026-2027',
        year_of_study: '3rd Year',
        semester: 'Semester 5 (Junior)',
        section: 'Section A',
        academic_structure: 'semester',
        professor_id: 'FAC-1002',
        professor_name: 'Dr. Sarah Chen',
        schedule: 'Thu 04:00 - 05:30 PM',
        room: 'Nvidia AI Lab 310',
        submission_window_hours: 24,
        active: true,
      }),
      normalizeClassAllocation({
        id: 'alloc-crs-3',
        allocation_code: 'ALLOC-2026-007',
        course_id: 'crs-3',
        course_code: 'ECE-210',
        course_name: 'Digital Circuits & Embedded Microcontrollers',
        subject: 'Digital Circuits & Embedded Microcontrollers',
        subject_category: 'Core',
        department: 'School of Engineering',
        program: 'B.S. in Electrical & Computer Engineering',
        academic_year: '2026-2027',
        year_of_study: '2nd Year',
        semester: 'Semester 3 (Sophomore)',
        section: 'Section A',
        academic_structure: 'semester',
        professor_id: 'FAC-1003',
        professor_name: 'Dr. Vikram Patel',
        schedule: 'Mon / Wed 01:30 - 03:00 PM',
        room: 'Edison Hardware Lab 102',
        submission_window_hours: 24,
        active: true,
      }),
      normalizeClassAllocation({
        id: 'alloc-crs-4',
        allocation_code: 'ALLOC-2026-008',
        course_id: 'crs-4',
        course_code: 'BIO-320',
        course_name: 'CRISPR Genome Editing & Molecular Biology',
        subject: 'CRISPR Genome Editing & Molecular Biology',
        subject_category: 'Core',
        department: 'School of Life Sciences',
        program: 'B.S. in Biotechnology & Molecular Bioengineering',
        academic_year: '2026-2027',
        year_of_study: '4th Year',
        semester: 'Semester 7 (Senior)',
        section: 'Section A',
        academic_structure: 'semester',
        professor_id: 'FAC-1004',
        professor_name: 'Dr. Clara Moreau',
        schedule: 'Fri 09:00 AM - 12:00 PM',
        room: 'Franklin Bio-Lab 405',
        submission_window_hours: 24,
        active: true,
      }),
      normalizeClassAllocation({
        id: 'alloc-crs-5',
        allocation_code: 'ALLOC-2026-009',
        course_id: 'crs-5',
        course_code: 'MGT-505',
        course_name: 'Venture Capital Finance & Scaled Strategy',
        subject: 'Venture Capital Finance & Scaled Strategy',
        subject_category: 'Core',
        department: 'School of Management',
        program: 'MBA in Technology Leadership & Venture Strategy',
        academic_year: '2026-2027',
        year_of_study: '1st Year',
        semester: 'Annual Term',
        section: 'Section A',
        academic_structure: 'annual',
        professor_id: 'FAC-1005',
        professor_name: 'Dean Marcus Brody',
        schedule: 'Tue 06:00 - 09:00 PM',
        room: 'Executive Amphitheater 101',
        submission_window_hours: 24,
        active: true,
      }),
    ],
    []
  );

  const [classAllocations, setClassAllocations] = useState<ClassAllocation[]>(() => {
    const loaded = loadFromStorage('classAllocations', DEFAULT_CLASS_ALLOCATIONS);
    const byId = new Map<string, ClassAllocation>();
    DEFAULT_CLASS_ALLOCATIONS.forEach((def) => byId.set(def.id, def));
    loaded.forEach((item) => {
      const def = byId.get(item.id);
      if (def) {
        // Upgrade legacy localStorage entries that had 'Fall 2026' or 'B.S. in Computer Science & AI'
        const isLegacyUnconfigured =
          item.semester === 'Fall 2026' ||
          item.program === 'B.S. in Computer Science & AI' ||
          item.program === 'B.Sc. (Hons.) Core Program';
        byId.set(item.id, normalizeClassAllocation(isLegacyUnconfigured ? def : { ...def, ...item }));
      } else {
        byId.set(item.id, normalizeClassAllocation(item));
      }
    });
    return Array.from(byId.values());
  });

  // Synchronize central courses, student course enrolments, and professor class allocations with backend on mount / refresh
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await fetch('/api/attendance/sync-course-records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            students: rawStudents,
            programs,
            courses: rawCourses,
            classAllocations,
          }),
        });
        if (!resp.ok || cancelled) return;
        const data = await resp.json();
        if (cancelled || !data?.success) return;
        if (Array.isArray(data.programs) && data.programs.length > 0) {
          setPrograms(data.programs);
        }
        if (Array.isArray(data.courses) && data.courses.length > 0) {
          setCourses(data.courses);
        }
        if (Array.isArray(data.students) && data.students.length > 0) {
          setStudents(data.students);
        }
        if (Array.isArray(data.classAllocations) && data.classAllocations.length > 0) {
          setClassAllocations(data.classAllocations);
        }
      } catch {
        // Offline fallback: run local synchronization
        const localSynced = synchronizeCentralCoursesAndAllocations({
          students: rawStudents,
          programs,
          courses: rawCourses,
          classAllocations,
          faculty: rawFaculty,
        });
        if (!cancelled) {
          setPrograms(localSynced.programs);
          setCourses(localSynced.courses);
          setStudents(localSynced.students);
          setClassAllocations(localSynced.classAllocations);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const [attendanceCorrections, setAttendanceCorrections] = useState<AttendanceCorrectionRequest[]>(() =>
    loadFromStorage('attendanceCorrections', [
      {
        id: 'att-corr-seed-1',
        correction_code: 'ATT-CORR-2026-101',
        student_id: 'STU-2026-0003',
        student_name: 'Marcus Sterling',
        course_id: 'crs-1',
        course_code: 'CS-301',
        course_name: 'Distributed Systems & Cloud Computing',
        class_date: '2026-10-20',
        old_status: 'Absent',
        new_status: 'Excused',
        reason: 'Represented Shivaji College at University of Delhi Inter-College Hackathon (Official Duty Slip Verified).',
        requested_by_id: 'FAC-1001',
        requested_by_name: 'Dr. Robert Vance',
        requested_by_role: 'faculty',
        requested_at: '2026-10-21T10:30:00Z',
        status: 'Pending Principal Approval',
      },
    ])
  );

  const [photoApprovals, setPhotoApprovals] = useState<PhotoApprovalRequest[]>(() =>
    loadFromStorage('photoApprovals', [])
  );

  const [readAlertIds, setReadAlertIds] = useState<string[]>(() => loadFromStorage('readAlertIds', []));
  const [dismissedAlertIds, setDismissedAlertIds] = useState<string[]>(() => loadFromStorage('dismissedAlertIds', []));

  // Super Admin Feature Control Center State
  const [featureFlags, setFeatureFlags] = useState<Record<string, FeatureControlItem>>(() => {
    const saved = loadFromStorage<Record<string, Partial<FeatureControlItem>> | null>('featureFlags', null);
    return normalizeFeatureFlagsMap(saved);
  });
  const [featureSnapshots, setFeatureSnapshots] = useState<FeatureConfigurationSnapshot[]>(() =>
    loadFromStorage<FeatureConfigurationSnapshot[]>('featureSnapshots', [
      {
        id: 'snap-initial-baseline',
        snapshotCode: 'CFG-SNAP-2026-001',
        label: 'Initial University Production Baseline (All 21 Modules Operational)',
        createdBy: 'Samarthjais07@gmail.com (DU-SUPER-ADMIN-01)',
        createdAt: '2026-10-28T09:00:00.000Z',
        reason: 'Bootstrapped production baseline for Shivaji College ERP.',
        flags: buildDefaultFeatureFlagsMap(),
      },
    ])
  );
  const [featureAuditLogs, setFeatureAuditLogs] = useState<FeatureControlAuditEntry[]>(() =>
    loadFromStorage<FeatureControlAuditEntry[]>('featureAuditLogs', [])
  );
  const [configLoadFailed, setConfigLoadFailed] = useState<boolean>(false);

  // Role-Based Access Control & Dual-Portal Login State
  const [currentRole, setCurrentRoleState] = useState<UserRole>(() =>
    loadFromStorage('currentRole', 'principal')
  );
  const [activeStudentId, setActiveStudentId] = useState<string>(() => {
    const storedId = loadFromStorage('activeStudentId', '');
    return LEGACY_DEMO_STUDENT_IDS.has(storedId) ? '' : storedId;
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const storedAuth = loadFromStorage('isAuthenticated', false);
    const storedRole = loadFromStorage<UserRole>('currentRole', 'principal');
    const storedStuId = loadFromStorage('activeStudentId', '');
    if (storedRole === 'student' && (!storedStuId || LEGACY_DEMO_STUDENT_IDS.has(storedStuId))) {
      return false;
    }
    return storedAuth;
  });
  const [isLoginPortalOpen, setIsLoginPortalOpen] = useState<boolean>(false);
  const [activeStaffProfile, setActiveStaffProfile] = useState<{
    name: string;
    staffId: string;
    designation: string;
    department?: string;
  }>(() =>
    loadFromStorage('activeStaffProfile', {
      name: 'Prof. Virender Bhardwaj',
      staffId: 'DU-SHIVAJI-PRIN-01',
      designation: 'Principal & Head of Institution',
      department: 'Office of the Principal',
    })
  );

  // Firebase Auth listener & Cloud Firestore Synchronization
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setFirebaseConnected(true);
        setFirebaseUserEmail(user.email);
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const snap = await getDoc(userDocRef);
          const isBootstrappedSuperAdmin = user.email === 'Samarthjais07@gmail.com';
          let effectiveFirestoreRole: UserRole = isBootstrappedSuperAdmin
            ? 'super_admin'
            : currentRole === 'parent'
            ? 'parent'
            : 'student';

          if (!snap.exists()) {
            await setDoc(userDocRef, {
              uid: user.uid,
              email: user.email || '',
              name: user.displayName || 'University Member',
              role: effectiveFirestoreRole,
              staffId: isBootstrappedSuperAdmin ? 'DU-SUPER-ADMIN-01' : activeStaffProfile.staffId,
              studentId: activeStudentId,
              wardStudentId: activeStudentId,
              department: activeStaffProfile.department || 'Office of the Principal',
              designation: isBootstrappedSuperAdmin
                ? 'Chief University ERP Super Administrator'
                : activeStaffProfile.designation,
            });
          } else {
            const docData = snap.data();
            if (docData?.role) {
              effectiveFirestoreRole = docData.role as UserRole;
            }
          }

          // Sync current ERP snapshot metadata to Cloud Firestore only for authorized non-student/parent/auditor roles
          if (!['student', 'parent', 'auditor'].includes(effectiveFirestoreRole)) {
            await setDoc(
              doc(db, 'erp_snapshots', 'shivaji_college_state'),
              {
                updatedAt: new Date().toISOString(),
                updatedBy: user.email || user.uid,
                studentsCount: rawStudents.length,
                coursesCount: rawCourses.length,
                tasksCount: rawStaffWorkTasks.length,
              },
              { merge: true }
            );
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'users/erp_snapshots');
        }
      } else {
        setFirebaseConnected(false);
        setFirebaseUserEmail(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Real-time Firestore listener for /audit_logs collection
  useEffect(() => {
    if (!firebaseConnected || !auth.currentUser) return;
    if (!ADMIN_ROLES.includes(currentRole) && currentRole !== 'auditor') return;

    let unsubAuditLogs: (() => void) | undefined;
    try {
      unsubAuditLogs = onSnapshot(
        collection(db, 'audit_logs'),
        (snapshot) => {
          if (snapshot.empty) return;
          const remoteLogs: AuditLogEntry[] = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            if (d && d.id && d.action) {
              remoteLogs.push(
                buildSignedAuditLogEntry({
                  id: String(d.id),
                  timestamp: String(d.timestamp || new Date().toISOString().replace('T', ' ').slice(0, 19)),
                  actor_name: String(d.actor_name || 'University User'),
                  actor_role: (d.actor_role as UserRole) || 'super_admin',
                  actor_id: String(d.actor_id || 'SYSTEM'),
                  action_type: d.action_type as AuditActionType | undefined,
                  action: String(d.action),
                  module: String(d.module || 'Governance'),
                  target_collection: d.target_collection ? String(d.target_collection) : undefined,
                  target_id: String(d.target_id || docSnap.id),
                  target_reference: d.target_reference ? String(d.target_reference) : undefined,
                  details: String(d.details || ''),
                  severity: (d.severity as 'info' | 'warning' | 'critical') || 'info',
                  reason: d.reason ? String(d.reason) : undefined,
                  old_value: d.old_value ? String(d.old_value) : undefined,
                  new_value: d.new_value ? String(d.new_value) : undefined,
                  field_diffs: Array.isArray(d.field_diffs) ? d.field_diffs : undefined,
                })
              );
            }
          });
          if (remoteLogs.length > 0) {
            setAuditLogs((prev) => {
              const byId = new Map<string, AuditLogEntry>();
              prev.forEach((item) => byId.set(item.id, item));
              remoteLogs.forEach((item) => byId.set(item.id, item));
              return Array.from(byId.values()).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            });
          }
        },
        () => {
          // Non-blocking if current role lacks /audit_logs read permission
        }
      );
    } catch {
      // Safe fallback
    }

    return () => {
      if (unsubAuditLogs) unsubAuditLogs();
    };
  }, [firebaseConnected, currentRole]);

  const logAuditAction = (
    action: string,
    module: string,
    targetId: string,
    details: string,
    severity: 'info' | 'warning' | 'critical' = 'info',
    extra?: {
      reason?: string;
      old_value?: string;
      new_value?: string;
      action_type?: AuditActionType;
      target_collection?: string;
      target_reference?: string;
      field_diffs?: AuditFieldDiff[];
    }
  ) => {
    const actorName =
      currentRole === 'student' || currentRole === 'parent'
        ? currentStudent?.name || 'Student/Parent'
        : activeStaffProfile.name;
    const actorId =
      currentRole === 'student' || currentRole === 'parent'
        ? currentStudent?.student_id || activeStudentId
        : activeStaffProfile.staffId || auth.currentUser?.uid || 'STAFF-USER';

    const entry = buildSignedAuditLogEntry({
      actor_name: actorName,
      actor_role: currentRole,
      actor_id: actorId,
      action_type: extra?.action_type,
      action,
      module,
      target_collection: extra?.target_collection,
      target_id: targetId,
      target_reference: extra?.target_reference,
      details,
      severity,
      reason: extra?.reason,
      old_value: extra?.old_value,
      new_value: extra?.new_value,
      field_diffs: extra?.field_diffs,
    });
    setAuditLogs((prev) => [entry, ...prev]);
    void writeAuditLogToFirestore(entry);
  };

  // Prevent arbitrary frontend role escalation outside authenticated login flows
  const setCurrentRole = (role: UserRole) => {
    if (isAuthenticated && (currentRole === 'student' || currentRole === 'parent') && role !== currentRole) {
      return;
    }
    setCurrentRoleState(role);
  };

  // Real-time Firestore listener for genuine /students records
  useEffect(() => {
    if (!firebaseConnected || !auth.currentUser) return;
    let unsubStudents: (() => void) | undefined;
    try {
      unsubStudents = onSnapshot(
        collection(db, 'students'),
        (snapshot) => {
          if (snapshot.empty) return;
          const remoteStudents: Student[] = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data() as Student;
            if (d && d.student_id && !isLegacyDemoStudentRecord({ ...d, id: d.id || docSnap.id })) {
              remoteStudents.push(
                linkStudentToCentralCourseRegistry(
                  enrichAuthoritativeStudentRecord({
                    ...d,
                    id: d.id || docSnap.id,
                  }),
                  initialDegreePrograms,
                  initialCourses
                )
              );
            }
          });
          if (remoteStudents.length > 0) {
            setStudents((prev) => {
              const byId = new Map<string, Student>();
              prev.forEach((s) => byId.set(s.student_id, s));
              remoteStudents.forEach((s) => byId.set(s.student_id, s));
              return Array.from(byId.values());
            });
          }
        },
        () => {
          // Non-blocking if current user lacks collection read permission
        }
      );
    } catch {
      // Safe fallback
    }
    return () => {
      if (unsubStudents) unsubStudents();
    };
  }, [firebaseConnected]);

  const currentStudent = useMemo(() => {
    if (!activeStudentId) {
      return currentRole === 'student' ? undefined : rawStudents[0];
    }
    const matched = rawStudents.find(
      (s) => s.id === activeStudentId || s.student_id === activeStudentId
    );
    return currentRole === 'student' ? matched : matched || rawStudents[0];
  }, [rawStudents, activeStudentId, currentRole]);

  const loginStudentOptions = useMemo(() => {
    return rawStudents.map((s) => ({
      id: s.id,
      student_id: s.student_id,
      name: s.name,
      program: s.program,
      semester: s.semester,
      photo_url: s.photo_url,
    }));
  }, [rawStudents]);

  // Permissions & Ownership helpers across all 12 roles
  const canEditOverall = ADMIN_ROLES.includes(currentRole);
  // STRICT: Only Super Admin, Principal, and Authorised Administration (college_admin) can edit official courses
  const canEditCourses = canActorEditCentralCourses(currentRole);
  // STRICT: Super Admin, Principal, and Authorised Administration (college_admin) can access Student Management & Account Provisioning
  const canManageStudentsAdmin =
    currentRole === 'super_admin' || currentRole === 'principal' || currentRole === 'college_admin';
  // STRICT: Super Admin, Principal, College Admin, and Authorized College Admin Staff can access Bulk Student Data Editing
  const canBulkEditStudents =
    currentRole === 'super_admin' ||
    currentRole === 'principal' ||
    currentRole === 'college_admin' ||
    (currentRole === 'staff' && ['STF-OPS-204', 'DU-COL-ADMIN-02'].includes(activeStaffProfile.staffId));
  // Targeted Notification Dispatch Permission
  const canSendTargetedNotifications = ['super_admin', 'principal', 'college_admin', 'hod'].includes(currentRole);
  const activeOrganizationId = 'ORG-DU-SHIVAJI';
  const canEditAccounts = ADMIN_ROLES.includes(currentRole) || currentRole === 'accounts';
  const canGrade = ADMIN_ROLES.includes(currentRole) || currentRole === 'faculty' || currentRole === 'hod' || currentRole === 'exam_controller';
  const canMarkAttendance = ADMIN_ROLES.includes(currentRole) || currentRole === 'faculty' || currentRole === 'hod';
  const canApproveStudentPhoto = ADMIN_ROLES.includes(currentRole);
  const isReadOnlyRole = currentRole === 'auditor' || currentRole === 'parent';

  const canModifyStaffWork = (
    recordOrOwnerId?: { owner_id?: string; assigned_staff_id?: string; department?: string } | string,
    assignedStaffId?: string
  ): boolean => {
    if (ADMIN_ROLES.includes(currentRole)) return true;
    if (currentRole === 'student' || currentRole === 'parent' || currentRole === 'auditor') return false;
    const myStaffId = activeStaffProfile.staffId;
    if (!myStaffId) return false;

    if (currentRole === 'hod' && typeof recordOrOwnerId === 'object' && recordOrOwnerId?.department) {
      if (recordOrOwnerId.department === activeStaffProfile.department) return true;
    }

    const ownerId =
      typeof recordOrOwnerId === 'object' && recordOrOwnerId !== null
        ? recordOrOwnerId.owner_id
        : recordOrOwnerId;
    const assigneeId =
      typeof recordOrOwnerId === 'object' && recordOrOwnerId !== null
        ? recordOrOwnerId.assigned_staff_id
        : assignedStaffId;
    return myStaffId === assigneeId || myStaffId === ownerId;
  };

  const canEditStudentProfile = (targetStudentId: string) => {
    if (ADMIN_ROLES.includes(currentRole) || canBulkEditStudents) return true;
    if (currentRole === 'student') {
      return (
        targetStudentId === activeStudentId ||
        targetStudentId === currentStudent?.id ||
        targetStudentId === currentStudent?.student_id
      );
    }
    return false;
  };

  // STRICT DATA-LAYER ISOLATION ACROSS ALL 12 ROLES:
  const courses = useMemo<Course[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'exam_controller' || currentRole === 'auditor' || currentRole === 'librarian') {
      return rawCourses;
    }
    if (currentRole === 'hod') {
      return rawCourses.filter((c) => c.department === (activeStaffProfile.department || 'School of Computing'));
    }
    if (currentRole === 'faculty' || currentRole === 'staff') {
      return rawCourses.filter(
        (c) =>
          c.assigned_staff_id === activeStaffProfile.staffId ||
          c.owner_id === activeStaffProfile.staffId ||
          c.instructor === activeStaffProfile.name
      );
    }
    if ((currentRole === 'student' || currentRole === 'parent') && currentStudent) {
      const myCourseIds = new Set(
        rawExamGrades
          .filter((g) => g.student_id === currentStudent.id || g.student_id === currentStudent.student_id)
          .map((g) => g.course_id)
      );
      return rawCourses.filter(
        (c) => myCourseIds.has(c.id) || c.department === currentStudent.department
      );
    }
    return [];
  }, [rawCourses, rawExamGrades, currentRole, activeStaffProfile, currentStudent]);

  const students = useMemo<Student[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'exam_controller' || currentRole === 'auditor' || currentRole === 'librarian' || currentRole === 'staff') {
      return rawStudents;
    }
    if (currentRole === 'student' || currentRole === 'parent') {
      return currentStudent ? [currentStudent] : [];
    }
    if (currentRole === 'hod') {
      return rawStudents.filter((s) => s.department === (activeStaffProfile.department || 'School of Computing'));
    }
    if (currentRole === 'faculty') {
      const myStaffId = activeStaffProfile.staffId;
      const myActiveAllocations = classAllocations.filter(
        (a) => a.active !== false && a.professor_id === myStaffId
      );
      return rawStudents.filter(
        (s) =>
          s.assigned_staff_id === myStaffId ||
          s.assigned_staff_ids?.includes(myStaffId) ||
          s.advisor === activeStaffProfile.name ||
          myActiveAllocations.some((alloc) => doesStudentMatchAttendanceAllocation(s, alloc))
      );
    }
    if (currentRole === 'accounts') {
      const myStaffId = activeStaffProfile.staffId;
      return rawStudents.filter(
        (s) =>
          s.assigned_staff_id === myStaffId ||
          s.assigned_staff_ids?.includes(myStaffId)
      );
    }
    return [];
  }, [rawStudents, currentRole, currentStudent, activeStaffProfile, classAllocations]);

  const faculty = useMemo<FacultyMember[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'auditor' || currentRole === 'exam_controller') {
      return rawFaculty;
    }
    if (currentRole === 'hod') {
      return rawFaculty.filter((f) => f.department === (activeStaffProfile.department || 'School of Computing'));
    }
    if (currentRole === 'faculty') {
      return rawFaculty.filter((f) => f.faculty_id === activeStaffProfile.staffId || f.name === activeStaffProfile.name);
    }
    return rawFaculty;
  }, [rawFaculty, currentRole, activeStaffProfile]);

  const feeInvoices = useMemo<FeeInvoice[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'auditor') return rawFeeInvoices;
    if ((currentRole === 'student' || currentRole === 'parent') && currentStudent) {
      return rawFeeInvoices.filter(
        (inv) =>
          inv.owner_id === currentStudent.id ||
          inv.student_id === currentStudent.id ||
          inv.student_id === currentStudent.student_id ||
          inv.student_name === currentStudent.name
      );
    }
    if (currentRole === 'accounts') {
      const myStaffId = activeStaffProfile.staffId;
      return rawFeeInvoices.filter(
        (inv) => inv.assigned_staff_id === myStaffId || inv.owner_id === myStaffId
      );
    }
    return [];
  }, [rawFeeInvoices, currentRole, currentStudent, activeStaffProfile]);

  const paymentReceipts = useMemo<FeePaymentReceipt[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'auditor') return rawPaymentReceipts;
    if ((currentRole === 'student' || currentRole === 'parent') && currentStudent) {
      return rawPaymentReceipts.filter(
        (r) =>
          r.student_id === currentStudent.id ||
          r.student_id === currentStudent.student_id ||
          r.student_name === currentStudent.name
      );
    }
    if (currentRole === 'accounts') {
      const allowedInvoiceIds = new Set(feeInvoices.map((i) => i.id));
      return rawPaymentReceipts.filter((r) => allowedInvoiceIds.has(r.invoice_id));
    }
    return [];
  }, [rawPaymentReceipts, feeInvoices, currentRole, currentStudent]);

  const attendanceRecords = useMemo<AttendanceRecord[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'exam_controller' || currentRole === 'auditor') {
      return rawAttendanceRecords;
    }
    if ((currentRole === 'student' || currentRole === 'parent') && currentStudent) {
      return rawAttendanceRecords.filter(
        (r) =>
          r.student_id === currentStudent.id ||
          r.student_id === currentStudent.student_id ||
          r.student_name === currentStudent.name
      );
    }
    if (currentRole === 'hod' || currentRole === 'faculty') {
      const myStaffId = activeStaffProfile.staffId;
      const myCourseIds = new Set(courses.map((c) => c.id));
      return rawAttendanceRecords.filter(
        (r) =>
          r.assigned_staff_id === myStaffId ||
          r.owner_id === myStaffId ||
          myCourseIds.has(r.course_id) ||
          r.marked_by === activeStaffProfile.name
      );
    }
    return [];
  }, [rawAttendanceRecords, courses, currentRole, currentStudent, activeStaffProfile]);

  const examGrades = useMemo<ExamGrade[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'exam_controller' || currentRole === 'auditor') {
      return rawExamGrades;
    }
    if ((currentRole === 'student' || currentRole === 'parent') && currentStudent) {
      // Strictly display only published examination records in Student & Parent portals
      return rawExamGrades.filter(
        (g) =>
          (g.student_id === currentStudent.id ||
            g.student_id === currentStudent.student_id ||
            g.student_name === currentStudent.name) &&
          g.is_published !== false &&
          g.publication_status !== 'Draft'
      );
    }
    if (currentRole === 'hod' || currentRole === 'faculty') {
      const myStaffId = activeStaffProfile.staffId;
      const myCourseIds = new Set(courses.map((c) => c.id));
      return rawExamGrades.filter(
        (g) =>
          g.assigned_staff_id === myStaffId ||
          g.owner_id === myStaffId ||
          myCourseIds.has(g.course_id) ||
          g.graded_by === activeStaffProfile.name
      );
    }
    return [];
  }, [rawExamGrades, courses, currentRole, currentStudent, activeStaffProfile]);

  const staffWorkTasks = useMemo<StaffWorkTask[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'auditor') return rawStaffWorkTasks;
    if (currentRole === 'student' || currentRole === 'parent') return [];
    if (currentRole === 'hod') {
      return rawStaffWorkTasks.filter(
        (t) =>
          t.department === (activeStaffProfile.department || 'School of Computing') ||
          t.assigned_staff_id === activeStaffProfile.staffId ||
          t.owner_id === activeStaffProfile.staffId
      );
    }
    const myStaffId = activeStaffProfile.staffId;
    return rawStaffWorkTasks.filter(
      (t) => t.assigned_staff_id === myStaffId || t.owner_id === myStaffId
    );
  }, [rawStaffWorkTasks, currentRole, activeStaffProfile]);

  const bookLoans = useMemo<BookLoan[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'librarian' || currentRole === 'auditor') {
      return rawBookLoans;
    }
    if ((currentRole === 'student' || currentRole === 'parent') && currentStudent) {
      return rawBookLoans.filter(
        (l) => l.borrower_id === currentStudent.id || l.borrower_id === currentStudent.student_id
      );
    }
    return rawBookLoans.filter((l) => l.borrower_id === activeStaffProfile.staffId);
  }, [rawBookLoans, currentRole, currentStudent, activeStaffProfile]);

  const leaveRequests = useMemo<LeaveRequest[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'auditor') return rawLeaveRequests;
    if (currentRole === 'hod') {
      return rawLeaveRequests.filter(
        (l) => l.department === (activeStaffProfile.department || 'School of Computing') || l.staff_id === activeStaffProfile.staffId
      );
    }
    if (currentRole === 'student' || currentRole === 'parent') return [];
    return rawLeaveRequests.filter((l) => l.staff_id === activeStaffProfile.staffId);
  }, [rawLeaveRequests, currentRole, activeStaffProfile]);

  const payrollRecords = useMemo<PayrollRecord[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'accounts' || currentRole === 'auditor') {
      return rawPayrollRecords;
    }
    if (currentRole === 'student' || currentRole === 'parent') return [];
    return rawPayrollRecords.filter((p) => p.staff_id === activeStaffProfile.staffId);
  }, [rawPayrollRecords, currentRole, activeStaffProfile]);

  const applicants = useMemo<StudentApplicant[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'hod' || currentRole === 'auditor') return rawApplicants;
    return [];
  }, [rawApplicants, currentRole]);

  const campusAssets = useMemo<CampusAsset[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'accounts' || currentRole === 'staff' || currentRole === 'auditor') {
      return rawCampusAssets;
    }
    if (currentRole === 'hod' || currentRole === 'faculty') {
      const myDepts = new Set(courses.map((c) => c.department));
      return rawCampusAssets.filter((a) => myDepts.has(a.department) || a.assigned_staff_id === activeStaffProfile.staffId);
    }
    return [];
  }, [rawCampusAssets, courses, currentRole, activeStaffProfile]);

  const accounts = useMemo<Account[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'accounts' || currentRole === 'auditor') return rawAccounts;
    return [];
  }, [rawAccounts, currentRole]);

  const ledgerEntries = useMemo<GeneralLedgerEntry[]>(() => {
    if (ADMIN_ROLES.includes(currentRole) || currentRole === 'accounts' || currentRole === 'auditor') return rawLedgerEntries;
    return [];
  }, [rawLedgerEntries, currentRole]);

  const [storedNotifications, setStoredNotifications] = useState<ERPNotification[]>(() =>
    loadFromStorage('storedNotifications', [
      {
        id: 'notif-cir-1',
        title: 'Principal Broadcast: NAAC Grade A+ Peer Team Appreciation',
        message:
          'Shivaji College secures NAAC Grade A+ (CGPA 3.42) & NIRF #18 National Rank. Special Convocation & Research Symposium scheduled at Jijabai Auditorium.',
        timestamp: '1 hour ago',
        read: false,
        type: 'info',
        category: 'circular',
        priority: 'high',
        reference_code: 'SHIVAJI/PRIN/2026/088',
        action_label: 'View Excellence Card',
        action_workspace: 'desk',
      },
    ])
  );

  const [activeWorkspace, setActiveWorkspaceState] = useState<ERPWorkspace>('desk');
  const [activeModuleSubTab, setActiveModuleSubTab] = useState<string | null>(null);
  const [studentManagementSubView, setStudentManagementSubView] = useState<StudentManagementSubView>('all_students');
  const [bulkEditSubView, setBulkEditSubView] = useState<BulkEditSubView>('inline_grid');
  const [activeDocType, setActiveDocType] = useState<string | null>(null);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [isAwesomebarOpen, setIsAwesomebarOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [printPreviewDoc, setPrintPreviewDoc] = useState<{ type: string; data: any } | null>(null);

  const setActiveWorkspace = (ws: ERPWorkspace) => {
    setActiveWorkspaceState(ws);
    if (ws !== activeWorkspace) {
      setActiveModuleSubTab(null);
    }
  };

  const navigateToModuleSubTab = (ws: ERPWorkspace, subTab?: string | null) => {
    setActiveWorkspaceState(ws);
    setActiveModuleSubTab(subTab ?? null);
    setActiveDocType(null);
    setActiveDocId(null);
    setIsMobileSidebarOpen(false);
  };

  const activeModuleTheme = useMemo<ModuleThemeConfig>(() => {
    const themeId: ModuleThemeId = resolveModuleThemeId(activeWorkspace, activeModuleSubTab);
    return MODULE_THEMES[themeId] || MODULE_THEMES.dashboard;
  }, [activeWorkspace, activeModuleSubTab]);

  useLayoutEffect(() => {
    applyThemeTokensToDOM(activeModuleTheme, themeMode);
  }, [activeModuleTheme, themeMode]);

  // Role-scoped Student Login Accounts, Import Jobs, Bulk Edit Jobs, Notification Campaigns, and Student Assignments
  const studentLoginAccounts = useMemo<StudentLoginAccount[]>(() => {
    if (canManageStudentsAdmin || canBulkEditStudents) {
      return rawStudentLoginAccounts.filter(
        (acc) => !acc.organization_id || acc.organization_id === activeOrganizationId
      );
    }
    if (currentRole === 'student' && currentStudent) {
      return rawStudentLoginAccounts.filter(
        (acc) => acc.student_id === currentStudent.student_id || acc.student_doc_id === currentStudent.id
      );
    }
    return [];
  }, [rawStudentLoginAccounts, canManageStudentsAdmin, canBulkEditStudents, activeOrganizationId, currentRole, currentStudent]);

  const studentImportJobs = useMemo<StudentImportJob[]>(() => {
    if (canManageStudentsAdmin) {
      return rawStudentImportJobs.filter(
        (job) => !job.organization_id || job.organization_id === activeOrganizationId
      );
    }
    return [];
  }, [rawStudentImportJobs, canManageStudentsAdmin, activeOrganizationId]);

  const bulkStudentEditJobs = useMemo<BulkStudentEditJob[]>(() => {
    if (canBulkEditStudents || currentRole === 'auditor') {
      return rawBulkStudentEditJobs.filter(
        (job) => !job.organization_id || job.organization_id === activeOrganizationId
      );
    }
    return [];
  }, [rawBulkStudentEditJobs, canBulkEditStudents, currentRole, activeOrganizationId]);

  const notificationCampaigns = useMemo<NotificationCampaign[]>(() => {
    if (canSendTargetedNotifications || currentRole === 'auditor') {
      return rawNotificationCampaigns.filter(
        (c) => !c.organization_id || c.organization_id === activeOrganizationId
      );
    }
    if ((currentRole === 'student' || currentRole === 'parent') && currentStudent) {
      return rawNotificationCampaigns.filter((c) =>
        c.deliveries.some(
          (d) => d.recipient_id === currentStudent.id || d.recipient_code === currentStudent.student_id
        )
      );
    }
    if (currentRole === 'faculty') {
      return rawNotificationCampaigns.filter((c) =>
        c.deliveries.some(
          (d) => d.recipient_code === activeStaffProfile.staffId || d.recipient_name === activeStaffProfile.name
        )
      );
    }
    return rawNotificationCampaigns;
  }, [rawNotificationCampaigns, canSendTargetedNotifications, currentRole, currentStudent, activeStaffProfile, activeOrganizationId]);

  const studentAssignments = useMemo<StudentAssignment[]>(() => {
    if (currentRole === 'student' && currentStudent) {
      const myCourseIds = new Set(courses.map((c) => c.id));
      return rawStudentAssignments.filter(
        (asg) => myCourseIds.has(asg.course_id) || asg.department === currentStudent.department
      );
    }
    return rawStudentAssignments;
  }, [rawStudentAssignments, courses, currentRole, currentStudent]);

  // Sync to localStorage
  useEffect(() => saveToStorage('university', university), [university]);
  useEffect(() => saveToStorage('students', rawStudents), [rawStudents]);
  useEffect(() => saveToStorage('courses', rawCourses), [rawCourses]);
  useEffect(() => saveToStorage('programs', programs), [programs]);
  useEffect(() => saveToStorage('applicants', rawApplicants), [rawApplicants]);
  useEffect(() => saveToStorage('faculty', rawFaculty), [rawFaculty]);
  useEffect(() => saveToStorage('campusAssets', rawCampusAssets), [rawCampusAssets]);
  useEffect(() => saveToStorage('feeInvoices', rawFeeInvoices), [rawFeeInvoices]);
  useEffect(() => saveToStorage('accounts', rawAccounts), [rawAccounts]);
  useEffect(() => saveToStorage('ledgerEntries', rawLedgerEntries), [rawLedgerEntries]);
  useEffect(() => saveToStorage('attendanceRecords', rawAttendanceRecords), [rawAttendanceRecords]);
  useEffect(() => saveToStorage('adminOfficers', adminOfficers), [adminOfficers]);
  useEffect(() => saveToStorage('examGrades', rawExamGrades), [rawExamGrades]);
  useEffect(() => saveToStorage('paymentReceipts', rawPaymentReceipts), [rawPaymentReceipts]);
  useEffect(() => saveToStorage('academicDeadlines', academicDeadlines), [academicDeadlines]);
  useEffect(() => saveToStorage('staffWorkTasks', rawStaffWorkTasks), [rawStaffWorkTasks]);
  useEffect(() => saveToStorage('libraryBooks', libraryBooks), [libraryBooks]);
  useEffect(() => saveToStorage('bookLoans', rawBookLoans), [rawBookLoans]);
  useEffect(() => saveToStorage('hostelRooms', hostelRooms), [hostelRooms]);
  useEffect(() => saveToStorage('transportRoutes', transportRoutes), [transportRoutes]);
  useEffect(() => saveToStorage('placementDrives', placementDrives), [placementDrives]);
  useEffect(() => saveToStorage('leaveRequests', rawLeaveRequests), [rawLeaveRequests]);
  useEffect(() => saveToStorage('payrollRecords', rawPayrollRecords), [rawPayrollRecords]);
  useEffect(() => saveToStorage('auditLogs', auditLogs), [auditLogs]);
  useEffect(() => saveToStorage('studentLoginAccounts', rawStudentLoginAccounts), [rawStudentLoginAccounts]);
  useEffect(() => saveToStorage('studentImportJobs', rawStudentImportJobs), [rawStudentImportJobs]);
  useEffect(() => saveToStorage('studentAssignments', rawStudentAssignments), [rawStudentAssignments]);
  useEffect(() => saveToStorage('notificationTemplates', notificationTemplates), [notificationTemplates]);
  useEffect(() => saveToStorage('notificationCampaigns', rawNotificationCampaigns), [rawNotificationCampaigns]);
  useEffect(() => saveToStorage('bulkStudentEditJobs', rawBulkStudentEditJobs), [rawBulkStudentEditJobs]);
  useEffect(() => saveToStorage('classAllocations', classAllocations), [classAllocations]);
  useEffect(() => saveToStorage('attendanceCorrections', attendanceCorrections), [attendanceCorrections]);
  useEffect(() => saveToStorage('photoApprovals', photoApprovals), [photoApprovals]);
  useEffect(() => saveToStorage('storedNotifications', storedNotifications), [storedNotifications]);
  useEffect(() => saveToStorage('readAlertIds', readAlertIds), [readAlertIds]);
  useEffect(() => saveToStorage('dismissedAlertIds', dismissedAlertIds), [dismissedAlertIds]);
  useEffect(() => saveToStorage('currentRole', currentRole), [currentRole]);
  useEffect(() => saveToStorage('activeStudentId', activeStudentId), [activeStudentId]);
  useEffect(() => saveToStorage('principalCirculars', principalCirculars), [principalCirculars]);
  useEffect(() => saveToStorage('activeStaffProfile', activeStaffProfile), [activeStaffProfile]);
  useEffect(() => saveToStorage('isAuthenticated', isAuthenticated), [isAuthenticated]);

  const computeDaysUntil = (dateStr: string): number => {
    const refNow = new Date('2026-10-26T00:00:00');
    const target = new Date(dateStr + 'T00:00:00');
    if (isNaN(target.getTime())) return 7;
    return Math.round((target.getTime() - refNow.getTime()) / 86400000);
  };

  // Live Computed + Stored Notifications Engine tailored to Active Role
  const notifications = useMemo<ERPNotification[]>(() => {
    const readSet = new Set(readAlertIds);
    const dismissedSet = new Set(dismissedAlertIds);
    const liveAlerts: ERPNotification[] = [];

    feeInvoices.forEach((inv) => {
      if (
        inv.status === 'Paid' ||
        inv.status === 'Verified / Paid' ||
        inv.status === 'Refunded' ||
        inv.status === 'Cancelled' ||
        inv.outstanding_amount <= 0
      ) {
        return;
      }
      if (
        (currentRole === 'student' || currentRole === 'parent') &&
        inv.status === 'Payment Submitted / Pending Verification'
      ) {
        return;
      }

      if (currentRole === 'student' || currentRole === 'parent') {
        const isMyInvoice =
          inv.student_id === activeStudentId ||
          inv.student_id === currentStudent?.id ||
          inv.student_id === currentStudent?.student_id ||
          inv.student_name === currentStudent?.name;
        if (!isMyInvoice) return;
      }

      const alertId = `auto-fee-${inv.id}-${inv.status}`;
      if (dismissedSet.has(alertId)) return;

      const daysDiff = computeDaysUntil(inv.due_date);
      const isOverdue = inv.status === 'Overdue' || daysDiff < 0;

      liveAlerts.push({
        id: alertId,
        title: isOverdue
          ? `Overdue College Fee: ₹${inv.outstanding_amount.toLocaleString('en-IN')}`
          : `Upcoming Fee Due: ₹${inv.outstanding_amount.toLocaleString('en-IN')}`,
        message: `${inv.student_name} (${inv.name}) • ${inv.semester}. ${
          isOverdue
            ? `Past due since ${inv.due_date}. Immediate clearance required.`
            : `Due on ${inv.due_date} (${daysDiff === 0 ? 'Due Today' : `in ${daysDiff} days`}).`
        }`,
        timestamp: isOverdue ? `Overdue (${Math.abs(daysDiff)}d)` : `Due in ${Math.max(0, daysDiff)}d`,
        read: readSet.has(alertId),
        type: isOverdue ? 'alert' : 'warning',
        category: 'fee',
        priority: isOverdue ? 'critical' : 'high',
        due_date: inv.due_date,
        days_remaining: daysDiff,
        amount: inv.outstanding_amount,
        student_id: inv.student_id,
        reference_code: inv.name,
        action_label:
          currentRole === 'student' || currentRole === 'parent'
            ? `Pay ₹${inv.outstanding_amount.toLocaleString('en-IN')} Now`
            : 'Open Fee Invoice',
        action_workspace: 'fees',
        action_doc_type: 'Fee Invoice',
        action_doc_id: inv.id,
        is_auto_generated: true,
      });
    });

    academicDeadlines.forEach((dl) => {
      const alertId = `auto-dl-${dl.id}`;
      if (dismissedSet.has(alertId)) return;

      const daysDiff = computeDaysUntil(dl.due_date);
      const isCircular = dl.category === 'circular';

      liveAlerts.push({
        id: alertId,
        title: dl.title,
        message: `${dl.description} (${dl.venue_or_portal || dl.department})`,
        timestamp:
          daysDiff < 0
            ? `${Math.abs(daysDiff)}d ago`
            : daysDiff === 0
            ? 'Due Today'
            : `In ${daysDiff} days`,
        read: readSet.has(alertId),
        type: dl.priority === 'critical' ? 'alert' : dl.priority === 'high' ? 'warning' : 'info',
        category: isCircular ? 'circular' : dl.category === 'fee' ? 'fee' : 'deadline',
        priority: dl.priority,
        due_date: dl.due_date,
        days_remaining: daysDiff,
        reference_code: dl.reference_code,
        action_label: dl.action_label || 'View Schedule',
        action_workspace: dl.action_workspace || 'academics',
        action_doc_type: dl.action_doc_type || null,
        action_doc_id: null,
        is_auto_generated: true,
      });
    });

    students.forEach((stu) => {
      const rate = stu.attendance_rate ?? 95;
      if (rate >= 75) return;

      if (currentRole === 'student' || currentRole === 'parent') {
        const isMe = stu.id === activeStudentId || stu.student_id === activeStudentId;
        if (!isMe) return;
      } else if (currentRole === 'accounts') {
        return;
      }

      const alertId = `auto-att-${stu.id}`;
      if (dismissedSet.has(alertId)) return;

      liveAlerts.push({
        id: alertId,
        title: `DU Attendance Shortage Alert (${rate.toFixed(1)}%)`,
        message: `${stu.name} (${stu.student_id}) is below the mandatory 75.0% University of Delhi examination eligibility threshold in ${stu.program}.`,
        timestamp: 'Live Monitor',
        read: readSet.has(alertId),
        type: 'alert',
        category: 'attendance',
        priority: 'critical',
        student_id: stu.id,
        reference_code: `DU-ORD-VIII-${stu.student_id}`,
        action_label: currentRole === 'student' || currentRole === 'parent' ? 'Check Attendance' : 'Mark / Review Roll Call',
        action_workspace: 'students',
        action_doc_type: 'Student',
        action_doc_id: stu.id,
        is_auto_generated: true,
      });
    });

    // Inject targeted Notification Campaigns into the live in-app alert stream for matched recipients
    rawNotificationCampaigns.forEach((cmp) => {
      if (!cmp.channels.includes('in_app')) return;
      const alertId = `cmp-alert-${cmp.id}`;
      if (dismissedSet.has(alertId)) return;

      let matchedDelivery: NotificationRecipientDelivery | undefined;
      if ((currentRole === 'student' || currentRole === 'parent') && currentStudent) {
        matchedDelivery = cmp.deliveries.find(
          (d) => d.recipient_id === currentStudent.id || d.recipient_code === currentStudent.student_id
        );
        if (!matchedDelivery) return;
      } else if (currentRole === 'faculty') {
        matchedDelivery = cmp.deliveries.find(
          (d) => d.recipient_code === activeStaffProfile.staffId || d.recipient_name === activeStaffProfile.name
        );
        if (!matchedDelivery) return;
      } else if (!canSendTargetedNotifications && currentRole !== 'auditor') {
        return;
      }

      const isAcked = matchedDelivery?.read_status === 'Acknowledged' || readSet.has(alertId);

      liveAlerts.push({
        id: alertId,
        title: `[${cmp.category}] ${cmp.title}`,
        message: `${cmp.message} • Targets: ${cmp.target_departments.join(', ')} (${cmp.total_recipients} recipients)`,
        timestamp: cmp.created_at,
        read: isAcked,
        type: cmp.priority === 'critical' ? 'alert' : cmp.priority === 'high' ? 'warning' : 'info',
        category: cmp.category === 'Fee & Scholarship' ? 'fee' : cmp.category === 'Attendance Warning' ? 'attendance' : 'circular',
        priority: cmp.priority,
        reference_code: cmp.campaign_code,
        action_label: cmp.action_label || 'Open Notification Center',
        action_workspace: cmp.action_workspace || 'notifications',
        action_doc_type: 'NotificationCampaign',
        action_doc_id: cmp.id,
        is_auto_generated: true,
      });
    });

    const persisted = storedNotifications
      .filter((n) => !dismissedSet.has(n.id))
      .map((n) => ({
        ...n,
        read: n.read || readSet.has(n.id),
        category: n.category || 'system',
      }));

    return [...persisted, ...liveAlerts];
  }, [
    feeInvoices,
    academicDeadlines,
    students,
    rawNotificationCampaigns,
    storedNotifications,
    currentRole,
    activeStudentId,
    currentStudent,
    activeStaffProfile,
    canSendTargetedNotifications,
    readAlertIds,
    dismissedAlertIds,
  ]);

  const addNotification = (
    title: string,
    message: string,
    type: ERPNotification['type'] = 'info',
    extra?: Partial<ERPNotification>
  ) => {
    const notif: ERPNotification = {
      id: 'notif-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
      title,
      message,
      timestamp: 'Just now',
      read: false,
      type,
      category: extra?.category || 'system',
      ...extra,
    };
    setStoredNotifications((prev) => [notif, ...prev]);
  };

  const createAcademicDeadline = (deadlineData: Omit<AcademicDeadline, 'id'>): AcademicDeadline => {
    const newDeadline: AcademicDeadline = {
      ...deadlineData,
      id: 'dl-' + Date.now(),
    };
    setAcademicDeadlines((prev) => [newDeadline, ...prev]);
    addNotification(
      `New ${deadlineData.category === 'circular' ? 'Principal Circular' : 'Academic Deadline'} Published`,
      `${newDeadline.title} (${newDeadline.reference_code}) scheduled for ${newDeadline.due_date}.`,
      deadlineData.priority === 'critical' ? 'alert' : 'info',
      {
        category: deadlineData.category === 'circular' ? 'circular' : deadlineData.category === 'fee' ? 'fee' : 'deadline',
        priority: deadlineData.priority,
        due_date: newDeadline.due_date,
        reference_code: newDeadline.reference_code,
        action_label: newDeadline.action_label || 'Open Module',
        action_workspace: newDeadline.action_workspace || 'desk',
      }
    );
    return newDeadline;
  };

  const deleteAcademicDeadline = (id: string) => {
    setAcademicDeadlines((prev) => prev.filter((d) => d.id !== id));
  };

  const broadcastCircular = (params: {
    title: string;
    message: string;
    due_date?: string;
    priority: 'critical' | 'high' | 'normal';
    department?: string;
    target_roles?: UserRole[];
    action_workspace?: ERPWorkspace;
  }) => {
    const refCode = `SHIVAJI/PRIN/CIR/${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const dueDate = params.due_date || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];

    const newDeadline: AcademicDeadline = {
      id: 'dl-cir-' + Date.now(),
      reference_code: refCode,
      title: params.title,
      description: params.message,
      due_date: dueDate,
      category: 'circular',
      department: params.department || 'All Departments',
      priority: params.priority,
      target_roles: params.target_roles || ['principal', 'accounts', 'faculty', 'student'],
      venue_or_portal: 'Shivaji College Official Notice Board',
      issued_by: 'Office of the Principal, Shivaji College',
      action_workspace: params.action_workspace || 'desk',
      action_label: 'View Notice',
    };

    setAcademicDeadlines((prev) => [newDeadline, ...prev]);
    logAuditAction('CIRCULAR_BROADCAST', 'Communication', refCode, `Broadcasted circular: ${params.title}`);
    addNotification(
      `Official Circular: ${params.title}`,
      `${params.message} [Ref: ${refCode}]`,
      params.priority === 'critical' ? 'alert' : 'info',
      {
        category: 'circular',
        priority: params.priority,
        due_date: dueDate,
        reference_code: refCode,
        action_label: 'Acknowledge Notice',
        action_workspace: params.action_workspace || 'desk',
      }
    );
  };

  // KPIs
  const kpis = useMemo(() => {
    const totalStudentsEnrolled = students.filter((s) => s.status === 'Enrolled').length;
    const totalTuitionBilled = feeInvoices
      .filter((inv) => inv.docstatus === 'Submitted' && inv.status !== 'Cancelled')
      .reduce((sum, inv) => sum + inv.grand_total, 0);
    const outstandingTuitionDues = feeInvoices
      .filter(
        (inv) =>
          inv.docstatus === 'Submitted' &&
          inv.status !== 'Cancelled' &&
          inv.status !== 'Paid' &&
          inv.status !== 'Verified / Paid' &&
          inv.status !== 'Refunded'
      )
      .reduce((sum, inv) => sum + inv.outstanding_amount, 0);
    const totalFacultyCount = faculty.length;
    const totalAssetsValuation = campusAssets.reduce((sum, a) => sum + a.valuation, 0);
    const openApplicationsCount = applicants.filter(
      (a) => a.status === 'Applied' || a.status === 'Under Review' || a.status === 'Accepted'
    ).length;
    const campusAttendanceRate = calculateAttendanceRate(attendanceRecords);

    return {
      totalStudentsEnrolled,
      totalTuitionBilled,
      outstandingTuitionDues,
      totalFacultyCount,
      totalAssetsValuation,
      openApplicationsCount,
      coursesCount: courses.length,
      campusAttendanceRate,
    };
  }, [students, feeInvoices, faculty, campusAssets, applicants, courses, attendanceRecords]);

  // Super Admin Feature Control Center Helpers & Live Sync
  useEffect(() => {
    saveToStorage('featureFlags', featureFlags);
  }, [featureFlags]);

  useEffect(() => {
    saveToStorage('featureSnapshots', featureSnapshots);
  }, [featureSnapshots]);

  useEffect(() => {
    saveToStorage('featureAuditLogs', featureAuditLogs);
  }, [featureAuditLogs]);

  // Fetch initial authoritative config from backend & listen to Firestore real-time updates
  useEffect(() => {
    let mounted = true;
    fetch('/api/feature-control/config')
      .then(async (res) => {
        if (!mounted) return;
        if (res.status === 503) {
          setConfigLoadFailed(true);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data.flags) {
            setFeatureFlags(normalizeFeatureFlagsMap(data.flags));
          }
          if (Array.isArray(data.snapshots) && data.snapshots.length > 0) {
            setFeatureSnapshots(data.snapshots);
          }
          if (Array.isArray(data.auditLogs) && data.auditLogs.length > 0) {
            setFeatureAuditLogs(data.auditLogs);
          }
          setConfigLoadFailed(false);
        }
      })
      .catch(() => {
        // Offline local fallback keeps normalized featureFlags
      });

    let unsubFirestore: (() => void) | undefined;
    try {
      const cfgDocRef = doc(db, 'feature_control_config', 'global_matrix');
      unsubFirestore = onSnapshot(
        cfgDocRef,
        (snap) => {
          if (!mounted) return;
          if (snap.exists()) {
            const docData = snap.data();
            if (docData?.flags) {
              setFeatureFlags(normalizeFeatureFlagsMap(docData.flags));
            }
          }
        },
        () => {
          // Ignore permission/offline listener errors when unauthenticated
        }
      );
    } catch {
      // Safe fallback
    }

    return () => {
      mounted = false;
      if (unsubFirestore) unsubFirestore();
    };
  }, []);

  const isFeatureEnabled = (featureId: string): boolean => {
    return isFeatureOperational(featureId, featureFlags, { configLoadFailed });
  };

  const isFeatureVisible = (featureId: string, roleOverride?: UserRole | FeatureRoleGroup): boolean => {
    return isFeatureVisibleForRole(featureId, roleOverride || currentRole, featureFlags);
  };

  const canExecuteFeature = (
    featureId: string,
    roleOverride?: UserRole
  ): { allowed: boolean; code: 200 | 403 | 503; message: string } => {
    return canRoleExecuteFeatureAction(featureId, roleOverride || currentRole, featureFlags, {
      configLoadFailed,
    });
  };

  const enforceFeatureGuard = (featureId: string): boolean => {
    const check = canExecuteFeature(featureId, currentRole);
    if (!check.allowed) {
      addNotification(
        check.code === 503 ? 'Feature Currently Unavailable' : 'Access Restricted',
        check.message || FRIENDLY_FEATURE_UNAVAILABLE_MESSAGE,
        check.code === 503 ? 'warning' : 'alert'
      );
      return false;
    }
    return true;
  };

  const moduleDiagnostics = useMemo(() => {
    return runExhaustiveModuleDiagnostics({
      students: rawStudents,
      attendanceRecords: rawAttendanceRecords,
      examGrades: rawExamGrades,
      feeInvoices: rawFeeInvoices,
      paymentReceipts: rawPaymentReceipts,
      featureFlags,
    });
  }, [rawStudents, rawAttendanceRecords, rawExamGrades, rawFeeInvoices, rawPaymentReceipts, featureFlags]);

  const setSimulateConfigLoadFailure = async (simulate: boolean): Promise<void> => {
    if (currentRole !== 'super_admin') {
      addNotification('Super Admin Required', 'Only the Super Admin can run fail-closed configuration resilience drills.', 'alert');
      return;
    }
    setConfigLoadFailed(simulate);
    try {
      await fetch('/api/feature-control/simulate-failure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorRole: currentRole, simulateFailure: simulate }),
      });
    } catch {
      // Local state already updated
    }
    addNotification(
      simulate ? 'Fail-Closed Simulation Active' : 'Normal Configuration Restored',
      simulate
        ? 'Simulating configuration load failure: all non-core protected actions fail closed (503) while Super Admin recovery remains active.'
        : 'Feature configuration matrix restored to normal operation.',
      simulate ? 'warning' : 'success'
    );
  };

  const updateFeatureControls = async (params: {
    updates: Array<{
      featureId: string;
      enabled?: boolean;
      visible?: boolean;
      roleVisibility?: Partial<Record<FeatureRoleGroup, boolean>>;
      maintenanceUntil?: string | null;
    }>;
    reason?: string;
    createSnapshotLabel?: string;
  }): Promise<{ success: boolean; message: string }> => {
    const actorEmail = firebaseUserEmail || (currentRole === 'super_admin' ? 'Samarthjais07@gmail.com' : 'staff@shivaji.du.ac.in');
    const validation = validateAndApplyFeatureControlUpdates({
      actorRole: currentRole,
      actorId: activeStaffProfile.staffId || 'DU-SUPER-ADMIN-01',
      actorName: activeStaffProfile.name || 'Super Administrator',
      actorEmail,
      currentFlags: featureFlags,
      updates: params.updates,
      reason: params.reason,
    });

    if (!validation.authorized || !validation.updatedFlags) {
      const errMsg = validation.error || 'Feature control update rejected.';
      addNotification('Feature Control Update Blocked', errMsg, 'alert');
      return { success: false, message: errMsg };
    }

    try {
      const resp = await fetch('/api/feature-control/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorId: activeStaffProfile.staffId || 'DU-SUPER-ADMIN-01',
          actorName: activeStaffProfile.name || 'Super Administrator',
          actorEmail,
          updates: params.updates,
          reason: params.reason,
          createSnapshotLabel: params.createSnapshotLabel,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.flags) setFeatureFlags(normalizeFeatureFlagsMap(data.flags));
        if (Array.isArray(data.snapshots)) setFeatureSnapshots(data.snapshots);
      }
    } catch {
      // Offline resilient fallback
    }

    setFeatureFlags(validation.updatedFlags);

    if (params.createSnapshotLabel || (validation.changes && validation.changes.length >= 2)) {
      const newSnap: FeatureConfigurationSnapshot = {
        id: 'snap-' + Date.now(),
        snapshotCode: `CFG-SNAP-2026-${String(featureSnapshots.length + 1).padStart(3, '0')}`,
        label: params.createSnapshotLabel || `Pre-update checkpoint (${validation.changes?.length || 1} changes)`,
        createdBy: `${activeStaffProfile.name} (${actorEmail})`,
        createdAt: new Date().toISOString(),
        reason: params.reason || 'Automatic configuration checkpoint before Super Admin update.',
        flags: JSON.parse(JSON.stringify(featureFlags)),
      };
      setFeatureSnapshots((prev) => [newSnap, ...prev].slice(0, 35));
    }

    if (validation.auditEntry) {
      setFeatureAuditLogs((prev) => [validation.auditEntry!, ...prev]);
      logAuditAction(
        'FEATURE_CONTROL_UPDATED',
        'Feature Control Center',
        validation.auditEntry.id,
        `${validation.auditEntry.summary} | Reason: ${validation.auditEntry.reason}`,
        'critical'
      );
      void writeFeatureConfigToFirestore(validation.updatedFlags, validation.auditEntry);
    }

    const msg = validation.auditEntry?.summary || 'Feature configuration updated and propagated across active sessions.';
    addNotification('Feature Control Center Updated', msg, 'success');
    return { success: true, message: msg };
  };

  const resetModuleFeatures = async (
    category: FeatureCategoryName | 'ALL',
    reason?: string
  ): Promise<{ success: boolean; message: string }> => {
    if (currentRole !== 'super_admin') {
      const msg = 'Forbidden: Only Super Admin can reset module feature configurations.';
      addNotification('Super Admin Required', msg, 'alert');
      return { success: false, message: msg };
    }

    const defaults = buildDefaultFeatureFlagsMap();
    const updates = Object.values(defaults)
      .filter((item) => category === 'ALL' || item.category === category)
      .map((item) => ({
        featureId: item.id,
        enabled: item.enabled,
        visible: item.visible,
        roleVisibility: item.roleVisibility,
        maintenanceUntil: null,
      }));

    try {
      await fetch('/api/feature-control/reset-module', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorId: activeStaffProfile.staffId,
          actorName: activeStaffProfile.name,
          actorEmail: firebaseUserEmail || 'Samarthjais07@gmail.com',
          category,
          reason: reason || `Reset ${category} to institutional defaults`,
        }),
      });
    } catch {
      // Fallback
    }

    return updateFeatureControls({
      updates,
      reason: reason || `Reset ${category === 'ALL' ? 'all ERP modules' : category} to default operational state`,
      createSnapshotLabel: `Before resetting ${category}`,
    });
  };

  const restoreFeatureSnapshot = async (
    snapshotId: string,
    reason?: string
  ): Promise<{ success: boolean; message: string }> => {
    if (currentRole !== 'super_admin') {
      const msg = 'Forbidden: Only Super Admin can restore configuration snapshots.';
      addNotification('Super Admin Required', msg, 'alert');
      return { success: false, message: msg };
    }
    const snap = featureSnapshots.find((s) => s.id === snapshotId || s.snapshotCode === snapshotId);
    if (!snap) {
      return { success: false, message: 'Snapshot not found.' };
    }

    const restored = normalizeFeatureFlagsMap(snap.flags);
    setFeatureFlags(restored);

    try {
      await fetch('/api/feature-control/restore-snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorId: activeStaffProfile.staffId,
          actorName: activeStaffProfile.name,
          actorEmail: firebaseUserEmail || 'Samarthjais07@gmail.com',
          snapshotId: snap.id,
          reason: reason || `Restored snapshot ${snap.snapshotCode}`,
        }),
      });
    } catch {
      // Fallback
    }

    const snapCode = snap.snapshotCode || snap.versionLabel || snap.id;
    const snapLabel = snap.label || snap.versionLabel || snap.id;
    const auditEntry: FeatureControlAuditEntry = {
      id: `fca-restore-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actorId: activeStaffProfile.staffId,
      actorName: activeStaffProfile.name,
      actorRole: currentRole,
      actorEmail: firebaseUserEmail || 'Samarthjais07@gmail.com',
      action: 'SNAPSHOT_RESTORE',
      actionType: 'SNAPSHOT_RESTORED',
      reason: reason || `Restored configuration snapshot ${snapCode} (${snapLabel})`,
      changes: [],
      summary: `Restored configuration snapshot ${snapCode}: ${snapLabel}`,
    };

    setFeatureAuditLogs((prev) => [auditEntry, ...prev]);
    logAuditAction('FEATURE_SNAPSHOT_RESTORED', 'Feature Control Center', snapCode, auditEntry.summary, 'critical');
    void writeFeatureConfigToFirestore(restored, auditEntry);
    addNotification('Snapshot Restored', `Restored ${snapCode} (${snapLabel}).`, 'success');
    return { success: true, message: auditEntry.summary };
  };

  // Student Actions (Fixed deterministic ID bug + Firestore CRUD Audit Logging)
  const createStudent = (studentData: Omit<Student, 'id' | 'outstanding_fees'>): Student => {
    if (!enforceFeatureGuard('module.student_management')) {
      return rawStudents[0];
    }
    if (!canEditOverall) {
      addNotification('Access Denied', 'Only authorized Administrators can enroll new students.', 'alert');
      return rawStudents[0];
    }
    const requestedCode = (studentData.student_id || '').trim().toUpperCase();
    if (
      requestedCode &&
      !LEGACY_DEMO_STUDENT_IDS.has(requestedCode) &&
      (rawStudents.some((s) => s.student_id.toUpperCase() === requestedCode) ||
        rawStudentLoginAccounts.some((a) => a.student_id.toUpperCase() === requestedCode))
    ) {
      addNotification(
        'Duplicate Student ID Blocked',
        `Student ID ${requestedCode} is already assigned to an existing student. Every student must have a unique Student ID.`,
        'alert'
      );
      return rawStudents[0];
    }
    const newStudentId = 'stu-' + Date.now();
    const safeOfficialStudentCode =
      !requestedCode || LEGACY_DEMO_STUDENT_IDS.has(requestedCode)
        ? generateNextOfficialStudentId(rawStudents)
        : requestedCode;
    const newStudent: Student = enrichAuthoritativeStudentRecord({
      ...studentData,
      student_id: safeOfficialStudentCode,
      id: newStudentId,
      owner_id: newStudentId,
      outstanding_fees: 0,
      provisioning_status: 'active',
      login_status: 'pending_activation',
    });
    setStudents((prev) => [newStudent, ...prev]);
    void persistEntityMutationToFirestore('students', newStudent.id, newStudent);

    // Ensure an official StudentLoginAccount is provisioned in Pending Activation status until student sets password
    const nowTimestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const provisionedAcc: StudentLoginAccount = {
      id: 'sla-' + Date.now(),
      student_id: newStudent.student_id,
      student_doc_id: newStudent.id,
      student_name: newStudent.name,
      email: newStudent.email,
      phone: newStudent.phone,
      department: newStudent.department,
      course: newStudent.course || newStudent.program,
      semester: newStudent.semester,
      organization_id: activeOrganizationId,
      auth_uid: `uid-${newStudent.student_id.toLowerCase()}`,
      role: 'student',
      provisioning_status: 'active',
      login_status: 'pending_activation',
      activation_method: 'one_time_token',
      must_change_password: true,
      activation_sent_at: nowTimestamp,
      failed_attempts: 0,
      locked_until: null,
      created_by: `${activeStaffProfile.name} (${activeStaffProfile.staffId})`,
      created_at: nowTimestamp,
      updated_at: nowTimestamp,
    };
    setStudentLoginAccounts((prev) => {
      if (prev.some((a) => a.student_id === newStudent.student_id || a.student_doc_id === newStudent.id)) {
        return prev;
      }
      return [provisionedAcc, ...prev];
    });
    void fetch('/api/admin/students/provision-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorRole: currentRole,
        actorId: activeStaffProfile.staffId,
        actorOrgId: activeOrganizationId,
        targetOrganizationId: activeOrganizationId,
        mode: 'create_only',
        activationDelivery: 'one_time_token',
        isBulkUpload: false,
        rows: [
          {
            row_number: 1,
            student_id: newStudent.student_id,
            student_doc_id: newStudent.id,
            student_name: newStudent.name,
            email: newStudent.email,
            phone: newStudent.phone,
            department: newStudent.department,
            course: newStudent.course || newStudent.program,
            semester: newStudent.semester,
          },
        ],
      }),
    }).catch(() => {});
    logAuditAction(
      'STUDENT_ENROLLED',
      'Admissions & SIS',
      newStudent.student_id,
      `Enrolled ${newStudent.name} in ${newStudent.program} (${newStudent.semester}).`,
      'info',
      {
        action_type: 'CREATE',
        target_collection: 'students',
        target_reference: `students/${newStudent.student_id}`,
        new_value: `${newStudent.name} (${newStudent.program}, ${newStudent.semester})`,
        field_diffs: [
          { field: 'student_id', old_value: '—', new_value: newStudent.student_id },
          { field: 'name', old_value: '—', new_value: newStudent.name },
          { field: 'program', old_value: '—', new_value: newStudent.program },
          { field: 'semester', old_value: '—', new_value: newStudent.semester },
        ],
      }
    );
    addNotification('Student Enrolled', `Student ${newStudent.name} (${newStudent.student_id}) enrolled in ${newStudent.program}.`, 'success');
    return newStudent;
  };

  const updateStudent = (id: string, partial: Partial<Student>) => {
    if (!canEditStudentProfile(id)) {
      addNotification('Permission Denied', 'You are not authorized to modify this student record.', 'alert');
      return;
    }
    const existingStu = rawStudents.find((s) => s.id === id || s.student_id === id);
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    let updatedStuSnapshot: Student | null = null;
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id !== id && s.student_id !== id) return s;
        const nextFirstName = partial.first_name ?? s.first_name;
        const nextLastName = partial.last_name ?? s.last_name;
        const computedFullName =
          partial.name ||
          (partial.first_name !== undefined || partial.last_name !== undefined
            ? `${nextFirstName || ''} ${nextLastName || ''}`.trim()
            : s.name);
        const nextCourse = partial.course || partial.program || s.course || s.program;
        const enriched = enrichAuthoritativeStudentRecord({
          ...s,
          ...partial,
          name: computedFullName || s.name,
          program: nextCourse,
          course: nextCourse,
          updated_at: nowStr,
        });
        updatedStuSnapshot = enriched;
        return enriched;
      })
    );
    if (existingStu && updatedStuSnapshot) {
      const diffs = computeRecordFieldDiffs(existingStu, updatedStuSnapshot, [
        'name',
        'first_name',
        'last_name',
        'email',
        'phone',
        'department',
        'program',
        'semester',
        'section',
        'academic_year',
        'gpa',
        'standing',
        'status',
        'address',
        'guardian_name',
        'guardian_phone',
      ]);
      void persistEntityMutationToFirestore('students', existingStu.id, updatedStuSnapshot);
      logAuditAction(
        'STUDENT_RECORD_UPDATED',
        'Student Info System',
        existingStu.student_id,
        `Updated student record ${existingStu.student_id} (${diffs.length} field(s) modified).`,
        'info',
        {
          action_type: 'UPDATE',
          target_collection: 'students',
          target_reference: `students/${existingStu.student_id}`,
          field_diffs: diffs,
        }
      );
    }
    // Keep linked StudentLoginAccount synchronized
    setStudentLoginAccounts((prev) =>
      prev.map((acc) => {
        if (acc.student_doc_id !== id && acc.student_id !== id) return acc;
        return {
          ...acc,
          student_name: partial.name || acc.student_name,
          email: partial.email ? partial.email.toLowerCase().trim() : acc.email,
          department: partial.department || acc.department,
          course: partial.course || partial.program || acc.course,
          semester: partial.semester || acc.semester,
          updated_at: nowStr,
        };
      })
    );
  };

  const submitStudentPhotoForApproval = async (params: {
    student_id: string;
    photo_url: string;
    mime_type: 'image/jpeg' | 'image/png' | 'image/webp';
    file_size_bytes: number;
  }): Promise<PhotoApprovalRequest | null> => {
    if (!enforceFeatureGuard('feature.profile.photo_upload')) {
      return null;
    }
    const targetStu = rawStudents.find(
      (s) => s.id === params.student_id || s.student_id === params.student_id
    );
    if (!targetStu) {
      addNotification('Student Not Found', 'Target student record was not found.', 'alert');
      return null;
    }

    const actorId =
      currentRole === 'student'
        ? currentStudent?.student_id || activeStudentId
        : activeStaffProfile.staffId;

    const validation = validateStudentPhotoSubmission({
      actorRole: currentRole,
      actorId,
      targetStudentId: targetStu.student_id,
      photoUrl: params.photo_url,
      mimeType: params.mime_type,
      fileSizeBytes: params.file_size_bytes,
    });

    if (!validation.authorized) {
      addNotification('Photo Upload Blocked', validation.error || 'Invalid photo submission.', 'alert');
      return null;
    }

    try {
      await fetch('/api/student/photo-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorId,
          targetStudentId: targetStu.student_id,
          photoUrl: params.photo_url,
          mimeType: params.mime_type,
          fileSizeBytes: params.file_size_bytes,
        }),
      });
    } catch {
      // Offline fallback uses local validation result
    }

    const nowIso = new Date().toISOString();
    if (!validation.requiresApproval) {
      // Admin/Principal direct upload sets approved photo immediately
      setStudents((prev) =>
        prev.map((s) =>
          s.id === targetStu.id
            ? {
                ...s,
                photo_url: params.photo_url,
                pending_photo_url: undefined,
                photo_approval_status: 'Approved',
                photo_reviewed_by: `${activeStaffProfile.name} (${currentRole})`,
                photo_reviewed_at: nowIso,
              }
            : s
        )
      );
      logAuditAction(
        'STUDENT_PHOTO_APPROVED_DIRECT',
        'Student Info System',
        targetStu.student_id,
        `Admin ${activeStaffProfile.name} updated official photo for ${targetStu.name}.`
      );
      addNotification('Official Photo Updated', `Approved profile photo updated for ${targetStu.name}.`, 'success');
      return null;
    }

    const newReq: PhotoApprovalRequest = {
      id: 'pht-req-' + Date.now(),
      request_code: `PHT-REQ-2026-${Math.floor(100 + Math.random() * 900)}`,
      student_doc_id: targetStu.id,
      student_id: targetStu.student_id,
      student_name: targetStu.name,
      department: targetStu.department,
      course: targetStu.course || targetStu.program,
      semester: targetStu.semester,
      current_photo_url: targetStu.photo_url,
      proposed_photo_url: params.photo_url,
      mime_type: params.mime_type,
      file_size_bytes: params.file_size_bytes,
      submitted_by_id: actorId,
      submitted_by_role: currentRole,
      submitted_at: nowIso,
      status: 'Pending Approval',
    };

    setPhotoApprovals((prev) => [newReq, ...prev.filter((r) => r.student_id !== targetStu.student_id || r.status !== 'Pending Approval')]);
    setStudents((prev) =>
      prev.map((s) =>
        s.id === targetStu.id
          ? {
              ...s,
              // Keep existing approved photo_url intact until Admin/Principal approval!
              pending_photo_url: params.photo_url,
              photo_approval_status: 'Pending Approval',
              photo_rejection_reason: undefined,
              photo_submitted_at: nowIso,
            }
          : s
      )
    );

    logAuditAction(
      'STUDENT_PHOTO_SUBMITTED_PENDING',
      'Student Info System',
      targetStu.student_id,
      `Student ${targetStu.name} uploaded a new profile photo (${Math.round(params.file_size_bytes / 1024)} KB, ${params.mime_type}) — Pending Admin/Principal Approval.`
    );
    addNotification(
      'Photo Submitted for Approval',
      `Your uploaded photo (${newReq.request_code}) is marked "Pending Approval". Your official ID photo will update once approved by the Principal/Admin.`,
      'info'
    );
    return newReq;
  };

  const reviewStudentPhotoApproval = async (
    requestId: string,
    decision: 'Approved' | 'Rejected',
    rejectionReason?: string
  ): Promise<boolean> => {
    if (!enforceFeatureGuard('feature.profile.photo_approval')) {
      return false;
    }
    const reqItem = photoApprovals.find((r) => r.id === requestId);
    if (!reqItem) return false;
    const stu = rawStudents.find((s) => s.id === reqItem.student_doc_id || s.student_id === reqItem.student_id);
    if (!stu) return false;

    const validation = validatePhotoApprovalReview({
      actorRole: currentRole,
      decision,
      student: stu,
      request: reqItem,
      reviewerId: activeStaffProfile.staffId,
      reviewerName: activeStaffProfile.name,
      rejectionReason,
    });

    if (!validation.authorized || !validation.updatedStudent || !validation.updatedRequest) {
      addNotification('Photo Review Denied', validation.error || 'Unauthorized photo review action.', 'alert');
      return false;
    }

    setPhotoApprovals((prev) => prev.map((r) => (r.id === requestId ? validation.updatedRequest! : r)));
    setStudents((prev) => prev.map((s) => (s.id === stu.id ? validation.updatedStudent! : s)));

    logAuditAction(
      decision === 'Approved' ? 'STUDENT_PHOTO_APPROVED' : 'STUDENT_PHOTO_REJECTED',
      'Student Info System',
      stu.student_id,
      `${activeStaffProfile.name} (${currentRole}) ${decision.toLowerCase()} profile photo request ${reqItem.request_code} for ${stu.name}.`,
      decision === 'Approved' ? 'info' : 'warning',
      {
        reason: rejectionReason || 'Admin Photo Review',
        old_value: stu.photo_url || 'Default Avatar',
        new_value: decision === 'Approved' ? reqItem.proposed_photo_url : 'Rejected (Retained Official Photo)',
      }
    );

    addNotification(
      `Student Photo ${decision}`,
      `Profile photo request ${reqItem.request_code} for ${stu.name} has been ${decision.toLowerCase()}.`,
      decision === 'Approved' ? 'success' : 'warning'
    );
    return true;
  };

  const updateStudentPhoto = (studentId: string, photoUrl: string) => {
    if (!canEditStudentProfile(studentId)) {
      addNotification('Permission Denied', 'You can only update your own permitted student photo.', 'alert');
      return;
    }
    if (currentRole === 'student') {
      void submitStudentPhotoForApproval({
        student_id: studentId,
        photo_url: photoUrl,
        mime_type: 'image/jpeg',
        file_size_bytes: 245000,
      });
      return;
    }
    setStudents((prev) =>
      prev.map((s) =>
        s.id === studentId || s.student_id === studentId
          ? { ...s, photo_url: photoUrl, photo_approval_status: 'Approved', pending_photo_url: undefined }
          : s
      )
    );
    addNotification('Profile Photo Updated', 'Official student photo updated by Administrator.', 'success');
  };

  const updateStudentProfile = (studentId: string, updates: Partial<Student>) => {
    const requiredFeatureId =
      currentRole === 'student' ? 'feature.student_portal.self_contact_edit' : 'feature.student_management.directory';
    if (!enforceFeatureGuard(requiredFeatureId)) {
      return;
    }
    if (!canEditStudentProfile(studentId)) {
      addNotification('Permission Denied', 'Unauthorized attempt to modify another student record blocked.', 'alert');
      return;
    }
    const targetStu = rawStudents.find((s) => s.id === studentId || s.student_id === studentId);
    if (!targetStu) return;

    // If a student passes photo_url in updates, route it to the Pending Approval workflow instead of overwriting photo_url!
    if (currentRole === 'student' && updates.photo_url && updates.photo_url !== targetStu.photo_url) {
      void submitStudentPhotoForApproval({
        student_id: targetStu.student_id,
        photo_url: updates.photo_url,
        mime_type: 'image/jpeg',
        file_size_bytes: 250000,
      });
    }

    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    // Strict Field-Level Restriction: Students can ONLY edit permitted self-contact fields (NEVER photo_url or academic fields)
    const permittedUpdates: Partial<Student> =
      currentRole === 'student'
        ? {
            phone: updates.phone,
            address: updates.address,
            bio: updates.bio,
            emergency_contact: updates.emergency_contact,
            updated_at: nowStr,
          }
        : {
            ...updates,
            updated_at: nowStr,
          };

    // Strip undefined keys
    Object.keys(permittedUpdates).forEach((k) => {
      if ((permittedUpdates as any)[k] === undefined) {
        delete (permittedUpdates as any)[k];
      }
    });

    const nextFirst = permittedUpdates.first_name ?? targetStu.first_name;
    const nextLast = permittedUpdates.last_name ?? targetStu.last_name;
    const nextName =
      permittedUpdates.name ||
      (permittedUpdates.first_name !== undefined || permittedUpdates.last_name !== undefined
        ? `${nextFirst || ''} ${nextLast || ''}`.trim()
        : targetStu.name);
    const nextCourse = permittedUpdates.course || permittedUpdates.program || targetStu.course || targetStu.program;
    const enrichedTargetStu = linkStudentToCentralCourseRegistry(
      enrichAuthoritativeStudentRecord({
        ...targetStu,
        ...permittedUpdates,
        name: nextName || targetStu.name,
        program: nextCourse,
        course: nextCourse,
      }),
      programs,
      rawCourses
    );
    const profileDiffs = computeRecordFieldDiffs(targetStu, enrichedTargetStu, [
      'name',
      'first_name',
      'last_name',
      'email',
      'phone',
      'department',
      'program',
      'semester',
      'section',
      'academic_year',
      'gpa',
      'standing',
      'status',
      'address',
      'bio',
      'guardian_name',
      'guardian_phone',
    ]);

    const nextStudentsList = rawStudents.map((s) =>
      s.id === studentId || s.student_id === studentId ? enrichedTargetStu : s
    );
    const syncedCentral = synchronizeCentralCoursesAndAllocations({
      students: nextStudentsList,
      programs,
      courses: rawCourses,
      classAllocations,
      faculty: rawFaculty,
    });
    const finalTargetStu =
      syncedCentral.students.find((s) => s.id === targetStu.id || s.student_id === targetStu.student_id) ||
      enrichedTargetStu;

    setPrograms(syncedCentral.programs);
    setCourses(syncedCentral.courses);
    setStudents(syncedCentral.students);
    setClassAllocations(syncedCentral.classAllocations);

    void persistEntityMutationToFirestore('students', targetStu.id, finalTargetStu);
    void fetch('/api/attendance/sync-course-records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorRole: currentRole,
        actorStaffId: activeStaffProfile.staffId,
        actorOrgId: activeOrganizationId,
        targetOrganizationId: activeOrganizationId,
        students: syncedCentral.students,
        programs: syncedCentral.programs,
        courses: syncedCentral.courses,
        classAllocations: syncedCentral.classAllocations,
        studentUpdates: [
          {
            student_doc_id: targetStu.id,
            student_id: targetStu.student_id,
            updates: permittedUpdates,
          },
        ],
      }),
    }).catch(() => {});

    if (currentRole !== 'student') {
      setStudentLoginAccounts((prev) =>
        prev.map((acc) => {
          if (acc.student_doc_id !== studentId && acc.student_id !== studentId) return acc;
          return {
            ...acc,
            student_name: permittedUpdates.name || acc.student_name,
            email: permittedUpdates.email ? permittedUpdates.email.toLowerCase().trim() : acc.email,
            department: permittedUpdates.department || acc.department,
            course: permittedUpdates.course || permittedUpdates.program || acc.course,
            semester: permittedUpdates.semester || acc.semester,
            updated_at: nowStr,
          };
        })
      );
    }

    logAuditAction(
      'STUDENT_PROFILE_UPDATED',
      'Student Info System',
      targetStu.student_id,
      `Updated permitted profile fields for ${targetStu.name} (${targetStu.student_id}).`,
      'info',
      {
        action_type: 'UPDATE',
        target_collection: 'students',
        target_reference: `students/${targetStu.student_id}`,
        field_diffs: profileDiffs,
      }
    );
    addNotification('Student Profile Saved', 'Student record and profile details updated.', 'success');
  };

  // Privileged Single Student Creation + Automatic Account Provisioning (Super Admin & Principal Only)
  const provisionSingleStudent = async (params: {
    student_id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    date_of_birth?: string;
    gender?: string;
    department: string;
    course: string;
    semester: string;
    academic_year?: string;
    admission_date?: string;
    guardian_name?: string;
    guardian_phone?: string;
    address?: string;
    enrollment_status?: string;
    activation_method: 'email_reset_link' | 'one_time_token' | 'temp_credential_handoff';
    initial_password?: string;
  }): Promise<{ student: Student; account: StudentLoginAccount; ephemeralToken?: string; activationLink?: string } | null> => {
    if (!enforceFeatureGuard('feature.admissions.single_provision')) {
      return null;
    }
    if (!canManageStudentsAdmin) {
      addNotification(
        'Access Denied',
        'Only Super Admins and authorized Principals may provision student accounts.',
        'alert'
      );
      return null;
    }

    const cleanId = params.student_id.trim().toUpperCase();
    const cleanEmail = params.email.trim().toLowerCase();
    const fullName = `${params.first_name.trim()} ${params.last_name.trim()}`.trim();
    const docId = 'stu-' + Date.now();

    if (
      rawStudents.some((s) => s.student_id.toUpperCase() === cleanId || s.email.toLowerCase() === cleanEmail) ||
      rawStudentLoginAccounts.some((a) => a.student_id.toUpperCase() === cleanId || a.email.toLowerCase() === cleanEmail)
    ) {
      addNotification(
        'Duplicate Student / Account Blocked',
        `A student or login account with ID ${cleanId} or email ${cleanEmail} already exists.`,
        'warning'
      );
      return null;
    }

    let backendItem: any = null;
    try {
      const resp = await fetch('/api/admin/students/provision-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorId: activeStaffProfile.staffId,
          actorOrgId: activeOrganizationId,
          targetOrganizationId: activeOrganizationId,
          mode: 'create_only',
          activationDelivery: params.activation_method,
          isBulkUpload: false,
          rows: [
            {
              row_number: 1,
              student_id: cleanId,
              student_doc_id: docId,
              student_name: fullName,
              email: cleanEmail,
              phone: params.phone.trim() || '+91 98100 00000',
              department: params.department,
              course: params.course,
              semester: params.semester,
              initial_password: params.initial_password,
            },
          ],
        }),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        addNotification('Provisioning Rejected', errData.error || 'Failed backend student provisioning check.', 'alert');
        return null;
      }
      const result = await resp.json();
      backendItem = result.items?.[0];
    } catch {
      backendItem = {
        auth_uid: `uid-stu-${Date.now().toString(36)}`,
        provisioning_status: 'active',
        login_status: params.initial_password ? 'active' : 'pending_activation',
      };
    }

    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const authUid = backendItem?.auth_uid || `uid-stu-${Date.now().toString(36)}`;
    const resolvedLoginStatus: StudentLoginStatus =
      backendItem?.login_status === 'active' && Boolean(params.initial_password)
        ? 'active'
        : 'pending_activation';

    const newStudent: Student = {
      id: docId,
      student_id: cleanId,
      name: fullName,
      first_name: params.first_name.trim(),
      last_name: params.last_name.trim(),
      email: cleanEmail,
      phone: params.phone.trim() || '+91 98100 00000',
      date_of_birth: params.date_of_birth || '2005-05-15',
      gender: params.gender || 'Not Specified',
      program: params.course,
      course: params.course,
      department: params.department,
      semester: params.semester,
      year_level: params.semester,
      academic_year: params.academic_year || '2026-2027',
      admission_date: params.admission_date || nowStr.slice(0, 10),
      guardian_name: params.guardian_name || 'Parent / Guardian',
      guardian_phone: params.guardian_phone || '+91 98100 11111',
      address: params.address || 'New Delhi, India',
      enrollment_status: params.enrollment_status || 'Enrolled',
      status: 'Enrolled',
      standing: 'Good Standing',
      gpa: 3.8,
      credits_completed: 0,
      outstanding_fees: 0,
      advisor: 'Dr. Robert Vance',
      assigned_staff_id: 'FAC-1001',
      assigned_staff_ids: ['FAC-1001', 'BUR-DU-05'],
      owner_id: docId,
      dorm_room: 'Day Scholar / Assigned Block',
      joined_date: params.admission_date || nowStr.slice(0, 10),
      photo_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
      emergency_contact: {
        name: params.guardian_name || 'Parent / Guardian',
        relation: 'Guardian',
        phone: params.guardian_phone || '+91 98100 11111',
      },
      bio: `Matriculated ${params.course} scholar in ${params.department} (${params.academic_year || '2026-2027'}).`,
      attendance_rate: 100,
      organization_id: activeOrganizationId,
      auth_uid: authUid,
      provisioning_status: 'active',
      login_status: resolvedLoginStatus,
      created_at: nowStr,
      updated_at: nowStr,
    };

    const newAccount: StudentLoginAccount = {
      id: 'sla-' + Date.now(),
      student_id: cleanId,
      student_doc_id: docId,
      student_name: fullName,
      email: cleanEmail,
      phone: params.phone.trim() || '+91 98100 00000',
      department: params.department,
      course: params.course,
      semester: params.semester,
      organization_id: activeOrganizationId,
      auth_uid: authUid,
      role: 'student',
      provisioning_status: 'active',
      login_status: resolvedLoginStatus,
      activation_method: params.activation_method,
      must_change_password: resolvedLoginStatus !== 'active',
      has_password_configured: resolvedLoginStatus === 'active',
      activation_sent_at: nowStr,
      failed_attempts: 0,
      locked_until: null,
      created_by: `${activeStaffProfile.name} (${activeStaffProfile.staffId})`,
      created_at: nowStr,
      updated_at: nowStr,
    };

    const enrichedNewStudent = linkStudentToCentralCourseRegistry(
      enrichAuthoritativeStudentRecord(newStudent),
      programs,
      rawCourses,
      classAllocations
    );
    const syncedSingle = synchronizeCentralCoursesAndAllocations({
      students: [enrichedNewStudent, ...rawStudents],
      programs,
      courses: rawCourses,
      classAllocations,
      faculty: rawFaculty,
    });
    setPrograms(syncedSingle.programs);
    setCourses(syncedSingle.courses);
    setStudents(syncedSingle.students);
    setClassAllocations(syncedSingle.classAllocations);
    setStudentLoginAccounts((prev) => [newAccount, ...prev]);

    if (auth.currentUser) {
      try {
        await setDoc(doc(db, 'students', newStudent.id), newStudent, { merge: true });
        await setDoc(
          doc(db, 'student_accounts', newAccount.id),
          {
            ...newAccount,
            student_profile_id: newStudent.id,
            account_status: newAccount.login_status === 'active' ? 'Active' : 'Pending Activation',
          },
          { merge: true }
        );
      } catch {
        // Non-blocking if Firestore rules or offline mode apply
      }
    }

    logAuditAction(
      'STUDENT_ACCOUNT_PROVISIONED',
      'Student Management',
      cleanId,
      `Provisioned profile & Firebase Auth account (${authUid}) for ${fullName} [${params.activation_method} · Status: ${resolvedLoginStatus}].`
    );
    addNotification(
      'Student Profile & Login Account Provisioned',
      `${fullName} (${cleanId}) created with Auth UID ${authUid} (${resolvedLoginStatus === 'active' ? 'Active' : 'Pending Activation'}).`,
      'success'
    );

    return {
      student: newStudent,
      account: newAccount,
      ephemeralToken: backendItem?.ephemeral_one_time_token,
      activationLink: backendItem?.activation_link,
    };
  };

  // Resumable Bulk Student Import & Account Provisioning Engine (Chunked Batch Processing)
  const executeBulkStudentImport = async (params: {
    file_name: string;
    file_type: 'CSV' | 'XLSX';
    mode: 'create_only' | 'update_existing' | 'dry_run';
    activation_delivery: 'email_reset_link' | 'one_time_token' | 'temp_credential_handoff';
    rows: StudentImportRowData[];
    invalid_rows_report: {
      row_number: number;
      student_id: string;
      email: string;
      status: string;
      errors: string;
    }[];
    duplicate_count: number;
  }): Promise<{
    job: StudentImportJob;
    ephemeralHandoffTokens: { student_id: string; student_name: string; email: string; one_time_token: string }[];
  } | null> => {
    if (!enforceFeatureGuard('feature.admissions.bulk_upload')) {
      return null;
    }
    if (!canManageStudentsAdmin) {
      addNotification(
        'Access Denied',
        'Only Super Admins and authorized Principals can execute bulk student imports.',
        'alert'
      );
      return null;
    }

    const provisionedMap = new Map<string, any>();
    const BATCH_CHUNK_SIZE = 50;
    try {
      for (let i = 0; i < params.rows.length; i += BATCH_CHUNK_SIZE) {
        const chunk = params.rows.slice(i, i + BATCH_CHUNK_SIZE);
        const resp = await fetch('/api/admin/students/provision-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            actorRole: currentRole,
            actorId: activeStaffProfile.staffId,
            actorOrgId: activeOrganizationId,
            targetOrganizationId: activeOrganizationId,
            mode: params.mode,
            activationDelivery: params.activation_delivery,
            isBulkUpload: true,
            rows: chunk.map((r) => ({
              row_number: r.row_number,
              student_id: r.student_id,
              first_name: r.first_name,
              last_name: r.last_name,
              email: r.email,
              phone: r.phone,
              department: r.department,
              course: r.course,
              semester: r.semester,
            })),
          }),
        });
        if (!resp.ok) {
          const err = await resp.json().catch(() => ({}));
          addNotification('Bulk Import Forbidden', err.error || 'Unauthorized bulk import request.', 'alert');
          return null;
        }
        const data = await resp.json();
        (data.items || []).forEach((it: any) => {
          provisionedMap.set(String(it.student_id || '').toUpperCase(), it);
        });
      }
    } catch {
      // Offline deterministic fallback
    }

    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const createdStudents: Student[] = [];
    const createdAccounts: StudentLoginAccount[] = [];
    const updatedStudentMap = new Map<string, Partial<Student>>();
    const summaryRows: StudentImportJob['summary_rows'] = [];
    const ephemeralHandoffTokens: { student_id: string; student_name: string; email: string; one_time_token: string }[] = [];

    let newCreatedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    const batchSeenIds = new Set<string>();
    const batchSeenEmails = new Set<string>();

    params.rows.forEach((row, idx) => {
      const cleanId = (row.student_id || `STU-2026-${String(rawStudents.length + idx + 201).padStart(4, '0')}`)
        .trim()
        .toUpperCase();
      const cleanEmail = (
        row.email || `${cleanId.toLowerCase().replace(/[^a-z0-9]/g, '')}@shivaji.du.ac.in`
      )
        .trim()
        .toLowerCase();
      const rawFirstName = (row.first_name || '').trim();
      const rawLastName = (row.last_name || '').trim();
      const firstName = rawFirstName || 'Student';
      const lastName = rawLastName;
      const fullName = `${firstName} ${lastName}`.trim();

      if (batchSeenIds.has(cleanId) || batchSeenEmails.has(cleanEmail)) {
        skippedCount += 1;
        summaryRows.push({
          row_number: row.row_number,
          student_id: cleanId,
          student_name: fullName,
          email: cleanEmail,
          course: row.course || 'B.S. in Computer Science & Artificial Intelligence',
          outcome: 'Skipped (Existing)',
          auth_uid: `uid-dup-${cleanId}`,
          provisioning_status: 'active',
          details: 'Duplicate row within same upload batch skipped to prevent duplicate profile creation.',
        });
        return;
      }
      batchSeenIds.add(cleanId);
      batchSeenEmails.add(cleanEmail);

      const existingStu = rawStudents.find(
        (s) => s.student_id.toUpperCase() === cleanId || s.email.toLowerCase() === cleanEmail
      );

      if (params.mode === 'dry_run') {
        summaryRows.push({
          row_number: row.row_number,
          student_id: cleanId,
          student_name: fullName,
          email: cleanEmail,
          course: row.course,
          outcome: 'Dry-Run Valid',
          auth_uid: existingStu?.auth_uid || `uid-dryrun-${cleanId}`,
          provisioning_status: 'pending',
          details: existingStu
            ? 'Dry-run validated (existing student record detected).'
            : 'Dry-run validated (ready for new profile + Auth provisioning in Pending Activation state).',
        });
        return;
      }

      if (existingStu) {
        if (params.mode === 'update_existing') {
          updatedCount += 1;
          const preservedFirst = rawFirstName || existingStu.first_name || '';
          const preservedLast = rawLastName || existingStu.last_name || '';
          const preservedFullName =
            rawFirstName || rawLastName
              ? `${preservedFirst} ${preservedLast}`.trim()
              : existingStu.name || '';
          const nextCourseVal = (row.course || '').trim() || existingStu.course || existingStu.program;
          const nextSemVal = (row.semester || '').trim() || existingStu.semester;
          updatedStudentMap.set(existingStu.id, {
            name: preservedFullName,
            first_name: preservedFirst,
            last_name: preservedLast,
            phone: (row.phone || '').trim() || existingStu.phone,
            date_of_birth: (row.date_of_birth || '').trim() || existingStu.date_of_birth,
            gender: (row.gender || '').trim() || existingStu.gender,
            department: (row.department || '').trim() || existingStu.department,
            program: nextCourseVal,
            course: nextCourseVal,
            semester: nextSemVal,
            year_level: nextSemVal || existingStu.year_level,
            academic_year: (row.academic_year || '').trim() || existingStu.academic_year,
            admission_date: (row.admission_date || '').trim() || existingStu.admission_date,
            guardian_name: (row.guardian_name || '').trim() || existingStu.guardian_name,
            guardian_phone: (row.guardian_phone || '').trim() || existingStu.guardian_phone,
            address: (row.address || '').trim() || existingStu.address,
            enrollment_status: (row.enrollment_status || '').trim() || existingStu.enrollment_status,
            updated_at: nowStr,
          });
          summaryRows.push({
            row_number: row.row_number,
            student_id: cleanId,
            student_name: preservedFullName || fullName,
            email: cleanEmail,
            course: nextCourseVal,
            outcome: 'Updated Existing',
            auth_uid: existingStu.auth_uid || `uid-stu-${existingStu.id}`,
            provisioning_status: 'active',
            details: 'Explicit update-existing mode: updated non-blank profile fields while preserving existing values, Auth UID & history.',
          });
        } else {
          skippedCount += 1;
          summaryRows.push({
            row_number: row.row_number,
            student_id: cleanId,
            student_name: fullName,
            email: cleanEmail,
            course: row.course || existingStu.program,
            outcome: 'Skipped (Existing)',
            auth_uid: existingStu.auth_uid || `uid-stu-${existingStu.id}`,
            provisioning_status: 'active',
            details: 'Preserved existing student record (never silently overwritten during create_only import).',
          });
        }
        return;
      }

      // Create new Student + linked StudentLoginAccount (Bulk uploads ALWAYS start in 'pending_activation')
      const prov = provisionedMap.get(cleanId);
      const docId = `stu-${Date.now()}-${idx}`;
      const authUid = prov?.auth_uid || `uid-stu-${Date.now().toString(36)}-${idx}`;
      const resolvedCourse = row.course || 'B.S. in Computer Science & Artificial Intelligence';
      const resolvedDept = row.department || 'School of Computing';
      const resolvedSem = row.semester || 'Semester 1 (Freshman)';

      const newStudent: Student = {
        id: docId,
        student_id: cleanId,
        name: fullName,
        first_name: firstName,
        last_name: lastName,
        email: cleanEmail,
        phone: row.phone.trim() || '+91 98100 00000',
        date_of_birth: row.date_of_birth || '2005-06-15',
        gender: row.gender || 'Not Specified',
        program: resolvedCourse,
        course: resolvedCourse,
        department: resolvedDept,
        semester: resolvedSem,
        year_level: resolvedSem,
        academic_year: row.academic_year || '2026-2027',
        admission_date: row.admission_date || nowStr.slice(0, 10),
        guardian_name: row.guardian_name || 'Parent / Guardian',
        guardian_phone: row.guardian_phone || '+91 98100 11111',
        address: row.address || 'New Delhi, India',
        enrollment_status: row.enrollment_status || 'Enrolled',
        status: 'Enrolled',
        standing: 'Good Standing',
        gpa: 3.8,
        credits_completed: 0,
        outstanding_fees: 0,
        advisor: 'Dr. Robert Vance',
        assigned_staff_id: 'FAC-1001',
        assigned_staff_ids: ['FAC-1001', 'BUR-DU-05'],
        owner_id: docId,
        dorm_room: 'Day Scholar / Assigned Block',
        joined_date: row.admission_date || nowStr.slice(0, 10),
        photo_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
        emergency_contact: {
          name: row.guardian_name || 'Parent / Guardian',
          relation: 'Guardian',
          phone: row.guardian_phone || '+91 98100 11111',
        },
        bio: `Enrolled ${resolvedCourse} scholar in ${resolvedDept} (${row.academic_year || '2026-2027'}).`,
        attendance_rate: 100,
        organization_id: activeOrganizationId,
        auth_uid: authUid,
        provisioning_status: 'active',
        login_status: 'pending_activation',
        created_at: nowStr,
        updated_at: nowStr,
      };

      const newAccount: StudentLoginAccount = {
        id: `sla-${Date.now()}-${idx}`,
        student_id: cleanId,
        student_doc_id: docId,
        student_name: fullName,
        email: cleanEmail,
        phone: row.phone.trim() || '+91 98100 00000',
        department: resolvedDept,
        course: resolvedCourse,
        semester: resolvedSem,
        organization_id: activeOrganizationId,
        auth_uid: authUid,
        role: 'student',
        provisioning_status: 'active',
        login_status: 'pending_activation',
        activation_method: params.activation_delivery,
        must_change_password: true,
        has_password_configured: false,
        activation_sent_at: nowStr,
        failed_attempts: 0,
        locked_until: null,
        created_by: `${activeStaffProfile.name} (${activeStaffProfile.staffId})`,
        created_at: nowStr,
        updated_at: nowStr,
      };

      createdStudents.push(
        linkStudentToCentralCourseRegistry(enrichAuthoritativeStudentRecord(newStudent), programs, rawCourses)
      );
      createdAccounts.push(newAccount);
      newCreatedCount += 1;

      if (prov?.ephemeral_one_time_token) {
        ephemeralHandoffTokens.push({
          student_id: cleanId,
          student_name: fullName,
          email: cleanEmail,
          one_time_token: prov.ephemeral_one_time_token,
        });
      }

      summaryRows.push({
        row_number: row.row_number,
        student_id: cleanId,
        student_name: fullName,
        email: cleanEmail,
        course: resolvedCourse,
        outcome: 'Created & Provisioned',
        auth_uid: authUid,
        provisioning_status: 'active',
        details:
          params.activation_delivery === 'email_reset_link'
            ? 'Linked Auth UID & dispatched Firebase password-reset activation link.'
            : 'Linked Auth UID & generated unique one-time activation token (must change password on first login).',
      });
    });

    if (params.mode !== 'dry_run') {
      if (createdStudents.length > 0 || updatedStudentMap.size > 0) {
        const updatedExistingList = rawStudents.map((s) =>
          updatedStudentMap.has(s.id)
            ? enrichAuthoritativeStudentRecord({ ...s, ...updatedStudentMap.get(s.id) })
            : s
        );
        const combinedStudents = [...createdStudents, ...updatedExistingList];
        const syncedBatch = synchronizeCentralCoursesAndAllocations({
          students: combinedStudents,
          programs,
          courses: rawCourses,
          classAllocations,
          faculty: rawFaculty,
        });
        setPrograms(syncedBatch.programs);
        setCourses(syncedBatch.courses);
        setStudents(syncedBatch.students);
        setClassAllocations(syncedBatch.classAllocations);

        void fetch('/api/attendance/sync-course-records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            actorRole: currentRole,
            actorStaffId: activeStaffProfile.staffId,
            actorOrgId: activeOrganizationId,
            targetOrganizationId: activeOrganizationId,
            students: syncedBatch.students,
            programs: syncedBatch.programs,
            courses: syncedBatch.courses,
            classAllocations: syncedBatch.classAllocations,
          }),
        }).catch(() => {});
      }
      if (createdAccounts.length > 0) {
        setStudentLoginAccounts((prev) => [...createdAccounts, ...prev]);
      }
    }

    const totalRows = params.rows.length + params.invalid_rows_report.length;
    const jobCode = `IMP-DU-2026-${String(rawStudentImportJobs.length + 1).padStart(3, '0')}`;
    const newJob: StudentImportJob = {
      id: 'imp-job-' + Date.now(),
      job_code: jobCode,
      file_name: params.file_name,
      file_type: params.file_type,
      organization_id: activeOrganizationId,
      imported_by_id: activeStaffProfile.staffId,
      imported_by_name: activeStaffProfile.name,
      imported_by_role: currentRole,
      timestamp: nowStr,
      mode: params.mode,
      activation_delivery: params.activation_delivery,
      status:
        params.mode === 'dry_run'
          ? 'Dry Run Validated'
          : params.invalid_rows_report.length > 0
          ? 'Completed with Errors'
          : 'Completed',
      total_rows: totalRows,
      valid_records: params.rows.length,
      invalid_records: params.invalid_rows_report.length,
      duplicate_records: params.duplicate_count,
      existing_students: skippedCount + updatedCount,
      new_students_created: newCreatedCount,
      updated_students_count: updatedCount,
      skipped_count: skippedCount,
      failed_count: params.invalid_rows_report.length,
      error_report_rows: params.invalid_rows_report,
      summary_rows: summaryRows,
    };

    setStudentImportJobs((prev) => [newJob, ...prev]);

    if (auth.currentUser && params.mode !== 'dry_run') {
      try {
        for (const stu of createdStudents.slice(0, 25)) {
          await setDoc(doc(db, 'students', stu.id), stu, { merge: true });
        }
        for (const acc of createdAccounts.slice(0, 25)) {
          await setDoc(
            doc(db, 'student_accounts', acc.id),
            {
              ...acc,
              student_profile_id: acc.student_doc_id,
              account_status: acc.login_status === 'active' ? 'Active' : 'Pending Activation',
            },
            { merge: true }
          );
        }
        await setDoc(
          doc(db, 'student_import_jobs', newJob.id),
          {
            ...newJob,
            file_type: newJob.file_type.toLowerCase(),
            created_profiles_count: newJob.new_students_created,
            updated_profiles_count: newJob.updated_students_count,
            provisioned_accounts_count: newJob.new_students_created,
            failed_provisioning_count: newJob.failed_count,
            skipped_duplicates_count: newJob.skipped_count,
            invalid_rows_count: newJob.invalid_records,
          },
          { merge: true }
        );
      } catch {
        // Non-blocking Firestore sync
      }
    }

    logAuditAction(
      params.mode === 'dry_run' ? 'BULK_IMPORT_DRY_RUN' : 'BULK_STUDENT_IMPORT_EXECUTED',
      'Student Management',
      jobCode,
      `File ${params.file_name} (${params.mode}): ${newCreatedCount} created, ${updatedCount} updated, ${skippedCount} skipped, ${params.invalid_rows_report.length} invalid.`,
      'info',
      {
        action_type: 'BULK_IMPORT',
        target_collection: 'student_import_jobs',
        target_reference: `student_import_jobs/${jobCode}`,
        old_value: `Students Before: ${rawStudents.length}`,
        new_value: `Created: ${newCreatedCount}, Updated: ${updatedCount}, Skipped: ${skippedCount}`,
        field_diffs: [
          { field: 'new_students_created', old_value: '0', new_value: String(newCreatedCount) },
          { field: 'updated_students_count', old_value: '0', new_value: String(updatedCount) },
          { field: 'skipped_count', old_value: '0', new_value: String(skippedCount) },
          { field: 'mode', old_value: '—', new_value: params.mode },
        ],
      }
    );

    addNotification(
      params.mode === 'dry_run' ? 'Dry-Run Validation Complete' : 'Bulk Student Import Completed',
      `Job ${jobCode}: ${newCreatedCount} new students provisioned, ${updatedCount} updated, ${skippedCount} existing preserved.`,
      'success'
    );

    return { job: newJob, ephemeralHandoffTokens };
  };

  const retryFailedImportProvisioning = async (studentId: string): Promise<boolean> => {
    const res = await manageStudentLoginAccount(studentId, 'retry_provisioning');
    return res.success;
  };

  const manageStudentLoginAccount = async (
    studentId: string,
    action:
      | 'send_activation'
      | 'reset_to_pending_activation'
      | 'trigger_password_reset'
      | 'generate_one_time_token'
      | 'toggle_suspend'
      | 'unlock_account'
      | 'retry_provisioning'
  ): Promise<{ success: boolean; message: string; ephemeralToken?: string; activationLink?: string }> => {
    if (!canManageStudentsAdmin) {
      addNotification(
        'Permission Denied',
        'Only Super Admin, Principal, and authorised College Administration can manage student login accounts.',
        'alert'
      );
      return { success: false, message: 'Permission Denied' };
    }

    const targetAcc = rawStudentLoginAccounts.find(
      (a) => a.student_id === studentId || a.student_doc_id === studentId
    );
    const targetStu = rawStudents.find(
      (s) => s.student_id === studentId || s.id === studentId
    );
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

    let backendData: any = null;
    try {
      const resp = await fetch('/api/admin/students/login-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorId: activeStaffProfile.staffId,
          actorOrgId: activeOrganizationId,
          targetOrganizationId: targetAcc?.organization_id || activeOrganizationId,
          studentId: targetAcc?.student_id || targetStu?.student_id || studentId,
          studentName: targetAcc?.student_name || targetStu?.name,
          email: targetAcc?.email || targetStu?.email,
          phone: targetAcc?.phone || targetStu?.phone,
          action:
            action === 'toggle_suspend'
              ? targetAcc?.login_status === 'suspended'
                ? 'reactivate_account'
                : 'suspend_account'
              : action,
        }),
      });
      if (resp.ok) {
        backendData = await resp.json();
      }
    } catch {
      // Offline fallback
    }

    let message = 'Student login account updated.';
    let updatedLoginStatus: StudentLoginStatus | null = null;

    setStudentLoginAccounts((prev) =>
      prev.map((acc) => {
        if (acc.student_id !== studentId && acc.student_doc_id !== studentId) return acc;
        if (action === 'send_activation' || action === 'reset_to_pending_activation') {
          message =
            action === 'reset_to_pending_activation'
              ? `Reset activation status for ${acc.student_id} (${acc.email}) back to Pending Activation and generated a new Activation Code.`
              : `Activation code & instructions prepared for ${acc.email}. Account set to Pending Activation.`;
          updatedLoginStatus = 'pending_activation';
          return {
            ...acc,
            login_status: 'pending_activation',
            must_change_password: true,
            has_password_configured: false,
            activation_sent_at: nowStr,
            failed_attempts: 0,
            locked_until: null,
            updated_at: nowStr,
          };
        }
        if (action === 'trigger_password_reset') {
          message = `One-Time Password Reset OTP generated for ${acc.email}.`;
          return { ...acc, password_reset_triggered_at: nowStr, updated_at: nowStr };
        }
        if (action === 'generate_one_time_token') {
          message = `Generated cryptographic one-time activation token for ${acc.student_name}.`;
          updatedLoginStatus = 'pending_activation';
          return {
            ...acc,
            login_status: 'pending_activation',
            activation_method: 'one_time_token',
            must_change_password: true,
            has_password_configured: false,
            updated_at: nowStr,
          };
        }
        if (action === 'toggle_suspend') {
          const nextStatus: StudentLoginStatus =
            acc.login_status === 'suspended'
              ? acc.has_password_configured
                ? 'active'
                : 'pending_activation'
              : 'suspended';
          updatedLoginStatus = nextStatus;
          message =
            nextStatus === 'suspended'
              ? `Account ${acc.student_id} deactivated/suspended.`
              : `Account ${acc.student_id} restored to ${nextStatus === 'active' ? 'Active' : 'Pending Activation'}.`;
          return { ...acc, login_status: nextStatus, updated_at: nowStr };
        }
        if (action === 'unlock_account') {
          const nextStatus: StudentLoginStatus = acc.has_password_configured ? 'active' : 'pending_activation';
          updatedLoginStatus = nextStatus;
          message = `Cleared failed attempts and unlocked account ${acc.student_id}.`;
          return {
            ...acc,
            login_status: nextStatus,
            failed_attempts: 0,
            locked_until: null,
            updated_at: nowStr,
          };
        }
        if (action === 'retry_provisioning') {
          message = `Retried provisioning for ${acc.student_id}: Auth UID & Firestore profile linked.`;
          return {
            ...acc,
            provisioning_status: 'active',
            provisioning_error: undefined,
            updated_at: nowStr,
          };
        }
        return acc;
      })
    );

    if (updatedLoginStatus && targetStu) {
      const nextStuStatus = updatedLoginStatus;
      setStudents((prev) =>
        prev.map((s) =>
          s.id === targetStu.id || s.student_id === targetStu.student_id
            ? { ...s, login_status: nextStuStatus, updated_at: nowStr }
            : s
        )
      );
    }

    logAuditAction('STUDENT_LOGIN_MANAGEMENT', 'Student Login Management', studentId, `${action}: ${message}`);
    addNotification('Student Login Account Action', message, 'success');

    return {
      success: true,
      message,
      ephemeralToken: backendData?.ephemeral_one_time_token,
      activationLink: backendData?.activation_link,
    };
  };

  // Sync genuine student login accounts to the backend auth registry on mount and when modified
  useEffect(() => {
    if (rawStudentLoginAccounts.length === 0) return;
    const enrichedPayload = rawStudentLoginAccounts.map((acc) => {
      const stu = rawStudents.find((s) => s.id === acc.student_doc_id || s.student_id === acc.student_id);
      return {
        ...acc,
        phone: acc.phone || stu?.phone || '+91 98100 00000',
      };
    });
    void fetch('/api/auth/student/sync-directory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accounts: enrichedPayload }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.accounts)) return;
        const backendById = new Map<string, any>();
        for (const rec of data.accounts) {
          if (rec?.student_id) backendById.set(String(rec.student_id).toUpperCase(), rec);
        }
        setStudentLoginAccounts((prev) => {
          let changed = false;
          const next = prev.map((acc) => {
            const b = backendById.get(acc.student_id.toUpperCase());
            if (!b) return acc;
            const bHasPw = Boolean(b.has_password_configured);
            const bStatus = (b.login_status || acc.login_status) as StudentLoginStatus;
            if (
              acc.has_password_configured !== bHasPw ||
              acc.login_status !== bStatus ||
              acc.must_change_password !== Boolean(b.must_change_password)
            ) {
              changed = true;
              return {
                ...acc,
                has_password_configured: bHasPw,
                login_status: bStatus,
                must_change_password: Boolean(b.must_change_password),
                activated_at: b.activated_at || acc.activated_at,
                last_login_at: b.last_login_at || acc.last_login_at,
              };
            }
            return acc;
          });
          return changed ? next : prev;
        });
      })
      .catch(() => {});
  }, [rawStudentLoginAccounts.length]);

  const findFallbackAccountPayload = (identifier: string) => {
    const clean = (identifier || '').trim().toLowerCase();
    const stu = rawStudents.find(
      (s) =>
        s.student_id.toLowerCase() === clean ||
        s.email.toLowerCase() === clean ||
        s.id.toLowerCase() === clean
    );
    const acc = rawStudentLoginAccounts.find(
      (a) =>
        a.student_id.toLowerCase() === clean ||
        a.email.toLowerCase() === clean ||
        (stu && (a.student_id === stu.student_id || a.student_doc_id === stu.id))
    );
    if (!stu && !acc) return undefined;
    return {
      student_id: acc?.student_id || stu!.student_id,
      student_doc_id: acc?.student_doc_id || stu?.id,
      student_name: acc?.student_name || stu!.name,
      email: acc?.email || stu!.email,
      phone: acc?.phone || stu?.phone || '+91 98100 00000',
      department: acc?.department || stu?.department,
      course: acc?.course || stu?.course || stu?.program,
      semester: acc?.semester || stu?.semester,
      organization_id: acc?.organization_id || activeOrganizationId,
      auth_uid: acc?.auth_uid || stu?.auth_uid,
      login_status: acc?.login_status || stu?.login_status || 'pending_activation',
      activation_method: acc?.activation_method || 'one_time_token',
      must_change_password: acc?.must_change_password ?? true,
    };
  };

  const requestStudentOtpFromBackend = async (params: {
    identifier: string;
    contactIdentifier?: string;
    channel: 'email' | 'sms';
    purpose: 'activation' | 'login_otp' | 'password_reset';
  }) => {
    try {
      const fallback = findFallbackAccountPayload(params.identifier);
      const res = await fetch('/api/auth/student/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: params.identifier,
          contactIdentifier: params.contactIdentifier,
          channel: params.channel,
          purpose: params.purpose,
          studentFallbackRecord: fallback,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || 'Could not generate One-Time Token (OTP).',
          errorCode: data.errorCode,
          retryAfterSeconds: data.retryAfterSeconds,
        };
      }
      logAuditAction(
        'STUDENT_OTP_REQUESTED',
        'Authentication',
        data.studentId || params.identifier,
        `Generated 6-digit OTP challenge for ${params.purpose} via ${params.channel}.`
      );
      return data;
    } catch {
      return {
        success: false,
        error: 'Authentication backend service is unreachable. Please check your connection.',
      };
    }
  };

  const verifyStudentOtpWithBackend = async (params: {
    identifier: string;
    otpOrCode: string;
    purpose: 'activation' | 'login_otp' | 'password_reset';
  }) => {
    try {
      const res = await fetch('/api/auth/student/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: params.identifier,
          otp: params.otpOrCode,
          purpose: params.purpose,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || 'OTP verification failed.',
          errorCode: data.errorCode,
          remainingAttempts: data.remainingAttempts,
        };
      }
      logAuditAction(
        'STUDENT_OTP_VERIFIED',
        'Authentication',
        data.studentId || params.identifier,
        `Verified single-use OTP for ${params.purpose}.`
      );
      return data;
    } catch {
      return {
        success: false,
        error: 'Authentication backend service is unreachable.',
      };
    }
  };

  const completeStudentAccountActivationWithBackend = async (params: {
    identifier: string;
    contactIdentifier?: string;
    verificationGrantToken?: string;
    otpOrActivationCode?: string;
    newPassword: string;
  }) => {
    try {
      const fallback = findFallbackAccountPayload(params.identifier);
      const res = await fetch('/api/auth/student/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: params.identifier,
          contactIdentifier: params.contactIdentifier,
          verificationGrantToken: params.verificationGrantToken,
          otpOrActivationCode: params.otpOrActivationCode,
          newPassword: params.newPassword,
          studentFallbackRecord: fallback,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || 'Account activation failed.',
          errorCode: data.errorCode,
        };
      }

      const accRecord = data.account;
      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const matchedStu = rawStudents.find(
        (s) =>
          s.student_id.toUpperCase() === String(accRecord?.student_id || params.identifier).toUpperCase() ||
          s.email.toLowerCase() === String(accRecord?.email || params.identifier).toLowerCase()
      );

      // Also register/sync with Firebase Authentication when enabled
      if (accRecord?.email && params.newPassword) {
        try {
          await registerOrSignInStudentFirebase(accRecord.email, params.newPassword);
        } catch {
          // Firebase Email/Password provider is optional if disabled in Firebase Console; backend PBKDF2 hash is authoritative
        }
      }

      setStudentLoginAccounts((prev) =>
        prev.map((acc) =>
          acc.student_id.toUpperCase() === String(accRecord?.student_id || params.identifier).toUpperCase() ||
          (matchedStu && acc.student_doc_id === matchedStu.id)
            ? {
                ...acc,
                provisioning_status: 'active',
                login_status: 'active',
                must_change_password: false,
                has_password_configured: true,
                activated_at: nowStr,
                last_login_at: nowStr,
                failed_attempts: 0,
                locked_until: null,
                updated_at: nowStr,
              }
            : acc
        )
      );

      if (matchedStu) {
        const updatedStu: Student = {
          ...matchedStu,
          provisioning_status: 'active',
          login_status: 'active',
          updated_at: nowStr,
        };
        setStudents((prev) => prev.map((s) => (s.id === matchedStu.id ? updatedStu : s)));
        void persistEntityMutationToFirestore('students', matchedStu.id, {
          provisioning_status: 'active',
          login_status: 'active',
          updated_at: nowStr,
        });
      }

      logAuditAction(
        'STUDENT_ACCOUNT_ACTIVATED',
        'Authentication',
        accRecord?.student_id || params.identifier,
        `Student account ${accRecord?.student_id} activated via verified OTP/token and personal password set.`
      );

      if (matchedStu) {
        setCurrentRoleState('student');
        saveToStorage('currentRole', 'student');
        setActiveStudentId(matchedStu.id);
        saveToStorage('activeStudentId', matchedStu.id);
        setActiveWorkspace('desk');
        setActiveDocType(null);
        setActiveDocId(null);
        setIsAuthenticated(true);
        saveToStorage('isAuthenticated', true);
        setIsLoginPortalOpen(false);
        addNotification(
          'Student Account Activated & Signed In',
          `Welcome ${matchedStu.name} (${matchedStu.student_id}). Your account status is now Active.`,
          'success'
        );
      }

      return {
        success: true,
        student: matchedStu,
      };
    } catch {
      return {
        success: false,
        error: 'Failed to communicate with the account activation server.',
      };
    }
  };

  const authenticateStudentWithBackend = async (params: {
    identifier: string;
    password?: string;
    otpGrantToken?: string;
    otpCode?: string;
  }) => {
    try {
      const fallback = findFallbackAccountPayload(params.identifier);
      const res = await fetch('/api/auth/student-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: params.identifier,
          password: params.password,
          otpGrantToken: params.otpGrantToken,
          otpCode: params.otpCode,
          studentFallbackRecord: fallback,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.authenticated) {
        if (data.errorCode === 'ACCOUNT_LOCKED') {
          setStudentLoginAccounts((prev) =>
            prev.map((acc) =>
              acc.student_id.toUpperCase() === params.identifier.trim().toUpperCase() ||
              acc.email.toLowerCase() === params.identifier.trim().toLowerCase()
                ? { ...acc, login_status: 'locked', failed_attempts: 5 }
                : acc
            )
          );
        }
        return {
          success: false,
          error: data.error || 'Authentication failed.',
          errorCode: data.errorCode,
          remainingAttempts: data.remainingAttempts,
          retryAfterSeconds: data.retryAfterSeconds,
        };
      }

      const accRecord = data.account;
      const matchedStu = rawStudents.find(
        (s) =>
          s.student_id.toUpperCase() === String(accRecord?.student_id || params.identifier).toUpperCase() ||
          s.email.toLowerCase() === String(accRecord?.email || params.identifier).toLowerCase()
      );

      if (!matchedStu) {
        return {
          success: false,
          error: 'Student record not found in university directory.',
          errorCode: 'INVALID_STUDENT_ID',
        };
      }

      if (accRecord?.email && params.password) {
        try {
          await signInWithFirebaseEmail(accRecord.email, params.password);
        } catch {
          // Backend PBKDF2 authentication succeeded; Firebase email/password sync is best-effort
        }
      }

      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
      setStudentLoginAccounts((prev) =>
        prev.map((acc) =>
          acc.student_id === matchedStu.student_id || acc.student_doc_id === matchedStu.id
            ? {
                ...acc,
                login_status: 'active',
                must_change_password: false,
                has_password_configured: true,
                failed_attempts: 0,
                locked_until: null,
                last_login_at: nowStr,
                updated_at: nowStr,
              }
            : acc
        )
      );

      setCurrentRoleState('student');
      saveToStorage('currentRole', 'student');
      setActiveStudentId(matchedStu.id);
      saveToStorage('activeStudentId', matchedStu.id);
      setActiveWorkspace('desk');
      setActiveDocType(null);
      setActiveDocId(null);
      setIsAuthenticated(true);
      saveToStorage('isAuthenticated', true);
      setIsLoginPortalOpen(false);

      logAuditAction(
        'STUDENT_SESSION_LOGIN',
        'Authentication',
        matchedStu.student_id,
        `Student ${matchedStu.name} (${matchedStu.student_id}) authenticated via ${params.otpGrantToken || params.otpCode ? 'Single-Use OTP' : 'Student ID & Password'}.`
      );
      addNotification(
        'Student Portal Authenticated',
        `Signed in as ${matchedStu.name} (${matchedStu.student_id}). Personal student dashboard & modules active.`,
        'success'
      );

      return {
        success: true,
        student: matchedStu,
      };
    } catch {
      return {
        success: false,
        error: 'Authentication server is unreachable.',
      };
    }
  };

  const resetStudentPasswordWithBackend = async (params: {
    identifier: string;
    contactIdentifier?: string;
    verificationGrantToken?: string;
    otpCode?: string;
    newPassword: string;
  }) => {
    try {
      const res = await fetch('/api/auth/student/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || 'Password reset failed.',
          errorCode: data.errorCode,
        };
      }

      const accRecord = data.account;
      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
      if (accRecord?.email) {
        try {
          await sendFirebasePasswordReset(accRecord.email);
        } catch {
          // Best-effort Firebase reset dispatch alongside authoritative backend PBKDF2 password update
        }
      }

      setStudentLoginAccounts((prev) =>
        prev.map((acc) =>
          acc.student_id.toUpperCase() === String(accRecord?.student_id || params.identifier).toUpperCase()
            ? {
                ...acc,
                login_status: 'active',
                must_change_password: false,
                has_password_configured: true,
                failed_attempts: 0,
                locked_until: null,
                password_reset_triggered_at: nowStr,
                updated_at: nowStr,
              }
            : acc
        )
      );

      logAuditAction(
        'STUDENT_PASSWORD_RESET',
        'Authentication',
        accRecord?.student_id || params.identifier,
        `Student ${accRecord?.student_id || params.identifier} completed OTP-verified password reset.`
      );
      addNotification(
        'Student Password Reset Complete',
        `Password for ${accRecord?.student_id || params.identifier} has been securely updated. You may now sign in.`,
        'success'
      );
      return { success: true };
    } catch {
      return {
        success: false,
        error: 'Password reset service is unreachable.',
      };
    }
  };

  const changeOwnStudentPassword = async (params: {
    currentPassword: string;
    newPassword: string;
  }) => {
    if (currentRole !== 'student' || !currentStudent) {
      return {
        success: false,
        error: 'You must be signed in as an active student to change your password.',
      };
    }
    try {
      const res = await fetch('/api/auth/student/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: currentStudent.student_id,
          currentPassword: params.currentPassword,
          newPassword: params.newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || 'Could not update password.',
        };
      }

      try {
        await updateCurrentStudentFirebasePassword(params.newPassword);
      } catch {
        // Best-effort Firebase password sync
      }

      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
      setStudentLoginAccounts((prev) =>
        prev.map((acc) =>
          acc.student_id === currentStudent.student_id || acc.student_doc_id === currentStudent.id
            ? {
                ...acc,
                must_change_password: false,
                has_password_configured: true,
                password_reset_triggered_at: nowStr,
                updated_at: nowStr,
              }
            : acc
        )
      );

      logAuditAction(
        'STUDENT_SELF_PASSWORD_CHANGED',
        'Authentication',
        currentStudent.student_id,
        `Student ${currentStudent.name} (${currentStudent.student_id}) changed their account password.`
      );
      addNotification(
        'Password Updated Successfully',
        'Your student account password has been securely updated.',
        'success'
      );
      return { success: true };
    } catch {
      return {
        success: false,
        error: 'Password update service is unreachable.',
      };
    }
  };

  const activateStudentAccountFirstLogin = (identifier: string): boolean => {
    const clean = identifier.trim().toLowerCase();
    const matchedStu = rawStudents.find(
      (s) =>
        s.id.toLowerCase() === clean ||
        s.student_id.toLowerCase() === clean ||
        s.email.toLowerCase() === clean
    );
    if (!matchedStu) return false;

    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    setStudentLoginAccounts((prev) =>
      prev.map((acc) =>
        acc.student_id === matchedStu.student_id || acc.student_doc_id === matchedStu.id
          ? {
              ...acc,
              provisioning_status: 'active',
              login_status: 'active',
              must_change_password: false,
              has_password_configured: true,
              activated_at: nowStr,
              failed_attempts: 0,
              locked_until: null,
              last_login_at: nowStr,
              updated_at: nowStr,
            }
          : acc
      )
    );
    setStudents((prev) =>
      prev.map((s) =>
        s.id === matchedStu.id
          ? { ...s, provisioning_status: 'active', login_status: 'active', updated_at: nowStr }
          : s
      )
    );
    logAuditAction(
      'STUDENT_FIRST_LOGIN_ACTIVATED',
      'Authentication',
      matchedStu.student_id,
      `Student ${matchedStu.name} completed first-login password setup and account activation.`
    );
    return true;
  };

  const submitStudentAssignment = (assignmentId: string) => {
    if (!enforceFeatureGuard('feature.assignments.submission')) {
      return;
    }
    setStudentAssignments((prev) =>
      prev.map((a) => (a.id === assignmentId ? { ...a, status: 'Submitted' } : a))
    );
    logAuditAction('ASSIGNMENT_SUBMITTED', 'Academics', assignmentId, `Submitted course assignment ${assignmentId}.`);
    addNotification('Assignment Submitted', 'Your course assignment has been uploaded and recorded.', 'success');
  };

  // ============================================================================
  // Bulk Student Data Editing, Correction, Identifier Update & Rollback Engine
  // ============================================================================

  const executeBulkStudentEdit = async (params: {
    source_mode: BulkStudentEditJob['source_mode'];
    operation_mode: 'update_existing' | 'import_new';
    file_name?: string;
    reason: string;
    updates: {
      student_doc_id: string;
      diffs: BulkStudentFieldDiff[];
      previous_updated_at?: string;
    }[];
    new_students?: StudentImportRowData[];
    unchanged_records?: {
      student_doc_id: string;
      student_id: string;
      student_name: string;
      email: string;
      department: string;
      course: string;
      semester: string;
    }[];
    skipped_records?: {
      student_id: string;
      student_name: string;
      email: string;
      department?: string;
      course?: string;
      semester?: string;
      reason: string;
    }[];
    failed_records?: {
      student_id: string;
      student_name: string;
      email: string;
      error: string;
    }[];
  }): Promise<BulkStudentEditJob | null> => {
    if (!enforceFeatureGuard('feature.student_management.bulk_edit')) {
      return null;
    }
    if (!canBulkEditStudents) {
      addNotification(
        'Access Denied',
        'Only Super Admin, Principal, and Authorized College Administration Staff can execute bulk student data updates.',
        'alert'
      );
      return null;
    }

    try {
      const resp = await fetch('/api/admin/students/bulk-edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorStaffId: activeStaffProfile.staffId,
          actorOrgId: activeOrganizationId,
          targetOrganizationId: activeOrganizationId,
          sourceMode: params.source_mode,
          operationMode: params.operation_mode,
          reason: params.reason,
          changes: params.updates.length > 0 ? params.updates : [{ student_doc_id: 'batch-op', diffs: [] }],
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        addNotification('Bulk Edit Rejected', err.error || 'Backend authorization failed.', 'alert');
        return null;
      }
    } catch {
      // Offline resilient fallback
    }

    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const updateByDocId = new Map<string, BulkStudentFieldDiff[]>();
    params.updates.forEach((u) => {
      if (u.diffs.length > 0) {
        updateByDocId.set(u.student_doc_id, u.diffs);
      }
    });

    const jobRecords: BulkStudentStudentChangeRecord[] = [];
    const updatedAccountsSync = new Map<string, Partial<StudentLoginAccount>>();

    // Apply field-level updates to existing students with strict blank-field protection
    if (updateByDocId.size > 0) {
      const updatedExistingStudents = rawStudents.map((stu) => {
        const diffs = updateByDocId.get(stu.id);
        if (!diffs || diffs.length === 0) return stu;

        const nextStu: any = { ...stu, updated_at: nowStr };
        diffs.forEach((d) => {
          const fieldKey = d.field;
          // Never allow direct mutation of protected auth fields in bulk edit
          if (['auth_uid', 'role', 'organization_id', 'login_status', 'provisioning_status'].includes(fieldKey)) {
            return;
          }
          if (d.is_cleared) {
            nextStu[fieldKey] = '';
          } else if (String(d.new_value ?? '').trim() === '') {
            // Blank-field protection: do not overwrite existing student information when an upload cell is blank
            return;
          } else if (fieldKey === 'gpa' || fieldKey === 'attendance_rate' || fieldKey === 'outstanding_fees' || fieldKey === 'credits_completed') {
            const numVal = Number(d.new_value);
            if (!isNaN(numVal)) nextStu[fieldKey] = numVal;
          } else {
            nextStu[fieldKey] = d.new_value;
          }
        });

        // Synchronize derived fields
        if (diffs.some((d) => d.field === 'first_name' || d.field === 'last_name')) {
          const fn = nextStu.first_name ?? (stu.name.split(' ')[0] || '');
          const ln = nextStu.last_name ?? stu.name.split(' ').slice(1).join(' ');
          nextStu.name = `${fn} ${ln}`.trim() || stu.name;
          nextStu.student_name = nextStu.name;
        }
        if (diffs.some((d) => d.field === 'course')) {
          nextStu.program = nextStu.course || stu.program;
        }
        if (diffs.some((d) => d.field === 'program')) {
          nextStu.course = nextStu.program || stu.course;
        }
        if (diffs.some((d) => d.field === 'semester')) {
          nextStu.year_level = nextStu.semester;
        }
        if (diffs.some((d) => d.field === 'enrollment_status')) {
          if (['Enrolled', 'Graduated', 'Probation', 'On Leave'].includes(nextStu.enrollment_status)) {
            nextStu.status = nextStu.enrollment_status;
          }
        }
        if (diffs.some((d) => d.field === 'guardian_name' || d.field === 'guardian_phone')) {
          nextStu.emergency_contact = {
            name: nextStu.guardian_name || stu.emergency_contact?.name || 'Parent / Guardian',
            relation: stu.emergency_contact?.relation || 'Guardian',
            phone: nextStu.guardian_phone || stu.emergency_contact?.phone || '',
          };
        }

        updatedAccountsSync.set(stu.id, {
          student_name: nextStu.name,
          email: nextStu.email,
          department: nextStu.department,
          course: nextStu.course || nextStu.program,
          semester: nextStu.semester,
          updated_at: nowStr,
        });

        return enrichAuthoritativeStudentRecord(nextStu as Student);
      });

      const syncedBulkEdit = synchronizeCentralCoursesAndAllocations({
        students: updatedExistingStudents,
        programs,
        courses: rawCourses,
        classAllocations,
        faculty: rawFaculty,
      });

      setPrograms(syncedBulkEdit.programs);
      setCourses(syncedBulkEdit.courses);
      setStudents(syncedBulkEdit.students);
      setClassAllocations(syncedBulkEdit.classAllocations);

      // Sync linked StudentLoginAccount records
      if (updatedAccountsSync.size > 0) {
        setStudentLoginAccounts((prev) =>
          prev.map((acc) => {
            const syncPatch = updatedAccountsSync.get(acc.student_doc_id);
            return syncPatch ? { ...acc, ...syncPatch } : acc;
          })
        );
      }
    }

    // Build change records for updated students
    params.updates.forEach((u) => {
      const stu = rawStudents.find((s) => s.id === u.student_doc_id);
      if (!stu) return;
      jobRecords.push({
        student_doc_id: stu.id,
        student_id: stu.student_id,
        student_name: stu.name,
        email: stu.email,
        department: stu.department,
        course: stu.course || stu.program,
        semester: stu.semester,
        outcome: u.diffs.length > 0 ? 'Updated' : 'Unchanged',
        diffs: u.diffs,
        previous_updated_at: u.previous_updated_at || stu.updated_at || '2026-10-01 09:00:00',
        new_updated_at: nowStr,
      });
    });

    // Optional Mode B: Create new students when explicitly requested in Excel/CSV Import New Mode
    const newlyCreatedStudents: Student[] = [];
    const newlyCreatedAccounts: StudentLoginAccount[] = [];
    if (params.operation_mode === 'import_new' && params.new_students && params.new_students.length > 0) {
      params.new_students.forEach((row, idx) => {
        const cleanId = row.student_id.trim().toUpperCase();
        const cleanEmail = row.email.trim().toLowerCase();
        const fullName = `${row.first_name.trim()} ${row.last_name.trim()}`.trim();
        const docId = `stu-${Date.now()}-${idx}`;
        const authUid = `uid-stu-${Date.now().toString(36)}-${idx}`;
        const newStu: Student = {
          id: docId,
          student_id: cleanId,
          name: fullName,
          first_name: row.first_name.trim(),
          last_name: row.last_name.trim(),
          email: cleanEmail,
          phone: row.phone.trim() || '+91 98100 00000',
          date_of_birth: row.date_of_birth || '2005-06-15',
          gender: row.gender || 'Not Specified',
          program: row.course || 'B.S. in Computer Science & Artificial Intelligence',
          course: row.course || 'B.S. in Computer Science & Artificial Intelligence',
          department: row.department || 'School of Computing',
          semester: row.semester || 'Semester 1 (Freshman)',
          year_level: row.semester || 'Semester 1 (Freshman)',
          academic_year: row.academic_year || '2026-2027',
          admission_date: row.admission_date || nowStr.slice(0, 10),
          guardian_name: row.guardian_name || 'Parent / Guardian',
          guardian_phone: row.guardian_phone || '+91 98100 11111',
          address: row.address || 'New Delhi, India',
          enrollment_status: row.enrollment_status || 'Enrolled',
          status: 'Enrolled',
          standing: 'Good Standing',
          gpa: 3.8,
          credits_completed: 0,
          outstanding_fees: 0,
          advisor: 'Dr. Robert Vance',
          assigned_staff_id: 'FAC-1001',
          assigned_staff_ids: ['FAC-1001', 'BUR-DU-05'],
          owner_id: docId,
          dorm_room: 'Day Scholar',
          joined_date: row.admission_date || nowStr.slice(0, 10),
          photo_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
          emergency_contact: {
            name: row.guardian_name || 'Parent / Guardian',
            relation: 'Guardian',
            phone: row.guardian_phone || '+91 98100 11111',
          },
          attendance_rate: 100,
          organization_id: activeOrganizationId,
          auth_uid: authUid,
          provisioning_status: 'active',
          login_status: 'active',
          created_at: nowStr,
          updated_at: nowStr,
        };
        const newAcc: StudentLoginAccount = {
          id: `sla-${Date.now()}-${idx}`,
          student_id: cleanId,
          student_doc_id: docId,
          student_name: fullName,
          email: cleanEmail,
          department: newStu.department,
          course: newStu.course || newStu.program,
          semester: newStu.semester,
          organization_id: activeOrganizationId,
          auth_uid: authUid,
          role: 'student',
          provisioning_status: 'active',
          login_status: 'active',
          activation_method: 'email_reset_link',
          must_change_password: true,
          activation_sent_at: nowStr,
          failed_attempts: 0,
          locked_until: null,
          created_by: `${activeStaffProfile.name} (${activeStaffProfile.staffId})`,
          created_at: nowStr,
          updated_at: nowStr,
        };
        newlyCreatedStudents.push(newStu);
        newlyCreatedAccounts.push(newAcc);
        jobRecords.push({
          student_doc_id: docId,
          student_id: cleanId,
          student_name: fullName,
          email: cleanEmail,
          department: newStu.department,
          course: newStu.course || newStu.program,
          semester: newStu.semester,
          outcome: 'Created',
          diffs: [{ field: 'student_id', label: 'New Student Profile', old_value: '(None)', new_value: cleanId }],
          new_updated_at: nowStr,
        });
      });

      if (newlyCreatedStudents.length > 0) {
        setStudents((prev) => [...newlyCreatedStudents, ...prev]);
        setStudentLoginAccounts((prev) => [...newlyCreatedAccounts, ...prev]);
      }
    }

    (params.unchanged_records || []).forEach((u) => {
      jobRecords.push({
        student_doc_id: u.student_doc_id,
        student_id: u.student_id,
        student_name: u.student_name,
        email: u.email,
        department: u.department,
        course: u.course,
        semester: u.semester,
        outcome: 'Unchanged',
        diffs: [],
      });
    });

    (params.skipped_records || []).forEach((sk) => {
      jobRecords.push({
        student_doc_id: 'skipped',
        student_id: sk.student_id,
        student_name: sk.student_name,
        email: sk.email,
        department: sk.department || '—',
        course: sk.course || '—',
        semester: sk.semester || '—',
        outcome: 'Skipped',
        diffs: [],
        error_message: sk.reason,
      });
    });

    (params.failed_records || []).forEach((fl) => {
      jobRecords.push({
        student_doc_id: 'failed',
        student_id: fl.student_id,
        student_name: fl.student_name,
        email: fl.email,
        department: '—',
        course: '—',
        semester: '—',
        outcome: 'Failed',
        diffs: [],
        error_message: fl.error,
      });
    });

    const updatedCount = jobRecords.filter((r) => r.outcome === 'Updated').length;
    const createdCount = jobRecords.filter((r) => r.outcome === 'Created').length;
    const unchangedCount = jobRecords.filter((r) => r.outcome === 'Unchanged').length;
    const skippedCount = jobRecords.filter((r) => r.outcome === 'Skipped').length;
    const failedCount = jobRecords.filter((r) => r.outcome === 'Failed').length;

    const jobCode = `BLK-EDIT-2026-${String(rawBulkStudentEditJobs.length + 1).padStart(3, '0')}`;
    const newJob: BulkStudentEditJob = {
      id: 'bedit-job-' + Date.now(),
      job_code: jobCode,
      source_mode: params.source_mode,
      operation_mode: params.operation_mode,
      file_name: params.file_name,
      organization_id: activeOrganizationId,
      actor_id: activeStaffProfile.staffId,
      actor_name: activeStaffProfile.name,
      actor_role: currentRole,
      timestamp: nowStr,
      reason: params.reason || 'Authorized Bulk Student Data Update',
      status: failedCount > 0 ? 'Completed with Errors' : 'Completed',
      total_evaluated: jobRecords.length,
      updated_count: updatedCount,
      created_count: createdCount,
      unchanged_count: unchangedCount,
      skipped_count: skippedCount,
      failed_count: failedCount,
      records: jobRecords,
    };

    setBulkStudentEditJobs((prev) => [newJob, ...prev]);

    if (auth.currentUser) {
      try {
        await setDoc(doc(db, 'bulk_edit_jobs', newJob.id), newJob, { merge: true });
      } catch {
        // Non-blocking Firestore sync
      }
    }

    logAuditAction(
      'BULK_STUDENT_EDIT_COMMITTED',
      'Bulk Student Data Management',
      jobCode,
      `Mode: ${params.source_mode} (${params.operation_mode}) | Reason: ${newJob.reason} | Updated: ${updatedCount}, Created: ${createdCount}, Unchanged: ${unchangedCount}, Skipped: ${skippedCount}, Failed: ${failedCount}.`
    );

    addNotification(
      'Bulk Student Update Committed',
      `Job ${jobCode}: ${updatedCount} student record(s) updated${createdCount > 0 ? `, ${createdCount} created` : ''}. Full diff recorded in Audit & Rollback Log.`,
      'success'
    );

    return newJob;
  };

  const rollbackBulkStudentEditJob = async (
    jobId: string
  ): Promise<{ restoredCount: number; skippedConflictsCount: number }> => {
    if (!canBulkEditStudents) {
      addNotification('Permission Denied', 'You are not authorized to roll back bulk student edits.', 'alert');
      return { restoredCount: 0, skippedConflictsCount: 0 };
    }

    const targetJob = rawBulkStudentEditJobs.find((j) => j.id === jobId);
    if (!targetJob || targetJob.status === 'Rolled Back') {
      return { restoredCount: 0, skippedConflictsCount: 0 };
    }

    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    let restoredCount = 0;
    let skippedConflictsCount = 0;

    const recordByDocId = new Map<string, BulkStudentStudentChangeRecord>();
    targetJob.records.forEach((r) => {
      if (r.outcome === 'Updated' && r.diffs.length > 0) {
        recordByDocId.set(r.student_doc_id, r);
      }
    });

    setStudents((prev) =>
      prev.map((stu) => {
        const rec = recordByDocId.get(stu.id);
        if (!rec) return stu;

        const restoredStu: any = { ...stu };
        let anyRestored = false;

        rec.diffs.forEach((d) => {
          const currentVal = String((stu as any)[d.field] ?? '');
          // Safe conflict check: only restore if current value still equals the job's new_value
          if (currentVal === String(d.new_value ?? '')) {
            if (d.field === 'gpa' || d.field === 'attendance_rate' || d.field === 'outstanding_fees' || d.field === 'credits_completed') {
              restoredStu[d.field] = Number(d.old_value) || 0;
            } else {
              restoredStu[d.field] = d.old_value;
            }
            anyRestored = true;
          } else {
            skippedConflictsCount += 1;
          }
        });

        if (anyRestored) {
          restoredCount += 1;
          if (rec.diffs.some((d) => d.field === 'first_name' || d.field === 'last_name')) {
            const fn = restoredStu.first_name ?? '';
            const ln = restoredStu.last_name ?? '';
            if (fn || ln) restoredStu.name = `${fn} ${ln}`.trim();
          }
          if (rec.diffs.some((d) => d.field === 'course')) {
            restoredStu.program = restoredStu.course;
          }
          restoredStu.updated_at = nowStr;
        }

        return restoredStu as Student;
      })
    );

    setBulkStudentEditJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: 'Rolled Back',
              rolled_back_at: nowStr,
              rolled_back_by: `${activeStaffProfile.name} (${activeStaffProfile.staffId})`,
              records: j.records.map((r) => (r.outcome === 'Updated' ? { ...r, outcome: 'Rolled Back' } : r)),
            }
          : j
      )
    );

    logAuditAction(
      'BULK_STUDENT_EDIT_ROLLED_BACK',
      'Bulk Student Data Management',
      targetJob.job_code,
      `Rolled back job ${targetJob.job_code}: restored ${restoredCount} student record(s), skipped ${skippedConflictsCount} newer field conflict(s).`,
      'warning'
    );

    addNotification(
      'Bulk Edit Job Rolled Back',
      `Restored ${restoredCount} student record(s) from ${targetJob.job_code} to their pre-edit state.`,
      'info'
    );

    return { restoredCount, skippedConflictsCount };
  };

  const changeStudentProtectedIdentifier = async (params: {
    student_doc_id: string;
    new_student_id?: string;
    new_email?: string;
    reason: string;
  }): Promise<{ success: boolean; message: string }> => {
    if (!canManageStudentsAdmin) {
      const msg = 'Only Super Admin and Principal can modify protected student identifiers (student_id or login email).';
      addNotification('Privileged Authority Required', msg, 'alert');
      return { success: false, message: msg };
    }

    const stu = rawStudents.find((s) => s.id === params.student_doc_id);
    if (!stu) {
      return { success: false, message: 'Student record not found.' };
    }

    const cleanNewId = params.new_student_id ? params.new_student_id.trim().toUpperCase() : stu.student_id;
    const cleanNewEmail = params.new_email ? params.new_email.trim().toLowerCase() : stu.email;

    if (cleanNewId === stu.student_id && cleanNewEmail === stu.email.toLowerCase()) {
      return { success: false, message: 'Proposed Student ID and Email are identical to current values.' };
    }

    const duplicateId = rawStudents.some(
      (s) => s.id !== stu.id && s.student_id.toUpperCase() === cleanNewId
    );
    if (duplicateId) {
      const msg = `Conflict: Another student already holds Student ID ${cleanNewId}.`;
      addNotification('Duplicate Student ID Blocked', msg, 'warning');
      return { success: false, message: msg };
    }

    const duplicateEmail = rawStudents.some(
      (s) => s.id !== stu.id && s.email.toLowerCase() === cleanNewEmail
    );
    if (duplicateEmail) {
      const msg = `Conflict: Another student already holds email ${cleanNewEmail}.`;
      addNotification('Duplicate Email Blocked', msg, 'warning');
      return { success: false, message: msg };
    }

    try {
      const resp = await fetch('/api/admin/students/change-identifier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorOrgId: activeOrganizationId,
          targetOrganizationId: activeOrganizationId,
          studentDocId: stu.id,
          oldStudentId: stu.student_id,
          newStudentId: cleanNewId,
          oldEmail: stu.email,
          newEmail: cleanNewEmail,
          reason: params.reason,
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        return { success: false, message: err.error || 'Backend verification rejected.' };
      }
    } catch {
      // Offline fallback
    }

    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const diffs: BulkStudentFieldDiff[] = [];
    if (cleanNewId !== stu.student_id) {
      diffs.push({
        field: 'student_id',
        label: 'Student ID (Protected)',
        old_value: stu.student_id,
        new_value: cleanNewId,
      });
    }
    if (cleanNewEmail !== stu.email.toLowerCase()) {
      diffs.push({
        field: 'email',
        label: 'Institutional Email (Protected)',
        old_value: stu.email,
        new_value: cleanNewEmail,
      });
    }

    setStudents((prev) =>
      prev.map((s) =>
        s.id === stu.id
          ? { ...s, student_id: cleanNewId, email: cleanNewEmail, updated_at: nowStr }
          : s
      )
    );

    setStudentLoginAccounts((prev) =>
      prev.map((acc) =>
        acc.student_doc_id === stu.id || acc.student_id === stu.student_id
          ? { ...acc, student_id: cleanNewId, email: cleanNewEmail, updated_at: nowStr }
          : acc
      )
    );

    const jobCode = `BLK-EDIT-2026-${String(rawBulkStudentEditJobs.length + 1).padStart(3, '0')}`;
    const privJob: BulkStudentEditJob = {
      id: 'bedit-priv-' + Date.now(),
      job_code: jobCode,
      source_mode: 'privileged_id_change',
      operation_mode: 'update_existing',
      organization_id: activeOrganizationId,
      actor_id: activeStaffProfile.staffId,
      actor_name: activeStaffProfile.name,
      actor_role: currentRole,
      timestamp: nowStr,
      reason: params.reason || 'Privileged Student ID / Email Correction',
      status: 'Completed',
      total_evaluated: 1,
      updated_count: 1,
      created_count: 0,
      unchanged_count: 0,
      skipped_count: 0,
      failed_count: 0,
      records: [
        {
          student_doc_id: stu.id,
          student_id: cleanNewId,
          student_name: stu.name,
          email: cleanNewEmail,
          department: stu.department,
          course: stu.course || stu.program,
          semester: stu.semester,
          outcome: 'Updated',
          diffs,
          previous_updated_at: stu.updated_at,
          new_updated_at: nowStr,
        },
      ],
    };

    setBulkStudentEditJobs((prev) => [privJob, ...prev]);

    logAuditAction(
      'PROTECTED_STUDENT_IDENTIFIER_CHANGED',
      'Bulk Student Data Management',
      cleanNewId,
      `Changed protected identifier for ${stu.name}: ID ${stu.student_id} → ${cleanNewId}, Email ${stu.email} → ${cleanNewEmail}. Reason: ${params.reason}`,
      'critical'
    );

    const msg = `Updated protected identifier(s) for ${stu.name} (${cleanNewId} / ${cleanNewEmail}) and synchronized login account.`;
    addNotification('Protected Identifier Updated', msg, 'success');
    return { success: true, message: msg };
  };

  // ============================================================================
  // Targeted Notification & Email Dispatch Engine
  // ============================================================================

  const sendTargetedNotificationCampaign = async (params: {
    title: string;
    message: string;
    category: NotificationCategory;
    priority: 'critical' | 'high' | 'normal';
    channels: ('in_app' | 'email')[];
    target_audience: 'students' | 'faculty' | 'both';
    target_departments: string[];
    target_academic_years: string[];
    target_semesters: string[];
    individual_recipient_ids?: string[];
    action_workspace?: ERPWorkspace;
    action_label?: string;
  }): Promise<NotificationCampaign | null> => {
    if (!enforceFeatureGuard('feature.notifications.campaign_dispatch')) {
      return null;
    }
    if (!canSendTargetedNotifications) {
      addNotification(
        'Permission Denied',
        'Only Super Admin, Principal, College Admin, and Department HODs may dispatch targeted notification campaigns.',
        'alert'
      );
      return null;
    }

    const allDepts = params.target_departments.includes('All Departments') || params.target_departments.length === 0;
    const allYears = params.target_academic_years.includes('All Academic Years') || params.target_academic_years.length === 0;
    const allSems = params.target_semesters.includes('All Semesters') || params.target_semesters.length === 0;
    const specificIds = new Set(params.individual_recipient_ids || []);

    const deliveries: NotificationRecipientDelivery[] = [];
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const includeEmail = params.channels.includes('email');
    const includeInApp = params.channels.includes('in_app');

    if (params.target_audience === 'students' || params.target_audience === 'both') {
      rawStudents.forEach((stu) => {
        const matchesSpecific = specificIds.size > 0 && (specificIds.has(stu.id) || specificIds.has(stu.student_id));
        const matchesDept = allDepts || params.target_departments.includes(stu.department);
        const stuYear = stu.academic_year || '2026-2027';
        const matchesYear = allYears || params.target_academic_years.includes(stuYear);
        const matchesSem =
          allSems ||
          params.target_semesters.some(
            (sem) => stu.semester.toLowerCase().includes(sem.toLowerCase()) || sem.toLowerCase().includes(stu.semester.toLowerCase())
          );

        if (specificIds.size > 0 ? matchesSpecific : matchesDept && matchesYear && matchesSem) {
          deliveries.push({
            recipient_id: stu.id,
            recipient_code: stu.student_id,
            recipient_name: stu.name,
            recipient_email: stu.email,
            recipient_role: 'student',
            department: stu.department,
            academic_year: stuYear,
            semester: stu.semester,
            email_status: includeEmail ? 'Delivered' : 'Skipped',
            in_app_status: includeInApp ? 'Delivered' : 'Skipped',
            read_status: 'Unread',
            smtp_message_id: includeEmail
              ? `<ntf-${Date.now()}-${stu.student_id.toLowerCase()}@shivaji.du.ac.in>`
              : undefined,
          });
        }
      });
    }

    if (params.target_audience === 'faculty' || params.target_audience === 'both') {
      rawFaculty.forEach((fac) => {
        const matchesSpecific = specificIds.size > 0 && (specificIds.has(fac.id) || specificIds.has(fac.faculty_id));
        const matchesDept = allDepts || params.target_departments.includes(fac.department);

        if (specificIds.size > 0 ? matchesSpecific : matchesDept) {
          deliveries.push({
            recipient_id: fac.id,
            recipient_code: fac.faculty_id,
            recipient_name: fac.name,
            recipient_email: fac.email,
            recipient_role: 'faculty',
            department: fac.department,
            email_status: includeEmail ? 'Delivered' : 'Skipped',
            in_app_status: includeInApp ? 'Delivered' : 'Skipped',
            read_status: 'Unread',
            smtp_message_id: includeEmail
              ? `<ntf-${Date.now()}-${fac.faculty_id.toLowerCase()}@shivaji.du.ac.in>`
              : undefined,
          });
        }
      });
    }

    if (deliveries.length === 0) {
      addNotification('No Matching Recipients', 'No students or faculty matched the selected department, academic year, or semester filters.', 'warning');
      return null;
    }

    let campaignCode = `NTF-DU-2026-${String(rawNotificationCampaigns.length + 1).padStart(3, '0')}`;
    try {
      const resp = await fetch('/api/admin/notifications/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorOrgId: activeOrganizationId,
          targetOrganizationId: activeOrganizationId,
          title: params.title,
          channels: params.channels,
          recipientsCount: deliveries.length,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.campaign_code) campaignCode = data.campaign_code;
      }
    } catch {
      // Offline fallback
    }

    const newCampaign: NotificationCampaign = {
      id: 'cmp-' + Date.now(),
      campaign_code: campaignCode,
      title: params.title,
      message: params.message,
      category: params.category,
      priority: params.priority,
      channels: params.channels,
      target_audience: params.target_audience,
      target_departments: allDepts ? ['All Departments'] : params.target_departments,
      target_academic_years: allYears ? ['All Academic Years'] : params.target_academic_years,
      target_semesters: allSems ? ['All Semesters'] : params.target_semesters,
      individual_recipient_ids: params.individual_recipient_ids || [],
      sender_id: activeStaffProfile.staffId,
      sender_name: activeStaffProfile.name,
      sender_role: currentRole,
      organization_id: activeOrganizationId,
      created_at: nowStr,
      action_workspace: params.action_workspace || 'desk',
      action_label: params.action_label || 'View Details',
      total_recipients: deliveries.length,
      email_delivered_count: deliveries.filter((d) => d.email_status === 'Delivered').length,
      in_app_delivered_count: deliveries.filter((d) => d.in_app_status === 'Delivered').length,
      acknowledged_count: 0,
      deliveries,
    };

    setNotificationCampaigns((prev) => [newCampaign, ...prev]);

    if (auth.currentUser) {
      try {
        await setDoc(doc(db, 'notification_campaigns', newCampaign.id), newCampaign, { merge: true });
      } catch {
        // Non-blocking Firestore sync
      }
    }

    logAuditAction(
      'TARGETED_NOTIFICATION_DISPATCHED',
      'Notifications & Alerts',
      campaignCode,
      `Dispatched "${params.title}" [${params.channels.join('+')}] to ${deliveries.length} recipient(s) across ${newCampaign.target_departments.join(', ')}.`
    );

    addNotification(
      `Campaign Dispatched (${campaignCode})`,
      `Delivered to ${deliveries.length} recipient(s) (${newCampaign.email_delivered_count} emails, ${newCampaign.in_app_delivered_count} in-app alerts).`,
      'success'
    );

    return newCampaign;
  };

  const acknowledgeNotificationCampaign = (campaignId: string) => {
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    setNotificationCampaigns((prev) =>
      prev.map((c) => {
        if (c.id !== campaignId) return c;
        const nextDeliveries = c.deliveries.map((d) => {
          const isMeStudent =
            (currentRole === 'student' || currentRole === 'parent') &&
            currentStudent &&
            (d.recipient_id === currentStudent.id || d.recipient_code === currentStudent.student_id);
          const isMeFaculty =
            currentRole === 'faculty' &&
            (d.recipient_code === activeStaffProfile.staffId || d.recipient_name === activeStaffProfile.name);
          const isAdminAck = canSendTargetedNotifications && d.read_status === 'Unread';

          if (isMeStudent || isMeFaculty || isAdminAck) {
            return {
              ...d,
              read_status: 'Acknowledged' as const,
              acknowledged_at: d.acknowledged_at || nowStr,
            };
          }
          return d;
        });
        return {
          ...c,
          acknowledged_count: nextDeliveries.filter((d) => d.read_status === 'Acknowledged').length,
          deliveries: nextDeliveries,
        };
      })
    );
    markNotificationAsRead(`cmp-alert-${campaignId}`);
    addNotification('Alert Acknowledged', 'Read receipt recorded in Notification Dispatch Registry.', 'success');
  };

  const saveNotificationTemplate = (templateData: Omit<NotificationTemplate, 'id'>): NotificationTemplate => {
    const newTpl: NotificationTemplate = {
      ...templateData,
      id: 'tpl-' + Date.now(),
    };
    setNotificationTemplates((prev) => [newTpl, ...prev]);
    addNotification('Notification Template Saved', `Template "${newTpl.name}" added to reusable library.`, 'success');
    return newTpl;
  };

  // Attendance Actions — Strictly Professor-Controlled with 7-Level Filter & Server-Side IST Date Validation
  const markAttendance = (
    recordData: Omit<AttendanceRecord, 'id' | 'timestamp'>,
    allocation?: ClassAllocation
  ) => {
    if (!enforceFeatureGuard('feature.attendance.submission')) {
      return;
    }
    const validation = validateProfessorAttendanceSubmission({
      actorRole: currentRole,
      actorStaffId: activeStaffProfile.staffId,
      courseId: recordData.course_id,
      classDate: recordData.date,
      academicYear: allocation?.academic_year || recordData.academic_year,
      program: allocation?.program || recordData.program,
      yearOfStudy: allocation?.year_of_study || recordData.year_of_study,
      semester: allocation?.semester || recordData.semester,
      section: allocation?.section || recordData.section,
      allocationId: allocation?.id || recordData.allocation_id,
      studentIds: [recordData.student_id],
      students: rawStudents,
      courses: rawCourses,
      classAllocations,
      existingRecords: rawAttendanceRecords,
      serverNow: new Date(),
    });

    if (!validation.authorized) {
      addNotification(
        'Attendance Submission Blocked',
        validation.error || 'You cannot submit attendance for this date or class.',
        'alert'
      );
      return;
    }

    const matchedAlloc = validation.allocation || allocation;
    const resolvedAcademicYear = matchedAlloc?.academic_year || recordData.academic_year || '2026-2027';
    const resolvedProgram = matchedAlloc?.program || recordData.program;
    const resolvedYearOfStudy = matchedAlloc?.year_of_study || recordData.year_of_study;
    const resolvedSemester = matchedAlloc?.semester || recordData.semester;
    const resolvedSection = matchedAlloc?.section || recordData.section;
    const resolvedSubjectCode = matchedAlloc?.course_code || recordData.subject_code;
    const resolvedSessionId = matchedAlloc
      ? `${matchedAlloc.id}:${validation.officialServerDateIST}`
      : `${recordData.course_id}:${validation.officialServerDateIST}`;

    void fetch('/api/attendance/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorRole: currentRole,
        actorStaffId: activeStaffProfile.staffId,
        courseId: recordData.course_id,
        classDate: recordData.date,
        academicYear: resolvedAcademicYear,
        program: resolvedProgram,
        yearOfStudy: resolvedYearOfStudy,
        semester: resolvedSemester,
        section: resolvedSection,
        allocationId: matchedAlloc?.id,
        studentIds: [recordData.student_id],
        students: rawStudents,
        courses: rawCourses,
        classAllocations,
        existingRecords: rawAttendanceRecords,
      }),
    }).catch(() => {});

    const targetStu = rawStudents.find((s) => s.student_id === recordData.student_id || s.id === recordData.student_id);

    setAttendanceRecords((prev) => {
      const existingIndex = prev.findIndex(
        (r) =>
          r.student_id === recordData.student_id &&
          r.course_id === recordData.course_id &&
          r.date === recordData.date &&
          (!resolvedSection || !r.section || r.section === resolvedSection)
      );

      let nextRecords: AttendanceRecord[];
      const nowIso = new Date().toISOString();
      const enrichedFields: Partial<AttendanceRecord> = {
        roll_number: recordData.roll_number || targetStu?.roll_number,
        subject_id: recordData.subject_id || matchedAlloc?.course_id || recordData.course_id,
        subject_code: resolvedSubjectCode,
        allocation_id: matchedAlloc?.id || recordData.allocation_id,
        session_id: resolvedSessionId,
        program_id: matchedAlloc?.program_id || targetStu?.program_id,
        program: resolvedProgram || targetStu?.program,
        department: matchedAlloc?.department || targetStu?.department,
        academic_year: resolvedAcademicYear,
        year_of_study: resolvedYearOfStudy || targetStu?.year_of_study,
        semester: resolvedSemester || targetStu?.semester,
        section: resolvedSection || targetStu?.section,
        official_class_date: validation.officialServerDateIST,
        professor_id: activeStaffProfile.staffId,
        marked_by: recordData.marked_by || activeStaffProfile.name,
        owner_id: activeStaffProfile.staffId,
        assigned_staff_id: activeStaffProfile.staffId,
        timestamp: nowIso,
        is_verified: true,
      };

      if (existingIndex >= 0) {
        nextRecords = [...prev];
        nextRecords[existingIndex] = {
          ...nextRecords[existingIndex],
          ...enrichedFields,
          status: recordData.status,
          remarks: recordData.remarks,
        };
      } else {
        const newRecord: AttendanceRecord = {
          ...recordData,
          ...enrichedFields,
          id: 'att-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
          timestamp: nowIso,
          locked: false,
        };
        nextRecords = [newRecord, ...prev];
      }

      const verifiedMetrics = calculateVerifiedStudentAttendance(recordData.student_id, nextRecords);
      setStudents((curr) =>
        curr.map((s) =>
          s.student_id === recordData.student_id
            ? { ...s, attendance_rate: verifiedMetrics.overallPercentage }
            : s
        )
      );

      return nextRecords;
    });

    logAuditAction(
      'ATTENDANCE_RECORDED',
      'Attendance',
      `${recordData.course_id}:${recordData.student_id}:${recordData.date}`,
      `Marked ${recordData.student_name} (${recordData.student_id}) as ${recordData.status} for ${recordData.course_name} [${resolvedAcademicYear} · ${resolvedYearOfStudy || ''} · ${resolvedSemester || ''} · ${resolvedSection || ''}] on official class date ${recordData.date}.`
    );
  };

  const bulkMarkAttendance = (
    date: string,
    courseId: string,
    courseName: string,
    status: AttendanceStatus,
    allocation?: ClassAllocation,
    scopedStudentsOverride?: Student[]
  ) => {
    if (!enforceFeatureGuard('feature.attendance.submission')) {
      return;
    }
    const targetRoster = scopedStudentsOverride
      ? scopedStudentsOverride
      : allocation
      ? filterStudentsForAttendanceAllocation({ students, allocation })
      : students;

    const validation = validateProfessorAttendanceSubmission({
      actorRole: currentRole,
      actorStaffId: activeStaffProfile.staffId,
      courseId,
      classDate: date,
      academicYear: allocation?.academic_year,
      program: allocation?.program,
      yearOfStudy: allocation?.year_of_study,
      semester: allocation?.semester,
      section: allocation?.section,
      allocationId: allocation?.id,
      studentIds: targetRoster.map((s) => s.student_id),
      students: rawStudents,
      courses: rawCourses,
      classAllocations,
      existingRecords: rawAttendanceRecords,
      serverNow: new Date(),
    });

    if (!validation.authorized) {
      addNotification(
        'Batch Attendance Blocked',
        validation.error || 'Cannot mark batch attendance for past, future, or unassigned class sessions.',
        'alert'
      );
      return;
    }

    const matchedAlloc = validation.allocation || allocation;
    const resolvedSessionId = matchedAlloc
      ? `${matchedAlloc.id}:${validation.officialServerDateIST}`
      : `${courseId}:${validation.officialServerDateIST}`;

    const timestamp = new Date().toISOString();
    setAttendanceRecords((prev) => {
      const scopedStudentIds = new Set(targetRoster.map((s) => s.student_id));
      const filtered = prev.filter(
        (r) => !(r.date === date && r.course_id === courseId && scopedStudentIds.has(r.student_id))
      );
      const newEntries: AttendanceRecord[] = targetRoster.map((stu) => ({
        id: 'att-' + Date.now() + '-' + stu.id,
        student_id: stu.student_id,
        student_name: stu.name,
        roll_number: stu.roll_number,
        course_id: courseId,
        course_name: courseName,
        subject_id: matchedAlloc?.course_id || courseId,
        subject_code: matchedAlloc?.course_code,
        allocation_id: matchedAlloc?.id,
        session_id: resolvedSessionId,
        program_id: matchedAlloc?.program_id || stu.program_id,
        program: matchedAlloc?.program || stu.program,
        department: matchedAlloc?.department || stu.department,
        academic_year: matchedAlloc?.academic_year || stu.academic_year || '2026-2027',
        year_of_study: matchedAlloc?.year_of_study || stu.year_of_study,
        semester: matchedAlloc?.semester || stu.semester,
        section: matchedAlloc?.section || stu.section,
        date,
        official_class_date: validation.officialServerDateIST,
        professor_id: activeStaffProfile.staffId,
        status,
        remarks: `Marked ${status} by ${activeStaffProfile.name}`,
        marked_by: activeStaffProfile.name,
        owner_id: activeStaffProfile.staffId,
        assigned_staff_id: activeStaffProfile.staffId,
        timestamp,
        locked: false,
        is_verified: true,
      }));

      const combined = [...newEntries, ...filtered];

      setStudents((curr) =>
        curr.map((s) => {
          const metrics = calculateVerifiedStudentAttendance(s.student_id, combined);
          return metrics.totalSessions > 0 ? { ...s, attendance_rate: metrics.overallPercentage } : s;
        })
      );

      return combined;
    });

    logAuditAction(
      'BULK_ATTENDANCE_MARKED',
      'Attendance',
      courseId,
      `Marked ${targetRoster.length} students as ${status} for ${courseName} (${matchedAlloc?.academic_year || '2026-2027'} · ${matchedAlloc?.year_of_study || ''} · ${matchedAlloc?.semester || ''} · ${matchedAlloc?.section || ''}) on official date ${date}.`
    );
    addNotification(
      'Batch Roll Call Saved',
      `Marked ${targetRoster.length} verified students as ${status} for ${courseName} (${matchedAlloc?.section || 'Class'}) on ${date}.`,
      'success'
    );
  };

  const upsertClassAllocation = async (
    allocationInput: Partial<ClassAllocation> & {
      course_id: string;
      professor_id: string;
      program: string;
      semester: string;
    },
    options?: {
      autoEnrollCohort?: boolean;
      ignoreConflicts?: boolean;
    }
  ): Promise<ClassAllocation | null> => {
    const canManage =
      currentRole === 'super_admin' ||
      currentRole === 'principal' ||
      currentRole === 'college_admin' ||
      currentRole === 'hod';

    if (!canManage) {
      addNotification(
        'Access Denied',
        'Only the Principal, College Admin, Super Admin, or HOD may manage official professor class allocations.',
        'alert'
      );
      return null;
    }

    const crs = rawCourses.find((c) => c.id === allocationInput.course_id || c.course_code === allocationInput.course_code);
    const fac = rawFaculty.find((f) => f.faculty_id === allocationInput.professor_id);
    const nowIso = new Date().toISOString();
    const isEdit = Boolean(allocationInput.id && classAllocations.some((a) => a.id === allocationInput.id));

    const normalized = normalizeClassAllocation({
      id: allocationInput.id || `alloc-${Date.now()}`,
      allocation_code:
        allocationInput.allocation_code || `ALLOC-2026-${String(classAllocations.length + 1).padStart(3, '0')}`,
      course_id: allocationInput.course_id,
      course_code: allocationInput.course_code || crs?.course_code || 'CRS-101',
      course_name: allocationInput.course_name || crs?.course_name || 'Assigned Subject',
      subject: allocationInput.subject || allocationInput.course_name || crs?.course_name || 'Assigned Subject',
      subject_category: allocationInput.subject_category || 'Core',
      department: allocationInput.department || crs?.department || fac?.department || 'School of Computing',
      program: allocationInput.program,
      academic_year: allocationInput.academic_year || '2026-2027',
      year_of_study: allocationInput.year_of_study,
      semester: allocationInput.semester,
      section: allocationInput.section || 'Section A',
      academic_structure: allocationInput.academic_structure,
      professor_id: allocationInput.professor_id,
      professor_name: allocationInput.professor_name || fac?.name || crs?.instructor || 'Assigned Professor',
      schedule: allocationInput.schedule || crs?.schedule || 'Mon / Wed 10:00 - 11:30 AM',
      room: allocationInput.room || crs?.room || 'Main Lecture Hall',
      submission_window_hours: allocationInput.submission_window_hours ?? 24,
      active: allocationInput.active ?? true,
      updated_at: nowIso,
      updated_by: activeStaffProfile.name || activeStaffProfile.staffId || currentRole,
    });

    const conflicts = detectClassAllocationConflicts({
      candidate: normalized,
      existingAllocations: classAllocations,
    });

    const blockingConflicts = conflicts.filter((c) => c.severity === 'error');
    if (!options?.ignoreConflicts && blockingConflicts.length > 0) {
      addNotification(
        'Class Allocation Conflict Detected',
        blockingConflicts[0].message,
        'alert'
      );
      return null;
    }

    try {
      await fetch('/api/attendance/allocations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorStaffId: activeStaffProfile.staffId,
          actorName: activeStaffProfile.name,
          actorDepartment: activeStaffProfile.department,
          action: 'upsert',
          allocation: normalized,
          existingAllocations: classAllocations,
          students: rawStudents,
          autoEnrollCohort: options?.autoEnrollCohort ?? true,
          ignoreConflicts: options?.ignoreConflicts ?? false,
        }),
      });
    } catch {
      // Offline fallback
    }

    setClassAllocations((prev) => {
      const idx = prev.findIndex((a) => a.id === normalized.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = normalized;
        return next;
      }
      return [normalized, ...prev];
    });

    let enrolledSummaryText = '';
    if (options?.autoEnrollCohort !== false) {
      const autoRes = autoEnrollCohortStudentsForAllocation({
        students: rawStudents,
        allocation: normalized,
      });
      if (autoRes.matchedCohortCount > 0) {
        setStudents(autoRes.updatedStudents);
        enrolledSummaryText = ` Auto-enrolled ${autoRes.matchedCohortCount} matching cohort students (${normalized.subject_category || 'Core'}).`;
      }
    }

    logAuditAction(
      isEdit ? 'CLASS_ALLOCATION_EDITED' : 'CLASS_ALLOCATION_UPDATED',
      'Attendance Governance',
      normalized.allocation_code,
      `${isEdit ? 'Updated' : 'Assigned'} ${normalized.professor_name} (${normalized.professor_id}) to ${normalized.course_code} (${normalized.subject_category || 'Core'}) [${normalized.academic_year} · ${normalized.program} · ${normalized.year_of_study} · ${normalized.semester} · ${normalized.section} · ${normalized.schedule} · ${normalized.room}].${enrolledSummaryText}`
    );
    addNotification(
      isEdit ? 'Class Allocation Updated' : 'Class Allocation Saved',
      `${normalized.course_code} (${normalized.section}, ${normalized.year_of_study} / ${normalized.semester}) assigned to ${normalized.professor_name}.${enrolledSummaryText}`,
      'success'
    );
    return normalized;
  };

  const toggleClassAllocationActive = async (allocationId: string): Promise<ClassAllocation | null> => {
    const canManage =
      currentRole === 'super_admin' ||
      currentRole === 'principal' ||
      currentRole === 'college_admin' ||
      currentRole === 'hod';
    if (!canManage) {
      addNotification('Access Denied', 'Only Principal, Admin, Super Admin, or HOD can activate or suspend class allocations.', 'alert');
      return null;
    }

    const target = classAllocations.find((a) => a.id === allocationId);
    if (!target) return null;

    const nowIso = new Date().toISOString();
    const toggled = normalizeClassAllocation({
      ...target,
      active: target.active === false ? true : false,
      updated_at: nowIso,
      updated_by: activeStaffProfile.name || activeStaffProfile.staffId || currentRole,
    });

    try {
      await fetch('/api/attendance/allocations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorStaffId: activeStaffProfile.staffId,
          actorName: activeStaffProfile.name,
          actorDepartment: activeStaffProfile.department,
          action: 'toggle_active',
          allocationId,
          existingAllocations: classAllocations,
        }),
      });
    } catch {
      // Offline fallback
    }

    setClassAllocations((prev) => prev.map((a) => (a.id === allocationId ? toggled : a)));

    logAuditAction(
      toggled.active ? 'CLASS_ALLOCATION_ACTIVATED' : 'CLASS_ALLOCATION_SUSPENDED',
      'Attendance Governance',
      toggled.allocation_code,
      `${activeStaffProfile.name} (${currentRole}) ${toggled.active ? 'activated' : 'suspended'} class allocation ${toggled.allocation_code} (${toggled.course_code} · ${toggled.section} · ${toggled.professor_name}).`,
      toggled.active ? 'info' : 'warning'
    );
    addNotification(
      toggled.active ? 'Class Allocation Activated' : 'Class Allocation Suspended',
      `${toggled.course_code} (${toggled.section}) for ${toggled.professor_name} is now ${toggled.active ? 'Active in Professor Attendance Filters' : 'Suspended from Professor Attendance Filters'}.`,
      toggled.active ? 'success' : 'warning'
    );
    return toggled;
  };

  const deleteClassAllocation = async (allocationId: string): Promise<boolean> => {
    const canManage =
      currentRole === 'super_admin' ||
      currentRole === 'principal' ||
      currentRole === 'college_admin' ||
      currentRole === 'hod';
    if (!canManage) {
      addNotification('Access Denied', 'Only Principal, Admin, Super Admin, or HOD can remove class allocations.', 'alert');
      return false;
    }

    const target = classAllocations.find((a) => a.id === allocationId);
    if (!target) return false;

    try {
      await fetch('/api/attendance/allocations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorStaffId: activeStaffProfile.staffId,
          actorName: activeStaffProfile.name,
          actorDepartment: activeStaffProfile.department,
          action: 'delete',
          allocationId,
          existingAllocations: classAllocations,
        }),
      });
    } catch {
      // Offline fallback
    }

    setClassAllocations((prev) => prev.filter((a) => a.id !== allocationId));
    logAuditAction(
      'CLASS_ALLOCATION_REMOVED',
      'Attendance Governance',
      target.allocation_code,
      `Removed class allocation ${target.allocation_code} (${target.course_code} — ${target.professor_name}).`
    );
    addNotification('Class Allocation Removed', `Removed ${target.course_code} (${target.section}) allocation.`, 'info');
    return true;
  };

  const updateStudentSubjectCategory = async (
    studentId: string,
    courseId: string,
    newCategory: 'Core' | 'Elective',
    context?: {
      course_code?: string;
      course_name?: string;
      academic_year?: string;
      year_of_study?: string;
      semester?: string;
      section?: string;
    }
  ): Promise<boolean> => {
    const targetStu = rawStudents.find((s) => s.student_id === studentId || s.id === studentId);
    if (!targetStu) return false;

    const validation = toggleStudentSubjectEnrolmentCategory({
      actorRole: currentRole,
      student: targetStu,
      courseId,
      courseCode: context?.course_code,
      courseName: context?.course_name,
      newCategory,
      academicYear: context?.academic_year,
      yearOfStudy: context?.year_of_study,
      semester: context?.semester,
      section: context?.section,
    });

    if (!validation.authorized || !validation.updatedStudent) {
      addNotification(
        'Access Denied',
        validation.error || 'Only Principal, College Admin, or Super Admin can change Core/Elective subject enrolment categories.',
        'alert'
      );
      return false;
    }

    try {
      await fetch('/api/attendance/student-enrolment-category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorStaffId: activeStaffProfile.staffId,
          actorName: activeStaffProfile.name,
          student: targetStu,
          courseId,
          courseCode: context?.course_code,
          courseName: context?.course_name,
          newCategory,
          academicYear: context?.academic_year,
          yearOfStudy: context?.year_of_study,
          semester: context?.semester,
          section: context?.section,
        }),
      });
    } catch {
      // Offline fallback
    }

    const updatedStu = validation.updatedStudent;
    setStudents((prev) =>
      prev.map((s) => (s.id === targetStu.id || s.student_id === targetStu.student_id ? updatedStu : s))
    );

    logAuditAction(
      'STUDENT_SUBJECT_CATEGORY_UPDATED',
      'Attendance Governance',
      `${targetStu.student_id}:${context?.course_code || courseId}`,
      `${activeStaffProfile.name} (${currentRole}) updated ${targetStu.name} (${targetStu.student_id}) subject enrolment in ${context?.course_code || courseId} from ${validation.previousCategory} to ${newCategory}.`,
      'info',
      {
        old_value: validation.previousCategory,
        new_value: newCategory,
      }
    );
    addNotification(
      'Subject Enrolment Category Updated',
      `${targetStu.name} (${targetStu.student_id}) is now enrolled in ${context?.course_code || courseId} as an official ${newCategory} Subject.`,
      'success'
    );
    return true;
  };

  const lockAttendanceSession = (courseId: string, classDate: string) => {
    if (!canMarkAttendance) {
      addNotification('Permission Denied', 'Only authorized faculty or administrators can lock an attendance session.', 'alert');
      return;
    }
    setAttendanceRecords((prev) =>
      prev.map((r) =>
        r.course_id === courseId && r.date === classDate ? { ...r, locked: true } : r
      )
    );
    logAuditAction(
      'ATTENDANCE_SESSION_LOCKED',
      'Attendance',
      `${courseId}:${classDate}`,
      `Locked attendance session for ${courseId} on ${classDate}. Further modifications require Principal approval.`
    );
    addNotification(
      'Attendance Session Locked',
      `Session ${courseId} (${classDate}) is now locked. Any post-window change requires a Principal Correction Request.`,
      'info'
    );
  };

  const requestAttendanceCorrection = async (params: {
    student_id: string;
    student_name: string;
    course_id: string;
    course_code: string;
    course_name: string;
    class_date: string;
    old_status: AttendanceStatus;
    new_status: AttendanceStatus;
    reason: string;
  }): Promise<AttendanceCorrectionRequest | null> => {
    if (!enforceFeatureGuard('feature.attendance.corrections')) {
      return null;
    }
    const validation = validateAttendanceCorrectionRequest({
      actorRole: currentRole,
      actorStaffId: activeStaffProfile.staffId,
      studentId: params.student_id,
      courseId: params.course_id,
      classDate: params.class_date,
      oldStatus: params.old_status,
      newStatus: params.new_status,
      reason: params.reason,
    });

    if (!validation.authorized) {
      addNotification('Correction Request Invalid', validation.error || 'Invalid correction request.', 'alert');
      return null;
    }

    const newReq: AttendanceCorrectionRequest = {
      id: 'att-corr-' + Date.now(),
      correction_code: `ATT-CORR-2026-${Math.floor(100 + Math.random() * 900)}`,
      student_id: params.student_id,
      student_name: params.student_name,
      course_id: params.course_id,
      course_code: params.course_code,
      course_name: params.course_name,
      class_date: params.class_date,
      old_status: params.old_status,
      new_status: params.new_status,
      reason: params.reason.trim(),
      requested_by_id: activeStaffProfile.staffId,
      requested_by_name: activeStaffProfile.name,
      requested_by_role: currentRole,
      requested_at: new Date().toISOString(),
      status: 'Pending Principal Approval',
    };

    setAttendanceCorrections((prev) => [newReq, ...prev]);
    logAuditAction(
      'ATTENDANCE_CORRECTION_REQUESTED',
      'Attendance Governance',
      newReq.correction_code,
      `${activeStaffProfile.name} requested backdated attendance correction for ${params.student_name} (${params.class_date}, ${params.course_code}): ${params.old_status} → ${params.new_status}.`,
      'warning',
      {
        reason: params.reason.trim(),
        old_value: params.old_status,
        new_value: params.new_status,
      }
    );
    addNotification(
      'Principal Approval Requested',
      `Correction request ${newReq.correction_code} routed to the Principal's Approval Queue.`,
      'info'
    );
    return newReq;
  };

  const reviewAttendanceCorrection = async (
    correctionId: string,
    decision: 'Approved' | 'Rejected',
    remarks?: string
  ): Promise<boolean> => {
    if (!enforceFeatureGuard('feature.attendance.corrections')) {
      return false;
    }
    const corr = attendanceCorrections.find((c) => c.id === correctionId);
    if (!corr) return false;

    const existingRec = rawAttendanceRecords.find(
      (r) =>
        r.student_id === corr.student_id &&
        (r.course_id === corr.course_id || r.course_name === corr.course_name) &&
        r.date === corr.class_date
    );

    const validation = validateAttendanceCorrectionReview({
      actorRole: currentRole,
      decision,
      correctionRequest: corr,
      existingRecord: existingRec,
      reviewerId: activeStaffProfile.staffId,
      reviewerName: activeStaffProfile.name,
      reviewRemarks: remarks,
    });

    if (!validation.authorized || !validation.updatedRequest) {
      addNotification('Principal Authority Required', validation.error || 'Only the Principal can approve backdated attendance corrections.', 'alert');
      return false;
    }

    setAttendanceCorrections((prev) =>
      prev.map((c) => (c.id === correctionId ? validation.updatedRequest! : c))
    );

    if (decision === 'Approved' && validation.updatedAttendanceRecord) {
      const updatedRec = validation.updatedAttendanceRecord;
      setAttendanceRecords((prev) => {
        const idx = prev.findIndex(
          (r) =>
            r.student_id === corr.student_id &&
            (r.course_id === corr.course_id || r.course_name === corr.course_name) &&
            r.date === corr.class_date
        );
        let nextRecords: AttendanceRecord[];
        if (idx >= 0) {
          nextRecords = [...prev];
          nextRecords[idx] = updatedRec;
        } else {
          nextRecords = [updatedRec, ...prev];
        }

        const metrics = calculateVerifiedStudentAttendance(corr.student_id, nextRecords);
        setStudents((curr) =>
          curr.map((s) =>
            s.student_id === corr.student_id ? { ...s, attendance_rate: metrics.overallPercentage } : s
          )
        );
        return nextRecords;
      });
    }

    logAuditAction(
      decision === 'Approved' ? 'ATTENDANCE_CORRECTION_APPROVED' : 'ATTENDANCE_CORRECTION_REJECTED',
      'Attendance Governance',
      corr.correction_code,
      `Principal ${activeStaffProfile.name} ${decision.toLowerCase()} backdated attendance correction ${corr.correction_code} for ${corr.student_name} (${corr.class_date}).`,
      'critical',
      validation.auditMetadata
    );

    addNotification(
      `Backdated Correction ${decision}`,
      `Request ${corr.correction_code} for ${corr.student_name} has been ${decision.toLowerCase()} by the Principal.`,
      decision === 'Approved' ? 'success' : 'warning'
    );
    return true;
  };

  // Administration Actions
  const createAdminOfficer = (officerData: Omit<AdminOfficer, 'id'>): AdminOfficer => {
    if (!canEditOverall) {
      addNotification('Access Denied', 'Only the Principal Administrator can appoint administrative officers.', 'alert');
      return adminOfficers[0];
    }
    const newOfficer: AdminOfficer = {
      ...officerData,
      id: 'adm-' + Date.now(),
    };
    setAdminOfficers((prev) => [newOfficer, ...prev]);
    addNotification('Administrator Appointed', `${newOfficer.title} ${newOfficer.name} profile created.`, 'info');
    return newOfficer;
  };

  const updateAdminOfficer = (id: string, updates: Partial<AdminOfficer>) => {
    if (!canEditOverall) {
      addNotification('Access Denied', 'Only the Principal Administrator can modify administrative profiles.', 'alert');
      return;
    }
    setAdminOfficers((prev) => prev.map((adm) => (adm.id === id ? { ...adm, ...updates } : adm)));
    addNotification('Administration Updated', 'Administrative leader profile updated successfully.', 'success');
  };

  // Course & Degree Programme Actions (Centralized Course Registry & Automatic Synchronization)
  const createCourse = (courseData: Omit<Course, 'id'>): Course => {
    if (!canEditCourses) {
      addNotification(
        'Access Denied (403)',
        'Only Super Admin, Principal, and Authorised Administration can create official courses. Professors and Students cannot modify central course records.',
        'alert'
      );
      return rawCourses[0];
    }
    const nowIso = new Date().toISOString();
    const newCourse: Course = enrichCentralCourseRecord({
      ...courseData,
      id: 'crs-' + Date.now(),
      owner_id: courseData.assigned_staff_id || activeStaffProfile.staffId,
      assigned_staff_id: courseData.assigned_staff_id || activeStaffProfile.staffId,
      updated_at: nowIso,
      updated_by: activeStaffProfile.name,
    });
    setCourses((prev) => [newCourse, ...prev]);
    void persistEntityMutationToFirestore('courses', newCourse.id, newCourse);
    logAuditAction(
      'COURSE_CREATED',
      'Academics & Courses',
      newCourse.id,
      `Created official course ${newCourse.course_code}: ${newCourse.course_name} (${newCourse.department}, ${newCourse.duration_years}, ${newCourse.status}).`,
      'info',
      {
        action_type: 'CREATE',
        target_collection: 'courses',
        target_reference: `courses/${newCourse.id}`,
        old_value: '—',
        new_value: `${newCourse.course_code}: ${newCourse.course_name} (${newCourse.department})`,
      }
    );
    addNotification('Course Registered', `Course ${newCourse.course_code}: ${newCourse.course_name} added to Central Course Registry.`, 'success');
    return newCourse;
  };

  const updateCourse = (id: string, partial: Partial<Course>): boolean => {
    const validation = validateCourseUpdateRequest({
      actorRole: currentRole,
      entityType: 'course',
      targetId: id,
      updates: partial,
      existingCourses: rawCourses,
      existingPrograms: programs,
    });
    if (!validation.authorized || !validation.valid) {
      addNotification('Course Edit Blocked', validation.error || 'Unauthorized or invalid course update.', 'alert');
      return false;
    }

    const target = rawCourses.find((c) => c.id === id);
    if (!target) return false;

    const nowIso = new Date().toISOString();
    const updatedCourse: Course = enrichCentralCourseRecord({
      ...target,
      ...partial,
      id: target.id,
      updated_at: nowIso,
      updated_by: activeStaffProfile.name,
    });

    const diffs = computeRecordFieldDiffs(target, updatedCourse, [
      'course_code',
      'course_name',
      'department',
      'duration_years',
      'academic_year',
      'academic_structure',
      'total_semesters',
      'semester',
      'status',
      'credits',
      'instructor',
      'max_capacity',
      'schedule',
      'room',
    ]);

    setCourses((prev) => prev.map((c) => (c.id === id ? updatedCourse : c)));
    void persistEntityMutationToFirestore('courses', updatedCourse.id, updatedCourse);

    // Automatically synchronize all linked ERP modules (Students, ClassAllocations, ExamGrades) by immutable course_id
    const syncOutcome = propagateCentralCourseUpdateAcrossERP({
      updatedCourse,
      previousCourse: target,
      students: rawStudents,
      classAllocations,
      examGrades: rawExamGrades,
    });
    setStudents(syncOutcome.synchronizedStudents);
    setClassAllocations(syncOutcome.synchronizedAllocations);
    setExamGrades(syncOutcome.synchronizedExamGrades);

    // Fire-and-forget backend synchronization & RBAC verification
    void fetch('/api/courses/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorRole: currentRole,
        actorId: activeStaffProfile.staffId,
        actorName: activeStaffProfile.name,
        entityType: 'course',
        targetId: id,
        updates: partial,
      }),
    }).catch(() => {});

    logAuditAction(
      'CENTRAL_COURSE_UPDATED',
      'Academics & Courses',
      updatedCourse.id,
      `Updated central course ${updatedCourse.course_code}: ${updatedCourse.course_name} and synchronized linked student, attendance, and examination records.`,
      'info',
      {
        action_type: 'UPDATE',
        target_collection: 'courses',
        target_reference: `courses/${updatedCourse.id}`,
        old_value: `${target.course_code}: ${target.course_name} (${target.department}, ${target.status || 'Active'})`,
        new_value: `${updatedCourse.course_code}: ${updatedCourse.course_name} (${updatedCourse.department}, ${updatedCourse.status || 'Active'})`,
        field_diffs: diffs,
      }
    );

    addNotification(
      'Course Updated & Synchronized Across ERP',
      `${updatedCourse.course_code} (${updatedCourse.course_name}) updated and synchronized across Attendance, Timetable, Examinations, and Student Portal.`,
      'success'
    );
    return true;
  };

  const deleteOrArchiveCourse = (id: string): { success: boolean; archivedInstead?: boolean; message: string } => {
    const guard = validateCourseDeletionGuard({
      actorRole: currentRole,
      entityType: 'course',
      targetId: id,
      students: rawStudents,
      courses: rawCourses,
      programs,
    });

    const target = rawCourses.find((c) => c.id === id);
    if (!target) {
      return { success: false, message: 'Course not found.' };
    }

    if (!guard.allowed) {
      if (guard.status === 403) {
        addNotification('Access Denied (403)', guard.error || 'Unauthorized role.', 'alert');
        return { success: false, message: guard.error || 'Access denied.' };
      }
      // Enrolled students exist -> block deletion and warn admin
      addNotification('Deletion Blocked — Enrolled Students Present', guard.error || 'Set course to Inactive instead.', 'warning');
      return {
        success: false,
        archivedInstead: false,
        message: guard.error || 'Cannot delete course with enrolled students.',
      };
    }

    setCourses((prev) => prev.filter((c) => c.id !== id));
    logAuditAction(
      'CENTRAL_COURSE_DELETED',
      'Academics & Courses',
      target.id,
      `Deleted empty course ${target.course_code}: ${target.course_name} (0 enrolled students).`,
      'warning',
      {
        action_type: 'DELETE',
        target_collection: 'courses',
        target_reference: `courses/${target.id}`,
        old_value: `${target.course_code}: ${target.course_name}`,
        new_value: 'DELETED',
      }
    );
    addNotification('Course Deleted', `Removed empty course ${target.course_code} (${target.course_name}).`, 'info');
    return { success: true, message: `Deleted ${target.course_code}.` };
  };

  const createDegreeProgram = (programData: Omit<DegreeProgram, 'id'>): DegreeProgram => {
    if (!canEditCourses) {
      addNotification(
        'Access Denied (403)',
        'Only Super Admin, Principal, and Authorised Administration can create official degree programmes.',
        'alert'
      );
      return programs[0];
    }
    const nowIso = new Date().toISOString();
    const newProg: DegreeProgram = enrichCentralProgramRecord({
      ...programData,
      id: 'prog-' + Date.now(),
      updated_at: nowIso,
      updated_by: activeStaffProfile.name,
    });
    setPrograms((prev) => [newProg, ...prev]);
    void persistEntityMutationToFirestore('programs', newProg.id, newProg);
    logAuditAction(
      'DEGREE_PROGRAM_CREATED',
      'Academics & Courses',
      newProg.id,
      `Created official programme ${newProg.code}: ${newProg.name} (${newProg.department}).`,
      'info',
      {
        action_type: 'CREATE',
        target_collection: 'programs',
        target_reference: `programs/${newProg.id}`,
        old_value: '—',
        new_value: `${newProg.code}: ${newProg.name}`,
      }
    );
    addNotification('Degree Programme Registered', `Registered ${newProg.code}: ${newProg.name} in Central Course Registry.`, 'success');
    return newProg;
  };

  const updateDegreeProgram = (id: string, partial: Partial<DegreeProgram>): boolean => {
    const validation = validateCourseUpdateRequest({
      actorRole: currentRole,
      entityType: 'program',
      targetId: id,
      updates: partial,
      existingCourses: rawCourses,
      existingPrograms: programs,
    });
    if (!validation.authorized || !validation.valid) {
      addNotification('Programme Edit Blocked', validation.error || 'Unauthorized or invalid programme update.', 'alert');
      return false;
    }

    const target = programs.find((p) => p.id === id);
    if (!target) return false;

    const nowIso = new Date().toISOString();
    const updatedProg: DegreeProgram = enrichCentralProgramRecord({
      ...target,
      ...partial,
      id: target.id,
      updated_at: nowIso,
      updated_by: activeStaffProfile.name,
    });

    const diffs = computeRecordFieldDiffs(target, updatedProg, [
      'code',
      'name',
      'department',
      'degree_type',
      'duration_years',
      'academic_year',
      'academic_structure',
      'total_semesters',
      'total_credits',
      'tuition_per_credit',
      'head_of_department',
      'status',
    ]);

    setPrograms((prev) => prev.map((p) => (p.id === id ? updatedProg : p)));
    void persistEntityMutationToFirestore('programs', updatedProg.id, updatedProg);

    const syncOutcome = propagateCentralProgramUpdateAcrossERP({
      updatedProgram: updatedProg,
      previousProgram: target,
      students: rawStudents,
      classAllocations,
      feeInvoices: rawFeeInvoices,
      applicants: rawApplicants,
    });
    setStudents(syncOutcome.synchronizedStudents);
    setClassAllocations(syncOutcome.synchronizedAllocations);
    setFeeInvoices(syncOutcome.synchronizedFeeInvoices);
    setApplicants(syncOutcome.synchronizedApplicants);

    logAuditAction(
      'CENTRAL_PROGRAM_UPDATED',
      'Academics & Courses',
      updatedProg.id,
      `Updated degree programme ${updatedProg.code}: ${updatedProg.name} and synchronized linked Student Portal, Attendance, Admissions, and Fee records.`,
      'info',
      {
        action_type: 'UPDATE',
        target_collection: 'programs',
        target_reference: `programs/${updatedProg.id}`,
        old_value: `${target.code}: ${target.name} (${target.department}, ${target.status || 'Active'})`,
        new_value: `${updatedProg.code}: ${updatedProg.name} (${updatedProg.department}, ${updatedProg.status || 'Active'})`,
        field_diffs: diffs,
      }
    );

    addNotification(
      'Programme Updated & Synchronized Across ERP',
      `${updatedProg.code} (${updatedProg.name}) updated and automatically synchronized across Student Portal, Attendance, Admissions, and Fees.`,
      'success'
    );
    return true;
  };

  const deleteOrArchiveDegreeProgram = (id: string): { success: boolean; archivedInstead?: boolean; message: string } => {
    const guard = validateCourseDeletionGuard({
      actorRole: currentRole,
      entityType: 'program',
      targetId: id,
      students: rawStudents,
      courses: rawCourses,
      programs,
    });

    const target = programs.find((p) => p.id === id);
    if (!target) {
      return { success: false, message: 'Programme not found.' };
    }

    if (!guard.allowed) {
      if (guard.status === 403) {
        addNotification('Access Denied (403)', guard.error || 'Unauthorized role.', 'alert');
        return { success: false, message: guard.error || 'Access denied.' };
      }
      addNotification('Deletion Blocked — Enrolled Students Present', guard.error || 'Set programme to Inactive instead.', 'warning');
      return {
        success: false,
        archivedInstead: false,
        message: guard.error || 'Cannot delete programme with enrolled students.',
      };
    }

    setPrograms((prev) => prev.filter((p) => p.id !== id));
    logAuditAction(
      'CENTRAL_PROGRAM_DELETED',
      'Academics & Courses',
      target.id,
      `Deleted empty degree programme ${target.code}: ${target.name} (0 enrolled students).`,
      'warning',
      {
        action_type: 'DELETE',
        target_collection: 'programs',
        target_reference: `programs/${target.id}`,
        old_value: `${target.code}: ${target.name}`,
        new_value: 'DELETED',
      }
    );
    addNotification('Programme Deleted', `Removed empty degree programme ${target.code} (${target.name}).`, 'info');
    return { success: true, message: `Deleted ${target.code}.` };
  };

  const enrollStudentInCourse = (courseId: string) => {
    const target = rawCourses.find((c) => c.id === courseId);
    if (
      currentRole !== 'student' &&
      target &&
      !canModifyStaffWork({
        owner_id: target.owner_id,
        assigned_staff_id: target.assigned_staff_id,
        department: target.department,
      })
    ) {
      addNotification('Permission Denied', 'You cannot modify enrollment for another staff member’s course.', 'alert');
      return;
    }
    setCourses((prev) =>
      prev.map((c) => {
        if (c.id === courseId && c.enrolled_count < c.max_capacity) {
          return { ...c, enrolled_count: c.enrolled_count + 1 };
        }
        return c;
      })
    );
    addNotification('Enrollment Updated', 'Student added to course roster.', 'success');
  };

  // Admissions Actions
  const createApplicant = (applicantData: Omit<StudentApplicant, 'id' | 'application_date'>): StudentApplicant => {
    if (!canEditOverall) {
      addNotification('Permission Denied', 'Only authorized admissions administrators can create applicant records.', 'alert');
      return rawApplicants[0];
    }
    const newApplicant: StudentApplicant = {
      ...applicantData,
      id: 'app-' + Date.now(),
      application_date: new Date().toISOString().split('T')[0],
    };
    setApplicants((prev) => [newApplicant, ...prev]);
    logAuditAction('ADMISSION_APPLICATION_CREATED', 'Admissions', newApplicant.id, `New applicant: ${newApplicant.applicant_name}.`);
    addNotification('Admissions Application Received', `Application received from ${newApplicant.applicant_name} for ${newApplicant.program_applied}.`, 'info');
    return newApplicant;
  };

  const updateApplicantStatus = (id: string, status: AdmissionStatus) => {
    if (!canEditOverall) {
      addNotification('Permission Denied', 'Only the Administrator can change applicant status.', 'alert');
      return;
    }
    setApplicants((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    logAuditAction('APPLICANT_STATUS_CHANGED', 'Admissions', id, `Changed applicant status to ${status}.`);
  };

  const admitApplicantToStudent = (applicantId: string) => {
    if (!canEditOverall) {
      addNotification('Permission Denied', 'Only the Administrator can matriculate applicants.', 'alert');
      return;
    }
    const app = rawApplicants.find((a) => a.id === applicantId);
    if (!app) return;

    const studentNumber = generateDocNumber('STU', rawStudents.length + 1);

    createStudent({
      student_id: studentNumber,
      name: app.applicant_name,
      email: app.email,
      phone: app.phone,
      program: app.program_applied,
      department: app.program_applied.includes('Computing') || app.program_applied.includes('Data')
        ? 'School of Computing'
        : app.program_applied.includes('Biotechnology')
        ? 'School of Life Sciences'
        : 'School of Engineering',
      semester: 'Semester 1 (Freshman / Year 1)',
      status: 'Enrolled',
      standing: 'Good Standing',
      gpa: app.prior_gpa || 3.8,
      credits_completed: 0,
      advisor: 'Dr. Robert Vance',
      assigned_staff_id: 'FAC-1001',
      assigned_staff_ids: ['FAC-1001', 'BUR-DU-05'],
      dorm_room: 'Freshman Innovation Quad',
      joined_date: new Date().toISOString().split('T')[0],
    });

    setApplicants((prev) => prev.map((a) => (a.id === applicantId ? { ...a, status: 'Enrolled' } : a)));
    addNotification('Applicant Admitted & Matriculated', `${app.applicant_name} is now officially registered as Student ${studentNumber}!`, 'success');
  };

  // Faculty Actions (Fixed Bug #1: rawFaculty reference)
  const createFacultyMember = (memberData: Omit<FacultyMember, 'id'>): FacultyMember => {
    if (!canEditOverall) {
      addNotification('Permission Denied', 'Only the Administrator can appoint new faculty members.', 'alert');
      return rawFaculty[0];
    }
    const newMember: FacultyMember = {
      ...memberData,
      id: 'fac-' + Date.now(),
    };
    setFaculty((prev) => [newMember, ...prev]);
    logAuditAction('FACULTY_APPOINTED', 'Faculty & HR', newMember.faculty_id, `Appointed ${newMember.title} ${newMember.name}.`);
    addNotification('Faculty Appointed', `${newMember.title} ${newMember.name} joined ${newMember.department}.`, 'info');
    return newMember;
  };

  // Campus Asset Actions (Fixed Bug #2: custodian vs assigned_staff_id / owner_id)
  const createCampusAsset = (assetData: Omit<CampusAsset, 'id'>): CampusAsset => {
    if (currentRole === 'student' || currentRole === 'parent' || currentRole === 'auditor') {
      addNotification('Permission Denied', 'You cannot register institutional assets.', 'alert');
      return rawCampusAssets[0];
    }
    const newAsset: CampusAsset = {
      ...assetData,
      id: 'ast-' + Date.now(),
      owner_id: assetData.assigned_staff_id || activeStaffProfile.staffId,
      assigned_staff_id: assetData.assigned_staff_id || activeStaffProfile.staffId,
    };
    setCampusAssets((prev) => [newAsset, ...prev]);
    logAuditAction('ASSET_REGISTERED', 'Inventory & Assets', newAsset.asset_code, `Cataloged ${newAsset.asset_name}.`);
    addNotification('Asset Tagged', `${newAsset.asset_name} cataloged under ${newAsset.department}.`, 'success');
    return newAsset;
  };

  const updateCampusAssetStatus = (id: string, status: CampusAsset['status']) => {
    if (currentRole === 'student' || currentRole === 'parent' || currentRole === 'auditor') {
      addNotification('Permission Denied', 'You cannot modify campus asset status.', 'alert');
      return;
    }
    const targetAsset = rawCampusAssets.find((a) => a.id === id);
    if (
      !canEditOverall &&
      currentRole !== 'staff' &&
      targetAsset &&
      !canModifyStaffWork({
        owner_id: targetAsset.owner_id,
        assigned_staff_id: targetAsset.assigned_staff_id,
        department: targetAsset.department,
      }) &&
      targetAsset.custodian !== activeStaffProfile.name
    ) {
      addNotification('Permission Denied', 'You can only update assets assigned to your custody.', 'alert');
      return;
    }
    setCampusAssets((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    logAuditAction('ASSET_STATUS_UPDATED', 'Inventory & Assets', id, `Updated asset ${id} status to ${status}.`);
  };

  // Tuition Fee Invoices (Fixed Bug #4: Standardized ₹ currency formatting)
  const createFeeInvoice = (invoiceData: Partial<FeeInvoice>, autoSubmit: boolean = false): FeeInvoice => {
    if (!canEditAccounts) {
      addNotification('Permission Denied', 'Only authorized Accounts Staff or Administrators can issue fee invoices.', 'alert');
      return rawFeeInvoices[0];
    }
    const docNumber = generateDocNumber('ACC-FEE', rawFeeInvoices.length + 1);
    const totals = calculateDocumentTotals(invoiceData.items || [], invoiceData.tax_rate ?? 0);

    const newInvoice: FeeInvoice = {
      id: 'fee-' + Date.now(),
      name: docNumber,
      student_id: invoiceData.student_id || '',
      student_name: invoiceData.student_name || 'Walk-in Student',
      program: invoiceData.program || '',
      semester: invoiceData.semester || university.current_term,
      posting_date: invoiceData.posting_date || new Date().toISOString().split('T')[0],
      due_date: invoiceData.due_date || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      docstatus: autoSubmit ? 'Submitted' : 'Draft',
      status: autoSubmit ? 'Submitted' : 'Draft',
      items: invoiceData.items || [],
      net_total: totals.net_total,
      tax_rate: 0,
      tax_amount: 0,
      grand_total: totals.grand_total,
      outstanding_amount: totals.grand_total,
      notes: invoiceData.notes || 'Official tuition billing statement approved by University Bursar.',
      created_at: new Date().toISOString(),
      owner_id: activeStaffProfile.staffId,
      assigned_staff_id: activeStaffProfile.staffId,
    };

    if (autoSubmit) {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === newInvoice.student_id || s.student_id === newInvoice.student_id
            ? { ...s, outstanding_fees: s.outstanding_fees + newInvoice.grand_total, fee_status: 'Unpaid' }
            : s
        )
      );

      const arGl: GeneralLedgerEntry = {
        id: 'gl-' + Date.now(),
        posting_date: newInvoice.posting_date,
        account: 'Tuition & Student Fees Receivable',
        voucher_type: 'Student Fee Invoice',
        voucher_no: newInvoice.name,
        debit: newInvoice.grand_total,
        credit: 0,
        remarks: `Tuition billed to ${newInvoice.student_name}`,
      };

      const revenueGl: GeneralLedgerEntry = {
        id: 'gl-' + (Date.now() + 1),
        posting_date: newInvoice.posting_date,
        account: 'Academic Tuition & Instruction Revenue',
        voucher_type: 'Student Fee Invoice',
        voucher_no: newInvoice.name,
        debit: 0,
        credit: newInvoice.net_total,
        remarks: `Instruction revenue recognized on ${newInvoice.name}`,
      };

      setLedgerEntries((prev) => [arGl, revenueGl, ...prev]);
    }

    setFeeInvoices((prev) => [newInvoice, ...prev]);
    void persistEntityMutationToFirestore('fee_invoices', newInvoice.id, newInvoice);
    logAuditAction(
      'FEE_INVOICE_CREATED',
      'Fees & Finance',
      newInvoice.name,
      `Created invoice ${newInvoice.name} for ${newInvoice.student_name} (₹${newInvoice.grand_total.toLocaleString('en-IN')}).`,
      'info',
      {
        action_type: 'FEE_PAYMENT',
        target_collection: 'fee_invoices',
        target_reference: `fee_invoices/${newInvoice.name}`,
        old_value: '—',
        new_value: `${newInvoice.status} (₹${newInvoice.grand_total.toLocaleString('en-IN')})`,
        field_diffs: [
          { field: 'status', old_value: '—', new_value: newInvoice.status },
          { field: 'grand_total', old_value: '0', new_value: `₹${newInvoice.grand_total.toLocaleString('en-IN')}` },
          { field: 'student_id', old_value: '—', new_value: newInvoice.student_id },
        ],
      }
    );
    addNotification(
      autoSubmit ? 'Fee Invoice Submitted' : 'Draft Fee Statement Created',
      `Statement ${newInvoice.name} for ${newInvoice.student_name} (₹${newInvoice.grand_total.toLocaleString('en-IN')}) ${autoSubmit ? 'submitted and posted to General Ledger.' : 'saved as Draft.'}`,
      autoSubmit ? 'success' : 'info'
    );
    return newInvoice;
  };

  const updateFeeInvoice = (id: string, partial: Partial<FeeInvoice>) => {
    const target = rawFeeInvoices.find((i) => i.id === id);
    if (!canEditAccounts || (target && !canModifyStaffWork({ owner_id: target.owner_id, assigned_staff_id: target.assigned_staff_id }))) {
      addNotification('Permission Denied', 'You can only modify fee invoices assigned to your staff ID.', 'alert');
      return;
    }
    let updatedSnapshot: FeeInvoice | null = null;
    setFeeInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id !== id) return inv;
        const updated = { ...inv, ...partial };
        if (partial.items) {
          const totals = calculateDocumentTotals(updated.items, 0);
          updated.net_total = totals.net_total;
          updated.grand_total = totals.grand_total;
          if (updated.status === 'Draft' || updated.status === 'Submitted') {
            updated.outstanding_amount = totals.grand_total;
          }
        }
        updatedSnapshot = updated;
        return updated;
      })
    );
    if (target && updatedSnapshot) {
      const diffs = computeRecordFieldDiffs(target, updatedSnapshot, ['status', 'grand_total', 'outstanding_amount', 'due_date']);
      void persistEntityMutationToFirestore('fee_invoices', target.id, updatedSnapshot);
      logAuditAction(
        'FEE_INVOICE_UPDATED',
        'Fees & Finance',
        target.name,
        `Updated fee invoice ${target.name} for ${target.student_name}.`,
        'info',
        {
          action_type: 'FEE_PAYMENT',
          target_collection: 'fee_invoices',
          target_reference: `fee_invoices/${target.name}`,
          field_diffs: diffs,
        }
      );
    }
  };

  const submitFeeInvoice = (id: string) => {
    const inv = rawFeeInvoices.find((i) => i.id === id);
    if (!inv || inv.docstatus === 'Submitted') return;
    if (!canEditAccounts || !canModifyStaffWork({ owner_id: inv.owner_id, assigned_staff_id: inv.assigned_staff_id })) {
      addNotification('Permission Denied', 'You can only submit fee statements assigned to your account.', 'alert');
      return;
    }

    setStudents((prev) =>
      prev.map((s) =>
        s.id === inv.student_id || s.student_id === inv.student_id
          ? { ...s, outstanding_fees: s.outstanding_fees + inv.grand_total, fee_status: 'Unpaid' }
          : s
      )
    );

    const arGl: GeneralLedgerEntry = {
      id: 'gl-' + Date.now(),
      posting_date: inv.posting_date,
      account: 'Tuition & Student Fees Receivable',
      voucher_type: 'Student Fee Invoice',
      voucher_no: inv.name,
      debit: inv.grand_total,
      credit: 0,
      remarks: `Tuition billed to ${inv.student_name}`,
    };

    const revenueGl: GeneralLedgerEntry = {
      id: 'gl-' + (Date.now() + 1),
      posting_date: inv.posting_date,
      account: 'Academic Tuition & Instruction Revenue',
      voucher_type: 'Student Fee Invoice',
      voucher_no: inv.name,
      debit: 0,
      credit: inv.net_total,
      remarks: `Instruction revenue recognized on ${inv.name}`,
    };

    setLedgerEntries((prev) => [arGl, revenueGl, ...prev]);

    const submittedInv: FeeInvoice = {
      ...inv,
      docstatus: 'Submitted',
      status: 'Submitted',
      outstanding_amount: inv.grand_total,
    };
    setFeeInvoices((prev) =>
      prev.map((i) => (i.id === id ? submittedInv : i))
    );
    void persistEntityMutationToFirestore('fee_invoices', inv.id, submittedInv);

    logAuditAction(
      'FEE_INVOICE_SUBMITTED',
      'Fees & Finance',
      inv.name,
      `Submitted invoice ${inv.name} to General Ledger.`,
      'info',
      {
        action_type: 'FEE_PAYMENT',
        target_collection: 'fee_invoices',
        target_reference: `fee_invoices/${inv.name}`,
        old_value: inv.status,
        new_value: 'Submitted',
        field_diffs: [
          { field: 'status', old_value: inv.status, new_value: 'Submitted' },
          { field: 'outstanding_amount', old_value: `₹${inv.outstanding_amount}`, new_value: `₹${inv.grand_total}` },
        ],
      }
    );
    addNotification('Fee Statement Submitted', `Invoice ${inv.name} posted. Student accounts & General Ledger updated.`, 'success');
  };

  const markFeeInvoicePaid = (id: string) => {
    const inv = rawFeeInvoices.find((i) => i.id === id);
    if (!inv) return;
    if (!canEditAccounts || !canModifyStaffWork({ owner_id: inv.owner_id, assigned_staff_id: inv.assigned_staff_id })) {
      addNotification('Permission Denied', 'Only the assigned accounts officer can mark this invoice paid directly.', 'alert');
      return;
    }

    const amountCleared = inv.outstanding_amount > 0 ? inv.outstanding_amount : inv.grand_total;

    const paidInv: FeeInvoice = { ...inv, status: 'Verified / Paid', outstanding_amount: 0 };
    setFeeInvoices((prev) =>
      prev.map((i) => (i.id === id ? paidInv : i))
    );
    void persistEntityMutationToFirestore('fee_invoices', inv.id, paidInv);

    setStudents((prev) =>
      prev.map((s) => {
        if (s.id !== inv.student_id && s.student_id !== inv.student_id) return s;
        const nextOut = Math.max(0, s.outstanding_fees - amountCleared);
        return {
          ...s,
          outstanding_fees: nextOut,
          fee_status: nextOut === 0 ? 'Verified / Paid' : s.fee_status,
        };
      })
    );

    const treasuryGl: GeneralLedgerEntry = {
      id: 'gl-' + Date.now(),
      posting_date: new Date().toISOString().split('T')[0],
      account: 'University Operating Endowment & Treasury',
      voucher_type: 'Student Fee Payment',
      voucher_no: 'PAY-' + inv.name,
      debit: amountCleared,
      credit: 0,
      remarks: `Tuition settlement from ${inv.student_name}`,
    };

    const arGl: GeneralLedgerEntry = {
      id: 'gl-' + (Date.now() + 1),
      posting_date: new Date().toISOString().split('T')[0],
      account: 'Tuition & Student Fees Receivable',
      voucher_type: 'Student Fee Payment',
      voucher_no: 'PAY-' + inv.name,
      debit: 0,
      credit: amountCleared,
      remarks: `Cleared receivable on ${inv.name}`,
    };

    setLedgerEntries((prev) => [treasuryGl, arGl, ...prev]);
    logAuditAction(
      'FEE_MARKED_PAID',
      'Fees & Finance',
      inv.name,
      `Cleared ₹${amountCleared.toLocaleString('en-IN')} for ${inv.student_name}.`,
      'info',
      {
        action_type: 'FEE_PAYMENT',
        target_collection: 'fee_invoices',
        target_reference: `fee_invoices/${inv.name}`,
        old_value: `${inv.status} (Outstanding: ₹${inv.outstanding_amount.toLocaleString('en-IN')})`,
        new_value: 'Verified / Paid (Outstanding: ₹0)',
        field_diffs: [
          { field: 'status', old_value: inv.status, new_value: 'Verified / Paid' },
          { field: 'outstanding_amount', old_value: `₹${inv.outstanding_amount.toLocaleString('en-IN')}`, new_value: '₹0' },
        ],
      }
    );
    addNotification('Tuition Payment Cleared', `Payment of ₹${amountCleared.toLocaleString('en-IN')} processed for ${inv.student_name}.`, 'success');
  };

  const cancelFeeInvoice = (id: string) => {
    const inv = rawFeeInvoices.find((i) => i.id === id);
    if (!inv || !canEditAccounts || !canModifyStaffWork({ owner_id: inv.owner_id, assigned_staff_id: inv.assigned_staff_id })) {
      addNotification('Permission Denied', 'You are not authorized to cancel this fee statement.', 'alert');
      return;
    }
    const previousOutstanding = inv.docstatus === 'Submitted' ? inv.outstanding_amount : 0;

    setFeeInvoices((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, docstatus: 'Cancelled', status: 'Cancelled', outstanding_amount: 0 } : item
      )
    );

    if (previousOutstanding > 0) {
      setStudents((prev) =>
        prev.map((s) => {
          if (s.id !== inv.student_id && s.student_id !== inv.student_id) return s;
          const nextOut = Math.max(0, s.outstanding_fees - previousOutstanding);
          return {
            ...s,
            outstanding_fees: nextOut,
            fee_status: nextOut === 0 ? 'Verified / Paid' : s.fee_status,
          };
        })
      );

      const revGl: GeneralLedgerEntry = {
        id: 'gl-' + Date.now(),
        posting_date: new Date().toISOString().split('T')[0],
        account: 'Academic Tuition & Instruction Revenue',
        voucher_type: 'Fee Invoice Cancellation',
        voucher_no: 'CAN-' + inv.name,
        debit: previousOutstanding,
        credit: 0,
        remarks: `Reversed cancelled invoice ${inv.name} for ${inv.student_name}`,
      };
      const arRevGl: GeneralLedgerEntry = {
        id: 'gl-' + (Date.now() + 1),
        posting_date: new Date().toISOString().split('T')[0],
        account: 'Tuition & Student Fees Receivable',
        voucher_type: 'Fee Invoice Cancellation',
        voucher_no: 'CAN-' + inv.name,
        debit: 0,
        credit: previousOutstanding,
        remarks: `Cleared student receivable on cancelled invoice ${inv.name}`,
      };
      setLedgerEntries((prev) => [revGl, arRevGl, ...prev]);
    }

    logAuditAction('FEE_INVOICE_CANCELLED', 'Fees & Finance', inv.name, `Cancelled invoice ${inv.name}.`, 'warning');
    addNotification('Fee Statement Cancelled', 'Billing statement was cancelled and student receivable adjusted.', 'warning');
  };

  const submitStudentFeePayment = async (params: {
    invoice_id: string;
    payment_method: PaymentMethod;
    transaction_reference: string;
    payer_identifier: string;
    proof_url?: string;
  }): Promise<FeeInvoice | null> => {
    if (!enforceFeatureGuard('feature.fees.payment_submission')) {
      return null;
    }
    const inv = rawFeeInvoices.find((i) => i.id === params.invoice_id);
    if (!inv) {
      addNotification('Invoice Not Found', 'Selected fee invoice does not exist.', 'alert');
      return null;
    }

    const actorId =
      currentRole === 'student' || currentRole === 'parent'
        ? currentStudent?.id || activeStudentId
        : activeStaffProfile.staffId;

    const validation = validateStudentFeePaymentSubmission({
      actorRole: currentRole,
      actorId,
      invoice: inv,
      paymentMethod: params.payment_method,
      transactionReference: params.transaction_reference,
      payerIdentifier: params.payer_identifier,
      proofUrl: params.proof_url,
      existingReceipts: rawPaymentReceipts,
      allInvoices: rawFeeInvoices,
    });

    if (!validation.authorized || !validation.updatedInvoice) {
      addNotification('Payment Submission Blocked', validation.error || 'Could not submit payment.', 'alert');
      return null;
    }

    setFeeInvoices((prev) =>
      prev.map((i) => (i.id === inv.id ? validation.updatedInvoice! : i))
    );

    logAuditAction(
      'FEE_PAYMENT_SUBMITTED_PENDING_VERIFICATION',
      'Fees & Finance',
      inv.name,
      `Payment proof/reference ${params.transaction_reference} submitted for ${inv.name} (₹${inv.outstanding_amount.toLocaleString('en-IN')}) via ${params.payment_method} — Status: Payment Submitted / Pending Verification.`,
      'info',
      {
        old_value: inv.status,
        new_value: 'Payment Submitted / Pending Verification',
        reason: `Ref: ${params.transaction_reference}`,
      }
    );

    addNotification(
      'Payment Submitted — Pending Verification',
      `Reference ${params.transaction_reference} recorded for ${inv.name}. Official fee status will update to "Verified / Paid" once verified by the Finance & Accounts Office.`,
      'info'
    );

    return validation.updatedInvoice;
  };

  const verifyStudentFeePayment = async (params: {
    invoice_id: string;
    decision: 'Verified / Paid' | 'Rejected' | 'Refund Pending' | 'Refunded';
    remarks?: string;
  }): Promise<{ invoice: FeeInvoice; receipt?: FeePaymentReceipt } | null> => {
    if (!enforceFeatureGuard('feature.fees.verification')) {
      return null;
    }
    const inv = rawFeeInvoices.find((i) => i.id === params.invoice_id);
    if (!inv) return null;

    const validation = validateFinanceFeeVerification({
      actorRole: currentRole,
      verifierId: activeStaffProfile.staffId,
      verifierName: activeStaffProfile.name,
      invoice: inv,
      decision: params.decision,
      remarks: params.remarks,
      existingReceipts: rawPaymentReceipts,
    });

    if (!validation.authorized || !validation.updatedInvoice) {
      addNotification('Finance Verification Denied', validation.error || 'Unauthorized fee verification attempt.', 'alert');
      return null;
    }

    const updatedInv = validation.updatedInvoice;
    setFeeInvoices((prev) => prev.map((i) => (i.id === inv.id ? updatedInv : i)));

    if (params.decision === 'Verified / Paid' && validation.receipt) {
      const receipt = validation.receipt;
      const amountCleared = receipt.amount_paid;
      setStudents((prev) =>
        prev.map((s) => {
          if (s.id !== inv.student_id && s.student_id !== inv.student_id) return s;
          const nextOut = Math.max(0, s.outstanding_fees - amountCleared);
          return {
            ...s,
            outstanding_fees: nextOut,
            fee_status: nextOut === 0 ? 'Verified / Paid' : s.fee_status,
          };
        })
      );

      setAccounts((prev) =>
        prev.map((acc) => {
          if (acc.account_number === '1110') {
            return { ...acc, balance: acc.balance + amountCleared };
          }
          if (acc.account_number === '1200') {
            return { ...acc, balance: Math.max(0, acc.balance - amountCleared) };
          }
          return acc;
        })
      );

      const bankGl: GeneralLedgerEntry = {
        id: 'gl-' + Date.now(),
        posting_date: receipt.payment_date,
        account:
          receipt.payment_method === 'UPI'
            ? 'Digital Gateway Clearing - Shivaji College'
            : 'SBI Bank - Shivaji College Fee Account',
        voucher_type: 'College Fee Payment Receipt',
        voucher_no: receipt.receipt_no,
        debit: amountCleared,
        credit: 0,
        remarks: `Verified fee settlement for ${inv.student_name} (${inv.name}) by ${activeStaffProfile.name}`,
      };

      const arGl: GeneralLedgerEntry = {
        id: 'gl-' + (Date.now() + 1),
        posting_date: receipt.payment_date,
        account: 'Tuition & Student Fees Receivable',
        voucher_type: 'College Fee Payment Receipt',
        voucher_no: receipt.receipt_no,
        debit: 0,
        credit: amountCleared,
        remarks: `Receivable cleared after Finance verification on ${receipt.receipt_no}`,
      };

      setLedgerEntries((prev) => [bankGl, arGl, ...prev]);
      setPaymentReceipts((prev) => [receipt, ...prev]);
    } else if (params.decision === 'Rejected') {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === inv.student_id || s.student_id === inv.student_id
            ? { ...s, fee_status: 'Rejected' }
            : s
        )
      );
    }

    logAuditAction(
      `FEE_PAYMENT_${params.decision.toUpperCase().replace(/[^A-Z]/g, '_')}`,
      'Fees & Finance',
      inv.name,
      `Finance Officer ${activeStaffProfile.name} (${currentRole}) marked invoice ${inv.name} as "${params.decision}".`,
      params.decision === 'Rejected' ? 'warning' : 'info',
      {
        old_value: inv.status,
        new_value: params.decision,
        reason: params.remarks || 'Finance Verification Review',
      }
    );

    addNotification(
      `Fee Status Updated: ${params.decision}`,
      validation.receipt
        ? `Invoice ${inv.name} verified as Paid. Official Receipt ${validation.receipt.receipt_no} issued.`
        : `Invoice ${inv.name} status updated to "${params.decision}".`,
      params.decision === 'Verified / Paid' ? 'success' : 'warning'
    );

    return { invoice: updatedInv, receipt: validation.receipt };
  };

  // College Fee Payment Processing:
  // - When called by a Student or Parent, NEVER marks invoice as 'Paid' directly; submits as 'Payment Submitted / Pending Verification'.
  // - Only Finance/Accounts or Admin roles can directly verify and issue a final 'Success' receipt.
  const payCollegeFee = (
    invoiceId: string,
    paymentMethod: PaymentMethod,
    payerDetails?: { identifier?: string; bankReference?: string; proofUrl?: string }
  ): FeePaymentReceipt => {
    const inv = feeInvoices.find((i) => i.id === invoiceId);
    if (!inv) throw new Error('Unauthorized or non-existent fee invoice');

    if (
      (currentRole === 'student' || currentRole === 'parent') &&
      currentStudent &&
      inv.student_id !== currentStudent.id &&
      inv.student_id !== currentStudent.student_id
    ) {
      throw new Error('Unauthorized access: Students/Parents can only submit payments for their own fee invoices.');
    }

    const now = new Date();
    const dateStr = getCollegeDateIST(now);
    const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const txnId =
      payerDetails?.bankReference ||
      `UTR-${paymentMethod.replace(/[^a-zA-Z]/g, '').toUpperCase()}-${Date.now().toString().slice(-8)}`;
    const payerId =
      payerDetails?.identifier ||
      (paymentMethod === 'UPI' ? 'student@okhdfcbank' : 'Shivaji College Online Portal');
    const amountToPay = inv.outstanding_amount > 0 ? inv.outstanding_amount : inv.grand_total;

    // CRITICAL REQUIREMENT 5: Student/Parent submissions ALWAYS enter 'Payment Submitted / Pending Verification'
    if (currentRole === 'student' || currentRole === 'parent') {
      void submitStudentFeePayment({
        invoice_id: inv.id,
        payment_method: paymentMethod,
        transaction_reference: txnId,
        payer_identifier: payerId,
        proof_url: payerDetails?.proofUrl,
      });

      return {
        id: 'sub-ack-' + Date.now(),
        receipt_no: `PENDING-VERIFICATION-${Date.now().toString().slice(-5)}`,
        invoice_id: inv.id,
        invoice_name: inv.name,
        student_id: inv.student_id,
        student_name: inv.student_name,
        program: inv.program,
        semester: inv.semester,
        amount_paid: amountToPay,
        payment_method: paymentMethod,
        transaction_id: txnId,
        payment_date: dateStr,
        payment_time: timeStr,
        bank_reference: txnId,
        payer_identifier: payerId,
        status: 'Pending',
      };
    }

    // Authorized Finance / Admin officer direct verification
    const receiptNo = generateDocNumber('SHIVAJI-REC', rawPaymentReceipts.length + 101);
    const receipt: FeePaymentReceipt = {
      id: 'rcpt-' + Date.now(),
      receipt_no: receiptNo,
      invoice_id: inv.id,
      invoice_name: inv.name,
      student_id: inv.student_id,
      student_name: inv.student_name,
      program: inv.program,
      semester: inv.semester,
      amount_paid: amountToPay,
      payment_method: paymentMethod,
      transaction_id: txnId,
      payment_date: dateStr,
      payment_time: timeStr,
      bank_reference: txnId,
      payer_identifier: payerId,
      status: 'Success',
    };

    setFeeInvoices((prev) =>
      prev.map((i) =>
        i.id === invoiceId
          ? {
              ...i,
              status: 'Verified / Paid',
              outstanding_amount: 0,
              verified_by: activeStaffProfile.staffId,
              verified_by_name: activeStaffProfile.name,
              verified_at: now.toISOString(),
              transaction_reference: txnId,
            }
          : i
      )
    );

    setStudents((prev) =>
      prev.map((s) =>
        s.id === inv.student_id || s.student_id === inv.student_id
          ? { ...s, outstanding_fees: Math.max(0, s.outstanding_fees - amountToPay) }
          : s
      )
    );

    const bankGl: GeneralLedgerEntry = {
      id: 'gl-' + Date.now(),
      posting_date: dateStr,
      account: paymentMethod === 'UPI' ? 'Digital Gateway Clearing - Shivaji College' : 'SBI Bank - Shivaji College Fee Account',
      voucher_type: 'College Fee Payment Receipt',
      voucher_no: receipt.receipt_no,
      debit: amountToPay,
      credit: 0,
      remarks: `Tuition & college fee settlement for ${inv.student_name} (${inv.name}) via ${paymentMethod}`,
    };

    const arGl: GeneralLedgerEntry = {
      id: 'gl-' + (Date.now() + 1),
      posting_date: dateStr,
      account: 'Tuition & Student Fees Receivable',
      voucher_type: 'College Fee Payment Receipt',
      voucher_no: receipt.receipt_no,
      debit: 0,
      credit: amountToPay,
      remarks: `Student receivable cleared on receipt ${receipt.receipt_no}`,
    };

    setLedgerEntries((prev) => [bankGl, arGl, ...prev]);
    setPaymentReceipts((prev) => [receipt, ...prev]);
    logAuditAction(
      'ONLINE_FEE_VERIFIED_PAID',
      'Fees & Finance',
      receipt.receipt_no,
      `Verified ₹${amountToPay.toLocaleString('en-IN')} via ${paymentMethod} for ${inv.student_name} (${inv.name}).`,
      'info',
      {
        action_type: 'FEE_PAYMENT',
        target_collection: 'fee_invoices',
        target_reference: `fee_invoices/${inv.name}`,
        old_value: `${inv.status} (₹${inv.outstanding_amount.toLocaleString('en-IN')})`,
        new_value: `Verified / Paid (Receipt: ${receipt.receipt_no})`,
        field_diffs: [
          { field: 'status', old_value: inv.status, new_value: 'Verified / Paid' },
          { field: 'outstanding_amount', old_value: `₹${inv.outstanding_amount.toLocaleString('en-IN')}`, new_value: '₹0' },
          { field: 'payment_method', old_value: '—', new_value: paymentMethod },
          { field: 'receipt_no', old_value: '—', new_value: receipt.receipt_no },
        ],
      }
    );

    addNotification(
      'Fee Payment Verified & Receipt Issued',
      `Receipt ${receipt.receipt_no} generated for ${inv.student_name} (₹${amountToPay.toLocaleString('en-IN')}) via ${paymentMethod}.`,
      'success'
    );

    return receipt;
  };

  // Exam Grading Operations — Professor & Examination Authority Controlled
  const recordExamGrade = (gradeInput: Omit<ExamGrade, 'id' | 'evaluation_date'>): ExamGrade => {
    if (!enforceFeatureGuard('feature.exams.marks_entry')) {
      return examGrades[0];
    }
    const validation = validateExamMarksSubmission({
      actorRole: currentRole,
      actorStaffId: activeStaffProfile.staffId,
      actorName: activeStaffProfile.name,
      studentId: gradeInput.student_id,
      studentName: gradeInput.student_name,
      courseId: gradeInput.course_id || gradeInput.course_code,
      semester: gradeInput.semester,
      internalMarks: gradeInput.internal_marks,
      midtermMarks: gradeInput.midterm_marks,
      finalMarks: gradeInput.final_marks,
      courses: rawCourses,
      classAllocations,
      publishImmediately: currentRole === 'exam_controller' || canEditOverall,
    });

    if (!validation.authorized || !validation.gradeRecord) {
      addNotification('Grade Submission Blocked', validation.error || 'Unauthorized or invalid marks entry.', 'alert');
      return examGrades[0];
    }

    const existingGrade = rawExamGrades.find(
      (g) =>
        (g.student_id === gradeInput.student_id || g.student_name === gradeInput.student_name) &&
        (g.course_id === gradeInput.course_id || g.course_code === gradeInput.course_code)
    );

    const saved: ExamGrade = {
      ...validation.gradeRecord,
      id: existingGrade?.id || 'grd-' + Date.now(),
    };

    const gradeDiffs = computeRecordFieldDiffs(existingGrade, saved, [
      'internal_marks',
      'midterm_marks',
      'final_marks',
      'total_marks',
      'letter_grade',
      'grade_point',
      'publication_status',
    ]);

    setExamGrades((prev) => {
      const idx = prev.findIndex(
        (g) =>
          (g.student_id === gradeInput.student_id || g.student_name === gradeInput.student_name) &&
          (g.course_id === gradeInput.course_id || g.course_code === gradeInput.course_code)
      );
      let nextGrades: ExamGrade[];
      if (idx >= 0) {
        nextGrades = [...prev];
        nextGrades[idx] = { ...saved, id: prev[idx].id };
      } else {
        nextGrades = [saved, ...prev];
      }

      // Recalculate student GPA strictly from PUBLISHED records
      if (saved.is_published) {
        const transcript = calculateVerifiedTranscriptMetrics(gradeInput.student_id, nextGrades);
        if (transcript.totalPublishedCredits > 0) {
          setStudents((curr) =>
            curr.map((s) =>
              s.id === gradeInput.student_id || s.student_id === gradeInput.student_id
                ? {
                    ...s,
                    gpa: transcript.cgpa,
                    credits_completed: transcript.earnedPublishedCredits,
                  }
                : s
            )
          );
        }
      }

      return nextGrades;
    });

    void persistEntityMutationToFirestore('exam_grades', saved.id, saved);

    logAuditAction(
      saved.is_published ? 'GRADE_RECORDED_AND_PUBLISHED' : 'GRADE_SUBMITTED_DRAFT',
      'Examinations & Results',
      `${gradeInput.student_id}:${gradeInput.course_code}`,
      `${activeStaffProfile.name} (${currentRole}) recorded ${saved.publication_status} grade ${saved.letter_grade} (${saved.total_marks}/100) for ${gradeInput.student_name} in ${gradeInput.course_code}.`,
      'info',
      {
        action_type: 'GRADE_MODIFICATION',
        target_collection: 'exam_grades',
        target_reference: `exam_grades/${saved.id}`,
        old_value: existingGrade
          ? `${existingGrade.letter_grade} (${existingGrade.total_marks}/100, ${existingGrade.publication_status || 'Published'})`
          : 'New Grade Entry',
        new_value: `${saved.letter_grade} (${saved.total_marks}/100, ${saved.publication_status})`,
        field_diffs: gradeDiffs,
      }
    );
    addNotification(
      saved.is_published ? 'Official Grade Published' : 'Draft Marks Saved (Pending Publication)',
      `Grade ${saved.letter_grade} (${saved.total_marks}/100, GP: ${saved.grade_point}) saved as ${saved.publication_status} for ${gradeInput.student_name}.`,
      'success'
    );

    return saved;
  };

  const bulkUpdateGrades = (newGrades: ExamGrade[]) => {
    if (!canGrade) {
      addNotification('Permission Denied', 'You do not have permission to update grades.', 'alert');
      return;
    }
    const isAuthority = canEditOverall || currentRole === 'exam_controller';
    const batchDiffs: AuditFieldDiff[] = [];
    setExamGrades((prev) => {
      const map = new Map<string, ExamGrade>();
      for (const g of prev) {
        map.set(`${g.student_id}_${g.course_id}`, g);
      }
      for (const g of newGrades) {
        const targetCourse = rawCourses.find((c) => c.id === g.course_id || c.course_code === g.course_code);
        if (
          isAuthority ||
          (targetCourse &&
            canModifyStaffWork({
              owner_id: targetCourse.owner_id,
              assigned_staff_id: targetCourse.assigned_staff_id,
              department: targetCourse.department,
            }))
        ) {
          const prevGrade = map.get(`${g.student_id}_${g.course_id}`);
          const internal = Math.max(0, Math.min(25, Number(g.internal_marks) || 0));
          const midterm = Math.max(0, Math.min(25, Number(g.midterm_marks) || 0));
          const finalExam = Math.max(0, Math.min(50, Number(g.final_marks) || 0));
          const total = internal + midterm + finalExam;
          const calc = calculateGradeAndPoints(total);
          const nextGrade: ExamGrade = {
            ...g,
            internal_marks: internal,
            midterm_marks: midterm,
            final_marks: finalExam,
            total_marks: total,
            letter_grade: calc.letter_grade,
            grade_point: calc.grade_point,
            status: calc.status,
            owner_id: activeStaffProfile.staffId,
            assigned_staff_id: activeStaffProfile.staffId,
            is_published: isAuthority ? g.is_published ?? true : false,
            publication_status: isAuthority ? g.publication_status || 'Published' : 'Draft',
          };
          if (!prevGrade || prevGrade.total_marks !== nextGrade.total_marks || prevGrade.letter_grade !== nextGrade.letter_grade) {
            batchDiffs.push({
              field: `${g.student_id} (${g.course_code})`,
              old_value: prevGrade ? `${prevGrade.total_marks}/100 (${prevGrade.letter_grade})` : '—',
              new_value: `${nextGrade.total_marks}/100 (${nextGrade.letter_grade})`,
            });
          }
          map.set(`${g.student_id}_${g.course_id}`, nextGrade);
        }
      }
      return Array.from(map.values());
    });
    logAuditAction(
      'BULK_GRADES_UPDATED',
      'Examinations & Results',
      'BATCH_GRADES',
      `Updated ${newGrades.length} grade records (${isAuthority ? 'Published' : 'Draft'}).`,
      'info',
      {
        action_type: 'GRADE_MODIFICATION',
        target_collection: 'exam_grades',
        target_reference: 'exam_grades/BATCH_GRADES',
        field_diffs: batchDiffs.slice(0, 12),
      }
    );
    addNotification('Grades Saved', `Updated ${newGrades.length} assigned course grade records.`, 'success');
  };

  const publishExamResults = (courseIdOrSemester = 'Fall 2026', semesterArg?: string) => {
    if (!enforceFeatureGuard('feature.exams.result_publication')) {
      return;
    }
    const semester = semesterArg || courseIdOrSemester || 'Fall 2026';
    const validation = validateExamResultPublication({
      actorRole: currentRole,
      actorName: activeStaffProfile.name,
    });
    if (!validation.authorized) {
      addNotification('Permission Denied', validation.error || 'Only the Examination Controller or Principal can officially publish results.', 'alert');
      return;
    }
    const nowIso = new Date().toISOString();
    const draftCount = rawExamGrades.filter((g) => !g.is_published || g.publication_status === 'Draft').length;
    setExamGrades((prev) => {
      const nextGrades = prev.map((g) => ({
        ...g,
        is_published: true,
        publication_status: 'Published' as const,
        moderated_by: activeStaffProfile.name,
        approved_by: activeStaffProfile.name,
        published_at: nowIso,
      }));

      // Recalculate official student CGPA and credits strictly from published grades
      setStudents((curr) =>
        curr.map((stu) => {
          const metrics = calculateVerifiedTranscriptMetrics(stu.student_id, nextGrades);
          if (metrics.publishedGrades.length === 0) {
            const metricsByDocId = calculateVerifiedTranscriptMetrics(stu.id, nextGrades);
            if (metricsByDocId.publishedGrades.length === 0) return stu;
            return {
              ...stu,
              gpa: metricsByDocId.cgpa,
              credits_completed: metricsByDocId.earnedPublishedCredits,
            };
          }
          return {
            ...stu,
            gpa: metrics.cgpa,
            credits_completed: metrics.earnedPublishedCredits,
          };
        })
      );

      return nextGrades;
    });
    logAuditAction(
      'EXAM_RESULTS_PUBLISHED',
      'Examinations & Results',
      semester,
      `Controller ${activeStaffProfile.name} moderated and published official examination results for ${semester}.`,
      'critical',
      {
        action_type: 'GRADE_MODIFICATION',
        target_collection: 'exam_grades',
        target_reference: `exam_grades/${semester}`,
        old_value: `${draftCount} Draft Grade(s)`,
        new_value: 'All Grades Published & Locked',
        field_diffs: [
          { field: 'publication_status', old_value: 'Draft / Pending Moderation', new_value: 'Published' },
          { field: 'moderated_by', old_value: '—', new_value: activeStaffProfile.name },
        ],
      }
    );
    addNotification(
      'Official Results Published',
      `All moderated grade sheets for ${semester} have been locked and published to Student & Parent portals.`,
      'success'
    );
  };

  // Staff Work & Task Management (Fixed Bug #3: updated_at & last_updated standardized)
  const createStaffWorkTask = (
    taskData: Omit<StaffWorkTask, 'id' | 'updated_at' | 'last_updated'>
  ): StaffWorkTask | null => {
    if (!canEditOverall && currentRole !== 'hod') {
      addNotification('Permission Denied', 'Only authorized Administrators or HODs can assign new work tasks.', 'alert');
      return null;
    }
    const today = new Date().toISOString().split('T')[0];
    const newTask: StaffWorkTask = {
      ...taskData,
      id: 'task-' + Date.now(),
      updated_at: today,
      last_updated: today,
    };
    setStaffWorkTasks((prev) => [newTask, ...prev]);
    logAuditAction('STAFF_TASK_ASSIGNED', 'Staff Work Privacy', newTask.task_code, `Assigned "${newTask.title}" to ${newTask.assigned_staff_name} (${newTask.assigned_staff_id}).`);
    addNotification('Staff Work Assigned', `Task "${newTask.title}" assigned to ${newTask.assigned_staff_name} (${newTask.assigned_staff_id}).`, 'success');
    return newTask;
  };

  const updateStaffWorkTask = (taskId: string, updates: Partial<StaffWorkTask>): boolean => {
    const target = rawStaffWorkTasks.find((t) => t.id === taskId);
    if (!target) return false;
    if (
      !canModifyStaffWork({
        owner_id: target.owner_id,
        assigned_staff_id: target.assigned_staff_id,
        department: target.department,
      })
    ) {
      addNotification('Permission Denied', 'You can only view and edit work explicitly assigned to your staff account.', 'alert');
      return false;
    }
    const today = new Date().toISOString().split('T')[0];
    const safeUpdates = canEditOverall
      ? updates
      : {
          status: updates.status ?? target.status,
          notes: updates.notes ?? target.notes,
          title: updates.title ?? target.title,
          description: updates.description ?? target.description,
        };

    setStaffWorkTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, ...safeUpdates, updated_at: today, last_updated: today }
          : t
      )
    );
    logAuditAction('STAFF_TASK_UPDATED', 'Staff Work Privacy', target.task_code, `Updated task ${target.task_code} status to ${safeUpdates.status || target.status}.`);
    addNotification('Assigned Work Updated', `Work item ${target.task_code} updated successfully.`, 'success');
    return true;
  };

  const deleteStaffWorkTask = (taskId: string): boolean => {
    if (!canEditOverall) {
      addNotification('Permission Denied', 'Only the Administrator can delete assigned staff work records.', 'alert');
      return false;
    }
    setStaffWorkTasks((prev) => prev.filter((t) => t.id !== taskId));
    logAuditAction('STAFF_TASK_DELETED', 'Staff Work Privacy', taskId, `Administrator deleted task ${taskId}.`, 'warning');
    addNotification('Work Record Removed', 'Assigned staff task deleted by Administrator.', 'info');
    return true;
  };

  // Extended Operations: Library, Hostel, Transport, Placement, Leave, Payroll
  const issueLibraryBook = (bookId: string, borrowerId: string, borrowerName: string) => {
    if (!canEditOverall && currentRole !== 'librarian') {
      addNotification('Permission Denied', 'Only the Librarian or Administrator can issue library books.', 'alert');
      return;
    }
    const book = libraryBooks.find((b) => b.id === bookId);
    if (!book || book.available_copies <= 0) {
      addNotification('Unavailable', 'No available copies left for this title.', 'warning');
      return;
    }
    const today = new Date().toISOString().split('T')[0];
    const dueDate = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
    const newLoan: BookLoan = {
      id: 'loan-' + Date.now(),
      loan_code: `LIB-ISS-2026-${Math.floor(100 + Math.random() * 899)}`,
      book_id: book.id,
      book_title: book.title,
      isbn: book.isbn,
      borrower_id: borrowerId,
      borrower_name: borrowerName,
      borrower_role: borrowerId.startsWith('stu') || borrowerId.startsWith('STU') ? 'student' : 'faculty',
      issue_date: today,
      due_date: dueDate,
      status: 'Issued',
      fine_amount: 0,
      assigned_staff_id: activeStaffProfile.staffId,
    };
    setBookLoans((prev) => [newLoan, ...prev]);
    setLibraryBooks((prev) =>
      prev.map((b) => (b.id === bookId ? { ...b, available_copies: Math.max(0, b.available_copies - 1) } : b))
    );
    logAuditAction('LIBRARY_BOOK_ISSUED', 'Library', newLoan.loan_code, `Issued "${book.title}" to ${borrowerName}.`);
    addNotification('Book Issued', `"${book.title}" issued to ${borrowerName} (Due: ${dueDate}).`, 'success');
  };

  const returnLibraryBook = (loanId: string) => {
    if (!canEditOverall && currentRole !== 'librarian') {
      addNotification('Permission Denied', 'Only the Librarian or Administrator can record book returns.', 'alert');
      return;
    }
    const loan = rawBookLoans.find((l) => l.id === loanId);
    if (!loan || loan.status === 'Returned') return;
    const today = new Date().toISOString().split('T')[0];
    setBookLoans((prev) =>
      prev.map((l) => (l.id === loanId ? { ...l, status: 'Returned', return_date: today, fine_amount: 0 } : l))
    );
    setLibraryBooks((prev) =>
      prev.map((b) => (b.id === loan.book_id ? { ...b, available_copies: Math.min(b.total_copies, b.available_copies + 1) } : b))
    );
    logAuditAction('LIBRARY_BOOK_RETURNED', 'Library', loan.loan_code, `Returned "${loan.book_title}" from ${loan.borrower_name}.`);
    addNotification('Book Returned', `"${loan.book_title}" returned to library circulation.`, 'success');
  };

  const allocateHostelRoom = (roomId: string, studentId: string) => {
    if (!canEditOverall && currentRole !== 'staff') {
      addNotification('Permission Denied', 'Only Estate/Hostel Staff or Administrators can allocate hostel rooms.', 'alert');
      return;
    }
    const stu = rawStudents.find((s) => s.id === studentId || s.student_id === studentId);
    if (!stu) return;

    setHostelRooms((prev) =>
      prev.map((room) => {
        if (room.id !== roomId || room.occupied >= room.capacity) return room;
        if (room.occupants.some((o) => o.student_id === stu.id)) return room;
        const nextOccupants = [...room.occupants, { student_id: stu.id, student_name: stu.name, program: stu.program }];
        return {
          ...room,
          occupied: nextOccupants.length,
          occupants: nextOccupants,
          status: nextOccupants.length >= room.capacity ? 'Full' : 'Available',
        };
      })
    );
    logAuditAction('HOSTEL_ROOM_ALLOCATED', 'Hostel & Transport', roomId, `Allocated ${stu.name} to room ${roomId}.`);
    addNotification('Hostel Room Allocated', `Assigned ${stu.name} to hostel residence.`, 'success');
  };

  const enrollTransportRoute = (routeId: string, passengerId: string, passengerName: string, role: string) => {
    const targetRoute = transportRoutes.find((rt) => rt.id === routeId);
    if (!targetRoute) return;
    if (targetRoute.enrolled_passengers.length >= targetRoute.capacity) {
      addNotification('Route Full', `${targetRoute.route_name} has reached maximum seating capacity (${targetRoute.capacity}).`, 'warning');
      return;
    }
    setTransportRoutes((prev) =>
      prev.map((rt) => {
        if (rt.id !== routeId || rt.enrolled_passengers.some((p) => p.id === passengerId)) return rt;
        return {
          ...rt,
          enrolled_passengers: [...rt.enrolled_passengers, { id: passengerId, name: passengerName, role }],
        };
      })
    );
    logAuditAction('TRANSPORT_PASS_ISSUED', 'Hostel & Transport', routeId, `Enrolled ${passengerName} on bus route ${routeId}.`);
    addNotification('Bus Pass Activated', `${passengerName} registered on bus route.`, 'success');
  };

  const applyToPlacementDrive = (driveId: string, studentId: string) => {
    const stu = rawStudents.find((s) => s.id === studentId || s.student_id === studentId);
    if (!stu) return;
    setPlacementDrives((prev) =>
      prev.map((d) => {
        if (d.id !== driveId) return d;
        if (d.applicants.some((a) => a.student_id === stu.id || a.student_id === stu.student_id)) return d;
        return {
          ...d,
          applicants: [...d.applicants, { student_id: stu.id, student_name: stu.name, gpa: stu.gpa, status: 'Applied' }],
        };
      })
    );
    logAuditAction('PLACEMENT_APPLICATION_SUBMITTED', 'Placements', driveId, `${stu.name} applied to placement drive ${driveId}.`);
    addNotification('Placement Application Submitted', `${stu.name} applied successfully.`, 'success');
  };

  const updatePlacementStatus = (
    driveId: string,
    studentId: string,
    status: 'Shortlisted' | 'Selected' | 'Rejected'
  ) => {
    if (!canEditOverall && currentRole !== 'hod' && currentRole !== 'faculty') {
      addNotification('Permission Denied', 'Only Placement Coordinators, HODs, or Administrators can update drive status.', 'alert');
      return;
    }
    setPlacementDrives((prev) =>
      prev.map((d) => {
        if (d.id !== driveId) return d;
        return {
          ...d,
          applicants: d.applicants.map((a) => (a.student_id === studentId ? { ...a, status } : a)),
        };
      })
    );
    logAuditAction('PLACEMENT_STATUS_UPDATED', 'Placements', driveId, `Updated candidate ${studentId} status to ${status}.`);
    addNotification('Placement Status Updated', `Candidate status updated to ${status}.`, 'info');
  };

  const submitLeaveRequest = (data: Omit<LeaveRequest, 'id' | 'leave_code' | 'status'>) => {
    if (currentRole === 'student' || currentRole === 'parent' || currentRole === 'auditor') return;
    const newLeave: LeaveRequest = {
      ...data,
      id: 'lv-' + Date.now(),
      leave_code: `HR-LV-2026-${Math.floor(100 + Math.random() * 899)}`,
      status: 'Pending',
    };
    setLeaveRequests((prev) => [newLeave, ...prev]);
    logAuditAction('STAFF_LEAVE_REQUESTED', 'Faculty & HR', newLeave.leave_code, `${data.staff_name} requested ${data.days} days ${data.leave_type}.`);
    addNotification('Leave Application Submitted', `${newLeave.leave_code} routed to HOD / Principal for approval.`, 'info');
  };

  const updateLeaveStatus = (leaveId: string, status: 'Approved' | 'Rejected') => {
    if (!canEditOverall && currentRole !== 'hod') {
      addNotification('Permission Denied', 'Only the Principal or HOD can approve/reject staff leave requests.', 'alert');
      return;
    }
    setLeaveRequests((prev) =>
      prev.map((l) => (l.id === leaveId ? { ...l, status, approved_by: activeStaffProfile.name } : l))
    );
    logAuditAction('STAFF_LEAVE_' + status.toUpperCase(), 'Faculty & HR', leaveId, `Leave ${leaveId} ${status} by ${activeStaffProfile.name}.`);
    addNotification(`Leave ${status}`, `Leave application has been ${status.toLowerCase()}.`, status === 'Approved' ? 'success' : 'warning');
  };

  const disbursePayroll = (payrollId: string) => {
    if (!canEditAccounts) {
      addNotification('Permission Denied', 'Only Accounts Officers or Administrators can disburse payroll.', 'alert');
      return;
    }
    const target = rawPayrollRecords.find((p) => p.id === payrollId);
    if (!target || target.status === 'Disbursed') return;
    const today = new Date().toISOString().split('T')[0];
    setPayrollRecords((prev) =>
      prev.map((p) => (p.id === payrollId ? { ...p, status: 'Disbursed', payment_date: today } : p))
    );
    logAuditAction('PAYROLL_DISBURSED', 'Fees, Finance & Payroll', target.payslip_no, `Disbursed net salary ₹${target.net_salary.toLocaleString('en-IN')} to ${target.staff_name}.`);
    addNotification('Payroll Disbursed', `Payslip ${target.payslip_no} (₹${target.net_salary.toLocaleString('en-IN')}) disbursed to ${target.staff_name}.`, 'success');
  };

  const createPrincipalCircular = (
    data: Omit<PrincipalCircular, 'id' | 'acknowledged_by' | 'published_date'>
  ): PrincipalCircular => {
    if (!canEditOverall) {
      addNotification('Permission Denied', 'Only authorized Administrators can publish official broadcast circulars.', 'alert');
      return principalCirculars[0];
    }
    const today = new Date().toISOString().split('T')[0];
    const newCircular: PrincipalCircular = {
      ...data,
      id: 'cir-' + Date.now(),
      published_date: today,
      acknowledged_by: [],
    };

    setPrincipalCirculars((prev) => [newCircular, ...prev]);

    const dl: AcademicDeadline = {
      id: 'dl-from-' + newCircular.id,
      reference_code: newCircular.reference_no,
      title: newCircular.title,
      description: newCircular.body,
      due_date: newCircular.effective_date,
      category: newCircular.requires_fee_payment ? 'fee' : 'circular',
      department: newCircular.department,
      priority: newCircular.priority,
      target_roles: ['principal', 'accounts', 'faculty', 'student', 'parent'],
      venue_or_portal: 'Academics Module → Principal Broadcast Circulars',
      issued_by: `${newCircular.issued_by} (${newCircular.signatory_designation})`,
      action_workspace: newCircular.requires_fee_payment ? 'fees' : 'academics',
      action_label: newCircular.requires_fee_payment ? 'Pay Fee Securely' : 'View Official Circular',
    };
    setAcademicDeadlines((prev) => [dl, ...prev]);

    logAuditAction('PRINCIPAL_CIRCULAR_PUBLISHED', 'Communication', newCircular.reference_no, `Published circular: ${newCircular.title}.`);
    addNotification(
      `Principal Circular: ${newCircular.title}`,
      `${newCircular.body.slice(0, 130)}... [${newCircular.reference_no}]`,
      newCircular.priority === 'critical' ? 'alert' : 'info',
      {
        category: 'circular',
        priority: newCircular.priority,
        due_date: newCircular.effective_date,
        reference_code: newCircular.reference_no,
        action_label: newCircular.requires_fee_payment ? 'Pay Fee Securely' : 'Read Circular',
        action_workspace: newCircular.requires_fee_payment ? 'fees' : 'academics',
      }
    );

    return newCircular;
  };

  const acknowledgePrincipalCircular = (circularId: string) => {
    const userIdentifier =
      currentRole === 'student' || currentRole === 'parent'
        ? currentStudent?.id || activeStudentId
        : `${currentRole}-${activeStaffProfile.staffId}`;

    setPrincipalCirculars((prev) =>
      prev.map((c) => {
        if (c.id !== circularId) return c;
        if (c.acknowledged_by.includes(userIdentifier)) return c;
        return {
          ...c,
          acknowledged_by: [...c.acknowledged_by, userIdentifier],
        };
      })
    );
    addNotification(
      'Circular Receipt Acknowledged',
      'Your official read acknowledgement has been recorded in the Shivaji College Registry.',
      'success'
    );
  };

  const deletePrincipalCircular = (circularId: string) => {
    if (!canEditOverall) {
      addNotification('Permission Denied', 'Only the Principal Administrator can delete official circulars.', 'alert');
      return;
    }
    setPrincipalCirculars((prev) => prev.filter((c) => c.id !== circularId));
  };

  const loginWithGoogle = async (portalContext?: 'student' | 'staff' | 'parent') => {
    try {
      const user = await signInWithGooglePopup();
      if (user) {
        const cleanEmail = (user.email || '').trim().toLowerCase();
        const isSuperAdmin = cleanEmail === 'samarthjais07@gmail.com';

        if (portalContext === 'student') {
          const matchedStu = rawStudents.find(
            (s) =>
              s.email.trim().toLowerCase() === cleanEmail ||
              s.owner_id === user.uid ||
              s.id === user.uid
          );
          const matchedAcc = rawStudentLoginAccounts.find(
            (a) =>
              a.email.trim().toLowerCase() === cleanEmail ||
              a.auth_uid === user.uid
          );
          const resolvedStu =
            matchedStu ||
            (matchedAcc
              ? rawStudents.find(
                  (s) => s.student_id === matchedAcc.student_id || s.id === matchedAcc.student_doc_id
                )
              : undefined);

          if (!resolvedStu) {
            addNotification(
              'Official Student Credentials Required',
              `Firebase account (${user.email}) is not linked to an officially enrolled student record. Please sign in with your university-issued Student ID or contact the Registrar.`,
              'alert'
            );
            return;
          }
          if (matchedAcc?.login_status === 'suspended' || resolvedStu.login_status === 'suspended') {
            addNotification(
              'Student Account Suspended',
              `Student account ${resolvedStu.student_id} is currently suspended by the University Administration.`,
              'alert'
            );
            return;
          }
          if (
            matchedAcc?.login_status === 'pending_activation' ||
            resolvedStu.login_status === 'pending_activation' ||
            matchedAcc?.must_change_password
          ) {
            addNotification(
              'Account Activation Required',
              `Student account ${resolvedStu.student_id} is Pending Activation. Please complete OTP Account Activation and set your password before signing in.`,
              'warning'
            );
            return;
          }
          loginAsStudent(resolvedStu.id);
          return;
        }

        if (isSuperAdmin) {
          loginAsStaff(
            'super_admin',
            user.displayName || 'Samarth Jaiswal',
            'DU-SUPER-ADMIN-01',
            'Chief University ERP Super Administrator',
            'University Governance & Cloud Security'
          );
        } else {
          // Check if the Google user matches an officially provisioned student record
          const matchedStu = rawStudents.find(
            (s) => s.email.trim().toLowerCase() === cleanEmail || s.owner_id === user.uid
          );
          if (matchedStu) {
            loginAsStudent(matchedStu.id);
          } else {
            setIsAuthenticated(true);
            saveToStorage('isAuthenticated', true);
            addNotification('Google Auth Connected', `Signed in with Google (${user.email}).`, 'success');
          }
        }
      }
    } catch (err: any) {
      addNotification('Google Sign-In Notice', err?.message || 'Popup closed or blocked by browser.', 'warning');
    }
  };

  const loginAsStaff = (
    role: UserRole,
    name: string,
    staffId: string,
    designation: string,
    department: string = 'School of Computing'
  ) => {
    setCurrentRoleState(role);
    saveToStorage('currentRole', role);
    const profile = { name, staffId, designation, department };
    setActiveStaffProfile(profile);
    saveToStorage('activeStaffProfile', profile);
    setActiveWorkspace(role === 'auditor' ? 'governance' : role === 'librarian' ? 'operations' : 'desk');
    setActiveDocType(null);
    setActiveDocId(null);
    setIsAuthenticated(true);
    saveToStorage('isAuthenticated', true);
    setIsLoginPortalOpen(false);
    logAuditAction('ROLE_SESSION_LOGIN', 'Authentication', staffId, `Authenticated as ${name} (${role.toUpperCase()}).`);
    addNotification(
      'Staff Session Authenticated',
      `Signed in to Portal as ${name} (${staffId} — ${designation}). Role-based work isolation active.`,
      'success'
    );
  };

  const loginAsStudent = (studentId: string) => {
    const cleanId = (studentId || '').trim();
    if (!cleanId || LEGACY_DEMO_STUDENT_IDS.has(cleanId)) {
      addNotification(
        'Student Authentication Required',
        'Demo student accounts have been removed. Please log in using officially created student credentials.',
        'alert'
      );
      return;
    }
    const stu = rawStudents.find(
      (s) =>
        s.id === cleanId ||
        s.student_id.toLowerCase() === cleanId.toLowerCase() ||
        s.email.toLowerCase() === cleanId.toLowerCase()
    );
    if (!stu) {
      addNotification(
        'Student Record Not Found',
        'No officially enrolled student record matches the provided credentials.',
        'alert'
      );
      return;
    }

    const linkedAcc = rawStudentLoginAccounts.find(
      (a) => a.student_id.toUpperCase() === stu.student_id.toUpperCase() || a.student_doc_id === stu.id
    );
    const effectiveStatus = linkedAcc?.login_status || stu.login_status || 'active';

    if (effectiveStatus === 'suspended') {
      addNotification(
        'Student Account Suspended',
        `Access Denied: Student account ${stu.student_id} is suspended by University Administration.`,
        'alert'
      );
      return;
    }
    if (effectiveStatus === 'locked') {
      addNotification(
        'Student Account Temporarily Locked',
        `Access Denied: Student account ${stu.student_id} is locked due to failed login attempts. Please reset your password or contact Administration.`,
        'alert'
      );
      return;
    }
    if (effectiveStatus === 'pending_activation' || linkedAcc?.must_change_password) {
      addNotification(
        'Account Pending Activation',
        `Inactive Account Blocked: Student ${stu.student_id} must complete First-Time Account Activation (OTP verification & password setup) before accessing the ERP.`,
        'warning'
      );
      return;
    }

    setCurrentRoleState('student');
    saveToStorage('currentRole', 'student');
    setActiveStudentId(stu.id);
    saveToStorage('activeStudentId', stu.id);
    setActiveWorkspace('desk');
    setActiveDocType(null);
    setActiveDocId(null);
    setIsAuthenticated(true);
    saveToStorage('isAuthenticated', true);
    setIsLoginPortalOpen(false);
    logAuditAction('STUDENT_SESSION_LOGIN', 'Authentication', stu.student_id, `Student ${stu.name} signed in.`);
    addNotification(
      'Student Portal Authenticated',
      `Signed in as ${stu.name} (${stu.student_id}). Personal student records & modules active.`,
      'info'
    );
  };

  const loginAsParent = (wardStudentId: string, parentName?: string) => {
    const stu = rawStudents.find((s) => s.id === wardStudentId || s.student_id === wardStudentId) || rawStudents[0];
    if (!stu) {
      addNotification(
        'No Linked Ward Found',
        'Please enroll or import official student records before opening the Parent Portal.',
        'warning'
      );
      return;
    }
    setCurrentRoleState('parent');
    saveToStorage('currentRole', 'parent');
    setActiveStudentId(stu.id);
    saveToStorage('activeStudentId', stu.id);
    const resolvedParentName = parentName || stu.emergency_contact?.name || `Parent of ${stu.name}`;
    const profile = {
      name: resolvedParentName,
      staffId: `PAR-${stu.student_id || '01'}`,
      designation: `Parent / Guardian of ${stu.name}`,
      department: 'Parent & Guardian Portal',
    };
    setActiveStaffProfile(profile);
    saveToStorage('activeStaffProfile', profile);
    setActiveWorkspace('parent_portal');
    setActiveDocType(null);
    setActiveDocId(null);
    setIsAuthenticated(true);
    saveToStorage('isAuthenticated', true);
    setIsLoginPortalOpen(false);
    logAuditAction('PARENT_PORTAL_LOGIN', 'Authentication', profile.staffId, `${resolvedParentName} accessed read-only ward portal for ${stu?.name}.`);
    addNotification(
      'Parent / Guardian Portal Active',
      `Welcome ${resolvedParentName}. Viewing verified ward records for ${stu?.name} (${stu?.student_id}).`,
      'info'
    );
  };

  const logout = () => {
    if (currentRole === 'student' && currentStudent) {
      logAuditAction('STUDENT_SESSION_LOGOUT', 'Authentication', currentStudent.student_id, `Student ${currentStudent.name} (${currentStudent.student_id}) signed out.`);
      void fetch('/api/auth/student/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: currentStudent.student_id }),
      }).catch(() => {});
    }
    signOutFirebase();
    setIsAuthenticated(false);
    saveToStorage('isAuthenticated', false);
    setIsLoginPortalOpen(false);
    setActiveWorkspace('desk');
    setActiveDocType(null);
    setActiveDocId(null);
  };

  // Enforce strict role-based workspace access across all 12 roles
  useEffect(() => {
    if (activeWorkspace === 'feature_control' && currentRole !== 'super_admin') {
      setActiveWorkspace('desk');
      return;
    }
    if (!canBulkEditStudents && activeWorkspace === 'bulk_student_edit') {
      setActiveWorkspace('desk');
      return;
    }
    if (currentRole === 'student') {
      const studentAllowed: ERPWorkspace[] = ['desk', 'students', 'academics', 'fees', 'operations', 'notifications'];
      if (!studentAllowed.includes(activeWorkspace)) {
        setActiveWorkspace('desk');
        setActiveDocType(null);
        setActiveDocId(null);
      }
    } else if (currentRole === 'parent') {
      const parentAllowed: ERPWorkspace[] = ['parent_portal', 'fees', 'academics', 'notifications'];
      if (!parentAllowed.includes(activeWorkspace)) {
        setActiveWorkspace('parent_portal');
      }
    } else if (currentRole === 'faculty' || currentRole === 'hod' || currentRole === 'exam_controller') {
      const academicStaffAllowed: ERPWorkspace[] = [
        'desk',
        'students',
        'academics',
        'faculty',
        'assets',
        'operations',
        'governance',
        'notifications',
      ];
      if (!academicStaffAllowed.includes(activeWorkspace)) {
        setActiveWorkspace('desk');
      }
    } else if (currentRole === 'accounts') {
      // Fixed Bug #1: Accountant restricted strictly to account-related workspaces only
      const accountsAllowed: ERPWorkspace[] = ['desk', 'fees', 'accounting', 'faculty'];
      if (!accountsAllowed.includes(activeWorkspace)) {
        setActiveWorkspace('desk');
      }
    } else if (currentRole === 'librarian' || currentRole === 'staff') {
      const opsAllowed: ERPWorkspace[] = canBulkEditStudents
        ? ['desk', 'operations', 'assets', 'students', 'bulk_student_edit', 'faculty', 'notifications']
        : ['desk', 'operations', 'assets', 'students', 'faculty', 'notifications'];
      if (!opsAllowed.includes(activeWorkspace)) {
        setActiveWorkspace('operations');
      }
    } else if (currentRole === 'auditor') {
      const auditorAllowed: ERPWorkspace[] = ['governance', 'desk', 'accounting', 'fees', 'academics', 'notifications'];
      if (!auditorAllowed.includes(activeWorkspace)) {
        setActiveWorkspace('governance');
      }
    }
  }, [currentRole, activeWorkspace, canBulkEditStudents]);

  const markNotificationAsRead = (id: string) => {
    setReadAlertIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setStoredNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllNotificationsAsRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadAlertIds((prev) => Array.from(new Set([...prev, ...allIds])));
    setStoredNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const clearAllNotifications = () => {
    const allIds = notifications.map((n) => n.id);
    setDismissedAlertIds((prev) => Array.from(new Set([...prev, ...allIds])));
    setStoredNotifications([]);
  };

  const updateUniversity = async (updates: Partial<University>): Promise<{ ok: boolean; error?: string }> => {
    if (!canEditOverall) {
      const msg = 'Permission Denied: Only Super Admin, Principal, or College Admin can update university settings.';
      addNotification('Permission Denied', msg, 'alert');
      return { ok: false, error: msg };
    }
    const candidate: University = {
      ...university,
      ...updates,
      name: String(updates.name ?? university.name).trim(),
      campus: String(updates.campus ?? university.campus).trim(),
      current_term: String(updates.current_term ?? university.current_term).trim(),
      tax_id: String(updates.tax_id ?? university.tax_id).trim(),
      currency: String(updates.currency ?? university.currency).trim(),
      email: String(updates.email ?? university.email).trim(),
      phone: String(updates.phone ?? university.phone).trim(),
      address: String(updates.address ?? university.address).trim(),
    };
    if (!candidate.name || !candidate.current_term || !candidate.email.includes('@')) {
      const err = 'Validation Error: Official name, current academic term, and a valid registrar email are required.';
      addNotification('Validation Error', err, 'alert');
      return { ok: false, error: err };
    }
    try {
      const res = await fetch('/api/admin/university/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorStaffId: activeStaffProfile.staffId,
          actorName: activeStaffProfile.name,
          university: candidate,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const errMsg = errData.error || 'Failed to validate university settings on server.';
        addNotification('Settings Update Rejected', errMsg, 'alert');
        return { ok: false, error: errMsg };
      }
    } catch {
      setLastNetworkError('Backend validation endpoint unreachable; university settings saved locally.');
    }
    setUniversity(candidate);
    saveToStorage('university', candidate);
    logAuditAction(
      'UNIVERSITY_MASTER_SETTINGS_UPDATED',
      'System Settings',
      candidate.tax_id || 'UNIV-MASTER',
      `Updated university master configuration (${candidate.name} · Term: ${candidate.current_term}).`
    );
    addNotification('University Settings Saved', `Updated configuration for ${candidate.name}.`, 'success');
    return { ok: true };
  };

  const exportInstitutionalBackup = (): string => {
    const payload = {
      schemaVersion: 'erp_shivaji_v3',
      exportedAt: new Date().toISOString(),
      exportedBy: `${activeStaffProfile.name} (${currentRole})`,
      university,
      students: rawStudents,
      courses: rawCourses,
      programs,
      classAllocations,
      attendanceRecords: rawAttendanceRecords,
      attendanceCorrections,
      feeInvoices: rawFeeInvoices,
      paymentReceipts: rawPaymentReceipts,
      examGrades: rawExamGrades,
      faculty: rawFaculty,
      campusAssets: rawCampusAssets,
      libraryBooks,
      bookLoans: rawBookLoans,
      hostelRooms,
      transportRoutes,
      placementDrives,
      featureFlags,
    };
    logAuditAction(
      'INSTITUTIONAL_BACKUP_EXPORTED',
      'System Settings',
      'BACKUP-JSON-V3',
      `Exported full institutional backup snapshot (${rawStudents.length} students, ${rawCourses.length} courses, ${classAllocations.length} allocations).`
    );
    return JSON.stringify(payload, null, 2);
  };

  const restoreInstitutionalBackup = async (
    jsonPayload: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (currentRole !== 'super_admin' && currentRole !== 'principal') {
      const msg = 'Access Denied: Only Super Admin or Principal can restore an institutional backup snapshot.';
      addNotification('Permission Denied', msg, 'alert');
      return { ok: false, message: msg };
    }
    let parsed: any;
    try {
      parsed = JSON.parse(jsonPayload);
    } catch {
      const msg = 'Invalid JSON format: Could not parse backup snapshot file.';
      addNotification('Backup Restore Failed', msg, 'alert');
      return { ok: false, message: msg };
    }

    let validatedStudents = parsed?.students;
    try {
      const res = await fetch('/api/admin/backup/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: currentRole,
          actorStaffId: activeStaffProfile.staffId,
          actorName: activeStaffProfile.name,
          mode: 'restore',
          snapshot: parsed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error || 'Backup validation failed on server.';
        addNotification('Backup Restore Rejected', msg, 'alert');
        return { ok: false, message: msg };
      }
      if (Array.isArray(data.deduplicatedStudents)) {
        validatedStudents = data.deduplicatedStudents;
      }
    } catch {
      if (!Array.isArray(parsed?.students) || !Array.isArray(parsed?.courses) || parsed.students.length === 0) {
        return { ok: false, message: 'Invalid backup snapshot: students and courses arrays are required.' };
      }
    }

    const enrichedStudents = (validatedStudents as Student[]).map((s) =>
      enrichAuthoritativeStudentRecord(s, parsed.courses || rawCourses)
    );
    setStudents(enrichedStudents);
    saveToStorage('students', enrichedStudents);

    if (Array.isArray(parsed.courses) && parsed.courses.length > 0) {
      setCourses(parsed.courses);
      saveToStorage('courses', parsed.courses);
    }
    if (Array.isArray(parsed.classAllocations) && parsed.classAllocations.length > 0) {
      const normAllocs = parsed.classAllocations.map(normalizeClassAllocation);
      setClassAllocations(normAllocs);
      saveToStorage('classAllocations', normAllocs);
    }
    if (Array.isArray(parsed.attendanceRecords)) {
      setAttendanceRecords(parsed.attendanceRecords);
      saveToStorage('attendanceRecords', parsed.attendanceRecords);
    }
    if (Array.isArray(parsed.feeInvoices)) {
      setFeeInvoices(parsed.feeInvoices);
      saveToStorage('feeInvoices', parsed.feeInvoices);
    }
    if (Array.isArray(parsed.examGrades)) {
      setExamGrades(parsed.examGrades);
      saveToStorage('examGrades', parsed.examGrades);
    }
    if (parsed.university && typeof parsed.university === 'object' && parsed.university.name) {
      setUniversity(parsed.university);
      saveToStorage('university', parsed.university);
    }

    logAuditAction(
      'INSTITUTIONAL_BACKUP_RESTORED',
      'System Settings',
      'RESTORE-JSON-V3',
      `Restored verified institutional backup (${enrichedStudents.length} deduplicated students, ${parsed.courses?.length || 0} courses).`,
      'warning'
    );
    const msg = `Successfully restored ${enrichedStudents.length} students and ${parsed.courses?.length || 0} courses from verified snapshot.`;
    addNotification('Institutional Backup Restored', msg, 'success');
    return { ok: true, message: msg };
  };

  const resetAllData = () => {
    const preserveSuperAdmin = currentRole === 'super_admin';
    // Preserve genuine student accounts, student records, and uploaded import jobs
    const preservedStudents = rawStudents.filter(
      (s) => !LEGACY_DEMO_STUDENT_IDS.has(s.id) && !LEGACY_DEMO_STUDENT_IDS.has(s.student_id)
    );
    const preservedLoginAccounts = rawStudentLoginAccounts.filter(
      (acc) =>
        !LEGACY_DEMO_STUDENT_ACCOUNT_IDS.has(acc.id) &&
        !LEGACY_DEMO_STUDENT_ACCOUNT_IDS.has(acc.student_id) &&
        !LEGACY_DEMO_STUDENT_IDS.has(acc.student_doc_id)
    );
    const preservedImportJobs = rawStudentImportJobs;
    localStorage.clear();
    setUniversity(initialUniversity);
    setStudents(preservedStudents);
    setCourses(initialCourses);
    setPrograms(initialDegreePrograms);
    setApplicants(initialApplicants);
    setFaculty(initialFaculty);
    setCampusAssets(initialCampusAssets);
    setFeeInvoices(initialFeeInvoices);
    setAccounts(initialAccounts);
    setLedgerEntries(initialLedgerEntries);
    setAttendanceRecords(initialAttendanceRecords);
    setAdminOfficers(initialAdminOfficers);
    setExamGrades(initialExamGrades);
    setPaymentReceipts(initialPaymentReceipts);
    setAcademicDeadlines(initialAcademicDeadlines);
    setPrincipalCirculars(initialPrincipalCirculars);
    setStaffWorkTasks(initialStaffWorkTasks);
    setLibraryBooks(initialLibraryBooks);
    setBookLoans(initialBookLoans);
    setHostelRooms(initialHostelRooms);
    setTransportRoutes(initialTransportRoutes);
    setPlacementDrives(initialPlacementDrives);
    setLeaveRequests(initialLeaveRequests);
    setPayrollRecords(initialPayrollRecords);
    setAuditLogs(initialAuditLogs);
    setStudentLoginAccounts(preservedLoginAccounts);
    setStudentImportJobs(preservedImportJobs);
    setStudentAssignments(initialStudentAssignments);
    setNotificationTemplates(initialNotificationTemplates);
    setNotificationCampaigns(initialNotificationCampaigns);
    setBulkStudentEditJobs(initialBulkStudentEditJobs);
    setClassAllocations(DEFAULT_CLASS_ALLOCATIONS);
    setAttendanceCorrections([
      {
        id: 'att-corr-seed-1',
        correction_code: 'ATT-CORR-2026-101',
        student_id: 'STU-2026-0003',
        student_name: 'Marcus Sterling',
        course_id: 'crs-1',
        course_code: 'CS-301',
        course_name: 'Distributed Systems & Cloud Computing',
        class_date: '2026-10-20',
        old_status: 'Absent',
        new_status: 'Excused',
        reason: 'Represented Shivaji College at University of Delhi Inter-College Hackathon (Official Duty Slip Verified).',
        requested_by_id: 'FAC-1001',
        requested_by_name: 'Dr. Robert Vance',
        requested_by_role: 'faculty',
        requested_at: '2026-10-21T10:30:00Z',
        status: 'Pending Principal Approval',
      },
    ]);
    setPhotoApprovals([]);
    setFeatureFlags(buildDefaultFeatureFlagsMap());
    setFeatureAuditLogs([]);
    setReadAlertIds([]);
    setDismissedAlertIds([]);
    setCurrentRoleState(preserveSuperAdmin ? 'super_admin' : 'principal');
    setActiveStudentId(preservedStudents[0]?.id || '');
    addNotification('University Reset', 'Institutional fixtures reset while preserving genuine student records.', 'info');
  };

      return (
        <ERPContext.Provider
          value={{
            university,
            students,
            loginStudentOptions,
            courses,
            programs,
            applicants,
            faculty,
            campusAssets,
            feeInvoices,
            accounts,
            ledgerEntries,
            attendanceRecords,
            adminOfficers,
            examGrades,
            paymentReceipts,
            academicDeadlines,
            principalCirculars,
            staffWorkTasks,
            libraryBooks,
            bookLoans,
            hostelRooms,
            transportRoutes,
            placementDrives,
            leaveRequests,
            payrollRecords,
            auditLogs,
            studentLoginAccounts,
            studentImportJobs,
            studentAssignments,
            notificationTemplates,
            notificationCampaigns,
            bulkStudentEditJobs,
            classAllocations,
            attendanceCorrections,
            photoApprovals,
            serverDateIST,
            notifications,
            appearanceMode,
            setAppearanceMode,
            themeMode,
            toggleThemeMode,
            activeModuleSubTab,
            setActiveModuleSubTab,
            activeModuleTheme,
            navigateToModuleSubTab,
            isAIAssistantOpen,
            setIsAIAssistantOpen,
            firebaseConnected,
            firebaseUserEmail,
            loginWithGoogle,
            isAuthenticated,
            setIsAuthenticated,
            logout,
            currentRole,
            setCurrentRole,
            activeStudentId,
            setActiveStudentId,
            currentStudent,
            isLoginPortalOpen,
            setIsLoginPortalOpen,
            activeStaffProfile,
            activeOrganizationId,
            loginAsStaff,
            loginAsStudent,
            loginAsParent,
            canEditOverall,
            canEditCourses,
            canManageStudentsAdmin,
            canBulkEditStudents,
            canSendTargetedNotifications,
            canEditAccounts,
            canGrade,
            canMarkAttendance,
            canApproveStudentPhoto,
            isReadOnlyRole,
            canEditStudentProfile,
            canModifyStaffWork,
            activeWorkspace,
            setActiveWorkspace,
            studentManagementSubView,
            setStudentManagementSubView,
            bulkEditSubView,
            setBulkEditSubView,
            activeDocType,
            setActiveDocType,
            activeDocId,
            setActiveDocId,
            isAwesomebarOpen,
            setIsAwesomebarOpen,
            isMobileSidebarOpen,
            setIsMobileSidebarOpen,
            printPreviewDoc,
            setPrintPreviewDoc,
            createStudent,
            updateStudent,
            updateStudentPhoto,
            updateStudentProfile,
            submitStudentPhotoForApproval,
            reviewStudentPhotoApproval,
            provisionSingleStudent,
            executeBulkStudentImport,
            retryFailedImportProvisioning,
            manageStudentLoginAccount,
            activateStudentAccountFirstLogin,
            authenticateStudentWithBackend,
            requestStudentOtpFromBackend,
            verifyStudentOtpWithBackend,
            completeStudentAccountActivationWithBackend,
            resetStudentPasswordWithBackend,
            changeOwnStudentPassword,
            submitStudentAssignment,
            executeBulkStudentEdit,
            rollbackBulkStudentEditJob,
            changeStudentProtectedIdentifier,
            sendTargetedNotificationCampaign,
            acknowledgeNotificationCampaign,
            saveNotificationTemplate,
            markAttendance,
            bulkMarkAttendance,
            upsertClassAllocation,
            toggleClassAllocationActive,
            deleteClassAllocation,
            updateStudentSubjectCategory,
            lockAttendanceSession,
            requestAttendanceCorrection,
            reviewAttendanceCorrection,
        createCourse,
        updateCourse,
        deleteOrArchiveCourse,
        createDegreeProgram,
        updateDegreeProgram,
        deleteOrArchiveDegreeProgram,
        enrollStudentInCourse,
        recordExamGrade,
        bulkUpdateGrades,
        publishExamResults,
        createApplicant,
        updateApplicantStatus,
        admitApplicantToStudent,
        createFacultyMember,
        createAdminOfficer,
        updateAdminOfficer,
        createCampusAsset,
        updateCampusAssetStatus,
        createFeeInvoice,
        updateFeeInvoice,
        submitFeeInvoice,
        markFeeInvoicePaid,
        cancelFeeInvoice,
        payCollegeFee,
        submitStudentFeePayment,
        verifyStudentFeePayment,
        issueLibraryBook,
        returnLibraryBook,
        allocateHostelRoom,
        enrollTransportRoute,
        applyToPlacementDrive,
        updatePlacementStatus,
        submitLeaveRequest,
        updateLeaveStatus,
        disbursePayroll,
        logAuditAction,
        createAcademicDeadline,
        deleteAcademicDeadline,
        broadcastCircular,
        createPrincipalCircular,
        acknowledgePrincipalCircular,
        deletePrincipalCircular,
        createStaffWorkTask,
        updateStaffWorkTask,
        deleteStaffWorkTask,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        clearAllNotifications,
        resetAllData,
        updateUniversity,
        exportInstitutionalBackup,
        restoreInstitutionalBackup,
        networkStatus: { isOffline, lastNetworkError },
        clearNetworkError,
        kpis,
        featureFlags,
        featureSnapshots,
        featureAuditLogs,
        moduleDiagnostics,
        configLoadFailed,
        setSimulateConfigLoadFailure,
        isFeatureEnabled,
        isFeatureVisible,
        canExecuteFeature,
        updateFeatureControls,
        resetModuleFeatures,
        restoreFeatureSnapshot,
      }}
    >
      {children}
    </ERPContext.Provider>
  );
};

export const useERP = () => {
  const context = useContext(ERPContext);
  if (!context) {
    throw new Error('useERP must be used within an ERPProvider');
  }
  return context;
};
