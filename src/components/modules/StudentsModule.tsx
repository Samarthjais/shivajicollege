/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useERP } from '../../context/ERPContext';
import {
  Student,
  StudentApplicant,
  AdmissionStatus,
  AttendanceStatus,
  AttendanceRecord,
  ClassAllocation,
  AcademicStructureMode,
} from '../../types/erp';
import { formatCurrency, calculateAttendanceRate, summarizeAttendance } from '../../utils/erpCalculations';
import {
  resolveProfessorAssignedAllocations,
  computeDependentAttendanceFilterCascade,
  filterStudentsForAttendanceAllocation,
  filterStudentsByGlobalSearch,
  detectClassAllocationConflicts,
  computeProfessorWorkloadSummary,
  autoEnrollCohortStudentsForAllocation,
} from '../../services/studentPortalGovernance';
import {
  Users,
  Plus,
  Search,
  GraduationCap,
  Award,
  ArrowRight,
  UserCheck,
  Mail,
  Phone,
  BookOpen,
  Building,
  Calendar,
  CheckCircle2,
  Clock,
  XCircle,
  ShieldAlert,
  Camera,
  IdCard,
  Printer,
  Edit3,
  QrCode,
  Sparkles,
  Download,
  FileSpreadsheet,
  FileText,
  Check,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  User,
  Filter,
  Settings,
  Layers,
  Trash2,
} from 'lucide-react';
import { exportReportToCSV, exportReportToPDF } from '../../utils/reportExport';
import { FeatureUnavailableBanner } from '../common/FeatureUnavailableBanner';

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400&auto=format&fit=crop&q=80',
];

