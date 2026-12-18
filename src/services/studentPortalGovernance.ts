/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AcademicStructureMode,
  AttendanceCorrectionRequest,
  AttendanceFilterSelection,
  AttendanceRecord,
  AttendanceStatus,
  ClassAllocation,
  ClassAllocationConflict,
  Course,
  ExamGrade,
  FeeInvoice,
  FeePaymentReceipt,
  FeePaymentSubmission,
  PaymentMethod,
  PhotoApprovalRequest,
  ProfessorWorkloadSummary,
  Student,
  StudentSubjectEnrolment,
  UserRole,
} from '../types/erp';

export const COLLEGE_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns trusted college date in YYYY-MM-DD format in Asia/Kolkata timezone.
 */
export function getCollegeDateIST(referenceDate: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: COLLEGE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(referenceDate);
}

/**
 * Derives Year of Study ('1st Year', '2nd Year', '3rd Year', '4th Year') strictly separate from Academic Year ('2026-2027').
 * Supports both Semester-based programmes (Sem 1-2 -> 1st Year, Sem 3-4 -> 2nd Year, Sem 5-6 -> 3rd Year, Sem 7-8 -> 4th Year)
 * and Annual-mode programmes.
 */
export function deriveYearOfStudy(semester?: string, explicitYearOfStudy?: string): string {
  if (explicitYearOfStudy && explicitYearOfStudy.trim()) {
    const cleanExp = explicitYearOfStudy.trim();
    if (/^(1st|First|Year\s*1)/i.test(cleanExp)) return '1st Year';
    if (/^(2nd|Second|Year\s*2)/i.test(cleanExp)) return '2nd Year';
    if (/^(3rd|Third|Year\s*3)/i.test(cleanExp)) return '3rd Year';
    if (/^(4th|Fourth|Year\s*4)/i.test(cleanExp)) return '4th Year';
    return cleanExp;
  }
  const sem = String(semester || '').trim();
  if (/Semester\s*[78]|Senior|4th\s*Year/i.test(sem)) return '4th Year';
  if (/Semester\s*[56]|Junior|3rd\s*Year/i.test(sem)) return '3rd Year';
  if (/Semester\s*[34]|Sophomore|2nd\s*Year/i.test(sem)) return '2nd Year';
  return '1st Year';
}

export function deriveAcademicStructure(
  semester?: string,
  program?: string,
  explicitMode?: AcademicStructureMode
): AcademicStructureMode {
  if (explicitMode === 'annual' || explicitMode === 'semester') return explicitMode;
  if (/annual/i.test(String(semester || '')) || /annual/i.test(String(program || ''))) {
    return 'annual';
  }
  return 'semester';
}

export function deriveDefaultSubjectsForProgramText(student: Partial<Student>): StudentSubjectEnrolment[] {
  const prog = String(student.course || student.program || '').toLowerCase();
  const dept = String(student.department || '').toLowerCase();
  const sem = String(student.semester || '').toLowerCase();
  const subjects: StudentSubjectEnrolment[] = [];

  if (prog.includes('computer science') || prog.includes('b.sc') || (dept.includes('computing') && !prog)) {
    if (prog.includes('data science') || sem.includes('graduate') || sem.includes('semester 2')) {
      subjects.push(
        {
          course_id: 'crs-2',
          course_code: 'CS-480',
          subject_name: 'Deep Neural Networks & Transformer Models',
          category: 'Core',
        },
        {
          course_id: 'crs-1',
          course_code: 'CS-301',
          subject_name: 'Operating Systems & Distributed Architecture',
          category: 'Elective',
        }
      );
    } else {
      subjects.push(
        {
          course_id: 'crs-1',
          course_code: 'CS-301',
          subject_name: 'Operating Systems & Distributed Architecture',
          category: 'Core',
        },
        {
          course_id: 'crs-2',
          course_code: 'CS-480',
          subject_name: 'Deep Neural Networks & Transformer Models',
          category: 'Elective',
        }
      );
    }
  } else if (prog.includes('electrical') || prog.includes('engineering')) {
    subjects.push({
      course_id: 'crs-3',
      course_code: 'ECE-210',
      subject_name: 'Digital Circuits & Embedded Microcontrollers',
      category: 'Core',
    });
  } else if (prog.includes('biotech') || prog.includes('life sciences') || prog.includes('computational biology')) {
    subjects.push({
      course_id: 'crs-4',
      course_code: 'BIO-320',
      subject_name: 'CRISPR Genome Editing & Molecular Biology',
      category: 'Core',
    });
  } else if (prog.includes('mba') || prog.includes('b.com') || prog.includes('commerce') || prog.includes('economics') || prog.includes('management')) {
    subjects.push({
      course_id: 'crs-5',
      course_code: 'MGT-505',
      subject_name: 'Venture Capital Finance & Scaled Strategy',
      category: 'Core',
    });
  } else if (prog.includes('data science') || prog.includes('machine learning')) {
    subjects.push({
      course_id: 'crs-2',
      course_code: 'CS-480',
      subject_name: 'Deep Neural Networks & Transformer Models',
      category: 'Core',
    });
  } else if (prog) {
    const slug = prog
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36) || 'general';
    const rawTitle = String(student.course || student.program || 'Course').trim();
    subjects.push({
      course_id: student.course_id || `crs-${slug}`,
      course_code: rawTitle
        .replace(/[^a-zA-Z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w.slice(0, 3).toUpperCase())
        .join('-') || 'CRS-101',
      subject_name: `${rawTitle} Core Studio`,
      course_name: `${rawTitle} Core Studio`,
      category: 'Core',
    });
  } else {
    subjects.push({
      course_id: 'crs-1',
      course_code: 'CS-301',
      subject_name: 'Operating Systems & Distributed Architecture',
      category: 'Core',
    });
  }

  return subjects;
}

export function deriveVerifiedStudentSubjects(student: Partial<Student>): StudentSubjectEnrolment[] {
  const defaultForCurrentCourse = deriveDefaultSubjectsForProgramText(student);
  if (Array.isArray(student.enrolled_subjects) && student.enrolled_subjects.length > 0) {
    // Check if existing enrolled_subjects already align with the student's current course
    const existingIds = new Set(
      student.enrolled_subjects.flatMap((s) => [s.course_id, s.course_code]).filter(Boolean)
    );
    const hasCurrentCourseDefault = defaultForCurrentCourse.some(
      (d) => existingIds.has(d.course_id) || existingIds.has(d.course_code)
    );
    if (hasCurrentCourseDefault) {
      return student.enrolled_subjects;
    }
    // If the student's course was changed to a different course whose subjects are not in enrolled_subjects,
    // return the subjects for their current course so Attendance immediately reflects the updated course.
    return defaultForCurrentCourse;
  }
  return defaultForCurrentCourse;
}

/**
 * Deterministic Roll Number, Registration Number, Section, Year of Study,
 * Academic Structure, and Verified Subject Enrolment derivation
 * from authoritative student record when not explicitly supplied in CSV.
 */
export function enrichAuthoritativeStudentRecord(student: Student, _courses?: Course[]): Student {
  const cleanId = String(student.student_id || student.id || '').trim().toUpperCase();
  const digitsMatch = cleanId.match(/(\d+)$/);
  const numericSuffix = digitsMatch ? digitsMatch[1] : '0001';
  const yearMatch = (student.academic_year || student.joined_date || '2026').match(/(20\d{2})/);
  const yearPrefix = yearMatch ? yearMatch[1] : '2026';
  const deptCode = (student.department || 'GEN')
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase() || 'GEN';

  const rollNumber =
    student.roll_number && student.roll_number.trim()
      ? student.roll_number.trim()
      : `${yearPrefix.slice(-2)}/${deptCode}/${numericSuffix.slice(-4)}`;

  const registrationNumber =
    student.registration_number && student.registration_number.trim()
      ? student.registration_number.trim()
      : `DU-SHV-${yearPrefix}-${deptCode}-${numericSuffix.padStart(4, '0')}`;

  const section =
    student.section && student.section.trim()
      ? student.section.trim()
      : Number(numericSuffix) % 2 === 0
      ? 'Section B'
      : 'Section A';

  const courseName =
    student.course && student.course.trim()
      ? student.course.trim()
      : student.program;

  const academicYear =
    student.academic_year && student.academic_year.trim()
      ? student.academic_year.trim()
      : '2026-2027';

  const yearOfStudy = deriveYearOfStudy(student.semester, student.year_of_study);
  const academicStructure = deriveAcademicStructure(
    student.semester,
    courseName,
    student.academic_structure
  );
  const enrolledSubjects = deriveVerifiedStudentSubjects({
    ...student,
    program: courseName || student.program,
    course: courseName,
  });
  const enrolledCourseIds = Array.from(
    new Set(
      enrolledSubjects.flatMap((sub) => [sub.course_id, sub.course_code]).filter(Boolean)
    )
  );

  const photoApprovalStatus =
    student.photo_approval_status ||
    (student.pending_photo_url ? 'Pending Approval' : 'Approved');

  return {
    ...student,
    roll_number: rollNumber,
    registration_number: registrationNumber,
    section,
    course: courseName,
    program: courseName || student.program,
    academic_year: academicYear,
    year_of_study: yearOfStudy,
    academic_structure: academicStructure,
    enrolled_subjects: enrolledSubjects,
    enrolled_course_ids: enrolledCourseIds,
    photo_approval_status: photoApprovalStatus,
  };
}

export const PROTECTED_STUDENT_ACADEMIC_AND_IDENTITY_FIELDS = new Set([
  'id',
  'student_id',
  'roll_number',
  'registration_number',
  'name',
  'first_name',
  'last_name',
  'email',
  'program',
  'course',
  'department',
  'semester',
  'section',
  'academic_year',
  'year_of_study',
  'academic_structure',
  'enrolled_subjects',
  'enrolled_course_ids',
  'admission_date',
  'enrollment_status',
  'year_level',
  'status',
  'standing',
  'gpa',
  'credits_completed',
  'outstanding_fees',
  'advisor',
  'assigned_staff_id',
  'assigned_staff_ids',
  'owner_id',
  'joined_date',
  'photo_url',
  'photo_approval_status',
  'photo_reviewed_by',
  'photo_reviewed_at',
  'attendance_rate',
  'organization_id',
  'auth_uid',
  'provisioning_status',
  'login_status',
]);

export const STUDENT_SELF_EDITABLE_FIELDS = new Set([
  'phone',
  'address',
  'bio',
  'guardian_phone',
  'emergency_contact',
]);

/**
 * Resolves the authoritative Student Portal profile using immutable student_id and verified auth_uid.
 * Never matches by student name alone. Blocks cross-student IDOR access.
 */
