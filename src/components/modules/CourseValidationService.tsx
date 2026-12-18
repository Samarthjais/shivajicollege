/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Course Validation Service & Detailed Error Diagnostic View Component
 * for the Bulk Student Import Workflow.
 *
 * Features:
 * 1. Color-coded failure badges ('ID Not Found', 'Course Inactive', 'Department Mismatch',
 *    'Missing Course ID', 'Alias Resolved', 'Verified Active').
 * 2. Filterable diagnostic breakdown by failure type with live row counts.
 * 3. Severity grouping separating Blocking Submission Errors from Department Alignment Warnings.
 * 4. Expandable Row Inspector contrasting Raw CSV Input vs. Central Registry Expectation.
 * 5. One-click inline remediation per failure badge type (including direct RBAC-guarded
 *    Course Reactivation, Department Alignment, Suggested ID Remap, and Missing Course Registration).
 * 6. Filtered diagnostic CSV report export by specific failure reason.
 */

import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  AcademicStructureMode,
  Course,
  DegreeProgram,
  UserRole,
} from '../../types/erp';
import {
  analyzeBulkImportCourseBatch,
  BulkImportCourseBatchAnalysis,
  BulkImportCourseGroupSummary,
  BulkImportCourseRowDiagnostic,
  CourseValidationDiagnosticReason,
  CourseValidationDiagnosticSeverity,
} from '../../services/courseRegistryService';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sparkles,
  ArrowRight,
  Download,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  BookOpen,
  Layers,
  Building2,
  Lock,
  Unlock,
  FileWarning,
  ChevronDown,
  ChevronUp,
  Search,
  Beaker,
} from 'lucide-react';

export interface CourseValidationRowInput {
  row_number: number;
  student_id: string;
  student_name: string;
  raw_course: string;
  raw_department?: string;
  academic_year?: string;
}

export interface CourseValidationServiceProps {
  rows: CourseValidationRowInput[];
  programs: DegreeProgram[];
  courses: Course[];
  validDepartments: string[];
  canEditCourses: boolean;
  currentRole: UserRole;
  actorName: string;
  compactMode?: boolean;
  onRemapCourseForRows: (
    rowNumbers: number[],
    newCourseValue: string,
    newDepartmentValue?: string
  ) => void;
  onCreateDegreeProgram: (program: Omit<DegreeProgram, 'id'>) => DegreeProgram;
  onCreateCourse: (course: Omit<Course, 'id'>) => Course;
  onReactivateCourse?: (entityType: 'program' | 'course', targetId: string) => boolean;
  onLoadDiagnosticFailureBatch?: () => void;
}

type DiagnosticViewTab = 'detailed_diagnostics' | 'group_mapper';

type DiagnosticReasonFilter =
  | 'ALL_ISSUES'
  | 'UNRECOGNIZED_COURSE_ID'
  | 'INACTIVE_OR_ARCHIVED_COURSE'
  | 'DEPARTMENT_COURSE_MISMATCH'
  | 'MISSING_COURSE_ID'
  | 'ALL_ROWS';

type SeverityFilter = 'ALL' | 'blocking_error' | 'alignment_warning' | 'nominal';

type GroupFilterTab = 'ALL' | 'INVALID' | 'INACTIVE' | 'MISMATCH' | 'VALID';

/**
 * Reusable color-coded badge renderer for Course Validation Diagnostic reasons.
 * Enforces WCAG AA contrast and pairs color tokens with explicit icons and labels.
 */
export const renderCourseDiagnosticBadge = (
  reasonCode: CourseValidationDiagnosticReason,
  customLabel?: string
) => {
  switch (reasonCode) {
    case 'UNRECOGNIZED_COURSE_ID':
      return (
        <span
          data-testid="badge-id-not-found"
          className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.5 rounded whitespace-nowrap"
        >
          <XCircle className="w-3 h-3 text-[#DC2626] shrink-0" />
          <span>{customLabel || 'ID Not Found'}</span>
        </span>
      );
    case 'INACTIVE_OR_ARCHIVED_COURSE':
      return (
        <span
          data-testid="badge-course-inactive"
          className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#6B21A8] bg-[#FAF5FF] border border-[#E9D5FF] px-2 py-0.5 rounded whitespace-nowrap"
        >
          <Lock className="w-3 h-3 text-[#7E22CE] shrink-0" />
          <span>{customLabel || 'Course Inactive'}</span>
        </span>
      );
    case 'DEPARTMENT_COURSE_MISMATCH':
      return (
        <span
          data-testid="badge-department-mismatch"
          className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-2 py-0.5 rounded whitespace-nowrap"
        >
          <AlertTriangle className="w-3 h-3 text-[#D97706] shrink-0" />
          <span>{customLabel || 'Department Mismatch'}</span>
        </span>
      );
    case 'MISSING_COURSE_ID':
      return (
        <span
          data-testid="badge-missing-course-id"
          className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#9F1239] bg-[#FFF1F2] border border-[#FECDD3] px-2 py-0.5 rounded whitespace-nowrap"
        >
          <FileWarning className="w-3 h-3 text-[#E11D48] shrink-0" />
          <span>{customLabel || 'Missing Course ID'}</span>
        </span>
      );
    case 'VALID_ALIAS_MATCH':
      return (
        <span
          data-testid="badge-alias-resolved"
          className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#115E59] bg-[#F0FDFA] border border-[#99F6E4] px-2 py-0.5 rounded whitespace-nowrap"
        >
          <CheckCircle2 className="w-3 h-3 text-[#0D9488] shrink-0" />
          <span>{customLabel || 'Alias Resolved'}</span>
        </span>
      );
    case 'VALID_ACTIVE_MATCH':
    default:
      return (
        <span
          data-testid="badge-verified-active"
          className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#065F46] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded whitespace-nowrap"
        >
          <CheckCircle2 className="w-3 h-3 text-[#059669] shrink-0" />
          <span>{customLabel || 'Verified Active'}</span>
        </span>
      );
  }
};

export const renderSeverityTag = (severity: CourseValidationDiagnosticSeverity) => {
  if (severity === 'blocking_error') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-rose-800 bg-rose-100/80 px-1.5 py-0.5 rounded whitespace-nowrap">
        BLOCKING ERROR
      </span>
    );
  }
  if (severity === 'alignment_warning') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-amber-900 bg-amber-100/80 px-1.5 py-0.5 rounded whitespace-nowrap">
        ALIGNMENT WARNING
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-800 bg-emerald-100/70 px-1.5 py-0.5 rounded whitespace-nowrap">
      NOMINAL
    </span>
  );
};

