/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useERP } from '../../context/ERPContext';
import {
  StudentImportRowData,
  StudentImportValidationItem,
  StudentUpdateFieldDiff,
  StudentManagementSubView,
  StudentImportJob,
} from '../../types/erp';
import {
  UserPlus,
  Upload,
  Users,
  KeyRound,
  History,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Lock,
  Unlock,
  Mail,
  ArrowRight,
  Eye,
  FileWarning,
  SlidersHorizontal,
  Play,
  Copy,
  Check,
  Building2,
  FileText,
} from 'lucide-react';
import { exportReportToCSV, exportReportToPDF } from '../../utils/reportExport';
import { validateBulkImportCourseAgainstCentralRegistry } from '../../services/courseRegistryService';
import { CourseValidationService, renderCourseDiagnosticBadge } from './CourseValidationService';

export const CANONICAL_IMPORT_COLUMNS = [
  'student_id',
  'first_name',
  'last_name',
  'email',
  'phone',
  'date_of_birth',
  'gender',
  'department',
  'course',
  'semester',
  'academic_year',
  'admission_date',
  'guardian_name',
  'guardian_phone',
  'address',
  'enrollment_status',
] as const;

type CanonicalColumnKey = (typeof CANONICAL_IMPORT_COLUMNS)[number];

const REQUIRED_COLUMNS: CanonicalColumnKey[] = [
  'student_id',
  'first_name',
  'email',
  'department',
  'course',
  'semester',
];

const SAMPLE_TEMPLATE_ROWS: Record<CanonicalColumnKey, string>[] = [
  {
    student_id: 'STU-2026-0201',
    first_name: 'Aarav',
    last_name: 'Mehta',
    email: 'aarav.mehta@shivaji.du.ac.in',
    phone: '+91 98111 22334',
    date_of_birth: '2005-03-14',
    gender: 'Male',
    department: 'School of Computing',
    course: 'B.S. in Computer Science & Artificial Intelligence',
    semester: 'Semester 1 (Freshman)',
    academic_year: '2026-2027',
    admission_date: '2026-08-01',
    guardian_name: 'Rajesh Mehta',
    guardian_phone: '+91 98111 99887',
    address: 'Raja Garden, New Delhi 110027',
    enrollment_status: 'Enrolled',
  },
  {
    student_id: 'STU-2026-0202',
    first_name: 'Ananya',
    last_name: 'Verma',
    email: 'ananya.verma@shivaji.du.ac.in',
    phone: '+91 98112 33445',
    date_of_birth: '2005-07-22',
    gender: 'Female',
    department: 'School of Engineering',
    course: 'B.S. in Electrical & Computer Engineering',
    semester: 'Semester 1 (Freshman)',
    academic_year: '2026-2027',
    admission_date: '2026-08-01',
    guardian_name: 'Suresh Verma',
    guardian_phone: '+91 98112 88776',
    address: 'Punjabi Bagh, New Delhi 110026',
    enrollment_status: 'Enrolled',
  },
  {
    student_id: 'STU-2026-0203',
    first_name: 'Rohan',
    last_name: 'Kapoor',
    email: 'rohan.kapoor@shivaji.du.ac.in',
    phone: '+91 98113 44556',
    date_of_birth: '2004-11-09',
    gender: 'Male',
    department: 'School of Life Sciences',
    course: 'B.S. in Biotechnology & Molecular Bioengineering',
    semester: 'Semester 3 (Sophomore)',
    academic_year: '2026-2027',
    admission_date: '2025-08-01',
    guardian_name: 'Neeraj Kapoor',
    guardian_phone: '+91 98113 77665',
    address: 'Janakpuri, New Delhi 110058',
    enrollment_status: 'Enrolled',
  },
];

const DEMO_MIXED_VALIDATION_BATCH: Record<string, string>[] = [
  ...SAMPLE_TEMPLATE_ROWS,
  // Existing student row (to demonstrate safe preservation vs explicit Update Existing diff preview)
  {
    student_id: 'STU-2026-1003',
    first_name: 'Neha',
    last_name: 'Verma',
    email: 'neha.verma@shivaji.du.ac.in',
    phone: '+91 98109 55112',
    date_of_birth: '2003-04-18',
    gender: 'Female',
    department: 'School of Computing',
    course: 'M.S. in Data Science & Machine Learning',
    semester: 'Semester 3 (Graduate)',
    academic_year: '2026-2027',
    admission_date: '2026-01-15',
    guardian_name: 'Shri Rakesh Verma',
    guardian_phone: '+91 98109 55110',
    address: 'Civil Lines, New Delhi 110054',
    enrollment_status: 'Enrolled',
  },
  // Duplicate student_id within file
  {
    student_id: 'STU-2026-0201',
    first_name: 'Aarav',
    last_name: 'Mehta Duplicate',
    email: 'aarav.dup@shivaji.du.ac.in',
    phone: '+91 98111 22334',
    date_of_birth: '2005-03-14',
    gender: 'Male',
    department: 'School of Computing',
    course: 'B.S. in Computer Science & Artificial Intelligence',
    semester: 'Semester 1 (Freshman)',
    academic_year: '2026-2027',
    admission_date: '2026-08-01',
    guardian_name: 'Rajesh Mehta',
    guardian_phone: '+91 98111 99887',
    address: 'Raja Garden, New Delhi',
    enrollment_status: 'Enrolled',
  },
  // Invalid record (bad email + invalid date + unrecognized department)
  {
    student_id: 'STU-2026-0299',
    first_name: 'Vikram',
    last_name: 'InvalidRow',
    email: 'not-an-email',
    phone: '999',
    date_of_birth: '31-02-2005',
    gender: 'Male',
    department: 'Unknown Department XYZ',
    course: 'Unregistered Degree Course',
    semester: '',
    academic_year: '2026-2027',
    admission_date: 'invalid-date',
    guardian_name: '',
    guardian_phone: '',
    address: '',
    enrollment_status: 'Enrolled',
  },
];