export function resolveStudentPortalProfile(params: {
  actorRole: UserRole;
  authenticatedStudentId?: string;
  authenticatedAuthUid?: string;
  requestedStudentId?: string;
  students: Student[];
}): {
  authorized: boolean;
  status: number;
  error?: string;
  student?: Student;
} {
  const { actorRole, authenticatedStudentId, authenticatedAuthUid, requestedStudentId, students } = params;

  const targetId = String(requestedStudentId || authenticatedStudentId || '').trim().toUpperCase();
  if (!targetId) {
    return {
      authorized: false,
      status: 400,
      error: 'Immutable student_id is required to resolve the Student Portal record. Matching by name is prohibited.',
    };
  }

  if (actorRole === 'student' || actorRole === 'parent') {
    const selfId = String(authenticatedStudentId || '').trim().toUpperCase();
    if (!selfId || selfId !== targetId) {
      return {
        authorized: false,
        status: 403,
        error: `Access Denied (IDOR Protection): Student '${selfId || 'UNKNOWN'}' cannot view or access records belonging to '${targetId}'.`,
      };
    }
  }

  const matches = students.filter(
    (s) => String(s.student_id || '').trim().toUpperCase() === targetId || String(s.id || '').trim().toUpperCase() === targetId
  );

  if (matches.length === 0) {
    return {
      authorized: false,
      status: 404,
      error: `Official student record '${targetId}' was not found in the authoritative database.`,
    };
  }

  if (matches.length > 1) {
    return {
      authorized: false,
      status: 409,
      error: `Duplicate student_id conflict detected for '${targetId}'. Contact the Registrar / Principal.`,
    };
  }

  const matchedStudent = enrichAuthoritativeStudentRecord(matches[0]);

  if (
    (actorRole === 'student' || actorRole === 'parent') &&
    authenticatedAuthUid &&
    matchedStudent.auth_uid &&
    matchedStudent.auth_uid !== authenticatedAuthUid
  ) {
    return {
      authorized: false,
      status: 403,
      error: 'Account Mapping Mismatch: Authenticated UID does not match the verified student_id binding.',
    };
  }

  return {
    authorized: true,
    status: 200,
    student: matchedStudent,
  };
}

/**
 * Validates student profile edits to prevent students from changing protected academic or identity fields.
 */
export function validateStudentSelfProfileUpdate(params: {
  actorRole: UserRole;
  authenticatedStudentId: string;
  targetStudentId: string;
  updates: Record<string, any>;
}): {
  authorized: boolean;
  status: number;
  error?: string;
  sanitizedUpdates?: Record<string, any>;
  blockedFields?: string[];
} {
  const { actorRole, authenticatedStudentId, targetStudentId, updates } = params;

  if (actorRole === 'student') {
    if (String(authenticatedStudentId).trim().toUpperCase() !== String(targetStudentId).trim().toUpperCase()) {
      return {
        authorized: false,
        status: 403,
        error: 'Access Denied: Students cannot modify another student’s profile.',
      };
    }

    const attemptedKeys = Object.keys(updates || {});
    const blockedFields = attemptedKeys.filter(
      (k) => PROTECTED_STUDENT_ACADEMIC_AND_IDENTITY_FIELDS.has(k) || !STUDENT_SELF_EDITABLE_FIELDS.has(k)
    );

    if (blockedFields.length > 0) {
      return {
        authorized: false,
        status: 403,
        error: `Protected Field Modification Blocked: Students cannot edit academic or identity fields (${blockedFields.join(', ')}).`,
        blockedFields,
      };
    }

    const sanitizedUpdates: Record<string, any> = {};
    for (const key of attemptedKeys) {
      if (STUDENT_SELF_EDITABLE_FIELDS.has(key)) {
        const val = updates[key];
        if ((key === 'phone' || key === 'guardian_phone') && val !== undefined && val !== null) {
          const cleanPhone = String(val).trim();
          if (!/^[+0-9\s()-]{7,20}$/.test(cleanPhone) || !/\d{7,}/.test(cleanPhone.replace(/\D/g, ''))) {
            return {
              authorized: false,
              status: 400,
              error: `Invalid ${key} format '${cleanPhone}'. Must contain 7–15 digits and valid telephone characters.`,
            };
          }
          sanitizedUpdates[key] = cleanPhone;
        } else {
          sanitizedUpdates[key] = typeof val === 'string' ? val.trim() : val;
        }
      }
    }

    return {
      authorized: true,
      status: 200,
      sanitizedUpdates,
    };
  }

  if (['super_admin', 'principal', 'college_admin'].includes(actorRole)) {
    return {
      authorized: true,
      status: 200,
      sanitizedUpdates: { ...updates },
    };
  }

  return {
    authorized: false,
    status: 403,
    error: `Role '${actorRole}' is not authorized to modify student profile records.`,
  };
}

/**
 * Normalizes a ClassAllocation record to ensure year_of_study and academic_structure
 * are always populated and distinct from academic_year.
 */
export function normalizeClassAllocation(allocation: ClassAllocation): ClassAllocation {
  const yearOfStudy = deriveYearOfStudy(allocation.semester, allocation.year_of_study);
  const academicStructure = deriveAcademicStructure(
    allocation.semester,
    allocation.program,
    allocation.academic_structure
  );
  return {
    ...allocation,
    academic_year: allocation.academic_year || '2026-2027',
    year_of_study: yearOfStudy,
    academic_structure: academicStructure,
    section: allocation.section || 'Section A',
    subject: allocation.subject || allocation.course_name,
    subject_category: allocation.subject_category || 'Core',
  };
}

/**
 * Resolves the active ClassAllocations visible/assigned to the current actor.
 * - Faculty/Professors strictly see ONLY classes officially assigned to their staffId.
 * - HODs see classes assigned to their staffId or within their department.
 * - Principal, College Admin, Super Admin, Exam Controller, and Auditor see all active classes.
 * - Students/Parents see classes matching their enrolled subjects/section for read-only viewing.
 */
export function resolveProfessorAssignedAllocations(params: {
  actorRole: UserRole;
  actorStaffId?: string;
  actorName?: string;
  actorDepartment?: string;
  studentRecord?: Student;
  classAllocations: ClassAllocation[];
  courses?: Course[];
}): ClassAllocation[] {
  const { actorRole, actorStaffId, actorDepartment, studentRecord, classAllocations } = params;
  const activeAllocations = (classAllocations || [])
    .filter((a) => a.active !== false)
    .map(normalizeClassAllocation);

  if (['super_admin', 'principal', 'college_admin', 'exam_controller', 'auditor'].includes(actorRole)) {
    return activeAllocations;
  }

  if (actorRole === 'faculty') {
    const cleanStaffId = String(actorStaffId || '').trim();
    if (!cleanStaffId) return [];
    return activeAllocations.filter((a) => a.professor_id === cleanStaffId);
  }

  if (actorRole === 'hod') {
    const cleanStaffId = String(actorStaffId || '').trim();
    const cleanDept = String(actorDepartment || '').trim().toLowerCase();
    return activeAllocations.filter(
      (a) =>
        (cleanStaffId && a.professor_id === cleanStaffId) ||
        (cleanDept && a.department.toLowerCase() === cleanDept)
    );
  }

  if ((actorRole === 'student' || actorRole === 'parent') && studentRecord) {
    const enriched = enrichAuthoritativeStudentRecord(studentRecord);
    return activeAllocations.filter(
      (a) =>
        a.academic_year === enriched.academic_year &&
        (a.program === enriched.program || a.program === enriched.course) &&
        a.year_of_study === enriched.year_of_study &&
        a.semester === enriched.semester &&
        a.section === enriched.section
    );
  }

  return [];
}

export interface DependentAttendanceSubjectOption {
  course_id: string;
  courseId: string;
  course_code: string;
  courseCode: string;
  subject: string;
  subjectName: string;
  allocation_id: string;
  professor_id: string;
  professor_name: string;
  schedule: string;
  room: string;
  subject_category: 'Core' | 'Elective';
  category: 'Core' | 'Elective';
  academic_structure: AcademicStructureMode;
}

export interface DependentAttendanceCourseOption {
  programId: string;
  programName: string;
  department: string;
}

export interface DependentAttendanceCascadeResult {
  assignedAllocations: ClassAllocation[];
  courseOptions: DependentAttendanceCourseOption[];
  academicYears: string[];
  programs: string[];
  yearsOfStudy: string[];
  semesters: string[];
  departments: string[];
  sections: string[];
  subjects: DependentAttendanceSubjectOption[];
  options: {
    courseOptions: DependentAttendanceCourseOption[];
    academicYears: string[];
    programs: string[];
    yearsOfStudy: string[];
    semesters: string[];
    departments: string[];
    sections: string[];
    subjects: DependentAttendanceSubjectOption[];
  };
  resolvedSelection: AttendanceFilterSelection;
  matchedAllocation: ClassAllocation | null;
}

/**
 * Computes the 8-level dependent filter cascade from the central course & faculty allocation source:
 * - Course (with permanent unique programId + canonical course name)
 * - Academic Year
 * - Year of Study
 * - Semester
 * - Department
 * - Section / Class
 * - Subject
 * - Attendance Date
 * Only options valid for the actor's assigned classes are included, and changing
 * any filter automatically resolves valid dependent options.
 */