export const CourseValidationService: React.FC<CourseValidationServiceProps> = ({
  rows,
  programs,
  courses,
  validDepartments,
  canEditCourses,
  currentRole,
  actorName,
  compactMode = false,
  onRemapCourseForRows,
  onCreateDegreeProgram,
  onCreateCourse,
  onReactivateCourse,
  onLoadDiagnosticFailureBatch,
}) => {
  const [activeViewTab, setActiveViewTab] = useState<DiagnosticViewTab>('detailed_diagnostics');
  const [selectedReasonFilter, setSelectedReasonFilter] =
    useState<DiagnosticReasonFilter>('ALL_ISSUES');
  const [selectedSeverityFilter, setSelectedSeverityFilter] = useState<SeverityFilter>('ALL');
  const [diagnosticSearchQuery, setDiagnosticSearchQuery] = useState<string>('');
  const [expandedRowNumbers, setExpandedRowNumbers] = useState<number[]>([]);

  const [activeGroupFilter, setActiveGroupFilter] = useState<GroupFilterTab>('ALL');
  const [groupTargetSelections, setGroupTargetSelections] = useState<Record<string, string>>({});
  const [syncDeptOnRemap, setSyncDeptOnRemap] = useState<boolean>(true);
  const [lastActionFeedback, setLastActionFeedback] = useState<string | null>(null);

  // Authorised Missing Course Registration Modal State
  const [registerModalState, setRegisterModalState] = useState<{
    open: boolean;
    targetRowNumbers: number[];
    entityType: 'program' | 'course';
    code: string;
    name: string;
    department: string;
    degree_type: DegreeProgram['degree_type'];
    duration_years: string;
    academic_year: string;
    academic_structure: AcademicStructureMode;
    total_semesters: number;
    credits: number;
  } | null>(null);

  // Run live batch cross-reference against Central Course Registry
  const batchAnalysis = useMemo<BulkImportCourseBatchAnalysis>(() => {
    return analyzeBulkImportCourseBatch({
      rows,
      programs,
      courses,
    });
  }, [rows, programs, courses]);

  // All active Central Registry options for selectors
  const activeRegistryOptions = useMemo(() => {
    const progOptions = (programs || [])
      .filter((p) => p.status !== 'Inactive' && p.status !== 'Archived')
      .map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        department: p.department,
        entityType: 'program' as const,
        label: `[Programme ${p.id}] ${p.code} — ${p.name} (${p.department})`,
      }));

    const courseOptions = (courses || [])
      .filter((c) => c.status !== 'Inactive' && c.status !== 'Archived')
      .map((c) => ({
        id: c.id,
        code: c.course_code,
        name: c.course_name,
        department: c.department,
        entityType: 'course' as const,
        label: `[Subject ${c.id}] ${c.course_code} — ${c.course_name} (${c.department})`,
      }));

    return [...progOptions, ...courseOptions];
  }, [programs, courses]);

  const totalDiagnosticIssuesCount =
    batchAnalysis.invalidCount + batchAnalysis.departmentMismatchCount;

  // Filtered rows for the Detailed Error Diagnostic View
  const filteredDiagnosticRows = useMemo<BulkImportCourseRowDiagnostic[]>(() => {
    return batchAnalysis.rowDiagnostics.filter((diag) => {
      const rc = diag.validation.reasonCode;
      const sev = diag.validation.severity;

      // 1. Reason filter
      if (selectedReasonFilter === 'ALL_ISSUES') {
        const hasIssue = !diag.validation.valid || rc === 'DEPARTMENT_COURSE_MISMATCH';
        // If batch has 0 issues, show all rows so the diagnostic table is never blank
        if (totalDiagnosticIssuesCount > 0 && !hasIssue) return false;
      } else if (selectedReasonFilter !== 'ALL_ROWS') {
        if (rc !== selectedReasonFilter) return false;
      }

      // 2. Severity filter
      if (selectedSeverityFilter !== 'ALL' && sev !== selectedSeverityFilter) {
        return false;
      }

      // 3. Search query filter
      if ((diagnosticSearchQuery || '').trim()) {
        const q = diagnosticSearchQuery.trim().toLowerCase();
        const matches =
          String(diag.student_id ?? '').toLowerCase().includes(q) ||
          String(diag.student_name ?? '').toLowerCase().includes(q) ||
          String(diag.raw_course_input ?? '').toLowerCase().includes(q) ||
          String(diag.raw_department_input ?? '').toLowerCase().includes(q) ||
          String(diag.validation?.reasonBadgeLabel ?? '').toLowerCase().includes(q) ||
          String(diag.validation?.canonicalCourseCode ?? '').toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [
    batchAnalysis.rowDiagnostics,
    selectedReasonFilter,
    selectedSeverityFilter,
    diagnosticSearchQuery,
    totalDiagnosticIssuesCount,
  ]);

  const filteredGroups = useMemo(() => {
    return batchAnalysis.courseGroups.filter((grp) => {
      if (activeGroupFilter === 'INVALID') {
        return !grp.validation.valid;
      }
      if (activeGroupFilter === 'INACTIVE') {
        return grp.validation.reasonCode === 'INACTIVE_OR_ARCHIVED_COURSE';
      }
      if (activeGroupFilter === 'MISMATCH') {
        return grp.validation.reasonCode === 'DEPARTMENT_COURSE_MISMATCH';
      }
      if (activeGroupFilter === 'VALID') {
        return grp.validation.valid;
      }
      return true;
    });
  }, [batchAnalysis.courseGroups, activeGroupFilter]);

  const toggleExpandRow = (rowNum: number) => {
    setExpandedRowNumbers((prev) =>
      prev.includes(rowNum) ? prev.filter((r) => r !== rowNum) : [...prev, rowNum]
    );
  };

  // Resolve target option by ID, code, or name
  const findRegistryOption = (identifier: string) => {
    return activeRegistryOptions.find(
      (opt) =>
        opt.id === identifier ||
        opt.code === identifier ||
        opt.name === identifier
    );
  };

  // Remap a specific CSV course group to a target Central Registry option
  const handleApplyGroupRemap = (group: BulkImportCourseGroupSummary) => {
    const selectedId =
      groupTargetSelections[group.groupKey] ||
      group.validation.recommendedCourse?.id ||
      activeRegistryOptions[0]?.id;

    if (!selectedId) return;
    const targetOpt = findRegistryOption(selectedId);
    if (!targetOpt) return;

    onRemapCourseForRows(
      group.rowNumbers,
      targetOpt.name,
      syncDeptOnRemap ? targetOpt.department : undefined
    );
    setLastActionFeedback(
      `Remapped ${group.rowCount} row(s) (${group.rowNumbers.map((n) => `#${n}`).join(', ')}) from "${
        group.rawCourseInput || 'Blank'
      }" to Central Registry ID ${targetOpt.id} (${targetOpt.code} — ${targetOpt.name}).`
    );
  };

  // Auto-remap ALL invalid/unrecognized/missing course groups to their closest recommended Central Registry ID
  const handleAutoRemapAllSuggested = () => {
    const invalidGroups = batchAnalysis.courseGroups.filter((g) => !g.validation.valid);
    if (invalidGroups.length === 0) return;

    let remappedRowCount = 0;
    invalidGroups.forEach((grp) => {
      const rec = grp.validation.recommendedCourse;
      const targetOpt = (rec && findRegistryOption(rec.id)) || activeRegistryOptions[0];
      if (targetOpt) {
        onRemapCourseForRows(
          grp.rowNumbers,
          targetOpt.name,
          syncDeptOnRemap ? targetOpt.department : undefined
        );
        remappedRowCount += grp.rowCount;
      }
    });

    if (remappedRowCount > 0) {
      setLastActionFeedback(
        `Auto-remapped ${remappedRowCount} blocking row(s) across ${invalidGroups.length} course group(s) to their closest active Central Registry Course IDs.`
      );
    }
  };

  // Sync all rows that have a department mismatch with their matched Central Registry course's department
  const handleSyncMismatchedDepartments = () => {
    const mismatchGroups = batchAnalysis.courseGroups.filter(
      (g) =>
        g.validation.reasonCode === 'DEPARTMENT_COURSE_MISMATCH' &&
        g.validation.canonicalDepartment
    );
    if (mismatchGroups.length === 0) return;

    let syncedCount = 0;
    mismatchGroups.forEach((grp) => {
      if (grp.validation.canonicalCourseName && grp.validation.canonicalDepartment) {
        onRemapCourseForRows(
          grp.rowNumbers,
          grp.validation.canonicalCourseName,
          grp.validation.canonicalDepartment
        );
        syncedCount += grp.rowCount;
      }
    });

    if (syncedCount > 0) {
      setLastActionFeedback(
        `Aligned CSV department on ${syncedCount} row(s) to match their authoritative Central Course Registry department.`
      );
    }
  };

  // Direct Course Reactivation from 'Course Inactive' diagnostic row
  const handleDirectReactivateCourse = (rowDiag: BulkImportCourseRowDiagnostic) => {
    const v = rowDiag.validation;
    if (!canEditCourses || !onReactivateCourse || !v.canonicalCourseId || !v.matchedEntityType) {
      return;
    }
    const ok = onReactivateCourse(v.matchedEntityType, v.canonicalCourseId);
    if (ok) {
      setLastActionFeedback(
        `Reactivated '${v.canonicalCourseCode} — ${v.canonicalCourseName}' (ID: ${v.canonicalCourseId}) to Active status in the Central Registry. All linked CSV rows are now valid.`
      );
    }
  };

  // Export filtered diagnostic rows to CSV report (scoped by active failure reason filter)
  const handleExportFilteredDiagnosticCsv = () => {
    const targetRows =
      filteredDiagnosticRows.length > 0
        ? filteredDiagnosticRows
        : batchAnalysis.rowDiagnostics;
    if (targetRows.length === 0) return;

    const csvData = targetRows.map((diag) => ({
      row_number: diag.row_number,
      student_id: diag.student_id || 'UNASSIGNED',
      student_name: diag.student_name || '—',
      diagnostic_badge: diag.validation.reasonBadgeLabel,
      diagnostic_reason_code: diag.validation.reasonCode,
      severity: diag.validation.severity.toUpperCase(),
      csv_course_input: diag.raw_course_input || '(MISSING)',
      csv_department_input: diag.raw_department_input || '(MISSING)',
      expected_registry_id: diag.validation.expectedRegistrySpec?.id || 'NONE',
      expected_registry_code: diag.validation.expectedRegistrySpec?.code || 'NONE',
      expected_registry_name: diag.validation.expectedRegistrySpec?.name || 'NONE',
      expected_registry_department: diag.validation.expectedRegistrySpec?.department || 'NONE',
      expected_registry_status: diag.validation.expectedRegistrySpec?.status || 'NONE',
      similarity_confidence: diag.validation.expectedRegistrySpec
        ? `${diag.validation.expectedRegistrySpec.similarityScore}%`
        : '—',
      remediation_guidance: diag.validation.remediationHint,
      detailed_message:
        diag.validation.error ||
        diag.validation.departmentMismatchWarning ||
        'Verified against Central Course Registry',
    }));

    const ws = XLSX.utils.json_to_sheet(csvData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Diagnostic_Report');
    const filterSlug = selectedReasonFilter.toLowerCase();
    XLSX.writeFile(wb, `Course_Diagnostic_Report_${filterSlug}_${Date.now()}.csv`, {
      bookType: 'csv',
    });
  };

  // Open Authorised Missing Course Registration Modal (from group or individual row)
  const openRegisterMissingCourseModal = (params: {
    rawCourseInput: string;
    rawDepartmentSample?: string;
    rowNumbers: number[];
  }) => {
    if (!canEditCourses) return;
    const rawName = params.rawCourseInput.trim() || 'New Honours Degree Programme';
    const slug = rawName
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 6)
      .toUpperCase();
    const defaultDept =
      params.rawDepartmentSample && validDepartments.includes(params.rawDepartmentSample)
        ? params.rawDepartmentSample
        : validDepartments[0] || 'School of Computing';

    setRegisterModalState({
      open: true,
      targetRowNumbers: params.rowNumbers,
      entityType: 'program',
      code: `DU-${slug || 'PROG'}`,
      name: rawName,
      department: defaultDept,
      degree_type: 'B.S.',
      duration_years: '4 Years (NEP Honours)',
      academic_year: '2026-2027',
      academic_structure: 'semester',
      total_semesters: 8,
      credits: 160,
    });
  };

  const handleConfirmRegisterMissingCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerModalState || !canEditCourses) return;

    if (registerModalState.entityType === 'program') {
      const createdProg = onCreateDegreeProgram({
        code: registerModalState.code.trim().toUpperCase(),
        name: registerModalState.name.trim(),
        department: registerModalState.department,
        degree_type: registerModalState.degree_type,
        duration_years: registerModalState.duration_years,
        academic_year: registerModalState.academic_year,
        academic_structure: registerModalState.academic_structure,
        total_semesters: Number(registerModalState.total_semesters) || 8,
        status: 'Active',
        total_credits: Number(registerModalState.credits) || 160,
        tuition_per_credit: 1200,
        head_of_department: actorName,
        enrolled_students_count: 0,
      });

      onRemapCourseForRows(
        registerModalState.targetRowNumbers,
        createdProg.name,
        createdProg.department
      );
      setLastActionFeedback(
        `Registered new Degree Programme "${createdProg.code} — ${createdProg.name}" (ID: ${createdProg.id}) in Central Registry and linked ${registerModalState.targetRowNumbers.length} CSV row(s).`
      );
    } else {
      const createdCourse = onCreateCourse({
        course_code: registerModalState.code.trim().toUpperCase(),
        course_name: registerModalState.name.trim(),
        department: registerModalState.department,
        credits: Number(registerModalState.credits) || 4,
        instructor: actorName,
        enrolled_count: 0,
        max_capacity: 60,
        schedule: 'Mon/Wed 10:00 AM',
        room: 'Academic Block A-201',
        term: 'Fall 2026',
        duration_years: registerModalState.duration_years,
        academic_year: registerModalState.academic_year,
        academic_structure: registerModalState.academic_structure,
        total_semesters: Number(registerModalState.total_semesters) || 8,
        status: 'Active',
      });

      onRemapCourseForRows(
        registerModalState.targetRowNumbers,
        createdCourse.course_name,
        createdCourse.department
      );
      setLastActionFeedback(
        `Registered new Subject Course "${createdCourse.course_code} — ${createdCourse.course_name}" (ID: ${createdCourse.id}) in Central Registry and linked ${registerModalState.targetRowNumbers.length} CSV row(s).`
      );
    }

    setRegisterModalState(null);
  };

  if (rows.length === 0) return null;

  return (
    <div
      className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden space-y-0"
      data-testid="course-validation-service"
    >
      {/* Top Service Banner & Global Batch Resolution Controls */}
      <div className="p-4 sm:p-5 bg-[#FAF8F5] border-b border-[#E6E1DA] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#9E1B34] font-bold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>
              CENTRAL COURSE VALIDATION SERVICE &amp; DETAILED ERROR DIAGNOSTIC CONSOLE
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-serif font-bold text-[#141413]">
            Course Failure Diagnostics, Severity Triage &amp; One-Click Registry Remediation
          </h3>
          <p className="text-xs text-[#635E56]">
            Cross-references every student row against {programs.length} official Degree Programmes and{' '}
            {courses.length} Subject Courses in the Single Source of Truth (SSOT) Central Registry.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {onLoadDiagnosticFailureBatch && (
            <button
              type="button"
              onClick={onLoadDiagnosticFailureBatch}
              className="px-3 py-2 rounded-lg bg-white hover:bg-[#F3EFEA] text-[#9E1B34] border border-[#9E1B34]/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              title="Load sample batch containing ID Not Found, Course Inactive, Department Mismatch, and Missing Course ID rows"
            >
              <Beaker className="w-3.5 h-3.5" />
              <span>Load All-Failure-Types Test Batch</span>
            </button>
          )}

          {batchAnalysis.invalidCount > 0 && (
            <button
              type="button"
              onClick={handleAutoRemapAllSuggested}
              className="px-3.5 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Auto-Remap {batchAnalysis.invalidCount} Blocking Error(s)
              </span>
            </button>
          )}

          {batchAnalysis.departmentMismatchCount > 0 && (
            <button
              type="button"
              onClick={handleSyncMismatchedDepartments}
              className="px-3 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-700" />
              <span>Align {batchAnalysis.departmentMismatchCount} Dept Mismatch(es)</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportFilteredDiagnosticCsv}
            className="px-3 py-2 rounded-lg bg-white hover:bg-[#FAF8F5] text-[#141413] border border-[#E6E1DA] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#9E1B34]" />
            <span>
              Download Filtered Diagnostic CSV ({filteredDiagnosticRows.length})
            </span>
          </button>
        </div>
      </div>

      {/* Live Action Confirmation Toast / Feedback */}
      {lastActionFeedback && (
        <div className="px-5 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-3 text-xs text-emerald-900 font-medium">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{lastActionFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setLastActionFeedback(null)}
            className="text-[11px] font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Color-Coded Failure Type Breakdown Cards (Interactive Filters) */}
      <div className="p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {/* Card 1: All Diagnostic Issues */}
          <button
            type="button"
            onClick={() => {
              setSelectedReasonFilter('ALL_ISSUES');
              setActiveViewTab('detailed_diagnostics');
            }}
            className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
              selectedReasonFilter === 'ALL_ISSUES'
                ? 'bg-[#181114] text-white border-[#181114]'
                : 'bg-[#FAF8F5] hover:bg-[#F3EFEA] text-[#141413] border-[#E6E1DA]'
            }`}
          >
            <div
              className={`text-[10px] font-mono uppercase ${
                selectedReasonFilter === 'ALL_ISSUES' ? 'text-stone-300' : 'text-[#635E56]'
              }`}
            >
              Total Diagnostic Issues
            </div>
            <div className="text-xl font-mono font-bold tabular-nums mt-0.5">
              {totalDiagnosticIssuesCount}
            </div>
            <div
              className={`text-[11px] mt-0.5 ${
                selectedReasonFilter === 'ALL_ISSUES' ? 'text-stone-300' : 'text-[#635E56]'
              }`}
            >
              {batchAnalysis.invalidCount} blocking · {batchAnalysis.departmentMismatchCount} warning
            </div>
          </button>

          {/* Card 2: ID Not Found */}
          <button
            type="button"
            onClick={() => {
              setSelectedReasonFilter('UNRECOGNIZED_COURSE_ID');
              setActiveViewTab('detailed_diagnostics');
            }}
            className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
              selectedReasonFilter === 'UNRECOGNIZED_COURSE_ID'
                ? 'bg-[#FEF2F2] border-[#DC2626] ring-1 ring-[#DC2626]'
                : 'bg-[#FEF2F2]/60 hover:bg-[#FEF2F2] border-[#FECACA]'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-mono font-bold uppercase text-[#991B1B]">
                ID Not Found
              </span>
              <XCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
            </div>
            <div className="text-xl font-mono font-bold tabular-nums text-[#991B1B] mt-0.5">
              {batchAnalysis.unrecognizedCourseCount}
            </div>
            <div className="text-[11px] text-[#B91C1C] mt-0.5">
              Blocking · Unrecognized ID
            </div>
          </button>

          {/* Card 3: Course Inactive */}
          <button
            type="button"
            onClick={() => {
              setSelectedReasonFilter('INACTIVE_OR_ARCHIVED_COURSE');
              setActiveViewTab('detailed_diagnostics');
            }}
            className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
              selectedReasonFilter === 'INACTIVE_OR_ARCHIVED_COURSE'
                ? 'bg-[#FAF5FF] border-[#7E22CE] ring-1 ring-[#7E22CE]'
                : 'bg-[#FAF5FF]/70 hover:bg-[#FAF5FF] border-[#E9D5FF]'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-mono font-bold uppercase text-[#6B21A8]">
                Course Inactive
              </span>
              <Lock className="w-3.5 h-3.5 text-[#7E22CE] shrink-0" />
            </div>
            <div className="text-xl font-mono font-bold tabular-nums text-[#6B21A8] mt-0.5">
              {batchAnalysis.inactiveCourseCount}
            </div>
            <div className="text-[11px] text-[#7E22CE] mt-0.5">
              Blocking · Archived / Inactive
            </div>
          </button>

          {/* Card 4: Department Mismatch */}
          <button
            type="button"
            onClick={() => {
              setSelectedReasonFilter('DEPARTMENT_COURSE_MISMATCH');
              setActiveViewTab('detailed_diagnostics');
            }}
            className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
              selectedReasonFilter === 'DEPARTMENT_COURSE_MISMATCH'
                ? 'bg-[#FFFBEB] border-[#D97706] ring-1 ring-[#D97706]'
                : 'bg-[#FFFBEB]/70 hover:bg-[#FFFBEB] border-[#FDE68A]'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-mono font-bold uppercase text-[#92400E]">
                Department Mismatch
              </span>
              <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
            </div>
            <div className="text-xl font-mono font-bold tabular-nums text-[#92400E] mt-0.5">
              {batchAnalysis.departmentMismatchCount}
            </div>
            <div className="text-[11px] text-[#B45309] mt-0.5">
              Warning · Dept out of sync
            </div>
          </button>

          {/* Card 5: Missing Course ID */}
          <button
            type="button"
            onClick={() => {
              setSelectedReasonFilter('MISSING_COURSE_ID');
              setActiveViewTab('detailed_diagnostics');
            }}
            className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
              selectedReasonFilter === 'MISSING_COURSE_ID'
                ? 'bg-[#FFF1F2] border-[#E11D48] ring-1 ring-[#E11D48]'
                : 'bg-[#FFF1F2]/70 hover:bg-[#FFF1F2] border-[#FECDD3]'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-mono font-bold uppercase text-[#9F1239]">
                Missing Course ID
              </span>
              <FileWarning className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
            </div>
            <div className="text-xl font-mono font-bold tabular-nums text-[#9F1239] mt-0.5">
              {batchAnalysis.missingCourseCount}
            </div>
            <div className="text-[11px] text-[#BE123C] mt-0.5">
              Blocking · Empty cell
            </div>
          </button>

          {/* Card 6: Verified Active / Alias Resolved */}
          <button
            type="button"
            onClick={() => {
              setSelectedReasonFilter('ALL_ROWS');
              setActiveViewTab('detailed_diagnostics');
            }}
            className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
              selectedReasonFilter === 'ALL_ROWS'
                ? 'bg-[#ECFDF5] border-[#059669] ring-1 ring-[#059669]'
                : 'bg-[#ECFDF5]/60 hover:bg-[#ECFDF5] border-[#A7F3D0]'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-mono font-bold uppercase text-[#065F46]">
                Verified Active
              </span>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />
            </div>
            <div className="text-xl font-mono font-bold tabular-nums text-[#065F46] mt-0.5">
              {batchAnalysis.validCount}
            </div>
            <div className="text-[11px] text-[#047857] mt-0.5">
              {batchAnalysis.validDirectCount} direct · {batchAnalysis.validAliasCount} alias
            </div>
          </button>
        </div>

        {/* Mode Switcher Bar: Detailed Error Diagnostic View vs. Side-by-Side Group Mapper */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-b border-[#E6E1DA] pb-3">
          <div className="flex items-center gap-1.5 bg-[#FAF8F5] p-1 rounded-lg border border-[#E6E1DA]">
            <button
              type="button"
              onClick={() => setActiveViewTab('detailed_diagnostics')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                activeViewTab === 'detailed_diagnostics'
                  ? 'bg-[#9E1B34] text-white'
                  : 'text-[#635E56] hover:text-[#141413]'
              }`}
            >
              Detailed Error Diagnostic View ({filteredDiagnosticRows.length} Rows)
            </button>
            <button
              type="button"
              onClick={() => setActiveViewTab('group_mapper')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                activeViewTab === 'group_mapper'
                  ? 'bg-[#181114] text-white'
                  : 'text-[#635E56] hover:text-[#141413]'
              }`}
            >
              Side-by-Side CSV-to-Registry Group Mapper ({batchAnalysis.courseGroups.length} Groups)
            </button>
          </div>

          <label className="flex items-center gap-1.5 text-xs text-[#141413] font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={syncDeptOnRemap}
              onChange={(e) => setSyncDeptOnRemap(e.target.checked)}
              className="rounded border-[#E6E1DA] text-[#9E1B34]"
            />
            <span>Auto-align Department with Central Registry when remapping</span>
          </label>
        </div>

        {/* =========================================================================
            VIEW 1: DETAILED ERROR DIAGNOSTIC VIEW (WITH EXPANDABLE ROW INSPECTOR)
           ========================================================================= */}
        {activeViewTab === 'detailed_diagnostics' && (
          <div
            className="border border-[#E6E1DA] rounded-xl overflow-hidden"
            data-testid="detailed-error-diagnostic-view"
          >
            {/* Diagnostic Filter & Severity Toolbar */}
            <div className="px-4 py-3 bg-[#FAF8F5] border-b border-[#E6E1DA] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-[#141413]">Severity Grouping:</span>
                {(
                  [
                    { id: 'ALL', label: 'All Severities' },
                    {
                      id: 'blocking_error',
                      label: `Blocking Errors (${batchAnalysis.invalidCount})`,
                    },
                    {
                      id: 'alignment_warning',
                      label: `Dept Mismatch Warnings (${batchAnalysis.departmentMismatchCount})`,
                    },
                    {
                      id: 'nominal',
                      label: `Nominal Verified (${
                        batchAnalysis.validCount - batchAnalysis.departmentMismatchCount
                      })`,
                    },
                  ] as { id: SeverityFilter; label: string }[]
                ).map((sevTab) => (
                  <button
                    key={sevTab.id}
                    type="button"
                    onClick={() => {
                      setSelectedSeverityFilter(sevTab.id);
                      if (sevTab.id === 'nominal') {
                        setSelectedReasonFilter('ALL_ROWS');
                      }
                    }}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      selectedSeverityFilter === sevTab.id
                        ? 'bg-[#181114] text-white'
                        : 'bg-white border border-[#E6E1DA] text-[#635E56] hover:text-[#141413]'
                    }`}
                  >
                    {sevTab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 bg-white border border-[#E6E1DA] rounded-lg px-2.5 py-1">
                  <Search className="w-3.5 h-3.5 text-[#635E56]" />
                  <input
                    type="text"
                    value={diagnosticSearchQuery}
                    onChange={(e) => setDiagnosticSearchQuery(e.target.value)}
                    placeholder="Filter row by Student ID, course, or badge..."
                    className="text-xs outline-hidden bg-transparent text-[#141413] w-48"
                  />
                </div>
                {selectedReasonFilter !== 'ALL_ISSUES' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReasonFilter('ALL_ISSUES');
                      setSelectedSeverityFilter('ALL');
                    }}
                    className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white text-[11px] font-semibold text-[#9E1B34] cursor-pointer whitespace-nowrap"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            </div>

            {/* Diagnostic Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5]/70 border-b border-[#E6E1DA] text-[#635E56] font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Row &amp; Student</th>
                    <th className="py-2.5 px-3">Color-Coded Failure Badge &amp; Severity</th>
                    <th className="py-2.5 px-3">CSV Input vs. Registry Expectation</th>
                    <th className="py-2.5 px-3">Diagnostic Explanation &amp; Remediation</th>
                    <th className="py-2.5 px-3 text-right">One-Click Inline Fix Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA]">
                  {filteredDiagnosticRows.map((rowDiag) => {
                    const v = rowDiag.validation;
                    const isExpanded = expandedRowNumbers.includes(rowDiag.row_number);
                    const spec = v.expectedRegistrySpec;

                    return (
                      <React.Fragment key={rowDiag.row_number}>
                        <tr
                          className={
                            v.severity === 'blocking_error'
                              ? 'bg-rose-50/30 hover:bg-rose-50/55'
                              : v.severity === 'alignment_warning'
                              ? 'bg-amber-50/30 hover:bg-amber-50/55'
                              : 'hover:bg-[#FAF8F5]/60'
                          }
                        >
                          {/* Column 1: Row & Student */}
                          <td className="py-3 px-3 align-top">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono tabular-nums font-bold text-[#635E56]">
                                #{rowDiag.row_number}
                              </span>
                              <span className="font-mono font-bold text-[#9E1B34]">
                                {rowDiag.student_id || '—'}
                              </span>
                            </div>
                            <div className="font-semibold text-[#141413] mt-0.5">
                              {rowDiag.student_name || '—'}
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleExpandRow(rowDiag.row_number)}
                              className="mt-1 inline-flex items-center gap-1 text-[10px] font-mono font-bold text-[#9E1B34] hover:underline cursor-pointer"
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUp className="w-3 h-3" />
                                  <span>Hide CSV vs Registry Spec</span>
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="w-3 h-3" />
                                  <span>Inspect CSV vs Registry Spec</span>
                                </>
                              )}
                            </button>
                          </td>

                          {/* Column 2: Color-Coded Failure Badge & Severity */}
                          <td className="py-3 px-3 align-top space-y-1.5">
                            <div>
                              {renderCourseDiagnosticBadge(v.reasonCode, v.reasonBadgeLabel)}
                            </div>
                            <div>{renderSeverityTag(v.severity)}</div>
                          </td>

                          {/* Column 3: CSV Input vs. Registry Expectation */}
                          <td className="py-3 px-3 align-top">
                            <div className="space-y-1">
                              <div className="text-[11px]">
                                <span className="text-[#635E56] font-mono">CSV Course: </span>
                                <span className="font-mono font-bold text-[#141413]">
                                  {rowDiag.raw_course_input || '(Blank / Missing)'}
                                </span>
                              </div>
                              <div className="text-[11px]">
                                <span className="text-[#635E56] font-mono">CSV Dept: </span>
                                <span
                                  className={`font-medium ${
                                    v.reasonCode === 'DEPARTMENT_COURSE_MISMATCH'
                                      ? 'text-amber-900 font-bold underline decoration-amber-500'
                                      : 'text-[#141413]'
                                  }`}
                                >
                                  {rowDiag.raw_department_input || '—'}
                                </span>
                              </div>
                              {spec && (
                                <div className="text-[11px] font-mono text-emerald-800 pt-0.5">
                                  {spec.comparisonType === 'matched_record'
                                    ? `Registry Match: ${spec.id} [${spec.code}] (${spec.department})`
                                    : `Closest Match (${spec.similarityScore}%): ${spec.id} [${spec.code}]`}
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Column 4: Diagnostic Explanation & Remediation */}
                          <td className="py-3 px-3 align-top max-w-xs">
                            <div
                              className={`text-[11px] font-medium leading-snug ${
                                v.severity === 'blocking_error'
                                  ? 'text-rose-800'
                                  : v.severity === 'alignment_warning'
                                  ? 'text-amber-900'
                                  : 'text-emerald-800'
                              }`}
                            >
                              {v.error || v.departmentMismatchWarning || v.remediationHint}
                            </div>
                            {(v.error || v.departmentMismatchWarning) && (
                              <div className="text-[10px] text-[#635E56] mt-1">
                                Fix: {v.remediationHint}
                              </div>
                            )}
                          </td>

                          {/* Column 5: Tailored One-Click Inline Fix Action */}
                          <td className="py-3 px-3 align-top text-right">
                            <div className="flex flex-col items-end gap-1.5">
                              {/* Case A: Course Inactive -> Reactivate Course directly in Central Registry */}
                              {v.reasonCode === 'INACTIVE_OR_ARCHIVED_COURSE' &&
                                canEditCourses &&
                                onReactivateCourse &&
                                v.canonicalCourseId && (
                                  <button
                                    type="button"
                                    onClick={() => handleDirectReactivateCourse(rowDiag)}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#6B21A8] hover:bg-[#581C87] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <Unlock className="w-3 h-3" />
                                    <span>
                                      Reactivate Course ({v.canonicalCourseCode})
                                    </span>
                                  </button>
                                )}

                              {/* Case B: Department Mismatch -> Auto-align CSV department to Registry department */}
                              {v.reasonCode === 'DEPARTMENT_COURSE_MISMATCH' &&
                                v.canonicalCourseName &&
                                v.canonicalDepartment && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onRemapCourseForRows(
                                        [rowDiag.row_number],
                                        v.canonicalCourseName!,
                                        v.canonicalDepartment!
                                      );
                                      setLastActionFeedback(
                                        `Aligned Row #${rowDiag.row_number} (${rowDiag.student_id}) department from "${rowDiag.raw_department_input}" to Central Registry department "${v.canonicalDepartment}".`
                                      );
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    <span>Align Dept to {v.canonicalDepartment}</span>
                                  </button>
                                )}

                              {/* Case C: ID Not Found or Missing Course ID -> Apply Suggested Closest Course ID */}
                              {!v.valid && v.recommendedCourse && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const rec = v.recommendedCourse!;
                                    onRemapCourseForRows(
                                      [rowDiag.row_number],
                                      rec.name,
                                      syncDeptOnRemap ? rec.department : undefined
                                    );
                                    setLastActionFeedback(
                                      `Applied suggested Central Registry Course ID ${rec.id} (${rec.code} — ${rec.name}) to Row #${rowDiag.row_number}.`
                                    );
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>
                                    Apply Suggested ({v.recommendedCourse.code} ·{' '}
                                    {v.recommendedCourse.similarityScore}%)
                                  </span>
                                </button>
                              )}

                              {/* Inline Central Registry Course ID Selector for any row */}
                              <div className="flex items-center gap-1.5">
                                <select
                                  aria-label={`Row ${rowDiag.row_number} Diagnostic Course ID Selector`}
                                  value={v.valid ? v.canonicalCourseId || '' : ''}
                                  onChange={(e) => {
                                    const opt = findRegistryOption(e.target.value);
                                    if (opt) {
                                      onRemapCourseForRows(
                                        [rowDiag.row_number],
                                        opt.name,
                                        syncDeptOnRemap ? opt.department : undefined
                                      );
                                      setLastActionFeedback(
                                        `Assigned Row #${rowDiag.row_number} (${rowDiag.student_id}) to Central Registry ID ${opt.id} (${opt.code} — ${opt.name}).`
                                      );
                                    }
                                  }}
                                  className="h-7 px-2 rounded border border-[#E6E1DA] bg-white text-[11px] text-[#141413] font-medium max-w-[215px]"
                                >
                                  <option value="">
                                    -- Pick Active Central Course ID --
                                  </option>
                                  {activeRegistryOptions.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>

                                {v.reasonCode === 'UNRECOGNIZED_COURSE_ID' &&
                                  rowDiag.raw_course_input &&
                                  canEditCourses && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openRegisterMissingCourseModal({
                                          rawCourseInput: rowDiag.raw_course_input,
                                          rawDepartmentSample: rowDiag.raw_department_input,
                                          rowNumbers: [rowDiag.row_number],
                                        })
                                      }
                                      className="px-2 py-1 rounded bg-[#9E1B34] hover:bg-[#821429] text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                                      title="Register this unrecognized course in the Central Registry"
                                    >
                                      + Register
                                    </button>
                                  )}
                              </div>
                            </div>
                          </td>
                        </tr>

                        {/* Expandable Row Inspector: Side-by-Side CSV Input vs. Central Registry Expectation */}
                        {isExpanded && (
                          <tr className="bg-[#FAF8F5]">
                            <td colSpan={5} className="p-4 border-t border-[#E6E1DA]">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* Left Card: Raw CSV Spreadsheet Input */}
                                <div className="p-3.5 rounded-lg bg-white border border-[#E6E1DA] space-y-2">
                                  <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-1.5">
                                    <span className="text-[11px] font-mono font-bold uppercase text-[#635E56]">
                                      1. Raw CSV Spreadsheet Input (Row #{rowDiag.row_number})
                                    </span>
                                    {renderCourseDiagnosticBadge(v.reasonCode, v.reasonBadgeLabel)}
                                  </div>
                                  <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div>
                                      <div className="text-[10px] font-mono text-[#635E56]">
                                        Student ID &amp; Name
                                      </div>
                                      <div className="font-mono font-bold text-[#141413]">
                                        {rowDiag.student_id} · {rowDiag.student_name}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[10px] font-mono text-[#635E56]">
                                        Diagnostic Reason Code
                                      </div>
                                      <div className="font-mono font-bold text-[#9E1B34]">
                                        {v.reasonCode}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[10px] font-mono text-[#635E56]">
                                        Raw CSV Course Cell
                                      </div>
                                      <div className="font-mono font-semibold text-[#141413]">
                                        {rowDiag.raw_course_input || '(EMPTY)'}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[10px] font-mono text-[#635E56]">
                                        Raw CSV Department Cell
                                      </div>
                                      <div className="font-semibold text-[#141413]">
                                        {rowDiag.raw_department_input || '(EMPTY)'}
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* Right Card: Central Course Registry Expectation */}
                                <div className="p-3.5 rounded-lg bg-white border border-[#E6E1DA] space-y-2">
                                  <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-1.5">
                                    <span className="text-[11px] font-mono font-bold uppercase text-[#9E1B34]">
                                      2. Central Registry Expectation (
                                      {spec?.comparisonType === 'matched_record'
                                        ? 'Matched Official Record'
                                        : 'Closest Recommended Record'}
                                      )
                                    </span>
                                    {spec && (
                                      <span className="text-[10px] font-mono font-bold text-emerald-800">
                                        {spec.similarityScore}% Confidence
                                      </span>
                                    )}
                                  </div>
                                  {spec ? (
                                    <div className="grid grid-cols-2 gap-2 text-xs">
                                      <div>
                                        <div className="text-[10px] font-mono text-[#635E56]">
                                          Immutable Course ID &amp; Code
                                        </div>
                                        <div className="font-mono font-bold text-[#9E1B34]">
                                          {spec.id} · {spec.code}
                                        </div>
                                      </div>
                                      <div>
                                        <div className="text-[10px] font-mono text-[#635E56]">
                                          Central Registry Status
                                        </div>
                                        <div
                                          className={`font-mono font-bold ${
                                            spec.status === 'Active'
                                              ? 'text-emerald-700'
                                              : 'text-purple-800'
                                          }`}
                                        >
                                          {spec.status} ({spec.entityType.toUpperCase()})
                                        </div>
                                      </div>
                                      <div>
                                        <div className="text-[10px] font-mono text-[#635E56]">
                                          Canonical Course Title
                                        </div>
                                        <div className="font-semibold text-[#141413]">
                                          {spec.name}
                                        </div>
                                      </div>
                                      <div>
                                        <div className="text-[10px] font-mono text-[#635E56]">
                                          Authoritative Department
                                        </div>
                                        <div className="font-semibold text-emerald-800">
                                          {spec.department}
                                        </div>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="text-xs text-[#635E56]">
                                      No Central Registry record matched. Select an active Course ID
                                      or register a new course.
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =========================================================================
            VIEW 2: SIDE-BY-SIDE CSV COURSE TO CENTRAL REGISTRY GROUP MAPPER
           ========================================================================= */}
        {activeViewTab === 'group_mapper' && (
          <div className="border border-[#E6E1DA] rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#FAF8F5] border-b border-[#E6E1DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-[#141413]">
                  Side-by-Side CSV Course to Central Registry ID Mapper
                </span>
                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-[#E6E1DA]">
                  {(
                    [
                      { id: 'ALL', label: `All Groups (${batchAnalysis.courseGroups.length})` },
                      {
                        id: 'INVALID',
                        label: `Invalid / Blocking (${
                          batchAnalysis.courseGroups.filter((g) => !g.validation.valid).length
                        })`,
                      },
                      {
                        id: 'INACTIVE',
                        label: `Course Inactive (${batchAnalysis.inactiveCourseCount})`,
                      },
                      {
                        id: 'MISMATCH',
                        label: `Department Mismatch (${batchAnalysis.departmentMismatchCount})`,
                      },
                      {
                        id: 'VALID',
                        label: `Verified (${
                          batchAnalysis.courseGroups.filter((g) => g.validation.valid).length
                        })`,
                      },
                    ] as { id: GroupFilterTab; label: string }[]
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveGroupFilter(tab.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        activeGroupFilter === tab.id
                          ? 'bg-[#181114] text-white'
                          : 'text-[#635E56] hover:text-[#141413]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5]/70 border-b border-[#E6E1DA] text-[#635E56] font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">CSV Course Input &amp; Affected Rows</th>
                    <th className="py-2.5 px-3">Diagnostic Status &amp; Error Reason</th>
                    <th className="py-2.5 px-3">Auto-Suggested Closest Registry ID</th>
                    <th className="py-2.5 px-3">Target Central Registry Course ID Selector</th>
                    <th className="py-2.5 px-3 text-right">Resolution Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA]">
                  {filteredGroups.map((group) => {
                    const rec = group.validation.recommendedCourse;
                    const currentTargetId =
                      groupTargetSelections[group.groupKey] ||
                      group.validation.canonicalCourseId ||
                      rec?.id ||
                      activeRegistryOptions[0]?.id ||
                      '';

                    return (
                      <tr
                        key={group.groupKey}
                        className={
                          !group.validation.valid
                            ? 'bg-rose-50/35 hover:bg-rose-50/55'
                            : group.validation.reasonCode === 'DEPARTMENT_COURSE_MISMATCH'
                            ? 'bg-amber-50/35 hover:bg-amber-50/55'
                            : 'hover:bg-[#FAF8F5]/60'
                        }
                      >
                        <td className="py-3 px-3 align-top">
                          <div className="font-mono font-bold text-[#141413]">
                            {group.rawCourseInput || (
                              <span className="text-rose-700 italic">
                                (Blank / Missing Course Field)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#635E56] mt-0.5">
                            Dept in CSV: {group.rawDepartmentSample || '—'} ·{' '}
                            <span className="font-mono font-semibold text-[#141413]">
                              {group.rowCount} row(s)
                            </span>{' '}
                            ({group.rowNumbers.map((r) => `#${r}`).join(', ')})
                          </div>
                        </td>

                        <td className="py-3 px-3 align-top max-w-xs">
                          <div className="mb-1">
                            {renderCourseDiagnosticBadge(
                              group.validation.reasonCode,
                              group.validation.reasonBadgeLabel
                            )}
                          </div>
                          {group.validation.error ? (
                            <div className="text-[11px] text-rose-700 font-medium leading-snug">
                              {group.validation.error}
                            </div>
                          ) : group.validation.departmentMismatchWarning ? (
                            <div className="text-[11px] text-amber-800 font-medium leading-snug">
                              {group.validation.departmentMismatchWarning}
                            </div>
                          ) : (
                            <div className="text-[11px] text-emerald-800 font-mono">
                              Linked → {group.validation.canonicalCourseId} (
                              {group.validation.canonicalCourseCode}:{' '}
                              {group.validation.canonicalCourseName})
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 align-top">
                          {rec ? (
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#9E1B34]">
                                <Sparkles className="w-3 h-3 shrink-0" />
                                <span>
                                  {rec.id} ({rec.code})
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-emerald-700">
                                  {rec.similarityScore}% match
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-[#141413] truncate max-w-[210px]">
                                {rec.name}
                              </div>
                              <div className="text-[10px] text-[#635E56]">{rec.department}</div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#635E56]">No suggestion</span>
                          )}
                        </td>

                        <td className="py-3 px-3 align-top">
                          <select
                            aria-label={`Select Central Registry Course ID for ${
                              group.rawCourseInput || 'missing course'
                            }`}
                            value={currentTargetId}
                            onChange={(e) =>
                              setGroupTargetSelections((prev) => ({
                                ...prev,
                                [group.groupKey]: e.target.value,
                              }))
                            }
                            className="w-full min-w-[230px] h-8 px-2 rounded-lg border border-[#E6E1DA] bg-white text-xs text-[#141413] font-medium"
                          >
                            {activeRegistryOptions.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3 px-3 align-top text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleApplyGroupRemap(group)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#181114] hover:bg-[#2c1f25] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <span>Remap {group.rowCount} Row(s)</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>

                            {group.validation.reasonCode === 'INACTIVE_OR_ARCHIVED_COURSE' &&
                              canEditCourses &&
                              onReactivateCourse &&
                              group.validation.canonicalCourseId &&
                              group.validation.matchedEntityType && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const ok = onReactivateCourse(
                                      group.validation.matchedEntityType!,
                                      group.validation.canonicalCourseId!
                                    );
                                    if (ok) {
                                      setLastActionFeedback(
                                        `Reactivated '${group.validation.canonicalCourseCode}' in Central Registry.`
                                      );
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#6B21A8] hover:bg-[#581C87] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Unlock className="w-3 h-3" />
                                  <span>Reactivate</span>
                                </button>
                              )}

                            {!group.validation.valid &&
                              group.rawCourseInput &&
                              canEditCourses && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openRegisterMissingCourseModal({
                                      rawCourseInput: group.rawCourseInput,
                                      rawDepartmentSample: group.rawDepartmentSample,
                                      rowNumbers: group.rowNumbers,
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                  title="Register this unrecognized course in the Central Course Registry"
                                >
                                  <PlusCircle className="w-3 h-3" />
                                  <span>Register in Registry</span>
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Per-Course Central Registry Breakdown Banner */}
        {!compactMode && batchAnalysis.perCourseBreakdown.length > 0 && (
          <div className="p-3.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#141413]">
                <Layers className="w-3.5 h-3.5 text-[#9E1B34]" />
                <span>
                  Verified Central Course Registry Distribution ({batchAnalysis.validCount} of{' '}
                  {batchAnalysis.totalRows} rows linked by immutable Course ID)
                </span>
              </div>
              <span className="text-[11px] font-mono text-[#635E56]">
                SSOT Linked Programmes &amp; Courses
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {batchAnalysis.perCourseBreakdown.map((item) => (
                <div
                  key={item.canonicalId}
                  className="p-2.5 rounded-lg bg-white border border-[#E6E1DA] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#9E1B34]">
                      <span>{item.canonicalId}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.canonicalCode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700">{item.status}</span>
                    </div>
                    <div className="text-xs font-semibold text-[#141413] truncate">
                      {item.canonicalName}
                    </div>
                    <div className="text-[11px] text-[#635E56] truncate">{item.department}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono font-bold tabular-nums text-[#141413]">
                      {item.rowCount}
                    </div>
                    <div className="text-[10px] font-mono text-[#635E56]">row(s)</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Authorised Modal to Register Missing Courses into the Central Registry */}
      {registerModalState && registerModalState.open && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="register-missing-course-modal-title"
        >
          <div className="bg-white rounded-xl border border-[#E6E1DA] max-w-xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E6E1DA] pb-3">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-[#9E1B34] font-bold">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>
                    AUTHORISED CENTRAL COURSE REGISTRY PROVISIONING · {currentRole.toUpperCase()}
                  </span>
                </div>
                <h3
                  id="register-missing-course-modal-title"
                  className="text-base font-serif font-bold text-[#141413] mt-0.5"
                >
                  Register Missing Course in Central Registry &amp; Link CSV Rows
                </h3>
                <p className="text-xs text-[#635E56] mt-0.5">
                  Creates an authoritative record with a unique immutable Course ID in Firestore and
                  immediately links Row(s){' '}
                  {registerModalState.targetRowNumbers.map((n) => `#${n}`).join(', ')}.
                </p>
              </div>
            </div>

            <form onSubmit={handleConfirmRegisterMissingCourse} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#141413] mb-1">
                    Registry Record Type
                  </label>
                  <select
                    value={registerModalState.entityType}
                    onChange={(e) =>
                      setRegisterModalState({
                        ...registerModalState,
                        entityType: e.target.value as 'program' | 'course',
                      })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white text-[#141413] font-semibold"
                  >
                    <option value="program">Degree Programme (e.g., B.S., B.A., M.S.)</option>
                    <option value="course">Subject Course (e.g., CS-305)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#141413] mb-1">
                    Official Course / Programme Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={registerModalState.code}
                    onChange={(e) =>
                      setRegisterModalState({ ...registerModalState, code: e.target.value })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono font-bold text-[#141413]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-[#141413] mb-1">
                    Canonical Course / Programme Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={registerModalState.name}
                    onChange={(e) =>
                      setRegisterModalState({ ...registerModalState, name: e.target.value })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-semibold text-[#141413]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#141413] mb-1">
                    Academic Department *
                  </label>
                  <select
                    value={registerModalState.department}
                    onChange={(e) =>
                      setRegisterModalState({
                        ...registerModalState,
                        department: e.target.value,
                      })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white text-[#141413]"
                  >
                    {validDepartments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#141413] mb-1">Course Duration</label>
                  <input
                    type="text"
                    value={registerModalState.duration_years}
                    onChange={(e) =>
                      setRegisterModalState({
                        ...registerModalState,
                        duration_years: e.target.value,
                      })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-[#141413]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#141413] mb-1">Academic Year</label>
                  <input
                    type="text"
                    value={registerModalState.academic_year}
                    onChange={(e) =>
                      setRegisterModalState({
                        ...registerModalState,
                        academic_year: e.target.value,
                      })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-[#141413]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#141413] mb-1">
                    Total Semesters &amp; Structure
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={registerModalState.academic_structure}
                      onChange={(e) =>
                        setRegisterModalState({
                          ...registerModalState,
                          academic_structure: e.target.value as AcademicStructureMode,
                        })
                      }
                      className="h-9 px-2.5 rounded-lg border border-[#E6E1DA] bg-white text-[#141413]"
                    >
                      <option value="semester">Semester</option>
                      <option value="annual">Annual</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={registerModalState.total_semesters}
                      onChange={(e) =>
                        setRegisterModalState({
                          ...registerModalState,
                          total_semesters: Number(e.target.value) || 8,
                        })
                      }
                      className="w-20 h-9 px-2.5 rounded-lg border border-[#E6E1DA] font-mono text-[#141413]"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] text-[11px] text-[#635E56] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#9E1B34] shrink-0" />
                <span>
                  Audit Notice: Registering this course writes a SHA-256 tamper-evident audit entry
                  under {actorName} ({currentRole.toUpperCase()}) and synchronizes across all ERP modules.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E6E1DA]">
                <button
                  type="button"
                  onClick={() => setRegisterModalState(null)}
                  className="px-3.5 py-2 rounded-lg border border-[#E6E1DA] bg-white hover:bg-stone-100 text-[#141413] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white font-bold cursor-pointer"
                >
                  Register in Central Registry &amp; Validate Row(s)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
