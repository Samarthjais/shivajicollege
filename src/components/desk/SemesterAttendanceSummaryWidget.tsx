/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useERP } from '../../context/ERPContext';
import {
  getRealTimeSemesterAttendanceSummary,
  getStaffCohortAttendanceSummary,
  simulateLiveLectureAttendanceEvent,
  resetSimulatedAttendanceEvents,
  subscribeToMockAttendanceUpdates,
  AttendanceThresholdStatus,
} from '../../services/mockAttendanceSummaryService';
import {
  Calendar,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Plus,
  Minus,
  Activity,
  ArrowRight,
  Clock,
  ShieldCheck,
} from 'lucide-react';

type CourseFilterMode = 'all' | 'core' | 'shortage';

export const SemesterAttendanceSummaryWidget: React.FC<{
  mode?: 'student' | 'staff';
}> = ({ mode }) => {
  const {
    currentRole,
    currentStudent,
    students,
    courses,
    attendanceRecords,
    university,
    setActiveWorkspace,
  } = useERP();

  const resolvedMode = mode || (currentRole === 'student' || currentRole === 'parent' ? 'student' : 'staff');

  const [courseFilter, setCourseFilter] = useState<CourseFilterMode>('all');
  const [includeMedicalCredit, setIncludeMedicalCredit] = useState(true);
  const [selectedSimCourseCode, setSelectedSimCourseCode] = useState<string>('CS-301');
  const [isAutoStreaming, setIsAutoStreaming] = useState(false);
  const [serviceTick, setServiceTick] = useState(0);
  const [viewMode, setViewMode] = useState<'student_courses' | 'department_cohorts'>(
    resolvedMode === 'staff' ? 'department_cohorts' : 'student_courses'
  );

  // Subscribe to mock attendance service updates
  useEffect(() => {
    return subscribeToMockAttendanceUpdates(() => {
      setServiceTick((t) => t + 1);
    });
  }, []);

  const targetStudent = useMemo(() => {
    if (currentStudent) return currentStudent;
    return students[0];
  }, [currentStudent, students]);

  const studentSummary = useMemo(() => {
    void serviceTick;
    return getRealTimeSemesterAttendanceSummary({
      student: targetStudent,
      courses,
      attendanceRecords,
      includeMedicalCredit,
    });
  }, [targetStudent, courses, attendanceRecords, includeMedicalCredit, serviceTick]);

  const staffSummary = useMemo(() => {
    void serviceTick;
    return getStaffCohortAttendanceSummary({
      students,
      courses,
      attendanceRecords,
      semesterLabel: university.current_term,
    });
  }, [students, courses, attendanceRecords, university.current_term, serviceTick]);

  // Ensure selectedSimCourseCode stays valid
  useEffect(() => {
    if (
      studentSummary.courses.length > 0 &&
      !studentSummary.courses.some((c) => c.courseCode === selectedSimCourseCode)
    ) {
      setSelectedSimCourseCode(studentSummary.courses[0].courseCode);
    }
  }, [studentSummary.courses, selectedSimCourseCode]);

  // Optional auto-stream interval that simulates real-time lecture roll-call updates
  useEffect(() => {
    if (!isAutoStreaming || studentSummary.courses.length === 0) return;
    const interval = window.setInterval(() => {
      const randomCourse =
        studentSummary.courses[Math.floor(Math.random() * studentSummary.courses.length)];
      const outcome: 'present' | 'absent' = Math.random() < 0.82 ? 'present' : 'absent';
      simulateLiveLectureAttendanceEvent({
        studentId: studentSummary.studentId,
        courseCode: randomCourse.courseCode,
        outcome,
      });
    }, 2400);
    return () => window.clearInterval(interval);
  }, [isAutoStreaming, studentSummary.courses, studentSummary.studentId]);

  const filteredCourses = useMemo(() => {
    return studentSummary.courses.filter((c) => {
      if (courseFilter === 'core') return c.category === 'Core';
      if (courseFilter === 'shortage') return c.attendancePercentage < 75;
      return true;
    });
  }, [studentSummary.courses, courseFilter]);

  const getBarColorClass = (status: AttendanceThresholdStatus) => {
    if (status === 'eligible') return 'bg-emerald-600';
    if (status === 'borderline') return 'bg-amber-500';
    return 'bg-rose-600';
  };

  const getTextColorClass = (status: AttendanceThresholdStatus) => {
    if (status === 'eligible') return 'text-emerald-700';
    if (status === 'borderline') return 'text-amber-700';
    return 'text-rose-700';
  };

  const getStatusLabel = (status: AttendanceThresholdStatus) => {
    if (status === 'eligible') return 'Eligible (≥ 80% Safe Zone)';
    if (status === 'borderline') return 'Borderline (75%–79.9% DU Norm)';
    return 'Shortage Alert (< 75% Mandatory Norm)';
  };

  const activeOverallPct =
    viewMode === 'department_cohorts'
      ? staffSummary.overallCampusPercentage
      : studentSummary.overallPercentage;

  const activeStatus: AttendanceThresholdStatus =
    activeOverallPct >= 80 ? 'eligible' : activeOverallPct >= 75 ? 'borderline' : 'shortage';

  return (
    <section
      aria-label="Current Semester Real-Time Attendance Summary"
      className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden"
    >
      {/* Top Header Strip */}
      <div className="p-4 sm:p-5 border-b border-[#E6E1DA] bg-[#FAF8F5] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Calendar className="w-4 h-4 text-[#9E1B34] shrink-0" />
            <h2 className="text-sm sm:text-base font-serif font-bold text-[#141413]">
              Current Semester Attendance Summary &amp; Real-Time Progress
            </h2>
          </div>
          <div className="mt-1 flex items-center gap-2 flex-wrap text-xs text-[#635E56]">
            <span>{studentSummary.semesterLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">AY {studentSummary.academicYear}</span>
            <span aria-hidden="true">·</span>
            <span>University of Delhi 75% Statutory Minimum</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px] text-[#141413]">
              Synced {studentSummary.lastUpdatedIso}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {resolvedMode === 'staff' && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-[#E6E1DA]">
              <button
                type="button"
                onClick={() => setViewMode('department_cohorts')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'department_cohorts'
                    ? 'bg-[#141413] text-white'
                    : 'text-[#635E56] hover:text-[#141413]'
                }`}
              >
                Department Cohorts
              </button>
              <button
                type="button"
                onClick={() => setViewMode('student_courses')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'student_courses'
                    ? 'bg-[#141413] text-white'
                    : 'text-[#635E56] hover:text-[#141413]'
                }`}
              >
                Course Simulation
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsAutoStreaming((prev) => !prev)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              isAutoStreaming
                ? 'bg-[#9E1B34] text-white border-[#9E1B34]'
                : 'bg-white hover:bg-[#F3EFEA] text-[#141413] border-[#E6E1DA]'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{isAutoStreaming ? 'Stop Live Stream' : 'Live Roll-Call Stream'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveWorkspace('students')}
            className="px-3 py-1.5 rounded-lg bg-[#181114] hover:bg-[#2E1D23] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>Open Attendance Register</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#E5B869]" />
          </button>
        </div>
      </div>

      {/* Primary Real-Time Semester Progress Bar & Telemetry Hero */}
      <div className="p-4 sm:p-5 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Left 7 Cols: Overall Real-Time Progress Bar with 75% DU Norm Marker */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[#635E56]">
                  {viewMode === 'department_cohorts'
                    ? 'Overall Campus Semester Attendance Rate'
                    : `Cumulative Semester Attendance (${studentSummary.studentName})`}
                </div>
                <div className="mt-1 flex items-baseline gap-3 flex-wrap">
                  <span
                    className={`text-3xl font-bold font-mono tabular-nums tracking-tight ${getTextColorClass(
                      activeStatus
                    )}`}
                  >
                    {activeOverallPct.toFixed(1)}%
                  </span>
                  <span
                    className={`text-xs font-semibold flex items-center gap-1 ${getTextColorClass(
                      activeStatus
                    )}`}
                  >
                    {activeStatus === 'shortage' ? (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{getStatusLabel(activeStatus)}</span>
                  </span>
                </div>
              </div>

              <div className="text-xs font-mono tabular-nums text-[#635E56]">
                {viewMode === 'department_cohorts' ? (
                  <span>
                    {staffSummary.totalSessionsConducted} Lectures ·{' '}
                    {staffSummary.eligibleStudentsCount} Eligible /{' '}
                    {staffSummary.shortageStudentsCount} &lt;75%
                  </span>
                ) : (
                  <span>
                    <strong className="text-[#141413]">
                      {studentSummary.totalEffectiveAttended}
                    </strong>{' '}
                    / {studentSummary.totalConducted} Sessions Attended
                    {studentSummary.totalMedicalApproved > 0 && includeMedicalCredit
                      ? ` (incl. ${studentSummary.totalMedicalApproved} Medical)`
                      : ''}
                  </span>
                )}
              </div>
            </div>

            {/* Progress Bar Container with 75% Threshold Marker */}
            <div className="space-y-1.5">
              <div
                className="relative h-4 w-full rounded-lg bg-[#F3EFEA] border border-[#E6E1DA] overflow-hidden"
                role="progressbar"
                aria-valuenow={activeOverallPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Current Semester Attendance Progress"
              >
                {/* Animated Progress Fill */}
                <div
                  className={`h-full transition-all duration-300 ease-out ${getBarColorClass(
                    activeStatus
                  )}`}
                  style={{ width: `${Math.min(100, Math.max(0, activeOverallPct))}%` }}
                />

                {/* 75% Mandatory DU Threshold Marker Line */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#141413] z-10"
                  style={{ left: '75%' }}
                  title="75% Mandatory University of Delhi Examination Eligibility Threshold"
                />
              </div>

              {/* Scale Ticks */}
              <div className="relative flex items-center justify-between text-[11px] font-mono tabular-nums text-[#635E56]">
                <span>0%</span>
                <span>50%</span>
                <span className="font-bold text-[#141413]">75% DU Minimum Norm</span>
                <span>100%</span>
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Real-Time Threshold Guidance & Interactive Simulation Controls */}
          <div className="lg:col-span-5 bg-[#FAF8F5] rounded-xl p-4 border border-[#E6E1DA] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#141413] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#9E1B34]" />
                <span>Real-Time Attendance Simulator</span>
              </span>
              <button
                type="button"
                onClick={() => resetSimulatedAttendanceEvents(studentSummary.studentId)}
                className="text-[11px] font-semibold text-[#635E56] hover:text-[#141413] flex items-center gap-1 cursor-pointer"
                title="Reset simulated lecture events to baseline"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Baseline</span>
              </button>
            </div>

            {/* Dynamic Eligibility Guidance Message */}
            <div className="text-xs text-[#141413] leading-relaxed">
              {studentSummary.overallPercentage >= 75 ? (
                <span>
                  On track for Semester Examinations. You have a safety buffer of{' '}
                  <strong className="font-mono tabular-nums text-emerald-700">
                    {studentSummary.totalClassesCanMiss} lecture(s)
                  </strong>{' '}
                  while maintaining the 75.0% statutory requirement.
                </span>
              ) : (
                <span>
                  Shortage Alert: Attend the next{' '}
                  <strong className="font-mono tabular-nums text-rose-700">
                    {studentSummary.totalClassesNeededFor75} consecutive lecture(s)
                  </strong>{' '}
                  to restore your cumulative semester attendance to 75.0%.
                </span>
              )}
            </div>

            {/* Interactive Lecture Check-In Controls */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
              <select
                value={selectedSimCourseCode}
                onChange={(e) => setSelectedSimCourseCode(e.target.value)}
                aria-label="Select Course to Simulate Lecture Check-In"
                className="flex-1 h-9 px-2.5 rounded-lg border border-[#E6E1DA] bg-white text-xs font-semibold text-[#141413]"
              >
                {studentSummary.courses.map((c) => (
                  <option key={c.courseCode} value={c.courseCode}>
                    {c.courseCode} — {c.courseName.slice(0, 26)} ({c.attendancePercentage}%)
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    simulateLiveLectureAttendanceEvent({
                      studentId: studentSummary.studentId,
                      courseCode: selectedSimCourseCode,
                      outcome: 'present',
                    })
                  }
                  className="h-9 px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Simulate Attending Next Lecture (+1 Present)"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Attend</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    simulateLiveLectureAttendanceEvent({
                      studentId: studentSummary.studentId,
                      courseCode: selectedSimCourseCode,
                      outcome: 'absent',
                    })
                  }
                  className="h-9 px-2.5 rounded-lg bg-white hover:bg-rose-50 border border-[#E6E1DA] text-rose-700 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Simulate Missing Next Lecture (+1 Absent)"
                >
                  <Minus className="w-3.5 h-3.5" />
                  <span>Miss</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Course-Wise or Department-Wise Breakdown Progress Bars */}
        {viewMode === 'department_cohorts' ? (
          <div className="space-y-3 pt-2 border-t border-[#E6E1DA]">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs font-bold text-[#141413]">
                Departmental Cohort Semester Attendance Breakdown
              </h3>
              <span className="text-xs text-[#635E56] font-mono tabular-nums">
                {staffSummary.departments.length} Academic Schools · Target ≥ 75.0%
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {staffSummary.departments.map((dept) => (
                <div
                  key={dept.department}
                  className="p-3.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5]/60 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#141413]">{dept.department}</div>
                      <div className="text-[11px] text-[#635E56]">
                        {dept.semester} · {dept.totalStudents} Students · {dept.conductedLectures}{' '}
                        Lectures
                      </div>
                    </div>
                    <div
                      className={`text-sm font-bold font-mono tabular-nums ${getTextColorClass(
                        dept.status
                      )}`}
                    >
                      {dept.averageAttendancePct.toFixed(1)}%
                    </div>
                  </div>

                  <div className="relative h-2.5 w-full rounded bg-[#E6E1DA] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${getBarColorClass(
                        dept.status
                      )}`}
                      style={{ width: `${Math.min(100, Math.max(0, dept.averageAttendancePct))}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-[#141413]"
                      style={{ left: '75%' }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#635E56] font-mono tabular-nums">
                    <span>{dept.studentsAbove75} Eligible (≥75%)</span>
                    <span className={dept.studentsBelow75 > 0 ? 'text-rose-700 font-semibold' : ''}>
                      {dept.studentsBelow75} Shortage (&lt;75%)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3 pt-2 border-t border-[#E6E1DA]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] w-fit">
                {(
                  [
                    { id: 'all', label: `All Courses (${studentSummary.courses.length})` },
                    {
                      id: 'core',
                      label: `Core Papers (${
                        studentSummary.courses.filter((c) => c.category === 'Core').length
                      })`,
                    },
                    {
                      id: 'shortage',
                      label: `Below 75% (${
                        studentSummary.courses.filter((c) => c.attendancePercentage < 75).length
                      })`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCourseFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      courseFilter === tab.id
                        ? 'bg-white text-[#141413] shadow-2xs border border-[#E6E1DA]'
                        : 'text-[#635E56] hover:text-[#141413]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs text-[#635E56] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeMedicalCredit}
                  onChange={(e) => setIncludeMedicalCredit(e.target.checked)}
                  className="rounded border-[#E6E1DA] text-[#9E1B34]"
                />
                <span>Include Approved Medical / Duty Leave Credits</span>
              </label>
            </div>

            {filteredCourses.length === 0 ? (
              <div className="p-6 text-center rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs text-[#635E56]">
                No enrolled semester courses match the selected filter. All papers currently meet
                the 75% University of Delhi threshold.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredCourses.map((course) => (
                  <div
                    key={course.courseCode}
                    className="p-3.5 rounded-lg border border-[#E6E1DA] hover:bg-[#FAF8F5]/60 transition-colors space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="font-mono font-bold text-[#9E1B34]">
                            {course.courseCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-[#141413] truncate">
                            {course.courseName}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#635E56] mt-0.5">
                          {course.instructor} · {course.category}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`text-sm font-bold font-mono tabular-nums ${getTextColorClass(
                            course.status
                          )}`}
                        >
                          {course.attendancePercentage.toFixed(1)}%
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[#635E56]">
                          {course.effectiveAttendedSessions}/{course.conductedSessions} sessions
                        </div>
                      </div>
                    </div>

                    {/* Course Progress Bar */}
                    <div className="relative h-2.5 w-full rounded bg-[#F3EFEA] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${getBarColorClass(
                          course.status
                        )}`}
                        style={{
                          width: `${Math.min(100, Math.max(0, course.attendancePercentage))}%`,
                        }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-[#141413]"
                        style={{ left: '75%' }}
                      />
                    </div>

                    {/* Course Footer Metadata & Quick Simulate Buttons */}
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#635E56] font-mono tabular-nums">
                        {course.attendancePercentage >= 75
                          ? `Buffer: ${course.classesCanMiss} lecture(s)`
                          : `Need +${course.classesNeededFor75} consecutive lecture(s)`}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            simulateLiveLectureAttendanceEvent({
                              studentId: studentSummary.studentId,
                              courseCode: course.courseCode,
                              outcome: 'present',
                            })
                          }
                          className="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold cursor-pointer"
                          title={`Log +1 Present for ${course.courseCode}`}
                        >
                          +1 Present
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            simulateLiveLectureAttendanceEvent({
                              studentId: studentSummary.studentId,
                              courseCode: course.courseCode,
                              outcome: 'absent',
                            })
                          }
                          className="px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-semibold cursor-pointer"
                          title={`Log +1 Absent for ${course.courseCode}`}
                        >
                          +1 Absent
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