export function computeDependentAttendanceFilterCascade(
  paramsOrAllocations:
    | ClassAllocation[]
    | {
        actorRole?: UserRole;
        actorStaffId?: string;
        actorDepartment?: string;
        studentRecord?: Student;
        classAllocations?: ClassAllocation[];
        assignedAllocations?: ClassAllocation[];
        selection?: Partial<AttendanceFilterSelection>;
        currentSelection?: Partial<AttendanceFilterSelection>;
        serverDateIST?: string;
        defaultDateIST?: string;
      },
  selectionArg?: Partial<AttendanceFilterSelection>,
  defaultDateArg?: string
): DependentAttendanceCascadeResult {
  let assignedAllocations: ClassAllocation[] = [];
  let selection: Partial<AttendanceFilterSelection> = {};
  let serverDateIST = getCollegeDateIST();

  if (Array.isArray(paramsOrAllocations)) {
    assignedAllocations = paramsOrAllocations
      .filter((a) => a.active !== false)
      .map(normalizeClassAllocation);
    selection = selectionArg || {};
    serverDateIST = defaultDateArg || getCollegeDateIST();
  } else {
    const p = paramsOrAllocations || {};
    selection = p.selection || p.currentSelection || {};
    serverDateIST = p.serverDateIST || p.defaultDateIST || getCollegeDateIST();
    if (Array.isArray(p.assignedAllocations)) {
      assignedAllocations = p.assignedAllocations
        .filter((a) => a.active !== false)
        .map(normalizeClassAllocation);
    } else {
      assignedAllocations = resolveProfessorAssignedAllocations({
        actorRole: p.actorRole || 'faculty',
        actorStaffId: p.actorStaffId,
        actorDepartment: p.actorDepartment,
        studentRecord: p.studentRecord,
        classAllocations: p.classAllocations || [],
      });
    }
  }

  // Build central course options available across the actor's assigned allocations
  const allProgramsMap = new Map<string, DependentAttendanceCourseOption>();
  for (const a of assignedAllocations) {
    const progName = a.program;
    if (!progName) continue;
    const slug = progName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36);
    const progId = a.program_id || `prog-${slug}`;
    if (!allProgramsMap.has(progName)) {
      allProgramsMap.set(progName, {
        programId: progId,
        programName: progName,
        department: a.department || 'School of Computing',
      });
    }
  }
  const courseOptions = Array.from(allProgramsMap.values());

  // Resolve Academic Year & Course harmoniously (supports both Course-first and Academic-Year-first selection)
  const allAcademicYears = Array.from(new Set(assignedAllocations.map((a) => a.academic_year)));
  let academicYear =
    selection.academicYear && allAcademicYears.includes(selection.academicYear)
      ? selection.academicYear
      : allAcademicYears[0] || '';

  // If the user explicitly selected a Course (by program name or programId) that exists in another academic year,
  // automatically align academicYear so selecting any Course from the Course filter always succeeds
  const requestedProgram = selection.program || '';
  const requestedProgramId = selection.programId || '';
  if (requestedProgram || requestedProgramId) {
    const matchingCourseAllocs = assignedAllocations.filter(
      (a) =>
        (requestedProgram && a.program === requestedProgram) ||
        (requestedProgramId && a.program_id === requestedProgramId)
    );
    if (
      matchingCourseAllocs.length > 0 &&
      !matchingCourseAllocs.some((a) => a.academic_year === academicYear)
    ) {
      academicYear = matchingCourseAllocs[0].academic_year;
    }
  }

  const byAcademicYear = assignedAllocations.filter((a) => a.academic_year === academicYear);

  // Course / Programme options (include all assigned courses so professor can switch Course directly)
  const programsInYear = Array.from(new Set(byAcademicYear.map((a) => a.program)));
  const allAssignedPrograms = Array.from(new Set(assignedAllocations.map((a) => a.program)));
  const programs = allAssignedPrograms.length > 0 ? allAssignedPrograms : programsInYear;

  let program = '';
  if (requestedProgramId) {
    const byIdMatch = byAcademicYear.find((a) => a.program_id === requestedProgramId) ||
      assignedAllocations.find((a) => a.program_id === requestedProgramId);
    if (byIdMatch) {
      program = byIdMatch.program;
    }
  }
  if (!program) {
    program =
      requestedProgram && programs.includes(requestedProgram)
        ? requestedProgram
        : programsInYear[0] || programs[0] || '';
  }

  const byProgram = byAcademicYear.filter((a) => a.program === program);
  const academicYears = Array.from(
    new Set(
      assignedAllocations
        .filter((a) => !program || a.program === program)
        .map((a) => a.academic_year)
    )
  );
  if (academicYears.length === 0 && allAcademicYears.length > 0) {
    academicYears.push(...allAcademicYears);
  }

  // Year of Study (strictly separate from Academic Year)
  const yearsOfStudy = Array.from(
    new Set(byProgram.map((a) => a.year_of_study || deriveYearOfStudy(a.semester)))
  );
  const yearOfStudy =
    selection.yearOfStudy && yearsOfStudy.includes(selection.yearOfStudy)
      ? selection.yearOfStudy
      : yearsOfStudy[0] || '';

  const byYearOfStudy = byProgram.filter(
    (a) => (a.year_of_study || deriveYearOfStudy(a.semester)) === yearOfStudy
  );

  // Semester (handles both semester-based and annual-mode programmes)
  const semesters = Array.from(new Set(byYearOfStudy.map((a) => a.semester)));
  const semester =
    selection.semester && semesters.includes(selection.semester)
      ? selection.semester
      : semesters[0] || '';

  const bySemester = byYearOfStudy.filter((a) => a.semester === semester);

  // Department (automatically scoped from central course & allocation records)
  const departments = Array.from(
    new Set(bySemester.map((a) => a.department).filter(Boolean))
  );
  const department =
    selection.department && departments.includes(selection.department)
      ? selection.department
      : departments[0] || byProgram[0]?.department || '';

  const byDepartment = department
    ? bySemester.filter((a) => !a.department || a.department === department)
    : bySemester;

  // Section / Class
  const sections = Array.from(new Set(byDepartment.map((a) => a.section)));
  const section =
    selection.section && sections.includes(selection.section)
      ? selection.section
      : sections[0] || '';

  const bySection = byDepartment.filter((a) => a.section === section);

  // Subject
  const subjects: DependentAttendanceSubjectOption[] = bySection.map((a) => {
    const subjTitle = a.subject || a.course_name;
    const cat = a.subject_category || 'Core';
    return {
      course_id: a.course_id,
      courseId: a.course_id,
      course_code: a.course_code,
      courseCode: a.course_code,
      subject: subjTitle,
      subjectName: subjTitle,
      allocation_id: a.id,
      professor_id: a.professor_id,
      professor_name: a.professor_name,
      schedule: a.schedule || 'Mon / Wed / Fri 10:00 AM',
      room: a.room || 'Lecture Hall 101',
      subject_category: cat,
      category: cat,
      academic_structure: a.academic_structure || 'semester',
    };
  });

  const requestedSubj = selection.subjectId || selection.courseId || '';
  const matchedSubjectObj =
    subjects.find(
      (s) =>
        s.course_id === requestedSubj ||
        s.course_code === requestedSubj ||
        s.allocation_id === requestedSubj
    ) || subjects[0];

  const subjectId = matchedSubjectObj?.course_id || '';

  // Attendance Date
  const attendanceDate = selection.attendanceDate || serverDateIST;

  const matchedAllocation =
    bySection.find(
      (a) =>
        a.course_id === subjectId ||
        a.course_code === subjectId ||
        a.id === matchedSubjectObj?.allocation_id
    ) || null;

  const resolvedProgramId =
    matchedAllocation?.program_id ||
    courseOptions.find((c) => c.programName === program)?.programId ||
    '';

  const options = {
    courseOptions,
    academicYears,
    programs,
    yearsOfStudy,
    semesters,
    departments,
    sections,
    subjects,
  };

  return {
    assignedAllocations,
    courseOptions,
    academicYears,
    programs,
    yearsOfStudy,
    semesters,
    departments,
    sections,
    subjects,
    options,
    resolvedSelection: {
      academicYear,
      programId: resolvedProgramId,
      program,
      yearOfStudy,
      semester,
      department,
      section,
      subjectId,
      courseId: subjectId,
      attendanceDate,
    },
    matchedAllocation,
  };
}

/**
 * Checks whether a single Student record matches all academic dimensions of a ClassAllocation.
 * Uses permanent unique student_id and program_id / course_id alongside verified cohort dimensions
 * (academic_year, program/course, year_of_study, semester, department, section, and subject enrolment).
 */
export function doesStudentMatchAttendanceAllocation(
  rawStudent: Student,
  allocation: ClassAllocation
): boolean {
  const student = enrichAuthoritativeStudentRecord(rawStudent);
  const normAlloc = normalizeClassAllocation(allocation);

  // Must have valid official student_id and active enrollment status
  if (!student.student_id || !student.student_id.trim()) return false;
  if (
    student.status &&
    student.status !== 'Enrolled' &&
    student.status !== 'Probation' &&
    (student.status as string) !== 'Active'
  ) {
    return false;
  }
  if (
    student.enrollment_status &&
    !['Enrolled', 'Active', 'Regular', 'Provisionally Enrolled'].includes(student.enrollment_status)
  ) {
    return false;
  }

  // 1. Academic Year match
  if (student.academic_year !== normAlloc.academic_year) return false;

  // 2. Course / Programme match (by permanent program_id or canonical course/program name)
  const stuCourse = (student.course || student.program || '').trim().toLowerCase();
  const stuProgram = (student.program || student.course || '').trim().toLowerCase();
  const allocProgram = normAlloc.program.trim().toLowerCase();

  const matchesByProgramId =
    Boolean(student.program_id && normAlloc.program_id && student.program_id === normAlloc.program_id) &&
    (stuCourse === allocProgram || stuProgram === allocProgram);
  const matchesByProgramName = stuCourse === allocProgram || stuProgram === allocProgram;

  if (!matchesByProgramId && !matchesByProgramName) return false;

  // 3. Year of Study match (strictly distinct from Academic Year)
  const stuYearOfStudy = student.year_of_study || deriveYearOfStudy(student.semester);
  if (stuYearOfStudy !== normAlloc.year_of_study) return false;

  // 4. Semester match (supports semester-based and annual-mode programmes)
  if (normAlloc.academic_structure === 'annual' && student.academic_structure === 'annual') {
    // Annual programme matches on Year of Study + Annual Term
    if (student.semester !== normAlloc.semester && !/annual/i.test(student.semester)) {
      return false;
    }
  } else if (student.semester !== normAlloc.semester) {
    return false;
  }

  // 5. Section / Class match
  if ((student.section || 'Section A') !== normAlloc.section) return false;

  // 6. Subject Enrolment match
  const enrolledCodes = new Set(
    [
      ...(student.enrolled_course_ids || []),
      ...(student.enrolled_subjects || []).flatMap((s) => [s.course_id, s.course_code]),
    ].map((x) => String(x || '').trim().toUpperCase())
  );

  if (enrolledCodes.size > 0) {
    const matchesSubject =
      enrolledCodes.has(String(normAlloc.course_id).trim().toUpperCase()) ||
      enrolledCodes.has(String(normAlloc.course_code).trim().toUpperCase());
    if (!matchesSubject) return false;
  }

  return true;
}

/**
 * Evaluates whether a student record matches a real-time global search query (while typing)
 * and explicit Department, Enrollment Status, and Program filters.
 * Multi-token search queries match across name, student_id, roll_number, email, department,
 * program, semester, and current enrollment_status / status simultaneously.
 */
export function doesStudentMatchGlobalFilter(
  student: Student,
  params: {
    searchQuery?: string;
    departmentFilter?: string;
    enrollmentStatusFilter?: string;
    programFilter?: string;
  }
): boolean {
  const { searchQuery, departmentFilter, enrollmentStatusFilter, programFilter } = params;

  const studentDept = (student.department || '').trim();
  const studentStatus = (student.enrollment_status || student.status || 'Enrolled').trim();
  const studentProgram = (student.program || student.course || '').trim();

  if (departmentFilter && departmentFilter !== 'All' && departmentFilter !== 'ALL') {
    if (studentDept.toLowerCase() !== departmentFilter.trim().toLowerCase()) {
      return false;
    }
  }

  if (enrollmentStatusFilter && enrollmentStatusFilter !== 'All' && enrollmentStatusFilter !== 'ALL') {
    if (studentStatus.toLowerCase() !== enrollmentStatusFilter.trim().toLowerCase()) {
      return false;
    }
  }

  if (programFilter && programFilter !== 'All' && programFilter !== 'ALL') {
    if (studentProgram.toLowerCase() !== programFilter.trim().toLowerCase()) {
      return false;
    }
  }

  const rawQuery = String(searchQuery || '').trim().toLowerCase();
  if (!rawQuery) return true;

  const searchableHaystack = [
    student.name,
    student.student_id,
    student.roll_number || '',
    student.email,
    studentDept,
    studentProgram,
    studentStatus,
    student.semester || '',
    student.standing || '',
  ]
    .join(' ')
    .toLowerCase();

  // Support both phrase matching (e.g., "on leave", "school of computing") and multi-token typing
  if (searchableHaystack.includes(rawQuery)) {
    return true;
  }

  const tokens = rawQuery.split(/\s+/).filter(Boolean);
  return tokens.every((token) => searchableHaystack.includes(token));
}

export function filterStudentsByGlobalSearch(params: {
  students: Student[];
  actorRole?: UserRole;
  activeStudentId?: string;
  currentStudentId?: string;
  searchQuery?: string;
  departmentFilter?: string;
  enrollmentStatusFilter?: string;
  programFilter?: string;
}): Student[] {
  const {
    students,
    actorRole,
    activeStudentId,
    currentStudentId,
    searchQuery,
    departmentFilter,
    enrollmentStatusFilter,
    programFilter,
  } = params;

  return (students || []).filter((s) => {
    if (actorRole === 'student') {
      return (
        s.id === activeStudentId ||
        s.student_id === activeStudentId ||
        s.student_id === currentStudentId ||
        s.id === currentStudentId
      );
    }
    return doesStudentMatchGlobalFilter(s, {
      searchQuery,
      departmentFilter,
      enrollmentStatusFilter,
      programFilter,
    });
  });
}

