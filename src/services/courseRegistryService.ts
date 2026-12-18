/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Centralized Course Management, Single Source of Truth (SSOT) Synchronization Engine,
 * Archive/Delete Guard, and Bulk Student Import Course Registry Validation Service.
 */

import {
  AcademicStructureMode,
  AuditFieldDiff,
  ClassAllocation,
  Course,
  CourseRecordStatus,
  DegreeProgram,
  ExamGrade,
  FacultyMember,
  FeeInvoice,
  Student,
  StudentApplicant,
  StudentSubjectEnrolment,
  UserRole,
} from '../types/erp';
import { computeRecordFieldDiffs } from '../utils/auditLogger';

export const COURSE_EDITOR_AUTHORIZED_ROLES: UserRole[] = [
  'super_admin',
  'principal',
  'college_admin',
];

/**
 * Strictly enforces that only Super Admin, Principal, and Authorised Administration
 * (college_admin) can create, edit, or archive official course information.
 * Professors (faculty/hod) and Students are explicitly prohibited.
 */
export function canActorEditCentralCourses(role?: UserRole | string): boolean {
  if (!role) return false;
  return COURSE_EDITOR_AUTHORIZED_ROLES.includes(role as UserRole);
}

export function normalizeCourseToken(value?: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function enrichCentralCourseRecord(course: Course): Course {
  return {
    ...course,
    duration_years: course.duration_years || '4 Years (NEP Honours)',
    academic_year: course.academic_year || '2026-2027',
    academic_structure: course.academic_structure || 'semester',
    total_semesters: course.total_semesters || 8,
    status: course.status || 'Active',
  };
}

export function enrichCentralProgramRecord(program: DegreeProgram): DegreeProgram {
  const defaultDuration =
    program.degree_type === 'M.S.' || program.degree_type === 'MBA'
      ? '2 Years'
      : program.degree_type === 'Ph.D.'
      ? '4 Years'
      : '4 Years (NEP Honours)';
  const defaultSemesters =
    program.degree_type === 'M.S.' || program.degree_type === 'MBA' ? 4 : 8;

  return {
    ...program,
    duration_years: program.duration_years || defaultDuration,
    academic_year: program.academic_year || '2026-2027',
    academic_structure: program.academic_structure || 'semester',
    total_semesters: program.total_semesters || defaultSemesters,
    status: program.status || 'Active',
  };
}

/**
 * Resolves a central DegreeProgram or Course by immutable ID, official Course Code,
 * or canonical Course/Programme Name (including common DU B.Sc./B.A./B.Com aliases
 * mapped to the central programme registry).
 */
export function resolveCentralCourseOrProgram(params: {
  identifier: string;
  programs: DegreeProgram[];
  courses: Course[];
}): {
  matched: boolean;
  matchMode?: 'direct' | 'alias';
  entityType?: 'program' | 'course';
  program?: DegreeProgram;
  course?: Course;
  canonicalId?: string;
  canonicalCode?: string;
  canonicalName?: string;
  department?: string;
  status?: CourseRecordStatus;
} {
  const raw = String(params.identifier || '').trim();
  if (!raw) return { matched: false };

  const upper = raw.toUpperCase();
  const lower = raw.toLowerCase();
  const norm = normalizeCourseToken(raw);

  // 1. Exact Immutable ID or Official Code match in DegreePrograms
  for (const p of params.programs || []) {
    const enrichedP = enrichCentralProgramRecord(p);
    if (
      enrichedP.id.toUpperCase() === upper ||
      enrichedP.code.toUpperCase() === upper ||
      enrichedP.name.toLowerCase() === lower ||
      normalizeCourseToken(enrichedP.name) === norm ||
      `${enrichedP.code} ${enrichedP.name}`.toLowerCase() === lower ||
      `${enrichedP.code} — ${enrichedP.name}`.toLowerCase() === lower
    ) {
      return {
        matched: true,
        matchMode: 'direct',
        entityType: 'program',
        program: enrichedP,
        canonicalId: enrichedP.id,
        canonicalCode: enrichedP.code,
        canonicalName: enrichedP.name,
        department: enrichedP.department,
        status: enrichedP.status || 'Active',
      };
    }
  }

  // 2. Exact Immutable ID or Official Code match in Subject Courses
  for (const c of params.courses || []) {
    const enrichedC = enrichCentralCourseRecord(c);
    if (
      enrichedC.id.toUpperCase() === upper ||
      enrichedC.course_code.toUpperCase() === upper ||
      enrichedC.course_name.toLowerCase() === lower ||
      normalizeCourseToken(enrichedC.course_name) === norm ||
      `${enrichedC.course_code} ${enrichedC.course_name}`.toLowerCase() === lower ||
      `${enrichedC.course_code} — ${enrichedC.course_name}`.toLowerCase() === lower
    ) {
      return {
        matched: true,
        matchMode: 'direct',
        entityType: 'course',
        course: enrichedC,
        canonicalId: enrichedC.id,
        canonicalCode: enrichedC.course_code,
        canonicalName: enrichedC.course_name,
        department: enrichedC.department,
        status: enrichedC.status || 'Active',
      };
    }
  }

  // 3. Controlled Canonical Alias Resolution for Official DU Programme Names & Codes
  const aliasToProgramCode: Record<string, string> = {
    'bs csai': 'BS-CS',
    'b sc hons computer science': 'BS-CS',
    'bsc hons computer science': 'BS-CS',
    'b s in computer science artificial intelligence': 'BS-CS',
    'b sc hons mathematics': 'BS-CS',
    'b sc hons physics': 'BS-ECE',
    'b s in electrical computer engineering': 'BS-ECE',
    'b eng in mechanical robotics engineering': 'BS-ECE',
    'b sc hons biochemistry': 'BS-BIO',
    'b sc prog life sciences': 'BS-BIO',
    'b s in biotechnology molecular bioengineering': 'BS-BIO',
    'b s in computational biology genomics': 'BS-BIO',
    'b com hons': 'MBA-TECH',
    'b com prog': 'MBA-TECH',
    'b a hons economics': 'MBA-TECH',
    'b a hons business economics': 'MBA-TECH',
    'mba in technology leadership venture strategy': 'MBA-TECH',
    'm s in data science machine learning': 'MS-DS',
  };

  const mappedCode = aliasToProgramCode[norm];
  if (mappedCode) {
    const aliasProg = (params.programs || []).find(
      (p) => p.code.toUpperCase() === mappedCode.toUpperCase()
    );
    if (aliasProg) {
      const enrichedP = enrichCentralProgramRecord(aliasProg);
      return {
        matched: true,
        matchMode: 'alias',
        entityType: 'program',
        program: enrichedP,
        canonicalId: enrichedP.id,
        canonicalCode: enrichedP.code,
        canonicalName: enrichedP.name,
        department: enrichedP.department,
        status: enrichedP.status || 'Active',
      };
    }
  }

  return { matched: false };
}

export function buildDeterministicCourseSlug(value: string): string {
  return String(value || 'general')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || 'general';
}

export function buildDeterministicCourseCode(name: string): string {
  const clean = String(name || 'CRS').trim();
  if (/^[A-Z]{2,5}-\d{2,4}$/i.test(clean)) {
    return clean.toUpperCase();
  }
  const stopWords = new Set(['in', 'of', 'and', 'the', 'for', 'with', 'studies', 'programme', 'program', 'course']);
  const tokens = clean
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0 && !stopWords.has(t.toLowerCase()));
  if (tokens.length === 1) {
    return `CRS-${tokens[0].slice(0, 4).toUpperCase()}`;
  }
  const letters = tokens
    .slice(0, 3)
    .map((t) => t.slice(0, 2).toUpperCase())
    .join('');
  return `${letters || 'CRS'}-101`;
}

/**
 * Links a Student record to its authoritative central `program_id` and `course_id`
 * so all downstream modules reference immutable IDs instead of fragile name strings.
 * When a student's `course` or `program` is changed to a new course, updates `program_id`,
 * `course_id`, `enrolled_course_ids`, and `enrolled_subjects` to reflect the new course.
 */
