/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  Table,
  Edit3,
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Search,
  Filter,
  Trash2,
  Eye,
  Save,
  X,
  KeyRound,
  History,
  CheckSquare,
  Square,
  ArrowRight,
  FileText,
  RefreshCw,
  Lock,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  Student,
  BulkStudentFieldDiff,
  BulkStudentEditJob,
  StudentImportRowData,
} from '../../types/erp';
import { exportReportToCSV, exportReportToPDF } from '../../utils/reportExport';

interface EditableColumnConfig {
  key: string;
  label: string;
  required?: boolean;
  optionalClearable?: boolean;
  type: 'text' | 'select' | 'date' | 'number';
  options?: string[];
}

const EDITABLE_COLUMNS: EditableColumnConfig[] = [
  { key: 'first_name', label: 'First Name', required: true, type: 'text' },
  { key: 'last_name', label: 'Last Name', required: true, type: 'text' },
  {
    key: 'department',
    label: 'Department',
    required: true,
    type: 'select',
    options: [
      'School of Computing',
      'School of Engineering',
      'School of Life Sciences',
      'School of Management',
    ],
  },
  {
    key: 'course',
    label: 'Course / Program',
    required: true,
    type: 'select',
    options: [
      'B.S. in Computer Science & Artificial Intelligence',
      'B.S. in Electrical & Computer Engineering',
      'M.S. in Data Science & Machine Learning',
      'B.S. in Biotechnology & Molecular Bioengineering',
      'MBA in Technology Leadership & Venture Strategy',
    ],
  },
  {
    key: 'semester',
    label: 'Semester',
    required: true,
    type: 'select',
    options: [
      'Semester 1 (Freshman)',
      'Semester 2 (Graduate)',
      'Semester 3 (Sophomore)',
      'Semester 4 (Sophomore)',
      'Semester 5 (Junior)',
      'Semester 6 (Junior)',
      'Semester 7 (Senior)',
      'Semester 8 (Senior)',
      'Semester 1 (Executive)',
    ],
  },
  {
    key: 'academic_year',
    label: 'Academic Year',
    required: true,
    type: 'select',
    options: ['2026-2027', '2025-2026', '2024-2025', '2023-2024'],
  },
  {
    key: 'enrollment_status',
    label: 'Enrollment Status',
    required: true,
    type: 'select',
    options: ['Enrolled', 'Graduated', 'Probation', 'On Leave'],
  },
  { key: 'phone', label: 'Phone Number', required: true, type: 'text' },
  { key: 'date_of_birth', label: 'Date of Birth (YYYY-MM-DD)', optionalClearable: true, type: 'date' },
  {
    key: 'gender',
    label: 'Gender',
    optionalClearable: true,
    type: 'select',
    options: ['Female', 'Male', 'Non-Binary', 'Not Specified'],
  },
  { key: 'admission_date', label: 'Admission Date (YYYY-MM-DD)', optionalClearable: true, type: 'date' },
  { key: 'guardian_name', label: 'Guardian Name', optionalClearable: true, type: 'text' },
  { key: 'guardian_phone', label: 'Guardian Phone', optionalClearable: true, type: 'text' },
  { key: 'address', label: 'Residential Address', optionalClearable: true, type: 'text' },
  { key: 'advisor', label: 'Faculty Advisor', optionalClearable: true, type: 'text' },
  { key: 'dorm_room', label: 'Hostel / Dorm Room', optionalClearable: true, type: 'text' },
  { key: 'gpa', label: 'Cumulative GPA', type: 'number' },
  { key: 'attendance_rate', label: 'Attendance %', type: 'number' },
];

interface ExcelMatchedRowPreview {
  rowNumber: number;
  matchType: 'matched_by_internal_id' | 'matched_by_student_id' | 'matched_by_email' | 'unmatched_new' | 'invalid';
  matchedStudent?: Student;
  rawRow: Record<string, string>;
  diffs: BulkStudentFieldDiff[];
  errors: string[];
  warnings: string[];
  hasStaleConflict: boolean;
  forceApplyOnConflict: boolean;
}

function getStudentFieldValue(stu: Student, fieldKey: string): string {
  if (fieldKey === 'first_name') {
    return stu.first_name ?? (stu.name.split(' ')[0] || '');
  }
  if (fieldKey === 'last_name') {
    return stu.last_name ?? stu.name.split(' ').slice(1).join(' ');
  }
  if (fieldKey === 'course') {
    return stu.course || stu.program || '';
  }
  if (fieldKey === 'academic_year') {
    return stu.academic_year || '2026-2027';
  }
  if (fieldKey === 'admission_date') {
    return stu.admission_date || stu.joined_date || '2026-09-01';
  }
  if (fieldKey === 'enrollment_status') {
    return stu.enrollment_status || stu.status || 'Enrolled';
  }
  if (fieldKey === 'guardian_name') {
    return stu.guardian_name || stu.emergency_contact?.name || '';
  }
  if (fieldKey === 'guardian_phone') {
    return stu.guardian_phone || stu.emergency_contact?.phone || '';
  }
  const raw = (stu as any)[fieldKey];
  return raw === undefined || raw === null ? '' : String(raw);
}

function isValidDateYYYYMMDD(val: string): boolean {
  if (!val) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return false;
  const d = new Date(val.trim() + 'T00:00:00');
  return !isNaN(d.getTime());
}

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

function isValidPhone(val: string): boolean {
  return /^[+\d\s()-]{7,20}$/.test(val.trim());
}