/**
 * Filters the central student database to return ONLY students officially enrolled
 * in the selected Academic Year, Programme, Year of Study, Semester, Section, and Subject.
 */
export function filterStudentsForAttendanceAllocation(params: {
  students: Student[];
  allocation?: ClassAllocation | null;
  actorRole?: UserRole;
  activeStudentId?: string;
  searchQuery?: string;
  departmentFilter?: string;
  enrollmentStatusFilter?: string;
}): Student[] {
  const {
    students,
    allocation,
    actorRole,
    activeStudentId,
    searchQuery,
    departmentFilter,
    enrollmentStatusFilter,
  } = params;
  if (!allocation) return [];

  // Deduplicate by official student_id to guarantee zero duplicate student rows
  const seenStudentIds = new Set<string>();
  const matched: Student[] = [];

  for (const rawStu of students || []) {
    const stu = enrichAuthoritativeStudentRecord(rawStu);
    const cleanId = stu.student_id.trim().toUpperCase();
    if (!cleanId || seenStudentIds.has(cleanId)) continue;

    if (actorRole === 'student' || actorRole === 'parent') {
      const selfId = String(activeStudentId || '').trim().toUpperCase();
      if (stu.student_id.toUpperCase() !== selfId && stu.id.toUpperCase() !== selfId) {
        continue;
      }
    }

    if (doesStudentMatchAttendanceAllocation(stu, allocation)) {
      if (
        !doesStudentMatchGlobalFilter(stu, {
          searchQuery,
          departmentFilter,
          enrollmentStatusFilter,
        })
      ) {
        continue;
      }
      seenStudentIds.add(cleanId);
      matched.push(stu);
    }
  }

  return matched;
}

/**
 * Server-side validation of a professor's 7-level filter selection request.
 * Blocks unauthorized access when a professor attempts to query an unassigned
 * Academic Year, Programme, Year of Study, Semester, Section, or Subject via API or URL tampering.
 */
export function validateAttendanceFilterSelection(params: {
  actorRole: UserRole;
  actorStaffId?: string;
  actorDepartment?: string;
  selection: Partial<AttendanceFilterSelection>;
  classAllocations: ClassAllocation[];
  students: Student[];
}): {
  authorized: boolean;
  status: number;
  error?: string;
  allocation?: ClassAllocation;
  matchedAllocation?: ClassAllocation;
  resolvedSelection?: AttendanceFilterSelection;
  matchedStudents?: Student[];
  enrolledStudents?: Student[];
  students?: Student[];
  options?: ReturnType<typeof computeDependentAttendanceFilterCascade>['options'];
} {
  const { actorRole, actorStaffId, actorDepartment, selection, classAllocations, students } = params;

  const normAllocs = (classAllocations || [])
    .filter((a) => a.active !== false)
    .map(normalizeClassAllocation);

  const requestedSubjectId = selection.subjectId || selection.courseId;

  // If explicit filter dimensions are supplied, check if they point to an allocation owned by someone else
  if (actorRole === 'faculty' || actorRole === 'hod') {
    const hasExplicitFilter = Boolean(
      selection.academicYear ||
        selection.programId ||
        selection.program ||
        selection.yearOfStudy ||
        selection.semester ||
        selection.department ||
        selection.section ||
        requestedSubjectId
    );

    if (hasExplicitFilter) {
      const matchingRequestedAllocs = normAllocs.filter((a) => {
        const matchYear = !selection.academicYear || a.academic_year === selection.academicYear;
        const matchProgId = !selection.programId || a.program_id === selection.programId;
        const matchProg = !selection.program || a.program === selection.program;
        const matchYos = !selection.yearOfStudy || a.year_of_study === selection.yearOfStudy;
        const matchSem = !selection.semester || a.semester === selection.semester;
        const matchDept = !selection.department || a.department === selection.department;
        const matchSec = !selection.section || a.section === selection.section;
        const matchSub =
          !requestedSubjectId ||
          a.course_id === requestedSubjectId ||
          a.course_code === requestedSubjectId ||
          a.id === requestedSubjectId;
        return matchYear && matchProgId && matchProg && matchYos && matchSem && matchDept && matchSec && matchSub;
      });

      if (matchingRequestedAllocs.length === 0) {
        return {
          authorized: false,
          status: 404,
          error: 'No active class allocation matches the requested Course, Academic Year, Year of Study, Semester, Department, Section, and Subject filters.',
        };
      }

      if (actorRole === 'faculty') {
        const assignedToProf = matchingRequestedAllocs.some((a) => a.professor_id === actorStaffId);
        if (!assignedToProf) {
          const sample = matchingRequestedAllocs[0];
          return {
            authorized: false,
            status: 403,
            error: `Access Denied (Unassigned Class Filter Blocked): Professor '${actorStaffId || 'UNKNOWN'}' is not assigned to '${sample.course_code} (${sample.program} · ${sample.year_of_study} · ${sample.semester} · ${sample.section})'.`,
          };
        }
      }

      if (actorRole === 'hod') {
        const allowedForHod = matchingRequestedAllocs.some(
          (a) =>
            a.professor_id === actorStaffId ||
            !actorDepartment ||
            a.department.toLowerCase() === actorDepartment.toLowerCase()
        );
        if (!allowedForHod) {
          return {
            authorized: false,
            status: 403,
            error: `Access Denied: HOD '${actorStaffId}' cannot access classes outside department '${actorDepartment}'.`,
          };
        }
      }
    }
  }

  const cascade = computeDependentAttendanceFilterCascade({
    actorRole,
    actorStaffId,
    actorDepartment,
    classAllocations: normAllocs,
    selection,
  });

  if (!cascade.matchedAllocation) {
    return {
      authorized: false,
      status: 403,
      error: 'No assigned class allocations found for your faculty profile.',
    };
  }

  const enrolledStudents = filterStudentsForAttendanceAllocation({
    students,
    allocation: cascade.matchedAllocation,
    actorRole,
  });

  return {
    authorized: true,
    status: 200,
    allocation: cascade.matchedAllocation,
    matchedAllocation: cascade.matchedAllocation,
    resolvedSelection: cascade.resolvedSelection,
    matchedStudents: enrolledStudents,
    enrolledStudents,
    students: enrolledStudents,
    options: cascade.options,
  };
}

/**
 * Validates professor-controlled attendance submission.
 * Enforces:
 * 1. Only authenticated Professor/Faculty (or HOD/Principal/Super Admin) can submit.
 * 2. Professor must be assigned to the exact course/class allocation (including Academic Year,
 *    Programme, Year of Study, Semester, Section, and Subject when specified).
 * 3. Every target student (when provided) must be officially enrolled in that exact class allocation.
 * 4. Attendance can ONLY be submitted on the official class date matching trusted server time in Asia/Kolkata.
 * 5. Rejects past-date (backdated) or future-date attendance submissions.
 * 6. Rejects locked sessions.
 */
export function validateProfessorAttendanceSubmission(params: {
  actorRole: UserRole;
  actorStaffId?: string;
  courseId: string;
  classDate: string; // YYYY-MM-DD
  academicYear?: string;
  program?: string;
  yearOfStudy?: string;
  semester?: string;
  section?: string;
  allocationId?: string;
  studentIds?: string[];
  students?: Student[];
  courses: Course[];
  classAllocations?: ClassAllocation[];
  existingRecords?: AttendanceRecord[];
  serverNow?: Date;
}): {
  authorized: boolean;
  status: number;
  error?: string;
  officialServerDateIST: string;
  allocation?: ClassAllocation;
  course?: Course;
} {
  const {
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
    students,
    courses,
    classAllocations = [],
    existingRecords = [],
    serverNow = new Date(),
  } = params;

  const officialServerDateIST = getCollegeDateIST(serverNow);

  // 1. Role Check
  const allowedRoles: UserRole[] = ['faculty', 'hod', 'principal', 'super_admin'];
  if (!allowedRoles.includes(actorRole)) {
    return {
      authorized: false,
      status: 403,
      error: `Access Denied: Role '${actorRole}' cannot submit student attendance. Attendance is strictly Professor-controlled.`,
      officialServerDateIST,
    };
  }

  // 2. Course & Multi-Dimension Class Allocation Check
  const normAllocations = classAllocations
    .filter((a) => a.active !== false)
    .map(normalizeClassAllocation);

  const course = courses.find((c) => c.id === courseId || c.course_code === courseId);

  const hasMultiLevelFilters = Boolean(
    allocationId || academicYear || program || yearOfStudy || semester || section
  );

  let allocation: ClassAllocation | undefined;
  if (hasMultiLevelFilters) {
    allocation = normAllocations.find((a) => {
      if (allocationId && a.id === allocationId) return true;
      const matchesCourse =
        a.course_id === courseId ||
        a.course_code === courseId ||
        (course && (a.course_id === course.id || a.course_code === course.course_code));
      if (!matchesCourse) return false;
      if (academicYear && a.academic_year !== academicYear) return false;
      if (program && a.program !== program) return false;
      if (yearOfStudy && a.year_of_study !== yearOfStudy) return false;
      if (semester && a.semester !== semester) return false;
      if (section && a.section !== section) return false;
      return true;
    });

    if (!allocation && normAllocations.length > 0) {
      return {
        authorized: false,
        status: 403,
        error: `Class Allocation Mismatch: No active allocation exists for Course '${courseId}' with filters [Academic Year: ${academicYear || 'Any'}, Programme: ${program || 'Any'}, Year of Study: ${yearOfStudy || 'Any'}, Semester: ${semester || 'Any'}, Section: ${section || 'Any'}].`,
        officialServerDateIST,
      };
    }
  } else {
    allocation = normAllocations.find(
      (a) => a.course_id === courseId || a.course_code === courseId
    );
  }

  if (!course && !allocation) {
    return {
      authorized: false,
      status: 404,
      error: `Official course or class allocation '${courseId}' not found.`,
      officialServerDateIST,
    };
  }

  // 3. Assigned Professor Check (Faculty & HOD must be assigned to the class)
  if (actorRole === 'faculty' || actorRole === 'hod') {
    const assignedProfId = allocation?.professor_id || course?.assigned_staff_id || course?.owner_id;
    if (!actorStaffId || (assignedProfId && assignedProfId !== actorStaffId)) {
      return {
        authorized: false,
        status: 403,
        error: `Unassigned Class Violation: Professor '${actorStaffId || 'UNKNOWN'}' is not assigned to '${course?.course_code || allocation?.course_code || courseId}' (${allocation ? `${allocation.program} · ${allocation.year_of_study} · ${allocation.semester} · ${allocation.section}` : 'Assigned to ' + assignedProfId}).`,
        officialServerDateIST,
      };
    }
  }

  // 4. Student Enrolment Verification (Prevents submitting attendance for students outside the selected class/section/year)
  if (allocation && Array.isArray(studentIds) && studentIds.length > 0 && Array.isArray(students) && students.length > 0) {
    for (const targetStuId of studentIds) {
      const cleanTargetId = String(targetStuId || '').trim().toUpperCase();
      const stuRecord = students.find(
        (s) =>
          String(s.student_id || '').trim().toUpperCase() === cleanTargetId ||
          String(s.id || '').trim().toUpperCase() === cleanTargetId
      );
      if (!stuRecord) {
        return {
          authorized: false,
          status: 404,
          error: `Student Enrolment Error: Official student record '${targetStuId}' does not exist in the central database.`,
          officialServerDateIST,
        };
      }
      if (!doesStudentMatchAttendanceAllocation(stuRecord, allocation)) {
        const enrichedStu = enrichAuthoritativeStudentRecord(stuRecord);
        return {
          authorized: false,
          status: 403,
          error: `Student Filter Mismatch: Student '${enrichedStu.name}' (${enrichedStu.student_id} · ${enrichedStu.program} · ${enrichedStu.year_of_study} · ${enrichedStu.semester} · ${enrichedStu.section}) is not enrolled in selected class '${allocation.course_code} (${allocation.program} · ${allocation.year_of_study} · ${allocation.semester} · ${allocation.section})'.`,
          officialServerDateIST,
        };
      }
    }
  }

  // 5. Trusted Server Date Validation (No backdated or future attendance)
  const cleanDate = String(classDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return {
      authorized: false,
      status: 400,
      error: `Invalid attendance date format '${cleanDate}'. Expected YYYY-MM-DD.`,
      officialServerDateIST,
    };
  }

  if (cleanDate < officialServerDateIST) {
    return {
      authorized: false,
      status: 403,
      error: `Backdated Attendance Blocked: Cannot mark or edit attendance for past date '${cleanDate}' (Official Server Date IST: '${officialServerDateIST}'). Past-date changes require a Principal-approved Attendance Correction Request.`,
      officialServerDateIST,
    };
  }

  if (cleanDate > officialServerDateIST) {
    return {
      authorized: false,
      status: 400,
      error: `Future Attendance Blocked: Cannot mark attendance for future date '${cleanDate}' (Official Server Date IST: '${officialServerDateIST}').`,
      officialServerDateIST,
    };
  }

  // 6. Locked Session Check
  const isLocked = existingRecords.some(
    (r) =>
      (r.course_id === courseId || r.course_id === course?.id) &&
      (!allocation?.section || !r.section || r.section === allocation.section) &&
      r.date === cleanDate &&
      r.locked === true
  );
  if (isLocked) {
    return {
      authorized: false,
      status: 403,
      error: `Attendance Session Locked: The submission window for '${course?.course_code || courseId}' on '${cleanDate}' is closed and locked.`,
      officialServerDateIST,
    };
  }

  return {
    authorized: true,
    status: 200,
    officialServerDateIST,
    allocation,
    course,
  };
}