export function linkStudentToCentralCourseRegistry(
  student: Student,
  programs: DegreeProgram[],
  courses: Course[],
  classAllocations?: ClassAllocation[]
): Student {
  let updated: Student = { ...student };
  const previousProgramId = updated.program_id;
  const candidateCourseText = String(updated.course || updated.program || '').trim();

  // Check if the explicit course/program text differs from the currently stored program_id
  const currentProgById = updated.program_id
    ? (programs || []).find((p) => p.id === updated.program_id)
    : undefined;

  const textMatchesCurrentProgId =
    currentProgById &&
    (!candidateCourseText ||
      currentProgById.name.toLowerCase() === candidateCourseText.toLowerCase() ||
      currentProgById.code.toLowerCase() === candidateCourseText.toLowerCase() ||
      currentProgById.id.toLowerCase() === candidateCourseText.toLowerCase());

  if (currentProgById && textMatchesCurrentProgId) {
    updated = {
      ...updated,
      program_id: currentProgById.id,
      program: currentProgById.name,
      course: currentProgById.name,
      department: currentProgById.department || updated.department,
    };
  } else {
    // Resolve from the updated course/program text first, or fall back to program_id / course_id
    const progResolved = resolveCentralCourseOrProgram({
      identifier: candidateCourseText || updated.program_id || updated.course_id || '',
      programs,
      courses,
    });

    if (progResolved.matched && progResolved.entityType === 'program' && progResolved.program) {
      updated = {
        ...updated,
        program_id: progResolved.program.id,
        program: progResolved.program.name,
        course: progResolved.program.name,
        department: progResolved.program.department || updated.department,
      };
    } else if (progResolved.matched && progResolved.entityType === 'course' && progResolved.course) {
      const matchedCourse = progResolved.course;
      const parentProg = matchedCourse.program_id
        ? (programs || []).find((p) => p.id === matchedCourse.program_id)
        : (programs || []).find(
            (p) =>
              p.name.toLowerCase() === (matchedCourse.program || '').toLowerCase() ||
              p.department.toLowerCase() === matchedCourse.department.toLowerCase()
          );
      updated = {
        ...updated,
        program_id: parentProg?.id || matchedCourse.program_id || `prog-${buildDeterministicCourseSlug(matchedCourse.course_name)}`,
        course_id: matchedCourse.id,
        program: parentProg?.name || matchedCourse.course_name,
        course: parentProg?.name || matchedCourse.course_name,
        department: matchedCourse.department || updated.department,
      };
    } else if (candidateCourseText) {
      // Custom or newly uploaded course not yet in programs array: assign deterministic permanent program_id
      const slug = buildDeterministicCourseSlug(candidateCourseText);
      updated = {
        ...updated,
        program_id: `prog-${slug}`,
        course_id: `crs-${slug}`,
        program: candidateCourseText,
        course: candidateCourseText,
      };
    }
  }

  // Synchronize subject course enrolments whenever the student's course/program changed or is linked
  const programChanged =
    Boolean(previousProgramId && updated.program_id && previousProgramId !== updated.program_id) ||
    Boolean(
      candidateCourseText &&
        currentProgById &&
        !textMatchesCurrentProgId
    );

  const targetProgramNameLower = String(updated.program || updated.course || '').trim().toLowerCase();
  const targetProgramId = updated.program_id;
  const targetDeptLower = String(updated.department || '').trim().toLowerCase();

  // Find matching subjects from active classAllocations and central courses for this student's course
  const matchingAllocations = (classAllocations || []).filter(
    (a) =>
      a.active !== false &&
      ((targetProgramId && a.program_id && a.program_id === targetProgramId) ||
        a.program.trim().toLowerCase() === targetProgramNameLower)
  );

  const matchingCourses = (courses || []).filter(
    (c) =>
      (targetProgramId && c.program_id && c.program_id === targetProgramId) ||
      (c.program && c.program.trim().toLowerCase() === targetProgramNameLower) ||
      c.course_name.trim().toLowerCase() === targetProgramNameLower ||
      matchingAllocations.some((a) => a.course_id === c.id || a.course_code === c.course_code)
  );

  // If no direct program-level course matched, fall back to department courses
  const effectiveCourses =
    matchingCourses.length > 0
      ? matchingCourses
      : (courses || []).filter((c) => c.department.trim().toLowerCase() === targetDeptLower);

  if (programChanged || !Array.isArray(updated.enrolled_subjects) || updated.enrolled_subjects.length === 0) {
    const newSubjects: StudentSubjectEnrolment[] = [];
    const seenCourseIds = new Set<string>();

    for (const alloc of matchingAllocations) {
      if (seenCourseIds.has(alloc.course_id)) continue;
      seenCourseIds.add(alloc.course_id);
      newSubjects.push({
        course_id: alloc.course_id,
        course_code: alloc.course_code,
        subject_name: alloc.subject || alloc.course_name,
        course_name: alloc.course_name,
        category: alloc.subject_category || 'Core',
        academic_year: updated.academic_year || alloc.academic_year || '2026-2027',
        year_of_study: updated.year_of_study || alloc.year_of_study,
        semester: updated.semester || alloc.semester,
        section: updated.section || alloc.section || 'Section A',
        status: 'Active',
      });
    }

    for (const crs of effectiveCourses) {
      if (seenCourseIds.has(crs.id)) continue;
      seenCourseIds.add(crs.id);
      newSubjects.push({
        course_id: crs.id,
        course_code: crs.course_code,
        subject_name: crs.course_name,
        course_name: crs.course_name,
        category: 'Core',
        academic_year: updated.academic_year || crs.academic_year || '2026-2027',
        semester: updated.semester || crs.semester || crs.term,
        section: updated.section || 'Section A',
        status: 'Active',
      });
    }

    if (newSubjects.length > 0) {
      updated = {
        ...updated,
        course_id: newSubjects[0].course_id,
        enrolled_subjects: newSubjects,
        enrolled_course_ids: Array.from(
          new Set(newSubjects.flatMap((s) => [s.course_id, s.course_code]).filter(Boolean))
        ),
      };
    }
  } else if (effectiveCourses.length > 0 || matchingAllocations.length > 0) {
    // Ensure at least the primary course_id and enrolled_course_ids include the course's active subjects
    const existingSubjs = [...(updated.enrolled_subjects || [])];
    const enrolledIdSet = new Set<string>(updated.enrolled_course_ids || []);
    for (const alloc of matchingAllocations) {
      enrolledIdSet.add(alloc.course_id);
      enrolledIdSet.add(alloc.course_code);
      if (!existingSubjs.some((s) => s.course_id === alloc.course_id)) {
        existingSubjs.push({
          course_id: alloc.course_id,
          course_code: alloc.course_code,
          subject_name: alloc.subject || alloc.course_name,
          course_name: alloc.course_name,
          category: alloc.subject_category || 'Core',
          academic_year: updated.academic_year || alloc.academic_year || '2026-2027',
          year_of_study: updated.year_of_study || alloc.year_of_study,
          semester: updated.semester || alloc.semester,
          section: updated.section || alloc.section || 'Section A',
          status: 'Active',
        });
      }
    }
    for (const crs of effectiveCourses) {
      enrolledIdSet.add(crs.id);
      enrolledIdSet.add(crs.course_code);
    }
    updated = {
      ...updated,
      course_id: updated.course_id || existingSubjs[0]?.course_id || effectiveCourses[0]?.id,
      enrolled_subjects: existingSubjs,
      enrolled_course_ids: Array.from(enrolledIdSet),
    };
  }

  return updated;
}

export type CourseValidationDiagnosticReason =
  | 'VALID_ACTIVE_MATCH'
  | 'VALID_ALIAS_MATCH'
  | 'MISSING_COURSE_ID'
  | 'UNRECOGNIZED_COURSE_ID'
  | 'INACTIVE_OR_ARCHIVED_COURSE'
  | 'DEPARTMENT_COURSE_MISMATCH';

export interface CentralRegistrySuggestion {
  id: string;
  code: string;
  name: string;
  department: string;
  entityType: 'program' | 'course';
  status: CourseRecordStatus;
  similarityScore: number;
}

/**
 * Computes a deterministic similarity score (0..100) between a raw CSV course/department input
 * and a Central Registry Course or DegreeProgram candidate for auto-suggest & bulk remapping.
 */
