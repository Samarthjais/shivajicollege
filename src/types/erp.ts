/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type DocStatus = 'Draft' | 'Submitted' | 'Cancelled';
export type FeeStatus =
  | 'Draft'
  | 'Submitted'
  | 'Unpaid'
  | 'Payment Submitted / Pending Verification'
  | 'Verified / Paid'
  | 'Paid'
  | 'Rejected'
  | 'Refund Pending'
  | 'Refunded'
  | 'Overdue'
  | 'Cancelled';
export type PhotoApprovalStatus = 'Approved' | 'Pending Approval' | 'Rejected';
export type AdmissionStatus = 'Applied' | 'Under Review' | 'Accepted' | 'Enrolled' | 'Rejected';
export type StudentStanding = 'Good Standing' | 'Dean’s List' | 'Academic Probation' | 'On Leave';

export type UserRole =
  | 'super_admin'
  | 'college_admin'
  | 'principal'
  | 'hod'
  | 'faculty'
  | 'staff'
  | 'accounts'
  | 'exam_controller'
  | 'librarian'
  | 'student'
  | 'parent'
  | 'auditor';

export interface University {
  id: string;
  name: string;
  campus: string;
  country: string;
  currency: string;
  tax_id: string;
  email: string;
  phone: string;
  address: string;
  current_term: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Excused';

export type AcademicStructureMode = 'semester' | 'annual';

export interface StudentSubjectEnrolment {
  course_id: string;
  course_code: string;
  subject_name?: string;
  course_name?: string;
  category: 'Core' | 'Elective';
  academic_year?: string;
  year_of_study?: string;
  semester?: string;
  section?: string;
  status?: string;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  student_name: string;
  roll_number?: string;
  course_id: string;
  course_name: string;
  subject_id?: string;
  subject_code?: string;
  session_id?: string;
  allocation_id?: string;
  subject?: string;
  program_id?: string;
  program?: string;
  department?: string;
  academic_year?: string;
  year_of_study?: string;
  semester?: string;
  section?: string;
  professor_id?: string;
  date: string;
  official_class_date?: string;
  status: AttendanceStatus;
  remarks?: string;
  marked_by?: string;
  assigned_staff_id?: string;
  owner_id?: string;
  timestamp: string;
  locked?: boolean;
  is_corrected?: boolean;
  original_status?: AttendanceStatus;
  correction_id?: string;
  correction_reason?: string;
  corrected_by?: string;
  corrected_at?: string;
  is_verified?: boolean;
}

export type ProvisioningStatus = 'pending' | 'active' | 'failed';
export type StudentLoginStatus = 'active' | 'pending_activation' | 'suspended' | 'locked';

export interface Student {
  id: string;
  student_id: string;
  roll_number?: string;
  registration_number?: string;
  name: string;
  first_name?: string;
  last_name?: string;
  email: string;
  phone: string;
  date_of_birth?: string;
  gender?: string;
  program_id?: string;
  program: string;
  course_id?: string;
  course?: string;
  department: string;
  semester: string;
  section?: string;
  academic_year?: string;
  year_of_study?: string;
  academic_structure?: AcademicStructureMode;
  enrolled_subjects?: StudentSubjectEnrolment[];
  enrolled_course_ids?: string[];
  admission_date?: string;
  guardian_name?: string;
  guardian_phone?: string;
  address?: string;
  enrollment_status?: string;
  year_level?: string;
  status: 'Enrolled' | 'Graduated' | 'Probation' | 'On Leave';
  standing: StudentStanding;
  gpa: number;
  cgpa?: number;
  sgpa?: number;
  credits_completed: number;
  outstanding_fees: number;
  fee_status?: FeeStatus;
  advisor: string;
  assigned_staff_id?: string;
  assigned_staff_ids?: string[];
  owner_id?: string;
  dorm_room?: string;
  joined_date: string;
  photo_url?: string;
  pending_photo_url?: string;
  photo_approval_status?: PhotoApprovalStatus;
  photo_rejection_reason?: string;
  photo_submitted_at?: string;
  photo_reviewed_by?: string;
  photo_reviewed_at?: string;
  emergency_contact?: {
    name: string;
    relation: string;
    phone: string;
  };
  bio?: string;
  attendance_rate?: number;
  // Provisioning & Organization Scoping
  organization_id?: string;
  auth_uid?: string;
  provisioning_status?: ProvisioningStatus;
  login_status?: StudentLoginStatus;
  created_at?: string;
  updated_at?: string;
}

export interface AdminOfficer {
  id: string;
  employee_id: string;
  name: string;
  title: string;
  division:
    | 'Office of the President'
    | 'Academic Affairs & Provost'
    | 'Student Affairs & Campus Life'
    | 'Enrollment & Registrar'
    | 'Finance & Bursar'
    | 'Campus Security & Facilities';
  email: string;
  phone: string;
  office: string;
  photo_url: string;
  bio: string;
  responsibilities: string[];
  office_hours: string;
  appointed_year: number;
}

export type CourseRecordStatus = 'Active' | 'Inactive' | 'Archived';

export interface Course {
  id: string;
  course_code: string;
  course_name: string;
  department: string;
  program_id?: string;
  program?: string;
  duration_years?: string;
  academic_year?: string;
  academic_structure?: AcademicStructureMode;
  total_semesters?: number;
  semester?: string;
  status?: CourseRecordStatus;
  credits: number;
  instructor: string;
  assigned_staff_id?: string;
  owner_id?: string;
  enrolled_count: number;
  max_capacity: number;
  schedule: string;
  room: string;
  term: string;
  syllabus_summary?: string;
  updated_at?: string;
  updated_by?: string;
}

export interface DegreeProgram {
  id: string;
  code: string;
  name: string;
  degree_type: 'B.S.' | 'M.S.' | 'Ph.D.' | 'MBA' | 'B.Eng' | 'B.A.' | 'B.Com';
  department: string;
  duration_years?: string;
  academic_year?: string;
  academic_structure?: AcademicStructureMode;
  total_semesters?: number;
  status?: CourseRecordStatus;
  total_credits: number;
  tuition_per_credit: number;
  head_of_department: string;
  enrolled_students_count: number;
  updated_at?: string;
  updated_by?: string;
}

export interface StudentApplicant {
  id: string;
  applicant_name: string;
  email: string;
  phone: string;
  program_id?: string;
  program_applied: string;
  prior_gpa: number;
  status: AdmissionStatus;
  application_date: string;
  notes: string;
  sat_act_score?: string;
  document_verified?: boolean;
  merit_rank?: number;
}

export interface FacultyMember {
  id: string;
  faculty_id: string;
  name: string;
  title: 'Professor' | 'Associate Professor' | 'Assistant Professor' | 'Lecturer' | 'Dean';
  department: string;
  email: string;
  phone: string;
  office: string;
  courses_taught: string[];
  office_hours: string;
}

export interface CampusAsset {
  id: string;
  asset_code: string;
  asset_name: string;
  category:
    | 'Laboratory Instrumentation'
    | 'Computing Infrastructure'
    | 'Biotech Equipment'
    | 'AV & Multimedia'
    | 'Campus Facilities';
  department: string;
  location: string;
  status: 'Operational' | 'In Maintenance' | 'Reserved';
  valuation: number;
  purchase_date: string;
  last_inspection: string;
  custodian?: string;
  assigned_staff_id?: string;
  owner_id?: string;
}

export interface DocumentItem {
  id: string;
  item_code: string;
  item_name: string;
  description?: string;
  qty: number;
  uom: string;
  rate: number;
  amount: number;
}

export interface FeePaymentSubmission {
  submission_id: string;
  submitted_by_id: string;
  submitted_by_role: UserRole;
  submitted_at: string;
  amount_submitted: number;
  payment_method: PaymentMethod;
  transaction_reference: string;
  payer_identifier: string;
  proof_url?: string;
  remarks?: string;
  status: 'Payment Submitted / Pending Verification' | 'Verified / Paid' | 'Rejected' | 'Refund Pending' | 'Refunded';
  verified_by?: string;
  verified_by_name?: string;
  verified_at?: string;
  verification_remarks?: string;
}

export interface FeeInvoice {
  id: string;
  name: string;
  student_id: string;
  student_name: string;
  program: string;
  semester: string;
  posting_date: string;
  due_date: string;
  docstatus: DocStatus;
  status: FeeStatus;
  items: DocumentItem[];
  net_total: number;
  tax_rate: number;
  tax_amount: number;
  grand_total: number;
  outstanding_amount: number;
  notes?: string;
  assigned_staff_id?: string;
  owner_id?: string;
  created_at: string;
  payment_submission?: FeePaymentSubmission;
  verified_by?: string;
  verified_by_name?: string;
  verified_at?: string;
  verification_remarks?: string;
  transaction_reference?: string;
}

export interface Account {
  id: string;
  account_number: string;
  account_name: string;
  root_type: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense';
  balance: number;
  currency: string;
}

export interface GeneralLedgerEntry {
  id: string;
  posting_date: string;
  account: string;
  voucher_type: string;
  voucher_no: string;
  debit: number;
  credit: number;
  remarks: string;
}

export type ERPWorkspace =
  | 'desk'
  | 'academics'
  | 'students'
  | 'student_management'
  | 'bulk_student_edit'
  | 'notifications'
  | 'fees'
  | 'faculty'
  | 'assets'
  | 'accounting'
  | 'operations'
  | 'governance'
  | 'parent_portal'
  | 'settings'
  | 'feature_control';

export type StudentManagementSubView =
  | 'add_student'
  | 'bulk_import'
  | 'all_students'
  | 'login_management'
  | 'import_history';

export type BulkEditSubView =
  | 'inline_grid'
  | 'mass_update'
  | 'excel_workflow'
  | 'privileged_id_change'
  | 'audit_rollback';

export interface ExamGrade {
  id: string;
  student_id: string;
  student_name: string;
  course_id: string;
  course_code: string;
  course_name: string;
  semester: string;
  academic_year?: string;
  internal_marks: number;
  midterm_marks: number;
  final_marks: number;
  external_marks?: number;
  total_marks: number;
  max_marks?: number;
  letter_grade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'P' | 'F';
  grade_point: number;
  grade_points?: number;
  credits: number;
  status: 'Passed' | 'Failed' | 'Under Review';
  evaluation_date: string;
  graded_by: string;
  submitted_by?: string;
  reviewed_by?: string;
  approved_by?: string;
  published_at?: string;
  assigned_staff_id?: string;
  owner_id?: string;
  is_published?: boolean;
  publication_status?: 'Draft' | 'Published';
  moderated_by?: string;
  remarks?: string;
}

export type PaymentMethod = 'UPI' | 'Net Banking' | 'Debit Card' | 'Credit Card' | 'Demand Draft / NEFT';

export interface FeePaymentReceipt {
  id: string;
  receipt_no: string;
  invoice_id: string;
  invoice_name: string;
  student_id: string;
  student_name: string;
  program: string;
  semester: string;
  amount_paid: number;
  payment_method: PaymentMethod;
  transaction_id: string;
  payment_date: string;
  payment_time: string;
  bank_reference?: string;
  payer_identifier?: string;
  status: 'Success' | 'Pending' | 'Failed';
}

export type DeadlineCategory = 'exam' | 'fee' | 'academic' | 'circular' | 'holiday';

export interface AcademicDeadline {
  id: string;
  reference_code: string;
  title: string;
  description: string;
  due_date: string;
  category: DeadlineCategory;
  department: string;
  priority: 'critical' | 'high' | 'normal';
  target_roles: UserRole[];
  venue_or_portal?: string;
  issued_by: string;
  action_workspace?: ERPWorkspace;
  action_doc_type?: string;
  action_label?: string;
}

export type CircularCategory =
  | 'Academic Gazette'
  | 'Examination & Grading'
  | 'Fee & Scholarship'
  | 'Campus Governance'
  | 'Holiday & Schedule';

export interface PrincipalCircular {
  id: string;
  reference_no: string;
  reference_code?: string;
  title: string;
  body: string;
  content?: string;
  category: CircularCategory;
  department: string;
  target_audience: 'All Campus' | 'Students Only' | 'Faculty & Staff';
  priority: 'critical' | 'high' | 'normal';
  published_date: string;
  effective_date: string;
  issued_by: string;
  signatory_designation: string;
  requires_fee_payment?: boolean;
  acknowledged_by: string[];
}

export interface StaffWorkTask {
  id: string;
  task_code: string;
  title: string;
  description: string;
  category:
    | 'Grading & Evaluation'
    | 'Attendance Audit'
    | 'Fee Reconciliation'
    | 'Curriculum & Lab'
    | 'Institutional Governance';
  assigned_staff_id: string;
  assigned_staff_name: string;
  owner_id: string;
  department: string;
  due_date: string;
  status: 'Pending' | 'In Progress' | 'Completed';
  priority: 'critical' | 'high' | 'normal';
  notes?: string;
  updated_at: string;
  last_updated?: string;
}

// ============================================================================
// Extended Modules: Library, Hostel & Transport, Placement, HR/Payroll, Audit
// ============================================================================

export interface LibraryBook {
  id: string;
  isbn: string;
  title: string;
  author: string;
  department: string;
  category: 'Reference' | 'Textbook' | 'Research Journal' | 'Digital E-Book';
  total_copies: number;
  available_copies: number;
  shelf_location: string;
  publisher: string;
}

export interface BookLoan {
  id: string;
  loan_code: string;
  book_id: string;
  book_title: string;
  isbn: string;
  borrower_id: string;
  borrower_name: string;
  borrower_role: 'student' | 'faculty' | 'staff';
  issue_date: string;
  due_date: string;
  return_date?: string;
  status: 'Issued' | 'Returned' | 'Overdue' | 'Reserved';
  fine_amount: number;
  assigned_staff_id: string;
}

export interface HostelRoom {
  id: string;
  room_no: string;
  block_name: string;
  type: 'Single AC' | 'Double Non-AC' | 'Triple Scholar' | 'PG Research Suite';
  capacity: number;
  occupied: number;
  occupants: { student_id: string; student_name: string; program: string }[];
  warden_staff_id: string;
  warden_name: string;
  semester_fee: number;
  status: 'Available' | 'Full' | 'Maintenance';
}

export interface TransportRoute {
  id: string;
  route_code: string;
  route_name: string;
  bus_number: string;
  driver_name: string;
  driver_phone: string;
  stops: string[];
  departure_time: string;
  capacity: number;
  enrolled_passengers: { id: string; name: string; role: string }[];
  quarterly_pass_fee: number;
  assigned_staff_id: string;
}

export interface PlacementDrive {
  id: string;
  drive_code: string;
  company_name: string;
  role_title: string;
  package_lpa: number;
  eligible_departments: string[];
  min_gpa: number;
  min_attendance: number;
  drive_date: string;
  status: 'Open' | 'Shortlisting' | 'Interviews' | 'Completed';
  applicants: {
    student_id: string;
    student_name: string;
    gpa: number;
    status: 'Applied' | 'Shortlisted' | 'Selected' | 'Rejected';
  }[];
  coordinator_staff_id: string;
}

export interface LeaveRequest {
  id: string;
  leave_code: string;
  staff_id: string;
  staff_name: string;
  designation: string;
  department: string;
  leave_type: 'Casual Leave' | 'Academic Duty Leave' | 'Medical Leave' | 'Sabbatical';
  from_date: string;
  to_date: string;
  days: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  approved_by?: string;
}

export interface PayrollRecord {
  id: string;
  payslip_no: string;
  staff_id: string;
  staff_name: string;
  designation: string;
  department: string;
  month: string;
  basic_pay: number;
  da_hra_allowances: number;
  pf_tax_deductions: number;
  net_salary: number;
  status: 'Processed' | 'Disbursed' | 'Pending Approval';
  payment_date: string;
  assigned_staff_id: string;
}

export type AuditActionType =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'FEE_PAYMENT'
  | 'GRADE_MODIFICATION'
  | 'BULK_IMPORT'
  | 'ACCESS_CONTROL';

export interface AuditFieldDiff {
  field: string;
  old_value: string;
  new_value: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor_name: string;
  actor_role: UserRole;
  actor_id: string;
  action_type?: AuditActionType;
  action: string;
  module: string;
  target_collection?: string;
  target_id: string;
  target_reference?: string;
  details: string;
  severity: 'info' | 'warning' | 'critical';
  reason?: string;
  old_value?: string;
  new_value?: string;
  field_diffs?: AuditFieldDiff[];
  integrity_hash?: string;
}

export interface StudentLoginAccount {
  id: string;
  student_id: string;
  student_doc_id: string;
  student_name: string;
  email: string;
  phone?: string;
  department: string;
  course: string;
  semester: string;
  organization_id: string;
  auth_uid: string;
  role: 'student';
  provisioning_status: ProvisioningStatus;
  login_status: StudentLoginStatus;
  activation_method: 'email_reset_link' | 'one_time_token' | 'temp_credential_handoff';
  must_change_password: boolean;
  has_password_configured?: boolean;
  activated_at?: string;
  activation_sent_at?: string;
  password_reset_triggered_at?: string;
  last_login_at?: string;
  failed_attempts: number;
  locked_until?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  provisioning_error?: string;
}

export interface StudentImportRowData {
  row_number: number;
  student_id: string;
  roll_number?: string;
  registration_number?: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  gender: string;
  department: string;
  course: string;
  semester: string;
  section?: string;
  academic_year: string;
  admission_date: string;
  guardian_name: string;
  guardian_phone: string;
  address: string;
  enrollment_status: string;
}

export interface StudentUpdateFieldDiff {
  field: string;
  old_value: string;
  new_value: string;
}

export interface StudentImportValidationItem {
  row_number: number;
  data: StudentImportRowData;
  status: 'valid_new' | 'valid_existing' | 'duplicate_in_file' | 'duplicate_account' | 'invalid';
  errors: string[];
  warnings: string[];
  existing_student_id?: string;
  diffs?: StudentUpdateFieldDiff[];
  provisioning_result?: 'pending' | 'active' | 'failed' | 'skipped' | 'updated';
  provisioning_message?: string;
  generated_auth_uid?: string;
  one_time_activation_code?: string;
}

export interface StudentImportJob {
  id: string;
  job_code: string;
  file_name: string;
  file_type: 'CSV' | 'XLSX';
  organization_id: string;
  imported_by_id: string;
  imported_by_name: string;
  imported_by_role: UserRole;
  timestamp: string;
  mode: 'create_only' | 'update_existing' | 'dry_run';
  activation_delivery: 'email_reset_link' | 'one_time_token' | 'temp_credential_handoff';
  status: 'Completed' | 'Completed with Errors' | 'Failed' | 'Dry Run Validated' | 'In Progress';
  total_rows: number;
  valid_records: number;
  invalid_records: number;
  duplicate_records: number;
  existing_students: number;
  new_students_created: number;
  updated_students_count: number;
  skipped_count: number;
  failed_count: number;
  error_report_rows: {
    row_number: number;
    student_id: string;
    email: string;
    status: string;
    errors: string;
  }[];
  summary_rows: {
    row_number: number;
    student_id: string;
    student_name: string;
    email: string;
    course: string;
    outcome: 'Created & Provisioned' | 'Updated Existing' | 'Skipped (Existing)' | 'Failed' | 'Dry-Run Valid';
    auth_uid: string;
    provisioning_status: ProvisioningStatus;
    details: string;
  }[];
}

export interface StudentAssignment {
  id: string;
  assignment_code: string;
  course_id: string;
  course_code: string;
  course_name: string;
  title: string;
  description: string;
  due_date: string;
  max_marks: number;
  department: string;
  semester: string;
  assigned_by: string;
  status: 'Pending' | 'Submitted' | 'Evaluated';
  obtained_marks?: number;
}

// ============================================================================
// Targeted Notification & Email/In-App Dispatch Module Types
// ============================================================================

export type NotificationCategory =
  | 'Examination Alert'
  | 'Fee & Scholarship'
  | 'Attendance Warning'
  | 'Campus Event'
  | 'Academic Circular'
  | 'Placement & Career'
  | 'Faculty Directive';

export interface NotificationTemplate {
  id: string;
  code: string;
  name: string;
  category: NotificationCategory;
  target_audience: 'students' | 'faculty' | 'both';
  default_priority: 'critical' | 'high' | 'normal';
  subject_template: string;
  body_template: string;
  default_workspace?: ERPWorkspace;
  action_label?: string;
}

export interface NotificationRecipientDelivery {
  recipient_id: string;
  recipient_code: string;
  recipient_name: string;
  recipient_email: string;
  recipient_role: 'student' | 'faculty';
  department: string;
  academic_year?: string;
  semester?: string;
  email_status: 'Delivered' | 'Queued' | 'Skipped';
  in_app_status: 'Delivered' | 'Skipped';
  read_status: 'Acknowledged' | 'Unread';
  acknowledged_at?: string;
  smtp_message_id?: string;
}

export interface NotificationCampaign {
  id: string;
  campaign_code: string;
  title: string;
  message: string;
  category: NotificationCategory;
  priority: 'critical' | 'high' | 'normal';
  channels: ('in_app' | 'email')[];
  target_audience: 'students' | 'faculty' | 'both';
  target_departments: string[]; // ['All Departments'] or specific department names
  target_academic_years: string[]; // ['All Academic Years'] or ['2026-2027', ...]
  target_semesters: string[]; // ['All Semesters'] or ['Semester 5 (Junior)', ...]
  individual_recipient_ids: string[]; // Optional specific recipient IDs
  sender_id: string;
  sender_name: string;
  sender_role: UserRole;
  organization_id: string;
  created_at: string;
  action_workspace?: ERPWorkspace;
  action_label?: string;
  total_recipients: number;
  email_delivered_count: number;
  in_app_delivered_count: number;
  acknowledged_count: number;
  deliveries: NotificationRecipientDelivery[];
}

// ============================================================================
// Bulk Student Data Editing, Correction & Audit Rollback Types
// ============================================================================

export interface BulkStudentFieldDiff {
  field: string;
  label: string;
  old_value: string;
  new_value: string;
  is_cleared?: boolean;
}

export interface BulkStudentStudentChangeRecord {
  student_doc_id: string;
  student_id: string;
  student_name: string;
  email: string;
  department: string;
  course: string;
  semester: string;
  outcome: 'Updated' | 'Created' | 'Unchanged' | 'Skipped' | 'Failed' | 'Rolled Back';
  diffs: BulkStudentFieldDiff[];
  error_message?: string;
  previous_updated_at?: string;
  new_updated_at?: string;
}

export interface BulkStudentEditJob {
  id: string;
  job_code: string;
  source_mode: 'inline_grid' | 'mass_update' | 'excel_upload' | 'privileged_id_change';
  operation_mode: 'update_existing' | 'import_new';
  file_name?: string;
  organization_id: string;
  actor_id: string;
  actor_name: string;
  actor_role: UserRole;
  timestamp: string;
  reason: string;
  status: 'Completed' | 'Completed with Errors' | 'Rolled Back' | 'Failed';
  total_evaluated: number;
  updated_count: number;
  created_count: number;
  unchanged_count: number;
  skipped_count: number;
  failed_count: number;
  rolled_back_at?: string;
  rolled_back_by?: string;
  records: BulkStudentStudentChangeRecord[];
}

// ============================================================================
// Centralized Student Portal, Attendance Allocations & Governance Workflows
// ============================================================================

export interface ClassAllocation {
  id: string;
  allocation_code: string;
  course_id: string;
  course_code: string;
  course_name: string;
  subject: string;
  subject_category?: 'Core' | 'Elective';
  department: string;
  program_id?: string;
  program: string;
  year_of_study?: string;
  semester: string;
  academic_structure?: AcademicStructureMode;
  section: string;
  academic_year: string;
  professor_id: string;
  professor_name: string;
  schedule?: string;
  room?: string;
  submission_window_hours?: number;
  active: boolean;
  updated_at?: string;
  updated_by?: string;
}

export interface ClassAllocationConflict {
  type: 'cohort_duplicate' | 'professor_schedule_overlap' | 'room_schedule_overlap';
  severity: 'error' | 'warning';
  conflicting_allocation_id: string;
  conflicting_allocation_code: string;
  message: string;
}

export interface ProfessorWorkloadSummary {
  professor_id: string;
  professor_name: string;
  department: string;
  active_allocations_count: number;
  suspended_allocations_count: number;
  core_subjects_count: number;
  elective_subjects_count: number;
  sections_taught: string[];
  programs_taught: string[];
  weekly_schedules: {
    allocation_code: string;
    course_code: string;
    subject: string;
    section: string;
    semester: string;
    year_of_study: string;
    schedule: string;
    room: string;
    category: 'Core' | 'Elective';
  }[];
}


export interface AttendanceFilterSelection {
  academicYear: string;
  programId?: string;
  program: string;
  yearOfStudy: string;
  semester: string;
  department?: string;
  section: string;
  subjectId: string;
  courseId?: string;
  attendanceDate: string;
}

export interface TimetableSession {
  id: string;
  allocation_id: string;
  course_id: string;
  course_code: string;
  course_name: string;
  department: string;
  semester: string;
  section: string;
  professor_id: string;
  professor_name: string;
  official_class_date: string; // YYYY-MM-DD in Asia/Kolkata
  window_opens_at: string;
  window_closes_at: string;
  locked: boolean;
  locked_at?: string;
  locked_by?: string;
}

export interface AttendanceCorrectionRequest {
  id: string;
  correction_code: string;
  attendance_record_id?: string;
  student_id: string;
  student_name: string;
  course_id: string;
  course_code: string;
  course_name: string;
  class_date: string;
  old_status: AttendanceStatus;
  new_status: AttendanceStatus;
  reason: string;
  requested_by_id: string;
  requested_by_name: string;
  requested_by_role: UserRole;
  requested_at: string;
  status: 'Pending Principal Approval' | 'Approved' | 'Rejected';
  reviewed_by_id?: string;
  reviewed_by_name?: string;
  reviewed_by_role?: UserRole;
  reviewed_at?: string;
  review_remarks?: string;
}

export interface PhotoApprovalRequest {
  id: string;
  request_code: string;
  student_doc_id: string;
  student_id: string;
  student_name: string;
  department: string;
  course: string;
  semester: string;
  current_photo_url?: string;
  proposed_photo_url: string;
  mime_type: 'image/jpeg' | 'image/png' | 'image/webp';
  file_size_bytes: number;
  submitted_by_id: string;
  submitted_by_role: UserRole;
  submitted_at: string;
  status: PhotoApprovalStatus;
  reviewed_by_id?: string;
  reviewed_by_name?: string;
  reviewed_by_role?: UserRole;
  reviewed_at?: string;
  rejection_reason?: string;
}