/**
 * Calculates subject-wise and overall verified attendance metrics for a student.
 */
export function calculateVerifiedStudentAttendance(
  studentId: string,
  attendanceRecords: AttendanceRecord[]
): {
  overallPercentage: number;
  totalSessions: number;
  attendedSessions: number;
  subjectBreakdown: {
    course_id: string;
    course_name: string;
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    percentage: number;
  }[];
} {
  const cleanId = String(studentId || '').trim().toUpperCase();
  const studentRecords = attendanceRecords.filter(
    (r) => String(r.student_id || '').trim().toUpperCase() === cleanId
  );

  // Deduplicate by course_id + date (idempotent session records)
  const dedupedMap = new Map<string, AttendanceRecord>();
  for (const rec of studentRecords) {
    const key = `${rec.course_id}::${rec.date}`;
    dedupedMap.set(key, rec);
  }
  const uniqueRecords = Array.from(dedupedMap.values());

  const byCourse = new Map<
    string,
    {
      course_id: string;
      course_name: string;
      total: number;
      present: number;
      absent: number;
      late: number;
      excused: number;
    }
  >();

  let attendedSessions = 0;
  for (const rec of uniqueRecords) {
    const existing = byCourse.get(rec.course_id) || {
      course_id: rec.course_id,
      course_name: rec.course_name,
      total: 0,
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
    };
    existing.total += 1;
    if (rec.status === 'Present') {
      existing.present += 1;
      attendedSessions += 1;
    } else if (rec.status === 'Late') {
      existing.late += 1;
      attendedSessions += 1;
    } else if (rec.status === 'Excused') {
      existing.excused += 1;
      attendedSessions += 1;
    } else {
      existing.absent += 1;
    }
    byCourse.set(rec.course_id, existing);
  }

  const subjectBreakdown = Array.from(byCourse.values()).map((item) => ({
    ...item,
    percentage:
      item.total > 0
        ? Number((((item.present + item.late + item.excused) / item.total) * 100).toFixed(1))
        : 100,
  }));

  const totalSessions = uniqueRecords.length;
  const overallPercentage =
    totalSessions > 0 ? Number(((attendedSessions / totalSessions) * 100).toFixed(1)) : 100;

  return {
    overallPercentage,
    totalSessions,
    attendedSessions,
    subjectBreakdown,
  };
}

/**
 * Validates a Professor's request for an exceptional backdated attendance correction.
 */
export function validateAttendanceCorrectionRequest(params: {
  actorRole: UserRole;
  actorStaffId?: string;
  studentId: string;
  courseId: string;
  classDate: string;
  oldStatus: AttendanceStatus;
  newStatus: AttendanceStatus;
  reason: string;
}): {
  authorized: boolean;
  status: number;
  error?: string;
} {
  const { actorRole, reason, oldStatus, newStatus, studentId, courseId, classDate } = params;

  if (!['faculty', 'hod', 'principal', 'super_admin'].includes(actorRole)) {
    return {
      authorized: false,
      status: 403,
      error: `Role '${actorRole}' is not permitted to initiate an Attendance Correction Request.`,
    };
  }

  if (!studentId || !courseId || !classDate) {
    return {
      authorized: false,
      status: 400,
      error: 'studentId, courseId, and classDate are required for an attendance correction request.',
    };
  }

  if (oldStatus === newStatus) {
    return {
      authorized: false,
      status: 400,
      error: 'New attendance status must differ from the original recorded status.',
    };
  }

  if (!reason || String(reason).trim().length < 8) {
    return {
      authorized: false,
      status: 400,
      error: 'A mandatory documented reason (at least 8 characters) is required for backdated attendance correction.',
    };
  }

  return { authorized: true, status: 200 };
}

/**
 * Validates review/approval of a backdated attendance correction.
 * Strictly requires Principal (or Super Admin) authority.
 */
export function validateAttendanceCorrectionReview(params: {
  actorRole: UserRole;
  decision: 'Approved' | 'Rejected';
  correctionRequest: AttendanceCorrectionRequest;
  existingRecord?: AttendanceRecord;
  reviewerId: string;
  reviewerName: string;
  reviewRemarks?: string;
}): {
  authorized: boolean;
  status: number;
  error?: string;
  updatedRequest?: AttendanceCorrectionRequest;
  updatedAttendanceRecord?: AttendanceRecord;
  auditMetadata?: {
    old_value: string;
    new_value: string;
    reason: string;
  };
} {
  const {
    actorRole,
    decision,
    correctionRequest,
    existingRecord,
    reviewerId,
    reviewerName,
    reviewRemarks,
  } = params;

  if (actorRole !== 'principal' && actorRole !== 'super_admin') {
    return {
      authorized: false,
      status: 403,
      error: `Access Denied: Exceptional backdated attendance corrections require Principal approval. Role '${actorRole}' cannot approve or reject corrections.`,
    };
  }

  const nowIso = new Date().toISOString();
  const updatedRequest: AttendanceCorrectionRequest = {
    ...correctionRequest,
    status: decision,
    reviewed_by_id: reviewerId,
    reviewed_by_name: reviewerName,
    reviewed_by_role: actorRole,
    reviewed_at: nowIso,
    review_remarks: reviewRemarks || (decision === 'Approved' ? 'Approved by Principal with audit trail' : 'Rejected by Principal'),
  };

  let updatedAttendanceRecord: AttendanceRecord | undefined = existingRecord;
  if (decision === 'Approved') {
    const preservedOriginalStatus = existingRecord?.original_status || existingRecord?.status || correctionRequest.old_status;
    updatedAttendanceRecord = {
      id: existingRecord?.id || `ATT-CORR-${Date.now()}`,
      student_id: correctionRequest.student_id,
      student_name: correctionRequest.student_name,
      course_id: correctionRequest.course_id,
      course_name: correctionRequest.course_name,
      date: correctionRequest.class_date,
      official_class_date: correctionRequest.class_date,
      status: correctionRequest.new_status,
      remarks: `Principal-Approved Correction: ${correctionRequest.reason}`,
      marked_by: existingRecord?.marked_by || correctionRequest.requested_by_name,
      assigned_staff_id: existingRecord?.assigned_staff_id || correctionRequest.requested_by_id,
      owner_id: correctionRequest.student_id,
      timestamp: existingRecord?.timestamp || nowIso,
      locked: true,
      is_corrected: true,
      original_status: preservedOriginalStatus,
      correction_id: correctionRequest.id,
      correction_reason: correctionRequest.reason,
      corrected_by: `${reviewerName} (${actorRole})`,
      corrected_at: nowIso,
    };
  }

  return {
    authorized: true,
    status: 200,
    updatedRequest,
    updatedAttendanceRecord,
    auditMetadata: {
      old_value: `${correctionRequest.class_date} [${correctionRequest.course_code}]: ${correctionRequest.old_status}`,
      new_value: `${correctionRequest.class_date} [${correctionRequest.course_code}]: ${
        decision === 'Approved' ? correctionRequest.new_status : `${correctionRequest.old_status} (Correction Rejected)`
      }`,
      reason: correctionRequest.reason,
    },
  };
}

const ALLOWED_PHOTO_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PHOTO_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

/**
 * Validates student photo upload/submission.
 * - Checks file MIME type (jpeg, png, webp), file size <= 2MB, and valid image content/URL.
 * - Prevents a student from uploading for another student.
 * - Ensures student uploads enter 'Pending Approval' without overwriting the approved photo_url.
 */
export function validateStudentPhotoSubmission(params: {
  actorRole: UserRole;
  actorId: string;
  targetStudentId: string;
  photoUrl: string;
  mimeType: string;
  fileSizeBytes: number;
}): {
  authorized: boolean;
  status: number;
  error?: string;
  requiresApproval: boolean;
  resultingStatus: 'Pending Approval' | 'Approved';
} {
  const { actorRole, actorId, targetStudentId, photoUrl, mimeType, fileSizeBytes } = params;

  if (actorRole === 'student') {
    if (String(actorId).trim().toUpperCase() !== String(targetStudentId).trim().toUpperCase()) {
      return {
        authorized: false,
        status: 403,
        error: `Access Denied: Student '${actorId}' cannot upload or modify the profile photo of student '${targetStudentId}'.`,
        requiresApproval: true,
        resultingStatus: 'Pending Approval',
      };
    }
  } else if (!['super_admin', 'principal', 'college_admin'].includes(actorRole)) {
    return {
      authorized: false,
      status: 403,
      error: `Role '${actorRole}' is not authorized to upload student profile photos.`,
      requiresApproval: true,
      resultingStatus: 'Pending Approval',
    };
  }

  const normalizedMime = String(mimeType || '').trim().toLowerCase();
  if (!ALLOWED_PHOTO_MIME_TYPES.has(normalizedMime)) {
    return {
      authorized: false,
      status: 400,
      error: `Invalid Image Type '${mimeType}'. Only JPEG (image/jpeg), PNG (image/png), and WebP (image/webp) are allowed.`,
      requiresApproval: true,
      resultingStatus: 'Pending Approval',
    };
  }

  const size = Number(fileSizeBytes);
  if (!Number.isFinite(size) || size <= 0 || size > MAX_PHOTO_SIZE_BYTES) {
    return {
      authorized: false,
      status: 400,
      error: `Invalid File Size (${size} bytes). Profile photo must be between 1 byte and 2 MB (2,097,152 bytes).`,
      requiresApproval: true,
      resultingStatus: 'Pending Approval',
    };
  }

  const cleanUrl = String(photoUrl || '').trim();
  const isSafeDataImage = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(cleanUrl);
  const isSafeHttpsImage =
    /^https:\/\//i.test(cleanUrl) &&
    !/\.(exe|sh|bat|js|html|php|svg)(\?|$)/i.test(cleanUrl) &&
    !/<script/i.test(cleanUrl);

  if (!cleanUrl || (!isSafeDataImage && !isSafeHttpsImage)) {
    return {
      authorized: false,
      status: 400,
      error: 'Invalid or unsafe image content. Only verified HTTPS image URLs or valid JPEG/PNG/WebP image data are accepted.',
      requiresApproval: true,
      resultingStatus: 'Pending Approval',
    };
  }

  const isAdminDirect = ['super_admin', 'principal', 'college_admin'].includes(actorRole);
  return {
    authorized: true,
    status: 200,
    requiresApproval: !isAdminDirect,
    resultingStatus: isAdminDirect ? 'Approved' : 'Pending Approval',
  };
}