export function computeCourseSimilarityScore(
  rawCourseInput: string,
  candidate: { id: string; code: string; name: string; department: string },
  rawDepartmentInput?: string
): number {
  const normInput = normalizeCourseToken(rawCourseInput);
  const normDept = normalizeCourseToken(rawDepartmentInput);
  const normCandName = normalizeCourseToken(candidate.name);
  const normCandCode = normalizeCourseToken(candidate.code);
  const normCandId = normalizeCourseToken(candidate.id);
  const normCandDept = normalizeCourseToken(candidate.department);

  if (!normInput) {
    // If course is missing, rank by matching department first
    if (normDept && normCandDept && (normCandDept.includes(normDept) || normDept.includes(normCandDept))) {
      return 68;
    }
    return 40;
  }

  if (normInput === normCandId || normInput === normCandCode || normInput === normCandName) {
    return 100;
  }

  let score = 0;

  // Substring containment check
  if (normCandName.includes(normInput) || normInput.includes(normCandName)) {
    score += 45;
  }
  if (normCandCode && (normInput.includes(normCandCode) || normCandCode.includes(normInput))) {
    score += 35;
  }

  // Token overlap scoring
  const stopWords = new Set(['in', 'of', 'and', 'the', 'degree', 'course', 'program', 'programme', 'unregistered']);
  const inputTokens = normInput.split(' ').filter((t) => t.length > 1 && !stopWords.has(t));
  const candTokens = new Set(
    `${normCandCode} ${normCandName} ${normCandDept}`
      .split(' ')
      .filter((t) => t.length > 1)
  );

  if (inputTokens.length > 0) {
    let matchedTokens = 0;
    for (const tok of inputTokens) {
      if (candTokens.has(tok)) {
        matchedTokens += 1;
      } else {
        for (const cTok of candTokens) {
          if (cTok.startsWith(tok) || tok.startsWith(cTok)) {
            matchedTokens += 0.65;
            break;
          }
        }
      }
    }
    score += Math.round((matchedTokens / inputTokens.length) * 55);
  }

  // Department affinity boost
  if (normDept && normCandDept) {
    if (normDept === normCandDept) {
      score += 22;
    } else if (normCandDept.includes(normDept) || normDept.includes(normCandDept)) {
      score += 14;
    }
  }

  return Math.min(99, Math.max(15, score));
}

export type CourseValidationDiagnosticSeverity =
  | 'blocking_error'
  | 'alignment_warning'
  | 'nominal';

export interface ExpectedCentralRegistrySpec {
  id: string;
  code: string;
  name: string;
  department: string;
  status: CourseRecordStatus;
  entityType: 'program' | 'course';
  comparisonType: 'matched_record' | 'recommended_closest_match';
  similarityScore: number;
}

/**
 * Dedicated Bulk Student Import Course Registry Validation Service.
 * Checks if the course ID / code / name in the CSV row matches an active record
 * in the central Course & Programme Registry, returning descriptive errors,
 * diagnostic reason codes, severity classification, expected registry specifications,
 * and ranked auto-suggestions if invalid.
 */
export interface BulkImportCourseValidationResult {
  valid: boolean;
  reasonCode: CourseValidationDiagnosticReason;
  reasonBadgeLabel: string;
  severity: CourseValidationDiagnosticSeverity;
  remediationHint: string;
  error?: string;
  departmentMismatchWarning?: string;
  matchedEntityType?: 'program' | 'course';
  canonicalCourseId?: string;
  canonicalCourseCode?: string;
  canonicalCourseName?: string;
  canonicalDepartment?: string;
  status?: CourseRecordStatus;
  expectedRegistrySpec?: ExpectedCentralRegistrySpec;
  recommendedCourse?: CentralRegistrySuggestion;
  suggestedCourses: CentralRegistrySuggestion[];
}

export function validateBulkImportCourseAgainstCentralRegistry(params: {
  rawCourseInput: string;
  rawDepartmentInput?: string;
  programs: DegreeProgram[];
  courses: Course[];
}): BulkImportCourseValidationResult {
  const { rawCourseInput, rawDepartmentInput, programs, courses } = params;
  const trimmed = String(rawCourseInput || '').trim();
  const trimmedDept = String(rawDepartmentInput || '').trim();

  const allCandidates: CentralRegistrySuggestion[] = [
    ...(programs || []).map((p) => {
      const ep = enrichCentralProgramRecord(p);
      return {
        id: ep.id,
        code: ep.code,
        name: ep.name,
        department: ep.department,
        entityType: 'program' as const,
        status: ep.status || 'Active',
        similarityScore: computeCourseSimilarityScore(
          trimmed,
          { id: ep.id, code: ep.code, name: ep.name, department: ep.department },
          trimmedDept
        ),
      };
    }),
    ...(courses || []).map((c) => {
      const ec = enrichCentralCourseRecord(c);
      return {
        id: ec.id,
        code: ec.course_code,
        name: ec.course_name,
        department: ec.department,
        entityType: 'course' as const,
        status: ec.status || 'Active',
        similarityScore: computeCourseSimilarityScore(
          trimmed,
          { id: ec.id, code: ec.course_code, name: ec.course_name, department: ec.department },
          trimmedDept
        ),
      };
    }),
  ];

  // Prefer Active candidates in recommendations
  const activeRankedSuggestions = [...allCandidates]
    .filter((c) => c.status !== 'Inactive' && c.status !== 'Archived')
    .sort((a, b) => b.similarityScore - a.similarityScore);

  const suggestedCourses = (activeRankedSuggestions.length > 0 ? activeRankedSuggestions : allCandidates).slice(0, 6);
  const recommendedCourse = suggestedCourses[0];

  if (!trimmed) {
    const sampleCodes = suggestedCourses
      .slice(0, 4)
      .map((s) => `${s.id} (${s.code})`)
      .join(', ');
    return {
      valid: false,
      reasonCode: 'MISSING_COURSE_ID',
      reasonBadgeLabel: 'Missing Course ID',
      severity: 'blocking_error',
      remediationHint: recommendedCourse
        ? `Select an active Central Course ID or apply suggested match ${recommendedCourse.id} (${recommendedCourse.code}).`
        : 'Select an active Course ID from the Central Course Registry.',
      error: `Missing required Course / Course ID. Specify an official Central Course ID or Code (e.g., ${sampleCodes}).`,
      expectedRegistrySpec: recommendedCourse
        ? {
            id: recommendedCourse.id,
            code: recommendedCourse.code,
            name: recommendedCourse.name,
            department: recommendedCourse.department,
            status: recommendedCourse.status,
            entityType: recommendedCourse.entityType,
            comparisonType: 'recommended_closest_match',
            similarityScore: recommendedCourse.similarityScore,
          }
        : undefined,
      recommendedCourse,
      suggestedCourses,
    };
  }

  const resolved = resolveCentralCourseOrProgram({
    identifier: trimmed,
    programs,
    courses,
  });

  if (!resolved.matched || !resolved.canonicalId) {
    const sampleCodes = suggestedCourses
      .slice(0, 4)
      .map((s) => `${s.id} [${s.code}: ${s.name}]`)
      .join('; ');
    return {
      valid: false,
      reasonCode: 'UNRECOGNIZED_COURSE_ID',
      reasonBadgeLabel: 'ID Not Found',
      severity: 'blocking_error',
      remediationHint: recommendedCourse
        ? `Remap to closest Central Registry ID ${recommendedCourse.id} (${recommendedCourse.code} — ${recommendedCourse.similarityScore}% match) or register as a new official course.`
        : 'Remap to an existing Central Registry Course ID or register this course in the Central Registry.',
      error: `ID Not Found for '${trimmed}': Does not match any official Course ID or Code in the Central Course Registry. Valid examples: ${sampleCodes}.`,
      expectedRegistrySpec: recommendedCourse
        ? {
            id: recommendedCourse.id,
            code: recommendedCourse.code,
            name: recommendedCourse.name,
            department: recommendedCourse.department,
            status: recommendedCourse.status,
            entityType: recommendedCourse.entityType,
            comparisonType: 'recommended_closest_match',
            similarityScore: recommendedCourse.similarityScore,
          }
        : undefined,
      recommendedCourse,
      suggestedCourses,
    };
  }

  if (resolved.status === 'Inactive' || resolved.status === 'Archived') {
    return {
      valid: false,
      reasonCode: 'INACTIVE_OR_ARCHIVED_COURSE',
      reasonBadgeLabel: 'Course Inactive',
      severity: 'blocking_error',
      remediationHint: `Reactivate '${resolved.canonicalCode}' (${resolved.canonicalId}) to 'Active' status in the Central Registry, or remap this student row to an active course.`,
      matchedEntityType: resolved.entityType,
      canonicalCourseId: resolved.canonicalId,
      canonicalCourseCode: resolved.canonicalCode,
      canonicalCourseName: resolved.canonicalName,
      canonicalDepartment: resolved.department,
      status: resolved.status,
      error: `Course Inactive: '${resolved.canonicalCode} — ${resolved.canonicalName}' (ID: ${resolved.canonicalId}) has status '${resolved.status}' and cannot accept new bulk student enrollments.`,
      expectedRegistrySpec: {
        id: resolved.canonicalId,
        code: resolved.canonicalCode || resolved.canonicalId,
        name: resolved.canonicalName || trimmed,
        department: resolved.department || trimmedDept,
        status: resolved.status,
        entityType: resolved.entityType || 'program',
        comparisonType: 'matched_record',
        similarityScore: 100,
      },
      recommendedCourse,
      suggestedCourses,
    };
  }

  const hasDeptMismatch =
    Boolean(trimmedDept) &&
    Boolean(resolved.department) &&
    normalizeCourseToken(trimmedDept) !== normalizeCourseToken(resolved.department);

  const reasonCode: CourseValidationDiagnosticReason = hasDeptMismatch
    ? 'DEPARTMENT_COURSE_MISMATCH'
    : resolved.matchMode === 'alias'
    ? 'VALID_ALIAS_MATCH'
    : 'VALID_ACTIVE_MATCH';

  const reasonBadgeLabel =
    reasonCode === 'DEPARTMENT_COURSE_MISMATCH'
      ? 'Department Mismatch'
      : reasonCode === 'VALID_ALIAS_MATCH'
      ? 'Alias Resolved'
      : 'Verified Active';

  const severity: CourseValidationDiagnosticSeverity =
    reasonCode === 'DEPARTMENT_COURSE_MISMATCH' ? 'alignment_warning' : 'nominal';

  return {
    valid: true,
    reasonCode,
    reasonBadgeLabel,
    severity,
    remediationHint: hasDeptMismatch
      ? `Align CSV department '${trimmedDept}' to Central Registry department '${resolved.department}' for ${resolved.canonicalCode} (${resolved.canonicalId}).`
      : `Verified and linked to Central Registry ID ${resolved.canonicalId} (${resolved.canonicalCode}).`,
    departmentMismatchWarning: hasDeptMismatch
      ? `Department Mismatch: CSV department '${trimmedDept}' differs from Central Registry department '${resolved.department}' for ${resolved.canonicalCode}.`
      : undefined,
    matchedEntityType: resolved.entityType,
    canonicalCourseId: resolved.canonicalId,
    canonicalCourseCode: resolved.canonicalCode,
    canonicalCourseName: resolved.canonicalName,
    canonicalDepartment: resolved.department,
    status: resolved.status || 'Active',
    expectedRegistrySpec: {
      id: resolved.canonicalId,
      code: resolved.canonicalCode || resolved.canonicalId,
      name: resolved.canonicalName || trimmed,
      department: resolved.department || trimmedDept,
      status: resolved.status || 'Active',
      entityType: resolved.entityType || 'program',
      comparisonType: 'matched_record',
      similarityScore: 100,
    },
    recommendedCourse: {
      id: resolved.canonicalId,
      code: resolved.canonicalCode || resolved.canonicalId,
      name: resolved.canonicalName || trimmed,
      department: resolved.department || trimmedDept,
      entityType: resolved.entityType || 'program',
      status: resolved.status || 'Active',
      similarityScore: 100,
    },
    suggestedCourses,
  };
}

