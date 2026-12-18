/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AttendanceRecord, Course, Student } from '../types/erp';

export type AttendanceThresholdStatus = 'eligible' | 'borderline' | 'shortage';

export interface SemesterCourseAttendanceItem {
  courseId: string;
  courseCode: string;
  courseName: string;
  instructor: string;
  category: 'Core' | 'Elective' | 'Lab / Practical';
  conductedSessions: number;
  attendedSessions: number;
  medicalApprovedSessions: number;
  effectiveAttendedSessions: number;
  attendancePercentage: number;
  status: AttendanceThresholdStatus;
  classesNeededFor75: number;
  classesCanMiss: number;
  lastLectureTimestamp: string;
}

export interface SemesterAttendanceSummary {
  studentId: string;
  studentName: string;
  semesterLabel: string;
  academicYear: string;
  department: string;
  totalConducted: number;
  totalAttended: number;
  totalMedicalApproved: number;
  totalEffectiveAttended: number;
  overallPercentage: number;
  targetThreshold: number;
  status: AttendanceThresholdStatus;
  totalClassesNeededFor75: number;
  totalClassesCanMiss: number;
  includeMedicalCredit: boolean;
  lastUpdatedIso: string;
  courses: SemesterCourseAttendanceItem[];
}

export interface CohortDepartmentAttendanceItem {
  department: string;
  semester: string;
  totalStudents: number;
  conductedLectures: number;
  averageAttendancePct: number;
  studentsAbove75: number;
  studentsBelow75: number;
  status: AttendanceThresholdStatus;
}

export interface StaffSemesterAttendanceSummary {
  semesterLabel: string;
  academicYear: string;
  overallCampusPercentage: number;
  totalSessionsConducted: number;
  totalStudentAttendancesLogged: number;
  eligibleStudentsCount: number;
  shortageStudentsCount: number;
  targetThreshold: number;
  lastUpdatedIso: string;
  departments: CohortDepartmentAttendanceItem[];
}

interface MockCourseDelta {
  conductedDelta: number;
  attendedDelta: number;
  medicalDelta: number;
  lastStamp?: string;
}

const DU_STATUTORY_THRESHOLD = 75;

const DEFAULT_MOCK_SEMESTER_COURSES: Array<{
  courseId: string;
  courseCode: string;
  courseName: string;
  instructor: string;
  category: 'Core' | 'Elective' | 'Lab / Practical';
  baseConducted: number;
  baseAttended: number;
  baseMedical: number;
}> = [
  {
    courseId: 'CRS-CS301',
    courseCode: 'CS-301',
    courseName: 'Design & Analysis of Algorithms',
    instructor: 'Dr. Robert Vance',
    category: 'Core',
    baseConducted: 32,
    baseAttended: 27,
    baseMedical: 1,
  },
  {
    courseId: 'CRS-CS302',
    courseCode: 'CS-302',
    courseName: 'Operating Systems & Kernel Architecture',
    instructor: 'Dr. Sarah Chen',
    category: 'Core',
    baseConducted: 30,
    baseAttended: 24,
    baseMedical: 0,
  },
  {
    courseId: 'CRS-CS303',
    courseCode: 'CS-303',
    courseName: 'Database Management & Distributed Systems',
    instructor: 'Dr. Vikram Patel',
    category: 'Core',
    baseConducted: 28,
    baseAttended: 20,
    baseMedical: 1,
  },
  {
    courseId: 'CRS-AI304',
    courseCode: 'AI-304',
    courseName: 'Statistical Machine Learning & Neural Lab',
    instructor: 'Dr. Robert Vance',
    category: 'Lab / Practical',
    baseConducted: 24,
    baseAttended: 21,
    baseMedical: 0,
  },
  {
    courseId: 'CRS-GE305',
    courseCode: 'GE-305',
    courseName: 'Quantitative Economics & Game Theory',
    instructor: 'Prof. Ananya Sharma',
    category: 'Elective',
    baseConducted: 22,
    baseAttended: 16,
    baseMedical: 0,
  },
];

// In-memory store for interactive real-time simulation deltas keyed by `${studentId}:${courseCode}`
const sessionDeltasStore = new Map<string, MockCourseDelta>();
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