/**
 * Validates Admin/Principal review of a pending student profile photo.
 */
export function validatePhotoApprovalReview(params: {
  actorRole: UserRole;
  decision: 'Approved' | 'Rejected';
  student: Student;
  request: PhotoApprovalRequest;
  reviewerId: string;
  reviewerName: string;
  rejectionReason?: string;
}): {
  authorized: boolean;
  status: number;
  error?: string;
  updatedStudent?: Student;
  updatedRequest?: PhotoApprovalRequest;
} {
  const { actorRole, decision, student, request, reviewerId, reviewerName, rejectionReason } = params;

  if (!['super_admin', 'principal', 'college_admin'].includes(actorRole)) {
    return {
      authorized: false,
      status: 403,
      error: `Access Denied: Only Admin, Principal, or Super Admin may approve or reject student profile photos (Role '${actorRole}' rejected).`,
    };
  }

  if (decision === 'Rejected' && (!rejectionReason || String(rejectionReason).trim().length < 4)) {
    return {
      authorized: false,
      status: 400,
      error: 'A rejection reason is required when rejecting a student profile photo.',
    };
  }

  const nowIso = new Date().toISOString();
  const updatedRequest: PhotoApprovalRequest = {
    ...request,
    status: decision,
    reviewed_by_id: reviewerId,
    reviewed_by_name: reviewerName,
    reviewed_by_role: actorRole,
    reviewed_at: nowIso,
    rejection_reason: decision === 'Rejected' ? rejectionReason : undefined,
  };

  const updatedStudent: Student =
    decision === 'Approved'
      ? {
          ...student,
          photo_url: request.proposed_photo_url,
          pending_photo_url: undefined,
          photo_approval_status: 'Approved',
          photo_rejection_reason: undefined,
          photo_reviewed_by: `${reviewerName} (${actorRole})`,
          photo_reviewed_at: nowIso,
        }
      : {
          ...student,
          // Keep existing approved photo_url intact!
          pending_photo_url: undefined,
          photo_approval_status: 'Rejected',
          photo_rejection_reason: rejectionReason,
          photo_reviewed_by: `${reviewerName} (${actorRole})`,
          photo_reviewed_at: nowIso,
        };

  return {
    authorized: true,
    status: 200,
    updatedStudent,
    updatedRequest,
  };
}

/**
 * Validates a student/parent fee payment submission.
 * CRITICAL SECURITY INVARIANT:
 * - Student/Parent payment submissions NEVER mark an invoice as 'Paid' or 'Verified / Paid'.
 * - Even if the request payload attempts to pass status='Paid', the status is forced to
 *   'Payment Submitted / Pending Verification' and outstanding_amount remains unchanged
 *   until Finance/Accounts or Admin verifies the payment.
 */
export function validateStudentFeePaymentSubmission(params: {
  actorRole: UserRole;
  actorId: string;
  invoice: FeeInvoice;
  paymentMethod: PaymentMethod;
  transactionReference: string;
  payerIdentifier: string;
  proofUrl?: string;
  existingReceipts?: FeePaymentReceipt[];
  allInvoices?: FeeInvoice[];
}): {
  authorized: boolean;
  status: number;
  error?: string;
  updatedInvoice?: FeeInvoice;
  submission?: FeePaymentSubmission;
} {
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
  } = params;

  if (actorRole === 'student' || actorRole === 'parent') {
    if (String(actorId).trim().toUpperCase() !== String(invoice.student_id).trim().toUpperCase()) {
      return {
        authorized: false,
        status: 403,
        error: `Access Denied: Student '${actorId}' cannot submit payment for invoice belonging to '${invoice.student_id}'.`,
      };
    }
  } else if (!['accounts', 'super_admin', 'principal', 'college_admin'].includes(actorRole)) {
    return {
      authorized: false,
      status: 403,
      error: `Role '${actorRole}' is not authorized to submit fee payments.`,
    };
  }

  if (invoice.status === 'Paid' || invoice.status === 'Verified / Paid') {
    return {
      authorized: false,
      status: 409,
      error: `Duplicate Payment Blocked: Invoice '${invoice.name}' is already verified and paid.`,
    };
  }

  const cleanTxRef = String(transactionReference || '').trim().toUpperCase();
  if (!cleanTxRef || cleanTxRef.length < 5) {
    return {
      authorized: false,
      status: 400,
      error: 'A valid transaction reference / UTR number (minimum 5 characters) is required.',
    };
  }

  // Duplicate transaction reference check across existing receipts and pending submissions
  const duplicateReceipt = existingReceipts.find(
    (r) => String(r.transaction_id || '').trim().toUpperCase() === cleanTxRef
  );
  const duplicateSubmission = allInvoices.find(
    (inv) =>
      inv.id !== invoice.id &&
      String(inv.payment_submission?.transaction_reference || inv.transaction_reference || '')
        .trim()
        .toUpperCase() === cleanTxRef
  );

  if (duplicateReceipt || duplicateSubmission) {
    return {
      authorized: false,
      status: 409,
      error: `Duplicate Transaction Reference Blocked: Reference '${cleanTxRef}' has already been recorded.`,
    };
  }

  const nowIso = new Date().toISOString();
  const submission: FeePaymentSubmission = {
    submission_id: `PAY-SUB-${Date.now()}`,
    submitted_by_id: actorId,
    submitted_by_role: actorRole,
    submitted_at: nowIso,
    amount_submitted: invoice.outstanding_amount || invoice.grand_total,
    payment_method: paymentMethod,
    transaction_reference: cleanTxRef,
    payer_identifier: payerIdentifier,
    proof_url: proofUrl,
    status: 'Payment Submitted / Pending Verification',
  };

  const updatedInvoice: FeeInvoice = {
    ...invoice,
    status: 'Payment Submitted / Pending Verification',
    // Outstanding amount remains intact until verified by Finance/Admin!
    outstanding_amount: invoice.outstanding_amount || invoice.grand_total,
    payment_submission: submission,
    transaction_reference: cleanTxRef,
  };

  return {
    authorized: true,
    status: 200,
    updatedInvoice,
    submission,
  };
}

/**
 * Validates Finance/Accounts or Admin verification of a submitted fee payment.
 * Only authorized roles ('accounts', 'super_admin', 'principal', 'college_admin') can transition
 * an invoice to 'Verified / Paid', 'Rejected', 'Refund Pending', or 'Refunded'.
 */