export interface BulkImportCourseGroupSummary {
  groupKey: string;
  rawCourseInput: string;
  rawDepartmentSample: string;
  rowCount: number;
  rowNumbers: number[];
  studentIds: string[];
  validation: BulkImportCourseValidationResult;
}

export interface BulkImportPerCourseRegistryCount {
  canonicalId: string;
  canonicalCode: string;
  canonicalName: string;
  department: string;
  entityType: 'program' | 'course';
  status: CourseRecordStatus;
  rowCount: number;
  rowNumbers: number[];
}

export interface BulkImportCourseRowDiagnostic {
  row_number: number;
  student_id: string;
  student_name: string;
  raw_course_input: string;
  raw_department_input: string;
  validation: BulkImportCourseValidationResult;
}

export interface BulkImportCourseBatchAnalysis {
  totalRows: number;
  validCount: number;
  validDirectCount: number;
  validAliasCount: number;
  invalidCount: number;
  missingCourseCount: number;
  unrecognizedCourseCount: number;
  inactiveCourseCount: number;
  departmentMismatchCount: number;
  courseGroups: BulkImportCourseGroupSummary[];
  perCourseBreakdown: BulkImportPerCourseRegistryCount[];
  rowDiagnostics: BulkImportCourseRowDiagnostic[];
  rowDiagnosticsByRowNumber: Record<number, BulkImportCourseRowDiagnostic>;
}

/**
 * Aggregates an entire bulk student import batch against the Central Course Registry,
 * producing live summary metrics, per-course breakdowns, distinct CSV-to-Registry groups,
 * and row-level diagnostics for the Course Validation Service component.
 */
export function analyzeBulkImportCourseBatch(params: {
  rows: {
    row_number: number;
    student_id: string;
    student_name: string;
    raw_course: string;
    raw_department?: string;
  }[];
  programs: DegreeProgram[];
  courses: Course[];
}): BulkImportCourseBatchAnalysis {
  const { rows, programs, courses } = params;

  let validCount = 0;
  let validDirectCount = 0;
  let validAliasCount = 0;
  let invalidCount = 0;
  let missingCourseCount = 0;
  let unrecognizedCourseCount = 0;
  let inactiveCourseCount = 0;
  let departmentMismatchCount = 0;

  const groupMap = new Map<string, BulkImportCourseGroupSummary>();
  const breakdownMap = new Map<string, BulkImportPerCourseRegistryCount>();
  const rowDiagnostics: BulkImportCourseRowDiagnostic[] = [];
  const rowDiagnosticsByRowNumber: Record<number, BulkImportCourseRowDiagnostic> = {};

  for (const r of rows || []) {
    const rawCourse = String(r.raw_course || '').trim();
    const rawDept = String(r.raw_department || '').trim();
    const validation = validateBulkImportCourseAgainstCentralRegistry({
      rawCourseInput: rawCourse,
      rawDepartmentInput: rawDept,
      programs,
      courses,
    });

    if (validation.valid) {
      validCount += 1;
      if (validation.reasonCode === 'VALID_ALIAS_MATCH') {
        validAliasCount += 1;
      } else {
        validDirectCount += 1;
      }
      if (validation.reasonCode === 'DEPARTMENT_COURSE_MISMATCH') {
        departmentMismatchCount += 1;
      }

      if (validation.canonicalCourseId) {
        const existingB = breakdownMap.get(validation.canonicalCourseId);
        if (existingB) {
          existingB.rowCount += 1;
          existingB.rowNumbers.push(r.row_number);
        } else {
          breakdownMap.set(validation.canonicalCourseId, {
            canonicalId: validation.canonicalCourseId,
            canonicalCode: validation.canonicalCourseCode || validation.canonicalCourseId,
            canonicalName: validation.canonicalCourseName || rawCourse,
            department: validation.canonicalDepartment || rawDept,
            entityType: validation.matchedEntityType || 'program',
            status: validation.status || 'Active',
            rowCount: 1,
            rowNumbers: [r.row_number],
          });
        }
      }
    } else {
      invalidCount += 1;
      if (validation.reasonCode === 'MISSING_COURSE_ID') {
        missingCourseCount += 1;
      } else if (validation.reasonCode === 'INACTIVE_OR_ARCHIVED_COURSE') {
        inactiveCourseCount += 1;
      } else {
        unrecognizedCourseCount += 1;
      }
    }

    const groupKey = rawCourse ? rawCourse.toLowerCase() : '__missing_course__';
    const existingGroup = groupMap.get(groupKey);
    if (existingGroup) {
      existingGroup.rowCount += 1;
      existingGroup.rowNumbers.push(r.row_number);
      if (r.student_id) existingGroup.studentIds.push(r.student_id);
      if (!existingGroup.rawDepartmentSample && rawDept) {
        existingGroup.rawDepartmentSample = rawDept;
      }
    } else {
      groupMap.set(groupKey, {
        groupKey,
        rawCourseInput: rawCourse,
        rawDepartmentSample: rawDept,
        rowCount: 1,
        rowNumbers: [r.row_number],
        studentIds: r.student_id ? [r.student_id] : [],
        validation,
      });
    }

    const rowDiag: BulkImportCourseRowDiagnostic = {
      row_number: r.row_number,
      student_id: r.student_id,
      student_name: r.student_name,
      raw_course_input: rawCourse,
      raw_department_input: rawDept,
      validation,
    };
    rowDiagnostics.push(rowDiag);
    rowDiagnosticsByRowNumber[r.row_number] = rowDiag;
  }

  // Sort groups: invalid first, then department mismatch, then valid
  const courseGroups = Array.from(groupMap.values()).sort((a, b) => {
    if (a.validation.valid !== b.validation.valid) {
      return a.validation.valid ? 1 : -1;
    }
    if (
      (a.validation.reasonCode === 'DEPARTMENT_COURSE_MISMATCH') !==
      (b.validation.reasonCode === 'DEPARTMENT_COURSE_MISMATCH')
    ) {
      return a.validation.reasonCode === 'DEPARTMENT_COURSE_MISMATCH' ? -1 : 1;
    }
    return b.rowCount - a.rowCount;
  });

  const perCourseBreakdown = Array.from(breakdownMap.values()).sort((a, b) => b.rowCount - a.rowCount);

  return {
    totalRows: (rows || []).length,
    validCount,
    validDirectCount,
    validAliasCount,
    invalidCount,
    missingCourseCount,
    unrecognizedCourseCount,
    inactiveCourseCount,
    departmentMismatchCount,
    courseGroups,
    perCourseBreakdown,
    rowDiagnostics,
    rowDiagnosticsByRowNumber,
  };
}

