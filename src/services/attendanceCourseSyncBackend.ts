/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Authoritative Server-Side Central Course, Student Enrolment, Professor Class Allocation,
 * and Historical Attendance Persistence & Synchronisation Engine.
 */

import fs from 'fs';
import path from 'path';
import {
  AttendanceRecord,
  AttendanceStatus,
  ClassAllocation,
  Course,
  DegreeProgram,
  FacultyMember,
  Student,
  UserRole,
} from '../types/erp';
import {
  initialAttendanceRecords,
  initialCourses,
  initialDegreePrograms,
  initialFaculty,
  initialStudents,
  isLegacyDemoStudentRecord,
} from '../data/seedData';
import {
  enrichAuthoritativeStudentRecord,
  getCollegeDateIST,
  normalizeClassAllocation,
} from './studentPortalGovernance';
import {
  enrichCentralCourseRecord,
  enrichCentralProgramRecord,
  linkStudentToCentralCourseRegistry,
  synchronizeCentralCoursesAndAllocations,
} from './courseRegistryService';

export interface CentralCourseAttendanceSyncStore {
  programs: DegreeProgram[];
  courses: Course[];
  students: Student[];
  classAllocations: ClassAllocation[];
  faculty: FacultyMember[];
  attendanceRecords: AttendanceRecord[];
  updatedAt: string;
}