export const BulkStudentEditModule: React.FC = () => {
  const {
    students,
    currentRole,
    activeStaffProfile,
    activeOrganizationId,
    canBulkEditStudents,
    canManageStudentsAdmin,
    bulkEditSubView,
    setBulkEditSubView,
    bulkStudentEditJobs,
    executeBulkStudentEdit,
    rollbackBulkStudentEditJob,
    changeStudentProtectedIdentifier,
  } = useERP();

  // Filter & Pagination State
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [semesterFilter, setSemesterFilter] = useState('ALL');
  const [academicYearFilter, setAcademicYearFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Multi-Row Selection State
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // Mode 1: Inline Grid Dirty Edits Map: studentDocId -> { [fieldKey]: newValue }
  const [inlineEdits, setInlineEdits] = useState<Record<string, Record<string, string>>>({});
  const [inlineCommitReason, setInlineCommitReason] = useState(
    'Registrar inline verification and correction of student records'
  );
  const [isInlinePreviewModalOpen, setIsInlinePreviewModalOpen] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);

  // Mode 2: Mass Multi-Column / Single-Field Update State
  const [massFieldsEnabled, setMassFieldsEnabled] = useState<Record<string, boolean>>({
    semester: true,
    academic_year: false,
    department: false,
    course: false,
    enrollment_status: false,
    advisor: false,
    guardian_phone: false,
    address: false,
    dorm_room: false,
  });
  const [massFieldValues, setMassFieldValues] = useState<Record<string, string>>({
    semester: 'Semester 5 (Junior)',
    academic_year: '2026-2027',
    department: 'School of Computing',
    course: 'B.S. in Computer Science & Artificial Intelligence',
    enrollment_status: 'Enrolled',
    advisor: 'Dr. Robert Vance',
    guardian_phone: '',
    address: '',
    dorm_room: '',
  });
  const [massFieldClearFlags, setMassFieldClearFlags] = useState<Record<string, boolean>>({});
  const [massUpdateReason, setMassUpdateReason] = useState(
    'Batch cohort promotion / mass column update'
  );

  // Mode 3: Excel / CSV 9-Step Download–Edit–Upload Workflow State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [excelOperationMode, setExcelOperationMode] = useState<'update_existing' | 'import_new'>(
    'update_existing'
  );
  const [allowBlankCellsToClearOptional, setAllowBlankCellsToClearOptional] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [excelPreviewRows, setExcelPreviewRows] = useState<ExcelMatchedRowPreview[]>([]);
  const [excelCommitReason, setExcelCommitReason] = useState(
    'Excel/CSV offline correction & verified upload'
  );
  const [lastCompletedJob, setLastCompletedJob] = useState<BulkStudentEditJob | null>(null);

  // Mode 4: Privileged Protected Identifier Change State (Super Admin & Principal)
  const [privTargetStudentId, setPrivTargetStudentId] = useState<string>(students[0]?.id || '');
  const [privNewStudentCode, setPrivNewStudentCode] = useState<string>('');
  const [privNewEmail, setPrivNewEmail] = useState<string>('');
  const [privReason, setPrivReason] = useState<string>(
    'Official University Registrar Roll Number / Institutional Email Correction'
  );
  const [privResultMessage, setPrivResultMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Mode 5: Audit & Rollback Expanded Job ID
  const [expandedJobId, setExpandedJobId] = useState<string | null>(
    bulkStudentEditJobs[0]?.id || null
  );

  // Strict RBAC Defense-in-Depth Guard
  if (!canBulkEditStudents) {
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <div className="bg-white border-2 border-red-300 rounded-xl p-6 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-red-100 text-red-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-[#141413]">
            Restricted Module: Bulk Student Data Management
          </h2>
          <p className="text-xs sm:text-sm text-[#635E56]">
            Access to Bulk Student Data Editing & Correction is strictly restricted to authorized{' '}
            <strong>Super Admin</strong>, <strong>Principal</strong>, and{' '}
            <strong>Authorized College Administration Staff</strong> within their assigned organization.
          </p>
          <div className="text-xs font-mono text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
            Current Role: {currentRole.toUpperCase()} — Unauthorized for Bulk Student Mutations
          </div>
        </div>
      </div>
    );
  }

  // Filtered Students Dataset
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (deptFilter !== 'ALL' && s.department !== deptFilter) return false;
      if (courseFilter !== 'ALL' && (s.course || s.program) !== courseFilter) return false;
      if (semesterFilter !== 'ALL' && s.semester !== semesterFilter) return false;
      const stuYear = s.academic_year || '2026-2027';
      if (academicYearFilter !== 'ALL' && stuYear !== academicYearFilter) return false;
      const stuStatus = s.enrollment_status || s.status || 'Enrolled';
      if (statusFilter !== 'ALL' && stuStatus !== statusFilter) return false;

      if ((searchQuery || '').trim()) {
        const q = searchQuery.trim().toLowerCase();
        const match =
          String(s.student_id ?? '').toLowerCase().includes(q) ||
          String(s.name ?? '').toLowerCase().includes(q) ||
          String(s.email ?? '').toLowerCase().includes(q) ||
          String(s.phone ?? '').toLowerCase().includes(q) ||
          String(s.department ?? '').toLowerCase().includes(q) ||
          String(s.course || s.program || '').toLowerCase().includes(q) ||
          String(s.guardian_name || s.emergency_contact?.name || '').toLowerCase().includes(q) ||
          String(s.address ?? '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [students, deptFilter, courseFilter, semesterFilter, academicYearFilter, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const paginatedStudents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, currentPage, pageSize]);

  const allFilteredSelected =
    filteredStudents.length > 0 &&
    filteredStudents.every((s) => selectedStudentIds.includes(s.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredStudents.map((s) => s.id));
      setSelectedStudentIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedStudentIds, ...filteredStudents.map((s) => s.id)]);
      setSelectedStudentIds(Array.from(merged));
    }
  };

  const toggleSelectSingle = (studentDocId: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(studentDocId)
        ? prev.filter((id) => id !== studentDocId)
        : [...prev, studentDocId]
    );
  };

  // Inline Grid Cell Edit Helpers
  const handleInlineCellChange = (student: Student, fieldKey: string, newValue: string) => {
    const originalValue = getStudentFieldValue(student, fieldKey);
    setInlineEdits((prev) => {
      const stuEdits = { ...(prev[student.id] || {}) };
      if (newValue === originalValue) {
        delete stuEdits[fieldKey];
      } else {
        stuEdits[fieldKey] = newValue;
      }
      const next = { ...prev };
      if (Object.keys(stuEdits).length === 0) {
        delete next[student.id];
      } else {
        next[student.id] = stuEdits;
      }
      return next;
    });
  };

  const undoSingleCellEdit = (studentDocId: string, fieldKey: string) => {
    setInlineEdits((prev) => {
      const stuEdits = { ...(prev[studentDocId] || {}) };
      delete stuEdits[fieldKey];
      const next = { ...prev };
      if (Object.keys(stuEdits).length === 0) {
        delete next[studentDocId];
      } else {
        next[studentDocId] = stuEdits;
      }
      return next;
    });
  };

  const cancelAllInlineEdits = () => {
    setInlineEdits({});
    setIsInlinePreviewModalOpen(false);
  };

  const computedInlineDiffs = useMemo(() => {
    const list: {
      student: Student;
      diffs: BulkStudentFieldDiff[];
      errors: string[];
    }[] = [];

    Object.entries(inlineEdits).forEach(([stuDocId, fieldMap]) => {
      const stu = students.find((s) => s.id === stuDocId);
      if (!stu) return;
      const diffs: BulkStudentFieldDiff[] = [];
      const errors: string[] = [];

      Object.entries(fieldMap).forEach(([fieldKey, newVal]) => {
        const colCfg = EDITABLE_COLUMNS.find((c) => c.key === fieldKey);
        const oldVal = getStudentFieldValue(stu, fieldKey);
        if (newVal === oldVal) return;

        if (colCfg?.required && !newVal.trim()) {
          errors.push(`${colCfg.label} cannot be blank.`);
        }
        if ((fieldKey === 'date_of_birth' || fieldKey === 'admission_date') && newVal.trim() && !isValidDateYYYYMMDD(newVal)) {
          errors.push(`${colCfg?.label || fieldKey} must be YYYY-MM-DD.`);
        }
        if ((fieldKey === 'phone' || fieldKey === 'guardian_phone') && newVal.trim() && !isValidPhone(newVal)) {
          errors.push(`${colCfg?.label || fieldKey} has invalid phone format.`);
        }
        if (fieldKey === 'gpa' && (isNaN(Number(newVal)) || Number(newVal) < 0 || Number(newVal) > 4.0)) {
          errors.push('GPA must be between 0.00 and 4.00.');
        }
        if (fieldKey === 'attendance_rate' && (isNaN(Number(newVal)) || Number(newVal) < 0 || Number(newVal) > 100)) {
          errors.push('Attendance % must be between 0 and 100.');
        }

        diffs.push({
          field: fieldKey,
          label: colCfg?.label || fieldKey,
          old_value: oldVal,
          new_value: newVal,
          is_cleared: newVal === '',
        });
      });

      if (diffs.length > 0) {
        list.push({ student: stu, diffs, errors });
      }
    });

    return list;
  }, [inlineEdits, students]);

  const handleCommitInlineEdits = async () => {
    const validUpdates = computedInlineDiffs.filter((item) => item.errors.length === 0);
    if (validUpdates.length === 0) return;

    setIsCommitting(true);
    try {
      const updatedIds = new Set(validUpdates.map((u) => u.student.id));
      const unchanged = filteredStudents
        .filter((s) => !updatedIds.has(s.id))
        .map((s) => ({
          student_doc_id: s.id,
          student_id: s.student_id,
          student_name: s.name,
          email: s.email,
          department: s.department,
          course: s.course || s.program,
          semester: s.semester,
        }));

      const job = await executeBulkStudentEdit({
        source_mode: 'inline_grid',
        operation_mode: 'update_existing',
        reason: inlineCommitReason.trim() || 'Inline table bulk edit',
        updates: validUpdates.map((u) => ({
          student_doc_id: u.student.id,
          diffs: u.diffs,
          previous_updated_at: u.student.updated_at,
        })),
        unchanged_records: unchanged,
      });

      if (job) {
        setInlineEdits({});
        setIsInlinePreviewModalOpen(false);
        setLastCompletedJob(job);
      }
    } finally {
      setIsCommitting(false);
    }
  };

  // Mode 2: Mass Multi-Column / Single-Field Update Computation
  const massTargetStudents = useMemo(() => {
    const set = new Set(selectedStudentIds);
    return students.filter((s) => set.has(s.id));
  }, [students, selectedStudentIds]);

  const computedMassUpdatePreview = useMemo(() => {
    const activeKeys = Object.keys(massFieldsEnabled).filter((k) => massFieldsEnabled[k]);
    if (activeKeys.length === 0 || massTargetStudents.length === 0) return [];

    return massTargetStudents.map((stu) => {
      const diffs: BulkStudentFieldDiff[] = [];
      activeKeys.forEach((fieldKey) => {
        const colCfg = EDITABLE_COLUMNS.find((c) => c.key === fieldKey);
        const oldVal = getStudentFieldValue(stu, fieldKey);
        const isClear = Boolean(massFieldClearFlags[fieldKey]);
        const newVal = isClear ? '' : (massFieldValues[fieldKey] ?? '');
        if (oldVal !== newVal) {
          diffs.push({
            field: fieldKey,
            label: colCfg?.label || fieldKey,
            old_value: oldVal,
            new_value: newVal,
            is_cleared: isClear,
          });
        }
      });
      return { student: stu, diffs };
    });
  }, [massFieldsEnabled, massFieldValues, massFieldClearFlags, massTargetStudents]);

  const handleCommitMassUpdate = async () => {
    const withChanges = computedMassUpdatePreview.filter((item) => item.diffs.length > 0);
    if (withChanges.length === 0) return;

    setIsCommitting(true);
    try {
      const unchanged = computedMassUpdatePreview
        .filter((item) => item.diffs.length === 0)
        .map((item) => ({
          student_doc_id: item.student.id,
          student_id: item.student.student_id,
          student_name: item.student.name,
          email: item.student.email,
          department: item.student.department,
          course: item.student.course || item.student.program,
          semester: item.student.semester,
        }));

      const job = await executeBulkStudentEdit({
        source_mode: 'mass_update',
        operation_mode: 'update_existing',
        reason: massUpdateReason.trim() || 'Mass multi-student field update',
        updates: withChanges.map((u) => ({
          student_doc_id: u.student.id,
          diffs: u.diffs,
          previous_updated_at: u.student.updated_at,
        })),
        unchanged_records: unchanged,
      });

      if (job) {
        setLastCompletedJob(job);
        setBulkEditSubView('audit_rollback');
      }
    } finally {
      setIsCommitting(false);
    }
  };

  // Mode 3: Excel / CSV Export & Upload Matching Engine
  const exportDatasetForCorrection = (format: 'XLSX' | 'CSV', onlySelected: boolean) => {
    const targetList =
      onlySelected && selectedStudentIds.length > 0
        ? students.filter((s) => selectedStudentIds.includes(s.id))
        : filteredStudents;

    const rows = targetList.map((stu) => ({
      internal_record_id: stu.id,
      student_id: stu.student_id,
      first_name: getStudentFieldValue(stu, 'first_name'),
      last_name: getStudentFieldValue(stu, 'last_name'),
      email: stu.email,
      phone: stu.phone || '',
      date_of_birth: getStudentFieldValue(stu, 'date_of_birth'),
      gender: stu.gender || 'Not Specified',
      department: stu.department,
      course: getStudentFieldValue(stu, 'course'),
      semester: stu.semester,
      academic_year: getStudentFieldValue(stu, 'academic_year'),
      admission_date: getStudentFieldValue(stu, 'admission_date'),
      guardian_name: getStudentFieldValue(stu, 'guardian_name'),
      guardian_phone: getStudentFieldValue(stu, 'guardian_phone'),
      address: stu.address || '',
      enrollment_status: getStudentFieldValue(stu, 'enrollment_status'),
      advisor: stu.advisor || '',
      dorm_room: stu.dorm_room || '',
      gpa: stu.gpa,
      attendance_rate: stu.attendance_rate ?? 95,
      exported_updated_at: stu.updated_at || '2026-10-01 09:00:00',
    }));

    const baseName = `Shivaji_Student_Bulk_Correction_${new Date().toISOString().slice(0, 10)}`;
    if (format === 'XLSX') {
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Students_Correction');
      XLSX.writeFile(wb, `${baseName}.xlsx`);
    } else {
      const headers = Object.keys(rows[0] || {});
      exportReportToCSV({
        filename: `${baseName}.csv`,
        headers,
        rows: rows.map((r) => headers.map((h) => (r as any)[h])),
      });
    }
  };

  const handleSpreadsheetUpload = async (file: File) => {
    setUploadedFileName(file.name);
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawJson: Record<string, any>[] = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });

    const seenStudentIds = new Set<string>();
    const seenEmails = new Set<string>();

    const previews: ExcelMatchedRowPreview[] = rawJson.map((raw, idx) => {
      const normalized: Record<string, string> = {};
      Object.entries(raw).forEach(([k, v]) => {
        normalized[k.trim().toLowerCase().replace(/\s+/g, '_')] = String(v ?? '').trim();
      });

      const internalId = normalized['internal_record_id'] || normalized['id'] || '';
      const rowStudentId = (normalized['student_id'] || '').toUpperCase();
      const rowEmail = (normalized['email'] || '').toLowerCase();

      const errors: string[] = [];
      const warnings: string[] = [];

      // Duplicate check within uploaded file
      if (rowStudentId) {
        if (seenStudentIds.has(rowStudentId)) {
          errors.push(`Duplicate student_id "${rowStudentId}" in uploaded file.`);
        }
        seenStudentIds.add(rowStudentId);
      }
      if (rowEmail) {
        if (seenEmails.has(rowEmail)) {
          errors.push(`Duplicate email "${rowEmail}" in uploaded file.`);
        }
        seenEmails.add(rowEmail);
      }

      // Step 5: Match strictly by immutable internal_record_id or verified unique student_id / email (NEVER by name alone)
      let matchedStu: Student | undefined;
      let matchType: ExcelMatchedRowPreview['matchType'] = 'unmatched_new';

      if (internalId) {
        matchedStu = students.find((s) => s.id === internalId);
        if (matchedStu) matchType = 'matched_by_internal_id';
      }
      if (!matchedStu && rowStudentId) {
        matchedStu = students.find((s) => s.student_id.toUpperCase() === rowStudentId);
        if (matchedStu) matchType = 'matched_by_student_id';
      }
      if (!matchedStu && rowEmail) {
        matchedStu = students.find((s) => s.email.toLowerCase() === rowEmail);
        if (matchedStu) matchType = 'matched_by_email';
      }

      if (!matchedStu && !internalId && !rowStudentId && !rowEmail) {
        errors.push(
          'Missing verified unique identifier (internal_record_id, student_id, or email). Records are never matched by student name alone.'
        );
      }

      // Check Protected Identifier modification attempts during spreadsheet upload
      if (matchedStu) {
        if (rowStudentId && rowStudentId !== matchedStu.student_id.toUpperCase()) {
          warnings.push(
            `Protected field student_id ("${matchedStu.student_id}" → "${rowStudentId}") ignored in bulk sheet. Use the Privileged ID/Email Change tab.`
          );
        }
        if (rowEmail && rowEmail !== matchedStu.email.toLowerCase()) {
          warnings.push(
            `Protected field email ("${matchedStu.email}" → "${rowEmail}") ignored in bulk sheet. Use the Privileged ID/Email Change tab.`
          );
        }
      }

      // Check Stale Data / Concurrent Edit Conflict
      const exportedUpdatedAt = normalized['exported_updated_at'] || '';
      const hasStaleConflict = Boolean(
        matchedStu &&
          exportedUpdatedAt &&
          matchedStu.updated_at &&
          exportedUpdatedAt !== matchedStu.updated_at
      );
      if (hasStaleConflict && matchedStu) {
        warnings.push(
          `Concurrent edit detected: DB updated_at (${matchedStu.updated_at}) is newer than sheet export (${exportedUpdatedAt}).`
        );
      }

      const diffs: BulkStudentFieldDiff[] = [];

      if (matchedStu) {
        EDITABLE_COLUMNS.forEach((col) => {
          if (!(col.key in normalized)) return;
          const rawCell = normalized[col.key];
          const oldVal = getStudentFieldValue(matchedStu!, col.key);

          // Blank cell protection: do not erase existing values unless explicit [CLEAR] or toggle enabled
          if (rawCell === '') {
            if (allowBlankCellsToClearOptional && col.optionalClearable && oldVal !== '') {
              diffs.push({
                field: col.key,
                label: col.label,
                old_value: oldVal,
                new_value: '',
                is_cleared: true,
              });
            }
            return;
          }

          if (rawCell.toUpperCase() === '[CLEAR]') {
            if (col.required) {
              errors.push(`Cannot clear required field "${col.label}".`);
            } else if (oldVal !== '') {
              diffs.push({
                field: col.key,
                label: col.label,
                old_value: oldVal,
                new_value: '',
                is_cleared: true,
              });
            }
            return;
          }

          if (rawCell !== oldVal) {
            if ((col.key === 'date_of_birth' || col.key === 'admission_date') && !isValidDateYYYYMMDD(rawCell)) {
              errors.push(`Invalid ${col.label} "${rawCell}" (must be YYYY-MM-DD).`);
            }
            if ((col.key === 'phone' || col.key === 'guardian_phone') && !isValidPhone(rawCell)) {
              errors.push(`Invalid ${col.label} "${rawCell}".`);
            }
            if (col.key === 'gpa' && (isNaN(Number(rawCell)) || Number(rawCell) < 0 || Number(rawCell) > 4.0)) {
              errors.push(`Invalid GPA "${rawCell}" (0.0 - 4.0).`);
            }
            diffs.push({
              field: col.key,
              label: col.label,
              old_value: oldVal,
              new_value: rawCell,
            });
          }
        });
      } else {
        // Unmatched row validation
        if (excelOperationMode === 'import_new') {
          if (!rowStudentId) errors.push('Missing required student_id for new student.');
          if (!normalized['first_name']) errors.push('Missing required first_name for new student.');
          if (!rowEmail || !isValidEmail(rowEmail)) errors.push('Missing or invalid email for new student.');
          if (!normalized['department']) errors.push('Missing required department for new student.');
          if (!normalized['course']) errors.push('Missing required course for new student.');
        } else {
          warnings.push(
            'No matching student found by ID/Email. Row will be skipped in "Update Existing Students" mode.'
          );
        }
      }

      if (errors.length > 0) {
        matchType = 'invalid';
      }

      return {
        rowNumber: idx + 2,
        matchType,
        matchedStudent: matchedStu,
        rawRow: normalized,
        diffs,
        errors,
        warnings,
        hasStaleConflict,
        forceApplyOnConflict: true,
      };
    });

    setExcelPreviewRows(previews);
  };

  const handleConfirmExcelBulkApply = async () => {
    if (excelPreviewRows.length === 0) return;
    setIsCommitting(true);
    try {
      const updates: {
        student_doc_id: string;
        diffs: BulkStudentFieldDiff[];
        previous_updated_at?: string;
      }[] = [];
      const newStudents: StudentImportRowData[] = [];
      const unchangedRecords: {
        student_doc_id: string;
        student_id: string;
        student_name: string;
        email: string;
        department: string;
        course: string;
        semester: string;
      }[] = [];
      const skippedRecords: {
        student_id: string;
        student_name: string;
        email: string;
        department?: string;
        course?: string;
        semester?: string;
        reason: string;
      }[] = [];
      const failedRecords: {
        student_id: string;
        student_name: string;
        email: string;
        error: string;
      }[] = [];

      excelPreviewRows.forEach((row) => {
        const displayName =
          row.matchedStudent?.name ||
          `${row.rawRow['first_name'] || ''} ${row.rawRow['last_name'] || ''}`.trim() ||
          'Unknown';
        const displayId = row.matchedStudent?.student_id || row.rawRow['student_id'] || `ROW-${row.rowNumber}`;
        const displayEmail = row.matchedStudent?.email || row.rawRow['email'] || '';

        if (row.errors.length > 0) {
          failedRecords.push({
            student_id: displayId,
            student_name: displayName,
            email: displayEmail,
            error: row.errors.join('; '),
          });
          return;
        }

        if (row.matchedStudent) {
          if (row.hasStaleConflict && !row.forceApplyOnConflict) {
            skippedRecords.push({
              student_id: row.matchedStudent.student_id,
              student_name: row.matchedStudent.name,
              email: row.matchedStudent.email,
              department: row.matchedStudent.department,
              course: row.matchedStudent.course || row.matchedStudent.program,
              semester: row.matchedStudent.semester,
              reason: 'Skipped due to concurrent edit conflict (Kept current DB value).',
            });
            return;
          }
          if (row.diffs.length > 0) {
            updates.push({
              student_doc_id: row.matchedStudent.id,
              diffs: row.diffs,
              previous_updated_at: row.matchedStudent.updated_at,
            });
          } else {
            unchangedRecords.push({
              student_doc_id: row.matchedStudent.id,
              student_id: row.matchedStudent.student_id,
              student_name: row.matchedStudent.name,
              email: row.matchedStudent.email,
              department: row.matchedStudent.department,
              course: row.matchedStudent.course || row.matchedStudent.program,
              semester: row.matchedStudent.semester,
            });
          }
        } else {
          if (excelOperationMode === 'import_new') {
            newStudents.push({
              row_number: row.rowNumber,
              student_id: row.rawRow['student_id'] || '',
              first_name: row.rawRow['first_name'] || '',
              last_name: row.rawRow['last_name'] || '',
              email: row.rawRow['email'] || '',
              phone: row.rawRow['phone'] || '',
              date_of_birth: row.rawRow['date_of_birth'] || '2005-06-15',
              gender: row.rawRow['gender'] || 'Not Specified',
              department: row.rawRow['department'] || 'School of Computing',
              course: row.rawRow['course'] || 'B.S. in Computer Science & Artificial Intelligence',
              semester: row.rawRow['semester'] || 'Semester 1 (Freshman)',
              academic_year: row.rawRow['academic_year'] || '2026-2027',
              admission_date: row.rawRow['admission_date'] || '2026-09-01',
              guardian_name: row.rawRow['guardian_name'] || '',
              guardian_phone: row.rawRow['guardian_phone'] || '',
              address: row.rawRow['address'] || '',
              enrollment_status: row.rawRow['enrollment_status'] || 'Enrolled',
            });
          } else {
            skippedRecords.push({
              student_id: displayId,
              student_name: displayName,
              email: displayEmail,
              reason: 'Unmatched student ID/Email skipped in Update Existing mode.',
            });
          }
        }
      });

      const job = await executeBulkStudentEdit({
        source_mode: 'excel_upload',
        operation_mode: excelOperationMode,
        file_name: uploadedFileName || 'Uploaded_Sheet.xlsx',
        reason: excelCommitReason.trim() || `Excel bulk correction (${uploadedFileName})`,
        updates,
        new_students: newStudents,
        unchanged_records: unchangedRecords,
        skipped_records: skippedRecords,
        failed_records: failedRecords,
      });

      if (job) {
        setLastCompletedJob(job);
        setExcelPreviewRows([]);
      }
    } finally {
      setIsCommitting(false);
    }
  };

  const downloadJobReport = (job: BulkStudentEditJob, format: 'CSV' | 'PDF') => {
    const headers = [
      'Job Code',
      'Student ID',
      'Student Name',
      'Email',
      'Department',
      'Outcome',
      'Changed Fields (Old -> New)',
      'Notes / Errors',
    ];
    const rows = job.records.map((r) => [
      job.job_code,
      r.student_id,
      r.student_name,
      r.email,
      r.department,
      r.outcome,
      r.diffs.map((d) => `${d.label}: "${d.old_value}" -> "${d.new_value}"`).join(' | ') || 'None',
      r.error_message || 'Verified',
    ]);

    if (format === 'CSV') {
      exportReportToCSV({
        filename: `${job.job_code}_Bulk_Edit_Audit_Report.csv`,
        headers,
        rows,
      });
    } else {
      exportReportToPDF({
        filename: `${job.job_code}_Bulk_Edit_Audit_Report.pdf`,
        title: `Bulk Student Data Correction & Audit Report (${job.job_code})`,
        subtitle: `Mode: ${job.source_mode.toUpperCase()} (${job.operation_mode}) · Reason: ${job.reason}`,
        generatedBy: `${job.actor_name} (${job.actor_role.toUpperCase()})`,
        summaryItems: [
          { label: 'Updated Records', value: String(job.updated_count) },
          { label: 'Created Records', value: String(job.created_count) },
          { label: 'Unchanged', value: String(job.unchanged_count) },
          { label: 'Skipped / Failed', value: `${job.skipped_count} / ${job.failed_count}` },
        ],
        headers,
        rows,
      });
    }
  };

  // Mode 4: Privileged Identifier Submit
  const selectedPrivStudent = useMemo(
    () => students.find((s) => s.id === privTargetStudentId) || students[0],
    [students, privTargetStudentId]
  );

  const handlePrivilegedIdentifierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPrivStudent) return;
    const res = await changeStudentProtectedIdentifier({
      student_doc_id: selectedPrivStudent.id,
      new_student_id: privNewStudentCode.trim() || undefined,
      new_email: privNewEmail.trim() || undefined,
      reason: privReason.trim() || 'Authorized identifier correction',
    });
    setPrivResultMessage({
      type: res.success ? 'success' : 'error',
      text: res.message,
    });
    if (res.success) {
      setPrivNewStudentCode('');
      setPrivNewEmail('');
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Top Module Header & Sub-View Navigation */}
      <div className="bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9E1B34]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                Authorized Bulk Student Data Management · Org: {activeOrganizationId}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#141413] mt-1 tracking-tight">
              Bulk Student Data Editing, Correction & Audit System
            </h1>
            <p className="text-xs sm:text-sm text-[#635E56] mt-1">
              Edit multiple students simultaneously in-table, apply mass single-field updates, or run the 9-step Excel/CSV download–correct–upload workflow with field-level diff previews and rollback protection.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportDatasetForCorrection('XLSX', false)}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] hover:bg-[#F3EFEA] flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Export Filtered (.XLSX)</span>
            </button>
            <button
              type="button"
              onClick={() => exportDatasetForCorrection('CSV', false)}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] hover:bg-[#F3EFEA] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[#9E1B34]" />
              <span>Export Filtered (.CSV)</span>
            </button>
          </div>
        </div>

        {/* 5 Workflow Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E6E1DA]">
          {(
            [
              {
                id: 'inline_grid',
                label: '1. Inline Editable Table',
                icon: Table,
                badge: computedInlineDiffs.length > 0 ? `${computedInlineDiffs.length} edited` : undefined,
              },
              {
                id: 'mass_update',
                label: '2. Mass Column / Field Update',
                icon: Edit3,
                badge: selectedStudentIds.length > 0 ? `${selectedStudentIds.length} selected` : undefined,
              },
              {
                id: 'excel_workflow',
                label: '3. Excel / CSV Correction Workflow',
                icon: FileSpreadsheet,
              },
              {
                id: 'privileged_id_change',
                label: '4. Protected ID / Email Change',
                icon: KeyRound,
              },
              {
                id: 'audit_rollback',
                label: `5. Audit Logs & Rollback (${bulkStudentEditJobs.length})`,
                icon: History,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = bulkEditSubView === tab.id;
            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => setBulkEditSubView(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
                  active
                    ? 'bg-[#9E1B34] text-white shadow-xs'
                    : 'bg-[#FAF8F5] text-[#141413] border border-[#E6E1DA] hover:bg-[#F3EFEA]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {'badge' in tab && tab.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                      active ? 'bg-white text-[#9E1B34]' : 'bg-[#9E1B34]/10 text-[#9E1B34]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Shared Search & Cohort Filter Bar (Shown on Inline Grid, Mass Update, and Excel Workflow) */}
      {(bulkEditSubView === 'inline_grid' ||
        bulkEditSubView === 'mass_update' ||
        bulkEditSubView === 'excel_workflow') && (
        <div className="bg-white border border-[#E6E1DA] rounded-xl p-4 shadow-xs space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="lg:col-span-2 relative">
              <Search className="w-3.5 h-3.5 text-[#635E56] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search ID, name, email, guardian, phone, address..."
                className="w-full text-xs border border-[#E6E1DA] rounded-lg pl-8 pr-3 py-2 bg-[#FAF8F5] focus:bg-white focus:outline-none focus:border-[#9E1B34]"
              />
            </div>

            <select
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs border border-[#E6E1DA] rounded-lg px-2.5 py-2 bg-[#FAF8F5]"
            >
              <option value="ALL">All Departments</option>
              <option value="School of Computing">School of Computing</option>
              <option value="School of Engineering">School of Engineering</option>
              <option value="School of Life Sciences">School of Life Sciences</option>
              <option value="School of Management">School of Management</option>
            </select>

            <select
              value={semesterFilter}
              onChange={(e) => {
                setSemesterFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs border border-[#E6E1DA] rounded-lg px-2.5 py-2 bg-[#FAF8F5]"
            >
              <option value="ALL">All Semesters</option>
              <option value="Semester 1 (Freshman)">Semester 1 (Freshman)</option>
              <option value="Semester 2 (Graduate)">Semester 2 (Graduate)</option>
              <option value="Semester 3 (Sophomore)">Semester 3 (Sophomore)</option>
              <option value="Semester 5 (Junior)">Semester 5 (Junior)</option>
              <option value="Semester 7 (Senior)">Semester 7 (Senior)</option>
              <option value="Semester 1 (Executive)">Semester 1 (Executive)</option>
            </select>

            <select
              value={academicYearFilter}
              onChange={(e) => {
                setAcademicYearFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs border border-[#E6E1DA] rounded-lg px-2.5 py-2 bg-[#FAF8F5]"
            >
              <option value="ALL">All Academic Years</option>
              <option value="2026-2027">2026-2027</option>
              <option value="2025-2026">2025-2026</option>
              <option value="2024-2025">2024-2025</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs border border-[#E6E1DA] rounded-lg px-2.5 py-2 bg-[#FAF8F5]"
            >
              <option value="ALL">All Enrollment Statuses</option>
              <option value="Enrolled">Enrolled</option>
              <option value="Graduated">Graduated</option>
              <option value="Probation">Probation</option>
              <option value="On Leave">On Leave</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6E1DA] text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={toggleSelectAllFiltered}
                className="font-semibold text-[#141413] hover:text-[#9E1B34] flex items-center gap-1.5"
              >
                {allFilteredSelected ? (
                  <CheckSquare className="w-4 h-4 text-[#9E1B34]" />
                ) : (
                  <Square className="w-4 h-4 text-[#635E56]" />
                )}
                <span>
                  {allFilteredSelected
                    ? `Deselect All Filtered (${filteredStudents.length})`
                    : `Select All Filtered (${filteredStudents.length})`}
                </span>
              </button>

              <span className="text-[#635E56]">|</span>
              <span className="font-mono text-[#141413]">
                Selected: <strong>{selectedStudentIds.length}</strong> of {students.length} total students
              </span>
              {selectedStudentIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedStudentIds([])}
                  className="text-[#9E1B34] font-semibold hover:underline"
                >
                  Clear Selection
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[#635E56]">Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="border border-[#E6E1DA] rounded px-2 py-1 text-xs font-mono bg-[#FAF8F5]"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 1: INLINE EDITABLE STUDENT DATASET TABLE
         ===================================================================== */}
      {bulkEditSubView === 'inline_grid' && (
        <div className="bg-white border border-[#E6E1DA] rounded-xl shadow-xs overflow-hidden">
          {/* Dirty Session Bar */}
          <div className="p-4 bg-[#FAF8F5] border-b border-[#E6E1DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#141413]">
                Direct Inline Spreadsheet Grid
              </span>
              <span className="px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold bg-amber-100 text-amber-900">
                {computedInlineDiffs.length} Student(s) Modified ·{' '}
                {computedInlineDiffs.reduce((s, x) => s + x.diffs.length, 0)} Field Change(s)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedStudentIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkEditSubView('mass_update')}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#181114] text-white hover:bg-black flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Mass Update {selectedStudentIds.length} Selected</span>
                </button>
              )}
              {computedInlineDiffs.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={cancelAllInlineEdits}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E6E1DA] bg-white text-[#635E56] hover:text-[#141413] flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Cancel / Undo All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsInlinePreviewModalOpen(true)}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#9E1B34] text-white hover:bg-[#82152A] flex items-center gap-1.5 shadow-xs"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview & Save {computedInlineDiffs.length} Update(s)</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Scrollable Editable Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1650px]">
              <thead className="bg-[#181114] text-white text-[11px] uppercase">
                <tr>
                  <th className="py-2.5 px-3 w-10">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      className="rounded border-white/30 text-[#9E1B34]"
                    />
                  </th>
                  <th className="py-2.5 px-3 font-semibold sticky left-0 bg-[#181114] z-10">
                    Student ID (Locked)
                  </th>
                  <th className="py-2.5 px-3 font-semibold">First Name *</th>
                  <th className="py-2.5 px-3 font-semibold">Last Name *</th>
                  <th className="py-2.5 px-3 font-semibold">Email (Locked)</th>
                  <th className="py-2.5 px-3 font-semibold">Phone *</th>
                  <th className="py-2.5 px-3 font-semibold">Department *</th>
                  <th className="py-2.5 px-3 font-semibold">Course / Program *</th>
                  <th className="py-2.5 px-3 font-semibold">Semester *</th>
                  <th className="py-2.5 px-3 font-semibold">Academic Year *</th>
                  <th className="py-2.5 px-3 font-semibold">DOB</th>
                  <th className="py-2.5 px-3 font-semibold">Gender</th>
                  <th className="py-2.5 px-3 font-semibold">Guardian Name</th>
                  <th className="py-2.5 px-3 font-semibold">Guardian Phone</th>
                  <th className="py-2.5 px-3 font-semibold">Address</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1DA] text-xs">
                {paginatedStudents.map((stu) => {
                  const isRowSelected = selectedStudentIds.includes(stu.id);
                  const rowEdits = inlineEdits[stu.id] || {};
                  const isRowDirty = Object.keys(rowEdits).length > 0;

                  const renderCell = (fieldKey: string, widthClass = 'w-36') => {
                    const colCfg = EDITABLE_COLUMNS.find((c) => c.key === fieldKey)!;
                    const originalVal = getStudentFieldValue(stu, fieldKey);
                    const currentVal =
                      rowEdits[fieldKey] !== undefined ? rowEdits[fieldKey] : originalVal;
                    const isDirty =
                      rowEdits[fieldKey] !== undefined && rowEdits[fieldKey] !== originalVal;

                    return (
                      <td
                        key={fieldKey}
                        className={`py-2 px-2 align-top ${
                          isDirty ? 'bg-amber-50/90' : ''
                        }`}
                      >
                        <div className={widthClass}>
                          {colCfg.type === 'select' && colCfg.options ? (
                            <select
                              value={currentVal}
                              onChange={(e) =>
                                handleInlineCellChange(stu, fieldKey, e.target.value)
                              }
                              className={`w-full text-xs rounded px-2 py-1 border ${
                                isDirty
                                  ? 'border-amber-500 bg-white font-semibold text-[#141413]'
                                  : 'border-[#E6E1DA] bg-[#FAF8F5] text-[#141413]'
                              }`}
                            >
                              {!colCfg.options.includes(currentVal) && currentVal && (
                                <option value={currentVal}>{currentVal}</option>
                              )}
                              {colCfg.options.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type={colCfg.type === 'number' ? 'number' : 'text'}
                              step={colCfg.type === 'number' ? '0.01' : undefined}
                              value={currentVal}
                              onChange={(e) =>
                                handleInlineCellChange(stu, fieldKey, e.target.value)
                              }
                              className={`w-full text-xs rounded px-2 py-1 border ${
                                isDirty
                                  ? 'border-amber-500 bg-white font-semibold text-[#141413]'
                                  : 'border-[#E6E1DA] bg-[#FAF8F5] text-[#141413]'
                              }`}
                            />
                          )}
                          {isDirty && (
                            <div className="flex items-center justify-between gap-1 mt-1 text-[10px] text-amber-900">
                              <span className="truncate max-w-[110px]" title={`Was: ${originalVal}`}>
                                was: {originalVal || '(blank)'}
                              </span>
                              <button
                                type="button"
                                onClick={() => undoSingleCellEdit(stu.id, fieldKey)}
                                className="text-[#9E1B34] font-bold hover:underline shrink-0"
                              >
                                Undo
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    );
                  };

                  return (
                    <tr
                      key={stu.id}
                      className={`${
                        isRowDirty
                          ? 'bg-amber-50/30'
                          : isRowSelected
                          ? 'bg-[#9E1B34]/5'
                          : 'hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <td className="py-2.5 px-3 align-top">
                        <input
                          type="checkbox"
                          checked={isRowSelected}
                          onChange={() => toggleSelectSingle(stu.id)}
                          className="rounded border-[#E6E1DA] text-[#9E1B34] mt-1"
                        />
                      </td>
                      <td className="py-2.5 px-3 align-top sticky left-0 bg-white z-10 border-r border-[#E6E1DA]">
                        <div className="font-mono font-bold text-[#141413] whitespace-nowrap">
                          {stu.student_id}
                        </div>
                        <div className="text-[10px] font-mono text-[#635E56]">
                          Doc: {stu.id}
                        </div>
                      </td>
                      {renderCell('first_name', 'w-28')}
                      {renderCell('last_name', 'w-28')}
                      <td className="py-2.5 px-3 align-top">
                        <div className="font-mono text-xs text-[#635E56] w-44 truncate" title={stu.email}>
                          {stu.email}
                        </div>
                      </td>
                      {renderCell('phone', 'w-36')}
                      {renderCell('department', 'w-44')}
                      {renderCell('course', 'w-56')}
                      {renderCell('semester', 'w-40')}
                      {renderCell('academic_year', 'w-28')}
                      {renderCell('date_of_birth', 'w-28')}
                      {renderCell('gender', 'w-28')}
                      {renderCell('guardian_name', 'w-36')}
                      {renderCell('guardian_phone', 'w-36')}
                      {renderCell('address', 'w-48')}
                      {renderCell('enrollment_status', 'w-32')}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="p-3.5 bg-[#FAF8F5] border-t border-[#E6E1DA] flex items-center justify-between text-xs">
            <span className="text-[#635E56] font-mono">
              Showing page {currentPage} of {totalPages} ({filteredStudents.length} filtered records)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-[#E6E1DA] bg-white disabled:opacity-40 font-semibold"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded border border-[#E6E1DA] bg-white disabled:opacity-40 font-semibold"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 2: MASS MULTI-COLUMN / SINGLE-FIELD UPDATE
         ===================================================================== */}
      {bulkEditSubView === 'mass_update' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs space-y-4">
            <div className="border-b border-[#E6E1DA] pb-3">
              <h2 className="text-base font-bold text-[#141413]">
                Mass Single-Field / Multi-Column Updater
              </h2>
              <p className="text-xs text-[#635E56] mt-0.5">
                Check only the specific columns you want to update for the{' '}
                <strong>{massTargetStudents.length} selected student(s)</strong>. Unchecked columns remain untouched.
              </p>
            </div>

            {massTargetStudents.length === 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex items-center justify-between">
                <span>No students are currently selected.</span>
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  className="px-2.5 py-1 rounded bg-[#9E1B34] text-white font-semibold"
                >
                  Select All {filteredStudents.length} Filtered Students
                </button>
              </div>
            )}

            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {EDITABLE_COLUMNS.filter((c) =>
                [
                  'department',
                  'course',
                  'semester',
                  'academic_year',
                  'enrollment_status',
                  'advisor',
                  'guardian_phone',
                  'address',
                  'dorm_room',
                ].includes(c.key)
              ).map((col) => {
                const enabled = Boolean(massFieldsEnabled[col.key]);
                const clearChecked = Boolean(massFieldClearFlags[col.key]);
                return (
                  <div
                    key={col.key}
                    className={`p-3 rounded-lg border transition-all ${
                      enabled
                        ? 'border-[#9E1B34] bg-[#9E1B34]/5'
                        : 'border-[#E6E1DA] bg-[#FAF8F5]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 text-xs font-bold text-[#141413] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) =>
                            setMassFieldsEnabled((prev) => ({
                              ...prev,
                              [col.key]: e.target.checked,
                            }))
                          }
                          className="rounded border-[#E6E1DA] text-[#9E1B34]"
                        />
                        <span>Update {col.label}</span>
                      </label>

                      {enabled && col.optionalClearable && (
                        <label className="flex items-center gap-1 text-[11px] font-medium text-[#9E1B34] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={clearChecked}
                            onChange={(e) =>
                              setMassFieldClearFlags((prev) => ({
                                ...prev,
                                [col.key]: e.target.checked,
                              }))
                            }
                            className="rounded border-[#E6E1DA] text-[#9E1B34]"
                          />
                          <span>Explicitly Clear Field</span>
                        </label>
                      )}
                    </div>

                    {enabled && !clearChecked && (
                      <div className="mt-2">
                        {col.type === 'select' && col.options ? (
                          <select
                            value={massFieldValues[col.key] || col.options[0]}
                            onChange={(e) =>
                              setMassFieldValues((prev) => ({
                                ...prev,
                                [col.key]: e.target.value,
                              }))
                            }
                            className="w-full text-xs border border-[#E6E1DA] rounded-lg px-2.5 py-1.5 bg-white"
                          >
                            {col.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={massFieldValues[col.key] || ''}
                            onChange={(e) =>
                              setMassFieldValues((prev) => ({
                                ...prev,
                                [col.key]: e.target.value,
                              }))
                            }
                            placeholder={`Enter new ${col.label}...`}
                            className="w-full text-xs border border-[#E6E1DA] rounded-lg px-2.5 py-1.5 bg-white"
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#E6E1DA] space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Audit Reason / Comment *
                </label>
                <input
                  type="text"
                  value={massUpdateReason}
                  onChange={(e) => setMassUpdateReason(e.target.value)}
                  className="w-full text-xs border border-[#E6E1DA] rounded-lg px-3 py-2"
                />
              </div>

              <button
                type="button"
                disabled={
                  isCommitting ||
                  computedMassUpdatePreview.filter((x) => x.diffs.length > 0).length === 0
                }
                onClick={handleCommitMassUpdate}
                className="w-full py-2.5 rounded-lg text-xs font-bold bg-[#9E1B34] text-white hover:bg-[#82152A] disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>
                  Apply Mass Update to{' '}
                  {computedMassUpdatePreview.filter((x) => x.diffs.length > 0).length} Student(s)
                </span>
              </button>
            </div>
          </div>

          {/* Live Before / After Comparison Table */}
          <div className="lg:col-span-7 bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#141413]">
                  Pre-Commit Mass Update Diff Preview
                </h3>
                <p className="text-xs text-[#635E56]">
                  Review exact Old Value → Proposed New Value comparisons before saving.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded text-xs font-mono font-bold bg-amber-100 text-amber-900">
                {computedMassUpdatePreview.filter((x) => x.diffs.length > 0).length} Will Change
              </span>
            </div>

            <div className="border border-[#E6E1DA] rounded-xl overflow-hidden max-h-[500px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#181114] text-white text-[11px] uppercase sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Student</th>
                    <th className="py-2.5 px-3 font-semibold">Proposed Field Changes (Old → New)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA] text-xs">
                  {computedMassUpdatePreview.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="py-10 text-center text-[#635E56]">
                        Select students and enable at least one field on the left to preview changes.
                      </td>
                    </tr>
                  ) : (
                    computedMassUpdatePreview.map(({ student, diffs }) => (
                      <tr key={student.id} className="hover:bg-[#FAF8F5]">
                        <td className="py-2.5 px-3 align-top w-56">
                          <div className="font-semibold text-[#141413]">{student.name}</div>
                          <div className="text-[11px] font-mono text-[#635E56]">
                            {student.student_id} · {student.department}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          {diffs.length === 0 ? (
                            <span className="text-[#635E56] italic">
                              Unchanged (already matches target values)
                            </span>
                          ) : (
                            <div className="space-y-1">
                              {diffs.map((d) => (
                                <div
                                  key={d.field}
                                  className="flex flex-wrap items-center gap-1.5 text-xs bg-amber-50/70 border border-amber-200 rounded px-2 py-1"
                                >
                                  <span className="font-semibold text-[#141413]">{d.label}:</span>
                                  <span className="line-through text-red-700 font-mono">
                                    {d.old_value || '(empty)'}
                                  </span>
                                  <ArrowRight className="w-3 h-3 text-[#635E56]" />
                                  <span className="font-bold text-emerald-800 font-mono">
                                    {d.is_cleared ? '[CLEARED]' : d.new_value}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 3: 9-STEP EXCEL / CSV DOWNLOAD-EDIT-UPLOAD WORKFLOW
         ===================================================================== */}
      {bulkEditSubView === 'excel_workflow' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Step 1 & 2 Card */}
            <div className="bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <span className="px-2 py-0.5 rounded bg-[#9E1B34]/10 text-[#9E1B34] text-[11px] font-bold uppercase">
                  Steps 1 – 3 · Export & Offline Edit
                </span>
                <h3 className="text-base font-bold text-[#141413]">
                  Download Current Student Dataset
                </h3>
                <p className="text-xs text-[#635E56]">
                  Export filtered or selected students with their immutable <code className="font-mono">internal_record_id</code> and <code className="font-mono">student_id</code>. Edit fields in Excel/CSV outside the ERP.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => exportDatasetForCorrection('XLSX', false)}
                  className="flex-1 py-2 px-3 rounded-lg text-xs font-semibold bg-[#181114] text-white hover:bg-black flex items-center justify-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Download Excel (.XLSX)</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportDatasetForCorrection('CSV', false)}
                  className="flex-1 py-2 px-3 rounded-lg text-xs font-semibold border border-[#E6E1DA] bg-[#FAF8F5] text-[#141413] hover:bg-[#F3EFEA] flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download CSV</span>
                </button>
              </div>
            </div>

            {/* Step 4 & 5 Card */}
            <div className="bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <span className="px-2 py-0.5 rounded bg-[#9E1B34]/10 text-[#9E1B34] text-[11px] font-bold uppercase">
                  Steps 4 – 5 · Mode & Safe Matching
                </span>
                <h3 className="text-base font-bold text-[#141413]">
                  Select Operation Mode & Blank Policy
                </h3>
                <div className="space-y-2 pt-1">
                  <label className="flex items-start gap-2 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="excelMode"
                      checked={excelOperationMode === 'update_existing'}
                      onChange={() => setExcelOperationMode('update_existing')}
                      className="mt-0.5 text-[#9E1B34]"
                    />
                    <div>
                      <div className="font-bold text-[#141413]">
                        Mode A: Update Existing Students (Default)
                      </div>
                      <div className="text-[11px] text-[#635E56]">
                        Matches by internal ID / student_id. Never creates duplicate records.
                      </div>
                    </div>
                  </label>
                  <label className="flex items-start gap-2 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="excelMode"
                      checked={excelOperationMode === 'import_new'}
                      onChange={() => setExcelOperationMode('import_new')}
                      className="mt-0.5 text-[#9E1B34]"
                    />
                    <div>
                      <div className="font-bold text-[#141413]">
                        Mode B: Update + Import New Unmatched Rows
                      </div>
                      <div className="text-[11px] text-[#635E56]">
                        Creates new student profiles for valid unmatched rows.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#141413] pt-2 border-t border-[#E6E1DA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowBlankCellsToClearOptional}
                  onChange={(e) => setAllowBlankCellsToClearOptional(e.target.checked)}
                  className="rounded border-[#E6E1DA] text-[#9E1B34]"
                />
                <span>Allow blank cells to clear optional fields (otherwise use [CLEAR])</span>
              </label>
            </div>

            {/* Step 6 – 9 Upload Dropzone Card */}
            <div className="bg-white border-2 border-dashed border-[#9E1B34]/40 rounded-xl p-5 shadow-xs flex flex-col items-center justify-center text-center space-y-3">
              <Upload className="w-8 h-8 text-[#9E1B34]" />
              <div>
                <h3 className="text-sm font-bold text-[#141413]">
                  Upload Corrected Excel (.XLSX) or CSV File
                </h3>
                <p className="text-xs text-[#635E56] mt-0.5">
                  Automatic ID matching, Old vs. New comparison & validation before commit.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleSpreadsheetUpload(file);
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-[#9E1B34] text-white hover:bg-[#82152A]"
              >
                Choose Corrected File (.XLSX / .CSV)
              </button>
              {uploadedFileName && (
                <div className="text-[11px] font-mono text-emerald-800 font-semibold">
                  Loaded: {uploadedFileName}
                </div>
              )}
            </div>
          </div>

          {/* Step 6, 7 & 8: Comparison Preview & Validation Results */}
          {excelPreviewRows.length > 0 && (
            <div className="bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E6E1DA] pb-4">
                <div>
                  <h2 className="text-base font-bold text-[#141413]">
                    Steps 6 – 8: Old vs. New Value Comparison & Validation Preview ({uploadedFileName})
                  </h2>
                  <p className="text-xs text-[#635E56]">
                    Records matched strictly by <code className="font-mono">internal_record_id</code> or verified <code className="font-mono">student_id</code>. Review diffs before applying.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={excelCommitReason}
                    onChange={(e) => setExcelCommitReason(e.target.value)}
                    placeholder="Enter audit reason..."
                    className="text-xs border border-[#E6E1DA] rounded-lg px-3 py-1.5 w-64"
                  />
                  <button
                    type="button"
                    onClick={() => setExcelPreviewRows([])}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E6E1DA] text-[#635E56]"
                  >
                    Cancel Session
                  </button>
                  <button
                    type="button"
                    disabled={isCommitting}
                    onClick={handleConfirmExcelBulkApply}
                    className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#9E1B34] text-white hover:bg-[#82152A] flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirm & Apply Valid Changes</span>
                  </button>
                </div>
              </div>

              <div className="border border-[#E6E1DA] rounded-xl overflow-hidden max-h-[460px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#181114] text-white text-[11px] uppercase sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Row</th>
                      <th className="py-2.5 px-3 font-semibold">Matched Student & ID</th>
                      <th className="py-2.5 px-3 font-semibold">Match Status</th>
                      <th className="py-2.5 px-3 font-semibold">Old Value → Proposed New Value</th>
                      <th className="py-2.5 px-3 font-semibold">Validation / Conflict Resolution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E1DA] text-xs">
                    {excelPreviewRows.map((r, idx) => (
                      <tr key={r.rowNumber} className="hover:bg-[#FAF8F5]">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#635E56]">
                          #{r.rowNumber}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#141413]">
                            {r.matchedStudent?.name ||
                              `${r.rawRow['first_name'] || ''} ${r.rawRow['last_name'] || ''}`.trim() ||
                              'Unidentified'}
                          </div>
                          <div className="text-[11px] font-mono text-[#635E56]">
                            {r.matchedStudent?.student_id || r.rawRow['student_id'] || 'No ID'} ·{' '}
                            {r.matchedStudent?.email || r.rawRow['email'] || 'No Email'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              r.matchType === 'invalid'
                                ? 'bg-red-100 text-red-800'
                                : r.matchedStudent
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-blue-50 text-blue-800 border border-blue-200'
                            }`}
                          >
                            {r.matchType.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          {r.diffs.length === 0 ? (
                            <span className="text-[#635E56] italic">
                              {r.matchedStudent ? 'All fields unchanged' : 'New / Unmatched row'}
                            </span>
                          ) : (
                            <div className="space-y-1">
                              {r.diffs.map((d) => (
                                <div
                                  key={d.field}
                                  className="flex flex-wrap items-center gap-1.5 bg-amber-50 border border-amber-200 rounded px-2 py-1"
                                >
                                  <span className="font-semibold text-[#141413]">{d.label}:</span>
                                  <span className="line-through text-red-700 font-mono">
                                    {d.old_value || '(blank)'}
                                  </span>
                                  <ArrowRight className="w-3 h-3 text-[#635E56]" />
                                  <span className="font-bold text-emerald-800 font-mono">
                                    {d.is_cleared ? '[CLEARED]' : d.new_value}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 space-y-1">
                          {r.errors.map((err, i) => (
                            <div key={i} className="text-red-700 font-semibold flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{err}</span>
                            </div>
                          ))}
                          {r.warnings.map((w, i) => (
                            <div key={i} className="text-amber-800 text-[11px]">
                              • {w}
                            </div>
                          ))}
                          {r.hasStaleConflict && (
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#9E1B34] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={r.forceApplyOnConflict}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setExcelPreviewRows((prev) =>
                                    prev.map((item, itemIdx) =>
                                      itemIdx === idx
                                        ? { ...item, forceApplyOnConflict: checked }
                                        : item
                                    )
                                  );
                                }}
                                className="rounded border-[#E6E1DA] text-[#9E1B34]"
                              />
                              <span>Force Apply Uploaded Values (Uncheck to Keep DB Value)</span>
                            </label>
                          )}
                          {r.errors.length === 0 && r.warnings.length === 0 && (
                            <span className="text-emerald-700 font-medium flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Validated</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Step 9: Post-Commit Downloadable Report Card */}
          {lastCompletedJob && (
            <div className="bg-emerald-50/70 border border-emerald-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>
                    Step 9 Complete: Bulk Edit Job {lastCompletedJob.job_code} Committed
                  </span>
                </div>
                <p className="text-xs text-emerald-800 font-mono">
                  Updated: {lastCompletedJob.updated_count} · Created: {lastCompletedJob.created_count} · Unchanged: {lastCompletedJob.unchanged_count} · Skipped: {lastCompletedJob.skipped_count} · Failed: {lastCompletedJob.failed_count}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadJobReport(lastCompletedJob, 'CSV')}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-emerald-300 text-emerald-900 hover:bg-emerald-100 flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Download Summary CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadJobReport(lastCompletedJob, 'PDF')}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#9E1B34] text-white hover:bg-[#82152A] flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Summary PDF</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 4: PROTECTED IDENTIFIER CHANGE (STUDENT_ID / EMAIL)
         ===================================================================== */}
      {bulkEditSubView === 'privileged_id_change' && (
        <div className="max-w-3xl mx-auto bg-white border border-[#E6E1DA] rounded-xl p-6 shadow-xs space-y-5">
          <div className="border-b border-[#E6E1DA] pb-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#9E1B34]">
              <KeyRound className="w-4 h-4" />
              <span>Protected Field Security · Super Admin & Principal Authority</span>
            </div>
            <h2 className="text-lg font-bold text-[#141413] mt-1">
              Verified Student Identifier (Student ID / Login Email) Correction
            </h2>
            <p className="text-xs text-[#635E56] mt-1">
              To prevent accidental account breakage during spreadsheet uploads, <code className="font-mono">student_id</code> and institutional <code className="font-mono">email</code> are locked in bulk sheets and can only be modified here with automatic <code className="font-mono">StudentLoginAccount</code> synchronization.
            </p>
          </div>

          {!canManageStudentsAdmin ? (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-900">
              While College Administration Staff can bulk edit academic and contact records, modifying a student's primary <strong>Student ID</strong> or <strong>Login Email</strong> requires <strong>Super Admin</strong> or <strong>Principal</strong> authorization.
            </div>
          ) : (
            <form onSubmit={handlePrivilegedIdentifierSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Select Target Student Record
                </label>
                <select
                  value={privTargetStudentId}
                  onChange={(e) => {
                    setPrivTargetStudentId(e.target.value);
                    setPrivResultMessage(null);
                  }}
                  className="w-full text-xs border border-[#E6E1DA] rounded-lg px-3 py-2 bg-[#FAF8F5]"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.student_id} — {s.name} ({s.email}) · {s.department}
                    </option>
                  ))}
                </select>
              </div>

              {selectedPrivStudent && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF8F5] border border-[#E6E1DA] rounded-xl p-4 text-xs">
                  <div>
                    <div className="text-[#635E56]">Current Student ID</div>
                    <div className="font-mono font-bold text-[#141413] text-sm mt-0.5">
                      {selectedPrivStudent.student_id}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#635E56]">Current Login Email</div>
                    <div className="font-mono font-bold text-[#141413] text-sm mt-0.5">
                      {selectedPrivStudent.email}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    New Student ID (Leave blank to keep current)
                  </label>
                  <input
                    type="text"
                    value={privNewStudentCode}
                    onChange={(e) => setPrivNewStudentCode(e.target.value)}
                    placeholder={selectedPrivStudent?.student_id || 'STU-2026-XXXX'}
                    className="w-full text-xs font-mono border border-[#E6E1DA] rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    New Institutional Email (Leave blank to keep current)
                  </label>
                  <input
                    type="email"
                    value={privNewEmail}
                    onChange={(e) => setPrivNewEmail(e.target.value)}
                    placeholder={selectedPrivStudent?.email || 'student@shivaji.du.ac.in'}
                    className="w-full text-xs font-mono border border-[#E6E1DA] rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Mandatory Verification Reason *
                </label>
                <input
                  type="text"
                  required
                  value={privReason}
                  onChange={(e) => setPrivReason(e.target.value)}
                  className="w-full text-xs border border-[#E6E1DA] rounded-lg px-3 py-2"
                />
              </div>

              {privResultMessage && (
                <div
                  className={`p-3 rounded-lg text-xs font-semibold border ${
                    privResultMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {privResultMessage.text}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-[#9E1B34] text-white hover:bg-[#82152A] flex items-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Verify Uniqueness & Synchronize Identifier</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 5: BULK EDIT AUDIT LOGS & SAFE ROLLBACK
         ===================================================================== */}
      {bulkEditSubView === 'audit_rollback' && (
        <div className="space-y-4">
          {bulkStudentEditJobs.map((job) => {
            const isExpanded = expandedJobId === job.id;
            return (
              <div
                key={job.id}
                className="bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded bg-[#181114] text-white text-xs font-mono font-bold">
                        {job.job_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold ${
                          job.status === 'Rolled Back'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {job.status}
                      </span>
                      <span className="text-xs font-mono text-[#635E56]">
                        {job.timestamp} · By {job.actor_name} ({job.actor_role.toUpperCase()})
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#141413] mt-1.5">
                      Reason: {job.reason}
                    </h3>
                    <div className="text-xs font-mono text-[#635E56] mt-1">
                      Source: {job.source_mode.toUpperCase()} ({job.operation_mode}) · Updated:{' '}
                      <strong className="text-[#141413]">{job.updated_count}</strong> · Created:{' '}
                      <strong className="text-[#141413]">{job.created_count}</strong> · Unchanged:{' '}
                      <strong className="text-[#141413]">{job.unchanged_count}</strong> · Skipped:{' '}
                      <strong className="text-[#141413]">{job.skipped_count}</strong> · Failed:{' '}
                      <strong className="text-[#141413]">{job.failed_count}</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedJobId(isExpanded ? null : job.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413]"
                    >
                      {isExpanded ? 'Hide Field Diffs' : `Inspect ${job.records.length} Record(s)`}
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadJobReport(job, 'CSV')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] flex items-center gap-1"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadJobReport(job, 'PDF')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5 text-[#9E1B34]" />
                      <span>PDF</span>
                    </button>
                    {job.status !== 'Rolled Back' && job.updated_count > 0 && (
                      <button
                        type="button"
                        onClick={() => rollbackBulkStudentEditJob(job.id)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#9E1B34] text-white hover:bg-[#82152A] flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Rollback Job</span>
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="border border-[#E6E1DA] rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-[#FAF8F5] border-b border-[#E6E1DA] text-[11px] uppercase text-[#635E56]">
                        <tr>
                          <th className="py-2 px-3">Student</th>
                          <th className="py-2 px-3">Department / Sem</th>
                          <th className="py-2 px-3">Outcome</th>
                          <th className="py-2 px-3">Field-Level Audit Diff (Old → New)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6E1DA] text-xs">
                        {job.records.map((rec, i) => (
                          <tr key={`${rec.student_id}-${i}`}>
                            <td className="py-2 px-3">
                              <div className="font-semibold text-[#141413]">{rec.student_name}</div>
                              <div className="text-[11px] font-mono text-[#635E56]">
                                {rec.student_id} · {rec.email}
                              </div>
                            </td>
                            <td className="py-2 px-3">
                              <div>{rec.department}</div>
                              <div className="text-[11px] text-[#635E56]">{rec.semester}</div>
                            </td>
                            <td className="py-2 px-3 font-semibold">{rec.outcome}</td>
                            <td className="py-2 px-3">
                              {rec.diffs.length === 0 ? (
                                <span className="text-[#635E56]">
                                  {rec.error_message || 'No field changes'}
                                </span>
                              ) : (
                                <div className="space-y-1">
                                  {rec.diffs.map((d) => (
                                    <div key={d.field} className="font-mono text-[11px]">
                                      <strong className="text-[#141413]">{d.label}:</strong>{' '}
                                      <span className="text-red-700 line-through">
                                        {d.old_value || '(empty)'}
                                      </span>{' '}
                                      →{' '}
                                      <span className="text-emerald-800 font-bold">
                                        {d.new_value || '[CLEARED]'}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pre-Commit Diff Preview Modal for Inline Grid */}
      {isInlinePreviewModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E1DA] rounded-xl max-w-3xl w-full p-5 shadow-xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#141413]">
                  Confirm Inline Bulk Student Changes ({computedInlineDiffs.length} Student Records)
                </h3>
                <p className="text-xs text-[#635E56]">
                  Review all Old Value → Proposed New Value modifications before committing to the database.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsInlinePreviewModalOpen(false)}
                className="p-1 text-[#635E56] hover:text-[#141413]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 border border-[#E6E1DA] rounded-lg divide-y divide-[#E6E1DA]">
              {computedInlineDiffs.map(({ student, diffs, errors }) => (
                <div key={student.id} className="p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#141413]">
                      {student.name} ({student.student_id})
                    </span>
                    <span className="text-[#635E56]">{student.department}</span>
                  </div>
                  <div className="space-y-1">
                    {diffs.map((d) => (
                      <div
                        key={d.field}
                        className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded px-2 py-1 font-mono"
                      >
                        <strong className="text-[#141413]">{d.label}:</strong>
                        <span className="line-through text-red-700">{d.old_value || '(blank)'}</span>
                        <ArrowRight className="w-3 h-3 text-[#635E56]" />
                        <span className="font-bold text-emerald-800">{d.new_value || '[CLEARED]'}</span>
                      </div>
                    ))}
                  </div>
                  {errors.length > 0 && (
                    <div className="text-red-700 font-semibold">
                      Validation Error: {errors.join('; ')}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#141413] mb-1">
                Mandatory Audit Reason / Comment *
              </label>
              <input
                type="text"
                value={inlineCommitReason}
                onChange={(e) => setInlineCommitReason(e.target.value)}
                className="w-full text-xs border border-[#E6E1DA] rounded-lg px-3 py-2"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E6E1DA]">
              <button
                type="button"
                onClick={() => setIsInlinePreviewModalOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E6E1DA] text-[#635E56]"
              >
                Keep Editing
              </button>
              <button
                type="button"
                disabled={
                  isCommitting ||
                  computedInlineDiffs.some((x) => x.errors.length > 0)
                }
                onClick={handleCommitInlineEdits}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#9E1B34] text-white hover:bg-[#82152A] disabled:opacity-50"
              >
                {isCommitting ? 'Saving...' : 'Confirm & Save Bulk Update'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