export function validateFinanceFeeVerification(params: {
  actorRole: UserRole;
  verifierId: string;
  verifierName: string;
  invoice: FeeInvoice;
  decision: 'Verified / Paid' | 'Rejected' | 'Refund Pending' | 'Refunded';
  remarks?: string;
  existingReceipts?: FeePaymentReceipt[];
}): {
  authorized: boolean;
  status: number;
  error?: string;
  updatedInvoice?: FeeInvoice;
  receipt?: FeePaymentReceipt;
} {
  const {
    actorRole,
    verifierId,
    verifierName,
    invoice,
    decision,
    remarks,
    existingReceipts = [],
  } = params;

  if (!['accounts', 'super_admin', 'principal', 'college_admin'].includes(actorRole)) {
    return {
      authorized: false,
      status: 403,
      error: `Access Denied: Only Finance/Accounts, Admin, Principal, or Super Admin can verify or change official fee payment status (Role '${actorRole}' blocked).`,
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const dateStr = getCollegeDateIST(now);
  const timeStr = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  if (decision === 'Verified / Paid') {
    // Idempotency guard: prevent duplicate receipts for the same invoice
    const existingForInvoice = existingReceipts.find(
      (r) => r.invoice_id === invoice.id && r.status === 'Success'
    );
    if (existingForInvoice) {
      return {
        authorized: false,
        status: 409,
        error: `Duplicate Receipt Blocked: Official receipt '${existingForInvoice.receipt_no}' already exists for invoice '${invoice.name}'.`,
      };
    }

    const txRef =
      invoice.payment_submission?.transaction_reference ||
      invoice.transaction_reference ||
      `TXN-FIN-${Date.now().toString().slice(-8)}`;

    const updatedSubmission: FeePaymentSubmission = {
      ...(invoice.payment_submission || {
        submission_id: `PAY-SUB-${Date.now()}`,
        submitted_by_id: invoice.student_id,
        submitted_by_role: 'student',
        submitted_at: nowIso,
        amount_submitted: invoice.outstanding_amount || invoice.grand_total,
        payment_method: 'UPI',
        transaction_reference: txRef,
        payer_identifier: invoice.student_name,
      }),
      status: 'Verified / Paid',
      verified_by: verifierId,
      verified_by_name: verifierName,
      verified_at: nowIso,
      verification_remarks: remarks || 'Verified by Finance & Accounts Office',
    };

    const updatedInvoice: FeeInvoice = {
      ...invoice,
      status: 'Verified / Paid',
      outstanding_amount: 0,
      payment_submission: updatedSubmission,
      verified_by: verifierId,
      verified_by_name: verifierName,
      verified_at: nowIso,
      verification_remarks: remarks || 'Verified by Finance & Accounts Office',
      transaction_reference: txRef,
    };

    const receipt: FeePaymentReceipt = {
      id: `RCP-ID-${Date.now()}`,
      receipt_no: `SHV-RCP-2026-${Math.floor(10000 + Math.random() * 90000)}`,
      invoice_id: invoice.id,
      invoice_name: invoice.name,
      student_id: invoice.student_id,
      student_name: invoice.student_name,
      program: invoice.program,
      semester: invoice.semester,
      amount_paid: invoice.outstanding_amount || invoice.grand_total,
      payment_method: updatedSubmission.payment_method,
      transaction_id: txRef,
      payment_date: dateStr,
      payment_time: timeStr,
      bank_reference: `BNK-VERIFIED-${verifierId}`,
      payer_identifier: updatedSubmission.payer_identifier,
      status: 'Success',
    };

    return {
      authorized: true,
      status: 200,
      updatedInvoice,
      receipt,
    };
  }

  // Handle Rejected, Refund Pending, or Refunded
  const updatedInvoice: FeeInvoice = {
    ...invoice,
    status: decision,
    outstanding_amount:
      decision === 'Rejected' ? invoice.grand_total : invoice.outstanding_amount,
    payment_submission: invoice.payment_submission
      ? {
          ...invoice.payment_submission,
          status: decision,
          verified_by: verifierId,
          verified_by_name: verifierName,
          verified_at: nowIso,
          verification_remarks: remarks || `Marked ${decision} by Finance`,
        }
      : undefined,
    verified_by: verifierId,
    verified_by_name: verifierName,
    verified_at: nowIso,
    verification_remarks: remarks || `Marked ${decision} by Finance`,
  };

  return {
    authorized: true,
    status: 200,
    updatedInvoice,
  };
}

/**
 * Validates Professor / Examination Authority submission of subject marks.
 * - Rejects students or unauthorized staff.
 * - Enforces assigned course check for faculty.
 * - Validates marks against maximum marks (internal <= 25, midterm <= 25, final <= 50, total <= 100).
 * - Calculates letter grade and grade point deterministically.
 * - Marks submitted by faculty start as 'Draft' (is_published: false) until published by Exam Authority/Principal.
 */
export function validateExamMarksSubmission(params: {
  actorRole: UserRole;
  actorStaffId?: string;
  actorName: string;
  studentId: string;
  studentName: string;
  courseId: string;
  semester: string;
  internalMarks: number;
  midtermMarks: number;
  finalMarks: number;
  courses: Course[];
  classAllocations?: ClassAllocation[];
  publishImmediately?: boolean;
}): {
  authorized: boolean;
  status: number;
  error?: string;
  gradeRecord?: Omit<ExamGrade, 'id'>;
} {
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
    courses,
    classAllocations = [],
    publishImmediately = false,
  } = params;

  const allowedRoles: UserRole[] = [
    'faculty',
    'hod',
    'exam_controller',
    'principal',
    'super_admin',
    'college_admin',
  ];
  if (!allowedRoles.includes(actorRole)) {
    return {
      authorized: false,
      status: 403,
      error: `Access Denied: Role '${actorRole}' cannot enter or modify examination marks or CGPA.`,
    };
  }

  const course = courses.find((c) => c.id === courseId || c.course_code === courseId);
  const allocation = classAllocations.find(
    (a) => (a.course_id === courseId || a.course_code === courseId) && a.active !== false
  );

  if (!course && !allocation) {
    return {
      authorized: false,
      status: 404,
      error: `Course '${courseId}' not found.`,
    };
  }

  if (actorRole === 'faculty') {
    const assignedProfId = allocation?.professor_id || course?.assigned_staff_id || course?.owner_id;
    if (!actorStaffId || (assignedProfId && assignedProfId !== actorStaffId)) {
      return {
        authorized: false,
        status: 403,
        error: `Unassigned Course Violation: Professor '${actorStaffId || 'UNKNOWN'}' is not assigned to evaluate '${course?.course_code || courseId}'.`,
      };
    }
  }

  const internal = Number(internalMarks);
  const midterm = Number(midtermMarks);
  const final = Number(finalMarks);

  if (
    !Number.isFinite(internal) ||
    !Number.isFinite(midterm) ||
    !Number.isFinite(final) ||
    internal < 0 ||
    midterm < 0 ||
    final < 0
  ) {
    return {
      authorized: false,
      status: 400,
      error: 'Marks cannot be negative or non-numeric.',
    };
  }

  if (internal > 25 || midterm > 25 || final > 50) {
    return {
      authorized: false,
      status: 400,
      error: `Maximum Marks Exceeded: Internal (${internal}/25), Midterm (${midterm}/25), or Final (${final}/50) exceeds maximum permitted marks.`,
    };
  }

  const total = internal + midterm + final;
  if (total > 100) {
    return {
      authorized: false,
      status: 400,
      error: `Total marks (${total}) cannot exceed 100.`,
    };
  }

  let letterGrade: ExamGrade['letter_grade'] = 'F';
  let gradePoint = 0;
  if (total >= 85) {
    letterGrade = 'A+';
    gradePoint = 10;
  } else if (total >= 75) {
    letterGrade = 'A';
    gradePoint = 9;
  } else if (total >= 65) {
    letterGrade = 'B+';
    gradePoint = 8;
  } else if (total >= 55) {
    letterGrade = 'B';
    gradePoint = 7;
  } else if (total >= 45) {
    letterGrade = 'C';
    gradePoint = 6;
  } else if (total >= 40) {
    letterGrade = 'P';
    gradePoint = 5;
  }

  const canPublishDirectly =
    publishImmediately &&
    ['exam_controller', 'principal', 'super_admin', 'college_admin'].includes(actorRole);

  const nowIso = new Date().toISOString();
  const gradeRecord: Omit<ExamGrade, 'id'> = {
    student_id: studentId,
    student_name: studentName,
    course_id: course?.id || courseId,
    course_code: course?.course_code || allocation?.course_code || courseId,
    course_name: course?.course_name || allocation?.course_name || 'University Course',
    semester: semester || course?.term || 'Semester 5 (Junior)',
    academic_year: allocation?.academic_year || '2026-2027',
    internal_marks: internal,
    midterm_marks: midterm,
    final_marks: final,
    total_marks: total,
    max_marks: 100,
    letter_grade: letterGrade,
    grade_point: gradePoint,
    credits: course?.credits || 4,
    status: gradePoint > 0 ? 'Passed' : 'Failed',
    evaluation_date: getCollegeDateIST(),
    graded_by: actorName,
    submitted_by: actorStaffId || actorName,
    approved_by: canPublishDirectly ? actorName : undefined,
    published_at: canPublishDirectly ? nowIso : undefined,
    assigned_staff_id: course?.assigned_staff_id || allocation?.professor_id || actorStaffId,
    owner_id: studentId,
    is_published: canPublishDirectly,
    publication_status: canPublishDirectly ? 'Published' : 'Draft',
  };

  return {
    authorized: true,
    status: 200,
    gradeRecord,
  };
}

/**
 * Validates publication of examination results by Exam Controller / Principal / Super Admin.
 */
export function validateExamResultPublication(params: {
  actorRole: UserRole;
  actorName: string;
}): {
  authorized: boolean;
  status: number;
  error?: string;
} {
  const { actorRole } = params;
  if (!['exam_controller', 'principal', 'super_admin', 'college_admin'].includes(actorRole)) {
    return {
      authorized: false,
      status: 403,
      error: `Access Denied: Only Examination Controller, Principal, or Super Admin can publish official exam results (Role '${actorRole}' blocked).`,
    };
  }
  return { authorized: true, status: 200 };
}

/**
 * Calculates verified SGPA and CGPA strictly from PUBLISHED examination records.
 * Unpublished ('Draft' / is_published === false) grades are excluded from student views and GPA calculations.
 */
export function calculateVerifiedTranscriptMetrics(
  studentId: string,
  allGrades: ExamGrade[],
  semesterFilter?: string
): {
  publishedGrades: ExamGrade[];
  draftGradesCount: number;
  cgpa: number;
  sgpa: number;
  totalPublishedCredits: number;
  earnedPublishedCredits: number;
} {
  const cleanId = String(studentId || '').trim().toUpperCase();
  const studentGrades = allGrades.filter(
    (g) => String(g.student_id || '').trim().toUpperCase() === cleanId
  );

  const publishedGrades = studentGrades.filter(
    (g) => g.is_published !== false && g.publication_status !== 'Draft'
  );
  const draftGradesCount = studentGrades.length - publishedGrades.length;

  const totalPublishedCredits = publishedGrades.reduce((acc, g) => acc + (g.credits || 4), 0);
  const earnedPublishedCredits = publishedGrades
    .filter((g) => g.status === 'Passed')
    .reduce((acc, g) => acc + (g.credits || 4), 0);

  const totalWeightedPoints = publishedGrades.reduce(
    (acc, g) => acc + (g.grade_point ?? g.grade_points ?? 0) * (g.credits || 4),
    0
  );

  const cgpa =
    totalPublishedCredits > 0
      ? Number((totalWeightedPoints / totalPublishedCredits).toFixed(2))
      : 0;

  const semGrades = semesterFilter
    ? publishedGrades.filter((g) => g.semester === semesterFilter)
    : publishedGrades;
  const semCredits = semGrades.reduce((acc, g) => acc + (g.credits || 4), 0);
  const semWeighted = semGrades.reduce(
    (acc, g) => acc + (g.grade_point ?? g.grade_points ?? 0) * (g.credits || 4),
    0
  );
  const sgpa = semCredits > 0 ? Number((semWeighted / semCredits).toFixed(2)) : cgpa;

  return {
    publishedGrades,
    draftGradesCount,
    cgpa,
    sgpa,
    totalPublishedCredits,
    earnedPublishedCredits,
  };
}

export function normalizeSectionLabel(section?: string): string {
  const s = String(section || 'Section A').trim();
  return /^section\s+/i.test(s) ? s.replace(/^section\s+/i, 'Section ') : `Section ${s}`;
}

/**
 * Detects schedule, room, and cohort-subject conflicts when creating or editing a ClassAllocation.
 */
export function detectClassAllocationConflicts(params: {
  candidate: Partial<ClassAllocation> & {
    course_id: string;
    professor_id: string;
    program: string;
    semester: string;
  };
  existingAllocations: ClassAllocation[];
}): ClassAllocationConflict[] {
  const normCandidate = normalizeClassAllocation({
    id: params.candidate.id || 'cand-temp',
    allocation_code: params.candidate.allocation_code || 'ALLOC-CANDIDATE',
    course_id: params.candidate.course_id,
    course_code: params.candidate.course_code || params.candidate.course_id,
    course_name: params.candidate.course_name || params.candidate.course_id,
    subject: params.candidate.subject || params.candidate.course_name || params.candidate.course_id,
    professor_id: params.candidate.professor_id,
    professor_name: params.candidate.professor_name || params.candidate.professor_id,
    department: params.candidate.department || 'Computer Science',
    program: params.candidate.program,
    semester: params.candidate.semester,
    section: params.candidate.section || 'Section A',
    academic_year: params.candidate.academic_year || '2026-2027',
    year_of_study: params.candidate.year_of_study,
    academic_structure: params.candidate.academic_structure,
    subject_category: params.candidate.subject_category || 'Core',
    schedule: params.candidate.schedule || 'Mon/Wed 09:00 AM',
    room: params.candidate.room || 'Hall 101',
    active: params.candidate.active ?? true,
  });
  if (normCandidate.active === false) {
    return [];
  }

  const conflicts: ClassAllocationConflict[] = [];
  const activeExisting = (params.existingAllocations || [])
    .filter((a) => a.active !== false && a.id !== normCandidate.id)
    .map(normalizeClassAllocation);

  const normCandidateSchedule = String(normCandidate.schedule || '').trim().toLowerCase();
  const normCandidateRoom = String(normCandidate.room || '').trim().toLowerCase();
  const normCandidateSection = normalizeSectionLabel(normCandidate.section);

  for (const existing of activeExisting) {
    const sameAcademicYear = existing.academic_year === normCandidate.academic_year;
    const sameSemester = existing.semester === normCandidate.semester;
    const existingSection = normalizeSectionLabel(existing.section);

    // 1. Cohort Duplicate Check: Same Academic Year + Programme + Year of Study + Semester + Section + Course
    if (
      sameAcademicYear &&
      existing.program === normCandidate.program &&
      existing.year_of_study === normCandidate.year_of_study &&
      sameSemester &&
      existingSection === normCandidateSection &&
      (existing.course_id === normCandidate.course_id ||
        existing.course_code === normCandidate.course_code)
    ) {
      conflicts.push({
        type: 'cohort_duplicate',
        severity: existing.professor_id === normCandidate.professor_id ? 'error' : 'warning',
        conflicting_allocation_id: existing.id,
        conflicting_allocation_code: existing.allocation_code,
        message:
          existing.professor_id === normCandidate.professor_id
            ? `Duplicate Allocation: ${existing.professor_name} is already assigned to ${existing.course_code} for ${existing.year_of_study} (${existing.semester} · ${existing.section}) in ${existing.academic_year}.`
            : `Cohort Subject Conflict: ${existing.course_code} for ${existing.year_of_study} (${existing.semester} · ${existing.section}) is already assigned to ${existing.professor_name} (${existing.allocation_code}).`,
      });
    }

    // 2. Professor Schedule Overlap Check: Same Professor + Same Academic Year + Same Semester + Same Schedule Slot
    const existingSchedule = String(existing.schedule || '').trim().toLowerCase();
    if (
      sameAcademicYear &&
      sameSemester &&
      normCandidateSchedule &&
      existingSchedule === normCandidateSchedule &&
      existing.professor_id === normCandidate.professor_id &&
      (existing.course_id !== normCandidate.course_id || existingSection !== normCandidateSection)
    ) {
      conflicts.push({
        type: 'professor_schedule_overlap',
        severity: 'error',
        conflicting_allocation_id: existing.id,
        conflicting_allocation_code: existing.allocation_code,
        message: `Schedule Overlap: ${normCandidate.professor_name} (${normCandidate.professor_id}) is already scheduled at "${existing.schedule}" for ${existing.course_code} (${existing.section}) [${existing.allocation_code}].`,
      });
    }

    // 3. Room Schedule Overlap Check: Same Room + Same Academic Year + Same Semester + Same Schedule Slot
    const existingRoom = String(existing.room || '').trim().toLowerCase();
    if (
      sameAcademicYear &&
      sameSemester &&
      normCandidateSchedule &&
      normCandidateRoom &&
      existingSchedule === normCandidateSchedule &&
      existingRoom === normCandidateRoom &&
      existing.professor_id !== normCandidate.professor_id
    ) {
      conflicts.push({
        type: 'room_schedule_overlap',
        severity: 'warning',
        conflicting_allocation_id: existing.id,
        conflicting_allocation_code: existing.allocation_code,
        message: `Classroom Conflict: Room "${existing.room}" is already booked at "${existing.schedule}" by ${existing.professor_name} for ${existing.course_code} (${existing.section}) [${existing.allocation_code}].`,
      });
    }
  }

  return conflicts;
}

/**
 * Automatically enrols verified cohort students matching the allocation's Academic Year,
 * Programme, Year of Study, Semester, and Section into the allocated subject with the specified
 * Core or Elective category.
 */
export function autoEnrollCohortStudentsForAllocation(params: {
  students: Student[];
  allocation: ClassAllocation;
}): {
  updatedStudents: Student[];
  newlyEnrolledCount: number;
  matchedCohortCount: number;
  enrolledStudentIds: string[];
} {
  const normAlloc = normalizeClassAllocation(params.allocation);
  const allocSectionNorm = normalizeSectionLabel(normAlloc.section);
  const allocYearNorm = deriveYearOfStudy(normAlloc.semester, normAlloc.year_of_study);
  let newlyEnrolledCount = 0;
  let matchedCohortCount = 0;
  const enrolledStudentIds: string[] = [];

  const updatedStudents = (params.students || []).map((stu) => {
    const stuAcademicYear = stu.academic_year || '2026-2027';
    const stuProgram = stu.program || stu.course || '';
    const stuYearOfStudy = deriveYearOfStudy(stu.semester, stu.year_of_study || stu.year_level);
    const stuSection = normalizeSectionLabel(stu.section);
    const stuStructure = deriveAcademicStructure(stu.semester, stuProgram, stu.academic_structure);

    const matchesAcademicYear = stuAcademicYear === normAlloc.academic_year;
    const matchesProgram = stuProgram.toLowerCase() === normAlloc.program.toLowerCase();
    const matchesYearOfStudy = stuYearOfStudy === allocYearNorm;
    const matchesSemester =
      normAlloc.academic_structure === 'annual' || stuStructure === 'annual'
        ? stu.semester === normAlloc.semester ||
          stu.semester.toLowerCase().includes('annual') ||
          normAlloc.semester.toLowerCase().includes('annual') ||
          matchesYearOfStudy
        : stu.semester === normAlloc.semester;
    const matchesSection = stuSection === allocSectionNorm;

    if (
      !matchesAcademicYear ||
      !matchesProgram ||
      !matchesYearOfStudy ||
      !matchesSemester ||
      !matchesSection
    ) {
      return stu;
    }

    matchedCohortCount++;
    enrolledStudentIds.push(stu.student_id);

    const existingSubjects = Array.isArray(stu.enrolled_subjects) ? [...stu.enrolled_subjects] : [];
    const existingIdx = existingSubjects.findIndex(
      (sub) =>
        sub.course_id === normAlloc.course_id || sub.course_code === normAlloc.course_code
    );

    const newEnrolmentEntry: StudentSubjectEnrolment = {
      course_id: normAlloc.course_id,
      course_code: normAlloc.course_code,
      subject_name: normAlloc.subject || normAlloc.course_name,
      course_name: normAlloc.course_name,
      category: normAlloc.subject_category || 'Core',
      academic_year: normAlloc.academic_year,
      year_of_study: normAlloc.year_of_study,
      semester: normAlloc.semester,
      section: normAlloc.section,
      status: 'Active',
    };

    if (existingIdx >= 0) {
      existingSubjects[existingIdx] = {
        ...existingSubjects[existingIdx],
        ...newEnrolmentEntry,
      };
    } else {
      newlyEnrolledCount++;
      existingSubjects.push(newEnrolmentEntry);
    }

    const courseIdsSet = new Set(stu.enrolled_course_ids || []);
    courseIdsSet.add(normAlloc.course_id);

    const staffIdsSet = new Set(stu.assigned_staff_ids || []);
    if (normAlloc.professor_id) {
      staffIdsSet.add(normAlloc.professor_id);
    }

    return {
      ...stu,
      enrolled_subjects: existingSubjects,
      enrolled_course_ids: Array.from(courseIdsSet),
      assigned_staff_ids: Array.from(staffIdsSet),
    };
  });

  return {
    updatedStudents,
    newlyEnrolledCount,
    matchedCohortCount,
    enrolledStudentIds,
  };
}

/**
 * Toggles or sets a student's Core vs Elective subject enrolment category for a given course/subject.
 * Strictly restricted to Principal, Super Admin, and College Admin.
 */
export function toggleStudentSubjectEnrolmentCategory(params: {
  actorRole: UserRole;
  student: Student;
  courseId: string;
  courseCode?: string;
  courseName?: string;
  newCategory: 'Core' | 'Elective';
  academicYear?: string;
  yearOfStudy?: string;
  semester?: string;
  section?: string;
}): {
  authorized: boolean;
  status: number;
  error?: string;
  updatedStudent?: Student;
  previousCategory?: 'Core' | 'Elective';
  newCategory?: 'Core' | 'Elective';
} {
  const {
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
  } = params;

  const canModifyEnrolmentCategory =
    actorRole === 'super_admin' ||
    actorRole === 'principal' ||
    actorRole === 'college_admin';

  if (!canModifyEnrolmentCategory) {
    return {
      authorized: false,
      status: 403,
      error: `Access Denied: Role '${actorRole}' cannot modify official Core/Elective subject enrolment categories. Only Principal, College Admin, or Super Admin can change enrolment categories.`,
    };
  }

  if (newCategory !== 'Core' && newCategory !== 'Elective') {
    return {
      authorized: false,
      status: 400,
      error: `Invalid subject category '${newCategory}'. Must be 'Core' or 'Elective'.`,
    };
  }

  const subjects = Array.isArray(student.enrolled_subjects) ? [...student.enrolled_subjects] : [];
  const idx = subjects.findIndex(
    (s) =>
      s.course_id === courseId ||
      (courseCode && s.course_code === courseCode) ||
      s.course_code === courseId
  );

  let previousCategory: 'Core' | 'Elective' = 'Core';
  if (idx >= 0) {
    previousCategory = subjects[idx].category || 'Core';
    subjects[idx] = {
      ...subjects[idx],
      category: newCategory,
    };
  } else {
    subjects.push({
      course_id: courseId,
      course_code: courseCode || courseId,
      subject_name: courseName || courseCode || courseId,
      course_name: courseName || courseCode || courseId,
      category: newCategory,
      academic_year: academicYear || student.academic_year || '2026-2027',
      year_of_study: yearOfStudy || student.year_of_study || deriveYearOfStudy(student.semester),
      semester: semester || student.semester,
      section: section || student.section || 'Section A',
      status: 'Active',
    });
  }

  const courseIdsSet = new Set(student.enrolled_course_ids || []);
  courseIdsSet.add(courseId);

  const updatedStudent: Student = {
    ...student,
    enrolled_subjects: subjects,
    enrolled_course_ids: Array.from(courseIdsSet),
  };

  return {
    authorized: true,
    status: 200,
    updatedStudent,
    previousCategory,
    newCategory,
  };
}

/**
 * Computes per-professor workload and weekly schedule summary across all institutional class allocations.
 */
export function computeProfessorWorkloadSummary(
  classAllocations: ClassAllocation[]
): ProfessorWorkloadSummary[] {
  const byProfessor = new Map<string, ProfessorWorkloadSummary>();

  for (const raw of classAllocations || []) {
    const alloc = normalizeClassAllocation(raw);
    const profId = alloc.professor_id || 'UNASSIGNED';
    if (!byProfessor.has(profId)) {
      byProfessor.set(profId, {
        professor_id: profId,
        professor_name: alloc.professor_name || profId,
        department: alloc.department || 'Academic Department',
        active_allocations_count: 0,
        suspended_allocations_count: 0,
        core_subjects_count: 0,
        elective_subjects_count: 0,
        sections_taught: [],
        programs_taught: [],
        weekly_schedules: [],
      });
    }

    const summary = byProfessor.get(profId)!;
    if (alloc.active === false) {
      summary.suspended_allocations_count += 1;
      continue;
    }

    summary.active_allocations_count += 1;
    if (alloc.subject_category === 'Elective') {
      summary.elective_subjects_count += 1;
    } else {
      summary.core_subjects_count += 1;
    }

    const secLabel = `${alloc.year_of_study || '3rd Year'} · ${alloc.section}`;
    if (!summary.sections_taught.includes(secLabel)) {
      summary.sections_taught.push(secLabel);
    }
    if (alloc.program && !summary.programs_taught.includes(alloc.program)) {
      summary.programs_taught.push(alloc.program);
    }

    summary.weekly_schedules.push({
      allocation_code: alloc.allocation_code,
      course_code: alloc.course_code,
      subject: alloc.subject || alloc.course_name,
      section: alloc.section,
      semester: alloc.semester,
      year_of_study: alloc.year_of_study || '3rd Year',
      schedule: alloc.schedule || 'Mon / Wed 10:00 - 11:30 AM',
      room: alloc.room || 'Lecture Hall',
      category: alloc.subject_category || 'Core',
    });
  }

  return Array.from(byProfessor.values()).sort(
    (a, b) => b.active_allocations_count - a.active_allocations_count
  );
}

