/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { useERP } from '../../context/ERPContext';
import { formatCurrency, calculateCourseOccupancy } from '../../utils/erpCalculations';
import { DeadlineCategory, ERPWorkspace } from '../../types/erp';
import {
  calculateVerifiedStudentAttendance,
  calculateVerifiedTranscriptMetrics,
} from '../../services/studentPortalGovernance';
import { SemesterAttendanceSummaryWidget } from './SemesterAttendanceSummaryWidget';
import {
  GraduationCap,
  Users,
  BookOpen,
  Receipt,
  Microscope,
  DollarSign,
  TrendingUp,
  Clock,
  Plus,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Calendar,
  IdCard,
  Landmark,
  Award,
  Megaphone,
  AlertTriangle,
  ShieldCheck,
  Briefcase,
  Building2,
  Send,
  Trash2,
  ArrowUpRight,
  CreditCard,
  Search,
  FileCheck2,
  X,
} from 'lucide-react';

export const DashboardView: React.FC = () => {
  const {
    university,
    kpis,
    students,
    courses,
    applicants,
    feeInvoices,
    ledgerEntries,
    paymentReceipts,
    adminOfficers,
    academicDeadlines,
    principalCirculars,
    acknowledgePrincipalCircular,
    examGrades,
    attendanceRecords,
    staffWorkTasks,
    createStaffWorkTask,
    updateStaffWorkTask,
    deleteStaffWorkTask,
    canModifyStaffWork,
    createAcademicDeadline,
    deleteAcademicDeadline,
    broadcastCircular,
    currentRole,
    currentStudent,
    activeStaffProfile,
    canEditOverall,
    canEditAccounts,
    canGrade,
    setActiveWorkspace,
    setActiveDocType,
    setActiveDocId,
    setPrintPreviewDoc,
    enrollStudentInCourse,
    admitApplicantToStudent,
    studentAssignments,
    submitStudentAssignment,
    updateStudentProfile,
    changeOwnStudentPassword,
    studentLoginAccounts,
    logout,
  } = useERP();

  // Student Self-Profile Contact Edit Modal State (Permitted fields only)
  const [showSelfEditModal, setShowSelfEditModal] = useState(false);
  const [selfPhone, setSelfPhone] = useState('');
  const [selfAddress, setSelfAddress] = useState('');
  const [selfBio, setSelfBio] = useState('');
  const [selfGuardianPhone, setSelfGuardianPhone] = useState('');

  // Student Self-Service Password Change Modal State
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState('');
  const [passwordChangeError, setPasswordChangeError] = useState('');
  const [passwordChangeSuccess, setPasswordChangeSuccess] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Interactive filter state for University of Delhi Academic Calendar & Exam Schedule
  const [calendarFilter, setCalendarFilter] = useState<'all' | DeadlineCategory>('all');
  const [calendarSearch, setCalendarSearch] = useState('');

  // Toggle between Placement Analytics & NAAC 7-Criteria Quality Scorecard
  const [excellenceTab, setExcellenceTab] = useState<'placements' | 'naac'>('placements');

  // Staff Work Task Editing & Admin Assignment State
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskNotes, setEditingTaskNotes] = useState<string>('');
  const [editingTaskStatus, setEditingTaskStatus] = useState<'Pending' | 'In Progress' | 'Completed'>('In Progress');
  const [showAssignTaskForm, setShowAssignTaskForm] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskStaffId, setNewTaskStaffId] = useState('FAC-1001');
  const [newTaskDueDate, setNewTaskDueDate] = useState('2026-11-10');

  const STAFF_ASSIGNEE_OPTIONS = [
    { staffId: 'FAC-1001', name: 'Dr. Robert Vance', role: 'faculty' as const, dept: 'School of Computing', category: 'Grading & Evaluation' as const },
    { staffId: 'FAC-1002', name: 'Dr. Sarah Chen', role: 'faculty' as const, dept: 'School of Engineering', category: 'Grading & Evaluation' as const },
    { staffId: 'FAC-1003', name: 'Dr. Vikram Patel', role: 'faculty' as const, dept: 'School of Engineering', category: 'Attendance Audit' as const },
    { staffId: 'BUR-DU-05', name: 'Shri R.K. Malhotra', role: 'accounts' as const, dept: 'Bursar & Finance Section', category: 'Fee Reconciliation' as const },
    { staffId: 'BUR-DU-06', name: 'Smt. Meera Iyer', role: 'accounts' as const, dept: 'Bursar & Finance Section', category: 'Institutional Governance' as const },
  ];

  const handleAssignNewTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const assignee = STAFF_ASSIGNEE_OPTIONS.find((a) => a.staffId === newTaskStaffId) || STAFF_ASSIGNEE_OPTIONS[0];
    createStaffWorkTask({
      task_code: `WORK-${assignee.staffId.replace(/[^A-Z0-9]/g, '')}-${Math.floor(10 + Math.random() * 89)}`,
      title: newTaskTitle.trim(),
      description: newTaskDesc.trim() || `Assigned institutional work for ${assignee.name} (${assignee.staffId}).`,
      category: assignee.category,
      department: assignee.dept,
      owner_id: assignee.staffId,
      assigned_staff_id: assignee.staffId,
      assigned_staff_name: assignee.name,
      status: 'Pending',
      priority: 'high',
      due_date: newTaskDueDate,
      notes: 'Assigned by Principal Administrator.',
    });
    setNewTaskTitle('');
    setNewTaskDesc('');
    setShowAssignTaskForm(false);
  };

  // Principal Broadcast Circular & Custom Deadline Creator Modal State
  const [showCreatorModal, setShowCreatorModal] = useState(false);
  const [creatorMode, setCreatorMode] = useState<'deadline' | 'circular'>('deadline');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formDueDate, setFormDueDate] = useState('2026-11-08');
  const [formCategory, setFormCategory] = useState<DeadlineCategory>('exam');
  const [formPriority, setFormPriority] = useState<'critical' | 'high' | 'normal'>('critical');
  const [formDepartment, setFormDepartment] = useState('All Departments');
  const [formVenue, setFormVenue] = useState('Main Examination Block, Shivaji College');

  const highDemandCourses = (courses || []).filter(
    (c) => Number(c.enrolled_count || 0) / Math.max(1, Number(c.max_capacity || 1)) >= 0.8
  );

  const pendingApplicants = (applicants || []).filter(
    (a) => a.status === 'Applied' || a.status === 'Under Review' || a.status === 'Accepted'
  );

  // Live Overdue / Pending Fee Invoices & <75% Attendance Shortage Auto-Alerts
  const overdueOrPendingInvoices = useMemo(() => {
    return (feeInvoices || []).filter((inv) => {
      if (inv.status === 'Paid' || inv.status === 'Cancelled' || Number(inv.outstanding_amount || 0) <= 0) return false;
      if (currentRole === 'student') {
        return (
          inv.student_id === currentStudent?.id ||
          inv.student_id === currentStudent?.student_id ||
          inv.student_name === currentStudent?.name
        );
      }
      return true;
    });
  }, [feeInvoices, currentRole, currentStudent]);

  const attendanceShortageStudents = useMemo(() => {
    return (students || []).filter((s) => (s.attendance_rate ?? 95) < 75);
  }, [students]);

  const filteredDeadlines = useMemo(() => {
    return (academicDeadlines || [])
      .filter((dl) => {
        if (!dl || typeof dl !== 'object') return false;
        if (currentRole === 'accounts' && dl.category !== 'fee' && dl.category !== 'circular') {
          return false;
        }
        if (calendarFilter !== 'all' && dl.category !== calendarFilter) return false;
        if ((calendarSearch || '').trim()) {
          const q = calendarSearch.trim().toLowerCase();
          return (
            String(dl.title ?? '').toLowerCase().includes(q) ||
            String(dl.description ?? '').toLowerCase().includes(q) ||
            String(dl.reference_code ?? '').toLowerCase().includes(q) ||
            String(dl.department ?? '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => String(a.due_date ?? '').localeCompare(String(b.due_date ?? '')));
  }, [academicDeadlines, calendarFilter, calendarSearch, currentRole]);

  const computeDaysDiff = (dateStr: string) => {
    const refNow = new Date('2026-10-26T00:00:00');
    const target = new Date(dateStr + 'T00:00:00');
    if (isNaN(target.getTime())) return 5;
    return Math.round((target.getTime() - refNow.getTime()) / 86400000);
  };

  const handleCreateDeadlineOrCircular = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;

    if (creatorMode === 'circular') {
      broadcastCircular({
        title: formTitle.trim(),
        message:
          formDescription.trim() ||
          `Official circular issued by the Office of the Principal, Shivaji College (University of Delhi).`,
        due_date: formDueDate,
        priority: formPriority,
        department: formDepartment,
        target_roles: ['principal', 'accounts', 'faculty', 'student'],
        action_workspace: 'desk',
      });
    } else {
      const workspaceMap: Record<DeadlineCategory, ERPWorkspace> = {
        exam: 'academics',
        academic: 'academics',
        fee: 'fees',
        circular: 'desk',
        holiday: 'desk',
      };

      createAcademicDeadline({
        reference_code: `DU/${formCategory.toUpperCase()}/2026/${Math.floor(100 + Math.random() * 899)}`,
        title: formTitle.trim(),
        description:
          formDescription.trim() ||
          `Scheduled ${formCategory} event for ${formDepartment} at Shivaji College.`,
        due_date: formDueDate,
        category: formCategory,
        department: formDepartment,
        priority: formPriority,
        target_roles: ['principal', 'accounts', 'faculty', 'student'],
        venue_or_portal: formVenue,
        issued_by: currentRole === 'principal' ? 'Office of the Principal, Shivaji College' : 'Controller of Examinations',
        action_workspace: workspaceMap[formCategory],
        action_label:
          formCategory === 'fee'
            ? 'Pay / View Fees'
            : formCategory === 'exam' || formCategory === 'academic'
            ? 'Open Academics'
            : 'View Notice',
      });
    }

    setFormTitle('');
    setFormDescription('');
    setShowCreatorModal(false);
  };

  const placementStatsByDept = [
    {
      dept: 'School of Computing (B.S. CS & M.S. Data Science)',
      placedPct: 97.4,
      medianLPA: '₹12.8 LPA',
      highestLPA: '₹24.5 LPA',
      topRecruiters: 'Google India, DE Shaw, Microsoft, Atlassian',
    },
    {
      dept: 'School of Engineering (ECE & Embedded Systems)',
      placedPct: 94.0,
      medianLPA: '₹9.6 LPA',
      highestLPA: '₹19.2 LPA',
      topRecruiters: 'Texas Instruments, Qualcomm, Samsung R&D',
    },
    {
      dept: 'School of Management & Commerce',
      placedPct: 95.8,
      medianLPA: '₹10.4 LPA',
      highestLPA: '₹21.0 LPA',
      topRecruiters: 'McKinsey, Deloitte USI, Ernst & Young, Bain Capability',
    },
    {
      dept: 'School of Life Sciences & Biotechnology',
      placedPct: 91.2,
      medianLPA: '₹7.8 LPA',
      highestLPA: '₹14.5 LPA',
      topRecruiters: 'Biocon, Dr. Reddy’s, Serum Institute, Syngene',
    },
  ];

  const naacCriteriaScores = [
    { code: 'Criterion I', name: 'Curricular Aspects & NEP-UGCF Alignment', score: '3.68 / 4.00', weight: 92 },
    { code: 'Criterion II', name: 'Teaching-Learning & Digital Evaluation (ERP)', score: '3.55 / 4.00', weight: 89 },
    { code: 'Criterion III', name: 'Research, Innovations & Star College Labs', score: '3.44 / 4.00', weight: 86 },
    { code: 'Criterion IV', name: 'Infrastructure & High-Performance Computing', score: '3.60 / 4.00', weight: 90 },
  ];

  // Student-scoped records (strictly isolated to currentStudent & published/verified sources of truth)
  const myStudentGrades = useMemo(() => {
    if (!currentStudent) return [];
    return examGrades.filter(
      (g) =>
        (g.student_id === currentStudent.id || g.student_id === currentStudent.student_id) &&
        g.is_published !== false &&
        g.publication_status !== 'Draft'
    );
  }, [examGrades, currentStudent]);

  const myTranscriptMetrics = useMemo(() => {
    if (!currentStudent) {
      return { publishedGrades: [], draftGradesCount: 0, cgpa: 0, sgpa: 0, totalPublishedCredits: 0, earnedPublishedCredits: 0 };
    }
    return calculateVerifiedTranscriptMetrics(currentStudent.student_id, myStudentGrades, currentStudent.semester);
  }, [currentStudent, myStudentGrades]);

  const myStudentInvoices = useMemo(() => {
    if (!currentStudent) return [];
    return feeInvoices.filter(
      (inv) =>
        inv.student_id === currentStudent.id ||
        inv.student_id === currentStudent.student_id ||
        inv.student_name === currentStudent.name
    );
  }, [feeInvoices, currentStudent]);

  const myStudentAttendance = useMemo(() => {
    if (!currentStudent) return [];
    return attendanceRecords.filter(
      (r) => r.student_id === currentStudent.id || r.student_id === currentStudent.student_id
    );
  }, [attendanceRecords, currentStudent]);

  const myVerifiedAttendanceSummary = useMemo(() => {
    if (!currentStudent) {
      return { overallPercentage: 100, totalSessions: 0, attendedSessions: 0, subjectBreakdown: [] };
    }
    return calculateVerifiedStudentAttendance(currentStudent.student_id, myStudentAttendance);
  }, [currentStudent, myStudentAttendance]);

  const myPendingDuesTotal = useMemo(() => {
    return myStudentInvoices
      .filter((i) => i.status !== 'Paid' && i.status !== 'Verified / Paid' && i.status !== 'Cancelled')
      .reduce((acc, i) => acc + (Number.isFinite(Number(i.outstanding_amount)) ? Number(i.outstanding_amount) : 0), 0);
  }, [myStudentInvoices]);

  // STRICT STUDENT SELF-SERVICE PORTAL DESK (Hides all staff/institutional functions & other students' data)
  if (currentRole === 'student' && !currentStudent) {
    return (
      <div className="p-6 max-w-2xl mx-auto mt-12 bg-white rounded-xl border border-[#E6E1DA] shadow-xs space-y-4 text-center">
        <div className="text-[11px] font-mono uppercase tracking-widest text-[#9E1B34] font-semibold">
          Shivaji College · Official Student Portal
        </div>
        <h2 className="text-xl font-serif font-bold text-[#141413]">
          Official Student Credentials Required
        </h2>
        <p className="text-xs text-[#635E56] max-w-md mx-auto">
          Demo student accounts have been removed. Please sign in using your officially provisioned University Student ID, Email &amp; Password, or Firebase Authentication.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={logout}
            className="px-5 py-2.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white font-bold text-xs cursor-pointer transition-colors"
          >
            Return to Student Login Gateway
          </button>
        </div>
      </div>
    );
  }

  if (currentRole === 'student' && currentStudent) {
    const readerKey = currentStudent.student_id;
    const studentCirculars = (principalCirculars || []).filter(
      (c) => c.target_audience === 'All Campus' || c.target_audience === 'Students Only'
    );
    const rawVerifiedPct =
      myVerifiedAttendanceSummary.totalSessions > 0
        ? myVerifiedAttendanceSummary.overallPercentage
        : currentStudent.attendance_rate ?? 95;
    const verifiedAttendancePct = Number.isFinite(Number(rawVerifiedPct)) ? Number(rawVerifiedPct) : 95;
    const rawCgpa =
      myTranscriptMetrics.publishedGrades.length > 0
        ? myTranscriptMetrics.cgpa
        : currentStudent.gpa;
    const officialCgpa = Number.isFinite(Number(rawCgpa)) ? Number(rawCgpa) : 0;
    const rawSgpa =
      myTranscriptMetrics.publishedGrades.length > 0
        ? myTranscriptMetrics.sgpa
        : currentStudent.gpa;
    const officialSgpa = Number.isFinite(Number(rawSgpa)) ? Number(rawSgpa) : 0;
    const defaultAvatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(
      currentStudent.name || 'Student'
    )}&background=9E1B34&color=ffffff&size=256`;

    return (
      <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
        {/* Student Self-Service Hero Card (Single Source of Truth from Bulk-Uploaded Record) */}
        <div className="bg-[#181114] text-white rounded-xl p-6 border border-[#2E1D23] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="relative shrink-0">
              <img
                src={currentStudent.photo_url || defaultAvatarUrl}
                alt={currentStudent.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = defaultAvatarUrl;
                }}
                className="w-16 h-16 rounded-full object-cover border-2 border-[#E5B869]"
              />
              <span
                className={`absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${
                  currentStudent.photo_approval_status === 'Pending Approval'
                    ? 'bg-amber-950 text-amber-300 border-amber-600'
                    : currentStudent.photo_approval_status === 'Rejected'
                    ? 'bg-rose-950 text-rose-300 border-rose-600'
                    : 'bg-emerald-950 text-emerald-300 border-emerald-600'
                }`}
              >
                {currentStudent.photo_approval_status === 'Pending Approval'
                  ? 'PHOTO PENDING'
                  : currentStudent.photo_approval_status === 'Rejected'
                  ? 'PHOTO REJECTED'
                  : 'ID VERIFIED'}
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono text-[#E5B869]">
                  SHIVAJI COLLEGE · AUTHORITATIVE STUDENT PORTAL
                </span>
                <span className="px-2 py-0.5 rounded bg-[#2A1C21] border border-[#3E2830] text-[10px] font-mono text-[#E5B869]">
                  Single Source of Truth · Immutable ID
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">
                Welcome, {currentStudent.name}
              </h1>
              <div className="text-xs text-[#D6CFC7] flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-mono text-white font-semibold">ID: {currentStudent.student_id}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#E5B869]">Roll: {currentStudent.roll_number || '26/CSC/0003'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">Reg: {currentStudent.registration_number || 'DU-SHV-2026-0003'}</span>
                <span aria-hidden="true">·</span>
                <span className="text-white font-medium">{currentStudent.course || currentStudent.program}</span>
                <span aria-hidden="true">·</span>
                <span>{currentStudent.department}</span>
                <span aria-hidden="true">·</span>
                <span>{currentStudent.semester} ({currentStudent.section || 'Section A'})</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">AY {currentStudent.academic_year || '2026-2027'}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setActiveWorkspace('students')}
              className="px-3.5 py-2 rounded-lg bg-[#24191D] hover:bg-[#322228] text-white border border-[#3A272E] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <IdCard className="w-3.5 h-3.5 text-[#E5B869]" />
              <span>My 360° ID &amp; Photo</span>
            </button>
            <button
              onClick={() => setActiveWorkspace('academics')}
              className="px-3.5 py-2 rounded-lg bg-[#24191D] hover:bg-[#322228] text-white border border-[#3A272E] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Award className="w-3.5 h-3.5 text-[#E5B869]" />
              <span>Published Results &amp; Transcript</span>
            </button>
            <button
              onClick={() => setActiveWorkspace('fees')}
              className="px-4 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Fee Status &amp; Payment</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCurrentPasswordInput('');
                setNewPasswordInput('');
                setConfirmNewPasswordInput('');
                setPasswordChangeError('');
                setPasswordChangeSuccess('');
                setShowChangePasswordModal(true);
              }}
              className="px-3.5 py-2 rounded-lg bg-[#24191D] hover:bg-[#322228] text-white border border-[#3A272E] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Change Password</span>
            </button>
          </div>
        </div>

        {/* Pending Profile Photo Approval Banner if Student Uploaded a New Photo */}
        {currentStudent.photo_approval_status === 'Pending Approval' && currentStudent.pending_photo_url && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
            <div className="flex items-center gap-3">
              <img
                src={currentStudent.pending_photo_url}
                alt="Pending Approval Preview"
                className="w-10 h-10 rounded-full object-cover border border-amber-400 shrink-0"
              />
              <div>
                <div className="font-bold">Profile Photo Update — Pending Admin / Principal Approval</div>
                <p className="text-[11px] text-amber-800">
                  Your official ID card continues to display your Registrar-approved photo until an authorized Administrator approves your new submission.
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded bg-amber-100 border border-amber-300 font-mono font-bold text-[11px] text-amber-900 shrink-0">
              STATUS: PENDING APPROVAL
            </span>
          </div>
        )}

        {/* 4 Personal Student KPI Cards (Strictly Computed from Verified Records) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-4 border border-[#E6E1DA]">
            <div className="text-xs font-semibold text-[#635E56]">Published CGPA &amp; SGPA</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#141413] mt-1">
              {officialCgpa.toFixed(2)} <span className="text-xs font-normal text-[#635E56]">CGPA · SGPA {officialSgpa.toFixed(2)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-[#635E56]">
              <span>Official Published Results Only</span>
              <button
                onClick={() => setActiveWorkspace('academics')}
                className="text-[#9E1B34] font-semibold hover:underline cursor-pointer"
              >
                Marksheet →
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl p-4 border border-[#E6E1DA]">
            <div className="text-xs font-semibold text-[#635E56]">Professor-Verified Attendance</div>
            <div
              className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                verifiedAttendancePct < 75 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {verifiedAttendancePct}%
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-[#635E56]">
              <span>
                {verifiedAttendancePct >= 75
                  ? `✓ Eligible (${myVerifiedAttendanceSummary.attendedSessions}/${myVerifiedAttendanceSummary.totalSessions} Sessions)`
                  : 'Shortage (< 75% DU Norm)'}
              </span>
              <button
                onClick={() => setActiveWorkspace('students')}
                className="text-[#9E1B34] font-semibold hover:underline cursor-pointer"
              >
                My Log →
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl p-4 border border-[#E6E1DA]">
            <div className="text-xs font-semibold text-[#635E56]">Verified Fee Balance</div>
            <div
              className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                myPendingDuesTotal > 0 ? 'text-[#9E1B34]' : 'text-emerald-700'
              }`}
            >
              {formatCurrency(myPendingDuesTotal, university.currency)}
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-[#635E56]">
              <span>
                {myStudentInvoices.some((i) => i.status === 'Payment Submitted / Pending Verification')
                  ? 'Payment Pending Finance Verification'
                  : myPendingDuesTotal > 0
                  ? 'Semester fee settlement due'
                  : 'All semester dues verified & paid'}
              </span>
              <button
                onClick={() => setActiveWorkspace('fees')}
                className="text-[#9E1B34] font-semibold hover:underline cursor-pointer"
              >
                {myPendingDuesTotal > 0 ? 'Fee Portal →' : 'Receipts →'}
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl p-4 border border-[#E6E1DA]">
            <div className="text-xs font-semibold text-[#635E56]">Published Exam Papers</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#141413] mt-1">
              {myStudentGrades.length} Courses
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-[#635E56]">
              <span>{currentStudent.semester}</span>
              <button
                onClick={() => setActiveWorkspace('academics')}
                className="text-[#9E1B34] font-semibold hover:underline cursor-pointer"
              >
                View Grades →
              </button>
            </div>
          </div>
        </div>

        {/* Real-Time Current Semester Attendance Summary Widget (Mock Data Service + Live Progress Bar) */}
        <SemesterAttendanceSummaryWidget mode="student" />

        {/* Main 2-Column Student Grid: Left = My Grades & Attendance (7 cols), Right = My Fee Invoices & Principal Circulars (5 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: My Semester Performance & Attendance Log */}
          <div className="lg:col-span-7 space-y-6">
            {/* My Semester Grade Sheet */}
            <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
              <div className="p-4 border-b border-[#E6E1DA] flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-serif font-bold text-[#141413]">
                    My Semester Examination Grades &amp; Credits
                  </h2>
                  <p className="text-xs text-[#635E56]">
                    Personal academic evaluation for {currentStudent.name} ({currentStudent.student_id})
                  </p>
                </div>
                <button
                  onClick={() => setActiveWorkspace('academics')}
                  className="text-xs font-semibold text-[#9E1B34] hover:underline cursor-pointer"
                >
                  Print Transcript →
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8F5] border-b border-[#E6E1DA] text-[#635E56] font-semibold">
                    <tr>
                      <th className="py-2.5 px-4">Course</th>
                      <th className="py-2.5 px-3 text-right">Internal (25)</th>
                      <th className="py-2.5 px-3 text-right">Theory (75)</th>
                      <th className="py-2.5 px-3 text-right">Total (100)</th>
                      <th className="py-2.5 px-4 text-right">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E1DA]">
                    {myStudentGrades.map((g) => (
                      <tr key={g.id} className="hover:bg-[#FAF8F5]">
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-[#141413]">{g.course_name}</div>
                          <div className="text-[11px] font-mono text-[#635E56]">
                            {g.course_code} · {g.credits} Credits
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{g.internal_marks}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{g.external_marks}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-[#141413]">
                          {g.total_marks}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-[#9E1B34]">
                          {g.letter_grade} ({g.grade_points})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* My Timetable & Weekly Lecture Schedule */}
            <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
              <div className="p-4 border-b border-[#E6E1DA] flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-serif font-bold text-[#141413]">
                    My Weekly Class Timetable &amp; Enrolled Courses
                  </h2>
                  <p className="text-xs text-[#635E56]">
                    Assigned lecture schedule &amp; laboratory rooms for {currentStudent.program}
                  </p>
                </div>
                <span className="text-xs font-mono text-[#9E1B34] font-semibold">
                  {courses.length} Enrolled Courses
                </span>
              </div>
              <div className="divide-y divide-[#E6E1DA]">
                {courses.map((crs) => (
                  <div key={crs.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-[#141413]">
                        {crs.course_code} — {crs.course_name}
                      </div>
                      <div className="text-[11px] text-[#635E56]">
                        Instructor: {crs.instructor} · {crs.credits} Credits
                      </div>
                    </div>
                    <div className="text-right font-mono text-[11px]">
                      <div className="font-bold text-[#9E1B34]">{crs.schedule}</div>
                      <div className="text-[#635E56]">{crs.room}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* My Course Assignments */}
            <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
              <div className="p-4 border-b border-[#E6E1DA] flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-serif font-bold text-[#141413]">
                    My Course Assignments &amp; Lab Submissions
                  </h2>
                  <p className="text-xs text-[#635E56]">
                    Active coursework, due dates, and evaluation marks
                  </p>
                </div>
                <span className="text-xs font-mono text-[#635E56]">
                  {studentAssignments.length} Assignment(s)
                </span>
              </div>
              <div className="divide-y divide-[#E6E1DA]">
                {studentAssignments.map((asg) => (
                  <div key={asg.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#9E1B34]">
                          {asg.course_code}
                        </span>
                        <span className="font-bold text-[#141413]">{asg.title}</span>
                      </div>
                      <p className="text-[11px] text-[#635E56]">{asg.description}</p>
                      <div className="text-[11px] font-mono text-[#635E56]">
                        Due: {asg.due_date} · Max Marks: {asg.max_marks} · Faculty: {asg.assigned_by}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {asg.status === 'Pending' ? (
                        <button
                          type="button"
                          onClick={() => submitStudentAssignment(asg.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Submit Assignment
                        </button>
                      ) : (
                        <span className="font-mono font-bold text-emerald-700 text-xs">
                          ✓ {asg.status} {asg.obtained_marks ? `(${asg.obtained_marks}/${asg.max_marks})` : ''}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* My Personal Attendance Register & Subject-Wise Breakdown */}
            <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
              <div className="p-4 border-b border-[#E6E1DA] flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-serif font-bold text-[#141413]">
                    Subject-Wise &amp; Lecture Attendance Log (Professor-Controlled)
                  </h2>
                  <p className="text-xs text-[#635E56]">
                    Calculated strictly from verified professor roll-call submissions for {currentStudent.name}
                  </p>
                </div>
                <button
                  onClick={() => setActiveWorkspace('students')}
                  className="text-xs font-semibold text-[#9E1B34] hover:underline cursor-pointer"
                >
                  Full Attendance →
                </button>
              </div>

              {myVerifiedAttendanceSummary.subjectBreakdown.length > 0 && (
                <div className="p-3 bg-[#FAF8F5] border-b border-[#E6E1DA] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {myVerifiedAttendanceSummary.subjectBreakdown.map((subj) => (
                    <div
                      key={subj.course_id}
                      className="p-2.5 rounded-lg bg-white border border-[#E6E1DA] flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-bold text-[#141413] truncate">{subj.course_name}</div>
                        <div className="text-[11px] font-mono text-[#635E56]">
                          Present: {subj.present + subj.late + subj.excused}/{subj.total} · Absent: {subj.absent}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold text-xs shrink-0 ${
                          subj.percentage >= 75 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {subj.percentage}%
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="divide-y divide-[#E6E1DA]">
                {myStudentAttendance.slice(0, 5).map((rec) => (
                  <div key={rec.id} className="px-4 py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[#141413]">
                        {rec.course_name}{' '}
                        {rec.is_corrected && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-mono text-amber-800">
                            Principal Corrected (Was {rec.original_status})
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#635E56] font-mono">
                        Official Date: {rec.date} · Marked by {rec.marked_by}
                      </div>
                    </div>
                    <span
                      className={`font-mono font-bold text-xs ${
                        rec.status === 'Present'
                          ? 'text-emerald-700'
                          : rec.status === 'Absent'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {rec.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: My Profile Details, Fee Statements & Principal Broadcast Circulars */}
          <div className="lg:col-span-5 space-y-6">
            {/* My Personal Profile & Course Details Card (Single Source of Truth) */}
            <div className="bg-white rounded-xl border border-[#E6E1DA] p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#E6E1DA]">
                <div>
                  <h2 className="text-sm font-serif font-bold text-[#141413]">
                    Official Student Record &amp; Course Details
                  </h2>
                  <p className="text-xs text-[#635E56]">
                    Synced from bulk-uploaded Registrar database · Academic fields locked
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentPasswordInput('');
                      setNewPasswordInput('');
                      setConfirmNewPasswordInput('');
                      setPasswordChangeError('');
                      setPasswordChangeSuccess('');
                      setShowChangePasswordModal(true);
                    }}
                    className="px-2.5 py-1 rounded bg-[#FAF8F5] hover:bg-[#F3EFEA] border border-[#E6E1DA] text-[#141413] text-xs font-bold cursor-pointer"
                  >
                    Change Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelfPhone(currentStudent.phone || '');
                      setSelfAddress(currentStudent.address || currentStudent.dorm_room || '');
                      setSelfBio(currentStudent.bio || '');
                      setSelfGuardianPhone(
                        currentStudent.guardian_phone || currentStudent.emergency_contact?.phone || ''
                      );
                      setShowSelfEditModal(true);
                    }}
                    className="px-2.5 py-1 rounded bg-[#FAF8F5] hover:bg-[#F3EFEA] border border-[#E6E1DA] text-[#9E1B34] text-xs font-bold cursor-pointer"
                  >
                    Edit Contact Info
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Immutable Student ID</div>
                  <div className="font-mono font-bold text-[#141413]">{currentStudent.student_id}</div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">University Roll No.</div>
                  <div className="font-mono font-bold text-[#141413]">
                    {currentStudent.roll_number || '26/CSC/0003'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">DU Registration No.</div>
                  <div className="font-mono font-bold text-[#141413]">
                    {currentStudent.registration_number || 'DU-SHV-2026-0003'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Enrollment Status</div>
                  <div className="font-mono font-bold text-emerald-700">
                    {currentStudent.enrollment_status || currentStudent.status}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Official Course &amp; Department</div>
                  <div className="font-semibold text-[#141413]">
                    {currentStudent.course || currentStudent.program}
                  </div>
                  <div className="text-[11px] text-[#635E56]">
                    {currentStudent.department} · {currentStudent.semester} · {currentStudent.section || 'Section A'} · AY{' '}
                    {currentStudent.academic_year || '2026-2027'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Verified Email</div>
                  <div className="font-mono text-[11px] text-[#141413] truncate">{currentStudent.email}</div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Phone (Self-Editable)</div>
                  <div className="font-mono text-[11px] text-[#141413]">{currentStudent.phone}</div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Guardian</div>
                  <div className="text-[11px] text-[#141413]">
                    {currentStudent.guardian_name || currentStudent.emergency_contact?.name || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Photo Status</div>
                  <div className="font-mono text-[11px] font-bold text-[#141413]">
                    {currentStudent.photo_approval_status || 'Approved'}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Address / Residence</div>
                  <div className="text-[11px] text-[#141413]">
                    {currentStudent.address || currentStudent.dorm_room || '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* My Fee Statements (Verified Status Only) */}
            <div className="bg-white rounded-xl border border-[#E6E1DA] p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#E6E1DA]">
                <div>
                  <h2 className="text-sm font-serif font-bold text-[#141413]">My Tuition &amp; Fee Statements</h2>
                  <p className="text-xs text-[#635E56]">
                    Verified payment status · Student submissions require Finance verification
                  </p>
                </div>
                <button
                  onClick={() => setActiveWorkspace('fees')}
                  className="text-xs font-semibold text-[#9E1B34] hover:underline cursor-pointer"
                >
                  Fee Portal →
                </button>
              </div>

              <div className="space-y-2.5">
                {myStudentInvoices.map((inv) => {
                  const isVerifiedPaid = inv.status === 'Paid' || inv.status === 'Verified / Paid';
                  const isPendingVerification = inv.status === 'Payment Submitted / Pending Verification';
                  return (
                    <div
                      key={inv.id}
                      className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold font-mono text-[#141413] flex flex-wrap items-center gap-1.5">
                          <span>{inv.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                              isVerifiedPaid
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : isPendingVerification
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : inv.status === 'Rejected'
                                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                : 'bg-stone-100 text-stone-700 border border-stone-200'
                            }`}
                          >
                            {isVerifiedPaid ? 'Verified / Paid' : inv.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#635E56]">
                          {inv.semester} · Due {inv.due_date}
                          {inv.transaction_reference && ` · Ref: ${inv.transaction_reference}`}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-bold font-mono tabular-nums text-[#141413]">
                          {formatCurrency(inv.grand_total, university.currency)}
                        </div>
                        {!isVerifiedPaid && !isPendingVerification && (
                          <button
                            onClick={() => setActiveWorkspace('fees')}
                            className="mt-1 px-2.5 py-1 rounded bg-[#9E1B34] hover:bg-[#821429] text-white text-[11px] font-bold cursor-pointer"
                          >
                            Submit Payment
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Official Principal Broadcast Circulars for Students */}
            <div className="bg-white rounded-xl border border-[#E6E1DA] p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#E6E1DA]">
                <div>
                  <h2 className="text-sm font-serif font-bold text-[#141413]">
                    Principal Broadcast Circulars &amp; Notices
                  </h2>
                  <p className="text-xs text-[#635E56]">Official notices issued for students</p>
                </div>
                <button
                  onClick={() => setActiveWorkspace('academics')}
                  className="text-xs font-semibold text-[#9E1B34] hover:underline cursor-pointer"
                >
                  All Circulars →
                </button>
              </div>

              <div className="space-y-2.5">
                {studentCirculars.slice(0, 4).map((cir) => {
                  const isAck = cir.acknowledged_by.includes(readerKey);
                  return (
                    <div key={cir.id} className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#9E1B34]">
                        <span>{cir.reference_code}</span>
                        <span>{cir.category}</span>
                      </div>
                      <div className="text-xs font-bold text-[#141413]">{cir.title}</div>
                      <p className="text-[11px] text-[#635E56] line-clamp-2">{cir.content}</p>
                      <div className="pt-1 flex items-center justify-between">
                        <span className="text-[10px] text-[#635E56]">
                          Effective: <span className="font-mono">{cir.effective_date}</span>
                        </span>
                        <button
                          onClick={() => acknowledgePrincipalCircular(cir.id)}
                          disabled={isAck}
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded cursor-pointer ${
                            isAck
                              ? 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                              : 'bg-[#181114] text-white hover:bg-[#2E1D23]'
                          }`}
                        >
                          {isAck ? '✓ Acknowledged' : 'Acknowledge Receipt'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Permitted Self-Profile Contact Edit Modal (Academic fields locked) */}
        {showSelfEditModal && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-[#E6E1DA] max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
                <div>
                  <h3 className="text-sm font-serif font-bold text-[#141413]">
                    Update My Contact &amp; Self-Profile Details
                  </h3>
                  <p className="text-[11px] text-[#635E56]">
                    Academic records, Student ID, GPA, attendance, and fees are read-only.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSelfEditModal(false)}
                  className="p-1 text-[#635E56] hover:text-[#141413] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateStudentProfile(currentStudent.id, {
                    phone: selfPhone,
                    address: selfAddress,
                    bio: selfBio,
                    emergency_contact: {
                      name: currentStudent.guardian_name || currentStudent.emergency_contact?.name || 'Guardian',
                      relation: currentStudent.emergency_contact?.relation || 'Guardian',
                      phone: selfGuardianPhone,
                    },
                  });
                  setShowSelfEditModal(false);
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block font-bold text-[#141413] mb-1">
                    Student ID &amp; Course (Locked by Registrar)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`${currentStudent.student_id} · ${currentStudent.program}`}
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] font-mono text-[#635E56]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#141413] mb-1">My Phone Number</label>
                  <input
                    type="text"
                    value={selfPhone}
                    onChange={(e) => setSelfPhone(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#141413] mb-1">My Residential Address</label>
                  <input
                    type="text"
                    value={selfAddress}
                    onChange={(e) => setSelfAddress(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#141413] mb-1">Emergency Guardian Phone</label>
                  <input
                    type="text"
                    value={selfGuardianPhone}
                    onChange={(e) => setSelfGuardianPhone(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#141413] mb-1">Academic Bio</label>
                  <textarea
                    rows={2}
                    value={selfBio}
                    onChange={(e) => setSelfBio(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-[#E6E1DA] text-[#141413]"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowSelfEditModal(false)}
                    className="px-3 py-1.5 rounded-lg border border-[#E6E1DA] text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-[#9E1B34] text-white text-xs font-bold cursor-pointer"
                  >
                    Save Permitted Fields
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Student Self-Service Change Password Modal */}
        {showChangePasswordModal && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-[#E6E1DA] max-w-md w-full p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
                <div>
                  <h4 className="font-serif font-bold text-[#141413]">Change Student Account Password</h4>
                  <p className="text-[11px] text-[#635E56]">
                    Student ID: <span className="font-mono font-bold text-[#141413]">{currentStudent.student_id}</span> · Verified via PBKDF2-SHA256 &amp; Firebase Auth
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowChangePasswordModal(false)}
                  className="p-1 text-[#635E56] hover:text-[#141413] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {passwordChangeError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <span>{passwordChangeError}</span>
                </div>
              )}

              {passwordChangeSuccess && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{passwordChangeSuccess}</span>
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setPasswordChangeError('');
                  setPasswordChangeSuccess('');

                  if (!currentPasswordInput) {
                    setPasswordChangeError('Please enter your current password.');
                    return;
                  }
                  if (newPasswordInput.length < 8) {
                    setPasswordChangeError('New password must be at least 8 characters long.');
                    return;
                  }
                  if (newPasswordInput !== confirmNewPasswordInput) {
                    setPasswordChangeError('New password and confirmation do not match.');
                    return;
                  }

                  setIsChangingPassword(true);
                  try {
                    const res = await changeOwnStudentPassword({
                      currentPassword: currentPasswordInput,
                      newPassword: newPasswordInput,
                    });
                    if (!res.success) {
                      setPasswordChangeError(res.error || 'Failed to update password.');
                    } else {
                      setPasswordChangeSuccess(
                        'Your student account password has been updated and synchronized with Firebase Authentication.'
                      );
                      setCurrentPasswordInput('');
                      setNewPasswordInput('');
                      setConfirmNewPasswordInput('');
                    }
                  } finally {
                    setIsChangingPassword(false);
                  }
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block font-bold text-[#141413] mb-1">Current Password</label>
                  <input
                    type="password"
                    value={currentPasswordInput}
                    onChange={(e) => setCurrentPasswordInput(e.target.value)}
                    placeholder="Enter current account password"
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#141413] mb-1">New Password (min 8 chars, letter + number)</label>
                  <input
                    type="password"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="Create a strong new password"
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#141413] mb-1">Confirm New Password</label>
                  <input
                    type="password"
                    value={confirmNewPasswordInput}
                    onChange={(e) => setConfirmNewPasswordInput(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-[#141413]"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowChangePasswordModal(false)}
                    className="px-3 py-1.5 rounded-lg border border-[#E6E1DA] text-xs font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={isChangingPassword}
                    className="px-4 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isChangingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Staff Workspace Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E6E1DA]">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-serif font-bold text-[#141413] tracking-tight">
              {currentRole === 'principal'
                ? 'Shivaji College Executive Command Center'
                : currentRole === 'faculty'
                ? `Faculty Workspace — ${activeStaffProfile.name} (${activeStaffProfile.staffId})`
                : `Accounts Workspace — ${activeStaffProfile.name} (${activeStaffProfile.staffId})`}
            </h1>
            <span className="text-xs text-[#635E56]">
              · {university.current_term}
            </span>
          </div>
          <p className="text-xs text-[#635E56] mt-1">
            {currentRole === 'principal'
              ? 'Authorized System Administrator: Manage users, assign staff work, and oversee all campus records.'
              : `Individual Work Isolation Active: Viewing only records and tasks assigned to ${activeStaffProfile.staffId}.`}
          </p>
        </div>

        {/* Role-Restricted Primary Action Bar (Only shows functions permitted for the role) */}
        <div className="flex items-center gap-2 flex-wrap">
          {canEditOverall && (
            <button
              onClick={() => {
                setCreatorMode('circular');
                setShowCreatorModal(true);
              }}
              className="flex items-center gap-1.5 bg-[#181114] hover:bg-[#2E1D23] text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Megaphone className="w-3.5 h-3.5 text-[#E5B869]" />
              <span>Broadcast Circular / Deadline</span>
            </button>
          )}
          {canEditAccounts && (
            <>
              <button
                onClick={() => {
                  setActiveWorkspace('fees');
                  setActiveDocType('Fee Invoice');
                  setActiveDocId('new');
                }}
                className="flex items-center gap-1.5 bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Generate Fee Statement</span>
              </button>
              <button
                onClick={() => {
                  setActiveWorkspace('accounting');
                }}
                className="flex items-center gap-1.5 bg-white hover:bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Landmark className="w-3.5 h-3.5 text-[#9E1B34]" />
                <span>General Ledger &amp; P&amp;L</span>
              </button>
            </>
          )}
          {canGrade && (
            <button
              onClick={() => {
                setActiveWorkspace('academics');
              }}
              className="flex items-center gap-1.5 bg-white hover:bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Award className="w-3.5 h-3.5 text-[#9E1B34]" />
              <span>Assigned Courses &amp; Grading</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Stat Cards (Scoped to Assigned Work & Role) */}
      {currentRole === 'accounts' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {/* Total Fee Billed */}
          <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Total Fee Billed
              </span>
              <div className="p-1 rounded-md bg-indigo-50 text-indigo-600">
                <Receipt className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
              {formatCurrency(
                feeInvoices.reduce((s, inv) => s + inv.grand_total, 0),
                university.currency
              )}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
              <span className="text-indigo-600 font-medium">{feeInvoices.length} Statements</span>
              <button
                onClick={() => setActiveWorkspace('fees')}
                className="text-indigo-600 hover:underline font-semibold cursor-pointer"
              >
                Statements →
              </button>
            </div>
          </div>

          {/* Outstanding Dues */}
          <div className="bg-white rounded-xl p-3.5 border border-amber-200 bg-amber-50/20 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                Outstanding Dues
              </span>
              <div className="p-1 rounded-md bg-amber-100 text-amber-700">
                <Clock className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
              {formatCurrency(kpis.outstandingTuitionDues, university.currency)}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600">
              <span>{overdueOrPendingInvoices.length} pending invoices</span>
              <button
                onClick={() => setActiveWorkspace('fees')}
                className="text-amber-800 font-semibold hover:underline cursor-pointer"
              >
                Collect →
              </button>
            </div>
          </div>

          {/* Verified Fee Receipts */}
          <div className="bg-white rounded-xl p-3.5 border border-emerald-200 bg-emerald-50/20 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                Verified Receipts
              </span>
              <div className="p-1 rounded-md bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-800 tracking-tight">
              {paymentReceipts.length} Receipts
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-emerald-700">
              <span>2FA Gateway Settled</span>
              <button
                onClick={() => setActiveWorkspace('fees')}
                className="text-emerald-700 font-semibold hover:underline cursor-pointer"
              >
                Receipts →
              </button>
            </div>
          </div>

          {/* General Ledger Entries */}
          <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                General Ledger
              </span>
              <div className="p-1 rounded-md bg-blue-50 text-blue-600">
                <Landmark className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
              {ledgerEntries.length} Vouchers
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
              <span>Double-Entry Verified</span>
              <button
                onClick={() => setActiveWorkspace('accounting')}
                className="text-blue-700 font-semibold hover:underline cursor-pointer"
              >
                Open GL →
              </button>
            </div>
          </div>

          {/* Assigned Finance Tasks */}
          <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                My Finance Tasks
              </span>
              <div className="p-1 rounded-md bg-amber-50 text-amber-700">
                <Briefcase className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
              {staffWorkTasks.length} Tasks
            </div>
            <div className="mt-1.5 flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
              <ShieldCheck className="w-3 h-3" />
              <span>Owner-Verified Access</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {/* Assigned / Total Students */}
          <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {currentRole === 'principal' ? 'Total Enrolled' : 'Assigned Students'}
              </span>
              <div className="p-1 rounded-md bg-indigo-50 text-indigo-600">
                <Users className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
              {kpis.totalStudentsEnrolled} Students
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
              <span className="text-indigo-600 font-medium">
                {currentRole === 'principal' ? 'All Departments' : `Assigned to ${activeStaffProfile.staffId}`}
              </span>
              <button
                onClick={() => setActiveWorkspace('students')}
                className="text-indigo-600 hover:underline font-semibold cursor-pointer"
              >
                Directory →
              </button>
            </div>
          </div>

          {/* Attendance Rate */}
          <div className="bg-white rounded-xl p-3.5 border border-emerald-200 bg-emerald-50/20 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">DU Attendance</span>
              <div className="p-1 rounded-md bg-emerald-100 text-emerald-700">
                <Calendar className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-800 tracking-tight">
              {kpis.campusAttendanceRate}%
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-emerald-700">
              <span>{attendanceShortageStudents.length} below 75% norm</span>
              <button
                onClick={() => setActiveWorkspace('students')}
                className="text-emerald-700 font-semibold hover:underline cursor-pointer"
              >
                Roll Call →
              </button>
            </div>
          </div>

          {/* Assigned Work Tasks Count */}
          <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {currentRole === 'principal' ? 'All Staff Work' : 'My Assigned Work'}
              </span>
              <div className="p-1 rounded-md bg-amber-50 text-amber-700">
                <Briefcase className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
              {staffWorkTasks.length} Tasks
            </div>
            <div className="mt-1.5 flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
              <ShieldCheck className="w-3 h-3" />
              <span>Owner-Verified Access</span>
            </div>
          </div>

          {/* Assigned Courses / Fee Dues */}
          <div className="bg-white rounded-xl p-3.5 border border-amber-200 bg-amber-50/20 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                {canEditAccounts ? 'Assigned Dues' : 'Assigned Courses'}
              </span>
              <div className="p-1 rounded-md bg-amber-100 text-amber-700">
                <Clock className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
              {canEditAccounts
                ? formatCurrency(kpis.outstandingTuitionDues, university.currency)
                : `${courses.length} Courses`}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600">
              <span>
                {canEditAccounts
                  ? `${overdueOrPendingInvoices.length} active statements`
                  : `Assigned to ${activeStaffProfile.staffId}`}
              </span>
              <button
                onClick={() => setActiveWorkspace(canEditAccounts ? 'fees' : 'academics')}
                className="text-indigo-700 font-semibold hover:underline cursor-pointer"
              >
                Open →
              </button>
            </div>
          </div>

          {/* Assigned Campus Assets */}
          <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Assigned Assets</span>
              <div className="p-1 rounded-md bg-cyan-50 text-cyan-600">
                <Microscope className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
              {formatCurrency(kpis.totalAssetsValuation, university.currency)}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
              <span>Custodian Verified</span>
              <button
                onClick={() => setActiveWorkspace('assets')}
                className="text-cyan-700 font-semibold hover:underline cursor-pointer"
              >
                Inspect →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real-Time Current Semester Attendance Summary Widget (Mock Data Service + Live Progress Bar) */}
      <SemesterAttendanceSummaryWidget mode="staff" />

      {/* INDIVIDUAL STAFF WORK VISIBILITY & EDITING PANEL (RBAC + Owner/Assignee Enforcement) */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E6E1DA] bg-[#FAF8F5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[#9E1B34]" />
              <h2 className="text-sm font-serif font-bold text-[#141413]">
                {currentRole === 'principal'
                  ? 'Administrator Staff Work Assignment & Ownership Registry'
                  : `My Assigned Work & Tasks (${activeStaffProfile.name} · ${activeStaffProfile.staffId})`}
              </h2>
              <span className="text-[10px] font-mono font-bold bg-[#FDF2F4] text-[#9E1B34] border border-[#9E1B34]/20 px-2 py-0.5 rounded">
                {staffWorkTasks.length} Assigned Records
              </span>
            </div>
            <p className="text-xs text-[#635E56] mt-0.5">
              {currentRole === 'principal'
                ? 'As Administrator, you can assign work to individual staff members and manage all task permissions.'
                : 'Strict Ownership Enforcement: You can only view and edit work items where your Staff ID matches the record owner or assigned staff ID.'}
            </p>
          </div>

          {currentRole === 'principal' && (
            <button
              type="button"
              onClick={() => setShowAssignTaskForm(!showAssignTaskForm)}
              className="px-3.5 py-2 rounded-lg bg-[#181114] hover:bg-[#2E1D23] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#E5B869]" />
              <span>{showAssignTaskForm ? 'Close Assignment Form' : 'Assign Work to Staff'}</span>
            </button>
          )}
        </div>

        {/* Administrator Work Assignment Form (Only visible to Principal) */}
        {currentRole === 'principal' && showAssignTaskForm && (
          <form
            onSubmit={handleAssignNewTask}
            className="p-4 bg-[#FAF8F5] border-b border-[#E6E1DA] grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs"
          >
            <div className="sm:col-span-2">
              <label className="block font-bold text-[#141413] mb-1">Work Task Title *</label>
              <input
                type="text"
                required
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="e.g., Evaluate CS-301 Practical Scripts"
                className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white text-xs text-[#141413]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#141413] mb-1">Assign to Staff Account *</label>
              <select
                value={newTaskStaffId}
                onChange={(e) => setNewTaskStaffId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-[#E6E1DA] bg-white text-xs text-[#141413]"
              >
                {STAFF_ASSIGNEE_OPTIONS.map((opt) => (
                  <option key={opt.staffId} value={opt.staffId}>
                    {opt.name} ({opt.staffId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#141413] mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={newTaskDueDate}
                onChange={(e) => setNewTaskDueDate(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs text-[#141413]"
              />
            </div>
            <div className="sm:col-span-3">
              <input
                type="text"
                value={newTaskDesc}
                onChange={(e) => setNewTaskDesc(e.target.value)}
                placeholder="Scope description & deliverable instructions..."
                className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white text-xs text-[#141413]"
              />
            </div>
            <div className="flex items-center justify-end">
              <button
                type="submit"
                className="w-full h-9 px-4 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white font-bold text-xs cursor-pointer"
              >
                Assign Task
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-[#E6E1DA]">
          {staffWorkTasks.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#635E56]">
              No work tasks are currently assigned to your Staff ID ({activeStaffProfile.staffId}).
            </div>
          ) : (
            staffWorkTasks.map((task) => {
              const isEditable = canModifyStaffWork({
                owner_id: task.owner_id,
                assigned_staff_id: task.assigned_staff_id,
              });
              const isEditingThis = editingTaskId === task.id;

              return (
                <div
                  key={task.id}
                  className="p-4 hover:bg-[#FAF8F5]/60 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono font-bold text-[#9E1B34] bg-[#FDF2F4] px-2 py-0.5 rounded">
                        {task.task_code}
                      </span>
                      <span className="text-[11px] font-mono text-[#141413] bg-[#F3EFEA] px-2 py-0.5 rounded">
                        Owner / Assignee: {task.assigned_staff_name} ({task.assigned_staff_id})
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          task.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : task.status === 'In Progress'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {task.status}
                      </span>
                      <span className="text-[11px] text-[#635E56] font-mono">
                        Due: {task.due_date}
                      </span>
                    </div>

                    <h3 className="text-xs font-bold text-[#141413]">{task.title}</h3>
                    <p className="text-xs text-[#635E56]">{task.description}</p>

                    {isEditingThis ? (
                      <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <select
                          value={editingTaskStatus}
                          onChange={(e) =>
                            setEditingTaskStatus(e.target.value as 'Pending' | 'In Progress' | 'Completed')
                          }
                          className="h-8 px-2.5 rounded border border-[#E6E1DA] bg-white text-xs font-semibold text-[#141413]"
                        >
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>
                        <input
                          type="text"
                          value={editingTaskNotes}
                          onChange={(e) => setEditingTaskNotes(e.target.value)}
                          placeholder="Update work progress notes..."
                          className="flex-1 h-8 px-2.5 rounded border border-[#E6E1DA] bg-white text-xs text-[#141413]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateStaffWorkTask(task.id, {
                              status: editingTaskStatus,
                              notes: editingTaskNotes,
                            });
                            setEditingTaskId(null);
                          }}
                          className="h-8 px-3 rounded bg-[#9E1B34] text-white text-xs font-bold cursor-pointer"
                        >
                          Save Work
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTaskId(null)}
                          className="h-8 px-2.5 rounded border border-[#E6E1DA] bg-white text-xs text-[#635E56] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#635E56] font-mono pt-0.5">
                        Work Notes: <span className="text-[#141413] font-sans">{task.notes}</span> · Updated {task.last_updated}
                      </div>
                    )}
                  </div>

                  {isEditable && !isEditingThis && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTaskId(task.id);
                          setEditingTaskStatus(task.status);
                          setEditingTaskNotes(task.notes || '');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-xs font-bold text-[#141413] cursor-pointer"
                      >
                        Edit Assigned Work
                      </button>
                      {currentRole === 'principal' && (
                        <button
                          type="button"
                          onClick={() => deleteStaffWorkTask(task.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete task (Administrator only)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* FLAGSHIP FEATURE 1 & 2: Live Overdue Fee & Attendance Shortage Auto-Alerts + Interactive DU Academic Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactive University of Delhi Academic Calendar & Exam Schedule (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-700" />
                <h2 className="text-sm font-bold text-slate-900">
                  University of Delhi Academic Calendar & Exam Schedule
                </h2>
                <span className="text-[10px] font-mono font-bold tabular-nums bg-indigo-50 text-indigo-800 border border-indigo-200 px-1.5 py-0.5 rounded">
                  {filteredDeadlines.length} Active
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Live countdown to semester examinations, internal assessment locks, fee cutoffs, and Principal circulars
              </p>
            </div>

            {(canEditOverall || canGrade) && (
              <button
                onClick={() => {
                  setCreatorMode('deadline');
                  setShowCreatorModal(true);
                }}
                className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Deadline</span>
              </button>
            )}
          </div>

          {/* Filter & Search Toolbar */}
          <div className="px-4 sm:px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: 'all', label: 'All Schedule' },
                  { id: 'exam', label: 'Examinations' },
                  { id: 'fee', label: 'Fee Cutoffs' },
                  { id: 'academic', label: 'IA & Academics' },
                  { id: 'circular', label: 'Circulars' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setCalendarFilter(tab.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    calendarFilter === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-48">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={calendarSearch}
                onChange={(e) => setCalendarSearch(e.target.value)}
                placeholder="Filter DU code or title..."
                className="w-full bg-white border border-slate-200 rounded-md pl-8 pr-2.5 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Schedule List */}
          <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
            {filteredDeadlines.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No matching University of Delhi deadlines or exam schedules found.
              </div>
            ) : (
              filteredDeadlines.map((dl) => {
                const daysLeft = computeDaysDiff(dl.due_date);
                const isUrgent = daysLeft <= 5 || dl.priority === 'critical';

                return (
                  <div
                    key={dl.id}
                    className="p-4 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {/* Date Box (Tabular Numerals) */}
                      <div
                        className={`w-13 h-13 rounded-lg border flex flex-col items-center justify-center shrink-0 font-mono tabular-nums ${
                          dl.priority === 'critical'
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : dl.category === 'exam'
                            ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                            : 'bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                      >
                        <span className="text-[10px] font-bold uppercase">
                          {new Date(dl.due_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short' })}
                        </span>
                        <span className="text-base font-bold leading-none mt-0.5">
                          {dl.due_date.split('-')[2]}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.2 rounded">
                            {dl.reference_code}
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold tabular-nums px-1.5 py-0.2 rounded ${
                              daysLeft < 0
                                ? 'bg-rose-100 text-rose-800'
                                : daysLeft <= 4
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {daysLeft < 0
                              ? `Overdue (${Math.abs(daysLeft)}d)`
                              : daysLeft === 0
                              ? 'Due Today'
                              : `In ${daysLeft} Days`}
                          </span>
                          <span className="text-[10px] text-slate-500 font-medium">
                            • {dl.department}
                          </span>
                        </div>

                        <h3 className="text-xs font-bold text-slate-900 mt-1">
                          {dl.title}
                        </h3>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                          {dl.description}
                        </p>
                        <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-3 flex-wrap">
                          <span>Venue/Portal: <strong className="text-slate-600">{dl.venue_or_portal || 'DU Portal'}</strong></span>
                          <span>Issued by: <strong className="text-slate-600">{dl.issued_by}</strong></span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {dl.action_workspace && (
                        <button
                          onClick={() => {
                            setActiveWorkspace(dl.action_workspace!);
                            if (dl.action_doc_type) setActiveDocType(dl.action_doc_type);
                          }}
                          className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                            isUrgent
                              ? 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600'
                              : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                          }`}
                        >
                          <span>{dl.action_label || 'Open'}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canEditOverall && (
                        <button
                          onClick={() => deleteAcademicDeadline(dl.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Remove schedule entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Live Overdue Fee & Attendance Shortage Auto-Alerts Radar (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Live Fee & Attendance Auto-Alert Radar
                </h2>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Proactive detection of overdue fee invoices &amp; DU &lt;75% attendance shortages
              </p>
            </div>
            <span className="text-[10px] font-mono font-bold tabular-nums bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded">
              {overdueOrPendingInvoices.length + attendanceShortageStudents.length} Flagged
            </span>
          </div>

          <div className="p-4 space-y-4 flex-1 overflow-y-auto max-h-[470px]">
            {/* Subsection A: Overdue & Upcoming Fee Invoices */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <span>Overdue & Pending Fee Alerts ({overdueOrPendingInvoices.length})</span>
                <button
                  onClick={() => setActiveWorkspace('fees')}
                  className="text-indigo-600 hover:underline font-semibold normal-case cursor-pointer"
                >
                  Open Fee Gateway →
                </button>
              </div>

              {overdueOrPendingInvoices.length === 0 ? (
                <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>All student fee obligations are settled!</span>
                </div>
              ) : (
                overdueOrPendingInvoices.map((inv) => {
                  const isOverdue = inv.status === 'Overdue';
                  return (
                    <div
                      key={inv.id}
                      className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                        isOverdue
                          ? 'bg-rose-50/40 border-rose-200'
                          : 'bg-amber-50/40 border-amber-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isOverdue ? 'bg-rose-600' : 'bg-amber-500'
                            }`}
                          />
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {inv.student_name}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {inv.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 font-mono tabular-nums">
                          Due: <strong>{inv.due_date}</strong> • Balance:{' '}
                          <strong className={isOverdue ? 'text-rose-700' : 'text-amber-800'}>
                            {formatCurrency(inv.outstanding_amount, university.currency)}
                          </strong>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          setActiveWorkspace('fees');
                          setActiveDocType('Fee Invoice');
                          setActiveDocId(inv.id);
                        }}
                        className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                          isOverdue
                            ? 'bg-rose-600 hover:bg-rose-700 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {currentRole === 'student' ? 'Pay Now' : 'Collect / View'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Subsection B: Statutory < 75% Attendance Shortage Alerts (Hidden for Accounts Officer) */}
            {currentRole !== 'accounts' && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <span>DU &lt;75% Attendance Shortage ({attendanceShortageStudents.length})</span>
                  <button
                    onClick={() => setActiveWorkspace('students')}
                    className="text-indigo-600 hover:underline font-semibold normal-case cursor-pointer"
                  >
                    Open Roll Call →
                  </button>
                </div>

                {attendanceShortageStudents.length === 0 ? (
                  <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>All enrolled students meet the 75% University of Delhi attendance norm.</span>
                  </div>
                ) : (
                  attendanceShortageStudents.map((stu) => (
                    <div
                      key={stu.id}
                      className="p-3 rounded-lg border border-rose-200 bg-rose-50/30 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={stu.photo_url}
                          alt={stu.name}
                          className="w-8 h-8 rounded-full object-cover border border-rose-300 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                            <span>{stu.name}</span>
                            <span className="text-[10px] font-mono text-rose-700 font-bold">
                              {(stu.attendance_rate ?? 0).toFixed(1)}%
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {stu.student_id} • {stu.program} (Min 75.0% required)
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          setActiveWorkspace('students');
                          setActiveDocType('Student');
                          setActiveDocId(stu.id);
                        }}
                        className="px-2.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        Inspect
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* FLAGSHIP FEATURE 3: NAAC Grade A+ / NIRF Institutional Excellence & Placement Analytics Suite (Hidden for Accounts Officer) */}
      {currentRole !== 'accounts' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300 shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
                    NAAC Grade A+ &amp; NIRF Institutional Excellence Benchmark
                  </h2>
                  <span className="text-[10px] font-mono uppercase font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30 px-2 py-0.5 rounded">
                    DBT Star College Status
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  National Assessment and Accreditation Council (NAAC) &amp; Ministry of Education NIRF India Rankings Telemetry
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 bg-white/10 p-1 rounded-lg border border-white/15 self-start md:self-center">
              <button
                onClick={() => setExcellenceTab('placements')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  excellenceTab === 'placements'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                Placement &amp; CTC Analytics
              </button>
              <button
                onClick={() => setExcellenceTab('naac')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  excellenceTab === 'naac'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                NAAC A+ Scorecard
              </button>
            </div>
          </div>

          {/* 4-Column National Ranking & Placement KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-200 border-b border-slate-200 bg-slate-50/60">
            <div className="p-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                NAAC Accreditation CGPA
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                3.42 / 4.00 (Grade A+)
              </div>
              <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                Top 3% Colleges in India
              </div>
            </div>

            <div className="p-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                NIRF All-India College Rank
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-indigo-900 mt-1">
                Rank #18 National
              </div>
              <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                Ministry of Education, Govt. of India
              </div>
            </div>

            <div className="p-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Campus Placement Package (CTC)
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-emerald-800 mt-1">
                ₹24.5 LPA High • ₹10.4 LPA Med
              </div>
              <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                95.2% Overall Placement Conversion
              </div>
            </div>

            <div className="p-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Research &amp; Faculty Ph.D. Ratio
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                96.4% Doctoral Faculty
              </div>
              <div className="text-[11px] text-indigo-700 font-medium mt-0.5">
                148 Scopus / Web of Science Papers (2026)
              </div>
            </div>
          </div>

          {/* Tab Content: Placement Analytics vs NAAC Criteria */}
          {excellenceTab === 'placements' ? (
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {placementStatsByDept.map((item) => (
                <div
                  key={item.dept}
                  className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{item.dept}</span>
                    <span className="text-xs font-mono font-bold tabular-nums text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                      {item.placedPct}% Placed
                    </span>
                  </div>

                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full"
                      style={{ width: `${item.placedPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1 font-mono tabular-nums">
                    <span>
                      Median: <strong className="text-slate-900">{item.medianLPA}</strong>
                    </span>
                    <span>
                      Highest: <strong className="text-emerald-700">{item.highestLPA}</strong>
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    Recruiters: <span className="text-slate-700 font-medium">{item.topRecruiters}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {naacCriteriaScores.map((crit) => (
                <div
                  key={crit.code}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-mono font-bold uppercase text-indigo-700">
                        {crit.code}
                      </span>
                      <h4 className="text-xs font-bold text-slate-900">{crit.name}</h4>
                    </div>
                    <span className="text-xs font-mono font-bold tabular-nums text-slate-900 bg-white border border-slate-200 px-2 py-1 rounded">
                      {crit.score}
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-600 h-full rounded-full"
                      style={{ width: `${crit.weight}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Community & Leadership Fast Bar (Hidden for Accounts Officer) */}
      {currentRole !== 'accounts' && (
        <div className="bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 rounded-xl p-4 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-4">
            <div className="flex -space-x-2 overflow-hidden shrink-0">
              {adminOfficers.slice(0, 3).map((adm) => (
                <img
                  key={adm.id}
                  src={adm.photo_url}
                  alt={adm.name}
                  className="w-10 h-10 rounded-full border-2 border-indigo-900 object-cover shadow-2xs"
                />
              ))}
            </div>
            <div>
              <h3 className="font-bold text-xs text-white flex items-center gap-2">
                Shivaji College Administration &amp; Student Photo Registry
                <span className="text-[10px] bg-amber-400/20 text-amber-300 border border-amber-400/30 px-2 py-0.2 rounded font-mono tabular-nums">
                  {adminOfficers.length} Executive Officers • {students.length} Students
                </span>
              </h3>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Review leadership dossiers, student digital ID badges, emergency contacts, and daily attendance records
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveWorkspace('faculty')}
              className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-3 py-1.5 rounded-lg border border-white/20 cursor-pointer transition-colors"
            >
              <Landmark className="w-3.5 h-3.5 text-amber-300" />
              <span>Administration Profiles</span>
            </button>
            <button
              onClick={() => setActiveWorkspace('students')}
              className="flex items-center gap-1.5 bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer transition-colors shadow-xs"
            >
              <IdCard className="w-3.5 h-3.5" />
              <span>Student Photo Cards</span>
            </button>
          </div>
        </div>
      )}

      {/* Bottom Section: Recent Tuition Statements (2 cols) + Role-Appropriate Right Column (1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Tuition Invoices Stream */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-2xs p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Student Fee Statements</h2>
              <p className="text-[11px] text-slate-500">Official bursar billings, tuition collections, and dues status</p>
            </div>
            <button
              onClick={() => setActiveWorkspace('fees')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
            >
              <span>All Statements</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {feeInvoices.slice(0, 5).map((inv) => (
              <div
                key={inv.id}
                onClick={() => {
                  setActiveWorkspace('fees');
                  setActiveDocType('Fee Invoice');
                  setActiveDocId(inv.id);
                }}
                className="py-3 flex items-center justify-between hover:bg-slate-50/70 px-2 rounded-lg transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                      <span className="font-mono">{inv.name}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                          inv.status === 'Paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : inv.status === 'Overdue'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-indigo-50 text-indigo-700'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {inv.student_name} • Due: <span className="font-mono">{inv.due_date}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs font-bold font-mono tabular-nums text-slate-900">
                    {formatCurrency(inv.grand_total, university.currency)}
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setPrintPreviewDoc({ type: 'Fee Invoice', data: inv });
                    }}
                    className="text-[11px] text-slate-400 hover:text-indigo-600 underline cursor-pointer"
                  >
                    Print Statement
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: For Accounts Officer show General Ledger & Fee Receipts Summary; for Academic/Admin show Course Capacity & Admissions */}
        {currentRole === 'accounts' ? (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Landmark className="w-4 h-4 text-indigo-600" />
                  <span>General Ledger Postings</span>
                </h2>
                <button
                  onClick={() => setActiveWorkspace('accounting')}
                  className="text-xs text-indigo-600 font-medium hover:underline cursor-pointer"
                >
                  Open GL →
                </button>
              </div>
              <div className="space-y-2.5">
                {ledgerEntries.slice(0, 4).map((gl) => (
                  <div
                    key={gl.id}
                    className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{gl.account}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {gl.voucher_no} · {gl.posting_date}
                      </div>
                    </div>
                    <div className="text-right font-mono font-bold shrink-0">
                      {gl.debit > 0 ? (
                        <span className="text-slate-900">Dr {formatCurrency(gl.debit, university.currency)}</span>
                      ) : (
                        <span className="text-emerald-700">Cr {formatCurrency(gl.credit, university.currency)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Recent Verified Fee Receipts</span>
                </h2>
                <button
                  onClick={() => setActiveWorkspace('fees')}
                  className="text-xs text-indigo-600 font-medium hover:underline cursor-pointer"
                >
                  All Receipts →
                </button>
              </div>
              <div className="space-y-2">
                {paymentReceipts.slice(0, 3).map((rec) => (
                  <div
                    key={rec.id}
                    className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50 flex items-center justify-between"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{rec.student_name}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {rec.receipt_no} • {rec.payment_method}
                      </div>
                    </div>
                    <span className="text-xs font-mono font-bold text-emerald-700">
                      {formatCurrency(rec.amount_paid, university.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* High Demand Course Seats */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  <span>Course Capacity Monitor</span>
                </h2>
                <button
                  onClick={() => setActiveWorkspace('academics')}
                  className="text-xs text-indigo-600 font-medium hover:underline cursor-pointer"
                >
                  Catalog
                </button>
              </div>

              <div className="space-y-3">
                {highDemandCourses.map((course) => {
                  const occupancy = calculateCourseOccupancy(course.enrolled_count, course.max_capacity);
                  const isFull = course.enrolled_count >= course.max_capacity;

                  return (
                    <div key={course.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold font-mono text-slate-900">{course.course_code}</span>
                        <span
                          className={`text-[10px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded ${
                            isFull ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {occupancy}% Filled
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">{course.course_name}</div>
                      <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isFull ? 'bg-rose-600' : 'bg-indigo-600'}`}
                          style={{ width: `${occupancy}%` }}
                        ></div>
                      </div>
                      <div className="flex items-center justify-between pt-1 text-[11px] font-mono tabular-nums">
                        <span className="text-slate-400">
                          {course.enrolled_count} / {course.max_capacity} Seats
                        </span>
                        {!isFull && (
                          <button
                            onClick={() => enrollStudentInCourse(course.id)}
                            className="text-[10px] font-sans text-indigo-600 hover:text-indigo-800 font-bold cursor-pointer"
                          >
                            + Enroll Student
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pending Admissions Applicants */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-emerald-600" />
                  <span>Admissions Queue</span>
                </h2>
                <button
                  onClick={() => setActiveWorkspace('students')}
                  className="text-xs text-indigo-600 font-medium hover:underline cursor-pointer"
                >
                  View Pipeline
                </button>
              </div>

              <div className="space-y-2">
                {pendingApplicants.slice(0, 3).map((app) => (
                  <div
                    key={app.id}
                    className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">{app.applicant_name}</div>
                      <div className="text-[10px] text-slate-500 truncate max-w-[150px]">
                        {app.program_applied} • GPA: <span className="font-mono">{app.prior_gpa}</span>
                      </div>
                    </div>
                    {app.status === 'Accepted' ? (
                      <button
                        onClick={() => admitApplicantToStudent(app.id)}
                        className="text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 rounded shadow-2xs cursor-pointer transition-colors"
                      >
                        Matriculate
                      </button>
                    ) : (
                      <span className="text-[10px] font-semibold text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                        {app.status}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* FLAGSHIP FEATURE 4: Principal Broadcast Circulars & Custom Deadline Creator Modal */}
      {showCreatorModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-indigo-600 text-white">
                  <Megaphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">
                    Principal Broadcast &amp; DU Deadline Studio
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Instantly syncs to the Navbar Notification Bell &amp; University Calendar
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCreatorModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateDeadlineOrCircular} className="p-5 space-y-4 text-xs">
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCreatorMode('deadline')}
                  className={`py-2 rounded-md font-bold transition-colors cursor-pointer ${
                    creatorMode === 'deadline'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Academic / Fee Deadline
                </button>
                <button
                  type="button"
                  onClick={() => setCreatorMode('circular')}
                  className={`py-2 rounded-md font-bold transition-colors cursor-pointer ${
                    creatorMode === 'circular'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Principal Broadcast Circular
                </button>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {creatorMode === 'circular' ? 'Official Circular Subject *' : 'Deadline / Exam Event Title *'}
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder={
                    creatorMode === 'circular'
                      ? 'e.g., Special Convocation & DU Centenary Scholarship Notice'
                      : 'e.g., Semester 5 Practical Examination & Lab Viva Schedule'
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-hidden focus:border-indigo-600"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {creatorMode === 'deadline' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Category</label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value as DeadlineCategory)}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-800 bg-white"
                    >
                      <option value="exam">DU Examination</option>
                      <option value="fee">Fee Cutoff</option>
                      <option value="academic">Academic / IA</option>
                      <option value="holiday">Gazetted Holiday</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Effective / Due Date *</label>
                  <input
                    type="date"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-800 bg-white"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Priority Level</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as 'critical' | 'high' | 'normal')}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-800 bg-white"
                  >
                    <option value="critical">Critical (Red Alert)</option>
                    <option value="high">High Priority</option>
                    <option value="normal">Standard Notice</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Target Department</label>
                  <select
                    value={formDepartment}
                    onChange={(e) => setFormDepartment(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-800 bg-white"
                  >
                    <option value="All Departments">All Departments (Campus-Wide)</option>
                    <option value="School of Computing">School of Computing</option>
                    <option value="School of Engineering">School of Engineering</option>
                    <option value="School of Life Sciences">School of Life Sciences</option>
                    <option value="School of Management">School of Management</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Venue / Digital Portal</label>
                  <input
                    type="text"
                    value={formVenue}
                    onChange={(e) => setFormVenue(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Detailed Instructions / Circular Body
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Provide instructions for students, faculty, and accounts officers..."
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-hidden focus:border-indigo-600"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreatorModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {creatorMode === 'circular' ? 'Broadcast to Campus Bell' : 'Publish DU Deadline'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