export const StudentsModule: React.FC = () => {
  const {
    students,
    applicants,
    programs,
    courses,
    faculty,
    university,
    attendanceRecords,
    createStudent,
    createApplicant,
    updateApplicantStatus,
    admitApplicantToStudent,
    markAttendance,
    bulkMarkAttendance,
    upsertClassAllocation,
    toggleClassAllocationActive,
    deleteClassAllocation,
    updateStudentSubjectCategory,
    updateStudentPhoto,
    updateStudentProfile,
    currentRole,
    activeStaffProfile,
    canEditOverall,
    canMarkAttendance,
    canEditStudentProfile,
    activeStudentId,
    currentStudent,
    activeModuleSubTab,
    setActiveModuleSubTab,
    serverDateIST,
    classAllocations,
    attendanceCorrections,
    photoApprovals,
    auditLogs,
    lockAttendanceSession,
    requestAttendanceCorrection,
    reviewAttendanceCorrection,
    submitStudentPhotoForApproval,
    reviewStudentPhotoApproval,
    canApproveStudentPhoto,
    isFeatureEnabled,
    isFeatureVisible,
  } = useERP();

  const [activeTabState, setActiveTabState] = useState<'directory' | 'attendance' | 'photos' | 'admissions'>(() => {
    if (
      activeModuleSubTab === 'directory' ||
      activeModuleSubTab === 'attendance' ||
      activeModuleSubTab === 'photos' ||
      activeModuleSubTab === 'admissions'
    ) {
      return activeModuleSubTab;
    }
    return 'directory';
  });

  useEffect(() => {
    if (
      activeModuleSubTab === 'directory' ||
      activeModuleSubTab === 'attendance' ||
      activeModuleSubTab === 'photos' ||
      activeModuleSubTab === 'admissions'
    ) {
      setActiveTabState(activeModuleSubTab);
    }
  }, [activeModuleSubTab]);

  const activeTab = activeTabState;
  const setActiveTab = (tab: 'directory' | 'attendance' | 'photos' | 'admissions') => {
    setActiveTabState(tab);
    setActiveModuleSubTab(tab);
  };
  const [searchFilter, setSearchFilter] = useState('');
  const [programFilter, setProgramFilter] = useState<string>('All');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [enrollmentStatusFilter, setEnrollmentStatusFilter] = useState<string>('All');

  const availableDepartments = useMemo(() => {
    const deptSet = new Set<string>();
    students.forEach((s) => {
      if (s.department) deptSet.add(s.department.trim());
    });
    programs.forEach((p) => {
      if (p.department) deptSet.add(p.department.trim());
    });
    courses.forEach((c) => {
      if (c.department) deptSet.add(c.department.trim());
    });
    return Array.from(deptSet).sort();
  }, [students, programs, courses]);

  const availableEnrollmentStatuses = useMemo(() => {
    const baseStatuses = ['Enrolled', 'On Leave', 'Graduated', 'Dropped'];
    const statusSet = new Set<string>(baseStatuses);
    students.forEach((s) => {
      const st = (s.enrollment_status || s.status || '').trim();
      if (st) statusSet.add(st);
    });
    return Array.from(statusSet);
  }, [students]);

  const hasActiveGlobalFilters =
    searchFilter.trim() !== '' ||
    departmentFilter !== 'All' ||
    enrollmentStatusFilter !== 'All' ||
    programFilter !== 'All';

  const handleResetGlobalFilters = () => {
    setSearchFilter('');
    setDepartmentFilter('All');
    setEnrollmentStatusFilter('All');
    setProgramFilter('All');
  };

  // 8-Level Dependent Professor Attendance Filter States (Synchronised with Central Student-Course Records)
  // 1. Course | 2. Academic Year | 3. Year of Study | 4. Semester | 5. Department | 6. Section / Class | 7. Subject | 8. Attendance Date
  const [attendanceProgramId, setAttendanceProgramId] = useState<string>('');
  const [attendanceProgram, setAttendanceProgram] = useState<string>('');
  const [attendanceAcademicYear, setAttendanceAcademicYear] = useState<string>('2026-2027');
  const [attendanceYearOfStudy, setAttendanceYearOfStudy] = useState<string>('');
  const [attendanceSemester, setAttendanceSemester] = useState<string>('');
  const [attendanceDepartment, setAttendanceDepartment] = useState<string>('');
  const [attendanceSection, setAttendanceSection] = useState<string>('');
  const [attendanceCourseId, setAttendanceCourseId] = useState<string>(courses[0]?.id || 'crs-1');
  const [attendanceDate, setAttendanceDate] = useState<string>(serverDateIST || new Date().toISOString().split('T')[0]);
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<string>('ALL');
  const [enrolmentCategoryFilter, setEnrolmentCategoryFilter] = useState<'ALL' | 'Core' | 'Elective'>('ALL');
  const [remarksState, setRemarksState] = useState<{ [key: string]: string }>({});
  const [attendanceBannerMsg, setAttendanceBannerMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Principal & Admin Class Allocation Manager Modal State
  const canManageClassAllocations =
    currentRole === 'super_admin' ||
    currentRole === 'principal' ||
    currentRole === 'college_admin' ||
    currentRole === 'hod';
  const canManageEnrolmentCategory =
    currentRole === 'super_admin' ||
    currentRole === 'principal' ||
    currentRole === 'college_admin';
  const [showAllocationModal, setShowAllocationModal] = useState(false);
  const [allocModalSubView, setAllocModalSubView] = useState<'allocations' | 'workload' | 'audit'>('allocations');
  const [editingAllocationId, setEditingAllocationId] = useState<string | null>(null);
  const [allocCourseId, setAllocCourseId] = useState<string>(courses[0]?.id || 'crs-1');
  const [allocProfessorId, setAllocProfessorId] = useState<string>(faculty[0]?.faculty_id || 'FAC-1001');
  const [allocAcademicYear, setAllocAcademicYear] = useState<string>('2026-2027');
  const [allocProgram, setAllocProgram] = useState<string>(programs[0]?.name || 'B.S. in Computer Science & Artificial Intelligence');
  const [allocStructure, setAllocStructure] = useState<AcademicStructureMode>('semester');
  const [allocYearOfStudy, setAllocYearOfStudy] = useState<string>('3rd Year');
  const [allocSemester, setAllocSemester] = useState<string>('Semester 5 (Junior)');
  const [allocSection, setAllocSection] = useState<string>('Section A');
  const [allocSubjectCategory, setAllocSubjectCategory] = useState<'Core' | 'Elective'>('Core');
  const [allocRoom, setAllocRoom] = useState<string>('Turing Hall 204');
  const [allocSchedule, setAllocSchedule] = useState<string>('Mon / Wed 10:00 - 11:30 AM');
  const [allocAutoEnrollCohort, setAllocAutoEnrollCohort] = useState<boolean>(true);
  const [allocIgnoreConflicts, setAllocIgnoreConflicts] = useState<boolean>(false);

  // Backdated Attendance Correction Request Modal State
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [correctionStudentId, setCorrectionStudentId] = useState<string>(students[0]?.student_id || '');
  const [correctionCourseId, setCorrectionCourseId] = useState<string>(courses[0]?.id || 'crs-1');
  const [correctionDate, setCorrectionDate] = useState<string>('2026-10-24');
  const [correctionStatus, setCorrectionStatus] = useState<AttendanceStatus>('Present');
  const [correctionReason, setCorrectionReason] = useState<string>('');

  // Photo & ID Card tab states
  const [photoViewMode, setPhotoViewMode] = useState<'cards' | 'badges'>('cards');
  const [selectedStudentForIdCard, setSelectedStudentForIdCard] = useState<Student | null>(null);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [editPhotoMimeType, setEditPhotoMimeType] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [editPhotoSizeBytes, setEditPhotoSizeBytes] = useState<number>(180 * 1024);
  const [editPhotoFileName, setEditPhotoFileName] = useState<string>('campus_portrait.jpg');
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [editBio, setEditBio] = useState('');
  const [editEmergencyName, setEditEmergencyName] = useState('');
  const [editEmergencyRelation, setEditEmergencyRelation] = useState('');
  const [editEmergencyPhone, setEditEmergencyPhone] = useState('');

  // Principal-level overall edits
  const [editName, setEditName] = useState('');
  const [editProgram, setEditProgram] = useState('');
  const [editGPA, setEditGPA] = useState<number>(3.8);
  const [editStanding, setEditStanding] = useState<Student['standing']>('Good Standing');
  const [editSemester, setEditSemester] = useState('');
  const [editDepartment, setEditDepartment] = useState('');

  // New Student Enrollment Modal
  const [showNewStudentModal, setShowNewStudentModal] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentEmail, setNewStudentEmail] = useState('');
  const [newStudentPhone, setNewStudentPhone] = useState('');
  const [newStudentProgram, setNewStudentProgram] = useState(programs[0]?.name || '');
  const [newStudentSemester, setNewStudentSemester] = useState('Semester 1 (Freshman)');
  const [newStudentGPA, setNewStudentGPA] = useState(3.8);

  // New Applicant Modal
  const [showNewApplicantModal, setShowNewApplicantModal] = useState(false);
  const [appName, setAppName] = useState('');
  const [appEmail, setAppEmail] = useState('');
  const [appPhone, setAppPhone] = useState('');
  const [appProgram, setAppProgram] = useState(programs[0]?.name || '');
  const [appPriorGPA, setAppPriorGPA] = useState(3.85);
  const [appTestScore, setAppTestScore] = useState('SAT 1510');
  const [appNotes, setAppNotes] = useState('');

  // Filtered Students for Directory & Photos (Strictly isolated to currentStudent when logged in as a student)
  const filteredStudents = useMemo(() => {
    return filterStudentsByGlobalSearch({
      students,
      actorRole: currentRole,
      activeStudentId,
      currentStudentId: currentStudent?.student_id || currentStudent?.id,
      searchQuery: searchFilter,
      departmentFilter,
      enrollmentStatusFilter,
      programFilter,
    });
  }, [
    students,
    searchFilter,
    departmentFilter,
    enrollmentStatusFilter,
    programFilter,
    currentRole,
    activeStudentId,
    currentStudent,
  ]);

  // 1. Resolve Only Officially Assigned Class Allocations for the Authenticated Professor / Role
  const assignedProfessorAllocations = useMemo(() => {
    if (currentRole === 'student' || currentRole === 'parent') {
      return classAllocations.filter((a) => a.active !== false);
    }
    return resolveProfessorAssignedAllocations({
      actorRole: currentRole,
      actorStaffId: activeStaffProfile.staffId,
      actorDepartment: activeStaffProfile.department,
      classAllocations,
    });
  }, [classAllocations, currentRole, activeStaffProfile]);

  // 2. Compute 8-Level Dependent Filter Cascade in Strict Order (1 -> 8) from Central Course & Uploaded Student Records
  const attendanceFilterCascade = useMemo(() => {
    return computeDependentAttendanceFilterCascade({
      assignedAllocations: assignedProfessorAllocations,
      currentSelection: {
        programId: attendanceProgramId,
        program: attendanceProgram,
        academicYear: attendanceAcademicYear,
        yearOfStudy: attendanceYearOfStudy,
        semester: attendanceSemester,
        department: attendanceDepartment,
        section: attendanceSection,
        subjectId: attendanceCourseId,
        attendanceDate,
      },
      defaultDateIST: serverDateIST,
    });
  }, [
    assignedProfessorAllocations,
    attendanceProgramId,
    attendanceProgram,
    attendanceAcademicYear,
    attendanceYearOfStudy,
    attendanceSemester,
    attendanceDepartment,
    attendanceSection,
    attendanceCourseId,
    attendanceDate,
    serverDateIST,
  ]);

  // Keep dependent filter states synchronized whenever a parent filter or class allocation changes
  useEffect(() => {
    const resolved = attendanceFilterCascade.resolvedSelection;
    if (resolved.programId && resolved.programId !== attendanceProgramId) {
      setAttendanceProgramId(resolved.programId);
    }
    if (resolved.program && resolved.program !== attendanceProgram) {
      setAttendanceProgram(resolved.program);
    }
    if (resolved.academicYear && resolved.academicYear !== attendanceAcademicYear) {
      setAttendanceAcademicYear(resolved.academicYear);
    }
    if (resolved.yearOfStudy && resolved.yearOfStudy !== attendanceYearOfStudy) {
      setAttendanceYearOfStudy(resolved.yearOfStudy);
    }
    if (resolved.semester && resolved.semester !== attendanceSemester) {
      setAttendanceSemester(resolved.semester);
    }
    if (resolved.department && resolved.department !== attendanceDepartment) {
      setAttendanceDepartment(resolved.department);
    }
    if (resolved.section && resolved.section !== attendanceSection) {
      setAttendanceSection(resolved.section);
    }
    if (resolved.subjectId && resolved.subjectId !== attendanceCourseId) {
      setAttendanceCourseId(resolved.subjectId);
    }
  }, [
    attendanceFilterCascade.resolvedSelection,
    attendanceProgramId,
    attendanceProgram,
    attendanceAcademicYear,
    attendanceYearOfStudy,
    attendanceSemester,
    attendanceDepartment,
    attendanceSection,
    attendanceCourseId,
  ]);

  const activeMatchedAllocation = attendanceFilterCascade.matchedAllocation;

  // Quick-select preset handler to jump directly to a specific assigned ClassAllocation
  const handleSelectAssignedClassPreset = (alloc: ClassAllocation) => {
    setAttendanceProgramId(alloc.program_id || '');
    setAttendanceProgram(alloc.program);
    setAttendanceAcademicYear(alloc.academic_year);
    setAttendanceYearOfStudy(alloc.year_of_study || '3rd Year');
    setAttendanceSemester(alloc.semester);
    setAttendanceDepartment(alloc.department || '');
    setAttendanceSection(alloc.section);
    setAttendanceCourseId(alloc.course_id);
  };

  // 3. Authoritative Student Roster Filtered Strictly by All 6 Academic Dimensions + Global Search, Department & Enrollment Status
  const attendanceScopedRoster = useMemo(() => {
    if (currentRole === 'student') {
      return currentStudent ? [currentStudent] : [];
    }
    return filterStudentsForAttendanceAllocation({
      students,
      allocation: activeMatchedAllocation,
      searchQuery: searchFilter,
      departmentFilter,
      enrollmentStatusFilter,
    });
  }, [
    students,
    activeMatchedAllocation,
    searchFilter,
    departmentFilter,
    enrollmentStatusFilter,
    currentRole,
    currentStudent,
  ]);

  // Server-side validation call whenever the 7-level filter selection changes on the Attendance tab
  useEffect(() => {
    if (activeTab !== 'attendance' || currentRole === 'student' || !activeMatchedAllocation) return;
    void fetch('/api/attendance/filter-roster', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorRole: currentRole,
        actorStaffId: activeStaffProfile.staffId,
        actorDepartment: activeStaffProfile.department,
        selection: attendanceFilterCascade.resolvedSelection,
        classAllocations,
        students,
      }),
    }).catch(() => {});
  }, [
    activeTab,
    currentRole,
    activeStaffProfile,
    activeMatchedAllocation,
    attendanceFilterCascade.resolvedSelection,
    classAllocations,
    students,
  ]);

  // Attendance Records for current date, selected subject, and matched class cohort
  const currentAttendanceSession = useMemo(() => {
    const rosterIds = new Set(attendanceScopedRoster.map((s) => s.student_id));
    return attendanceRecords.filter((r) => {
      const matchesDate = r.date === attendanceDate;
      const matchesCourse =
        currentRole === 'student'
          ? attendanceCourseId === 'ALL' || r.course_id === attendanceCourseId
          : r.course_id === (activeMatchedAllocation?.course_id || attendanceCourseId);
      const matchesRoster = currentRole === 'student' ? rosterIds.has(r.student_id) : rosterIds.has(r.student_id);
      return matchesDate && matchesCourse && matchesRoster;
    });
  }, [attendanceRecords, attendanceDate, attendanceCourseId, activeMatchedAllocation, attendanceScopedRoster, currentRole]);

  // Attendance Stats for the current date & selection
  const attendanceStats = useMemo(() => {
    return summarizeAttendance(currentAttendanceSession);
  }, [currentAttendanceSession]);

  // Base student list mapped with attendance status and Core/Elective subject enrolment badge (O(1) Map lookup for 1,000+ students)
  const baseStudentsWithAttendance = useMemo(() => {
    const sessionRecordByStudentId = new Map<string, AttendanceRecord>();
    for (const r of currentAttendanceSession) {
      sessionRecordByStudentId.set(r.student_id, r);
    }
    const targetCourseId = activeMatchedAllocation?.course_id || attendanceCourseId;
    const targetCourseCode = activeMatchedAllocation?.course_code;

    return attendanceScopedRoster.map((stu) => {
      const record = sessionRecordByStudentId.get(stu.student_id);
      const matchedSubjectEnrolment = (stu.enrolled_subjects || []).find(
        (sub) => sub.course_id === targetCourseId || (targetCourseCode && sub.course_code === targetCourseCode)
      );
      const subjectCategory: 'Core' | 'Elective' =
        matchedSubjectEnrolment?.category || activeMatchedAllocation?.subject_category || 'Core';
      return {
        student: stu,
        record,
        status: record?.status || null,
        remarks: remarksState[stu.student_id] ?? (record?.remarks || ''),
        subjectCategory,
        matchedSubjectEnrolment,
      };
    });
  }, [
    attendanceScopedRoster,
    currentAttendanceSession,
    activeMatchedAllocation,
    attendanceCourseId,
    remarksState,
  ]);

  // Core vs Elective Enrolment Breakdown for the current class session
  const enrolmentCategoryBreakdown = useMemo(() => {
    const coreItems = baseStudentsWithAttendance.filter((i) => i.subjectCategory === 'Core');
    const electiveItems = baseStudentsWithAttendance.filter((i) => i.subjectCategory === 'Elective');
    const presentCore = coreItems.filter((i) => i.status === 'Present' || i.status === 'Late').length;
    const presentElective = electiveItems.filter((i) => i.status === 'Present' || i.status === 'Late').length;
    return {
      totalCore: coreItems.length,
      presentCore,
      absentCore: coreItems.filter((i) => i.status === 'Absent').length,
      totalElective: electiveItems.length,
      presentElective,
      absentElective: electiveItems.filter((i) => i.status === 'Absent').length,
    };
  }, [baseStudentsWithAttendance]);

  // Filtered student list by both Attendance Status and Core/Elective Enrolment Category
  const studentsWithAttendance = useMemo(() => {
    return baseStudentsWithAttendance.filter((item) => {
      if (enrolmentCategoryFilter !== 'ALL' && item.subjectCategory !== enrolmentCategoryFilter) {
        return false;
      }
      if (attendanceStatusFilter === 'ALL') return true;
      if (attendanceStatusFilter === 'UNMARKED') return item.status === null;
      return item.status === attendanceStatusFilter;
    });
  }, [baseStudentsWithAttendance, enrolmentCategoryFilter, attendanceStatusFilter]);

  // Real-time Conflict Detection & Cohort Preview for the Principal Class Allocation Modal
  const liveModalCandidateAllocation = useMemo<ClassAllocation>(() => {
    const selectedCourse = courses.find((c) => c.id === allocCourseId) || courses[0];
    const selectedFaculty = faculty.find((f) => f.faculty_id === allocProfessorId) || faculty[0];
    const resolvedSem = allocStructure === 'annual' ? 'Annual Term' : allocSemester;
    return {
      id: editingAllocationId || 'preview-candidate',
      allocation_code: editingAllocationId
        ? classAllocations.find((a) => a.id === editingAllocationId)?.allocation_code || 'ALLOC-EDIT'
        : 'ALLOC-PREVIEW',
      course_id: allocCourseId,
      course_code: selectedCourse?.course_code || 'CS-301',
      course_name: selectedCourse?.course_name || 'Assigned Subject',
      subject: selectedCourse?.course_name || 'Assigned Subject',
      subject_category: allocSubjectCategory,
      department: selectedCourse?.department || selectedFaculty?.department || 'School of Computing',
      program: allocProgram,
      academic_year: allocAcademicYear,
      year_of_study: allocYearOfStudy,
      semester: resolvedSem,
      section: allocSection,
      academic_structure: allocStructure,
      professor_id: allocProfessorId,
      professor_name: selectedFaculty?.name || selectedCourse?.instructor || 'Assigned Professor',
      room: allocRoom,
      schedule: allocSchedule,
      active: true,
    };
  }, [
    courses,
    faculty,
    allocCourseId,
    allocProfessorId,
    allocStructure,
    allocSemester,
    editingAllocationId,
    classAllocations,
    allocSubjectCategory,
    allocProgram,
    allocAcademicYear,
    allocYearOfStudy,
    allocSection,
    allocRoom,
    allocSchedule,
  ]);

  const liveModalConflicts = useMemo(() => {
    return detectClassAllocationConflicts({
      candidate: liveModalCandidateAllocation,
      existingAllocations: classAllocations,
    });
  }, [liveModalCandidateAllocation, classAllocations]);

  const matchingCohortPreview = useMemo(() => {
    return autoEnrollCohortStudentsForAllocation({
      students,
      allocation: liveModalCandidateAllocation,
    });
  }, [students, liveModalCandidateAllocation]);

  const professorWorkloadSummaries = useMemo(() => {
    return computeProfessorWorkloadSummary(classAllocations);
  }, [classAllocations]);

  const allocationAuditTrail = useMemo(() => {
    return (auditLogs || []).filter(
      (log) =>
        log.module === 'Attendance Governance' ||
        log.action.includes('CLASS_ALLOCATION') ||
        log.action.includes('STUDENT_SUBJECT_CATEGORY')
    );
  }, [auditLogs]);

  const handleCreateStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditOverall) return;
    if (!newStudentName) return;

    createStudent({
      student_id: `STU-2026-${String(students.length + 1001).padStart(4, '0')}`,
      name: newStudentName,
      email: newStudentEmail || `${newStudentName.toLowerCase().replace(/\s+/g, '.')}@shivaji.du.ac.in`,
      phone: newStudentPhone || '+91 98100 12345',
      program: newStudentProgram,
      department: 'Department of Computer Science',
      semester: newStudentSemester,
      status: 'Enrolled',
      standing: newStudentGPA >= 3.8 ? 'Dean’s List' : 'Good Standing',
      gpa: newStudentGPA,
      credits_completed: 0,
      advisor: 'Faculty Academic Advisor',
      dorm_room: 'Shivaji Hostel Block-A',
      joined_date: new Date().toISOString().split('T')[0],
      photo_url: AVATAR_PRESETS[Math.floor(Math.random() * AVATAR_PRESETS.length)],
      bio: 'Enrolled undergraduate scholar pursuing academic excellence at Shivaji College.',
      emergency_contact: {
        name: 'Parent / Guardian Contact',
        relation: 'Family',
        phone: '+91 98100 54321',
      },
      attendance_rate: 100,
    });

    setShowNewStudentModal(false);
    setNewStudentName('');
    setNewStudentEmail('');
    setNewStudentPhone('');
  };

  const handleCreateApplicant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditOverall) return;
    if (!appName) return;

    createApplicant({
      applicant_name: appName,
      email: appEmail || `${appName.toLowerCase().replace(/\s+/g, '.')}@gmail.com`,
      phone: appPhone || '+91 98100 23456',
      program_applied: appProgram,
      prior_gpa: appPriorGPA,
      sat_act_score: appTestScore,
      status: 'Applied',
      notes: appNotes || 'Prospective applicant for admission to Shivaji College.',
    });

    setShowNewApplicantModal(false);
    setAppName('');
    setAppEmail('');
    setAppPhone('');
    setAppNotes('');
  };

  // Mark attendance for an individual student (strictly scoped to the 7-level matched ClassAllocation)
  const handleMarkStudent = (student: Student, status: AttendanceStatus) => {
    if (!canMarkAttendance) return;
    if (!activeMatchedAllocation) {
      setAttendanceBannerMsg({
        type: 'error',
        text: 'Attendance submission blocked: No officially assigned class matches the selected 7-level filters.',
      });
      return;
    }
    if (attendanceDate !== serverDateIST) {
      setAttendanceBannerMsg({
        type: 'error',
        text: `Backdated or future attendance (${attendanceDate}) cannot be marked directly. Today's official server date is ${serverDateIST}. Use "Request Backdated Correction" for Principal approval.`,
      });
      return;
    }

    const courseId = activeMatchedAllocation.course_id;
    const courseName = `${activeMatchedAllocation.course_code} ${activeMatchedAllocation.course_name}`;
    const currentRemarks = remarksState[student.student_id] ?? '';

    markAttendance(
      {
        student_id: student.student_id,
        student_name: student.name,
        roll_number: student.roll_number,
        course_id: courseId,
        course_name: courseName,
        subject_id: activeMatchedAllocation.course_id,
        subject_code: activeMatchedAllocation.course_code,
        allocation_id: activeMatchedAllocation.id,
        program: activeMatchedAllocation.program,
        academic_year: activeMatchedAllocation.academic_year,
        year_of_study: activeMatchedAllocation.year_of_study,
        semester: activeMatchedAllocation.semester,
        section: activeMatchedAllocation.section,
        date: attendanceDate,
        status,
        remarks: currentRemarks || undefined,
        marked_by: activeStaffProfile.name || 'Course Faculty Instructor',
      },
      activeMatchedAllocation
    );
    setAttendanceBannerMsg({
      type: 'success',
      text: `Recorded ${status} for ${student.name} (${student.student_id}) in ${activeMatchedAllocation.course_code} [${activeMatchedAllocation.academic_year} · ${activeMatchedAllocation.year_of_study} · ${activeMatchedAllocation.semester} · ${activeMatchedAllocation.section}] on ${attendanceDate}.`,
    });
  };

  // Bulk mark all verified students in the active 7-level class filter
  const handleBulkMark = (status: AttendanceStatus) => {
    if (!canMarkAttendance) return;
    if (!activeMatchedAllocation) {
      setAttendanceBannerMsg({
        type: 'error',
        text: 'Bulk attendance blocked: Please select a valid assigned class across all 7 filters.',
      });
      return;
    }
    if (attendanceDate !== serverDateIST) {
      setAttendanceBannerMsg({
        type: 'error',
        text: `Bulk marking is restricted to today's official class date (${serverDateIST}). Selected date (${attendanceDate}) requires a Principal-authorized correction request.`,
      });
      return;
    }
    const courseId = activeMatchedAllocation.course_id;
    const courseName = `${activeMatchedAllocation.course_code} ${activeMatchedAllocation.course_name}`;

    bulkMarkAttendance(
      attendanceDate,
      courseId,
      courseName,
      status,
      activeMatchedAllocation,
      attendanceScopedRoster
    );
    setAttendanceBannerMsg({
      type: 'success',
      text: `Bulk marked ${attendanceScopedRoster.length} enrolled students as ${status} for ${courseName} (${activeMatchedAllocation.year_of_study} · ${activeMatchedAllocation.semester} · ${activeMatchedAllocation.section}) on ${attendanceDate}.`,
    });
  };

  const handleStartInlineEditAllocation = (alloc: ClassAllocation) => {
    setEditingAllocationId(alloc.id);
    setAllocCourseId(alloc.course_id);
    setAllocProfessorId(alloc.professor_id);
    setAllocAcademicYear(alloc.academic_year || '2026-2027');
    setAllocProgram(alloc.program);
    setAllocStructure(alloc.academic_structure || 'semester');
    setAllocYearOfStudy(alloc.year_of_study || '3rd Year');
    setAllocSemester(alloc.semester);
    setAllocSection(alloc.section || 'Section A');
    setAllocSubjectCategory(alloc.subject_category || 'Core');
    setAllocRoom(alloc.room || 'Turing Hall 204');
    setAllocSchedule(alloc.schedule || 'Mon / Wed 10:00 - 11:30 AM');
    setAllocIgnoreConflicts(false);
    setAllocModalSubView('allocations');
  };

  const handleResetAllocationForm = () => {
    setEditingAllocationId(null);
    setAllocIgnoreConflicts(false);
  };

  const handleSaveClassAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageClassAllocations) return;
    const selectedCourse = courses.find((c) => c.id === allocCourseId) || courses[0];
    const selectedFaculty = faculty.find((f) => f.faculty_id === allocProfessorId) || faculty[0];
    const resolvedSem = allocStructure === 'annual' ? 'Annual Term' : allocSemester;
    const existingRecord = editingAllocationId
      ? classAllocations.find((a) => a.id === editingAllocationId)
      : undefined;

    const created = await upsertClassAllocation(
      {
        id: editingAllocationId || undefined,
        allocation_code: existingRecord?.allocation_code,
        course_id: allocCourseId,
        course_code: selectedCourse?.course_code || 'CS-301',
        course_name: selectedCourse?.course_name || 'Assigned Subject',
        subject: selectedCourse?.course_name || 'Assigned Subject',
        subject_category: allocSubjectCategory,
        department: selectedCourse?.department || selectedFaculty?.department || 'School of Computing',
        program: allocProgram,
        academic_year: allocAcademicYear,
        year_of_study: allocYearOfStudy,
        semester: resolvedSem,
        section: allocSection,
        academic_structure: allocStructure,
        professor_id: allocProfessorId,
        professor_name: selectedFaculty?.name || selectedCourse?.instructor || 'Assigned Professor',
        room: allocRoom,
        schedule: allocSchedule,
        active: existingRecord ? existingRecord.active : true,
      },
      {
        autoEnrollCohort: allocAutoEnrollCohort,
        ignoreConflicts: allocIgnoreConflicts,
      }
    );

    if (created) {
      if (created.active !== false) {
        handleSelectAssignedClassPreset(created);
      }
      setAttendanceBannerMsg({
        type: 'info',
        text: `Class allocation ${created.allocation_code} ${editingAllocationId ? 'updated' : 'created'} in real time: ${created.professor_name} assigned to ${created.course_code} (${created.subject_category || 'Core'}) [${created.academic_year} · ${created.program} · ${created.year_of_study} · ${created.semester} · ${created.section}].`,
      });
      setEditingAllocationId(null);
      setAllocIgnoreConflicts(false);
    }
  };

  const handleToggleStudentEnrolmentCategory = async (
    student: Student,
    currentCategory: 'Core' | 'Elective'
  ) => {
    if (!canManageEnrolmentCategory) return;
    const nextCategory: 'Core' | 'Elective' = currentCategory === 'Core' ? 'Elective' : 'Core';
    const targetCourseId = activeMatchedAllocation?.course_id || attendanceCourseId;
    const ok = await updateStudentSubjectCategory(student.student_id, targetCourseId, nextCategory, {
      course_code: activeMatchedAllocation?.course_code,
      course_name: activeMatchedAllocation?.course_name,
      academic_year: activeMatchedAllocation?.academic_year || attendanceAcademicYear,
      year_of_study: activeMatchedAllocation?.year_of_study || attendanceYearOfStudy,
      semester: activeMatchedAllocation?.semester || attendanceSemester,
      section: activeMatchedAllocation?.section || attendanceSection,
    });
    if (ok) {
      setAttendanceBannerMsg({
        type: 'info',
        text: `Updated ${student.name} (${student.student_id}) enrolment badge in ${activeMatchedAllocation?.course_code || targetCourseId} from ${currentCategory} Subject to ${nextCategory} Subject.`,
      });
    }
  };

  const handleRequestCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.student_id === correctionStudentId || s.id === correctionStudentId) || students[0];
    if (!stu && !correctionStudentId.trim()) {
      setAttendanceBannerMsg({ type: 'error', text: 'Please select or enter a valid enrolled Student ID for attendance correction.' });
      return;
    }
    const crs = courses.find((c) => c.id === correctionCourseId || c.course_code === correctionCourseId) || courses[0];
    const existingRec = attendanceRecords.find(
      (r) =>
        (r.student_id === correctionStudentId || r.student_id === stu?.id) &&
        (r.course_id === correctionCourseId || r.course_name.includes(crs?.course_code || '')) &&
        r.date === correctionDate
    );
    const res = await requestAttendanceCorrection({
      student_id: stu?.student_id || correctionStudentId,
      student_name: stu?.name || correctionStudentId,
      course_id: crs?.id || correctionCourseId,
      course_code: crs?.course_code || 'CS-301',
      course_name: crs ? `${crs.course_code} ${crs.course_name}` : 'Course Session',
      class_date: correctionDate,
      old_status: existingRec?.status || 'Absent',
      new_status: correctionStatus,
      reason: correctionReason,
    });
    if (!res) {
      setAttendanceBannerMsg({ type: 'error', text: 'Could not submit attendance correction. Please check justification (min 10 chars) and permissions.' });
      return;
    }
    setAttendanceBannerMsg({
      type: 'info',
      text: `Backdated attendance correction request (${res.correction_code}) submitted for Principal approval (${correctionStudentId} on ${correctionDate}).`,
    });
    setShowCorrectionModal(false);
    setCorrectionReason('');
  };

  // Export active student view (Directory, Attendance, or Admissions) to CSV or PDF
  const handleExportStudentsReport = (format: 'csv' | 'pdf') => {
    if (activeTab === 'attendance') {
      const headers = [
        'Student ID',
        'Roll Number',
        'Student Name',
        'Academic Year',
        'Programme',
        'Year of Study',
        'Semester / Term',
        'Section',
        'Subject',
        'Enrolment Category (Core/Elective)',
        'Attendance Date',
        'Status',
        'Remarks',
        'Cumulative Attendance %',
      ];
      const rows = studentsWithAttendance.map((item) => [
        item.student.student_id,
        item.student.roll_number || 'N/A',
        item.student.name,
        activeMatchedAllocation?.academic_year || item.student.academic_year || attendanceAcademicYear,
        activeMatchedAllocation?.program || item.student.program,
        activeMatchedAllocation?.year_of_study || item.student.year_of_study || attendanceYearOfStudy,
        activeMatchedAllocation?.semester || item.student.semester,
        activeMatchedAllocation?.section || item.student.section || attendanceSection,
        activeMatchedAllocation
          ? `${activeMatchedAllocation.course_code}: ${activeMatchedAllocation.course_name}`
          : attendanceCourseId,
        `${item.subjectCategory} Subject`,
        attendanceDate,
        item.status || 'Unmarked',
        item.remarks || '',
        `${item.student.attendance_rate ?? 100}%`,
      ]);
      if (format === 'csv') {
        exportReportToCSV({
          filename: `Student_Attendance_${activeMatchedAllocation?.course_code || 'RollCall'}_${activeMatchedAllocation?.section?.replace(/\s+/g, '') || 'SecA'}_${attendanceDate}`,
          headers,
          rows,
        });
      } else {
        exportReportToPDF({
          filename: `Student_Attendance_${activeMatchedAllocation?.course_code || 'RollCall'}_${attendanceDate}`,
          title: `Official Lecture Attendance Register (${attendanceDate})`,
          subtitle: activeMatchedAllocation
            ? `${activeMatchedAllocation.academic_year} · ${activeMatchedAllocation.program} · ${activeMatchedAllocation.year_of_study} · ${activeMatchedAllocation.semester} · ${activeMatchedAllocation.section} · ${activeMatchedAllocation.course_code} (${activeMatchedAllocation.professor_name})`
            : `Course Scope: ${attendanceCourseId} · Total Students: ${rows.length}`,
          generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
          summaryItems: [
            { label: 'Academic Year / Study Yr', value: `${activeMatchedAllocation?.academic_year || attendanceAcademicYear} / ${activeMatchedAllocation?.year_of_study || attendanceYearOfStudy}` },
            { label: 'Semester & Section', value: `${activeMatchedAllocation?.semester || attendanceSemester} · ${activeMatchedAllocation?.section || attendanceSection}` },
            { label: 'Present / Enrolled', value: `${attendanceStats.present} / ${studentsWithAttendance.length}` },
            { label: 'Core vs Elective Enrolled', value: `Core: ${enrolmentCategoryBreakdown.presentCore}/${enrolmentCategoryBreakdown.totalCore} · Elective: ${enrolmentCategoryBreakdown.presentElective}/${enrolmentCategoryBreakdown.totalElective}` },
          ],
          headers,
          rows,
        });
      }
      return;
    }

    if (activeTab === 'admissions') {
      const headers = [
        'Application ID',
        'Applicant Name',
        'Email',
        'Phone',
        'Program Applied',
        'Prior GPA',
        'Test Score',
        'Status',
      ];
      const rows = applicants.map((a) => [
        a.id,
        a.applicant_name,
        a.email,
        a.phone,
        a.program_applied,
        a.prior_gpa,
        a.sat_act_score,
        a.status,
      ]);
      if (format === 'csv') {
        exportReportToCSV({
          filename: `Admissions_Pipeline_Report_${new Date().toISOString().split('T')[0]}`,
          headers,
          rows,
        });
      } else {
        exportReportToPDF({
          filename: `Admissions_Pipeline_Report_${new Date().toISOString().split('T')[0]}`,
          title: 'University Admissions & Applicant Pipeline Report',
          subtitle: `Academic Term: ${university.current_term} · Total Applicants: ${applicants.length}`,
          generatedBy: currentRole.toUpperCase(),
          summaryItems: [
            { label: 'Total Applicants', value: `${applicants.length}` },
            { label: 'Applied / Under Review', value: `${applicants.filter((a) => a.status === 'Applied' || a.status === 'Under Review').length}` },
            { label: 'Accepted', value: `${applicants.filter((a) => a.status === 'Accepted').length}` },
            { label: 'Matriculated', value: `${applicants.filter((a) => a.status === 'Enrolled').length}` },
          ],
          headers,
          rows,
        });
      }
      return;
    }

    // Default: Student Directory & Academic Standing Report
    const headers = [
      'Student ID',
      'Full Name',
      'Email',
      'Phone',
      'Program / Course',
      'Department',
      'Semester',
      'GPA',
      'Attendance %',
      'Academic Standing',
      'Status',
    ];
    const rows = filteredStudents.map((s) => [
      s.student_id,
      s.name,
      s.email,
      s.phone,
      s.program,
      s.department,
      s.semester,
      s.gpa.toFixed(2),
      `${(s.attendance_rate ?? 95).toFixed(1)}%`,
      s.standing,
      s.enrollment_status || s.status,
    ]);

    if (format === 'csv') {
      exportReportToCSV({
        filename: `Student_Directory_Report_${new Date().toISOString().split('T')[0]}`,
        headers,
        rows,
      });
    } else {
      const avgGpa =
        filteredStudents.length > 0
          ? (filteredStudents.reduce((acc, s) => acc + s.gpa, 0) / filteredStudents.length).toFixed(2)
          : '0.00';
      const avgAtt =
        filteredStudents.length > 0
          ? (
              filteredStudents.reduce((acc, s) => acc + (s.attendance_rate ?? 95), 0) /
              filteredStudents.length
            ).toFixed(1)
          : '0.0';
      exportReportToPDF({
        filename: `Student_Directory_Report_${new Date().toISOString().split('T')[0]}`,
        title: 'Enrolled Student Directory & Academic Standing Report',
        subtitle: `Filter: ${programFilter === 'All' ? 'All Programs' : programFilter} · Term: ${university.current_term}`,
        generatedBy: currentRole.toUpperCase(),
        summaryItems: [
          { label: 'Students Exported', value: `${filteredStudents.length}` },
          { label: 'Average GPA', value: `${avgGpa} / 4.00` },
          { label: 'Mean Attendance', value: `${avgAtt}%` },
          {
            label: 'Below 75% Norm',
            value: `${filteredStudents.filter((s) => (s.attendance_rate ?? 95) < 75).length} Students`,
          },
        ],
        headers,
        rows,
      });
    }
  };

  const handleExportCSV = () => handleExportStudentsReport('csv');

  // Open Edit Student Photo & Profile modal
  const handleOpenEditPhotoModal = (student: Student) => {
    if (!canEditStudentProfile(student.student_id)) return;
    setEditingStudent(student);
    setEditPhotoUrl(student.pending_photo_url || student.photo_url || '');
    setEditPhotoMimeType('image/jpeg');
    setEditPhotoSizeBytes(180 * 1024);
    setEditPhotoFileName('student_portrait.jpg');
    setPhotoUploadError(null);
    setEditBio(student.bio || '');
    setEditEmergencyName(student.emergency_contact?.name || '');
    setEditEmergencyRelation(student.emergency_contact?.relation || '');
    setEditEmergencyPhone(student.emergency_contact?.phone || '');
    setEditName(student.name);
    setEditProgram(student.program);
    setEditGPA(student.gpa);
    setEditStanding(student.standing);
    setEditSemester(student.semester);
    setEditDepartment(student.department);
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoUploadError(null);
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setPhotoUploadError(`Invalid file type (${file.type || 'unknown'}). Only JPEG, PNG, and WebP images are permitted.`);
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setPhotoUploadError(`File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds the 2.00 MB limit.`);
      return;
    }
    setEditPhotoMimeType(file.type as 'image/jpeg' | 'image/png' | 'image/webp');
    setEditPhotoSizeBytes(file.size);
    setEditPhotoFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Save Student Photo & Profile changes
  const handleSaveStudentPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    if (!canEditStudentProfile(editingStudent.student_id)) return;

    if (currentRole === 'student' && editPhotoUrl && editPhotoUrl !== editingStudent.photo_url) {
      const photoRes = await submitStudentPhotoForApproval({
        student_id: editingStudent.student_id,
        photo_url: editPhotoUrl,
        mime_type: editPhotoMimeType,
        file_size_bytes: editPhotoSizeBytes,
      });
      if (!photoRes) {
        setPhotoUploadError('Photo validation failed. Only JPEG, PNG, and WebP images up to 2MB are allowed.');
        return;
      }
    }

    updateStudentProfile(editingStudent.student_id, {
      ...(canApproveStudentPhoto ? { photo_url: editPhotoUrl } : {}),
      bio: editBio,
      emergency_contact: {
        name: editEmergencyName || 'Primary Emergency Contact',
        relation: editEmergencyRelation || 'Guardian',
        phone: editEmergencyPhone || '+91 98100 12345',
      },
      ...(canEditOverall ? {
        name: editName,
        program: editProgram,
        gpa: Number(editGPA),
        standing: editStanding,
        semester: editSemester,
        department: editDepartment,
      } : {}),
    });

    setEditingStudent(null);
  };

  // Date stepper
  const handleStepDate = (days: number) => {
    const current = new Date(attendanceDate);
    current.setDate(current.getDate() + days);
    setAttendanceDate(current.toISOString().split('T')[0]);
  };

  const admissionStages: { id: AdmissionStatus; label: string; color: string }[] = [
    { id: 'Applied', label: 'Application Received', color: 'border-slate-300' },
    { id: 'Under Review', label: 'Faculty / Dean Review', color: 'border-blue-400' },
    { id: 'Accepted', label: 'Admitted & Offered', color: 'border-emerald-400' },
    { id: 'Enrolled', label: 'Matriculated Student', color: 'border-indigo-400' },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E6E1DA]">
        <div>
          <h1 className="text-xl font-serif font-bold text-[#141413] tracking-tight flex items-center gap-2">
            {currentRole === 'student'
              ? `My 360° Profile, Digital ID & Attendance (${currentStudent?.name})`
              : 'Students & Campus Community'}
            {currentRole !== 'student' && (
              <span className="text-xs font-mono font-semibold text-[#9E1B34]">
                · {students.length} Matriculated
              </span>
            )}
          </h1>
          <p className="text-xs text-[#635E56] mt-0.5">
            {currentRole === 'student'
              ? 'View your personal university record, update your profile photo & emergency contact, and track your subject attendance'
              : 'Student records, daily course attendance tracking, photo profile directories, and admissions pipeline'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => handleExportStudentsReport('csv')}
            className="flex items-center gap-1.5 bg-white hover:bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer transition-colors"
            title="Export current student report to CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportStudentsReport('pdf')}
            className="flex items-center gap-1.5 bg-white hover:bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer transition-colors"
            title="Export current student report to PDF"
          >
            <FileText className="w-3.5 h-3.5 text-[#9E1B34]" />
            <span>Export PDF</span>
          </button>

          {currentRole === 'student' ? (
            currentStudent && (
              <button
                onClick={() => handleOpenEditPhotoModal(currentStudent)}
                className="flex items-center gap-1.5 bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-semibold px-3.5 py-2 rounded-lg cursor-pointer transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit My Photo &amp; Contact Profile</span>
              </button>
            )
          ) : activeTab === 'attendance' ? (
            canMarkAttendance && (
              <button
                onClick={() => handleBulkMark('Present')}
                className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Mark All Present</span>
              </button>
            )
          ) : activeTab === 'admissions' ? (
            canEditOverall && (
              <button
                onClick={() => setShowNewApplicantModal(true)}
                className="flex items-center gap-1.5 bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Applicant</span>
              </button>
            )
          ) : (
            canEditOverall && (
              <button
                onClick={() => setShowNewStudentModal(true)}
                className="flex items-center gap-1.5 bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Enroll Student</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E6E1DA] overflow-x-auto">
        {isFeatureVisible(currentRole === 'student' ? 'feature.student_portal.official_profile' : 'feature.student_management.directory') && (
          <button
            onClick={() => setActiveTab('directory')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'directory'
                ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
                : 'border-transparent text-[#635E56] hover:text-[#141413]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{currentRole === 'student' ? 'My Academic Dossier' : `Student Directory (${students.length})`}</span>
          </button>
        )}

        {isFeatureVisible('feature.attendance.viewing') && (
          <button
            onClick={() => setActiveTab('attendance')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'attendance'
                ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
                : 'border-transparent text-[#635E56] hover:text-[#141413]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{currentRole === 'student' ? 'My Course Attendance' : 'Batch Attendance Register'}</span>
            <span className="text-[11px] font-mono text-emerald-700">
              ({currentRole === 'student' ? `${currentStudent?.attendance_rate ?? 95}%` : `${attendanceStats.attendanceRate}%`})
            </span>
          </button>
        )}

        {isFeatureVisible('module.profile_photo') && (
          <button
            onClick={() => setActiveTab('photos')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'photos'
                ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
                : 'border-transparent text-[#635E56] hover:text-[#141413]'
            }`}
          >
            <IdCard className="w-3.5 h-3.5" />
            <span>{currentRole === 'student' ? 'My 360° Photo & Smart ID Card' : 'Photo Profiles & ID Cards'}</span>
          </button>
        )}

        {currentRole !== 'student' && isFeatureVisible('module.admissions') && (
          <button
            onClick={() => setActiveTab('admissions')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'admissions'
                ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
                : 'border-transparent text-[#635E56] hover:text-[#141413]'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Admissions Pipeline ({applicants.length})</span>
          </button>
        )}
      </div>

      {/* =========================================================================
          REAL-TIME GLOBAL STUDENT SEARCH & DEPARTMENT / ENROLLMENT STATUS FILTER BAR
         ========================================================================= */}
      {currentRole !== 'student' && activeTab !== 'admissions' && (
        <div
          className="bg-white rounded-xl border border-[#E6E1DA] p-3.5 space-y-3"
          role="region"
          aria-label="Global Student Search and Filter Controls"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Live Typing Global Search Input */}
            <div className="flex items-center gap-2 flex-1 bg-[#FAF8F5] border border-[#E6E1DA] focus-within:border-[#9E1B34] focus-within:bg-white rounded-lg px-3 py-2 transition-colors">
              <Search className="w-4 h-4 text-[#9E1B34] shrink-0" />
              <input
                type="text"
                aria-label="Global student search by name, ID, department, or enrollment status"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Type to search globally by name, Student ID, department (e.g. Computing), or status (e.g. Enrolled, On Leave)..."
                className="w-full text-xs bg-transparent border-0 outline-hidden text-[#141413] placeholder:text-[#635E56]"
              />
              {searchFilter && (
                <button
                  type="button"
                  onClick={() => setSearchFilter('')}
                  className="text-[11px] font-mono font-semibold text-[#635E56] hover:text-[#141413] px-1.5 py-0.5 rounded bg-white border border-[#E6E1DA] cursor-pointer shrink-0"
                  title="Clear search query"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Department & Enrollment Status Selectors */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 bg-[#FAF8F5] border border-[#E6E1DA] rounded-lg px-2.5 py-1.5">
                <Building className="w-3.5 h-3.5 text-[#635E56] shrink-0" />
                <label htmlFor="global-dept-filter" className="text-[11px] font-semibold text-[#635E56] whitespace-nowrap">
                  Department:
                </label>
                <select
                  id="global-dept-filter"
                  aria-label="Filter students by department"
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="text-xs font-semibold text-[#141413] bg-transparent outline-hidden cursor-pointer max-w-[210px]"
                >
                  <option value="All">All Departments ({availableDepartments.length})</option>
                  {availableDepartments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-[#FAF8F5] border border-[#E6E1DA] rounded-lg px-2.5 py-1.5">
                <Filter className="w-3.5 h-3.5 text-[#635E56] shrink-0" />
                <label htmlFor="global-status-filter" className="text-[11px] font-semibold text-[#635E56] whitespace-nowrap">
                  Enrollment Status:
                </label>
                <select
                  id="global-status-filter"
                  aria-label="Filter students by current enrollment status"
                  value={enrollmentStatusFilter}
                  onChange={(e) => setEnrollmentStatusFilter(e.target.value)}
                  className="text-xs font-semibold text-[#141413] bg-transparent outline-hidden cursor-pointer"
                >
                  <option value="All">All Statuses ({students.length})</option>
                  {availableEnrollmentStatuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveGlobalFilters && (
                <button
                  type="button"
                  onClick={handleResetGlobalFilters}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-[#9E1B34] border border-rose-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {/* Quick Enrollment Status Filter Bar + Live Match Counter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#E6E1DA]/70 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-mono uppercase text-[#635E56] mr-1">Status Quick-Filter:</span>
              <button
                type="button"
                onClick={() => setEnrollmentStatusFilter('All')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  enrollmentStatusFilter === 'All'
                    ? 'bg-[#181114] text-white'
                    : 'bg-[#FAF8F5] text-[#635E56] hover:text-[#141413] border border-[#E6E1DA]'
                }`}
              >
                All ({students.length})
              </button>
              {availableEnrollmentStatuses.map((status) => {
                const count = students.filter(
                  (s) =>
                    (departmentFilter === 'All' || s.department === departmentFilter) &&
                    (s.enrollment_status || s.status) === status
                ).length;
                const isSelected = enrollmentStatusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setEnrollmentStatusFilter(status)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap font-mono ${
                      isSelected
                        ? 'bg-[#9E1B34] text-white'
                        : 'bg-[#FAF8F5] text-[#635E56] hover:text-[#141413] border border-[#E6E1DA]'
                    }`}
                  >
                    {status} ({count})
                  </button>
                );
              })}
            </div>

            <div className="text-xs font-mono text-[#635E56] flex items-center gap-2 shrink-0">
              <span>
                Showing{' '}
                <strong className="text-[#141413] tabular-nums">
                  {activeTab === 'attendance' ? attendanceScopedRoster.length : filteredStudents.length}
                </strong>{' '}
                of <strong className="text-[#141413] tabular-nums">{students.length}</strong> students
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Granular Feature Disabled Banners */}
      {activeTab === 'attendance' && !isFeatureEnabled('feature.attendance.viewing') && (
        <FeatureUnavailableBanner compact featureId="feature.attendance.viewing" />
      )}
      {activeTab === 'attendance' && canMarkAttendance && !isFeatureEnabled('feature.attendance.submission') && (
        <FeatureUnavailableBanner compact featureId="feature.attendance.submission" />
      )}
      {activeTab === 'photos' && !isFeatureEnabled('feature.profile.photo_upload') && (
        <FeatureUnavailableBanner compact featureId="feature.profile.photo_upload" />
      )}

      {/* =========================================================================
          TAB 1: ATTENDANCE TRACKING (NEW)
         ========================================================================= */}
      {activeTab === 'attendance' && (
        <div className="space-y-5">
          {!canMarkAttendance && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {currentRole === 'student'
                  ? `Viewing class roll call session. Official attendance records are entered authoritatively by your faculty instructor.`
                  : `Attendance roll call is restricted to Faculty Instructors and the College Principal. Read-only audit mode active.`}
              </span>
            </div>
          )}

          {/* 7-Level Multi-Dimensional Attendance Filter & Controls Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-4">
            {/* Assigned Classes Quick-Select Presets & Principal/Admin Allocation Manager Trigger */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5 text-indigo-600" />
                    {currentRole === 'faculty'
                      ? `Officially Assigned Classes (${assignedProfessorAllocations.length})`
                      : `Active Institutional Class Allocations (${assignedProfessorAllocations.length})`}
                  </span>
                  <span className="text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded">
                    Strict 7-Level Cascade Active
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {assignedProfessorAllocations.length === 0 ? (
                    <span className="text-xs text-rose-600 font-medium">
                      No active class allocations assigned to your faculty profile. Contact Principal or Admin.
                    </span>
                  ) : (
                    assignedProfessorAllocations.map((alloc) => {
                      const isSelected = activeMatchedAllocation?.id === alloc.id;
                      return (
                        <button
                          key={alloc.id}
                          type="button"
                          onClick={() => handleSelectAssignedClassPreset(alloc)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                            isSelected
                              ? 'bg-indigo-950 text-white border-indigo-950 shadow-2xs'
                              : 'bg-slate-50 hover:bg-indigo-50/60 text-slate-700 border-slate-200'
                          }`}
                        >
                          <span className="font-mono font-bold">{alloc.course_code}</span>
                          <span>•</span>
                          <span>{alloc.year_of_study}</span>
                          <span>•</span>
                          <span>{alloc.semester.replace(/\s*\([^)]*\)/g, '')}</span>
                          <span>•</span>
                          <span>{alloc.section}</span>
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded font-bold ${
                              isSelected
                                ? 'bg-indigo-800 text-indigo-100'
                                : alloc.academic_structure === 'annual'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {alloc.academic_year}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {canManageClassAllocations && (
                  <button
                    type="button"
                    onClick={() => setShowAllocationModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-lg text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Layers className="w-3.5 h-3.5 text-indigo-700" />
                    <span>Manage Class Allocations</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportStudentsReport('pdf')}
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer shadow-2xs"
                >
                  <FileText className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Export PDF Summary</span>
                </button>
              </div>
            </div>

            {/* Dependent 8-Level Central Course-Synchronised Filter Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-3">
              {/* 1. Course (Direct from Central Student-Course Registry) */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-lg p-2.5">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  1. Course
                </label>
                <select
                  aria-label="1. Course"
                  value={attendanceFilterCascade.resolvedSelection.program}
                  onChange={(e) => {
                    const selectedName = e.target.value;
                    const opt = attendanceFilterCascade.courseOptions.find(
                      (c) => c.programName === selectedName || c.programId === selectedName
                    );
                    setAttendanceProgram(opt?.programName || selectedName);
                    setAttendanceProgramId(opt?.programId || '');
                  }}
                  className="w-full text-xs font-semibold bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-900 outline-hidden focus:border-indigo-500"
                >
                  {attendanceFilterCascade.courseOptions.map((c) => {
                    const centralProg = programs.find(
                      (p) => p.id === c.programId || p.name.toLowerCase() === c.programName.toLowerCase()
                    );
                    const codeTag = centralProg?.code || c.programId;
                    return (
                      <option key={c.programId} value={c.programName}>
                        {c.programName} ({codeTag})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* 2. Academic Year */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-lg p-2.5">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  2. Academic Year
                </label>
                <select
                  aria-label="2. Academic Year"
                  value={attendanceFilterCascade.resolvedSelection.academicYear}
                  onChange={(e) => {
                    setAttendanceAcademicYear(e.target.value);
                  }}
                  className="w-full text-xs font-semibold bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-900 outline-hidden focus:border-indigo-500"
                >
                  {attendanceFilterCascade.academicYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Year of Study */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-lg p-2.5">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  3. Year of Study
                </label>
                <select
                  aria-label="3. Year of Study"
                  value={attendanceFilterCascade.resolvedSelection.yearOfStudy}
                  onChange={(e) => {
                    setAttendanceYearOfStudy(e.target.value);
                  }}
                  className="w-full text-xs font-semibold bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-900 outline-hidden focus:border-indigo-500"
                >
                  {attendanceFilterCascade.yearsOfStudy.map((yos) => (
                    <option key={yos} value={yos}>
                      {yos}
                    </option>
                  ))}
                </select>
              </div>

              {/* 4. Semester */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-lg p-2.5">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  4. Semester
                </label>
                <select
                  aria-label="4. Semester"
                  value={attendanceFilterCascade.resolvedSelection.semester}
                  onChange={(e) => {
                    setAttendanceSemester(e.target.value);
                  }}
                  className="w-full text-xs font-semibold bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-900 outline-hidden focus:border-indigo-500"
                >
                  {attendanceFilterCascade.semesters.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
              </div>

              {/* 5. Department */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-lg p-2.5">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  5. Department
                </label>
                <select
                  aria-label="5. Department"
                  value={attendanceFilterCascade.resolvedSelection.department}
                  onChange={(e) => {
                    setAttendanceDepartment(e.target.value);
                  }}
                  className="w-full text-xs font-semibold bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-900 outline-hidden focus:border-indigo-500"
                >
                  {attendanceFilterCascade.departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              {/* 6. Section / Class */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-lg p-2.5">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  6. Section / Class
                </label>
                <select
                  aria-label="6. Section / Class"
                  value={attendanceFilterCascade.resolvedSelection.section}
                  onChange={(e) => {
                    setAttendanceSection(e.target.value);
                  }}
                  className="w-full text-xs font-semibold bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-900 outline-hidden focus:border-indigo-500"
                >
                  {attendanceFilterCascade.sections.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </div>

              {/* 7. Subject */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-lg p-2.5">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  7. Subject
                </label>
                <select
                  aria-label="7. Subject"
                  value={attendanceFilterCascade.resolvedSelection.courseId}
                  onChange={(e) => {
                    setAttendanceCourseId(e.target.value);
                  }}
                  className="w-full text-xs font-semibold bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-900 outline-hidden focus:border-indigo-500"
                >
                  {attendanceFilterCascade.subjects.map((subj) => (
                    <option key={subj.courseId} value={subj.courseId}>
                      {subj.courseCode}: {subj.subjectName} ({subj.category})
                    </option>
                  ))}
                </select>
              </div>

              {/* 8. Attendance Date */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-lg p-2.5">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    8. Attendance Date
                  </label>
                  <button
                    type="button"
                    onClick={() => setAttendanceDate(serverDateIST)}
                    className="text-[10px] font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Today IST
                  </button>
                </div>
                <div className="flex items-center bg-white border border-slate-200 rounded-md px-1 py-0.5">
                  <button
                    type="button"
                    onClick={() => handleStepDate(-1)}
                    title="Previous Day"
                    className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="date"
                    aria-label="8. Attendance Date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    className="w-full text-[11px] font-mono font-semibold text-slate-900 bg-transparent px-1 py-0.5 outline-hidden cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => handleStepDate(1)}
                    title="Next Day"
                    className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active Class Allocation Verification & Roll-Call Quick Actions */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              {activeMatchedAllocation ? (
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="px-2 py-0.5 rounded bg-indigo-950 text-white font-mono font-bold text-[11px]">
                    {activeMatchedAllocation.allocation_code}
                  </span>
                  <span className="font-bold text-slate-900">
                    {activeMatchedAllocation.course_code}: {activeMatchedAllocation.subject || activeMatchedAllocation.course_name}
                  </span>
                  <span className="text-slate-400">•</span>
                  <span className="font-semibold text-indigo-700">
                    {activeMatchedAllocation.year_of_study} ({activeMatchedAllocation.semester})
                  </span>
                  <span className="text-slate-400">•</span>
                  <span className="font-semibold text-slate-700">{activeMatchedAllocation.section}</span>
                  <span className="text-slate-400">•</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      activeMatchedAllocation.academic_structure === 'annual'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    {activeMatchedAllocation.academic_structure === 'annual'
                      ? 'Annual Programme Structure'
                      : 'Semester-Based Structure'}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Instructor: <strong>{activeMatchedAllocation.professor_name}</strong> ({activeMatchedAllocation.professor_id})
                  </span>
                </div>
              ) : (
                <div className="text-xs font-semibold text-rose-700">
                  No valid class allocation matches the selected filters. Attendance submission is disabled.
                </div>
              )}

              {/* Quick Actions */}
              <div className="flex items-center gap-2 flex-wrap">
                {canMarkAttendance && activeMatchedAllocation && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleBulkMark('Present')}
                      disabled={attendanceDate !== serverDateIST || attendanceScopedRoster.length === 0}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark All Present ({attendanceScopedRoster.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkMark('Absent')}
                      disabled={attendanceDate !== serverDateIST || attendanceScopedRoster.length === 0}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Mark All Absent</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const targetCourse = activeMatchedAllocation.course_id;
                        lockAttendanceSession(targetCourse, attendanceDate);
                        setAttendanceBannerMsg({
                          type: 'info',
                          text: `Attendance session locked for ${activeMatchedAllocation.course_code} (${activeMatchedAllocation.section}) on ${attendanceDate}. Subsequent changes require Principal correction approval.`,
                        });
                      }}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-indigo-700" />
                      <span>Lock Session</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCorrectionDate(attendanceDate !== serverDateIST ? attendanceDate : '2026-10-24');
                        setShowCorrectionModal(true);
                      }}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                      <span>Request Backdated Correction</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Server-Authoritative Attendance Window Banner */}
            <div className={`px-3.5 py-2.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              attendanceDate === serverDateIST
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : 'bg-rose-50/80 border-rose-200 text-rose-900'
            }`}>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0" />
                <span>
                  <strong>Server Time Enforcement (Asia/Kolkata):</strong> Official Class Date is <strong className="font-mono">{serverDateIST}</strong>.{' '}
                  {attendanceDate === serverDateIST
                    ? 'Active class attendance window is OPEN for assigned faculty.'
                    : `Selected date (${attendanceDate}) is outside today's window — direct faculty marking is LOCKED.`}
                </span>
              </div>
              {attendanceDate !== serverDateIST && canMarkAttendance && (
                <button
                  type="button"
                  onClick={() => {
                    setCorrectionDate(attendanceDate);
                    setShowCorrectionModal(true);
                  }}
                  className="text-xs font-bold underline text-rose-800 hover:text-rose-950 cursor-pointer shrink-0"
                >
                  Submit Principal Correction Request →
                </button>
              )}
            </div>

            {attendanceBannerMsg && (
              <div className={`px-3.5 py-2 rounded-lg border text-xs flex items-center justify-between ${
                attendanceBannerMsg.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : attendanceBannerMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-800'
              }`}>
                <span>{attendanceBannerMsg.text}</span>
                <button
                  type="button"
                  onClick={() => setAttendanceBannerMsg(null)}
                  className="text-xs font-bold ml-4 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Attendance Status & Core/Elective Enrolment Category Filter Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2 flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Search by Student Name, Roll No, or ID..."
                  className="w-full text-xs bg-transparent border-0 outline-hidden text-slate-800 placeholder:text-slate-400"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Interactive Core vs Elective Filter Tabs */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1.5">
                    Enrolment:
                  </span>
                  <button
                    type="button"
                    onClick={() => setEnrolmentCategoryFilter('ALL')}
                    className={`px-2.5 py-1 rounded-md font-semibold text-xs cursor-pointer transition-colors ${
                      enrolmentCategoryFilter === 'ALL'
                        ? 'bg-indigo-950 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All ({baseStudentsWithAttendance.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnrolmentCategoryFilter('Core')}
                    className={`px-2.5 py-1 rounded-md font-semibold text-xs cursor-pointer transition-colors flex items-center gap-1 ${
                      enrolmentCategoryFilter === 'Core'
                        ? 'bg-indigo-700 text-white shadow-2xs'
                        : 'text-indigo-800 hover:bg-indigo-50'
                    }`}
                  >
                    <BookOpen className="w-3 h-3" />
                    <span>Core Only ({enrolmentCategoryBreakdown.totalCore})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnrolmentCategoryFilter('Elective')}
                    className={`px-2.5 py-1 rounded-md font-semibold text-xs cursor-pointer transition-colors flex items-center gap-1 ${
                      enrolmentCategoryFilter === 'Elective'
                        ? 'bg-purple-700 text-white shadow-2xs'
                        : 'text-purple-800 hover:bg-purple-50'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Elective Only ({enrolmentCategoryBreakdown.totalElective})</span>
                  </button>
                </div>

                {/* Attendance Status Filter Buttons */}
                <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
                  <span className="text-[11px] text-slate-400 font-semibold mr-1">Status:</span>
                  {[
                    { id: 'ALL', label: 'All' },
                    { id: 'Present', label: 'Present' },
                    { id: 'Late', label: 'Late' },
                    { id: 'Absent', label: 'Absent' },
                    { id: 'Excused', label: 'Excused' },
                    { id: 'UNMARKED', label: 'Pending' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setAttendanceStatusFilter(st.id)}
                      className={`px-2.5 py-1 rounded-md font-semibold text-xs cursor-pointer transition-colors ${
                        attendanceStatusFilter === st.id
                          ? 'bg-indigo-900 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* KPI Stat Cards for Attendance (including Core vs Elective Session Breakdown) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
              <div className="text-[11px] font-bold uppercase text-slate-400 tracking-wider">Attendance Rate</div>
              <div className="text-xl font-bold text-slate-900 mt-1 flex items-baseline gap-1">
                <span className={attendanceStats.attendanceRate >= 90 ? 'text-emerald-600' : attendanceStats.attendanceRate >= 75 ? 'text-amber-600' : 'text-rose-600'}>
                  {attendanceStats.attendanceRate}%
                </span>
                <span className="text-[10px] text-slate-400 font-normal">session avg</span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className={`h-full ${
                    attendanceStats.attendanceRate >= 90 ? 'bg-emerald-500' : attendanceStats.attendanceRate >= 75 ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${Math.min(100, attendanceStats.attendanceRate)}%` }}
                />
              </div>
            </div>

            <div className="bg-white rounded-xl p-3.5 border border-emerald-100 bg-emerald-50/20 shadow-2xs">
              <div className="text-[11px] font-bold uppercase text-emerald-700 tracking-wider flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Present
              </div>
              <div className="text-xl font-bold text-emerald-800 mt-1 font-mono">
                {attendanceStats.present} <span className="text-xs font-normal text-slate-500">students</span>
              </div>
              <div className="text-[10px] text-emerald-600 mt-1">Full class participation</div>
            </div>

            <div className="bg-white rounded-xl p-3.5 border border-amber-100 bg-amber-50/20 shadow-2xs">
              <div className="text-[11px] font-bold uppercase text-amber-700 tracking-wider flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-600" /> Late / Tardy
              </div>
              <div className="text-xl font-bold text-amber-800 mt-1 font-mono">
                {attendanceStats.late} <span className="text-xs font-normal text-slate-500">students</span>
              </div>
              <div className="text-[10px] text-amber-600 mt-1">0.5 attendance weighting</div>
            </div>

            <div className="bg-white rounded-xl p-3.5 border border-rose-100 bg-rose-50/20 shadow-2xs">
              <div className="text-[11px] font-bold uppercase text-rose-700 tracking-wider flex items-center gap-1">
                <XCircle className="w-3.5 h-3.5 text-rose-600" /> Absent
              </div>
              <div className="text-xl font-bold text-rose-800 mt-1 font-mono">
                {attendanceStats.absent} <span className="text-xs font-normal text-slate-500">students</span>
              </div>
              <div className="text-[10px] text-rose-600 mt-1">Requires advising followup</div>
            </div>

            <div className="bg-white rounded-xl p-3.5 border border-blue-100 bg-blue-50/20 shadow-2xs">
              <div className="text-[11px] font-bold uppercase text-blue-700 tracking-wider flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-blue-600" /> Excused
              </div>
              <div className="text-xl font-bold text-blue-800 mt-1 font-mono">
                {attendanceStats.excused} <span className="text-xs font-normal text-slate-500">students</span>
              </div>
              <div className="text-[10px] text-blue-600 mt-1">Medical or conference leave</div>
            </div>

            <div className="bg-white rounded-xl p-3.5 border border-indigo-200 bg-indigo-50/20 shadow-2xs">
              <div className="text-[11px] font-bold uppercase text-indigo-800 tracking-wider flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-indigo-600" /> Core vs Elective
              </div>
              <div className="mt-1.5 space-y-1 text-xs font-mono">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-sans font-semibold text-indigo-900">Core:</span>
                  <span className="font-bold text-indigo-800">
                    {enrolmentCategoryBreakdown.presentCore}/{enrolmentCategoryBreakdown.totalCore} present
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-sans font-semibold text-purple-900">Elective:</span>
                  <span className="font-bold text-purple-800">
                    {enrolmentCategoryBreakdown.presentElective}/{enrolmentCategoryBreakdown.totalElective} present
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Roll Call Interactive Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="p-3.5 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-xs text-slate-800">
                  Verified Subject & Section Roll Call ({studentsWithAttendance.length} enrolled students matched)
                </span>
                {activeMatchedAllocation && (
                  <span className="text-[11px] font-mono bg-indigo-50 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded font-semibold">
                    {activeMatchedAllocation.academic_year} · {activeMatchedAllocation.year_of_study} · {activeMatchedAllocation.semester.replace(/\s*\([^)]*\)/g, '')} · {activeMatchedAllocation.section} · {activeMatchedAllocation.course_code}
                  </span>
                )}
                <span className="text-[11px] font-mono text-slate-500">
                  Date: {attendanceDate}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 italic">
                Only students enrolled in all 6 selected academic filters are displayed
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {studentsWithAttendance.length === 0 ? (
                <div className="p-8 text-center space-y-1">
                  <div className="text-xs font-bold text-slate-600">
                    No enrolled students match the selected Academic Year, Programme, Year of Study, Semester, Section, and Subject filters.
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Students from other professors&apos; classes, other sections, or unenrolled subjects are strictly excluded.
                  </div>
                </div>
              ) : (
                studentsWithAttendance.map(({ student, status, remarks, subjectCategory }) => {
                  return (
                    <div
                      key={student.id}
                      className={`p-4 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                        student.student_id === activeStudentId ? 'bg-indigo-50/70 border-l-4 border-indigo-600' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      {/* Student Info with Avatar & Multi-Level Enrolment Badges */}
                      <div className="flex items-center gap-3 min-w-[300px]">
                        <div className="relative">
                          {student.photo_url ? (
                            <img
                              src={student.photo_url}
                              alt={student.name}
                              className="w-11 h-11 rounded-full object-cover border border-slate-200 shadow-2xs"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                              {student.name.split(' ').map((n) => n[0]).join('')}
                            </div>
                          )}
                          <span
                            className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                              status === 'Present'
                                ? 'bg-emerald-500'
                                : status === 'Late'
                                ? 'bg-amber-500'
                                : status === 'Absent'
                                ? 'bg-rose-500'
                                : status === 'Excused'
                                ? 'bg-blue-500'
                                : 'bg-slate-300'
                            }`}
                          />
                        </div>

                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-xs text-slate-900">{student.name}</span>
                            <span className="font-mono text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-semibold">
                              {student.student_id}
                            </span>
                            {student.roll_number && (
                              <span className="font-mono text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 px-1.5 py-0.2 rounded font-semibold">
                                Roll: {student.roll_number}
                              </span>
                            )}
                            {/* Distinct Visual Badge for Core vs Elective Subject Enrolment */}
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                                subjectCategory === 'Elective'
                                  ? 'bg-purple-50 text-purple-800 border-purple-200'
                                  : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              }`}
                              title={`Verified ${subjectCategory} Subject Enrolment in ${activeMatchedAllocation?.course_code || attendanceCourseId}`}
                            >
                              {subjectCategory === 'Elective' ? (
                                <Sparkles className="w-3 h-3 text-purple-600" />
                              ) : (
                                <BookOpen className="w-3 h-3 text-indigo-600" />
                              )}
                              <span>{subjectCategory} Subject</span>
                            </span>
                            {canManageEnrolmentCategory && (
                              <button
                                type="button"
                                onClick={() => handleToggleStudentEnrolmentCategory(student, subjectCategory)}
                                className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer transition-colors"
                                title="Principal/Admin: Toggle student between Core and Elective enrolment for this subject"
                              >
                                Switch to {subjectCategory === 'Core' ? 'Elective' : 'Core'}
                              </button>
                            )}
                            {student.student_id === activeStudentId && (
                              <span className="text-[9px] font-bold bg-indigo-600 text-white px-1.5 py-0.2 rounded">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span className="font-medium">{student.program}</span>
                            <span>•</span>
                            <span className="font-semibold text-slate-800">{student.year_of_study || '3rd Year'}</span>
                            <span>•</span>
                            <span>{student.semester}</span>
                            <span>•</span>
                            <span className="font-semibold text-indigo-800">Section {student.section || 'A'}</span>
                            <span>•</span>
                            <span className="font-mono text-[10px] text-slate-500">AY {student.academic_year || '2026-2027'}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
                            <span>GPA: {student.gpa}</span>
                            <span>•</span>
                            <span className="font-semibold text-indigo-700">
                              Verified Attendance: {student.attendance_rate ?? 95}%
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Status Buttons or Read-Only Pill */}
                      {canMarkAttendance && activeMatchedAllocation ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleMarkStudent(student, 'Present')}
                            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                              status === 'Present'
                                ? 'bg-emerald-600 text-white shadow-xs scale-102 ring-2 ring-emerald-300'
                                : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Present</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleMarkStudent(student, 'Late')}
                            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                              status === 'Late'
                                ? 'bg-amber-600 text-white shadow-xs scale-102 ring-2 ring-amber-300'
                                : 'bg-slate-100 text-slate-700 hover:bg-amber-50 hover:text-amber-700'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>Late</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleMarkStudent(student, 'Absent')}
                            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                              status === 'Absent'
                                ? 'bg-rose-600 text-white shadow-xs scale-102 ring-2 ring-rose-300'
                                : 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-700'
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Absent</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleMarkStudent(student, 'Excused')}
                            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                              status === 'Excused'
                                ? 'bg-blue-600 text-white shadow-xs scale-102 ring-2 ring-blue-300'
                                : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                            }`}
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Excused</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                              status === 'Present'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : status === 'Late'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : status === 'Absent'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : status === 'Excused'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {status ? `Status: ${status}` : 'Pending Roll Call'}
                          </span>
                        </div>
                      )}

                      {/* Remarks Input */}
                      <div className="flex-1 max-w-sm">
                        {canMarkAttendance && activeMatchedAllocation ? (
                          <input
                            type="text"
                            value={remarks}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRemarksState((prev) => ({ ...prev, [student.student_id]: val }));
                            }}
                            onBlur={() => {
                              if (status) {
                                handleMarkStudent(student, status);
                              }
                            }}
                            placeholder="Add note or excuse reason..."
                            className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 placeholder:text-slate-400 focus:bg-white focus:border-indigo-400 outline-hidden"
                          />
                        ) : (
                          <span className="text-xs text-slate-500 italic block truncate">
                            {remarks ? `Faculty Note: "${remarks}"` : 'No faculty remarks'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Principal Backdated Attendance Correction Workflow Queue */}
          {(canMarkAttendance || attendanceCorrections.length > 0) && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Principal-Authorized Backdated Attendance Corrections ({attendanceCorrections.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Audit-preserved workflow for past-date attendance adjustments — preserves original status and requires Principal sign-off
                  </p>
                </div>
                {canMarkAttendance && (
                  <button
                    type="button"
                    onClick={() => setShowCorrectionModal(true)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    + New Correction Request
                  </button>
                )}
              </div>
              {attendanceCorrections.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 text-center">
                  No backdated attendance correction requests submitted yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {attendanceCorrections.map((corr) => (
                    <div key={corr.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">{corr.student_name}</span>
                          <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.5 rounded">{corr.student_id}</span>
                          <span className="text-slate-500">· {corr.course_name}</span>
                          <span className="font-mono text-[11px] text-indigo-700 font-semibold">Date: {corr.class_date}</span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Original: <strong className="font-mono">{corr.old_status || 'Unmarked'}</strong> → Proposed:{' '}
                          <strong className="font-mono text-indigo-700">{corr.new_status}</strong> · Reason: <em>"{corr.reason}"</em>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Requested by {corr.requested_by_name} ({corr.requested_by_role}) at {new Date(corr.requested_at).toLocaleString()}
                          {corr.reviewed_by_name && ` · Reviewed by ${corr.reviewed_by_name}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          corr.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : corr.status === 'Rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {corr.status}
                        </span>
                        {corr.status === 'Pending Principal Approval' && (currentRole === 'principal' || currentRole === 'super_admin') && (
                          <>
                            <button
                              type="button"
                              onClick={() => reviewAttendanceCorrection(corr.id, 'Approved', 'Verified by Principal')}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewAttendanceCorrection(corr.id, 'Rejected', 'Insufficient documentation')}
                              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-xs font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 2: PHOTO PROFILES & DIGITAL STUDENT ID CARDS (NEW)
         ========================================================================= */}
      {activeTab === 'photos' && (
        <div className="space-y-5">
          {/* View Mode & Filter Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-2 flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search photo profiles by name or ID..."
                className="w-full text-xs bg-transparent border-0 outline-hidden text-slate-800 placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                <button
                  onClick={() => setPhotoViewMode('cards')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    photoViewMode === 'cards' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Photo Dossiers
                </button>
                <button
                  onClick={() => setPhotoViewMode('badges')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    photoViewMode === 'badges' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Campus Smart ID Cards
                </button>
              </div>

              <select
                value={programFilter}
                onChange={(e) => setProgramFilter(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1 text-slate-700 outline-hidden"
              >
                <option value="All">All Degree Programs</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.code} - {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Admin / Principal Photo Approval Queue */}
          {(canApproveStudentPhoto || photoApprovals.some((p) => p.student_id === activeStudentId)) && photoApprovals.length > 0 && (
            <div className="bg-white rounded-xl border border-indigo-200 overflow-hidden shadow-2xs">
              <div className="px-4 py-3 bg-indigo-50/70 border-b border-indigo-100 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-950">
                    Student Profile Photo Verification Queue ({photoApprovals.filter((p) => p.status === 'Pending Approval').length} Pending)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Student-uploaded photos remain in Pending Approval until verified by Admin, Principal, or Super Admin
                  </p>
                </div>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {photoApprovals
                  .filter((req) => canApproveStudentPhoto || req.student_id === activeStudentId || req.student_id === currentStudent?.student_id)
                  .map((req) => (
                    <div key={req.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          <img
                            src={req.current_photo_url || AVATAR_PRESETS[0]}
                            alt="Current"
                            className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                            title="Current Approved Photo"
                          />
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          <img
                            src={req.proposed_photo_url}
                            alt="Proposed"
                            className="w-10 h-10 rounded-lg object-cover border-2 border-amber-400"
                            title="Proposed New Photo"
                          />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">
                            {req.student_name} <span className="font-mono text-[10px] text-slate-500">({req.student_id})</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {req.mime_type} · {(req.file_size_bytes / 1024).toFixed(1)} KB · Uploaded {new Date(req.submitted_at).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          req.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'Rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {req.status}
                        </span>
                        {canApproveStudentPhoto && req.status === 'Pending Approval' && (
                          <>
                            <button
                              type="button"
                              onClick={() => reviewStudentPhotoApproval(req.id, 'Approved')}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold cursor-pointer"
                            >
                              Approve Photo
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewStudentPhotoApproval(req.id, 'Rejected', 'Does not meet official ID standards')}
                              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-xs font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Mode 1: Detailed Photo Dossiers */}
          {photoViewMode === 'cards' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredStudents.map((student) => {
                const canEdit = canEditStudentProfile(student.student_id);
                const isOwnProfile = student.student_id === activeStudentId;

                return (
                  <div
                    key={student.id}
                    className={`bg-white rounded-xl border ${
                      isOwnProfile ? 'border-indigo-400 ring-2 ring-indigo-300' : 'border-slate-200'
                    } overflow-hidden shadow-2xs hover:shadow-xs transition-shadow flex flex-col justify-between`}
                  >
                    <div>
                      {/* Header banner */}
                      <div className="h-16 bg-gradient-to-r from-indigo-700 via-indigo-800 to-slate-900 p-3 relative flex justify-between items-start">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-white bg-white/20 backdrop-blur-xs px-2 py-0.5 rounded">
                            {student.student_id}
                          </span>
                          {isOwnProfile && (
                            <span className="text-[10px] font-bold text-amber-300 bg-amber-950/70 px-2 py-0.5 rounded-full border border-amber-400/40">
                              Your Profile
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-bold text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded-full">
                          {student.status}
                        </span>
                      </div>

                      {/* Photo + Name Row */}
                      <div className="px-5 pt-0 pb-3 -mt-9 flex items-end justify-between">
                        <div className="relative group">
                          <img
                            src={student.photo_url || AVATAR_PRESETS[0]}
                            alt={student.name}
                            className="w-20 h-20 rounded-xl object-cover border-4 border-white shadow-md bg-white"
                          />
                          {canEdit && (
                            <button
                              onClick={() => handleOpenEditPhotoModal(student)}
                              title="Update photo"
                              className="absolute inset-0 bg-slate-900/60 rounded-xl text-white opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-opacity cursor-pointer border-4 border-white"
                            >
                              <Camera className="w-4 h-4" />
                              <span className="text-[9px] font-bold mt-0.5">Edit</span>
                            </button>
                          )}
                        </div>

                        <div className="text-right">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                              student.standing === 'Dean’s List'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {student.standing}
                          </span>
                          <div className="text-xs font-mono font-bold text-slate-800 mt-1">
                            GPA {student.gpa} • {student.credits_completed} Cr
                          </div>
                        </div>
                      </div>

                      <div className="px-5 space-y-3">
                        <div>
                          <h3 className="font-bold text-sm text-slate-900">{student.name}</h3>
                          <div className="text-xs font-medium text-indigo-700">{student.program}</div>
                          <div className="text-[11px] text-slate-500">{student.semester}</div>
                        </div>

                        {student.bio && (
                          <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg italic">
                            "{student.bio}"
                          </p>
                        )}

                        <div className="text-xs space-y-1.5 text-slate-600 border-t border-slate-100 pt-3">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Advisor:</span>
                            <span className="font-medium">{student.advisor}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Housing:</span>
                            <span className="font-medium">{student.dorm_room || 'Off-Campus'}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Attendance Rate:</span>
                            <span className="font-bold text-emerald-600 font-mono">
                              {student.attendance_rate ?? 95}%
                            </span>
                          </div>
                          {student.emergency_contact && (
                            <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                              <span className="text-slate-400">Emergency:</span>
                              <span className="text-[11px] truncate max-w-[170px]">
                                {student.emergency_contact.name} ({student.emergency_contact.relation})
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="p-4 bg-slate-50/80 border-t border-slate-100 mt-4 flex items-center justify-between gap-2">
                      {canEdit ? (
                        <button
                          onClick={() => handleOpenEditPhotoModal(student)}
                          className="flex-1 py-1.5 px-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                          <span>{isOwnProfile ? 'Edit My Profile' : 'Edit Profile'}</span>
                        </button>
                      ) : (
                        <div className="flex-1 py-1.5 px-2 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg text-xs font-medium text-center flex items-center justify-center gap-1">
                          <span className="text-[10px]">Read Only Profile</span>
                        </div>
                      )}
                      <button
                        onClick={() => setSelectedStudentForIdCard(student)}
                        className="flex-1 py-1.5 px-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                      >
                        <IdCard className="w-3.5 h-3.5" />
                        <span>View Smart ID</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Mode 2: Smart Campus ID Badges Grid */}
          {photoViewMode === 'badges' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredStudents.map((student) => (
                <div
                  key={student.id}
                  className="bg-gradient-to-b from-slate-900 to-indigo-950 text-white rounded-2xl p-5 shadow-lg border border-indigo-900/60 relative overflow-hidden space-y-4"
                >
                  {/* Decorative background watermark */}
                  <div className="absolute top-0 right-0 -mr-10 -mt-10 w-40 h-40 bg-indigo-500/10 rounded-full blur-xl pointer-events-none" />

                  {/* ID Header with University Crest */}
                  <div className="flex items-start justify-between border-b border-indigo-800/80 pb-3">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-widest text-indigo-300">
                        {university.name}
                      </div>
                      <div className="text-[9px] text-slate-400 tracking-wider">
                        Official Campus Smart ID Card
                      </div>
                    </div>
                    <div className="flex items-center gap-1 bg-amber-400/20 text-amber-300 border border-amber-400/30 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold">
                      <Sparkles className="w-3 h-3 text-amber-300" />
                      RFID CHIP
                    </div>
                  </div>

                  {/* Photo & Primary Bio */}
                  <div className="flex gap-4">
                    <img
                      src={student.photo_url || AVATAR_PRESETS[0]}
                      alt={student.name}
                      className="w-20 h-24 rounded-lg object-cover border-2 border-indigo-400/40 shadow-md bg-slate-800 shrink-0"
                    />

                    <div className="space-y-1 text-xs">
                      <h4 className="font-bold text-sm text-white leading-tight">{student.name}</h4>
                      <div className="font-mono text-xs text-indigo-300 font-bold">{student.student_id}</div>
                      <div className="text-[11px] text-slate-300 line-clamp-2 leading-snug">
                        {student.program}
                      </div>
                      <div className="text-[10px] text-emerald-400 font-semibold pt-1">
                        Status: Active Student
                      </div>
                    </div>
                  </div>

                  {/* Hologram Barcode & Verification */}
                  <div className="pt-2 border-t border-indigo-800/60 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                    <div>
                      <div>TERM: FALL 2026</div>
                      <div>EXP: 06/2028</div>
                    </div>
                    <div className="flex items-center gap-1.5 bg-white p-1 rounded">
                      <QrCode className="w-6 h-6 text-slate-900" />
                    </div>
                  </div>

                  <div className="pt-1 flex gap-2">
                    <button
                      onClick={() => setSelectedStudentForIdCard(student)}
                      className="w-full py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Official ID Card</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 3: DIRECTORY (Standard Tab)
         ========================================================================= */}
      {activeTab === 'directory' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-2 flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search by ID, name, department, or enrollment status..."
                className="w-full text-xs bg-transparent border-0 outline-hidden text-slate-800 placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              <button
                onClick={() => setProgramFilter('All')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  programFilter === 'All' ? 'bg-indigo-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All Programs
              </button>
              {programs.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setProgramFilter(p.name)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors truncate max-w-[140px] ${
                    programFilter === p.name ? 'bg-indigo-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {p.code}
                </button>
              ))}
            </div>
          </div>

          {/* Students Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredStudents.map((student) => (
              <div
                key={student.id}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3 hover:shadow-xs transition-shadow"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      src={student.photo_url || AVATAR_PRESETS[0]}
                      alt={student.name}
                      className="w-10 h-10 rounded-full object-cover border border-slate-200"
                    />
                    <div>
                      <span className="font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                        {student.student_id}
                      </span>
                      <h3 className="font-bold text-sm text-slate-900 mt-0.5">{student.name}</h3>
                      <div className="text-[11px] text-slate-500 font-medium truncate max-w-[160px]">{student.program}</div>
                      <div className="text-[10px] text-slate-400 truncate max-w-[175px]">{student.department}</div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider ${
                        student.standing === 'Dean’s List'
                          ? 'bg-amber-100 text-amber-800 flex items-center gap-1'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {student.standing === 'Dean’s List' && <Award className="w-3 h-3 text-amber-600" />}
                      {student.standing}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${
                        (student.enrollment_status || student.status) === 'Enrolled'
                          ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200'
                          : (student.enrollment_status || student.status) === 'On Leave'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : (student.enrollment_status || student.status) === 'Graduated'
                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                    >
                      {student.enrollment_status || student.status}
                    </span>
                  </div>
                </div>

                <div className="text-xs space-y-1 text-slate-600 bg-slate-50 p-2.5 rounded-lg">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Department:</span>
                    <span className="font-medium text-slate-800 truncate max-w-[165px]">{student.department}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Semester:</span>
                    <span className="font-medium">{student.semester}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Cumulative GPA:</span>
                    <span className="font-mono font-bold text-slate-900">{student.gpa}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Attendance Rate:</span>
                    <span className="font-mono font-bold text-emerald-600">{student.attendance_rate ?? 95}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Advisor:</span>
                    <span className="truncate max-w-[140px]">{student.advisor}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 block">Tuition Dues</span>
                    <span
                      className={`font-mono font-bold ${
                        student.outstanding_fees > 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {formatCurrency(student.outstanding_fees, university.currency)}
                    </span>
                  </div>
                  {canEditStudentProfile(student.student_id) ? (
                    <button
                      onClick={() => handleOpenEditPhotoModal(student)}
                      className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                    >
                      {student.student_id === activeStudentId ? 'Edit My Profile →' : 'Edit Dossier →'}
                    </button>
                  ) : (
                    <button
                      onClick={() => setSelectedStudentForIdCard(student)}
                      className="text-xs font-semibold text-slate-500 hover:underline cursor-pointer"
                    >
                      Smart ID →
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {filteredStudents.length === 0 && (
            <div className="bg-white rounded-xl border border-[#E6E1DA] p-8 text-center space-y-2.5">
              <div className="text-sm font-serif font-bold text-[#141413]">
                No students match your current search or filter criteria
              </div>
              <p className="text-xs text-[#635E56]">
                Active filters — Search: <span className="font-mono font-semibold">{searchFilter || 'None'}</span> · Department:{' '}
                <span className="font-mono font-semibold">{departmentFilter}</span> · Enrollment Status:{' '}
                <span className="font-mono font-semibold">{enrollmentStatusFilter}</span> · Program:{' '}
                <span className="font-mono font-semibold">{programFilter}</span>
              </p>
              {hasActiveGlobalFilters && (
                <button
                  type="button"
                  onClick={handleResetGlobalFilters}
                  className="px-3.5 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-semibold cursor-pointer"
                >
                  Reset All Filters
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 4: ADMISSIONS PIPELINE (Kanban)
         ========================================================================= */}
      {activeTab === 'admissions' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {admissionStages.map((stage) => {
            const stageApplicants = applicants.filter((a) => a.status === stage.id);

            return (
              <div key={stage.id} className="bg-slate-100/80 rounded-xl p-3 flex flex-col min-h-[500px]">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200">
                  <span className="font-bold text-xs text-slate-800">{stage.label}</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 bg-white rounded-full text-slate-600 shadow-2xs">
                    {stageApplicants.length}
                  </span>
                </div>

                <div className="space-y-3 flex-1 overflow-y-auto">
                  {stageApplicants.length === 0 ? (
                    <div className="text-center py-10 text-[11px] text-slate-400">No applicants in queue</div>
                  ) : (
                    stageApplicants.map((app) => (
                      <div
                        key={app.id}
                        className="bg-white rounded-lg p-3.5 border border-slate-200 shadow-2xs space-y-2 hover:shadow-xs transition-shadow"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="font-bold text-xs text-slate-900">{app.applicant_name}</div>
                            <div className="text-[11px] text-slate-500 font-medium truncate max-w-[150px]">
                              {app.program_applied}
                            </div>
                          </div>
                          <span className="font-mono font-bold text-xs text-indigo-700 bg-indigo-50 px-1 py-0.5 rounded">
                            {app.prior_gpa} GPA
                          </span>
                        </div>

                        {app.sat_act_score && (
                          <div className="text-[10px] font-mono text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded inline-block">
                            {app.sat_act_score}
                          </div>
                        )}

                        <div className="text-[10px] text-slate-600 bg-slate-50 p-2 rounded italic">
                          {app.notes}
                        </div>

                        {/* Progression Actions */}
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                          {canEditOverall ? (
                            <>
                              {app.status === 'Applied' && (
                                <button
                                  onClick={() => updateApplicantStatus(app.id, 'Under Review')}
                                  className="text-blue-600 font-medium hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <span>Send to Committee</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                              {app.status === 'Under Review' && (
                                <button
                                  onClick={() => updateApplicantStatus(app.id, 'Accepted')}
                                  className="text-emerald-600 font-medium hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <span>Offer Admission</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                              {app.status === 'Accepted' && (
                                <button
                                  onClick={() => admitApplicantToStudent(app.id)}
                                  className="w-full py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-center flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Matriculate as Student</span>
                                </button>
                              )}
                              {app.status === 'Enrolled' && (
                                <span className="text-indigo-600 font-bold flex items-center gap-1">
                                  <GraduationCap className="w-3.5 h-3.5" /> Enrolled & Registered
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">
                              {app.status === 'Enrolled' ? 'Matriculated' : 'Admissions under Principal review'}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* =========================================================================
          MODAL 1: EDIT STUDENT PHOTO & PROFILE
         ========================================================================= */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Edit Student Photo & Dossier</h2>
                <p className="text-slate-500 text-[11px] mt-0.5">
                  Update portrait image URL, preset selection, bio, and emergency contact for {editingStudent.name}
                </p>
              </div>
              <button
                onClick={() => setEditingStudent(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveStudentPhoto} className="space-y-4">
              {/* Photo Preview & URL */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block font-semibold text-slate-700">Student Portrait Photograph (JPEG / PNG / WebP ≤ 2MB)</label>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    editingStudent.photo_approval_status === 'Pending Approval'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}>
                    Status: {editingStudent.photo_approval_status || 'Approved'}
                  </span>
                </div>
                {currentRole === 'student' && (
                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                    Note: Student-uploaded photos are saved as <strong>Pending Approval</strong> until verified by College Administration. Your current approved photo remains active until approval.
                  </div>
                )}
                {photoUploadError && (
                  <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 font-semibold">
                    {photoUploadError}
                  </div>
                )}
                <div className="flex items-center gap-4">
                  <img
                    src={editPhotoUrl || AVATAR_PRESETS[0]}
                    alt="Preview"
                    className="w-16 h-16 rounded-xl object-cover border-2 border-indigo-200 shadow-sm"
                  />
                  <div className="flex-1 space-y-1.5">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoFileChange}
                      className="w-full text-[11px] file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[11px] file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                    />
                    <input
                      type="url"
                      value={editPhotoUrl}
                      onChange={(e) => {
                        setPhotoUploadError(null);
                        setEditPhotoUrl(e.target.value);
                      }}
                      placeholder="Or enter HTTPS image URL..."
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 focus:border-indigo-500 outline-hidden"
                    />
                    <div className="text-[10px] text-slate-400">Or pick from high-res campus avatar presets below:</div>
                  </div>
                </div>

                {/* Avatar Presets */}
                <div className="flex items-center gap-2 pt-1 overflow-x-auto">
                  {AVATAR_PRESETS.map((url, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setPhotoUploadError(null);
                        setEditPhotoUrl(url);
                      }}
                      className={`relative rounded-lg overflow-hidden border-2 cursor-pointer transition-transform shrink-0 ${
                        editPhotoUrl === url ? 'border-indigo-600 scale-105 shadow-xs' : 'border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <img src={url} alt={`Preset ${i}`} className="w-9 h-9 object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Bio */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Academic & Research Bio</label>
                <textarea
                  rows={2}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Student research interests, lab memberships, honors..."
                  className="w-full border border-slate-300 rounded-lg p-2 focus:border-indigo-500 outline-hidden"
                />
              </div>

              {/* Institutional Fields (Principal Only) or Read-Only Summary */}
              {canEditOverall ? (
                <div className="bg-amber-50/70 p-3.5 rounded-xl border border-amber-200 space-y-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900">
                    <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                    <span>Principal Executive Authority (Institutional Academic Data)</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">Student Full Name</label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">Degree Program</label>
                      <select
                        value={editProgram}
                        onChange={(e) => setEditProgram(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs outline-hidden"
                      >
                        {programs.map((p) => (
                          <option key={p.id} value={p.name}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">Semester</label>
                      <input
                        type="text"
                        value={editSemester}
                        onChange={(e) => setEditSemester(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">Cumulative GPA (0.0 - 10.0)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10"
                        value={editGPA}
                        onChange={(e) => setEditGPA(parseFloat(e.target.value) || 0)}
                        className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs outline-hidden"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">Academic Standing</label>
                      <select
                        value={editStanding}
                        onChange={(e) => setEditStanding(e.target.value as Student['standing'])}
                        className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs outline-hidden"
                      >
                        <option value="Dean’s List">Dean’s List</option>
                        <option value="Good Standing">Good Standing</option>
                        <option value="Academic Probation">Academic Probation</option>
                        <option value="Honor Roll">Honor Roll</option>
                      </select>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-700 mb-1">Institutional Academic Data (Protected)</div>
                  <div className="grid grid-cols-2 gap-2 text-slate-600 text-xs">
                    <div><span className="text-slate-400">Student ID:</span> <span className="font-mono font-bold text-slate-800">{editingStudent.student_id}</span></div>
                    <div><span className="text-slate-400">Program:</span> <span className="font-semibold text-slate-800">{editingStudent.program}</span></div>
                    <div><span className="text-slate-400">Cumulative GPA:</span> <span className="font-mono font-bold text-slate-900">{editingStudent.gpa}</span></div>
                    <div><span className="text-slate-400">Standing:</span> <span className="font-semibold text-emerald-700">{editingStudent.standing}</span></div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-2">
                    * Core institutional records (program, GPA, standing) can only be altered by the Principal under university statute.
                  </p>
                </div>
              )}

              {/* Emergency Contact */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                <span className="text-[11px] font-bold text-slate-700 block">Emergency Contact Information</span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Contact Name</label>
                    <input
                      type="text"
                      value={editEmergencyName}
                      onChange={(e) => setEditEmergencyName(e.target.value)}
                      placeholder="e.g. Katherine Lin"
                      className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Relationship</label>
                    <input
                      type="text"
                      value={editEmergencyRelation}
                      onChange={(e) => setEditEmergencyRelation(e.target.value)}
                      placeholder="Mother / Father"
                      className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Phone Number</label>
                    <input
                      type="text"
                      value={editEmergencyPhone}
                      onChange={(e) => setEditEmergencyPhone(e.target.value)}
                      placeholder="+91 98100 54321"
                      className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg cursor-pointer shadow-xs"
                >
                  Save Photo & Dossier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: PRINT OFFICIAL STUDENT SMART ID CARD
         ========================================================================= */}
      {selectedStudentForIdCard && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Campus Smart ID Card</h3>
                <p className="text-[11px] text-slate-500">Official student credential for turnstile & library access</p>
              </div>
              <button
                onClick={() => setSelectedStudentForIdCard(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            {/* Official Card Mockup */}
            <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 text-white rounded-2xl p-5 shadow-xl border border-indigo-700/50 space-y-4 relative overflow-hidden">
              <div className="flex items-center justify-between border-b border-indigo-800 pb-2.5">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-indigo-300">
                    {university.name}
                  </div>
                  <div className="text-[9px] text-slate-400">STUDENT IDENTIFICATION CARD</div>
                </div>
                <div className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30 font-mono text-[9px] font-bold">
                  RFID ENABLED
                </div>
              </div>

              <div className="flex gap-4 items-center">
                <img
                  src={selectedStudentForIdCard.photo_url || AVATAR_PRESETS[0]}
                  alt={selectedStudentForIdCard.name}
                  className="w-24 h-28 rounded-xl object-cover border-2 border-indigo-400/40 shadow-md bg-slate-800 shrink-0"
                />

                <div className="space-y-1 text-xs">
                  <div className="font-bold text-base text-white">{selectedStudentForIdCard.name}</div>
                  <div className="font-mono text-sm font-bold text-indigo-300">
                    {selectedStudentForIdCard.student_id}
                  </div>
                  <div className="text-[11px] text-slate-300 font-medium">
                    {selectedStudentForIdCard.program}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {selectedStudentForIdCard.department}
                  </div>
                  <div className="text-[10px] text-emerald-400 font-semibold pt-1">
                    Good Academic Standing
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-indigo-800/80 flex items-center justify-between text-[9px] font-mono text-slate-400">
                <div>
                  <div>ISSUED: 2026-09-01</div>
                  <div>EXPIRES: 2028-06-30</div>
                  <div className="text-[8px] text-indigo-300/80 mt-1">SHIVAJI SMART ID {selectedStudentForIdCard.student_id}</div>
                </div>
                <div className="bg-white p-1 rounded">
                  <QrCode className="w-8 h-8 text-slate-900" />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedStudentForIdCard(null)}
                className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-1.5 font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Student Card</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 3: ENROLL NEW STUDENT
         ========================================================================= */}
      {showNewStudentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4 text-xs">
            <h2 className="text-sm font-bold text-slate-900">Enroll New Shivaji College Student</h2>
            <form onSubmit={handleCreateStudent} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Student Full Name</label>
                <input
                  type="text"
                  required
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  placeholder="e.g. Alexander Thorne"
                  className="w-full h-8 border border-slate-300 rounded px-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Degree Program</label>
                <select
                  value={newStudentProgram}
                  onChange={(e) => setNewStudentProgram(e.target.value)}
                  className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                >
                  {programs.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Starting Semester</label>
                  <input
                    type="text"
                    value={newStudentSemester}
                    onChange={(e) => setNewStudentSemester(e.target.value)}
                    className="w-full h-8 border border-slate-300 rounded px-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Entry GPA</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newStudentGPA}
                    onChange={(e) => setNewStudentGPA(parseFloat(e.target.value) || 0)}
                    className="w-full h-8 border border-slate-300 rounded px-2 font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewStudentModal(false)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded cursor-pointer"
                >
                  Enroll Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 4: NEW APPLICANT
         ========================================================================= */}
      {showNewApplicantModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4 text-xs">
            <h2 className="text-sm font-bold text-slate-900">Record Admissions Applicant</h2>
            <form onSubmit={handleCreateApplicant} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Applicant Name</label>
                <input
                  type="text"
                  required
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  placeholder="e.g. Cassandra Ward"
                  className="w-full h-8 border border-slate-300 rounded px-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Degree Program Applied</label>
                <select
                  value={appProgram}
                  onChange={(e) => setAppProgram(e.target.value)}
                  className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                >
                  {programs.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Prior GPA</label>
                  <input
                    type="number"
                    step="0.01"
                    value={appPriorGPA}
                    onChange={(e) => setAppPriorGPA(parseFloat(e.target.value) || 0)}
                    className="w-full h-8 border border-slate-300 rounded px-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Test Scores</label>
                  <input
                    type="text"
                    value={appTestScore}
                    onChange={(e) => setAppTestScore(e.target.value)}
                    placeholder="SAT 1520 or GRE 330"
                    className="w-full h-8 border border-slate-300 rounded px-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Committee Notes / Background</label>
                <textarea
                  rows={2}
                  value={appNotes}
                  onChange={(e) => setAppNotes(e.target.value)}
                  placeholder="Academic credentials, research interests, awards..."
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewApplicantModal(false)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded cursor-pointer"
                >
                  Save Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 5: BACKDATED ATTENDANCE CORRECTION REQUEST (PRINCIPAL WORKFLOW)
         ========================================================================= */}
      {showCorrectionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Request Backdated Attendance Correction</h2>
                <p className="text-[11px] text-slate-500">
                  Requires Principal approval and preserves original attendance status in the audit log
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCorrectionModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleRequestCorrectionSubmit} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Student</label>
                <select
                  value={correctionStudentId}
                  onChange={(e) => setCorrectionStudentId(e.target.value)}
                  className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.student_id}>
                      {s.name} ({s.student_id}) — {s.program}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assigned Course</label>
                <select
                  value={correctionCourseId}
                  onChange={(e) => setCorrectionCourseId(e.target.value)}
                  className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.course_code}: {c.course_name} ({c.instructor})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Past Class Date</label>
                  <input
                    type="date"
                    required
                    max={serverDateIST}
                    value={correctionDate}
                    onChange={(e) => setCorrectionDate(e.target.value)}
                    className="w-full h-8 border border-slate-300 rounded px-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Proposed Status</label>
                  <select
                    value={correctionStatus}
                    onChange={(e) => setCorrectionStatus(e.target.value as AttendanceStatus)}
                    className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                  >
                    <option value="Present">Present</option>
                    <option value="Late">Late</option>
                    <option value="Excused">Excused</option>
                    <option value="Absent">Absent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mandatory Justification / Documentary Proof</label>
                <textarea
                  rows={2}
                  required
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="Provide detailed academic or medical justification for Principal review..."
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCorrectionModal(false)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded cursor-pointer"
                >
                  Submit to Principal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Principal / Admin Live Class Allocation Manager Modal */}
      {showAllocationModal && canManageClassAllocations && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-5xl w-full max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-3.5 bg-indigo-950 text-white flex items-center justify-between sticky top-0 z-10">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-300" />
                  <span>Principal &amp; Admin Real-Time Class Allocation Governance</span>
                </h3>
                <p className="text-[11px] text-indigo-200">
                  Manage professor class allocations, detect schedule/cohort conflicts, auto-enrol cohort students, and synchronize live with the 7-Level Professor Attendance Filter Bar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingAllocationId(null);
                  setShowAllocationModal(false);
                }}
                className="text-indigo-200 hover:text-white cursor-pointer text-sm font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            {/* Modal Sub-Navigation Tabs */}
            <div className="px-5 pt-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAllocModalSubView('allocations')}
                  className={`px-3.5 py-2 text-xs font-bold border-b-2 cursor-pointer transition-colors ${
                    allocModalSubView === 'allocations'
                      ? 'border-indigo-900 text-indigo-950 bg-white rounded-t-lg'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  1. Manage Class Allocations ({classAllocations.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAllocModalSubView('workload')}
                  className={`px-3.5 py-2 text-xs font-bold border-b-2 cursor-pointer transition-colors ${
                    allocModalSubView === 'workload'
                      ? 'border-indigo-900 text-indigo-950 bg-white rounded-t-lg'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  2. Professor Workload &amp; Schedule ({professorWorkloadSummaries.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAllocModalSubView('audit')}
                  className={`px-3.5 py-2 text-xs font-bold border-b-2 cursor-pointer transition-colors ${
                    allocModalSubView === 'audit'
                      ? 'border-indigo-900 text-indigo-950 bg-white rounded-t-lg'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  3. Principal Allocation Audit Trail ({allocationAuditTrail.length})
                </button>
              </div>

              <div className="text-[11px] font-mono text-emerald-700 pb-2 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                <span>Real-Time Attendance Filter Sync Active</span>
              </div>
            </div>

            <div className="p-5 space-y-6 text-xs">
              {allocModalSubView === 'allocations' && (
                <>
                  <form onSubmit={handleSaveClassAllocation} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px] flex items-center gap-2">
                        <span>
                          {editingAllocationId
                            ? `Inline Editing Allocation (${classAllocations.find((a) => a.id === editingAllocationId)?.allocation_code || editingAllocationId})`
                            : 'Create New Professor Class Allocation'}
                        </span>
                        {editingAllocationId && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Edit Mode Active
                          </span>
                        )}
                      </div>
                      {editingAllocationId && (
                        <button
                          type="button"
                          onClick={handleResetAllocationForm}
                          className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                        >
                          Cancel Inline Edit
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">1. Academic Year</label>
                        <select
                          value={allocAcademicYear}
                          onChange={(e) => setAllocAcademicYear(e.target.value)}
                          className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                        >
                          <option value="2026-2027">2026-2027</option>
                          <option value="2025-2026">2025-2026</option>
                          <option value="2024-2025">2024-2025</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">2. Course / Programme</label>
                        <select
                          value={allocProgram}
                          onChange={(e) => setAllocProgram(e.target.value)}
                          className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                        >
                          <option value="B.S. in Computer Science & Artificial Intelligence">B.S. in Computer Science & Artificial Intelligence</option>
                          <option value="M.S. in Data Science & Machine Learning">M.S. in Data Science & Machine Learning</option>
                          <option value="B.S. in Electrical & Computer Engineering">B.S. in Electrical & Computer Engineering</option>
                          <option value="B.B.A. in Quantitative Finance & Strategy">B.B.A. in Quantitative Finance & Strategy</option>
                          <option value="B.S. in Mechanical & Aerospace Systems">B.S. in Mechanical & Aerospace Systems</option>
                          <option value="MBA in Technology Leadership & Venture Strategy">MBA in Technology Leadership & Venture Strategy</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">3. Year of Study</label>
                        <select
                          value={allocYearOfStudy}
                          onChange={(e) => setAllocYearOfStudy(e.target.value)}
                          className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                        >
                          <option value="1st Year">1st Year</option>
                          <option value="2nd Year">2nd Year</option>
                          <option value="3rd Year">3rd Year</option>
                          <option value="4th Year">4th Year</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Academic Structure</label>
                        <select
                          value={allocStructure}
                          onChange={(e) => {
                            const mode = e.target.value as AcademicStructureMode;
                            setAllocStructure(mode);
                            setAllocSemester(mode === 'annual' ? 'Annual Term' : 'Semester 5 (Junior)');
                          }}
                          className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                        >
                          <option value="semester">Semester-Based</option>
                          <option value="annual">Annual Programme</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">4. Semester / Term</label>
                        <select
                          value={allocSemester}
                          onChange={(e) => setAllocSemester(e.target.value)}
                          className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                        >
                          <option value="Semester 1 (Freshman)">Semester 1 (Freshman)</option>
                          <option value="Semester 2 (Freshman)">Semester 2 (Freshman)</option>
                          <option value="Semester 2 (Graduate)">Semester 2 (Graduate)</option>
                          <option value="Semester 3 (Sophomore)">Semester 3 (Sophomore)</option>
                          <option value="Semester 4 (Sophomore)">Semester 4 (Sophomore)</option>
                          <option value="Semester 5 (Junior)">Semester 5 (Junior)</option>
                          <option value="Semester 6 (Junior)">Semester 6 (Junior)</option>
                          <option value="Semester 7 (Senior)">Semester 7 (Senior)</option>
                          <option value="Semester 8 (Senior)">Semester 8 (Senior)</option>
                          <option value="Annual Term">Annual Term</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">5. Section / Class</label>
                        <select
                          value={allocSection}
                          onChange={(e) => setAllocSection(e.target.value)}
                          className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                        >
                          <option value="Section A">Section A</option>
                          <option value="Section B">Section B</option>
                          <option value="Section C">Section C</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">6. Subject / Course</label>
                        <select
                          value={allocCourseId}
                          onChange={(e) => setAllocCourseId(e.target.value)}
                          className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                        >
                          {courses.map((crs) => (
                            <option key={crs.id} value={crs.id}>
                              {crs.course_code}: {crs.course_name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Assigned Professor</label>
                        <select
                          value={allocProfessorId}
                          onChange={(e) => setAllocProfessorId(e.target.value)}
                          className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                        >
                          <option value="FAC-1001">Dr. Robert Vance (FAC-1001)</option>
                          <option value="FAC-1002">Dr. Sarah Chen (FAC-1002)</option>
                          <option value="FAC-1003">Prof. Alan Turing (FAC-1003)</option>
                          <option value="FAC-1004">Prof. Elena Rostova (FAC-1004)</option>
                          <option value="FAC-1005">Dean Marcus Brody (FAC-1005)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Weekly Schedule Slot</label>
                        <select
                          value={allocSchedule}
                          onChange={(e) => setAllocSchedule(e.target.value)}
                          className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                        >
                          <option value="Mon / Wed 10:00 - 11:30 AM">Mon / Wed 10:00 - 11:30 AM</option>
                          <option value="Mon / Wed 02:00 - 03:30 PM">Mon / Wed 02:00 - 03:30 PM</option>
                          <option value="Tue / Thu 09:30 - 11:00 AM">Tue / Thu 09:30 - 11:00 AM</option>
                          <option value="Tue / Thu 01:30 - 03:00 PM">Tue / Thu 01:30 - 03:00 PM</option>
                          <option value="Fri 10:00 AM - 01:00 PM (Lab)">Fri 10:00 AM - 01:00 PM (Lab)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Classroom / Lecture Hall</label>
                        <input
                          type="text"
                          value={allocRoom}
                          onChange={(e) => setAllocRoom(e.target.value)}
                          placeholder="e.g. Turing Hall 204"
                          className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Subject Category Badge</label>
                        <select
                          value={allocSubjectCategory}
                          onChange={(e) => setAllocSubjectCategory(e.target.value as 'Core' | 'Elective')}
                          className="w-full h-8 border border-slate-300 rounded px-2 bg-white font-semibold"
                        >
                          <option value="Core">Core Subject</option>
                          <option value="Elective">Elective Subject</option>
                        </select>
                      </div>

                      <div className="flex flex-col justify-end">
                        <label className="flex items-center gap-2 bg-white border border-slate-200 rounded px-2.5 h-8 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={allocAutoEnrollCohort}
                            onChange={(e) => setAllocAutoEnrollCohort(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          <span className="text-[11px] font-semibold text-slate-700 truncate">
                            Auto-enroll cohort ({matchingCohortPreview.matchedCohortCount} students)
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* Live Conflict Detection Alert Banner */}
                    {liveModalConflicts.length > 0 && (
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-bold text-xs flex items-center gap-1.5 text-rose-800">
                            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                            <span>Schedule / Cohort Conflict Detected ({liveModalConflicts.length})</span>
                          </div>
                          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={allocIgnoreConflicts}
                              onChange={(e) => setAllocIgnoreConflicts(e.target.checked)}
                            />
                            <span>Principal Override (Allow Co-Teaching / Shared Slot)</span>
                          </label>
                        </div>
                        <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                          {liveModalConflicts.map((c, i) => (
                            <li key={i} className={c.severity === 'error' ? 'text-rose-800 font-semibold' : 'text-amber-900'}>
                              {c.message}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-slate-200 flex-wrap gap-2">
                      <div className="text-[11px] text-slate-600">
                        Cohort Match Preview:{' '}
                        <strong className="font-mono text-indigo-800">
                          {matchingCohortPreview.matchedCohortCount} verified students
                        </strong>{' '}
                        match {allocAcademicYear} · {allocYearOfStudy} · {allocStructure === 'annual' ? 'Annual Term' : allocSemester} · {allocSection}
                        {allocAutoEnrollCohort && matchingCohortPreview.newlyEnrolledCount > 0 && (
                          <span className="ml-1 text-emerald-700 font-semibold">
                            (+{matchingCohortPreview.newlyEnrolledCount} will be newly enrolled as {allocSubjectCategory})
                          </span>
                        )}
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-1.5 bg-indigo-900 hover:bg-indigo-800 text-white font-bold rounded-lg cursor-pointer shadow-2xs"
                      >
                        {editingAllocationId ? 'Save Inline Allocation Changes' : '+ Assign Class to Professor'}
                      </button>
                    </div>
                  </form>

                  {/* Active & Suspended Allocations Table */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        Official Institutional Class Allocations ({classAllocations.length})
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        Active: {classAllocations.filter((a) => a.active !== false).length} · Suspended: {classAllocations.filter((a) => a.active === false).length}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                      {classAllocations.map((alloc) => {
                        const isSuspended = alloc.active === false;
                        const isEditingThis = editingAllocationId === alloc.id;
                        return (
                          <div
                            key={alloc.id}
                            className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                              isEditingThis
                                ? 'bg-amber-50/70'
                                : isSuspended
                                ? 'bg-slate-50 opacity-75'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-[10px] bg-slate-200 text-slate-800 px-1.5 py-0.5 rounded">
                                  {alloc.allocation_code}
                                </span>
                                <span className="font-mono text-[11px] bg-indigo-50 text-indigo-800 px-1.5 py-0.5 rounded">
                                  {alloc.course_code}
                                </span>
                                <span>{alloc.subject || alloc.course_name}</span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                    alloc.subject_category === 'Elective'
                                      ? 'bg-purple-50 text-purple-800 border-purple-200'
                                      : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                  }`}
                                >
                                  {alloc.subject_category || 'Core'} Subject
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                    isSuspended
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {isSuspended ? 'Suspended' : 'Active'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600">
                                {alloc.academic_year} • {alloc.program} • <strong>{alloc.year_of_study}</strong> • {alloc.semester} • <strong>{alloc.section}</strong> • Prof:{' '}
                                <strong>
                                  {alloc.professor_name} ({alloc.professor_id})
                                </strong>
                              </div>
                              <div className="text-[10px] font-mono text-slate-500">
                                Schedule: {alloc.schedule || 'Mon / Wed 10:00 - 11:30 AM'} • Room: {alloc.room || 'Lecture Hall'}
                                {alloc.updated_by && ` • Last updated by ${alloc.updated_by}`}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                              {!isSuspended && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleSelectAssignedClassPreset(alloc);
                                    setShowAllocationModal(false);
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 border border-indigo-200 rounded cursor-pointer"
                                  title="Load this class allocation into the 7-level attendance filter bar"
                                >
                                  Load in Filter
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleStartInlineEditAllocation(alloc)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 border border-slate-300 rounded cursor-pointer"
                              >
                                Edit Inline
                              </button>
                              <button
                                type="button"
                                onClick={() => void toggleClassAllocationActive(alloc.id)}
                                className={`px-2.5 py-1 text-[11px] font-semibold rounded border cursor-pointer ${
                                  isSuspended
                                    ? 'text-emerald-700 hover:bg-emerald-50 border-emerald-200'
                                    : 'text-amber-800 hover:bg-amber-50 border-amber-200'
                                }`}
                              >
                                {isSuspended ? 'Activate' : 'Suspend'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteClassAllocation(alloc.id)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded cursor-pointer"
                              >
                                Revoke
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {allocModalSubView === 'workload' && (
                <div className="space-y-4">
                  <div className="text-xs text-slate-600">
                    Real-time summary of faculty teaching loads, assigned sections, weekly schedule slots, and Core vs. Elective course distributions.
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {professorWorkloadSummaries.map((prof) => (
                      <div key={prof.professor_id} className="border border-slate-200 rounded-xl p-4 bg-white space-y-3 shadow-2xs">
                        <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                          <div>
                            <div className="font-bold text-slate-900 text-xs flex items-center gap-2">
                              <span>{prof.professor_name}</span>
                              <span className="font-mono text-[10px] bg-indigo-50 text-indigo-800 px-1.5 py-0.5 rounded">
                                {prof.professor_id}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500">{prof.department}</div>
                          </div>
                          <div className="text-right font-mono">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                              {prof.active_allocations_count} Active Classes
                            </span>
                            {prof.suspended_allocations_count > 0 && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                                {prof.suspended_allocations_count} Suspended
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-2 rounded-lg font-mono text-[11px]">
                          <div>
                            <div className="text-[10px] text-slate-400 font-sans">Core Classes</div>
                            <div className="font-bold text-indigo-800">{prof.core_subjects_count}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 font-sans">Elective Classes</div>
                            <div className="font-bold text-purple-800">{prof.elective_subjects_count}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 font-sans">Sections</div>
                            <div className="font-bold text-slate-800">{prof.sections_taught.length}</div>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Weekly Teaching Schedule
                          </div>
                          {prof.weekly_schedules.length === 0 ? (
                            <div className="text-[11px] text-slate-400 italic">No active classes currently assigned</div>
                          ) : (
                            prof.weekly_schedules.map((slot) => (
                              <div
                                key={slot.allocation_code}
                                className="p-2 rounded bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 text-[11px]"
                              >
                                <div>
                                  <span className="font-mono font-bold text-indigo-900">{slot.course_code}</span>{' '}
                                  <span className="font-medium text-slate-800">{slot.subject}</span>
                                  <div className="text-[10px] text-slate-500">
                                    {slot.year_of_study} • {slot.semester} • <strong>{slot.section}</strong> ({slot.category})
                                  </div>
                                </div>
                                <div className="text-right font-mono text-[10px] text-slate-600 shrink-0">
                                  <div className="font-semibold text-slate-800">{slot.schedule}</div>
                                  <div>{slot.room}</div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {allocModalSubView === 'audit' && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 font-bold text-slate-800">
                    Principal Class Allocation &amp; Enrolment Category Audit Log ({allocationAuditTrail.length})
                  </div>
                  <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                    {allocationAuditTrail.length === 0 ? (
                      <div className="p-6 text-center text-slate-500">
                        No allocation or enrolment category changes recorded in this session yet.
                      </div>
                    ) : (
                      allocationAuditTrail.map((entry) => (
                        <div key={entry.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-900 border border-indigo-200">
                                {entry.action}
                              </span>
                              <span className="font-mono text-[11px] font-bold text-slate-800">
                                {entry.target_id}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                by <strong>{entry.actor_name}</strong> ({entry.actor_role})
                              </span>
                            </div>
                            <div className="text-xs text-slate-700">{entry.details}</div>
                          </div>
                          <div className="font-mono text-[10px] text-slate-400 shrink-0">
                            {entry.timestamp}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