/**
 * Returns all students enrolled in a specific Course or DegreeProgram by immutable ID
 * (with fallback to canonical code/name so existing students are seamlessly included).
 */
export function getStudentsEnrolledInCentralCourse(params: {
  targetId: string;
  entityType: 'course' | 'program';
  students: Student[];
  courses: Course[];
  programs: DegreeProgram[];
}): Student[] {
  const { targetId, entityType, students, courses, programs } = params;

  if (entityType === 'program') {
    const prog = (programs || []).find((p) => p.id === targetId || p.code === targetId);
    if (!prog) return [];
    return (students || []).filter((s) => {
      if (s.program_id && s.program_id === prog.id) return true;
      if (s.program.toLowerCase() === prog.name.toLowerCase()) return true;
      if ((s.course || '').toLowerCase() === prog.name.toLowerCase()) return true;
      const resolved = resolveCentralCourseOrProgram({
        identifier: s.program_id || s.program || s.course || '',
        programs,
        courses,
      });
      return resolved.canonicalId === prog.id;
    });
  }

  const crs = (courses || []).find((c) => c.id === targetId || c.course_code === targetId);
  if (!crs) return [];

  return (students || []).filter((s) => {
    if (s.course_id === crs.id) return true;
    if ((s.enrolled_course_ids || []).includes(crs.id)) return true;
    if ((s.enrolled_course_ids || []).includes(crs.course_code)) return true;
    if (
      (s.enrolled_subjects || []).some(
        (sub) => sub.course_id === crs.id || sub.course_code === crs.course_code
      )
    ) {
      return true;
    }
    return false;
  });
}

export interface CourseEditImpactSummary {
  entityType: 'course' | 'program';
  targetId: string;
  oldCode: string;
  newCode: string;
  oldName: string;
  newName: string;
  fieldDiffs: AuditFieldDiff[];
  enrolledStudents: Student[];
  enrolledStudentsCount: number;
  affectedAllocationsCount: number;
  affectedExamGradesCount: number;
  affectedFeeInvoicesCount: number;
  affectedApplicantsCount: number;
}

/**
 * Computes the Pre-Save Confirmation Preview & Downstream Synchronization Impact Summary
 * before an authorized user commits edits to a central Course or DegreeProgram.
 */