const DEFAULT_SERVER_CLASS_ALLOCATIONS: ClassAllocation[] = [
  normalizeClassAllocation({
    id: 'alloc-crs-1',
    allocation_code: 'ALLOC-2026-001',
    course_id: 'crs-1',
    course_code: 'CS-301',
    course_name: 'Operating Systems & Distributed Architecture',
    subject: 'Operating Systems & Distributed Architecture',
    subject_category: 'Core',
    department: 'School of Computing',
    program_id: 'prog-1',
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
    program_id: 'prog-1',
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
    program_id: 'prog-1',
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
    program_id: 'prog-1',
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
    program_id: 'prog-2',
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
    program_id: 'prog-1',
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
    program_id: 'prog-3',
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
    program_id: 'prog-4',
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
    program_id: 'prog-5',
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
];

function getSyncStorePath(): string {
  const isTestMode = process.env.ERP_TEST_MODE === 'true';
  const dir = path.resolve(process.cwd(), '.data');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return path.join(
    dir,
    isTestMode
      ? 'central-course-attendance-sync.test.json'
      : 'central-course-attendance-sync.json'
  );
}

let inMemorySyncStore: CentralCourseAttendanceSyncStore | null = null;

function buildDefaultSyncStore(): CentralCourseAttendanceSyncStore {
  const seedPrograms = initialDegreePrograms.map(enrichCentralProgramRecord);
  const seedCourses = initialCourses.map(enrichCentralCourseRecord);
  const seedStudents = initialStudents
    .filter((s) => s && !isLegacyDemoStudentRecord(s))
    .map((s) =>
      linkStudentToCentralCourseRegistry(
        enrichAuthoritativeStudentRecord(s),
        seedPrograms,
        seedCourses,
        DEFAULT_SERVER_CLASS_ALLOCATIONS
      )
    );

  const synced = synchronizeCentralCoursesAndAllocations({
    students: seedStudents,
    programs: seedPrograms,
    courses: seedCourses,
    classAllocations: DEFAULT_SERVER_CLASS_ALLOCATIONS,
    faculty: initialFaculty,
  });

  return {
    programs: synced.programs,
    courses: synced.courses,
    students: synced.students,
    classAllocations: synced.classAllocations,
    faculty: initialFaculty,
    attendanceRecords: initialAttendanceRecords.map((r) => ({ ...r })),
    updatedAt: new Date().toISOString(),
  };
}

function loadSyncStore(): CentralCourseAttendanceSyncStore {
  if (inMemorySyncStore) {
    return inMemorySyncStore;
  }
  const filePath = getSyncStorePath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<CentralCourseAttendanceSyncStore>;
      if (parsed && Array.isArray(parsed.programs) && Array.isArray(parsed.courses)) {
        const synced = synchronizeCentralCoursesAndAllocations({
          students: (parsed.students || []).map((s) => enrichAuthoritativeStudentRecord(s)),
          programs: parsed.programs,
          courses: parsed.courses,
          classAllocations:
            Array.isArray(parsed.classAllocations) && parsed.classAllocations.length > 0
              ? parsed.classAllocations.map(normalizeClassAllocation)
              : DEFAULT_SERVER_CLASS_ALLOCATIONS,
          faculty: Array.isArray(parsed.faculty) ? parsed.faculty : initialFaculty,
        });
        inMemorySyncStore = {
          programs: synced.programs,
          courses: synced.courses,
          students: synced.students,
          classAllocations: synced.classAllocations,
          faculty: Array.isArray(parsed.faculty) ? parsed.faculty : initialFaculty,
          attendanceRecords: Array.isArray(parsed.attendanceRecords)
            ? parsed.attendanceRecords
            : initialAttendanceRecords,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
        return inMemorySyncStore;
      }
    }
  } catch (err) {
    console.warn('Failed to read central course-attendance sync store, initializing defaults:', err);
  }

  inMemorySyncStore = buildDefaultSyncStore();
  persistSyncStore(inMemorySyncStore);
  return inMemorySyncStore;
}

function persistSyncStore(store: CentralCourseAttendanceSyncStore): void {
  store.updatedAt = new Date().toISOString();
  inMemorySyncStore = store;
  try {
    const filePath = getSyncStorePath();
    fs.writeFileSync(filePath, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Failed to persist central course-attendance sync store:', err);
  }
}

export function getCentralAttendanceCourseSyncState(): CentralCourseAttendanceSyncStore {
  return loadSyncStore();
}

/**
 * Merges incoming non-blank fields onto an existing Student record so blank fields in a bulk upload
 * NEVER overwrite existing student information.
 */
export function mergeStudentRecordPreservingNonBlankFields(
  existing: Student,
  incoming: Partial<Student>
): Student {
  const isNonBlank = (val: unknown): boolean => {
    if (val === undefined || val === null) return false;
    if (typeof val === 'string') return val.trim().length > 0;
    return true;
  };

  const nextCourse = isNonBlank(incoming.course)
    ? String(incoming.course).trim()
    : isNonBlank(incoming.program)
    ? String(incoming.program).trim()
    : existing.course || existing.program;

  const nextSemester = isNonBlank(incoming.semester)
    ? String(incoming.semester).trim()
    : existing.semester;

  const nextFirstName = isNonBlank(incoming.first_name)
    ? String(incoming.first_name).trim()
    : existing.first_name;

  const nextLastName = isNonBlank(incoming.last_name)
    ? String(incoming.last_name).trim()
    : existing.last_name;

  return {
    ...existing,
    first_name: nextFirstName,
    last_name: nextLastName,
    name:
      isNonBlank(incoming.name) &&
      (!isNonBlank(incoming.first_name) && !isNonBlank(incoming.last_name))
        ? String(incoming.name).trim()
        : `${nextFirstName || ''} ${nextLastName || ''}`.trim() || existing.name,
    email: isNonBlank(incoming.email) ? String(incoming.email).trim().toLowerCase() : existing.email,
    phone: isNonBlank(incoming.phone) ? String(incoming.phone).trim() : existing.phone,
    department: isNonBlank(incoming.department) ? String(incoming.department).trim() : existing.department,
    course: nextCourse,
    program: nextCourse,
    program_id: isNonBlank(incoming.program_id) ? String(incoming.program_id).trim() : existing.program_id,
    course_id: isNonBlank(incoming.course_id) ? String(incoming.course_id).trim() : existing.course_id,
    semester: nextSemester,
    year_level: nextSemester || existing.year_level,
    year_of_study: isNonBlank(incoming.year_of_study)
      ? String(incoming.year_of_study).trim()
      : existing.year_of_study,
    section: isNonBlank(incoming.section) ? String(incoming.section).trim() : existing.section,
    academic_year: isNonBlank(incoming.academic_year)
      ? String(incoming.academic_year).trim()
      : existing.academic_year,
    academic_structure: isNonBlank(incoming.academic_structure)
      ? incoming.academic_structure
      : existing.academic_structure,
    date_of_birth: isNonBlank(incoming.date_of_birth)
      ? String(incoming.date_of_birth).trim()
      : existing.date_of_birth,
    gender: isNonBlank(incoming.gender) ? String(incoming.gender).trim() : existing.gender,
    guardian_name: isNonBlank(incoming.guardian_name)
      ? String(incoming.guardian_name).trim()
      : existing.guardian_name,
    guardian_phone: isNonBlank(incoming.guardian_phone)
      ? String(incoming.guardian_phone).trim()
      : existing.guardian_phone,
    address: isNonBlank(incoming.address) ? String(incoming.address).trim() : existing.address,
    admission_date: isNonBlank(incoming.admission_date)
      ? String(incoming.admission_date).trim()
      : existing.admission_date,
    status: isNonBlank(incoming.status) ? (incoming.status as Student['status']) : existing.status,
  };
}

/**
 * Synchronizes bulk uploaded student rows (`provision-batch`) directly into the central
 * backend course, student, and allocation store.
 * - Handles `create_only` and `update_existing` modes.
 * - Never overwrites existing student information when a bulk upload row contains blank fields.
 * - Automatically registers new courses in central `programs` and `courses` with permanent IDs.
 * - Automatically links students and provisions professor class allocations so Attendance reflects
 *   uploaded courses immediately.
 */
export function syncBatchStudentsAndCoursesBackend(params: {
  rows: Array<{
    student_id?: string;
    student_doc_id?: string;
    first_name?: string;
    last_name?: string;
    student_name?: string;
    email?: string;
    phone?: string;
    department?: string;
    course?: string;
    program?: string;
    program_id?: string;
    course_id?: string;
    semester?: string;
    year_of_study?: string;
    section?: string;
    academic_year?: string;
    date_of_birth?: string;
    gender?: string;
    guardian_name?: string;
    guardian_phone?: string;
    address?: string;
    admission_year?: string;
    status?: Student['status'];
  }>;
  mode?: 'create_only' | 'update_existing' | 'dry_run';
  organizationId?: string;
  actorId?: string;
}): {
  programs: DegreeProgram[];
  courses: Course[];
  students: Student[];
  classAllocations: ClassAllocation[];
  upsertedStudents: Student[];
} {
  const store = loadSyncStore();
  if (params.mode === 'dry_run') {
    return {
      programs: store.programs,
      courses: store.courses,
      students: store.students,
      classAllocations: store.classAllocations,
      upsertedStudents: [],
    };
  }

  const nextStudents = [...store.students];
  const upsertedIds = new Set<string>();

  for (const row of params.rows || []) {
    const cleanId = String(row.student_id || '').trim().toUpperCase();
    if (!cleanId) continue;

    const existingIdx = nextStudents.findIndex(
      (s) => s.student_id.trim().toUpperCase() === cleanId
    );

    if (existingIdx >= 0) {
      if (params.mode === 'update_existing') {
        const merged = mergeStudentRecordPreservingNonBlankFields(nextStudents[existingIdx], {
          first_name: row.first_name,
          last_name: row.last_name,
          name: row.student_name,
          email: row.email,
          phone: row.phone,
          department: row.department,
          course: row.course || row.program,
          program: row.course || row.program,
          program_id: row.program_id,
          course_id: row.course_id,
          semester: row.semester,
          year_of_study: row.year_of_study,
          section: row.section,
          academic_year: row.academic_year,
          date_of_birth: row.date_of_birth,
          gender: row.gender,
          guardian_name: row.guardian_name,
          guardian_phone: row.guardian_phone,
          address: row.address,
          admission_date: row.admission_year,
          status: row.status,
        });
        nextStudents[existingIdx] = enrichAuthoritativeStudentRecord(merged);
        upsertedIds.add(cleanId);
      }
      continue;
    }

    // Create new student record
    const rawName = String(row.student_name || '').trim();
    const nameParts = rawName ? rawName.split(/\s+/) : [];
    const firstName = String(row.first_name || nameParts[0] || 'Student').trim();
    const lastName = String(
      row.last_name !== undefined ? row.last_name : nameParts.slice(1).join(' ')
    ).trim();
    const fullName = `${firstName} ${lastName}`.trim() || cleanId;
    const rawCourse = String(
      row.course || row.program || 'B.S. in Computer Science & Artificial Intelligence'
    ).trim();
    const rawDept = String(row.department || 'School of Computing').trim();
    const rawSem = String(row.semester || 'Semester 1 (Freshman)').trim();
    const rawSec = String(row.section || 'Section A').trim();
    const rawAcadYear = String(row.academic_year || '2026-2027').trim();

    const newStu: Student = enrichAuthoritativeStudentRecord({
      id: row.student_doc_id || `stu-${cleanId.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      student_id: cleanId,
      name: fullName,
      first_name: firstName,
      last_name: lastName,
      email: String(row.email || `${cleanId.toLowerCase()}@shivaji.du.ac.in`).trim().toLowerCase(),
      phone: String(row.phone || '').trim() || '+91 98100 00000',
      department: rawDept,
      program: rawCourse,
      course: rawCourse,
      program_id: row.program_id,
      course_id: row.course_id,
      semester: rawSem,
      year_level: rawSem,
      year_of_study: row.year_of_study,
      section: rawSec,
      academic_year: rawAcadYear,
      academic_structure: 'semester',
      gpa: 3.6,
      credits_completed: 16,
      outstanding_fees: 0,
      advisor: 'Dr. Robert Vance',
      standing: 'Good Standing',
      status: (row.status as Student['status']) || 'Enrolled',
      enrollment_status: 'Enrolled',
      joined_date: new Date().toISOString().split('T')[0],
      admission_date: row.admission_year || new Date().toISOString().split('T')[0],
      date_of_birth: row.date_of_birth,
      gender: row.gender,
      guardian_name: row.guardian_name || 'Parent / Guardian',
      guardian_phone: row.guardian_phone,
      address: row.address,
      attendance_rate: 95,
      organization_id: params.organizationId || 'ORG-DU-SHIVAJI',
      login_status: 'pending_activation',
      provisioning_status: 'pending',
      owner_id: cleanId,
      assigned_staff_id: 'FAC-1001',
      assigned_staff_ids: ['FAC-1001', 'BUR-DU-05'],
    });
    nextStudents.unshift(newStu);
    upsertedIds.add(cleanId);
  }

  const synced = synchronizeCentralCoursesAndAllocations({
    students: nextStudents,
    programs: store.programs,
    courses: store.courses,
    classAllocations: store.classAllocations,
    faculty: store.faculty,
  });

  store.programs = synced.programs;
  store.courses = synced.courses;
  store.students = synced.students;
  store.classAllocations = synced.classAllocations;
  persistSyncStore(store);

  const upsertedStudents = store.students.filter((s) =>
    upsertedIds.has(s.student_id.trim().toUpperCase())
  );

  return {
    programs: store.programs,
    courses: store.courses,
    students: store.students,
    classAllocations: store.classAllocations,
    upsertedStudents,
  };
}

/**
 * Synchronizes single or bulk student course/profile edits or full client state updates
 * into the central backend store while preserving historical `attendanceRecords` untouched.
 */
export function syncCentralCourseAndStudentRecordsBackend(params: {
  students?: Student[];
  programs?: DegreeProgram[];
  courses?: Course[];
  classAllocations?: ClassAllocation[];
  studentUpdates?: Array<{
    student_id?: string;
    student_doc_id?: string;
    updates?: Partial<Student>;
    diffs?: Array<{ field: string; new_value: string; is_cleared?: boolean }>;
  }>;
}): CentralCourseAttendanceSyncStore {
  const store = loadSyncStore();

  let workingPrograms =
    Array.isArray(params.programs) && params.programs.length > 0
      ? params.programs.map(enrichCentralProgramRecord)
      : [...store.programs];

  let workingCourses =
    Array.isArray(params.courses) && params.courses.length > 0
      ? params.courses.map(enrichCentralCourseRecord)
      : [...store.courses];

  let workingAllocations =
    Array.isArray(params.classAllocations) && params.classAllocations.length > 0
      ? params.classAllocations.map(normalizeClassAllocation)
      : [...store.classAllocations];

  // Merge incoming students list with existing store students by permanent student_id
  let workingStudents = [...store.students];
  if (Array.isArray(params.students) && params.students.length > 0) {
    const mapBySid = new Map<string, Student>();
    for (const existing of workingStudents) {
      mapBySid.set(existing.student_id.trim().toUpperCase(), existing);
    }
    for (const incoming of params.students) {
      if (!incoming || isLegacyDemoStudentRecord(incoming)) continue;
      const sid = String(incoming.student_id || '').trim().toUpperCase();
      if (!sid) continue;
      const prev = mapBySid.get(sid);
      if (prev) {
        mapBySid.set(
          sid,
          enrichAuthoritativeStudentRecord(mergeStudentRecordPreservingNonBlankFields(prev, incoming))
        );
      } else {
        mapBySid.set(sid, enrichAuthoritativeStudentRecord(incoming));
      }
    }
    workingStudents = Array.from(mapBySid.values());
  }

  // Apply explicit studentUpdates (e.g., from updateStudentProfile or executeBulkStudentEdit)
  if (Array.isArray(params.studentUpdates) && params.studentUpdates.length > 0) {
    workingStudents = workingStudents.map((stu) => {
      const matchItem = params.studentUpdates!.find(
        (u) =>
          (u.student_id && u.student_id.trim().toUpperCase() === stu.student_id.trim().toUpperCase()) ||
          (u.student_doc_id && u.student_doc_id === stu.id)
      );
      if (!matchItem) return stu;

      let nextStu = { ...stu };
      if (matchItem.updates) {
        nextStu = mergeStudentRecordPreservingNonBlankFields(nextStu, matchItem.updates);
      }
      if (Array.isArray(matchItem.diffs)) {
        for (const diff of matchItem.diffs) {
          const val = String(diff.new_value ?? '').trim();
          // Blank-field protection: ignore empty values unless explicitly cleared
          if (!val && !diff.is_cleared) continue;
          if (diff.field === 'course' || diff.field === 'program') {
            nextStu.course = val;
            nextStu.program = val;
          } else if (diff.field === 'department') {
            nextStu.department = val;
          } else if (diff.field === 'semester') {
            nextStu.semester = val;
            nextStu.year_level = val;
          } else if (diff.field === 'section') {
            nextStu.section = val;
          } else if (diff.field === 'academic_year') {
            nextStu.academic_year = val;
          } else if (diff.field === 'year_of_study') {
            nextStu.year_of_study = val;
          } else if (diff.field === 'first_name') {
            nextStu.first_name = val;
            nextStu.name = `${val} ${nextStu.last_name || ''}`.trim();
          } else if (diff.field === 'last_name') {
            nextStu.last_name = val;
            nextStu.name = `${nextStu.first_name || ''} ${val}`.trim();
          } else if (diff.field === 'phone') {
            nextStu.phone = val;
          } else if (diff.field === 'status' && val) {
            nextStu.status = val as Student['status'];
          }
        }
      }
      return enrichAuthoritativeStudentRecord(nextStu);
    });
  }

  const synced = synchronizeCentralCoursesAndAllocations({
    students: workingStudents,
    programs: workingPrograms,
    courses: workingCourses,
    classAllocations: workingAllocations,
    faculty: store.faculty,
  });

  store.programs = synced.programs;
  store.courses = synced.courses;
  store.students = synced.students;
  store.classAllocations = synced.classAllocations;
  // Historical store.attendanceRecords are intentionally NEVER mutated when a student's course changes!
  persistSyncStore(store);
  return store;
}

/**
 * Records an official attendance submission in the central backend store with:
 * - Strict duplicate attendance submission prevention (`409 DUPLICATE_ATTENDANCE_SUBMISSION`)
 * - Immutable historical context snapshotting (`program_id`, `program`, `course_id`, `course_name`,
 *   `department`, `academic_year`, `year_of_study`, `semester`, `section`, `session_id`, `professor_id`)
 *   so that future changes to a student's current course never alter historical attendance records.
 */
export function recordAttendanceSubmissionBackend(params: {
  actorStaffId?: string;
  allocation: ClassAllocation;
  classDate: string;
  sessionId: string;
  studentIds: string[];
  records?: Array<{
    student_id: string;
    student_name?: string;
    status: AttendanceStatus;
    remarks?: string;
  }>;
  defaultStatus?: AttendanceStatus;
  preventDuplicateSubmission?: boolean;
}): {
  success: boolean;
  status: number;
  error?: string;
  errorCode?: string;
  savedRecords?: AttendanceRecord[];
  allAttendanceRecords?: AttendanceRecord[];
} {
  const store = loadSyncStore();
  const {
    actorStaffId,
    allocation,
    classDate,
    sessionId,
    studentIds,
    records,
    defaultStatus = 'Present',
    preventDuplicateSubmission = true,
  } = params;

  const targetList: Array<{
    student_id: string;
    student_name?: string;
    status: AttendanceStatus;
    remarks?: string;
  }> =
    Array.isArray(records) && records.length > 0
      ? records
      : (studentIds || []).map((sid) => ({
          student_id: sid,
          status: defaultStatus,
        }));

  const normalizedCourseId = allocation.course_id;
  const normalizedSection = allocation.section || 'Section A';

  // Duplicate attendance submission guard:
  // If preventDuplicateSubmission is enabled (default), block re-submitting identical session attendance
  if (preventDuplicateSubmission && targetList.length > 0) {
    const duplicateStudents: string[] = [];
    for (const item of targetList) {
      const sidUpper = String(item.student_id || '').trim().toUpperCase();
      const existing = store.attendanceRecords.find(
        (r) =>
          r.student_id.trim().toUpperCase() === sidUpper &&
          r.course_id === normalizedCourseId &&
          r.date === classDate &&
          (r.section || 'Section A') === normalizedSection
      );
      if (existing) {
        duplicateStudents.push(sidUpper);
      }
    }
    if (duplicateStudents.length > 0) {
      return {
        success: false,
        status: 409,
        errorCode: 'DUPLICATE_ATTENDANCE_SUBMISSION',
        error: `Duplicate Attendance Blocked: Attendance has already been submitted for ${duplicateStudents.join(', ')} in ${allocation.course_code} (${allocation.program}, ${normalizedSection}) on ${classDate}.`,
      };
    }
  }

  const nowIso = new Date().toISOString();
  const savedRecords: AttendanceRecord[] = [];

  for (const item of targetList) {
    const sidUpper = String(item.student_id || '').trim().toUpperCase();
    if (!sidUpper) continue;

    const studentObj = store.students.find(
      (s) => s.student_id.trim().toUpperCase() === sidUpper
    );

    const record: AttendanceRecord = {
      id: `att-${normalizedCourseId}-${classDate}-${sidUpper}-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      student_id: studentObj?.student_id || sidUpper,
      student_name:
        item.student_name ||
        studentObj?.name ||
        `${studentObj?.first_name || ''} ${studentObj?.last_name || ''}`.trim() ||
        sidUpper,
      roll_number: studentObj?.roll_number,
      course_id: allocation.course_id,
      course_name: allocation.course_name,
      subject_id: allocation.course_id,
      subject_code: allocation.course_code,
      subject: allocation.subject || allocation.course_name,
      allocation_id: allocation.id,
      program_id: allocation.program_id || studentObj?.program_id,
      program: allocation.program || studentObj?.program || studentObj?.course,
      department: allocation.department || studentObj?.department,
      academic_year: allocation.academic_year || studentObj?.academic_year || '2026-2027',
      year_of_study: allocation.year_of_study || studentObj?.year_of_study,
      semester: allocation.semester || studentObj?.semester,
      section: normalizedSection,
      session_id: sessionId,
      professor_id: actorStaffId || allocation.professor_id,
      marked_by: actorStaffId || allocation.professor_id,
      timestamp: nowIso,
      locked: true,
      is_verified: true,
      date: classDate,
      official_class_date: classDate,
      status: item.status || 'Present',
      remarks: item.remarks,
      owner_id: actorStaffId || allocation.professor_id,
      assigned_staff_id: actorStaffId || allocation.professor_id,
    };

    store.attendanceRecords.unshift(record);
    savedRecords.push(record);
  }

  persistSyncStore(store);

  return {
    success: true,
    status: 200,
    savedRecords,
    allAttendanceRecords: store.attendanceRecords,
  };
}