function normalizeDateString(val: unknown): { normalized: string; valid: boolean } {
  if (val === null || val === undefined || val === '') {
    return { normalized: '', valid: true };
  }
  if (val instanceof Date && !isNaN(val.getTime())) {
    const yyyy = val.getFullYear();
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const dd = String(val.getDate()).padStart(2, '0');
    return { normalized: `${yyyy}-${mm}-${dd}`, valid: true };
  }
  const trimmed = String(val).trim();
  if (!trimmed) return { normalized: '', valid: true };

  // Excel serial date number (e.g. 38425)
  if (/^\d{5}$/.test(trimmed)) {
    const serial = Number(trimmed);
    const utcDays = Math.floor(serial - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!isNaN(d.getTime())) {
      return { normalized: d.toISOString().slice(0, 10), valid: true };
    }
  }

  // Standard YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const d = new Date(`${iso}T00:00:00Z`);
    const isValid = !isNaN(d.getTime()) && d.getUTCFullYear() === y && d.getUTCMonth() + 1 === m && d.getUTCDate() === day;
    return { normalized: iso, valid: isValid };
  }

  // DD-MM-YYYY, DD/MM/YYYY, or MM/DD/YYYY, M/D/YY
  const dmyOrMdy = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmyOrMdy) {
    const p1 = Number(dmyOrMdy[1]);
    const p2 = Number(dmyOrMdy[2]);
    let y = Number(dmyOrMdy[3]);
    if (y < 100) {
      y += y >= 50 ? 1900 : 2000;
    }
    // Determine if p1 is day or month: if p1 > 12, p1 is definitely day (DD-MM-YYYY)
    const day = p1 > 12 ? p1 : p2 > 12 ? p2 : p1;
    const month = p1 > 12 ? p2 : p2 > 12 ? p1 : p2;
    const iso = `${String(y).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const d = new Date(`${iso}T00:00:00Z`);
    const isValid =
      !isNaN(d.getTime()) &&
      d.getUTCFullYear() === y &&
      d.getUTCMonth() + 1 === month &&
      d.getUTCDate() === day;
    return { normalized: iso, valid: isValid };
  }

  return { normalized: trimmed, valid: false };
}

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

export const StudentManagementModule: React.FC = () => {
  const {
    students,
    programs,
    courses,
    studentLoginAccounts,
    studentImportJobs,
    currentRole,
    canManageStudentsAdmin,
    canEditCourses,
    activeOrganizationId,
    activeStaffProfile,
    studentManagementSubView,
    setStudentManagementSubView,
    provisionSingleStudent,
    executeBulkStudentImport,
    manageStudentLoginAccount,
    createDegreeProgram,
    updateDegreeProgram,
    createCourse,
    updateCourse,
  } = useERP();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // =========================================================================
  // 1. ADD SINGLE STUDENT FORM STATE
  // =========================================================================
  const [addForm, setAddForm] = useState({
    student_id: `STU-2026-${String(students.length + 1001).padStart(4, '0')}`,
    first_name: '',
    last_name: '',
    email: '',
    phone: '+91 98100 12345',
    date_of_birth: '2005-05-15',
    gender: 'Female',
    department: 'School of Computing',
    course: programs[0]?.name || 'B.S. in Computer Science & Artificial Intelligence',
    semester: 'Semester 1 (Freshman)',
    academic_year: '2026-2027',
    admission_date: '2026-08-01',
    guardian_name: '',
    guardian_phone: '+91 98100 54321',
    address: 'Raja Garden, New Delhi 110027',
    enrollment_status: 'Enrolled',
    activation_method: 'email_reset_link' as 'email_reset_link' | 'one_time_token' | 'temp_credential_handoff',
  });
  const [isSubmittingSingle, setIsSubmittingSingle] = useState(false);

  // =========================================================================
  // 2. BULK IMPORT STATE (CSV / XLSX, COLUMN MAPPING, VALIDATION, BATCHES)
  // =========================================================================
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [uploadedFileType, setUploadedFileType] = useState<'CSV' | 'XLSX'>('XLSX');
  const [uploadErrorBanner, setUploadErrorBanner] = useState<string | null>(null);
  const [lastImportCompletedBanner, setLastImportCompletedBanner] = useState<{
    jobCode: string;
    createdCount: number;
    updatedCount: number;
    skippedCount: number;
    mode: string;
  } | null>(null);
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawSheetRows, setRawSheetRows] = useState<Record<string, any>[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<CanonicalColumnKey, string>>(() => {
    const init: any = {};
    CANONICAL_IMPORT_COLUMNS.forEach((col) => {
      init[col] = col;
    });
    return init;
  });
  const [showColumnMapper, setShowColumnMapper] = useState(false);
  const [importMode, setImportMode] = useState<'create_only' | 'update_existing' | 'dry_run'>('create_only');
  const [activationDelivery, setActivationDelivery] = useState<
    'email_reset_link' | 'one_time_token' | 'temp_credential_handoff'
  >('email_reset_link');
  const [previewFilter, setPreviewFilter] = useState<'ALL' | 'VALID' | 'INVALID' | 'EXISTING'>('ALL');
  const [previewPage, setPreviewPage] = useState(1);
  const PREVIEW_PAGE_SIZE = 8;

  const [isImportingBatch, setIsImportingBatch] = useState(false);
  const [batchProgressPct, setBatchProgressPct] = useState(0);
  const [showImportPreviewModal, setShowImportPreviewModal] = useState(false);
  const [showModalCourseValidator, setShowModalCourseValidator] = useState(false);
  const [autoAssignSubjectsAndLogins, setAutoAssignSubjectsAndLogins] = useState(true);

  // Ephemeral One-Time Token Handoff Modal (shown once, never stored)
  const [ephemeralTokensModal, setEphemeralTokensModal] = useState<
    {
      student_id: string;
      student_name: string;
      email: string;
      one_time_token: string;
      activation_link?: string;
    }[] | null
  >(null);
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);

  // =========================================================================
  // 3. ALL STUDENTS & LOGIN MANAGEMENT FILTER STATE
  // =========================================================================
  const [studentSearch, setStudentSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [loginSearch, setLoginSearch] = useState('');
  const [loginStatusFilter, setLoginStatusFilter] = useState('ALL');
  const [selectedJobForDetail, setSelectedJobForDetail] = useState<StudentImportJob | null>(null);

  // =========================================================================
  // STRICT RBAC GUARD: ONLY SUPER ADMIN AND PRINCIPAL
  // =========================================================================
  if (!canManageStudentsAdmin) {
    return (
      <div className="p-8 max-w-3xl mx-auto">
        <div className="bg-white rounded-xl border border-rose-300 p-6 space-y-4">
          <div className="flex items-center gap-3 text-rose-700">
            <Lock className="w-6 h-6 shrink-0" />
            <div>
              <h1 className="text-lg font-serif font-bold">
                Restricted Administrative Module — Access Denied (HTTP 403)
              </h1>
              <p className="text-xs text-[#635E56]">
                Student Management, Bulk Student Data Import, and Account Provisioning are restricted exclusively to authorized Super Admin and Principal accounts.
              </p>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-mono text-rose-900">
            Active Role: {currentRole.toUpperCase()} · Organization Boundary Enforced ({activeOrganizationId})
          </div>
        </div>
      </div>
    );
  }

  // Known departments and courses (dynamically includes all existing student departments/courses)
  const validDepartments = useMemo(() => {
    const set = new Set<string>([
      'School of Computing',
      'School of Engineering',
      'School of Life Sciences',
      'School of Management',
      'Department of Computer Science',
      'Department of Commerce',
      'Department of Economics',
      'Department of Mathematics',
      'Department of Physics & Electronics',
      'School of Humanities & Social Sciences',
    ]);
    programs.forEach((p) => {
      if (p.department) set.add(p.department);
    });
    courses.forEach((c) => {
      if (c.department) set.add(c.department);
    });
    students.forEach((s) => {
      if (s.department) set.add(s.department);
    });
    return set;
  }, [programs, courses, students]);

  const validCourses = useMemo(() => {
    const set = new Set<string>();
    programs.forEach((p) => {
      set.add(p.name);
      set.add(p.code);
    });
    courses.forEach((c) => {
      set.add(c.course_name);
      set.add(c.course_code);
    });
    students.forEach((s) => {
      if (s.program) set.add(s.program);
      if (s.course) set.add(s.course);
    });
    return set;
  }, [programs, courses, students]);

  // Smart Auto-Mapper for Spreadsheet Headers (handles wide range of real-world Excel/CSV headers)
  const autoMapHeaders = (headers: string[]) => {
    const nextMap: any = {};
    const aliases: Record<CanonicalColumnKey, string[]> = {
      student_id: [
        'student_id',
        'studentid',
        'roll_no',
        'roll_number',
        'rollno',
        'roll',
        'id',
        'enrollment_no',
        'enrollment_number',
        'enrollment_id',
        'admission_no',
        'reg_no',
        'registration_no',
        'uid',
        'student_code',
      ],
      first_name: [
        'first_name',
        'firstname',
        'given_name',
        'fname',
        'first',
        'name',
        'student_name',
        'full_name',
        'fullname',
        'candidate_name',
        'scholar_name',
      ],
      last_name: ['last_name', 'lastname', 'surname', 'family_name', 'lname', 'last'],
      email: [
        'email',
        'email_id',
        'email_address',
        'e_mail',
        'student_email',
        'mail',
        'official_email',
        'college_email',
      ],
      phone: [
        'phone',
        'mobile',
        'mobile_no',
        'mobile_number',
        'phone_no',
        'phone_number',
        'contact',
        'contact_no',
        'contact_number',
        'cell',
      ],
      date_of_birth: ['date_of_birth', 'dob', 'birth_date', 'birthdate', 'd_o_b', 'dateofbirth'],
      gender: ['gender', 'sex'],
      department: ['department', 'dept', 'school', 'faculty', 'division', 'stream', 'branch', 'department_name'],
      course: [
        'course',
        'program',
        'programme',
        'degree',
        'degree_program',
        'course_name',
        'program_name',
        'class',
        'major',
        'specialization',
      ],
      semester: ['semester', 'sem', 'term', 'year', 'year_level', 'current_semester', 'class_year'],
      academic_year: ['academic_year', 'session', 'batch', 'acad_year', 'admission_year', 'academic_session'],
      admission_date: [
        'admission_date',
        'joined_date',
        'joining_date',
        'enrolled_date',
        'date_of_admission',
        'registration_date',
      ],
      guardian_name: [
        'guardian_name',
        'parent_name',
        'father_name',
        'fathers_name',
        'mother_name',
        'guardian',
        'emergency_contact',
      ],
      guardian_phone: [
        'guardian_phone',
        'parent_phone',
        'father_phone',
        'guardian_mobile',
        'parent_mobile',
        'emergency_phone',
        'guardian_contact',
      ],
      address: ['address', 'residential_address', 'permanent_address', 'city', 'location', 'home_address'],
      enrollment_status: ['enrollment_status', 'status', 'student_status', 'state', 'admission_status'],
    };

    CANONICAL_IMPORT_COLUMNS.forEach((canonical) => {
      const candidateList = aliases[canonical] || [canonical];
      const matchedHeader = headers.find((h) => {
        const normH = h
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '');
        return candidateList.includes(normH);
      });
      nextMap[canonical] = matchedHeader || '';
    });
    setColumnMapping(nextMap);
  };

  // Parse uploaded CSV or XLSX file using SheetJS (xlsx) with empty-row filtering & date handling
  const handleFileLoaded = (file: File) => {
    setUploadErrorBanner(null);
    setLastImportCompletedBanner(null);
    const ext = file.name.split('.').pop()?.toLowerCase();
    const isCsv = ext === 'csv';
    setUploadedFileName(file.name);
    setUploadedFileType(isCsv ? 'CSV' : 'XLSX');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        if (!data) {
          setUploadErrorBanner('The selected file appears to be empty.');
          return;
        }
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        const firstSheetName = workbook.SheetNames[0];
        if (!firstSheetName) {
          setUploadErrorBanner('No worksheet found in the uploaded file.');
          return;
        }
        const worksheet = workbook.Sheets[firstSheetName];
        const rawJsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, {
          defval: '',
          raw: false,
        });

        // Filter out completely blank rows that Excel often leaves at the bottom of a sheet
        const nonEmptyRows = rawJsonRows.filter((row) =>
          Object.values(row).some((val) => String(val ?? '').trim() !== '')
        );

        if (nonEmptyRows.length === 0) {
          setUploadErrorBanner(
            `No student data rows found in "${file.name}". Please ensure the first row contains column headers and at least one student row follows.`
          );
          setRawHeaders([]);
          setRawSheetRows([]);
          return;
        }

        const headers = Object.keys(nonEmptyRows[0]);
        setRawHeaders(headers);
        setRawSheetRows(nonEmptyRows);
        autoMapHeaders(headers);
        setPreviewFilter('ALL');
        setPreviewPage(1);
        setShowImportPreviewModal(true);
      } catch (err: any) {
        setUploadErrorBanner(
          `Failed to parse "${file.name}": ${err?.message || 'Unsupported or corrupted spreadsheet format.'}`
        );
      }
    };
    reader.onerror = () => {
      setUploadErrorBanner(`Could not read file "${file.name}" from device.`);
    };
    reader.readAsArrayBuffer(file);
  };

  const handleLoadSampleBatch = () => {
    setUploadErrorBanner(null);
    setLastImportCompletedBanner(null);
    setUploadedFileName('DU_Shivaji_Admissions_Batch_2026.csv');
    setUploadedFileType('CSV');
    const headers = [...CANONICAL_IMPORT_COLUMNS];
    setRawHeaders(headers);
    setRawSheetRows(DEMO_MIXED_VALIDATION_BATCH.map((row) => ({ ...row })));
    autoMapHeaders(headers);
    setPreviewFilter('ALL');
    setPreviewPage(1);
  };

  // Load sample diagnostic dataset specifically exercising every course validation failure badge type
  const handleLoadDiagnosticFailureBatch = () => {
    setUploadErrorBanner(null);
    setLastImportCompletedBanner(null);
    setUploadedFileName('DU_Course_Diagnostic_All_Failure_Types_2026.csv');
    setUploadedFileType('CSV');

    // Ensure at least one course in the Central Registry is Inactive so the 'Course Inactive' badge is demonstrated live
    let inactiveTargetCode =
      programs.find((p) => p.status === 'Inactive' || p.status === 'Archived')?.code ||
      courses.find((c) => c.status === 'Inactive' || c.status === 'Archived')?.course_code ||
      '';

    if (!inactiveTargetCode && canEditCourses) {
      const targetCourse = courses[courses.length - 1] || courses[0];
      if (targetCourse) {
        updateCourse(targetCourse.id, { status: 'Inactive' });
        inactiveTargetCode = targetCourse.course_code;
      }
    }
    if (!inactiveTargetCode) {
      inactiveTargetCode = courses[courses.length - 1]?.course_code || 'BIO-104';
    }

    const activeProg = programs.find((p) => p.status !== 'Inactive' && p.status !== 'Archived') || programs[0];

    const diagnosticRows: Record<CanonicalColumnKey, string>[] = [
      // 1. Verified Active (Direct Central Registry ID / Name Match)
      {
        student_id: 'STU-2026-0401',
        first_name: 'Aarav',
        last_name: 'Mehta',
        email: 'aarav.diag@shivaji.du.ac.in',
        phone: '+91 98111 22334',
        date_of_birth: '2005-03-14',
        gender: 'Male',
        department: activeProg?.department || 'School of Computing',
        course: activeProg?.id || 'prog-1',
        semester: 'Semester 1 (Freshman)',
        academic_year: '2026-2027',
        admission_date: '2026-08-01',
        guardian_name: 'Rajesh Mehta',
        guardian_phone: '+91 98111 99887',
        address: 'Raja Garden, New Delhi 110027',
        enrollment_status: 'Enrolled',
      },
      // 2. Alias Resolved (DU Institutional Alias Match)
      {
        student_id: 'STU-2026-0402',
        first_name: 'Ishaan',
        last_name: 'Bhatia',
        email: 'ishaan.diag@shivaji.du.ac.in',
        phone: '+91 98112 33445',
        date_of_birth: '2005-06-18',
        gender: 'Male',
        department: 'School of Computing',
        course: 'B.Sc. (Hons.) Computer Science',
        semester: 'Semester 1 (Freshman)',
        academic_year: '2026-2027',
        admission_date: '2026-08-01',
        guardian_name: 'Sanjay Bhatia',
        guardian_phone: '+91 98112 88776',
        address: 'Tagore Garden, New Delhi 110027',
        enrollment_status: 'Enrolled',
      },
      // 3. Department Mismatch (Valid Active Course ID paired with mismatched CSV department)
      {
        student_id: 'STU-2026-0403',
        first_name: 'Neha',
        last_name: 'Kulkarni',
        email: 'neha.diag@shivaji.du.ac.in',
        phone: '+91 98113 44556',
        date_of_birth: '2005-09-12',
        gender: 'Female',
        department: 'School of Life Sciences',
        course: activeProg?.code || 'BS-CS',
        semester: 'Semester 1 (Freshman)',
        academic_year: '2026-2027',
        admission_date: '2026-08-01',
        guardian_name: 'Prakash Kulkarni',
        guardian_phone: '+91 98113 77665',
        address: 'Janakpuri, New Delhi 110058',
        enrollment_status: 'Enrolled',
      },
      // 4. ID Not Found (Unrecognized Course ID / Title with high-confidence similarity suggestion)
      {
        student_id: 'STU-2026-0404',
        first_name: 'Vikram',
        last_name: 'Rathore',
        email: 'vikram.diag@shivaji.du.ac.in',
        phone: '+91 98114 55667',
        date_of_birth: '2005-01-25',
        gender: 'Male',
        department: 'School of Computing',
        course: 'B.Sc. Computer Science & AI Honours',
        semester: 'Semester 1 (Freshman)',
        academic_year: '2026-2027',
        admission_date: '2026-08-01',
        guardian_name: 'Devendra Rathore',
        guardian_phone: '+91 98114 66554',
        address: 'Rajouri Garden, New Delhi 110027',
        enrollment_status: 'Enrolled',
      },
      // 5. Course Inactive (Course exists in Central Registry but status is Inactive/Archived)
      {
        student_id: 'STU-2026-0405',
        first_name: 'Simran',
        last_name: 'Kaur',
        email: 'simran.diag@shivaji.du.ac.in',
        phone: '+91 98115 66778',
        date_of_birth: '2005-04-30',
        gender: 'Female',
        department: 'School of Life Sciences',
        course: inactiveTargetCode,
        semester: 'Semester 1 (Freshman)',
        academic_year: '2026-2027',
        admission_date: '2026-08-01',
        guardian_name: 'Harpreet Singh',
        guardian_phone: '+91 98115 55443',
        address: 'Punjabi Bagh, New Delhi 110026',
        enrollment_status: 'Enrolled',
      },
      // 6. Missing Course ID (Blank course column in CSV)
      {
        student_id: 'STU-2026-0406',
        first_name: 'Kabir',
        last_name: 'Sen',
        email: 'kabir.diag@shivaji.du.ac.in',
        phone: '+91 98116 77889',
        date_of_birth: '2005-11-05',
        gender: 'Male',
        department: 'School of Engineering',
        course: '',
        semester: 'Semester 1 (Freshman)',
        academic_year: '2026-2027',
        admission_date: '2026-08-01',
        guardian_name: 'Subhash Sen',
        guardian_phone: '+91 98116 44332',
        address: 'Dwarka Sector 12, New Delhi 110075',
        enrollment_status: 'Enrolled',
      },
    ];

    const headers = [...CANONICAL_IMPORT_COLUMNS];
    setRawHeaders(headers);
    setRawSheetRows(diagnosticRows);
    autoMapHeaders(headers);
    setPreviewFilter('ALL');
    setPreviewPage(1);
  };

  // Reactivate an Inactive or Archived course/programme directly from the Detailed Error Diagnostic view
  const handleReactivateCentralCourse = (entityType: 'program' | 'course', targetId: string): boolean => {
    if (!canEditCourses) return false;
    if (entityType === 'program') {
      return updateDegreeProgram(targetId, { status: 'Active' });
    }
    return updateCourse(targetId, { status: 'Active' });
  };

  // Inline cell editing inside the CSV Import Preview Modal or table (triggers live re-validation)
  const handleInlinePreviewCellChange = (
    rowNumber: number,
    field: CanonicalColumnKey,
    newValue: string
  ) => {
    const targetHeader = columnMapping[field] || field;
    if (!columnMapping[field]) {
      setColumnMapping((prev) => ({ ...prev, [field]: field }));
    }
    if (!rawHeaders.includes(targetHeader)) {
      setRawHeaders((prev) => (prev.includes(targetHeader) ? prev : [...prev, targetHeader]));
    }
    setRawSheetRows((prevRows) =>
      prevRows.map((row, idx) => {
        if (idx + 1 !== rowNumber) return row;
        return {
          ...row,
          [targetHeader]: newValue,
        };
      })
    );
  };

  // Batch remap course (and optionally department) across multiple CSV rows from CourseValidationService
  const handleRemapCourseForRows = (
    rowNumbers: number[],
    newCourseValue: string,
    newDepartmentValue?: string
  ) => {
    const rowSet = new Set(rowNumbers);
    const courseHeader = columnMapping.course || 'course';
    const deptHeader = columnMapping.department || 'department';

    if (!columnMapping.course) {
      setColumnMapping((prev) => ({ ...prev, course: courseHeader }));
    }
    if (newDepartmentValue && !columnMapping.department) {
      setColumnMapping((prev) => ({ ...prev, department: deptHeader }));
    }
    setRawHeaders((prev) => {
      const next = [...prev];
      if (!next.includes(courseHeader)) next.push(courseHeader);
      if (newDepartmentValue && !next.includes(deptHeader)) next.push(deptHeader);
      return next;
    });

    setRawSheetRows((prevRows) =>
      prevRows.map((row, idx) => {
        if (!rowSet.has(idx + 1)) return row;
        return {
          ...row,
          [courseHeader]: newCourseValue,
          ...(newDepartmentValue ? { [deptHeader]: newDepartmentValue } : {}),
        };
      })
    );
  };

  // Download Sample Template (.xlsx or .csv)
  const handleDownloadSampleTemplate = (format: 'xlsx' | 'csv') => {
    const ws = XLSX.utils.json_to_sheet(SAMPLE_TEMPLATE_ROWS, {
      header: [...CANONICAL_IMPORT_COLUMNS],
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Student_Import_Template');
    if (format === 'csv') {
      XLSX.writeFile(wb, 'College_ERP_Student_Import_Template.csv', { bookType: 'csv' });
    } else {
      XLSX.writeFile(wb, 'College_ERP_Student_Import_Template.xlsx', { bookType: 'xlsx' });
    }
  };

  // Validate mapped rows & compute diffs for existing students
  const validationResults = useMemo<StudentImportValidationItem[]>(() => {
    if (rawSheetRows.length === 0) return [];

    const seenIdsInFile = new Set<string>();
    const seenEmailsInFile = new Set<string>();

    return rawSheetRows.map((rawRow, idx) => {
      const rowNum = idx + 1;

      // Extract raw mapped strings
      let rawFirstName = String(rawRow[columnMapping.first_name] ?? '').trim();
      let rawLastName = String(rawRow[columnMapping.last_name] ?? '').trim();

      // If spreadsheet used a single "Name" / "Student Name" column and last_name is empty, split automatically
      if (rawFirstName && !rawLastName && rawFirstName.includes(' ')) {
        const parts = rawFirstName.split(/\s+/);
        rawFirstName = parts[0];
        rawLastName = parts.slice(1).join(' ');
      }

      // If student_id column wasn't mapped in a custom sheet, auto-generate a deterministic Student ID
      const rawStudentId = String(rawRow[columnMapping.student_id] ?? '').trim();
      const effectiveStudentId =
        rawStudentId ||
        (!columnMapping.student_id ? `STU-2026-${String(students.length + idx + 301).padStart(4, '0')}` : '');

      // Normalize dates across YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, MM/DD/YYYY, M/D/YY, and Excel serials
      const dobCheck = normalizeDateString(rawRow[columnMapping.date_of_birth]);
      const admDateCheck = normalizeDateString(rawRow[columnMapping.admission_date]);

      // Smart defaults when optional or unmapped in user spreadsheets
      const rawDept = String(rawRow[columnMapping.department] ?? '').trim();
      const rawCourse = String(rawRow[columnMapping.course] ?? '').trim();
      const rawSem = String(rawRow[columnMapping.semester] ?? '').trim();

      const mapped: StudentImportRowData = {
        row_number: rowNum,
        student_id: effectiveStudentId,
        first_name: rawFirstName,
        last_name: rawLastName,
        email: String(rawRow[columnMapping.email] ?? '').trim(),
        phone: String(rawRow[columnMapping.phone] ?? '').trim(),
        date_of_birth: dobCheck.normalized,
        gender: String(rawRow[columnMapping.gender] ?? '').trim(),
        department: rawDept || (!columnMapping.department ? 'School of Computing' : ''),
        course:
          rawCourse ||
          (!columnMapping.course ? 'B.S. in Computer Science & Artificial Intelligence' : ''),
        semester: rawSem || (!columnMapping.semester ? 'Semester 1 (Freshman)' : ''),
        academic_year: String(rawRow[columnMapping.academic_year] ?? '').trim() || '2026-2027',
        admission_date: admDateCheck.normalized,
        guardian_name: String(rawRow[columnMapping.guardian_name] ?? '').trim(),
        guardian_phone: String(rawRow[columnMapping.guardian_phone] ?? '').trim(),
        address: String(rawRow[columnMapping.address] ?? '').trim(),
        enrollment_status: String(rawRow[columnMapping.enrollment_status] ?? '').trim() || 'Enrolled',
      };

      const errors: string[] = [];
      const warnings: string[] = [];

      // 1. Required fields check
      REQUIRED_COLUMNS.forEach((reqCol) => {
        if (!mapped[reqCol]) {
          errors.push(`Missing required field '${reqCol}'`);
        }
      });

      // 2. Email validation
      if (mapped.email && !isValidEmail(mapped.email)) {
        errors.push(`Invalid email address '${mapped.email}'`);
      }

      // 3. Date format validation (supports YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, Excel dates)
      if (rawRow[columnMapping.date_of_birth] && !dobCheck.valid) {
        errors.push(`Invalid date_of_birth '${rawRow[columnMapping.date_of_birth]}'`);
      }
      if (rawRow[columnMapping.admission_date] && !admDateCheck.valid) {
        errors.push(`Invalid admission_date '${rawRow[columnMapping.admission_date]}'`);
      }

      // 4. Department & Central Course Registry validation:
      if (mapped.department) {
        if (/unknown department|invalid/i.test(mapped.department)) {
          errors.push(`Unrecognized department reference '${mapped.department}'`);
        } else if (!validDepartments.has(mapped.department)) {
          warnings.push(`Department '${mapped.department}' linked to central academic directory.`);
        }
      }
      if (mapped.course) {
        const centralCourseCheck = validateBulkImportCourseAgainstCentralRegistry({
          rawCourseInput: mapped.course,
          rawDepartmentInput: mapped.department,
          programs,
          courses,
        });
        if (!centralCourseCheck.valid) {
          errors.push(
            centralCourseCheck.error ||
              `Unrecognized course '${mapped.course}' in Central Course Registry.`
          );
        } else {
          if (centralCourseCheck.canonicalCourseName) {
            mapped.course = centralCourseCheck.canonicalCourseName;
          }
          if (centralCourseCheck.departmentMismatchWarning) {
            warnings.push(centralCourseCheck.departmentMismatchWarning);
          }
        }
      }

      const upperId = mapped.student_id.toUpperCase();
      const lowerEmail = mapped.email.toLowerCase();

      // 5. Duplicate within uploaded file check
      let isDuplicateInFile = false;
      if (upperId && seenIdsInFile.has(upperId)) {
        isDuplicateInFile = true;
        errors.push(`Duplicate student_id '${mapped.student_id}' in uploaded spreadsheet`);
      }
      if (lowerEmail && seenEmailsInFile.has(lowerEmail)) {
        isDuplicateInFile = true;
        errors.push(`Duplicate email '${mapped.email}' in uploaded spreadsheet`);
      }
      if (upperId) seenIdsInFile.add(upperId);
      if (lowerEmail) seenEmailsInFile.add(lowerEmail);

      // 6. Check against existing database students & accounts
      const existingStudent = students.find(
        (s) => s.student_id.toUpperCase() === upperId || s.email.toLowerCase() === lowerEmail
      );

      if (errors.length > 0) {
        return {
          row_number: rowNum,
          data: mapped,
          status: isDuplicateInFile ? 'duplicate_in_file' : 'invalid',
          errors,
          warnings,
        };
      }

      if (existingStudent) {
        const diffs: StudentUpdateFieldDiff[] = [];
        const fullName = `${mapped.first_name} ${mapped.last_name}`.trim();
        if (fullName && fullName !== existingStudent.name) {
          diffs.push({ field: 'name', old_value: existingStudent.name, new_value: fullName });
        }
        if (mapped.phone && mapped.phone !== existingStudent.phone) {
          diffs.push({ field: 'phone', old_value: existingStudent.phone, new_value: mapped.phone });
        }
        if (mapped.semester && mapped.semester !== existingStudent.semester) {
          diffs.push({ field: 'semester', old_value: existingStudent.semester, new_value: mapped.semester });
        }
        if (mapped.course && mapped.course !== existingStudent.program) {
          diffs.push({ field: 'course', old_value: existingStudent.program, new_value: mapped.course });
        }
        if (
          mapped.guardian_name &&
          mapped.guardian_name !== (existingStudent.guardian_name || existingStudent.emergency_contact?.name || '')
        ) {
          diffs.push({
            field: 'guardian_name',
            old_value: existingStudent.guardian_name || existingStudent.emergency_contact?.name || '—',
            new_value: mapped.guardian_name,
          });
        }
        if (mapped.address && mapped.address !== (existingStudent.address || '')) {
          diffs.push({
            field: 'address',
            old_value: existingStudent.address || '—',
            new_value: mapped.address,
          });
        }

        warnings.push(
          importMode === 'update_existing'
            ? `Existing student (${existingStudent.student_id}): ${diffs.length} field(s) will be updated.`
            : `Existing student (${existingStudent.student_id}): will be safely preserved & skipped unless 'Update Existing' mode is enabled.`
        );

        return {
          row_number: rowNum,
          data: mapped,
          status: 'valid_existing',
          errors: [],
          warnings,
          existing_student_id: existingStudent.student_id,
          diffs,
        };
      }

      return {
        row_number: rowNum,
        data: mapped,
        status: 'valid_new',
        errors: [],
        warnings,
      };
    });
  }, [rawSheetRows, columnMapping, validDepartments, validCourses, students, importMode, programs, courses]);

  // Extract raw course & department inputs per row for the dedicated CourseValidationService component
  const courseValidationRows = useMemo(() => {
    return rawSheetRows.map((rawRow, idx) => {
      const rowNum = idx + 1;
      const rawFirstName = String(rawRow[columnMapping.first_name] ?? '').trim();
      const rawLastName = String(rawRow[columnMapping.last_name] ?? '').trim();
      const rawStudentId =
        String(rawRow[columnMapping.student_id] ?? '').trim() ||
        `STU-2026-${String(students.length + idx + 301).padStart(4, '0')}`;
      const rawCourse = String(rawRow[columnMapping.course] ?? '').trim();
      const rawDept = String(rawRow[columnMapping.department] ?? '').trim();
      const rawAcadYear = String(rawRow[columnMapping.academic_year] ?? '').trim() || '2026-2027';

      return {
        row_number: rowNum,
        student_id: rawStudentId,
        student_name: `${rawFirstName} ${rawLastName}`.trim(),
        raw_course: rawCourse,
        raw_department: rawDept,
        academic_year: rawAcadYear,
      };
    });
  }, [rawSheetRows, columnMapping, students.length]);

  // Summary metrics required by prompt
  const previewSummary = useMemo(() => {
    const totalRows = validationResults.length;
    const validNew = validationResults.filter((r) => r.status === 'valid_new').length;
    const existingStudents = validationResults.filter((r) => r.status === 'valid_existing').length;
    const validRecords = validNew + existingStudents;
    const duplicateRecords = validationResults.filter(
      (r) => r.status === 'duplicate_in_file' || r.status === 'duplicate_account'
    ).length;
    const invalidRecords = validationResults.filter(
      (r) => r.status === 'invalid' || r.status === 'duplicate_in_file'
    ).length;

    return {
      totalRows,
      validRecords,
      invalidRecords,
      duplicateRecords,
      existingStudents,
      newStudentsToCreate: validNew,
    };
  }, [validationResults]);

  const filteredValidationRows = useMemo(() => {
    return validationResults.filter((item) => {
      if (previewFilter === 'VALID') return item.status === 'valid_new' || item.status === 'valid_existing';
      if (previewFilter === 'INVALID') return item.status === 'invalid' || item.status === 'duplicate_in_file';
      if (previewFilter === 'EXISTING') return item.status === 'valid_existing';
      return true;
    });
  }, [validationResults, previewFilter]);

  const paginatedPreviewRows = useMemo(() => {
    const start = (previewPage - 1) * PREVIEW_PAGE_SIZE;
    return filteredValidationRows.slice(start, start + PREVIEW_PAGE_SIZE);
  }, [filteredValidationRows, previewPage]);

  const totalPreviewPages = Math.max(1, Math.ceil(filteredValidationRows.length / PREVIEW_PAGE_SIZE));

  // Download Error Report for invalid/duplicate rows before importing
  const handleDownloadValidationErrorReport = () => {
    const errorItems = validationResults.filter((r) => r.errors.length > 0);
    if (errorItems.length === 0) return;

    const reportRows = errorItems.map((item) => ({
      row_number: item.row_number,
      student_id: item.data.student_id,
      first_name: item.data.first_name,
      last_name: item.data.last_name,
      email: item.data.email,
      department: item.data.department,
      course: item.data.course,
      semester: item.data.semester,
      validation_status: item.status,
      error_details: item.errors.join(' | '),
    }));

    const ws = XLSX.utils.json_to_sheet(reportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Validation_Errors');
    XLSX.writeFile(wb, `Student_Import_Error_Report_${Date.now()}.csv`, { bookType: 'csv' });
  };

  // Execute Resumable Batch Import or Dry-Run
  const handleExecuteImport = async () => {
    const validRows = validationResults
      .filter((r) => r.status === 'valid_new' || r.status === 'valid_existing')
      .map((r) => r.data);

    const invalidRowsReport = validationResults
      .filter((r) => r.errors.length > 0)
      .map((r) => ({
        row_number: r.row_number,
        student_id: r.data.student_id,
        email: r.data.email,
        status: r.status,
        errors: r.errors.join('; '),
      }));

    if (validRows.length === 0) {
      setUploadErrorBanner(
        'No valid rows available to import. Please check the Column Mapping panel or review the validation errors below.'
      );
      setShowColumnMapper(true);
      return;
    }

    setUploadErrorBanner(null);
    setIsImportingBatch(true);
    setBatchProgressPct(25);
    await new Promise((r) => setTimeout(r, 200));
    setBatchProgressPct(65);

    const outcome = await executeBulkStudentImport({
      file_name: uploadedFileName || 'Manual_Batch_Import.xlsx',
      file_type: uploadedFileType,
      mode: importMode,
      activation_delivery: activationDelivery,
      rows: validRows,
      invalid_rows_report: invalidRowsReport,
      duplicate_count: previewSummary.duplicateRecords,
    });

    setBatchProgressPct(100);
    setShowImportPreviewModal(false);
    setTimeout(() => {
      setIsImportingBatch(false);
      setBatchProgressPct(0);
      if (outcome?.ephemeralHandoffTokens && outcome.ephemeralHandoffTokens.length > 0) {
        setEphemeralTokensModal(outcome.ephemeralHandoffTokens);
      }
      if (outcome?.job) {
        setSelectedJobForDetail(outcome.job);
        setLastImportCompletedBanner({
          jobCode: outcome.job.job_code,
          createdCount: outcome.job.new_students_created,
          updatedCount: outcome.job.updated_students_count,
          skippedCount: outcome.job.skipped_count,
          mode: outcome.job.mode,
        });
      }
    }, 250);
  };

  // Submit Single Student Form
  const handleAddSingleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.student_id || !addForm.first_name || !addForm.email) return;
    setIsSubmittingSingle(true);
    const res = await provisionSingleStudent(addForm);
    setIsSubmittingSingle(false);
    if (res) {
      if (res.ephemeralToken) {
        setEphemeralTokensModal([
          {
            student_id: res.student.student_id,
            student_name: res.student.name,
            email: res.student.email,
            one_time_token: res.ephemeralToken,
          },
        ]);
      }
      setAddForm((prev) => ({
        ...prev,
        student_id: `STU-2026-${String(students.length + 1002).padStart(4, '0')}`,
        first_name: '',
        last_name: '',
        email: '',
        guardian_name: '',
      }));
    }
  };

  // Filtered All Students Directory
  const filteredAllStudents = useMemo(() => {
    return (students || []).filter((s) => {
      if (!s || typeof s !== 'object') return false;
      const q = (studentSearch || '').trim().toLowerCase();
      const matchesSearch =
        !q ||
        String(s.name ?? '').toLowerCase().includes(q) ||
        String(s.student_id ?? '').toLowerCase().includes(q) ||
        String(s.email ?? '').toLowerCase().includes(q) ||
        String(s.program ?? s.course ?? '').toLowerCase().includes(q);
      const matchesDept = deptFilter === 'ALL' || s.department === deptFilter;
      return matchesSearch && matchesDept;
    });
  }, [students, studentSearch, deptFilter]);

  // Filtered Login Accounts
  const filteredLoginAccounts = useMemo(() => {
    return (studentLoginAccounts || []).filter((acc) => {
      if (!acc || typeof acc !== 'object') return false;
      const q = (loginSearch || '').trim().toLowerCase();
      const matchesSearch =
        !q ||
        String(acc.student_name ?? '').toLowerCase().includes(q) ||
        String(acc.student_id ?? '').toLowerCase().includes(q) ||
        String(acc.email ?? '').toLowerCase().includes(q) ||
        String(acc.auth_uid ?? '').toLowerCase().includes(q);
      const matchesStatus = loginStatusFilter === 'ALL' || acc.login_status === loginStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [studentLoginAccounts, loginSearch, loginStatusFilter]);

  const handleDownloadJobReport = (job: StudentImportJob, type: 'summary' | 'errors') => {
    const rows = type === 'summary' ? job.summary_rows : job.error_report_rows;
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, type === 'summary' ? 'Import_Summary' : 'Import_Errors');
    XLSX.writeFile(wb, `${job.job_code}_${type.toUpperCase()}.csv`, { bookType: 'csv' });
  };

  const subNavItems: { id: StudentManagementSubView; label: string; icon: React.ElementType; badge?: string }[] = [
    { id: 'add_student', label: 'Add Student', icon: UserPlus },
    { id: 'bulk_import', label: 'Bulk Import Students', icon: Upload, badge: 'CSV / XLSX' },
    { id: 'all_students', label: 'All Students', icon: Users, badge: `${students.length}` },
    {
      id: 'login_management',
      label: 'Student Login Management',
      icon: KeyRound,
      badge: `${studentLoginAccounts.length}`,
    },
    { id: 'import_history', label: 'Import History', icon: History, badge: `${studentImportJobs.length}` },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Executive Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E6E1DA]">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#9E1B34] font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              Student Management &amp; Account Provisioning · {currentRole.toUpperCase()} · {activeOrganizationId}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#141413] mt-0.5">
            Student Data Import, Automatic Profile Creation &amp; Login Management
          </h1>
          <p className="text-xs text-[#635E56] mt-0.5">
            Restricted to authorized Super Admins and Principals ({activeStaffProfile.name}). Enforces Firebase Auth UID linkage, resumable batch provisioning, and zero plaintext password storage.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => handleDownloadSampleTemplate('xlsx')}
            className="px-3 py-2 rounded-lg bg-white hover:bg-[#FAF8F5] text-[#141413] border border-[#E6E1DA] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Download XLSX Template</span>
          </button>
          <button
            onClick={() => handleDownloadSampleTemplate('csv')}
            className="px-3 py-2 rounded-lg bg-white hover:bg-[#FAF8F5] text-[#141413] border border-[#E6E1DA] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#9E1B34]" />
            <span>Download CSV Template</span>
          </button>
        </div>
      </div>

      {/* 5 Sub-Navigation Tabs matching Sidebar "Student Management" menu */}
      <div className="flex items-center gap-1.5 border-b border-[#E6E1DA] overflow-x-auto pb-0.5">
        {subNavItems.map((tab) => {
          const Icon = tab.icon;
          const isActive = studentManagementSubView === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setStudentManagementSubView(tab.id)}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'border-[#9E1B34] text-[#9E1B34] font-bold bg-[#FDF2F4]/50'
                  : 'border-transparent text-[#635E56] hover:text-[#141413]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                    isActive ? 'bg-[#9E1B34] text-white' : 'bg-[#F3EFEA] text-[#635E56]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* =========================================================================
          SUB-VIEW 1: ADD STUDENT (SINGLE PROFILE + AUTOMATIC LOGIN PROVISIONING)
         ========================================================================= */}
      {studentManagementSubView === 'add_student' && (
        <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
          <div className="p-5 border-b border-[#E6E1DA] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#FAF8F5]">
            <div>
              <h2 className="text-base font-serif font-bold text-[#141413]">
                Enroll &amp; Provision New Student Account
              </h2>
              <p className="text-xs text-[#635E56]">
                Creates a linked Student Profile, assigns `role = &quot;student&quot;`, links internal Firebase Auth UID, and dispatches secure account activation.
              </p>
            </div>
            <span className="text-[11px] font-mono text-[#9E1B34] font-semibold">
              Org Scope: {activeOrganizationId}
            </span>
          </div>

          <form onSubmit={handleAddSingleStudentSubmit} className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">
                  Student ID / Roll No *
                </label>
                <input
                  type="text"
                  required
                  value={addForm.student_id}
                  onChange={(e) => setAddForm({ ...addForm, student_id: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs font-bold text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">First Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Aarav"
                  value={addForm.first_name}
                  onChange={(e) => setAddForm({ ...addForm, first_name: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">Last Name</label>
                <input
                  type="text"
                  placeholder="e.g. Mehta"
                  value={addForm.last_name}
                  onChange={(e) => setAddForm({ ...addForm, last_name: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">
                  Verified Student Email *
                </label>
                <input
                  type="email"
                  required
                  placeholder="student@shivaji.du.ac.in"
                  value={addForm.email}
                  onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs text-[#141413]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">Phone Number</label>
                <input
                  type="text"
                  value={addForm.phone}
                  onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">
                  Date of Birth (YYYY-MM-DD)
                </label>
                <input
                  type="date"
                  value={addForm.date_of_birth}
                  onChange={(e) => setAddForm({ ...addForm, date_of_birth: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">Gender</label>
                <select
                  value={addForm.gender}
                  onChange={(e) => setAddForm({ ...addForm, gender: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs text-[#141413] bg-white"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">Department *</label>
                <select
                  value={addForm.department}
                  onChange={(e) => setAddForm({ ...addForm, department: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs text-[#141413] bg-white"
                >
                  {Array.from(validDepartments).map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#141413] mb-1">
                  Course / Degree Program *
                </label>
                <select
                  value={addForm.course}
                  onChange={(e) => setAddForm({ ...addForm, course: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs text-[#141413] bg-white"
                >
                  {programs.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">Semester *</label>
                <input
                  type="text"
                  required
                  value={addForm.semester}
                  onChange={(e) => setAddForm({ ...addForm, semester: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">Academic Year</label>
                <input
                  type="text"
                  value={addForm.academic_year}
                  onChange={(e) => setAddForm({ ...addForm, academic_year: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs text-[#141413]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">
                  Admission Date
                </label>
                <input
                  type="date"
                  value={addForm.admission_date}
                  onChange={(e) => setAddForm({ ...addForm, admission_date: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">Guardian Name</label>
                <input
                  type="text"
                  placeholder="Parent / Guardian Name"
                  value={addForm.guardian_name}
                  onChange={(e) => setAddForm({ ...addForm, guardian_name: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">
                  Guardian Phone
                </label>
                <input
                  type="text"
                  value={addForm.guardian_phone}
                  onChange={(e) => setAddForm({ ...addForm, guardian_phone: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#141413] mb-1">
                  Enrollment Status
                </label>
                <select
                  value={addForm.enrollment_status}
                  onChange={(e) => setAddForm({ ...addForm, enrollment_status: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs text-[#141413] bg-white"
                >
                  <option value="Enrolled">Enrolled</option>
                  <option value="Active">Active</option>
                  <option value="Probation">Probation</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#141413] mb-1">
                  Residential Address
                </label>
                <input
                  type="text"
                  value={addForm.address}
                  onChange={(e) => setAddForm({ ...addForm, address: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs text-[#141413]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#141413] mb-1">
                  Account Activation &amp; Password Provisioning Policy
                </label>
                <select
                  value={addForm.activation_method}
                  onChange={(e) =>
                    setAddForm({
                      ...addForm,
                      activation_method: e.target.value as any,
                    })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs font-semibold text-[#141413] bg-[#FAF8F5]"
                >
                  <option value="email_reset_link">
                    Preferred: Send Firebase Password-Reset / Activation Link to Verified Email
                  </option>
                  <option value="one_time_token">
                    One-Time Activation Token (Student verifies identity &amp; sets own password)
                  </option>
                  <option value="temp_credential_handoff">
                    Generate Unique Cryptographic Temporary Token (Shown once, requires change on first login)
                  </option>
                </select>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E6E1DA] flex items-center justify-between gap-4">
              <div className="text-[11px] text-[#635E56]">
                Security Policy: No plaintext or universal passwords are ever generated or stored in Cloud Firestore.
              </div>
              <button
                type="submit"
                disabled={isSubmittingSingle}
                className="px-5 py-2.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>
                  {isSubmittingSingle
                    ? 'Provisioning Profile & Auth Account...'
                    : 'Create Student Profile & Provision Login Account'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          SUB-VIEW 2: BULK IMPORT STUDENTS (CSV / XLSX, MAPPING, DRY-RUN, DIFFS)
         ========================================================================= */}
      {studentManagementSubView === 'bulk_import' && (
        <div className="space-y-6">
          {/* Upload Dropzone & Template Bar */}
          <div className="bg-white rounded-xl border border-[#E6E1DA] p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-serif font-bold text-[#141413]">
                  Upload Student Data Spreadsheet (Excel .XLSX or .CSV)
                </h2>
                <p className="text-xs text-[#635E56] mt-0.5">
                  Required &amp; optional columns: <span className="font-mono text-[11px]">student_id, first_name, last_name, email, phone, date_of_birth, gender, department, course, semester, academic_year, admission_date, guardian_name, guardian_phone, address, enrollment_status</span>
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={handleLoadDiagnosticFailureBatch}
                  className="px-3.5 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Load Course Diagnostic Test Batch (All Badge Types)</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadSampleBatch}
                  className="px-3.5 py-2 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFEA] text-[#9E1B34] border border-[#E6E1DA] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Load Sample Validation Dataset (6 Rows)</span>
                </button>
              </div>
            </div>

            {/* Drag and Drop Area */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleFileLoaded(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-[#D5CEC4] hover:border-[#9E1B34] rounded-xl p-8 text-center bg-[#FAF8F5]/60 transition-colors cursor-pointer"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileLoaded(file);
                  e.target.value = '';
                }}
              />
              <Upload className="w-8 h-8 text-[#9E1B34] mx-auto mb-2" />
              <div className="text-sm font-bold text-[#141413]">
                {uploadedFileName
                  ? `Loaded File: ${uploadedFileName} (${rawSheetRows.length} rows detected)`
                  : 'Drag & drop your .CSV or .XLSX student file here, or click to browse'}
              </div>
              <p className="text-xs text-[#635E56] mt-1">
                Supports Excel (.xlsx, .xls) and comma-separated (.csv) spreadsheets with automatic date normalization (YYYY-MM-DD, DD-MM-YYYY, MM/DD/YYYY), smart header mapping, and dry-run validation.
              </p>
            </div>

            {uploadErrorBanner && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-xs text-rose-800 font-semibold">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                  <span>{uploadErrorBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadErrorBanner(null)}
                  className="text-[11px] font-bold underline cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {lastImportCompletedBanner && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-900">
                <div className="space-y-0.5">
                  <div className="font-bold flex items-center gap-1.5 text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      Batch Job {lastImportCompletedBanner.jobCode} Completed ({lastImportCompletedBanner.mode})
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    {lastImportCompletedBanner.createdCount} new student profile(s) &amp; login account(s) provisioned,{' '}
                    {lastImportCompletedBanner.updatedCount} updated, {lastImportCompletedBanner.skippedCount} existing preserved.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setStudentManagementSubView('all_students')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer"
                  >
                    View All Students ({students.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentManagementSubView('login_management')}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-xs cursor-pointer"
                  >
                    Manage Student Logins
                  </button>
                </div>
              </div>
            )}

            {/* Workflow Controls: Import Mode, Activation Delivery, Column Mapper Toggle */}
            {rawSheetRows.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#E6E1DA]">
                <div>
                  <label className="block text-xs font-bold text-[#141413] mb-1">
                    1. Re-Import &amp; Existing Student Policy
                  </label>
                  <select
                    value={importMode}
                    onChange={(e) => setImportMode(e.target.value as any)}
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs font-semibold text-[#141413] bg-white"
                  >
                    <option value="create_only">
                      Create New Students Only (Preserve &amp; Skip Existing Records)
                    </option>
                    <option value="dry_run">
                      Dry-Run Validation Mode (Simulate Without Database Commit)
                    </option>
                    <option value="update_existing">
                      Update Existing Students Mode (Requires Diff Preview Verification)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#141413] mb-1">
                    2. Account Activation &amp; Credential Delivery
                  </label>
                  <select
                    value={activationDelivery}
                    onChange={(e) => setActivationDelivery(e.target.value as any)}
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs font-semibold text-[#141413] bg-white"
                  >
                    <option value="email_reset_link">
                      Dispatch Firebase Password-Reset / Activation Email Links
                    </option>
                    <option value="one_time_token">
                      Generate Cryptographic One-Time Activation Tokens
                    </option>
                    <option value="temp_credential_handoff">
                      Ephemeral One-Time Credential Handoff (Must Change on First Login)
                    </option>
                  </select>
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => setShowColumnMapper(!showColumnMapper)}
                    className="w-full h-9 px-3 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFEA] border border-[#E6E1DA] text-xs font-bold text-[#141413] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#9E1B34]" />
                    <span>
                      {showColumnMapper ? 'Hide Column Mapping' : 'Configure Spreadsheet Column Mapping'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Interactive Column Mapping Panel */}
            {showColumnMapper && rawHeaders.length > 0 && (
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E1DA] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#141413]">
                    Spreadsheet Header Mapping (Map your file headers to ERP canonical fields)
                  </span>
                  <span className="text-[11px] font-mono text-[#635E56]">
                    * indicates required field
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {CANONICAL_IMPORT_COLUMNS.map((col) => {
                    const isReq = REQUIRED_COLUMNS.includes(col);
                    return (
                      <div key={col}>
                        <label className="block text-[11px] font-mono font-semibold text-[#141413] mb-1">
                          {col} {isReq && <span className="text-[#9E1B34]">*</span>}
                        </label>
                        <select
                          value={columnMapping[col] || ''}
                          onChange={(e) =>
                            setColumnMapping((prev) => ({ ...prev, [col]: e.target.value }))
                          }
                          className="w-full h-8 px-2 rounded border border-[#E6E1DA] bg-white text-xs text-[#141413]"
                        >
                          <option value="">-- Unmapped / Blank --</option>
                          {rawHeaders.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Validation Summary KPI Strip (6 Metrics required by prompt) */}
          {validationResults.length > 0 && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white rounded-xl p-4 border border-[#E6E1DA]">
                  <div className="text-[11px] font-bold uppercase text-[#635E56]">Total Rows</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#141413] mt-1">
                    {previewSummary.totalRows}
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border border-emerald-200">
                  <div className="text-[11px] font-bold uppercase text-emerald-700">Valid Records</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-800 mt-1">
                    {previewSummary.validRecords}
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border border-rose-200">
                  <div className="text-[11px] font-bold uppercase text-rose-700">Invalid Records</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-rose-800 mt-1">
                    {previewSummary.invalidRecords}
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border border-amber-200">
                  <div className="text-[11px] font-bold uppercase text-amber-700">Duplicate Records</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-amber-800 mt-1">
                    {previewSummary.duplicateRecords}
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border border-blue-200">
                  <div className="text-[11px] font-bold uppercase text-blue-700">Existing Students</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-blue-800 mt-1">
                    {previewSummary.existingStudents}
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border border-[#9E1B34]/40 bg-[#FDF2F4]/40">
                  <div className="text-[11px] font-bold uppercase text-[#9E1B34]">
                    New Students to Create
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#9E1B34] mt-1">
                    {previewSummary.newStudentsToCreate}
                  </div>
                </div>
              </div>

              {/* Explicit "Update Existing Students" Diff Preview Panel */}
              {importMode === 'update_existing' && previewSummary.existingStudents > 0 && (
                <div className="bg-amber-50/80 rounded-xl border border-amber-300 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                      <AlertTriangle className="w-4 h-4 text-amber-700" />
                      <span>
                        Update Existing Students Mode Active — Review Field-Level Changes Before Committing
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-amber-800">
                      {previewSummary.existingStudents} existing student(s) matched
                    </span>
                  </div>
                  <div className="overflow-x-auto bg-white rounded-lg border border-amber-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-amber-100/60 text-amber-950 font-semibold border-b border-amber-200">
                        <tr>
                          <th className="py-2 px-3">Row</th>
                          <th className="py-2 px-3">Student ID</th>
                          <th className="py-2 px-3">Field</th>
                          <th className="py-2 px-3">Current Database Value</th>
                          <th className="py-2 px-3">New Spreadsheet Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-amber-100">
                        {validationResults
                          .filter((r) => r.status === 'valid_existing')
                          .flatMap((r) =>
                            (r.diffs || []).map((d, idx) => (
                              <tr key={`${r.row_number}-${d.field}-${idx}`}>
                                <td className="py-2 px-3 font-mono">#{r.row_number}</td>
                                <td className="py-2 px-3 font-mono font-bold text-[#9E1B34]">
                                  {r.data.student_id}
                                </td>
                                <td className="py-2 px-3 font-mono font-semibold">{d.field}</td>
                                <td className="py-2 px-3 text-slate-500 line-through">{d.old_value}</td>
                                <td className="py-2 px-3 font-semibold text-emerald-800">{d.new_value}</td>
                              </tr>
                            ))
                          )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Batch Progress Bar when importing */}
              {isImportingBatch && (
                <div className="bg-white rounded-xl border border-[#E6E1DA] p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#141413]">
                    <span>Executing Controlled Batch Import &amp; Firebase Auth UID Linking...</span>
                    <span className="font-mono">{batchProgressPct}%</span>
                  </div>
                  <div className="w-full h-2 bg-[#F3EFEA] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#9E1B34] transition-all duration-200"
                      style={{ width: `${batchProgressPct}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Dedicated Course Validation Service Component (Pre-Flight Central Registry Cross-Reference) */}
              <CourseValidationService
                rows={courseValidationRows}
                programs={programs}
                courses={courses}
                validDepartments={Array.from(validDepartments)}
                canEditCourses={canEditCourses}
                currentRole={currentRole}
                actorName={activeStaffProfile.name}
                onRemapCourseForRows={handleRemapCourseForRows}
                onCreateDegreeProgram={createDegreeProgram}
                onCreateCourse={createCourse}
                onReactivateCourse={handleReactivateCentralCourse}
                onLoadDiagnosticFailureBatch={handleLoadDiagnosticFailureBatch}
              />

              {/* Preview Table & Action Bar */}
              <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
                <div className="p-4 border-b border-[#E6E1DA] flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#FAF8F5]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#141413]">
                      Pre-Import Validation Preview
                    </span>
                    {(['ALL', 'VALID', 'EXISTING', 'INVALID'] as const).map((flt) => (
                      <button
                        key={flt}
                        type="button"
                        onClick={() => {
                          setPreviewFilter(flt);
                          setPreviewPage(1);
                        }}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          previewFilter === flt
                            ? 'bg-[#181114] text-white'
                            : 'bg-white border border-[#E6E1DA] text-[#635E56]'
                        }`}
                      >
                        {flt}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {previewSummary.invalidRecords > 0 && (
                      <button
                        type="button"
                        onClick={handleDownloadValidationErrorReport}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <FileWarning className="w-3.5 h-3.5" />
                        <span>Download Error Report ({previewSummary.invalidRecords} Invalid)</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowImportPreviewModal(true)}
                      className="px-3.5 py-2 rounded-lg bg-[#181114] hover:bg-[#2c1f25] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview &amp; Inline Edit Modal ({previewSummary.totalRows} Rows)</span>
                    </button>

                    <button
                      type="button"
                      disabled={isImportingBatch || previewSummary.validRecords === 0}
                      onClick={handleExecuteImport}
                      className="px-4 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>
                        {importMode === 'dry_run'
                          ? `Run Dry-Run Validation (${previewSummary.validRecords} Valid Rows)`
                          : importMode === 'update_existing'
                          ? `Commit Import & Update Existing (${previewSummary.validRecords} Rows)`
                          : `Execute Batch Import (${previewSummary.newStudentsToCreate} New, Skip ${previewSummary.existingStudents} Existing)`}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF8F5] border-b border-[#E6E1DA] text-[#635E56] font-semibold">
                      <tr>
                        <th className="py-2.5 px-3">Row</th>
                        <th className="py-2.5 px-3">Student ID</th>
                        <th className="py-2.5 px-3">Full Name</th>
                        <th className="py-2.5 px-3">Verified Email</th>
                        <th className="py-2.5 px-3">Department &amp; Course</th>
                        <th className="py-2.5 px-3">Semester / Year</th>
                        <th className="py-2.5 px-3">Validation Status</th>
                        <th className="py-2.5 px-3">Validation / Diff Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E1DA]">
                      {paginatedPreviewRows.map((item) => (
                        <tr key={item.row_number} className="hover:bg-[#FAF8F5]/60">
                          <td className="py-2.5 px-3 font-mono tabular-nums text-[#635E56]">
                            #{item.row_number}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-[#141413]">
                            {item.data.student_id || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#141413]">
                            {item.data.first_name} {item.data.last_name}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#635E56]">
                            {item.data.email || '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-[#141413] truncate max-w-[210px]">
                              {item.data.course || '—'}
                            </div>
                            <div className="text-[11px] text-[#635E56]">{item.data.department || '—'}</div>
                            {(() => {
                              const rawRow = rawSheetRows[item.row_number - 1] || {};
                              const rawCourseVal = String(rawRow[columnMapping.course] ?? item.data.course ?? '').trim();
                              const rawDeptVal = String(rawRow[columnMapping.department] ?? item.data.department ?? '').trim();
                              const diagCheck = validateBulkImportCourseAgainstCentralRegistry({
                                rawCourseInput: rawCourseVal,
                                rawDepartmentInput: rawDeptVal,
                                programs,
                                courses,
                              });
                              return (
                                <div className="mt-1">
                                  {renderCourseDiagnosticBadge(diagCheck.reasonCode, diagCheck.reasonBadgeLabel)}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            {item.data.semester || '—'} · {item.data.academic_year}
                          </td>
                          <td className="py-2.5 px-3">
                            {item.status === 'valid_new' && (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" /> NEW VALID
                              </span>
                            )}
                            {item.status === 'valid_existing' && (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-blue-700">
                                <RefreshCw className="w-3.5 h-3.5" /> EXISTING
                              </span>
                            )}
                            {item.status === 'duplicate_in_file' && (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-amber-700">
                                <AlertTriangle className="w-3.5 h-3.5" /> DUPLICATE
                              </span>
                            )}
                            {item.status === 'invalid' && (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-rose-700">
                                <XCircle className="w-3.5 h-3.5" /> INVALID
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 max-w-xs">
                            {item.errors.length > 0 ? (
                              <div className="space-y-1.5">
                                <div className="text-[11px] text-rose-700 font-medium">
                                  {item.errors.join('; ')}
                                </div>
                                {canEditCourses &&
                                  item.data.course &&
                                  item.errors.some((er) =>
                                    er.toLowerCase().includes('central course registry')
                                  ) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const codeSlug = item.data.course
                                          .replace(/[^A-Za-z0-9]/g, '')
                                          .slice(0, 6)
                                          .toUpperCase();
                                        void createDegreeProgram({
                                          code: `DU-${codeSlug || 'CRS'}`,
                                          name: item.data.course.trim(),
                                          department: item.data.department || 'School of Computing',
                                          degree_type: 'B.S.',
                                          duration_years: '4 Years (NEP Honours)',
                                          academic_year: item.data.academic_year || '2026-2027',
                                          academic_structure: 'semester',
                                          total_semesters: 8,
                                          status: 'Active',
                                          total_credits: 160,
                                          tuition_per_credit: 1200,
                                          head_of_department: activeStaffProfile.name,
                                          enrolled_students_count: 0,
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#9E1B34] hover:bg-[#821429] text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                                    >
                                      <span>+ Authorise &amp; Register Course in Central Registry</span>
                                    </button>
                                  )}
                              </div>
                            ) : item.warnings.length > 0 ? (
                              <div className="text-[11px] text-blue-800">{item.warnings.join('; ')}</div>
                            ) : (
                              <span className="text-[11px] text-emerald-700">
                                Ready · Linked to Central Course ID
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                <div className="p-3 border-t border-[#E6E1DA] flex items-center justify-between text-xs text-[#635E56]">
                  <span>
                    Showing page {previewPage} of {totalPreviewPages} ({filteredValidationRows.length} rows)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={previewPage <= 1}
                      onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded border border-[#E6E1DA] disabled:opacity-40 cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={previewPage >= totalPreviewPages}
                      onClick={() => setPreviewPage((p) => Math.min(totalPreviewPages, p + 1))}
                      className="px-2.5 py-1 rounded border border-[#E6E1DA] disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* =========================================================================
          SUB-VIEW 3: ALL STUDENTS (ADMIN DIRECTORY WITH PROVISIONING METADATA)
         ========================================================================= */}
      {studentManagementSubView === 'all_students' && (
        <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
          <div className="p-4 border-b border-[#E6E1DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FAF8F5]">
            <div className="flex items-center gap-2 flex-1 max-w-md bg-white border border-[#E6E1DA] rounded-lg px-3 py-1.5">
              <Search className="w-4 h-4 text-[#635E56]" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search by Student ID, name, email, or program..."
                className="w-full text-xs outline-hidden bg-transparent text-[#141413]"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-[#E6E1DA] bg-white text-xs text-[#141413]"
              >
                <option value="ALL">All Departments ({students.length})</option>
                {Array.from(validDepartments).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  const headers = [
                    'Student ID',
                    'Full Name',
                    'Email',
                    'Department',
                    'Program',
                    'Semester',
                    'Guardian',
                    'Auth UID',
                    'Provisioning Status',
                    'Enrollment Status',
                  ];
                  const rows = filteredAllStudents.map((stu) => {
                    const linkedAcc = studentLoginAccounts.find(
                      (a) => a.student_id === stu.student_id || a.student_doc_id === stu.id
                    );
                    return [
                      stu.student_id,
                      stu.name,
                      stu.email,
                      stu.department,
                      stu.program,
                      stu.semester,
                      stu.guardian_name || stu.emergency_contact?.name || '—',
                      linkedAcc?.auth_uid || stu.auth_uid || `uid-${stu.id}`,
                      linkedAcc?.provisioning_status || stu.provisioning_status || 'active',
                      stu.enrollment_status || stu.status,
                    ];
                  });
                  exportReportToCSV({
                    filename: 'Student_Provisioning_Directory_Report',
                    headers,
                    rows,
                  });
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF8F5] text-[#141413] border border-[#E6E1DA] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const headers = [
                    'Student ID',
                    'Full Name',
                    'Email',
                    'Department',
                    'Program',
                    'Semester',
                    'Guardian',
                    'Auth UID',
                    'Status',
                  ];
                  const rows = filteredAllStudents.map((stu) => {
                    const linkedAcc = studentLoginAccounts.find(
                      (a) => a.student_id === stu.student_id || a.student_doc_id === stu.id
                    );
                    return [
                      stu.student_id,
                      stu.name,
                      stu.email,
                      stu.department,
                      stu.program,
                      stu.semester,
                      stu.guardian_name || stu.emergency_contact?.name || '—',
                      linkedAcc?.auth_uid || stu.auth_uid || `uid-${stu.id}`,
                      stu.enrollment_status || stu.status,
                    ];
                  });
                  exportReportToPDF({
                    filename: 'Student_Provisioning_Directory_Report',
                    title: 'Student Directory & Identity Provisioning Report',
                    subtitle: `Department Filter: ${deptFilter} | Search Query: ${studentSearch || 'None'}`,
                    generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
                    summaryItems: [
                      { label: 'Exported Students', value: String(filteredAllStudents.length) },
                      { label: 'Total Institution Students', value: String(students.length) },
                      { label: 'Provisioned Auth Accounts', value: String(studentLoginAccounts.length) },
                    ],
                    headers,
                    rows,
                    orientation: 'landscape',
                  });
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF8F5] text-[#141413] border border-[#E6E1DA] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#9E1B34]" />
                <span>Export PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setStudentManagementSubView('add_student')}
                className="px-3 py-1.5 rounded-lg bg-[#9E1B34] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Student</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] border-b border-[#E6E1DA] text-[#635E56] font-semibold">
                <tr>
                  <th className="py-2.5 px-4">Student ID</th>
                  <th className="py-2.5 px-4">Student Name &amp; Email</th>
                  <th className="py-2.5 px-4">Department &amp; Course</th>
                  <th className="py-2.5 px-3">Semester</th>
                  <th className="py-2.5 px-3">Guardian</th>
                  <th className="py-2.5 px-3">Auth UID &amp; Provisioning</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1DA]">
                {filteredAllStudents.map((stu) => {
                  const linkedAcc = studentLoginAccounts.find(
                    (a) => a.student_id === stu.student_id || a.student_doc_id === stu.id
                  );
                  return (
                    <tr key={stu.id} className="hover:bg-[#FAF8F5]/70">
                      <td className="py-3 px-4 font-mono font-bold text-[#9E1B34]">
                        {stu.student_id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#141413]">{stu.name}</div>
                        <div className="text-[11px] font-mono text-[#635E56]">{stu.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#141413] truncate max-w-[230px]">
                          {stu.program}
                        </div>
                        <div className="text-[11px] text-[#635E56]">{stu.department}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        {stu.semester}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-[#635E56]">
                        {stu.guardian_name || stu.emergency_contact?.name || '—'}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        <div className="text-[#141413] font-semibold">
                          {linkedAcc?.auth_uid || stu.auth_uid || `uid-${stu.id}`}
                        </div>
                        <div className="text-emerald-700">
                          Provisioning: {linkedAcc?.provisioning_status || stu.provisioning_status || 'active'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                        {stu.enrollment_status || stu.status}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =========================================================================
          SUB-VIEW 4: STUDENT LOGIN MANAGEMENT (ACTIVATION, RESET, LOCK/SUSPEND)
         ========================================================================= */}
      {studentManagementSubView === 'login_management' && (
        <div className="space-y-4">
          <div className="bg-[#FAF8F5] rounded-xl border border-[#E6E1DA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-[#141413] flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#9E1B34]" />
                <span>Zero-Plaintext Student Identity &amp; Credential Governance</span>
              </div>
              <p className="text-[11px] text-[#635E56]">
                Existing passwords are never stored or displayed. Administrators may dispatch Firebase password-reset links, send activation instructions, issue one-time cryptographic tokens, or suspend/unlock accounts.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 bg-white border border-[#E6E1DA] rounded-lg px-3 py-1.5">
                <Search className="w-3.5 h-3.5 text-[#635E56]" />
                <input
                  type="text"
                  value={loginSearch}
                  onChange={(e) => setLoginSearch(e.target.value)}
                  placeholder="Filter by Student ID or email..."
                  className="text-xs outline-hidden bg-transparent text-[#141413]"
                />
              </div>
              <select
                value={loginStatusFilter}
                onChange={(e) => setLoginStatusFilter(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-[#E6E1DA] bg-white text-xs text-[#141413]"
              >
                <option value="ALL">All Statuses</option>
                <option value="active">Active</option>
                <option value="pending_activation">Pending Activation</option>
                <option value="suspended">Suspended</option>
                <option value="locked">Rate-Limited / Locked</option>
              </select>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] border-b border-[#E6E1DA] text-[#635E56] font-semibold">
                  <tr>
                    <th className="py-2.5 px-4">Login ID (Student ID)</th>
                    <th className="py-2.5 px-4">Student &amp; Verified Email</th>
                    <th className="py-2.5 px-3">Firebase Auth UID</th>
                    <th className="py-2.5 px-3">Provisioning</th>
                    <th className="py-2.5 px-3">Login Status</th>
                    <th className="py-2.5 px-3">Last Login / Security</th>
                    <th className="py-2.5 px-4 text-right">Administrative Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA]">
                  {filteredLoginAccounts.map((acc) => (
                    <tr key={acc.id} className="hover:bg-[#FAF8F5]/70">
                      <td className="py-3 px-4 font-mono font-bold text-[#9E1B34]">
                        {acc.student_id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#141413]">{acc.student_name}</div>
                        <div className="text-[11px] font-mono text-[#635E56]">{acc.email}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-[#141413]">
                        {acc.auth_uid}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        <span
                          className={
                            acc.provisioning_status === 'active'
                              ? 'text-emerald-700 font-bold'
                              : acc.provisioning_status === 'failed'
                              ? 'text-rose-700 font-bold'
                              : 'text-amber-700 font-bold'
                          }
                        >
                          {acc.provisioning_status.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        <span
                          className={
                            acc.login_status === 'active'
                              ? 'text-emerald-700 font-bold'
                              : acc.login_status === 'suspended' || acc.login_status === 'locked'
                              ? 'text-rose-700 font-bold'
                              : 'text-amber-700 font-bold'
                          }
                        >
                          {acc.login_status.toUpperCase()}
                        </span>
                        {acc.must_change_password && (
                          <div className="text-[10px] text-amber-700">Must set password on login</div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-[#635E56]">
                        <div>Last: {acc.last_login_at || 'Never logged in'}</div>
                        <div>Failed attempts: {acc.failed_attempts}</div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await manageStudentLoginAccount(acc.student_id, 'send_activation');
                              if (res.ephemeralToken) {
                                setEphemeralTokensModal([
                                  {
                                    student_id: acc.student_id,
                                    student_name: acc.student_name,
                                    email: acc.email,
                                    one_time_token: res.ephemeralToken,
                                    activation_link: res.activationLink,
                                  },
                                ]);
                              }
                            }}
                            className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-[#141413] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            title="Send Activation Instructions & Generate Activation Code"
                          >
                            <Mail className="w-3 h-3 text-[#9E1B34]" />
                            <span>Send Activation</span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              const res = await manageStudentLoginAccount(
                                acc.student_id,
                                'reset_to_pending_activation'
                              );
                              if (res.ephemeralToken) {
                                setEphemeralTokensModal([
                                  {
                                    student_id: acc.student_id,
                                    student_name: acc.student_name,
                                    email: acc.email,
                                    one_time_token: res.ephemeralToken,
                                    activation_link: res.activationLink,
                                  },
                                ]);
                              }
                            }}
                            className="px-2.5 py-1 rounded border border-amber-300 bg-amber-50/70 hover:bg-amber-100/70 text-amber-900 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            title="Reset Account Activation Status to Pending Activation"
                          >
                            <RefreshCw className="w-3 h-3 text-amber-800" />
                            <span>Reset Activation</span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              const res = await manageStudentLoginAccount(
                                acc.student_id,
                                'trigger_password_reset'
                              );
                              if (res.ephemeralToken) {
                                setEphemeralTokensModal([
                                  {
                                    student_id: acc.student_id,
                                    student_name: acc.student_name,
                                    email: acc.email,
                                    one_time_token: `OTP: ${res.ephemeralToken}`,
                                  },
                                ]);
                              }
                            }}
                            className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-[#141413] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            title="Initiate Secure Password Reset & Generate Recovery OTP"
                          >
                            <RefreshCw className="w-3 h-3 text-blue-700" />
                            <span>Password Reset</span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              const res = await manageStudentLoginAccount(
                                acc.student_id,
                                'generate_one_time_token'
                              );
                              if (res.ephemeralToken) {
                                setEphemeralTokensModal([
                                  {
                                    student_id: acc.student_id,
                                    student_name: acc.student_name,
                                    email: acc.email,
                                    one_time_token: res.ephemeralToken,
                                    activation_link: res.activationLink,
                                  },
                                ]);
                              }
                            }}
                            className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-[#141413] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            title="Generate One-Time Cryptographic Token"
                          >
                            <KeyRound className="w-3 h-3 text-amber-700" />
                            <span>1-Time Token</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => manageStudentLoginAccount(acc.student_id, 'toggle_suspend')}
                            className={`px-2.5 py-1 rounded border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                              acc.login_status === 'suspended'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                : 'border-rose-200 bg-rose-50 text-rose-800'
                            }`}
                          >
                            {acc.login_status === 'suspended' ? (
                              <>
                                <Unlock className="w-3 h-3" />
                                <span>Activate</span>
                              </>
                            ) : (
                              <>
                                <Lock className="w-3 h-3" />
                                <span>Suspend</span>
                              </>
                            )}
                          </button>

                          {(acc.provisioning_status !== 'active' || acc.failed_attempts > 0) && (
                            <button
                              type="button"
                              onClick={() =>
                                manageStudentLoginAccount(
                                  acc.student_id,
                                  acc.provisioning_status !== 'active'
                                    ? 'retry_provisioning'
                                    : 'unlock_account'
                                )
                              }
                              className="px-2.5 py-1 rounded bg-[#181114] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              {acc.provisioning_status !== 'active' ? 'Retry Provisioning' : 'Unlock'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          SUB-VIEW 5: IMPORT HISTORY & DOWNLOADABLE AUDIT REPORTS
         ========================================================================= */}
      {studentManagementSubView === 'import_history' && (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
            <div className="p-4 border-b border-[#E6E1DA] flex items-center justify-between bg-[#FAF8F5]">
              <div>
                <h2 className="text-sm font-serif font-bold text-[#141413]">
                  Bulk Student Import Audit Log &amp; Reports
                </h2>
                <p className="text-xs text-[#635E56]">
                  Complete record of who imported each file, timestamp, row counts, and downloadable summary/error reports.
                </p>
              </div>
              <span className="text-xs font-mono text-[#635E56]">
                {studentImportJobs.length} Import Job(s)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] border-b border-[#E6E1DA] text-[#635E56] font-semibold">
                  <tr>
                    <th className="py-2.5 px-4">Job Code</th>
                    <th className="py-2.5 px-4">Spreadsheet File</th>
                    <th className="py-2.5 px-3">Imported By</th>
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3 text-right">Created</th>
                    <th className="py-2.5 px-3 text-right">Updated</th>
                    <th className="py-2.5 px-3 text-right">Skipped</th>
                    <th className="py-2.5 px-3 text-right">Failed</th>
                    <th className="py-2.5 px-4 text-right">Reports</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA]">
                  {studentImportJobs.map((job) => (
                    <tr key={job.id} className="hover:bg-[#FAF8F5]/70">
                      <td className="py-3 px-4 font-mono font-bold text-[#9E1B34]">
                        {job.job_code}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#141413]">{job.file_name}</div>
                        <div className="text-[11px] font-mono text-[#635E56]">
                          {job.file_type} · {job.status}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#141413]">{job.imported_by_name}</div>
                        <div className="text-[11px] font-mono text-[#635E56]">
                          {job.imported_by_role.toUpperCase()} ({job.imported_by_id})
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-[#635E56]">
                        {job.timestamp}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] font-semibold">
                        {job.mode}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold">
                        {job.total_rows}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-bold">
                        {job.new_students_created}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-blue-700 font-bold">
                        {job.updated_students_count}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#635E56]">
                        {job.skipped_count}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-700 font-bold">
                        {job.failed_count}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedJobForDetail(job)}
                            className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Inspect</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadJobReport(job, 'summary')}
                            className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3 text-emerald-700" />
                            <span>Summary CSV</span>
                          </button>
                          {job.error_report_rows.length > 0 && (
                            <button
                              type="button"
                              onClick={() => handleDownloadJobReport(job, 'errors')}
                              className="px-2.5 py-1 rounded border border-rose-200 bg-rose-50 text-rose-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <FileWarning className="w-3 h-3" />
                              <span>Errors CSV</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detailed Job Inspector Drawer/Panel */}
          {selectedJobForDetail && (
            <div className="bg-white rounded-xl border border-[#E6E1DA] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
                <div>
                  <h3 className="text-sm font-serif font-bold text-[#141413]">
                    Job Detail: {selectedJobForDetail.job_code} ({selectedJobForDetail.file_name})
                  </h3>
                  <p className="text-xs text-[#635E56]">
                    Imported by {selectedJobForDetail.imported_by_name} on {selectedJobForDetail.timestamp}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedJobForDetail(null)}
                  className="text-xs font-semibold text-[#9E1B34] cursor-pointer"
                >
                  Close Inspector
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8F5] border-b border-[#E6E1DA] text-[#635E56]">
                    <tr>
                      <th className="py-2 px-3">Row</th>
                      <th className="py-2 px-3">Student ID</th>
                      <th className="py-2 px-3">Student Name</th>
                      <th className="py-2 px-3">Outcome</th>
                      <th className="py-2 px-3">Linked Auth UID</th>
                      <th className="py-2 px-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E1DA]">
                    {selectedJobForDetail.summary_rows.map((r) => (
                      <tr key={r.row_number}>
                        <td className="py-2 px-3 font-mono">#{r.row_number}</td>
                        <td className="py-2 px-3 font-mono font-bold text-[#9E1B34]">
                          {r.student_id}
                        </td>
                        <td className="py-2 px-3 font-semibold">{r.student_name}</td>
                        <td className="py-2 px-3 font-mono font-bold text-emerald-700">
                          {r.outcome}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px]">{r.auth_uid}</td>
                        <td className="py-2 px-3 text-[11px] text-[#635E56]">{r.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          EPHEMERAL ONE-TIME ACTIVATION TOKEN MODAL (SHOWN ONCE, NEVER STORED)
         ========================================================================= */}
      {ephemeralTokensModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E6E1DA] max-w-2xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E6E1DA] pb-3">
              <div>
                <div className="text-[11px] font-mono uppercase text-[#9E1B34] font-bold">
                  EPHEMERAL ONE-TIME CREDENTIAL HANDOFF · SHOWN ONCE ONLY
                </div>
                <h3 className="text-base font-serif font-bold text-[#141413]">
                  Unique Cryptographic Student Activation Tokens
                </h3>
                <p className="text-xs text-[#635E56] mt-0.5">
                  These unique tokens were generated in memory by the backend and are NEVER stored in Firestore, logs, or exported files. Students must set their own personal password upon first login.
                </p>
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto border border-[#E6E1DA] rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] border-b border-[#E6E1DA] font-semibold">
                  <tr>
                    <th className="py-2 px-3">Student ID</th>
                    <th className="py-2 px-3">Student Name</th>
                    <th className="py-2 px-3">One-Time Activation Token</th>
                    <th className="py-2 px-3 text-right">Copy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA]">
                  {ephemeralTokensModal.map((item) => (
                    <tr key={item.student_id}>
                      <td className="py-2 px-3 font-mono font-bold text-[#9E1B34]">
                        {item.student_id}
                      </td>
                      <td className="py-2 px-3 font-semibold">{item.student_name}</td>
                      <td className="py-2 px-3 font-mono font-bold text-emerald-800">
                        <div>{item.one_time_token}</div>
                        {item.activation_link && (
                          <div className="text-[10px] font-mono text-[#635E56] break-all mt-0.5">
                            Link: {item.activation_link}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(item.one_time_token.replace(/^OTP:\s*/, ''));
                              setCopiedTokenId(item.student_id);
                            }}
                            className="px-2 py-1 rounded border border-[#E6E1DA] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedTokenId === item.student_id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-700" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> Copy Code
                              </>
                            )}
                          </button>
                          {item.activation_link && (
                            <button
                              type="button"
                              onClick={() => {
                                const origin = typeof window !== 'undefined' ? window.location.origin : '';
                                navigator.clipboard?.writeText(`${origin}${item.activation_link}`);
                                setCopiedTokenId(`${item.student_id}-link`);
                              }}
                              className="px-2 py-1 rounded border border-[#E6E1DA] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedTokenId === `${item.student_id}-link` ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-700" /> Link Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" /> Copy Link
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setEphemeralTokensModal(null)}
                className="px-4 py-2 rounded-lg bg-[#181114] text-white text-xs font-bold cursor-pointer"
              >
                Acknowledge &amp; Destroy Ephemeral View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          PRE-SUBMISSION CSV BULK IMPORT PREVIEW & INLINE VALIDATION MODAL
         ========================================================================= */}
      {showImportPreviewModal && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="csv-import-preview-modal-title"
        >
          <div className="bg-white rounded-xl border border-[#E6E1DA] max-w-6xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#9E1B34]">
                    PRE-SUBMISSION CSV BULK IMPORT VALIDATION &amp; PREVIEW MODAL
                  </span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-[#E6E1DA] text-[#635E56]">
                    {uploadedFileName || 'Batch_Import.csv'} ({uploadedFileType})
                  </span>
                </div>
                <h2
                  id="csv-import-preview-modal-title"
                  className="text-base sm:text-lg font-serif font-bold text-[#141413] mt-0.5"
                >
                  Review, Edit Inline &amp; Validate Student Records Before Firestore Submission
                </h2>
                <p className="text-xs text-[#635E56]">
                  Edit any cell inline below to fix missing required fields, invalid emails, or duplicate Student IDs in real time prior to committing to Firestore.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadSampleTemplate('csv')}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#FAF8F5] text-[#141413] border border-[#E6E1DA] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#9E1B34]" />
                  <span>Sample CSV Template</span>
                </button>
                {previewSummary.invalidRecords > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadValidationErrorReport}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FileWarning className="w-3.5 h-3.5" />
                    <span>Error Report CSV ({previewSummary.invalidRecords})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowImportPreviewModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-stone-100 text-[#635E56] border border-[#E6E1DA] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Close Preview
                </button>
              </div>
            </div>

            {/* Modal Summary KPIs & Onboarding Controls */}
            <div className="px-5 py-3.5 border-b border-[#E6E1DA] bg-white space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA]">
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Total CSV Rows</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-[#141413]">
                    {previewSummary.totalRows}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200">
                  <div className="text-[10px] font-mono uppercase text-emerald-800">Valid New Students</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-emerald-700">
                    {previewSummary.newStudentsToCreate}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-200">
                  <div className="text-[10px] font-mono uppercase text-blue-800">Existing ID Matches</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-blue-700">
                    {previewSummary.existingStudents}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-200">
                  <div className="text-[10px] font-mono uppercase text-amber-800">Duplicates in File</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-amber-700">
                    {previewSummary.duplicateRecords}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-rose-50/60 border border-rose-200">
                  <div className="text-[10px] font-mono uppercase text-rose-800">Invalid / Blocked</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-rose-700">
                    {previewSummary.invalidRecords}
                  </div>
                </div>
              </div>

              {/* Duplicate Handling Toggle + Auto-Onboarding Controls */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#141413]">Duplicate Student ID Policy:</span>
                  <div className="inline-flex rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] p-0.5">
                    <button
                      type="button"
                      onClick={() => setImportMode('create_only')}
                      className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        importMode === 'create_only'
                          ? 'bg-[#181114] text-white'
                          : 'text-[#635E56] hover:text-[#141413]'
                      }`}
                    >
                      Skip Existing Duplicates ({previewSummary.existingStudents})
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportMode('update_existing')}
                      className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        importMode === 'update_existing'
                          ? 'bg-[#9E1B34] text-white'
                          : 'text-[#635E56] hover:text-[#141413]'
                      }`}
                    >
                      Update Existing Student Records ({previewSummary.existingStudents})
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportMode('dry_run')}
                      className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        importMode === 'dry_run'
                          ? 'bg-amber-700 text-white'
                          : 'text-[#635E56] hover:text-[#141413]'
                      }`}
                    >
                      Dry-Run Simulation Only
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowModalCourseValidator((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      showModalCourseValidator
                        ? 'bg-[#181114] text-white border-[#181114]'
                        : 'bg-[#FAF8F5] hover:bg-[#F3EFEA] text-[#9E1B34] border-[#E6E1DA]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      {showModalCourseValidator
                        ? 'Hide Course Validation Service'
                        : 'Open Course Validation Service & Mapper'}
                    </span>
                  </button>

                  <label className="flex items-center gap-2 text-xs text-[#141413] font-medium cursor-pointer select-none bg-[#FAF8F5] px-3 py-1.5 rounded-lg border border-[#E6E1DA]">
                    <input
                      type="checkbox"
                      checked={autoAssignSubjectsAndLogins}
                      onChange={(e) => setAutoAssignSubjectsAndLogins(e.target.checked)}
                      className="rounded border-[#E6E1DA] text-[#9E1B34]"
                    />
                    <span>
                      Auto-assign default course subjects (Core &amp; Elective) &amp; provision Student Login Credentials
                    </span>
                  </label>
                </div>
              </div>

              {showModalCourseValidator && (
                <div className="pt-2">
                  <CourseValidationService
                    rows={courseValidationRows}
                    programs={programs}
                    courses={courses}
                    validDepartments={Array.from(validDepartments)}
                    canEditCourses={canEditCourses}
                    currentRole={currentRole}
                    actorName={activeStaffProfile.name}
                    compactMode
                    onRemapCourseForRows={handleRemapCourseForRows}
                    onCreateDegreeProgram={createDegreeProgram}
                    onCreateCourse={createCourse}
                    onReactivateCourse={handleReactivateCentralCourse}
                    onLoadDiagnosticFailureBatch={handleLoadDiagnosticFailureBatch}
                  />
                </div>
              )}
            </div>

            {/* Interactive Inline-Editable Preview Table */}
            <div className="flex-1 overflow-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#FAF8F5] border-b border-[#E6E1DA] text-[#635E56] font-semibold sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Row</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Student ID *</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">First Name *</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Last Name *</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Official Email *</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Phone *</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Department *</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Course / Program *</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Semester *</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Validation &amp; Field Diffs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA]">
                  {validationResults.map((item) => {
                    const isRowInvalid = item.status === 'invalid' || item.status === 'duplicate_in_file';
                    return (
                      <tr
                        key={item.row_number}
                        className={
                          isRowInvalid
                            ? 'bg-rose-50/35 hover:bg-rose-50/60'
                            : item.status === 'valid_existing'
                            ? 'bg-blue-50/25 hover:bg-blue-50/45'
                            : 'hover:bg-[#FAF8F5]/70'
                        }
                      >
                        <td className="py-2 px-2.5 font-mono tabular-nums text-[#635E56]">
                          #{item.row_number}
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          {item.status === 'valid_new' && (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                              <CheckCircle2 className="w-3 h-3" /> NEW VALID
                            </span>
                          )}
                          {item.status === 'valid_existing' && (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                              <RefreshCw className="w-3 h-3" /> EXISTING ID
                            </span>
                          )}
                          {item.status === 'duplicate_in_file' && (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                              <AlertTriangle className="w-3 h-3" /> DUPLICATE
                            </span>
                          )}
                          {item.status === 'invalid' && (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                              <XCircle className="w-3 h-3" /> INVALID
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            aria-label={`Row ${item.row_number} Student ID`}
                            value={item.data.student_id}
                            onChange={(e) =>
                              handleInlinePreviewCellChange(item.row_number, 'student_id', e.target.value)
                            }
                            placeholder="SHV-2026-XXXX"
                            className={`w-32 px-2 py-1 rounded border text-xs font-mono font-bold ${
                              !item.data.student_id
                                ? 'border-rose-400 bg-rose-50/50'
                                : 'border-[#E6E1DA] bg-white'
                            }`}
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            aria-label={`Row ${item.row_number} First Name`}
                            value={item.data.first_name}
                            onChange={(e) =>
                              handleInlinePreviewCellChange(item.row_number, 'first_name', e.target.value)
                            }
                            placeholder="First name"
                            className={`w-28 px-2 py-1 rounded border text-xs ${
                              !item.data.first_name
                                ? 'border-rose-400 bg-rose-50/50'
                                : 'border-[#E6E1DA] bg-white'
                            }`}
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            aria-label={`Row ${item.row_number} Last Name`}
                            value={item.data.last_name}
                            onChange={(e) =>
                              handleInlinePreviewCellChange(item.row_number, 'last_name', e.target.value)
                            }
                            placeholder="Last name"
                            className={`w-28 px-2 py-1 rounded border text-xs ${
                              !item.data.last_name
                                ? 'border-rose-400 bg-rose-50/50'
                                : 'border-[#E6E1DA] bg-white'
                            }`}
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="email"
                            aria-label={`Row ${item.row_number} Email`}
                            value={item.data.email}
                            onChange={(e) =>
                              handleInlinePreviewCellChange(item.row_number, 'email', e.target.value)
                            }
                            placeholder="student@shivaji.du.ac.in"
                            className={`w-44 px-2 py-1 rounded border text-xs font-mono ${
                              !item.data.email || item.errors.some((er) => er.toLowerCase().includes('email'))
                                ? 'border-rose-400 bg-rose-50/50'
                                : 'border-[#E6E1DA] bg-white'
                            }`}
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            aria-label={`Row ${item.row_number} Phone`}
                            value={item.data.phone}
                            onChange={(e) =>
                              handleInlinePreviewCellChange(item.row_number, 'phone', e.target.value)
                            }
                            placeholder="9810012345"
                            className={`w-28 px-2 py-1 rounded border text-xs font-mono ${
                              !item.data.phone || item.errors.some((er) => er.toLowerCase().includes('phone'))
                                ? 'border-rose-400 bg-rose-50/50'
                                : 'border-[#E6E1DA] bg-white'
                            }`}
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            aria-label={`Row ${item.row_number} Department`}
                            value={item.data.department}
                            onChange={(e) =>
                              handleInlinePreviewCellChange(item.row_number, 'department', e.target.value)
                            }
                            placeholder="School of Computing"
                            className={`w-40 px-2 py-1 rounded border text-xs ${
                              !item.data.department ||
                              item.errors.some((er) => er.toLowerCase().includes('department'))
                                ? 'border-rose-400 bg-rose-50/50'
                                : 'border-[#E6E1DA] bg-white'
                            }`}
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="space-y-1">
                            <input
                              type="text"
                              aria-label={`Row ${item.row_number} Course`}
                              value={item.data.course}
                              onChange={(e) =>
                                handleInlinePreviewCellChange(item.row_number, 'course', e.target.value)
                              }
                              placeholder="B.Sc. (Hons) Computer Science"
                              className={`w-44 px-2 py-1 rounded border text-xs ${
                                !item.data.course ||
                                item.errors.some((er) => er.toLowerCase().includes('course'))
                                  ? 'border-rose-400 bg-rose-50/50'
                                  : 'border-[#E6E1DA] bg-white'
                              }`}
                            />
                            {(!item.data.course ||
                              item.errors.some((er) => er.toLowerCase().includes('course'))) && (
                              <select
                                aria-label={`Row ${item.row_number} Quick Central Registry Course Selector`}
                                value=""
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (!val) return;
                                  const matchedProg = programs.find(
                                    (p) => p.id === val || p.name === val
                                  );
                                  const matchedCourse = courses.find(
                                    (c) => c.id === val || c.course_name === val
                                  );
                                  if (matchedProg) {
                                    handleRemapCourseForRows(
                                      [item.row_number],
                                      matchedProg.name,
                                      matchedProg.department
                                    );
                                  } else if (matchedCourse) {
                                    handleRemapCourseForRows(
                                      [item.row_number],
                                      matchedCourse.course_name,
                                      matchedCourse.department
                                    );
                                  }
                                }}
                                className="w-44 h-6 px-1.5 rounded border border-rose-300 bg-white text-[10px] font-semibold text-[#9E1B34]"
                              >
                                <option value="">+ Pick Central Course ID...</option>
                                {programs
                                  .filter((p) => p.status !== 'Inactive' && p.status !== 'Archived')
                                  .map((p) => (
                                    <option key={p.id} value={p.id}>
                                      [{p.id}] {p.code} — {p.name}
                                    </option>
                                  ))}
                                {courses
                                  .filter((c) => c.status !== 'Inactive' && c.status !== 'Archived')
                                  .map((c) => (
                                    <option key={c.id} value={c.id}>
                                      [{c.id}] {c.course_code} — {c.course_name}
                                    </option>
                                  ))}
                              </select>
                            )}
                            {(() => {
                              const rawRow = rawSheetRows[item.row_number - 1] || {};
                              const rawCourseVal = String(rawRow[columnMapping.course] ?? item.data.course ?? '').trim();
                              const rawDeptVal = String(rawRow[columnMapping.department] ?? item.data.department ?? '').trim();
                              const diagCheck = validateBulkImportCourseAgainstCentralRegistry({
                                rawCourseInput: rawCourseVal,
                                rawDepartmentInput: rawDeptVal,
                                programs,
                                courses,
                              });
                              return (
                                <div className="pt-0.5">
                                  {renderCourseDiagnosticBadge(diagCheck.reasonCode, diagCheck.reasonBadgeLabel)}
                                </div>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            aria-label={`Row ${item.row_number} Semester`}
                            value={item.data.semester}
                            onChange={(e) =>
                              handleInlinePreviewCellChange(item.row_number, 'semester', e.target.value)
                            }
                            placeholder="Semester 1 (Freshman)"
                            className={`w-36 px-2 py-1 rounded border text-xs ${
                              !item.data.semester
                                ? 'border-rose-400 bg-rose-50/50'
                                : 'border-[#E6E1DA] bg-white'
                            }`}
                          />
                        </td>
                        <td className="py-2 px-2.5 min-w-[230px]">
                          {item.errors.length > 0 ? (
                            <div className="text-[11px] text-rose-700 font-medium leading-snug">
                              {item.errors.join(' · ')}
                            </div>
                          ) : item.diffs && item.diffs.length > 0 ? (
                            <div className="space-y-0.5">
                              <div className="text-[10px] font-mono font-bold text-blue-800">
                                {importMode === 'update_existing'
                                  ? `Will update ${item.diffs.length} field(s):`
                                  : `Skipped in Create-Only mode (${item.diffs.length} diff):`}
                              </div>
                              {item.diffs.map((d) => (
                                <div key={d.field} className="text-[10px] font-mono text-[#635E56]">
                                  <span className="font-semibold text-[#141413]">{d.field}:</span>{' '}
                                  <span className="line-through text-rose-700">{d.old_value}</span> →{' '}
                                  <span className="text-emerald-700 font-semibold">{d.new_value}</span>
                                </div>
                              ))}
                            </div>
                          ) : item.warnings.length > 0 ? (
                            <div className="text-[11px] text-blue-800">{item.warnings.join(' · ')}</div>
                          ) : (
                            <span className="text-[11px] text-emerald-700 font-medium">
                              Ready · Core/Elective subjects + Auth login queued
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Modal Footer with Firestore Submission Confirmation */}
            <div className="px-5 py-3.5 border-t border-[#E6E1DA] bg-[#FAF8F5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#635E56]">
                {previewSummary.invalidRecords > 0 ? (
                  <span className="text-rose-700 font-medium">
                    Note: {previewSummary.invalidRecords} invalid/duplicate row(s) will be automatically excluded from Firestore submission unless corrected inline above.
                  </span>
                ) : (
                  <span className="text-emerald-800 font-medium">
                    All {previewSummary.totalRows} row(s) passed client-side schema and duplicate Student ID checks.
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowImportPreviewModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-[#E6E1DA] bg-white hover:bg-stone-100 text-xs font-semibold text-[#141413] cursor-pointer whitespace-nowrap"
                >
                  Cancel / Back to Mapper
                </button>
                <button
                  type="button"
                  disabled={isImportingBatch || previewSummary.validRecords === 0}
                  onClick={handleExecuteImport}
                  className="px-4 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    {importMode === 'dry_run'
                      ? `Run Dry-Run Simulation (${previewSummary.validRecords} Valid Rows)`
                      : importMode === 'update_existing'
                      ? `Commit to Firestore & Update Existing (${previewSummary.validRecords} Rows)`
                      : `Submit ${previewSummary.newStudentsToCreate} New Student(s) to Firestore (Skip ${previewSummary.existingStudents} Existing)`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