export function computeCourseEditImpactSummary(params: {
  entityType: 'course' | 'program';
  existingCourse?: Course;
  updatedCourse?: Partial<Course>;
  existingProgram?: DegreeProgram;
  updatedProgram?: Partial<DegreeProgram>;
  students: Student[];
  courses: Course[];
  programs: DegreeProgram[];
  classAllocations: ClassAllocation[];
  examGrades: ExamGrade[];
  feeInvoices: FeeInvoice[];
  applicants?: StudentApplicant[];
}): CourseEditImpactSummary {
  const {
    entityType,
    existingCourse,
    updatedCourse,
    existingProgram,
    updatedProgram,
    students,
    courses,
    programs,
    classAllocations,
    examGrades,
    feeInvoices,
    applicants = [],
  } = params;

  if (entityType === 'program' && existingProgram) {
    const mergedProg: DegreeProgram = {
      ...enrichCentralProgramRecord(existingProgram),
      ...updatedProgram,
    };
    const fieldDiffs = computeRecordFieldDiffs(existingProgram, mergedProg, [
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
    const enrolledStudents = getStudentsEnrolledInCentralCourse({
      targetId: existingProgram.id,
      entityType: 'program',
      students,
      courses,
      programs,
    });
    const enrolledIds = new Set(enrolledStudents.map((s) => s.student_id));
    const affectedAllocationsCount = (classAllocations || []).filter(
      (a) =>
        a.program.toLowerCase() === existingProgram.name.toLowerCase() ||
        a.department.toLowerCase() === existingProgram.department.toLowerCase()
    ).length;
    const affectedExamGradesCount = (examGrades || []).filter((g) =>
      enrolledIds.has(g.student_id)
    ).length;
    const affectedFeeInvoicesCount = (feeInvoices || []).filter(
      (inv) =>
        inv.program.toLowerCase() === existingProgram.name.toLowerCase() ||
        enrolledIds.has(inv.student_id)
    ).length;
    const affectedApplicantsCount = (applicants || []).filter(
      (app) =>
        app.program_id === existingProgram.id ||
        app.program_applied.toLowerCase() === existingProgram.name.toLowerCase()
    ).length;

    return {
      entityType: 'program',
      targetId: existingProgram.id,
      oldCode: existingProgram.code,
      newCode: mergedProg.code,
      oldName: existingProgram.name,
      newName: mergedProg.name,
      fieldDiffs,
      enrolledStudents,
      enrolledStudentsCount: enrolledStudents.length,
      affectedAllocationsCount,
      affectedExamGradesCount,
      affectedFeeInvoicesCount,
      affectedApplicantsCount,
    };
  }

  const baseCourse = enrichCentralCourseRecord(
    existingCourse || {
      id: 'crs-unknown',
      course_code: '',
      course_name: '',
      department: '',
      credits: 4,
      instructor: '',
      enrolled_count: 0,
      max_capacity: 50,
      schedule: '',
      room: '',
      term: '',
    }
  );
  const mergedCourse: Course = {
    ...baseCourse,
    ...updatedCourse,
  };

  const fieldDiffs = computeRecordFieldDiffs(baseCourse, mergedCourse, [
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

  const enrolledStudents = getStudentsEnrolledInCentralCourse({
    targetId: baseCourse.id,
    entityType: 'course',
    students,
    courses,
    programs,
  });

  const affectedAllocationsCount = (classAllocations || []).filter(
    (a) => a.course_id === baseCourse.id || a.course_code === baseCourse.course_code
  ).length;
  const affectedExamGradesCount = (examGrades || []).filter(
    (g) => g.course_id === baseCourse.id || g.course_code === baseCourse.course_code
  ).length;
  const enrolledStudentIds = new Set(enrolledStudents.map((s) => s.student_id));
  const affectedFeeInvoicesCount = (feeInvoices || []).filter((inv) =>
    enrolledStudentIds.has(inv.student_id)
  ).length;

  return {
    entityType: 'course',
    targetId: baseCourse.id,
    oldCode: baseCourse.course_code,
    newCode: mergedCourse.course_code,
    oldName: baseCourse.course_name,
    newName: mergedCourse.course_name,
    fieldDiffs,
    enrolledStudents,
    enrolledStudentsCount: enrolledStudents.length,
    affectedAllocationsCount,
    affectedExamGradesCount,
    affectedFeeInvoicesCount,
    affectedApplicantsCount: 0,
  };
}

/**
 * Validates a Course or DegreeProgram edit request against RBAC permissions,
 * required schema fields, and duplicate course code constraints.
 */
export function validateCourseUpdateRequest(params: {
  actorRole?: UserRole | string;
  entityType: 'course' | 'program';
  targetId: string;
  updates: Partial<Course & DegreeProgram>;
  existingCourses: Course[];
  existingPrograms: DegreeProgram[];
}): {
  authorized: boolean;
  valid: boolean;
  status: number;
  error?: string;
} {
  const { actorRole, entityType, targetId, updates, existingCourses, existingPrograms } = params;

  if (!canActorEditCentralCourses(actorRole)) {
    return {
      authorized: false,
      valid: false,
      status: 403,
      error: `Access Denied (403): Role '${actorRole || 'anonymous'}' is not permitted to edit official course information. Only Super Admin, Principal, and Authorised Administration may modify central courses.`,
    };
  }

  if (entityType === 'course') {
    const existing = (existingCourses || []).find((c) => c.id === targetId);
    if (!existing) {
      return {
        authorized: true,
        valid: false,
        status: 404,
        error: `Course ID '${targetId}' not found in the central Course Registry.`,
      };
    }

    const nextCode = String(updates.course_code ?? existing.course_code).trim();
    const nextName = String(updates.course_name ?? existing.course_name).trim();
    const nextDept = String(updates.department ?? existing.department).trim();

    if (!nextCode || !nextName || !nextDept) {
      return {
        authorized: true,
        valid: false,
        status: 400,
        error: 'Course Code, Course Name, and Department are required fields.',
      };
    }

    const duplicateCode = (existingCourses || []).find(
      (c) => c.id !== targetId && String(c.course_code ?? '').trim().toUpperCase() === nextCode.toUpperCase()
    );
    if (duplicateCode) {
      return {
        authorized: true,
        valid: false,
        status: 409,
        error: `Duplicate Course Code '${nextCode}': Already assigned to course '${duplicateCode.course_name}' (ID: ${duplicateCode.id}).`,
      };
    }

    return { authorized: true, valid: true, status: 200 };
  }

  const existingProg = (existingPrograms || []).find((p) => p.id === targetId);
  if (!existingProg) {
    return {
      authorized: true,
      valid: false,
      status: 404,
      error: `Programme ID '${targetId}' not found in the central Course Registry.`,
    };
  }

  const nextProgCode = String(updates.code ?? existingProg.code).trim();
  const nextProgName = String(updates.name ?? existingProg.name).trim();
  const nextProgDept = String(updates.department ?? existingProg.department).trim();

  if (!nextProgCode || !nextProgName || !nextProgDept) {
    return {
      authorized: true,
      valid: false,
      status: 400,
      error: 'Programme Code, Programme Name, and Department are required fields.',
    };
  }

  const duplicateProgCode = (existingPrograms || []).find(
    (p) => p.id !== targetId && String(p.code ?? '').trim().toUpperCase() === nextProgCode.toUpperCase()
  );
  if (duplicateProgCode) {
    return {
      authorized: true,
      valid: false,
      status: 409,
      error: `Duplicate Programme Code '${nextProgCode}': Already assigned to '${duplicateProgCode.name}' (ID: ${duplicateProgCode.id}).`,
    };
  }

  return { authorized: true, valid: true, status: 200 };
}

/**
 * Prevents accidental deletion of any Course or DegreeProgram that has enrolled students.
 * Instructs authorized administrators to mark the course as 'Inactive' or 'Archived' instead.
 */
export function validateCourseDeletionGuard(params: {
  actorRole?: UserRole | string;
  entityType: 'course' | 'program';
  targetId: string;
  students: Student[];
  courses: Course[];
  programs: DegreeProgram[];
}): {
  allowed: boolean;
  status: number;
  enrolledCount: number;
  error?: string;
  recommendedAction?: 'set_inactive';
} {
  const { actorRole, entityType, targetId, students, courses, programs } = params;

  if (!canActorEditCentralCourses(actorRole)) {
    return {
      allowed: false,
      status: 403,
      enrolledCount: 0,
      error: `Access Denied (403): Role '${actorRole || 'anonymous'}' is not authorized to delete or archive courses.`,
    };
  }

  const enrolledStudents = getStudentsEnrolledInCentralCourse({
    targetId,
    entityType,
    students,
    courses,
    programs,
  });

  const targetCourse = (courses || []).find((c) => c.id === targetId);
  const targetProg = (programs || []).find((p) => p.id === targetId);
  const count = Math.max(
    enrolledStudents.length,
    entityType === 'course' ? targetCourse?.enrolled_count || 0 : 0
  );

  if (count > 0) {
    const label =
      entityType === 'course'
        ? `${targetCourse?.course_code || targetId} (${targetCourse?.course_name || 'Course'})`
        : `${targetProg?.code || targetId} (${targetProg?.name || 'Programme'})`;
    return {
      allowed: false,
      status: 409,
      enrolledCount: count,
      recommendedAction: 'set_inactive',
      error: `Deletion Blocked: ${label} currently has ${count} enrolled student(s). Courses with enrolled students cannot be deleted — set the course status to 'Inactive' or 'Archived' instead to preserve student transcripts and attendance history.`,
    };
  }

  return {
    allowed: true,
    status: 200,
    enrolledCount: 0,
  };
}

/**
 * Automatically synchronizes a central Subject Course update across all ERP entities
 * linked by `course_id` (Students, ClassAllocations, ExamGrades) without creating duplicates.
 */
export function propagateCentralCourseUpdateAcrossERP(params: {
  updatedCourse: Course;
  previousCourse: Course;
  students: Student[];
  classAllocations: ClassAllocation[];
  examGrades: ExamGrade[];
}): {
  synchronizedStudents: Student[];
  synchronizedAllocations: ClassAllocation[];
  synchronizedExamGrades: ExamGrade[];
} {
  const { updatedCourse, previousCourse, students, classAllocations, examGrades } = params;

  const synchronizedStudents = (students || []).map((stu) => {
    const hasSubjectLink =
      stu.course_id === updatedCourse.id ||
      (stu.enrolled_course_ids || []).includes(updatedCourse.id) ||
      (stu.enrolled_course_ids || []).includes(previousCourse.course_code) ||
      (stu.enrolled_subjects || []).some(
        (sub) => sub.course_id === updatedCourse.id || sub.course_code === previousCourse.course_code
      );

    if (!hasSubjectLink) return stu;

    const updatedEnrolledIds = Array.from(
      new Set(
        (stu.enrolled_course_ids || []).map((cid) =>
          cid === previousCourse.course_code ? updatedCourse.id : cid
        )
      )
    );
    if (!updatedEnrolledIds.includes(updatedCourse.id)) {
      updatedEnrolledIds.push(updatedCourse.id);
    }

    const updatedSubjects = (stu.enrolled_subjects || []).map((sub) => {
      if (sub.course_id === updatedCourse.id || sub.course_code === previousCourse.course_code) {
        return {
          ...sub,
          course_id: updatedCourse.id,
          course_code: updatedCourse.course_code,
          course_name: updatedCourse.course_name,
          academic_year: updatedCourse.academic_year || sub.academic_year,
        };
      }
      return sub;
    });

    return {
      ...stu,
      enrolled_course_ids: updatedEnrolledIds,
      ...(updatedSubjects.length > 0 ? { enrolled_subjects: updatedSubjects } : {}),
    };
  });

  const synchronizedAllocations = (classAllocations || []).map((alloc) => {
    if (alloc.course_id !== updatedCourse.id && alloc.course_code !== previousCourse.course_code) {
      return alloc;
    }
    return {
      ...alloc,
      course_id: updatedCourse.id,
      course_code: updatedCourse.course_code,
      course_name: updatedCourse.course_name,
      subject: updatedCourse.course_name,
      department: updatedCourse.department,
      academic_year: updatedCourse.academic_year || alloc.academic_year,
      academic_structure: updatedCourse.academic_structure || alloc.academic_structure,
      active: updatedCourse.status === 'Inactive' || updatedCourse.status === 'Archived' ? false : alloc.active,
    };
  });

  const synchronizedExamGrades = (examGrades || []).map((grade) => {
    if (grade.course_id !== updatedCourse.id && grade.course_code !== previousCourse.course_code) {
      return grade;
    }
    return {
      ...grade,
      course_id: updatedCourse.id,
      course_code: updatedCourse.course_code,
      course_name: updatedCourse.course_name,
      credits: updatedCourse.credits,
    };
  });

  return {
    synchronizedStudents,
    synchronizedAllocations,
    synchronizedExamGrades,
  };
}

/**
 * Automatically synchronizes a central DegreeProgramme update across all ERP entities
 * linked by `program_id` (Students, ClassAllocations, FeeInvoices, Applicants) without duplicates.
 */
export function propagateCentralProgramUpdateAcrossERP(params: {
  updatedProgram: DegreeProgram;
  previousProgram: DegreeProgram;
  students: Student[];
  classAllocations: ClassAllocation[];
  feeInvoices: FeeInvoice[];
  applicants: StudentApplicant[];
}): {
  synchronizedStudents: Student[];
  synchronizedAllocations: ClassAllocation[];
  synchronizedFeeInvoices: FeeInvoice[];
  synchronizedApplicants: StudentApplicant[];
} {
  const { updatedProgram, previousProgram, students, classAllocations, feeInvoices, applicants } =
    params;

  const enrolledStudentIds = new Set<string>();

  const prevProgNameLower = String(previousProgram?.name ?? '').toLowerCase();

  const synchronizedStudents = (students || []).map((stu) => {
    const isMatched =
      stu.program_id === updatedProgram.id ||
      String(stu.program ?? '').toLowerCase() === prevProgNameLower ||
      String(stu.course ?? '').toLowerCase() === prevProgNameLower;

    if (!isMatched) return stu;
    enrolledStudentIds.add(stu.student_id);

    return {
      ...stu,
      program_id: updatedProgram.id,
      program: updatedProgram.name,
      course: updatedProgram.name,
      department: updatedProgram.department,
      academic_year: updatedProgram.academic_year || stu.academic_year,
      academic_structure: updatedProgram.academic_structure || stu.academic_structure,
    };
  });

  const synchronizedAllocations = (classAllocations || []).map((alloc) => {
    if (String(alloc.program ?? '').toLowerCase() !== prevProgNameLower) {
      return alloc;
    }
    return {
      ...alloc,
      program: updatedProgram.name,
      department: updatedProgram.department,
      academic_year: updatedProgram.academic_year || alloc.academic_year,
      academic_structure: updatedProgram.academic_structure || alloc.academic_structure,
    };
  });

  const synchronizedFeeInvoices = (feeInvoices || []).map((inv) => {
    if (
      String(inv.program ?? '').toLowerCase() !== prevProgNameLower &&
      !enrolledStudentIds.has(inv.student_id)
    ) {
      return inv;
    }
    return {
      ...inv,
      program: updatedProgram.name,
    };
  });

  const synchronizedApplicants = (applicants || []).map((app) => {
    if (
      app.program_id !== updatedProgram.id &&
      String(app.program_applied ?? '').toLowerCase() !== prevProgNameLower
    ) {
      return app;
    }
    return {
      ...app,
      program_id: updatedProgram.id,
      program_applied: updatedProgram.name,
    };
  });

  return {
    synchronizedStudents,
    synchronizedAllocations,
    synchronizedFeeInvoices,
    synchronizedApplicants,
  };
}

/**
 * Central Student-Course-Allocation Synchronisation Engine.
 * Executed whenever student data is bulk-uploaded, a single student is created,
 * or an authorized user updates a student's course or central course record.
 *
 * Guarantees:
 * 1. Every course present on any student record is registered in the central `programs`
 *    and `courses` registries with a permanent unique `program_id` and `course_id`.
 * 2. Every student record is linked by permanent `program_id` and `course_id`, with
 *    `enrolled_subjects` and `enrolled_course_ids` synchronized to their current course.
 * 3. Active `ClassAllocation` records are automatically linked by `program_id` and `course_id`
 *    and provisioned for each active student cohort (Course + Academic Year + Year of Study +
 *    Semester + Department + Section) so the Attendance module immediately reflects uploaded
 *    and updated student courses without manual re-entry.
 */
export function synchronizeCentralCoursesAndAllocations(params: {
  students: Student[];
  programs: DegreeProgram[];
  courses: Course[];
  classAllocations: ClassAllocation[];
  faculty?: FacultyMember[];
}): {
  programs: DegreeProgram[];
  courses: Course[];
  students: Student[];
  classAllocations: ClassAllocation[];
  newlyRegisteredPrograms: DegreeProgram[];
  newlyRegisteredCourses: Course[];
  newlyCreatedAllocations: ClassAllocation[];
} {
  const nextPrograms: DegreeProgram[] = (params.programs || []).map(enrichCentralProgramRecord);
  const nextCourses: Course[] = (params.courses || []).map(enrichCentralCourseRecord);
  const nextAllocations: ClassAllocation[] = [...(params.classAllocations || [])];
  const facultyList = params.faculty || [];

  const newlyRegisteredPrograms: DegreeProgram[] = [];
  const newlyRegisteredCourses: Course[] = [];
  const newlyCreatedAllocations: ClassAllocation[] = [];

  const deriveYosLocal = (sem?: string, expYos?: string): string => {
    if (expYos && expYos.trim()) {
      const c = expYos.trim();
      if (/^(1st|First|Year\s*1)/i.test(c)) return '1st Year';
      if (/^(2nd|Second|Year\s*2)/i.test(c)) return '2nd Year';
      if (/^(3rd|Third|Year\s*3)/i.test(c)) return '3rd Year';
      if (/^(4th|Fourth|Year\s*4)/i.test(c)) return '4th Year';
      return c;
    }
    const s = String(sem || '').trim();
    if (/Semester\s*[78]|Senior|4th\s*Year/i.test(s)) return '4th Year';
    if (/Semester\s*[56]|Junior|3rd\s*Year/i.test(s)) return '3rd Year';
    if (/Semester\s*[34]|Sophomore|2nd\s*Year/i.test(s)) return '2nd Year';
    return '1st Year';
  };

  // Step 1: Ensure every course referenced by any student exists in central `nextPrograms` and has at least one subject in `nextCourses`
  for (const stu of params.students || []) {
    const rawCourseText = String(stu.course || stu.program || '').trim();
    if (!rawCourseText) continue;

    const resolved = resolveCentralCourseOrProgram({
      identifier: rawCourseText,
      programs: nextPrograms,
      courses: nextCourses,
    });

    let canonicalProgram: DegreeProgram | undefined;

    if (resolved.matched && resolved.entityType === 'program' && resolved.program) {
      canonicalProgram = resolved.program;
    } else if (resolved.matched && resolved.entityType === 'course' && resolved.course) {
      const matchedCrs = resolved.course;
      canonicalProgram = nextPrograms.find(
        (p) =>
          p.id === matchedCrs.program_id ||
          p.name.toLowerCase() === (matchedCrs.program || '').toLowerCase() ||
          p.name.toLowerCase() === matchedCrs.course_name.toLowerCase()
      );
      if (!canonicalProgram) {
        const slug = buildDeterministicCourseSlug(matchedCrs.course_name);
        const newProg: DegreeProgram = enrichCentralProgramRecord({
          id: matchedCrs.program_id || `prog-${slug}`,
          code: matchedCrs.course_code,
          name: matchedCrs.course_name,
          degree_type: 'B.S.',
          department: stu.department || matchedCrs.department || 'School of Computing',
          academic_year: stu.academic_year || matchedCrs.academic_year || '2026-2027',
          academic_structure: stu.academic_structure || matchedCrs.academic_structure || 'semester',
          total_semesters: 8,
          status: 'Active',
          total_credits: 120,
          tuition_per_credit: 1200,
          head_of_department: 'Dr. Robert Vance',
          enrolled_students_count: 1,
        });
        nextPrograms.push(newProg);
        newlyRegisteredPrograms.push(newProg);
        canonicalProgram = newProg;
      }
    } else {
      // Auto-register the uploaded/updated course in the central registry so Attendance and all academic modules share it
      const slug = buildDeterministicCourseSlug(rawCourseText);
      const progId = `prog-${slug}`;
      const existingById = nextPrograms.find((p) => p.id === progId);
      if (existingById) {
        canonicalProgram = existingById;
      } else {
        const code = buildDeterministicCourseCode(rawCourseText);
        const dept = stu.department || 'School of Computing';
        const deptFac =
          facultyList.find((f) => f.department.toLowerCase() === dept.toLowerCase()) ||
          facultyList[0];

        const newProg: DegreeProgram = enrichCentralProgramRecord({
          id: progId,
          code,
          name: rawCourseText,
          degree_type: /^m\.?b\.?a/i.test(rawCourseText)
            ? 'MBA'
            : /^m\.?s/i.test(rawCourseText)
            ? 'M.S.'
            : /^b\.?com/i.test(rawCourseText)
            ? 'B.Com'
            : /^b\.?a/i.test(rawCourseText)
            ? 'B.A.'
            : 'B.S.',
          department: dept,
          academic_year: stu.academic_year || '2026-2027',
          academic_structure: stu.academic_structure || 'semester',
          total_semesters: 8,
          status: 'Active',
          total_credits: 120,
          tuition_per_credit: 1200,
          head_of_department: deptFac?.name || 'Dr. Robert Vance',
          enrolled_students_count: 1,
        });
        nextPrograms.push(newProg);
        newlyRegisteredPrograms.push(newProg);
        canonicalProgram = newProg;
      }
    }

    // Ensure at least one subject Course in `nextCourses` is linked to `canonicalProgram`
    if (canonicalProgram) {
      const hasSubjectForProg = nextCourses.some(
        (c) =>
          c.program_id === canonicalProgram!.id ||
          (c.program && c.program.toLowerCase() === canonicalProgram!.name.toLowerCase()) ||
          c.department.toLowerCase() === canonicalProgram!.department.toLowerCase()
      );
      if (!hasSubjectForProg) {
        const slug = buildDeterministicCourseSlug(canonicalProgram.name);
        const crsId = `crs-${slug}`;
        const deptFac =
          facultyList.find(
            (f) => f.department.toLowerCase() === canonicalProgram!.department.toLowerCase()
          ) || facultyList[0];
        const newCrs: Course = enrichCentralCourseRecord({
          id: crsId,
          course_code: canonicalProgram.code,
          course_name: `${canonicalProgram.name} Core Studio`,
          department: canonicalProgram.department,
          program_id: canonicalProgram.id,
          program: canonicalProgram.name,
          academic_year: canonicalProgram.academic_year || '2026-2027',
          semester: stu.semester || 'Semester 1 (Freshman)',
          status: 'Active',
          credits: 4,
          instructor: deptFac?.name || 'Dr. Robert Vance',
          assigned_staff_id: deptFac?.faculty_id || 'FAC-1001',
          owner_id: deptFac?.faculty_id || 'FAC-1001',
          enrolled_count: 1,
          max_capacity: 60,
          schedule: 'Mon / Wed 10:00 - 11:30 AM',
          room: 'Turing Hall 204',
          term: stu.semester || 'Semester 1 (Freshman)',
        });
        nextCourses.push(newCrs);
        newlyRegisteredCourses.push(newCrs);
      }
    }
  }

  // Step 2: Enrich existing classAllocations with permanent `program_id` from `nextPrograms`
  for (let i = 0; i < nextAllocations.length; i++) {
    const alloc = nextAllocations[i];
    if (!alloc.program_id && alloc.program) {
      const resolvedProg = resolveCentralCourseOrProgram({
        identifier: alloc.program,
        programs: nextPrograms,
        courses: [],
      });
      if (resolvedProg.matched && resolvedProg.program) {
        nextAllocations[i] = {
          ...alloc,
          program_id: resolvedProg.program.id,
          program: resolvedProg.program.name,
          department: alloc.department || resolvedProg.program.department,
        };
      }
    }
  }

  // Step 3: For each active student cohort (Course + Academic Year + Year of Study + Semester + Section),
  // ensure an active ClassAllocation exists so the uploaded/updated course and student cohort appear in Attendance
  for (const rawStu of params.students || []) {
    const linkedPreview = linkStudentToCentralCourseRegistry(
      rawStu,
      nextPrograms,
      nextCourses,
      nextAllocations
    );
    const progId = linkedPreview.program_id;
    const progName = linkedPreview.program || linkedPreview.course || '';
    if (!progName) continue;

    const acadYear = linkedPreview.academic_year || '2026-2027';
    const sem = linkedPreview.semester || 'Semester 1 (Freshman)';
    const yos = deriveYosLocal(sem, linkedPreview.year_of_study);
    const sec = linkedPreview.section || 'Section A';
    const dept = linkedPreview.department || 'School of Computing';

    const existingCohortAlloc = nextAllocations.find(
      (a) =>
        a.active !== false &&
        ((progId && a.program_id === progId) ||
          a.program.trim().toLowerCase() === progName.trim().toLowerCase()) &&
        a.academic_year === acadYear &&
        deriveYosLocal(a.semester, a.year_of_study) === yos &&
        a.semester === sem &&
        (a.section || 'Section A') === sec
    );

    if (!existingCohortAlloc) {
      // Find a template allocation or subject course for this program or department
      const templateAlloc =
        nextAllocations.find(
          (a) =>
            a.active !== false &&
            ((progId && a.program_id === progId) ||
              a.program.trim().toLowerCase() === progName.trim().toLowerCase())
        ) ||
        nextAllocations.find(
          (a) =>
            a.active !== false &&
            a.department.trim().toLowerCase() === dept.trim().toLowerCase()
        );

      const subjectCourse =
        nextCourses.find(
          (c) =>
            (progId && c.program_id === progId) ||
            (c.program && c.program.trim().toLowerCase() === progName.trim().toLowerCase()) ||
            c.course_name.trim().toLowerCase() === progName.trim().toLowerCase()
        ) ||
        (templateAlloc
          ? nextCourses.find((c) => c.id === templateAlloc.course_id)
          : undefined) ||
        nextCourses.find((c) => c.department.trim().toLowerCase() === dept.trim().toLowerCase()) ||
        nextCourses[0];

      const deptFac =
        (templateAlloc
          ? {
              faculty_id: templateAlloc.professor_id,
              name: templateAlloc.professor_name,
            }
          : undefined) ||
        facultyList.find((f) => f.department.trim().toLowerCase() === dept.trim().toLowerCase()) ||
        (subjectCourse?.assigned_staff_id
          ? {
              faculty_id: subjectCourse.assigned_staff_id,
              name: subjectCourse.instructor || 'Dr. Robert Vance',
            }
          : {
              faculty_id: 'FAC-1001',
              name: 'Dr. Robert Vance',
            });

      const slug = buildDeterministicCourseSlug(`${progName}-${acadYear}-${sem}-${sec}`);
      const newAlloc: ClassAllocation = {
        id: `alloc-sync-${slug}`,
        allocation_code: `ALLOC-SYNC-${String(nextAllocations.length + 1).padStart(3, '0')}`,
        course_id: subjectCourse?.id || `crs-${buildDeterministicCourseSlug(progName)}`,
        course_code: subjectCourse?.course_code || buildDeterministicCourseCode(progName),
        course_name: subjectCourse?.course_name || progName,
        subject: subjectCourse?.course_name || progName,
        subject_category: 'Core',
        department: dept,
        program_id: progId,
        program: progName,
        year_of_study: yos,
        semester: sem,
        academic_structure: linkedPreview.academic_structure || 'semester',
        section: sec,
        academic_year: acadYear,
        professor_id: deptFac.faculty_id,
        professor_name: deptFac.name,
        schedule: subjectCourse?.schedule || 'Mon / Wed 10:00 - 11:30 AM',
        room: subjectCourse?.room || 'Turing Hall 204',
        active: true,
        updated_at: new Date().toISOString(),
        updated_by: 'CENTRAL_COURSE_SYNC_ENGINE',
      };
      nextAllocations.push(newAlloc);
      newlyCreatedAllocations.push(newAlloc);
    }
  }

  // Step 4: Link all students against the synchronized programs, courses, and allocations
  const synchronizedStudents = (params.students || []).map((stu) =>
    linkStudentToCentralCourseRegistry(stu, nextPrograms, nextCourses, nextAllocations)
  );

  // Step 5: Recompute enrolled student counts on central programs and courses
  const finalPrograms = nextPrograms.map((prog) => {
    const enrolledCount = synchronizedStudents.filter(
      (s) =>
        s.program_id === prog.id ||
        (s.program || '').trim().toLowerCase() === prog.name.trim().toLowerCase() ||
        (s.course || '').trim().toLowerCase() === prog.name.trim().toLowerCase()
    ).length;
    return {
      ...prog,
      enrolled_students_count: enrolledCount,
    };
  });

  const finalCourses = nextCourses.map((crs) => {
    const enrolledCount = synchronizedStudents.filter(
      (s) =>
        s.course_id === crs.id ||
        (s.enrolled_course_ids || []).includes(crs.id) ||
        (s.enrolled_course_ids || []).includes(crs.course_code) ||
        (s.enrolled_subjects || []).some(
          (sub) => sub.course_id === crs.id || sub.course_code === crs.course_code
        )
    ).length;
    return {
      ...crs,
      enrolled_count: enrolledCount,
    };
  });

  return {
    programs: finalPrograms,
    courses: finalCourses,
    students: synchronizedStudents,
    classAllocations: nextAllocations,
    newlyRegisteredPrograms,
    newlyRegisteredCourses,
    newlyCreatedAllocations,
  };
}