export function subscribeToMockAttendanceUpdates(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Calculates how many consecutive classes a student needs to attend to reach >= 75%,
 * and how many classes they can miss while staying >= 75%.
 */
export function computeAttendanceThresholdMath(
  effectiveAttended: number,
  conducted: number,
  targetPct = DU_STATUTORY_THRESHOLD
): {
  percentage: number;
  status: AttendanceThresholdStatus;
  classesNeededFor75: number;
  classesCanMiss: number;
} {
  if (conducted <= 0) {
    return {
      percentage: 100,
      status: 'eligible',
      classesNeededFor75: 0,
      classesCanMiss: 0,
    };
  }

  const safeAttended = Math.min(conducted, Math.max(0, effectiveAttended));
  const rawPct = (safeAttended / conducted) * 100;
  const percentage = Math.round(rawPct * 10) / 10;

  const targetRatio = targetPct / 100; // 0.75

  // Solve (safeAttended + x) / (conducted + x) >= 0.75  =>  x >= (0.75 * conducted - safeAttended) / 0.25
  let classesNeededFor75 = 0;
  if (rawPct < targetPct) {
    classesNeededFor75 = Math.max(
      1,
      Math.ceil((targetRatio * conducted - safeAttended) / (1 - targetRatio))
    );
  }

  // Solve safeAttended / (conducted + y) >= 0.75  =>  y <= (safeAttended / 0.75) - conducted
  let classesCanMiss = 0;
  if (rawPct >= targetPct) {
    classesCanMiss = Math.max(0, Math.floor(safeAttended / targetRatio - conducted));
  }

  const status: AttendanceThresholdStatus =
    percentage >= 80 ? 'eligible' : percentage >= targetPct ? 'borderline' : 'shortage';

  return {
    percentage,
    status,
    classesNeededFor75,
    classesCanMiss,
  };
}

/**
 * Computes the real-time Semester Attendance Summary for a student, blending the
 * mock semester data service with any live attendance records and interactive check-ins.
 */
export function getRealTimeSemesterAttendanceSummary(params: {
  student?: Student;
  courses?: Course[];
  attendanceRecords?: AttendanceRecord[];
  includeMedicalCredit?: boolean;
}): SemesterAttendanceSummary {
  const studentId = params.student?.student_id || params.student?.id || 'SHV-2026-0001';
  const studentName = params.student?.name || 'Enrolled Student';
  const semesterLabel = params.student?.semester || 'Semester V (Autumn 2026)';
  const academicYear = params.student?.academic_year || '2026-2027';
  const department = params.student?.department || 'School of Computing';
  const includeMedical = params.includeMedicalCredit ?? true;

  // Build course list using enrolled courses blended with mock semester schedule
  const sourceCourses =
    params.courses && params.courses.length > 0
      ? params.courses.slice(0, 6).map((c, idx) => {
          const fallback = DEFAULT_MOCK_SEMESTER_COURSES[idx % DEFAULT_MOCK_SEMESTER_COURSES.length];
          return {
            courseId: c.id || fallback.courseId,
            courseCode: c.course_code || fallback.courseCode,
            courseName: c.course_name || fallback.courseName,
            instructor: c.instructor || fallback.instructor,
            category:
              c.course_name?.toLowerCase().includes('lab') ||
              c.course_name?.toLowerCase().includes('practical')
                ? ('Lab / Practical' as const)
                : idx >= 4
                ? ('Elective' as const)
                : ('Core' as const),
            baseConducted: fallback.baseConducted,
            baseAttended: fallback.baseAttended,
            baseMedical: fallback.baseMedical,
          };
        })
      : DEFAULT_MOCK_SEMESTER_COURSES;

  const studentRecords = (params.attendanceRecords || []).filter(
    (r) =>
      r.student_id === params.student?.id ||
      r.student_id === params.student?.student_id ||
      r.student_name === params.student?.name
  );

  const courseItems: SemesterCourseAttendanceItem[] = sourceCourses.map((crs) => {
    const matchingLiveRecords = studentRecords.filter(
      (r) =>
        r.course_id === crs.courseId ||
        r.course_id === crs.courseCode ||
        r.course_name === crs.courseName
    );

    const liveConducted = matchingLiveRecords.length;
    const liveAttended = matchingLiveRecords.filter(
      (r) => r.status === 'Present' || r.status === 'Late'
    ).length;
    const liveExcused = matchingLiveRecords.filter((r) => r.status === 'Excused').length;

    const deltaKey = `${studentId}:${crs.courseCode}`;
    const delta = sessionDeltasStore.get(deltaKey) || {
      conductedDelta: 0,
      attendedDelta: 0,
      medicalDelta: 0,
    };

    const conductedSessions = Math.max(
      1,
      crs.baseConducted + liveConducted + delta.conductedDelta
    );
    const attendedSessions = Math.min(
      conductedSessions,
      Math.max(0, crs.baseAttended + liveAttended + delta.attendedDelta)
    );
    const medicalApprovedSessions = Math.min(
      conductedSessions - attendedSessions,
      Math.max(0, crs.baseMedical + liveExcused + delta.medicalDelta)
    );

    const effectiveAttendedSessions = includeMedical
      ? Math.min(conductedSessions, attendedSessions + medicalApprovedSessions)
      : attendedSessions;

    const math = computeAttendanceThresholdMath(
      effectiveAttendedSessions,
      conductedSessions,
      DU_STATUTORY_THRESHOLD
    );

    return {
      courseId: crs.courseId,
      courseCode: crs.courseCode,
      courseName: crs.courseName,
      instructor: crs.instructor,
      category: crs.category,
      conductedSessions,
      attendedSessions,
      medicalApprovedSessions,
      effectiveAttendedSessions,
      attendancePercentage: math.percentage,
      status: math.status,
      classesNeededFor75: math.classesNeededFor75,
      classesCanMiss: math.classesCanMiss,
      lastLectureTimestamp: delta.lastStamp || 'Synced Live · IST',
    };
  });

  const totalConducted = courseItems.reduce((sum, item) => sum + item.conductedSessions, 0);
  const totalAttended = courseItems.reduce((sum, item) => sum + item.attendedSessions, 0);
  const totalMedicalApproved = courseItems.reduce(
    (sum, item) => sum + item.medicalApprovedSessions,
    0
  );
  const totalEffectiveAttended = courseItems.reduce(
    (sum, item) => sum + item.effectiveAttendedSessions,
    0
  );

  const overallMath = computeAttendanceThresholdMath(
    totalEffectiveAttended,
    totalConducted,
    DU_STATUTORY_THRESHOLD
  );

  return {
    studentId,
    studentName,
    semesterLabel,
    academicYear,
    department,
    totalConducted,
    totalAttended,
    totalMedicalApproved,
    totalEffectiveAttended,
    overallPercentage: overallMath.percentage,
    targetThreshold: DU_STATUTORY_THRESHOLD,
    status: overallMath.status,
    totalClassesNeededFor75: overallMath.classesNeededFor75,
    totalClassesCanMiss: overallMath.classesCanMiss,
    includeMedicalCredit: includeMedical,
    lastUpdatedIso: new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    courses: courseItems,
  };
}

/**
 * Simulates a real-time lecture attendance event (+1 Present, +1 Absent, or +1 Medical Leave)
 * in the mock data service and notifies subscribed dashboard widgets immediately.
 */
export function simulateLiveLectureAttendanceEvent(params: {
  studentId: string;
  courseCode: string;
  outcome: 'present' | 'absent' | 'medical';
}): void {
  const key = `${params.studentId}:${params.courseCode}`;
  const current = sessionDeltasStore.get(key) || {
    conductedDelta: 0,
    attendedDelta: 0,
    medicalDelta: 0,
  };

  const nowTime = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  sessionDeltasStore.set(key, {
    conductedDelta: current.conductedDelta + 1,
    attendedDelta:
      params.outcome === 'present' ? current.attendedDelta + 1 : current.attendedDelta,
    medicalDelta:
      params.outcome === 'medical' ? current.medicalDelta + 1 : current.medicalDelta,
    lastStamp: `Updated ${nowTime}`,
  });

  notifyListeners();
}

/**
 * Resets all interactive simulation deltas for a student back to the official semester baseline.
 */
export function resetSimulatedAttendanceEvents(studentId?: string): void {
  if (!studentId) {
    sessionDeltasStore.clear();
  } else {
    Array.from(sessionDeltasStore.keys()).forEach((k) => {
      if (k.startsWith(`${studentId}:`)) {
        sessionDeltasStore.delete(k);
      }
    });
  }
  notifyListeners();
}

/**
 * Generates real-time institutional / departmental semester attendance summary for Staff & Principal views.
 */
export function getStaffCohortAttendanceSummary(params: {
  students: Student[];
  courses: Course[];
  attendanceRecords: AttendanceRecord[];
  semesterLabel?: string;
}): StaffSemesterAttendanceSummary {
  const baseDepartments: CohortDepartmentAttendanceItem[] = [
    {
      department: 'School of Computing & AI',
      semester: 'Semester V',
      totalStudents: 142,
      conductedLectures: 136,
      averageAttendancePct: 84.6,
      studentsAbove75: 131,
      studentsBelow75: 11,
      status: 'eligible',
    },
    {
      department: 'School of Engineering & Electronics',
      semester: 'Semester III',
      totalStudents: 118,
      conductedLectures: 128,
      averageAttendancePct: 79.2,
      studentsAbove75: 102,
      studentsBelow75: 16,
      status: 'borderline',
    },
    {
      department: 'Department of Commerce & Economics',
      semester: 'Semester I',
      totalStudents: 164,
      conductedLectures: 120,
      averageAttendancePct: 87.4,
      studentsAbove75: 156,
      studentsBelow75: 8,
      status: 'eligible',
    },
    {
      department: 'Department of Mathematics & Statistics',
      semester: 'Semester V',
      totalStudents: 96,
      conductedLectures: 132,
      averageAttendancePct: 74.1,
      studentsAbove75: 74,
      studentsBelow75: 22,
      status: 'shortage',
    },
  ];

  // Blend any simulated deltas into the first department so staff also see real-time progress bar movement
  let extraConducted = 0;
  let extraAttended = 0;
  sessionDeltasStore.forEach((delta) => {
    extraConducted += delta.conductedDelta;
    extraAttended += delta.attendedDelta + delta.medicalDelta;
  });

  const departments = baseDepartments.map((dept, idx) => {
    if (idx === 0 && extraConducted > 0) {
      const updatedConducted = dept.conductedLectures + extraConducted;
      const basePoints = dept.averageAttendancePct * dept.conductedLectures;
      const newPct =
        Math.round(
          ((basePoints + (extraAttended / Math.max(1, extraConducted)) * 100 * extraConducted) /
            updatedConducted) *
            10
        ) / 10;
      const clampedPct = Math.min(100, Math.max(50, newPct));
      return {
        ...dept,
        conductedLectures: updatedConducted,
        averageAttendancePct: clampedPct,
        status: (clampedPct >= 80
          ? 'eligible'
          : clampedPct >= 75
          ? 'borderline'
          : 'shortage') as AttendanceThresholdStatus,
      };
    }
    return dept;
  });

  const totalSessionsConducted = departments.reduce((s, d) => s + d.conductedLectures, 0);
  const weightedPct =
    Math.round(
      (departments.reduce((s, d) => s + d.averageAttendancePct * d.totalStudents, 0) /
        Math.max(
          1,
          departments.reduce((s, d) => s + d.totalStudents, 0)
        )) *
        10
    ) / 10;

  const eligibleStudentsCount = departments.reduce((s, d) => s + d.studentsAbove75, 0);
  const shortageStudentsCount = departments.reduce((s, d) => s + d.studentsBelow75, 0);

  return {
    semesterLabel: params.semesterLabel || 'Autumn Semester 2026',
    academicYear: '2026-2027',
    overallCampusPercentage: weightedPct,
    totalSessionsConducted,
    totalStudentAttendancesLogged:
      totalSessionsConducted * 32 + params.attendanceRecords.length + extraConducted,
    eligibleStudentsCount,
    shortageStudentsCount,
    targetThreshold: DU_STATUTORY_THRESHOLD,
    lastUpdatedIso: new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    departments,
  };
}
