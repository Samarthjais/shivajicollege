/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { useERP } from '../../context/ERPContext';
import {
  calculateVerifiedStudentAttendance,
  calculateVerifiedTranscriptMetrics,
} from '../../services/studentPortalGovernance';
import { SemesterAttendanceSummaryWidget } from '../desk/SemesterAttendanceSummaryWidget';
import {
  Shield,
  GraduationCap,
  Calendar,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  Megaphone,
  Award,
  Sparkles,
} from 'lucide-react';

export const ParentPortalView: React.FC = () => {
  const {
    currentStudent,
    activeStaffProfile,
    attendanceRecords,
    examGrades,
    feeInvoices,
    principalCirculars,
    setActiveWorkspace,
    navigateToModuleSubTab,
    setIsAIAssistantOpen,
  } = useERP();

  const verifiedAttendance = useMemo(() => {
    if (!currentStudent) return null;
    return calculateVerifiedStudentAttendance(currentStudent.student_id, attendanceRecords);
  }, [currentStudent, attendanceRecords]);

  const publishedGrades = useMemo(() => {
    if (!currentStudent) return [];
    return examGrades.filter(
      (g) =>
        (g.student_id === currentStudent.student_id ||
          g.student_id === currentStudent.id ||
          g.student_name === currentStudent.name) &&
        g.is_published !== false &&
        g.publication_status !== 'Draft'
    );
  }, [examGrades, currentStudent]);

  const transcriptMetrics = useMemo(() => {
    if (!currentStudent) return null;
    return calculateVerifiedTranscriptMetrics(currentStudent.student_id, publishedGrades);
  }, [currentStudent, publishedGrades]);

  if (!currentStudent) {
    return (
      <div className="p-6 text-center text-sm text-[#635E56]">
        No linked ward record found.
      </div>
    );
  }

  const rawAttendanceRate =
    verifiedAttendance && verifiedAttendance.totalSessions > 0
      ? verifiedAttendance.overallPercentage
      : (currentStudent.attendance_rate ?? 95);
  const attendanceRate = Number.isFinite(Number(rawAttendanceRate)) ? Number(rawAttendanceRate) : 95;
  const isShortage = attendanceRate < 75;
  const unpaidInvoices = (feeInvoices || []).filter(
    (inv) =>
      (inv.student_id === currentStudent.student_id ||
        inv.student_id === currentStudent.id ||
        inv.student_name === currentStudent.name) &&
      inv.status !== 'Paid' &&
      inv.status !== 'Verified / Paid' &&
      inv.status !== 'Refunded' &&
      inv.status !== 'Cancelled' &&
      Number(inv.outstanding_amount || 0) > 0
  );
  const rawDisplayGpa =
    transcriptMetrics && transcriptMetrics.publishedGrades.length > 0
      ? transcriptMetrics.cgpa
      : currentStudent.gpa;
  const displayGpa = Number.isFinite(Number(rawDisplayGpa)) ? Number(rawDisplayGpa) : 0;
  const gpaScaleMax = displayGpa > 4.0 ? '10.00' : '4.00';
  const safeOutstandingFees = Number.isFinite(Number(currentStudent.outstanding_fees))
    ? Number(currentStudent.outstanding_fees)
    : 0;

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Parent Banner */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-[#9E1B34] font-semibold">
              Verified Parent &amp; Guardian Read-Only Portal
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E6E1DA] font-bold">
              Ward ID: {currentStudent.student_id}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#141413] mt-1">
            Ward Academic &amp; Attendance Progress: {currentStudent.name}
          </h1>
          <p className="text-xs text-[#635E56] mt-0.5">
            Guardian: <span className="font-bold text-[#141413]">{activeStaffProfile.name}</span> · Program:{' '}
            {currentStudent.course || currentStudent.program} ({currentStudent.semester}) · Faculty Advisor: {currentStudent.advisor}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setIsAIAssistantOpen(true)}
            className="px-3.5 py-2 rounded-lg bg-[#181114] hover:bg-[#2E1D23] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E5B869]" />
            <span>Ask AI About DU Rules</span>
          </button>
          <button
            onClick={() => {
              if (navigateToModuleSubTab) {
                navigateToModuleSubTab('fees', 'payment');
              } else {
                setActiveWorkspace('fees');
              }
            }}
            className="px-4 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Pay Ward Fee Online</span>
          </button>
        </div>
      </div>

      {/* 4 Ward KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56] uppercase">Ward Attendance Rate</div>
          <div
            className={`text-2xl font-bold font-mono mt-1 ${
              isShortage ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {attendanceRate.toFixed(1)}%
          </div>
          <div className="text-[11px] text-[#635E56] mt-0.5">
            {isShortage ? 'Below DU 75% Mandatory Threshold' : 'Eligible for University Exams (≥75%)'}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56] uppercase">Cumulative GPA / CGPA</div>
          <div className="text-2xl font-bold font-mono text-[#141413] mt-1">
            {displayGpa.toFixed(2)} / {gpaScaleMax}
          </div>
          <div className="text-[11px] text-[#635E56] mt-0.5">{currentStudent.standing}</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56] uppercase">Published Course Grades</div>
          <div className="text-2xl font-bold font-mono text-[#141413] mt-1">{publishedGrades.length}</div>
          <div className="text-[11px] text-[#635E56] mt-0.5">Moderated by Exam Controller</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56] uppercase">Outstanding Fee Balance</div>
          <div
            className={`text-2xl font-bold font-mono mt-1 ${
              unpaidInvoices.length > 0 ? 'text-[#9E1B34]' : 'text-emerald-700'
            }`}
          >
            ₹{safeOutstandingFees.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-[#635E56] mt-0.5">
            {unpaidInvoices.length > 0 ? `${unpaidInvoices.length} Pending Statement(s)` : 'All Semester Dues Cleared'}
          </div>
        </div>
      </div>

      {/* Ward Real-Time Semester Attendance Summary Widget */}
      <SemesterAttendanceSummaryWidget mode="student" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ward Published Exam Results */}
        <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
          <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#9E1B34]" />
              <h2 className="text-sm font-bold text-[#141413]">Published Examination Grade Sheet</h2>
            </div>
            <span className="text-[11px] font-mono text-[#635E56]">Read-Only Transcript</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E6E1DA] bg-[#FAF8F5] text-[11px] font-semibold text-[#635E56] uppercase">
                  <th className="py-3 px-4">Course</th>
                  <th className="py-3 px-4 text-right">Marks</th>
                  <th className="py-3 px-4 text-right">Grade</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1DA]">
                {publishedGrades.map((g) => (
                  <tr key={g.id}>
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-[#9E1B34]">{g.course_code}</div>
                      <div className="text-[11px] text-[#141413] font-medium">{g.course_name}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold">{g.total_marks}/100</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#141413]">
                      {g.letter_grade} ({g.grade_point})
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{g.status}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Ward Recent Attendance Log & Circulars */}
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
            <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#9E1B34]" />
                <h2 className="text-sm font-bold text-[#141413]">Recent Lecture Roll-Call Log</h2>
              </div>
              <span className="text-[11px] font-mono text-[#635E56]">
                {attendanceRecords.length} Recorded Sessions
              </span>
            </div>
            <div className="divide-y divide-[#E6E1DA] max-h-60 overflow-y-auto">
              {attendanceRecords.slice(0, 8).map((rec) => (
                <div key={rec.id} className="p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#141413]">{rec.course_name}</div>
                    <div className="text-[11px] font-mono text-[#635E56]">
                      {rec.date} · Marked by {rec.marked_by || 'Faculty'}
                    </div>
                  </div>
                  <span
                    className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] ${
                      rec.status === 'Present'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}
                  >
                    {rec.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E6E1DA] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#9E1B34]" />
              <h2 className="text-sm font-bold text-[#141413]">Official Principal Circulars for Parents</h2>
            </div>
            <div className="space-y-2">
              {principalCirculars.slice(0, 3).map((cir) => (
                <div key={cir.id} className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold text-[#9E1B34]">{cir.reference_no}</span>
                    <span className="font-mono text-[10px] text-[#635E56]">{cir.published_date}</span>
                  </div>
                  <div className="font-bold text-[#141413] mt-0.5">{cir.title}</div>
                  <p className="text-[11px] text-[#635E56] mt-1 line-clamp-2">{cir.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
