/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useERP } from '../../context/ERPContext';
import { Course, DegreeProgram, ExamGrade, CircularCategory, PrincipalCircular } from '../../types/erp';
import {
  formatCurrency,
  calculateCourseOccupancy,
  calculateGradeAndPoints,
  calculateTranscriptSGPA,
} from '../../utils/erpCalculations';
import {
  BookOpen,
  GraduationCap,
  Plus,
  Search,
  Users,
  MapPin,
  Clock,
  Award,
  FileText,
  CheckCircle2,
  Printer,
  ShieldCheck,
  Lock,
  Edit3,
  Save,
  Check,
  Download,
  AlertCircle,
  School,
  ChevronRight,
  Megaphone,
  Send,
  Trash2,
  CreditCard,
  Eye,
  X,
  RefreshCw,
  Archive,
  Calendar,
  Layers,
} from 'lucide-react';
import { FeatureUnavailableBanner } from '../common/FeatureUnavailableBanner';
import {
  getStudentsEnrolledInCentralCourse,
  computeCourseEditImpactSummary,
} from '../../services/courseRegistryService';

export const AcademicsModule: React.FC = () => {
  const {
    courses,
    programs,
    faculty,
    students,
    university,
    examGrades,
    recordExamGrade,
    bulkUpdateGrades,
    createCourse,
    updateCourse,
    deleteOrArchiveCourse,
    createDegreeProgram,
    updateDegreeProgram,
    deleteOrArchiveDegreeProgram,
    enrollStudentInCourse,
    currentRole,
    canGrade,
    canEditOverall,
    canEditCourses,
    classAllocations,
    feeInvoices,
    activeStudentId,
    currentStudent,
    activeStaffProfile,
    setPrintPreviewDoc,
    principalCirculars,
    createPrincipalCircular,
    acknowledgePrincipalCircular,
    deletePrincipalCircular,
    setActiveWorkspace,
    setIsLoginPortalOpen,
    activeModuleSubTab,
    setActiveModuleSubTab,
    publishExamResults,
    isFeatureEnabled,
    isFeatureVisible,
  } = useERP();

  const [activeTabState, setActiveTabState] = useState<'courses' | 'programs' | 'grading' | 'transcripts' | 'circulars'>(() => {
    if (
      activeModuleSubTab === 'courses' ||
      activeModuleSubTab === 'programs' ||
      activeModuleSubTab === 'grading' ||
      activeModuleSubTab === 'transcripts' ||
      activeModuleSubTab === 'circulars'
    ) {
      return activeModuleSubTab;
    }
    return 'courses';
  });

  useEffect(() => {
    if (
      activeModuleSubTab === 'courses' ||
      activeModuleSubTab === 'programs' ||
      activeModuleSubTab === 'grading' ||
      activeModuleSubTab === 'transcripts' ||
      activeModuleSubTab === 'circulars'
    ) {
      setActiveTabState(activeModuleSubTab);
    }
  }, [activeModuleSubTab]);

  const activeTab = activeTabState;
  const setActiveTab = (tab: 'courses' | 'programs' | 'grading' | 'transcripts' | 'circulars') => {
    setActiveTabState(tab);
    setActiveModuleSubTab(tab);
  };
  const [searchFilter, setSearchFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('All');

  // Principal Broadcast Circulars State
  const [circularCategoryFilter, setCircularCategoryFilter] = useState<'All' | CircularCategory>('All');
  const [circularSearch, setCircularSearch] = useState('');
  const [selectedCircularToPrint, setSelectedCircularToPrint] = useState<PrincipalCircular | null>(null);

  // Principal New Circular Form State
  const [cirTitle, setCirTitle] = useState('');
  const [cirRefNo, setCirRefNo] = useState(() => `SHIVAJI/PRIN/CIR/2026/${Math.floor(110 + Math.random() * 880)}`);
  const [cirCategory, setCirCategory] = useState<CircularCategory>('Academic Gazette');
  const [cirDepartment, setCirDepartment] = useState('All Departments');
  const [cirAudience, setCirAudience] = useState<'All Campus' | 'Students Only' | 'Faculty & Staff'>('All Campus');
  const [cirPriority, setCirPriority] = useState<'critical' | 'high' | 'normal'>('high');
  const [cirEffectiveDate, setCirEffectiveDate] = useState('2026-11-10');
  const [cirBody, setCirBody] = useState('');
  const [cirRequiresFeePayment, setCirRequiresFeePayment] = useState(false);

  // Grading & Examinations state
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id || 'crs-1');
  const [selectedGradeSemester, setSelectedGradeSemester] = useState<string>(university.current_term);
  const [gradingDrafts, setGradingDrafts] = useState<{
    [studentId: string]: { internal: number; midterm: number; final: number; remarks: string };
  }>({});

  // Transcripts state
  const [selectedStudentForTranscript, setSelectedStudentForTranscript] = useState<string>(
    currentRole === 'student' ? activeStudentId : (students[0]?.id || '')
  );

  // Sync selected course and student when switching Staff or Student accounts
  useEffect(() => {
    if (courses.length > 0 && !courses.some((c) => c.id === selectedCourseId)) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  useEffect(() => {
    if (currentRole === 'student') {
      setSelectedStudentForTranscript(activeStudentId);
    } else if (students.length > 0 && !students.some((s) => s.id === selectedStudentForTranscript)) {
      setSelectedStudentForTranscript(students[0].id);
    }
  }, [currentRole, activeStudentId, students, selectedStudentForTranscript]);

  // New Course Modal
  const [showNewCourseModal, setShowNewCourseModal] = useState(false);
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [department, setDepartment] = useState('School of Computing');
  const [credits, setCredits] = useState(4);
  const [instructor, setInstructor] = useState(faculty[0]?.name || '');
  const [maxCapacity, setMaxCapacity] = useState(50);
  const [schedule, setSchedule] = useState('Mon / Wed 10:00 - 11:30 AM');
  const [room, setRoom] = useState('Turing Hall 204');
  const [syllabusSummary, setSyllabusSummary] = useState('');
  const [newCourseDurationYears, setNewCourseDurationYears] = useState('4 Years (NEP Honours)');
  const [newCourseAcademicYear, setNewCourseAcademicYear] = useState('2026-2027');
  const [newCourseAcademicStructure, setNewCourseAcademicStructure] = useState<'semester' | 'annual'>('semester');
  const [newCourseTotalSemesters, setNewCourseTotalSemesters] = useState(8);

  // Centralized Course & Programme Editor Modal State
  const [editorTarget, setEditorTarget] = useState<
    | { kind: 'course'; record: Course }
    | { kind: 'program'; record: DegreeProgram }
    | null
  >(null);
  const [editorStep, setEditorStep] = useState<'edit' | 'confirm' | 'students'>('edit');
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editDepartment, setEditDepartment] = useState('School of Computing');
  const [editDurationYears, setEditDurationYears] = useState('4 Years (NEP Honours)');
  const [editAcademicYear, setEditAcademicYear] = useState('2026-2027');
  const [editAcademicStructure, setEditAcademicStructure] = useState<'semester' | 'annual'>('semester');
  const [editTotalSemesters, setEditTotalSemesters] = useState(8);
  const [editStatus, setEditStatus] = useState<'Active' | 'Inactive' | 'Archived'>('Active');
  // Subject Course specific fields
  const [editCredits, setEditCredits] = useState(4);
  const [editInstructor, setEditInstructor] = useState('');
  const [editMaxCapacity, setEditMaxCapacity] = useState(50);
  const [editSchedule, setEditSchedule] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editSyllabus, setEditSyllabus] = useState('');
  // Degree Programme specific fields
  const [editDegreeType, setEditDegreeType] = useState<
    'B.S.' | 'B.A.' | 'B.Com' | 'B.Eng' | 'M.S.' | 'MBA' | 'Ph.D.'
  >('B.S.');
  const [editTotalCredits, setEditTotalCredits] = useState(120);
  const [editTuitionPerCredit, setEditTuitionPerCredit] = useState(1200);
  const [editHod, setEditHod] = useState('');

  const openCourseEditor = (
    target: { kind: 'course'; record: Course } | { kind: 'program'; record: DegreeProgram },
    initialStep: 'edit' | 'students' = 'edit'
  ) => {
    setEditorTarget(target);
    setEditorStep(initialStep);
    if (target.kind === 'course') {
      const c = target.record;
      setEditName(c.course_name);
      setEditCode(c.course_code);
      setEditDepartment(c.department);
      setEditDurationYears(c.duration_years || '4 Years (NEP Honours)');
      setEditAcademicYear(c.academic_year || '2026-2027');
      setEditAcademicStructure(c.academic_structure || 'semester');
      setEditTotalSemesters(c.total_semesters ?? 8);
      setEditStatus(c.status || 'Active');
      setEditCredits(c.credits);
      setEditInstructor(c.instructor);
      setEditMaxCapacity(c.max_capacity);
      setEditSchedule(c.schedule);
      setEditRoom(c.room);
      setEditSyllabus(c.syllabus_summary || '');
    } else {
      const p = target.record;
      setEditName(p.name);
      setEditCode(p.code);
      setEditDepartment(p.department);
      setEditDurationYears(p.duration_years || '4 Years (NEP Honours)');
      setEditAcademicYear(p.academic_year || '2026-2027');
      setEditAcademicStructure(p.academic_structure || 'semester');
      setEditTotalSemesters(p.total_semesters ?? 8);
      setEditStatus(p.status || 'Active');
      setEditDegreeType(p.degree_type);
      setEditTotalCredits(p.total_credits);
      setEditTuitionPerCredit(p.tuition_per_credit);
      setEditHod(p.head_of_department);
    }
  };

  const editorImpactSummary = useMemo(() => {
    if (!editorTarget) return null;
    if (editorTarget.kind === 'course') {
      return computeCourseEditImpactSummary({
        entityType: 'course',
        existingCourse: editorTarget.record,
        updatedCourse: {
          course_name: editName.trim(),
          course_code: editCode.trim().toUpperCase(),
          department: editDepartment,
          duration_years: editDurationYears,
          academic_year: editAcademicYear.trim(),
          academic_structure: editAcademicStructure,
          total_semesters: editTotalSemesters,
          status: editStatus,
          credits: editCredits,
          instructor: editInstructor,
          max_capacity: editMaxCapacity,
          schedule: editSchedule.trim(),
          room: editRoom.trim(),
          syllabus_summary: editSyllabus.trim(),
        },
        students,
        courses,
        programs,
        classAllocations,
        examGrades,
        feeInvoices,
      });
    }
    return computeCourseEditImpactSummary({
      entityType: 'program',
      existingProgram: editorTarget.record,
      updatedProgram: {
        name: editName.trim(),
        code: editCode.trim().toUpperCase(),
        department: editDepartment,
        degree_type: editDegreeType,
        duration_years: editDurationYears,
        academic_year: editAcademicYear.trim(),
        academic_structure: editAcademicStructure,
        total_semesters: editTotalSemesters,
        status: editStatus,
        total_credits: editTotalCredits,
        tuition_per_credit: editTuitionPerCredit,
        head_of_department: editHod.trim(),
      },
      students,
      courses,
      programs,
      classAllocations,
      examGrades,
      feeInvoices,
    });
  }, [
    editorTarget,
    editName,
    editCode,
    editDepartment,
    editDurationYears,
    editAcademicYear,
    editAcademicStructure,
    editTotalSemesters,
    editStatus,
    editCredits,
    editInstructor,
    editMaxCapacity,
    editSchedule,
    editRoom,
    editSyllabus,
    editDegreeType,
    editTotalCredits,
    editTuitionPerCredit,
    editHod,
    students,
    courses,
    programs,
    classAllocations,
    examGrades,
    feeInvoices,
  ]);

  const editorEnrolledStudents = useMemo(() => {
    if (!editorTarget) return [];
    return getStudentsEnrolledInCentralCourse({
      targetId: editorTarget.record.id,
      entityType: editorTarget.kind,
      students,
      courses,
      programs,
    });
  }, [editorTarget, students, courses, programs]);

  const handleConfirmCourseOrProgramSave = async () => {
    if (!editorTarget || !canEditCourses) return;
    if (editorTarget.kind === 'course') {
      const ok = await updateCourse(editorTarget.record.id, {
        course_name: editName.trim(),
        course_code: editCode.trim().toUpperCase(),
        department: editDepartment,
        duration_years: editDurationYears,
        academic_year: editAcademicYear.trim(),
        academic_structure: editAcademicStructure,
        total_semesters: editTotalSemesters,
        status: editStatus,
        credits: editCredits,
        instructor: editInstructor,
        max_capacity: editMaxCapacity,
        schedule: editSchedule.trim(),
        room: editRoom.trim(),
        syllabus_summary: editSyllabus.trim(),
      });
      if (ok) {
        setEditorTarget(null);
      }
    } else {
      const ok = await updateDegreeProgram(editorTarget.record.id, {
        name: editName.trim(),
        code: editCode.trim().toUpperCase(),
        department: editDepartment,
        degree_type: editDegreeType,
        duration_years: editDurationYears,
        academic_year: editAcademicYear.trim(),
        academic_structure: editAcademicStructure,
        total_semesters: editTotalSemesters,
        status: editStatus,
        total_credits: editTotalCredits,
        tuition_per_credit: editTuitionPerCredit,
        head_of_department: editHod.trim(),
      });
      if (ok) {
        setEditorTarget(null);
      }
    }
  };

  const filteredCourses = (courses || []).filter((c) => {
    if (!c || typeof c !== 'object') return false;
    const q = (searchFilter || '').toLowerCase();
    const matchesSearch =
      String(c.course_code ?? '').toLowerCase().includes(q) ||
      String(c.course_name ?? '').toLowerCase().includes(q) ||
      String(c.instructor ?? '').toLowerCase().includes(q);
    const matchesDept = deptFilter === 'All' || c.department === deptFilter;
    return matchesSearch && matchesDept;
  });

  const selectedCourse = useMemo(() => {
    return courses.find((c) => c.id === selectedCourseId) || courses[0];
  }, [courses, selectedCourseId]);

  const transcriptStudent = useMemo(() => {
    const stuId = currentRole === 'student' ? activeStudentId : selectedStudentForTranscript;
    return students.find((s) => s.id === stuId || s.student_id === stuId) || students[0];
  }, [students, currentRole, activeStudentId, selectedStudentForTranscript]);

  const studentTranscriptGrades = useMemo(() => {
    if (!transcriptStudent) return [];
    return examGrades.filter((g) => {
      const matchesStudent =
        g.student_id === transcriptStudent.student_id || g.student_id === transcriptStudent.id;
      if (!matchesStudent) return false;
      // Students and parents can only view officially published examination results
      if (currentRole === 'student' || currentRole === 'parent') {
        return g.is_published !== false && g.publication_status !== 'Draft';
      }
      return true;
    });
  }, [examGrades, transcriptStudent, currentRole]);

  const transcriptSGPA = useMemo(() => {
    const publishedOnly = studentTranscriptGrades.filter(
      (g) => g.is_published !== false && g.publication_status !== 'Draft'
    );
    return calculateTranscriptSGPA(publishedOnly);
  }, [studentTranscriptGrades]);

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseCode || !courseName) return;

    createCourse({
      course_code: courseCode.toUpperCase().trim(),
      course_name: courseName.trim(),
      department,
      credits,
      instructor,
      enrolled_count: 0,
      max_capacity: maxCapacity,
      schedule,
      room,
      term: university.current_term,
      syllabus_summary: syllabusSummary || 'Comprehensive academic coursework and laboratory practicum.',
      duration_years: newCourseDurationYears,
      academic_year: newCourseAcademicYear,
      academic_structure: newCourseAcademicStructure,
      total_semesters: newCourseTotalSemesters,
      status: 'Active',
    });

    setShowNewCourseModal(false);
    setCourseCode('');
    setCourseName('');
    setSyllabusSummary('');
  };

  const filteredCirculars = useMemo(() => {
    return (principalCirculars || []).filter((cir) => {
      if (!cir || typeof cir !== 'object') return false;
      if (currentRole === 'student' && cir.target_audience === 'Faculty & Staff') {
        return false;
      }
      if (circularCategoryFilter !== 'All' && cir.category !== circularCategoryFilter) return false;
      if ((circularSearch || '').trim()) {
        const q = circularSearch.trim().toLowerCase();
        return (
          String(cir.title ?? '').toLowerCase().includes(q) ||
          String(cir.body || cir.content || '').toLowerCase().includes(q) ||
          String(cir.reference_no || cir.reference_code || '').toLowerCase().includes(q) ||
          String(cir.department ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [principalCirculars, circularCategoryFilter, circularSearch, currentRole]);

  const currentUserAckKey =
    currentRole === 'student'
      ? currentStudent?.id || activeStudentId
      : `${currentRole}-${activeStaffProfile.staffId}`;

  const handleCreateCircularSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditOverall || !cirTitle.trim() || !cirBody.trim()) return;

    createPrincipalCircular({
      reference_no: cirRefNo.trim() || `SHIVAJI/PRIN/CIR/2026/${Math.floor(110 + Math.random() * 880)}`,
      title: cirTitle.trim(),
      body: cirBody.trim(),
      category: cirCategory,
      department: cirDepartment,
      target_audience: cirAudience,
      priority: cirPriority,
      effective_date: cirEffectiveDate,
      issued_by: activeStaffProfile.name || 'Prof. Virender Bhardwaj',
      signatory_designation: 'Principal & Head of Institution, Shivaji College (DU)',
      requires_fee_payment: cirRequiresFeePayment,
    });

    setCirTitle('');
    setCirBody('');
    setCirRequiresFeePayment(false);
    setCirRefNo(`SHIVAJI/PRIN/CIR/2026/${Math.floor(110 + Math.random() * 880)}`);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E6E1DA]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-[#141413] tracking-tight font-serif">
              {currentRole === 'student'
                ? 'My Courses, Official Transcript & Campus Circulars'
                : 'Academics, Examinations & Principal Gazette'}
            </h1>
          </div>
          <p className="text-xs text-[#635E56] mt-0.5">
            {currentRole === 'student'
              ? 'View your enrolled courses, download your official University of Delhi transcript, and acknowledge Principal circulars'
              : 'Degree curricula, course schedules, faculty grade input, official transcripts, and Principal Broadcast Circulars'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setActiveTab('circulars')}
            className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-lg border transition-colors cursor-pointer ${
              activeTab === 'circulars'
                ? 'bg-[#181114] text-white border-[#181114]'
                : 'bg-[#FAF8F5] hover:bg-[#F3EFEA] text-[#9E1B34] border-[#E6E1DA]'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5 text-[#9E1B34]" />
            <span>Principal Circulars ({filteredCirculars.length})</span>
          </button>

          {canEditOverall && (
            <button
              onClick={() => setShowNewCourseModal(true)}
              className="flex items-center gap-1.5 bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-semibold px-3.5 py-2 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register Course</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E6E1DA] overflow-x-auto">
        <button
          onClick={() => setActiveTab('courses')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'courses'
              ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
              : 'border-transparent text-[#635E56] hover:text-[#141413]'
          }`}
        >
          {currentRole === 'student' ? `My Course Catalog (${courses.length})` : `Course Catalog (${courses.length})`}
        </button>
        <button
          onClick={() => setActiveTab('programs')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'programs'
              ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
              : 'border-transparent text-[#635E56] hover:text-[#141413]'
          }`}
        >
          Degree Programs ({programs.length})
        </button>
        {currentRole !== 'student' && isFeatureVisible('feature.exams.marks_entry') && (
          <button
            onClick={() => setActiveTab('grading')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'grading'
                ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
                : 'border-transparent text-[#635E56] hover:text-[#141413]'
            }`}
          >
            <Award className="w-3.5 h-3.5 text-[#9E1B34]" />
            <span>Grading &amp; Examinations (Faculty)</span>
          </button>
        )}
        {isFeatureVisible('feature.exams.transcripts_cgpa') && (
          <button
            onClick={() => setActiveTab('transcripts')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'transcripts'
                ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
                : 'border-transparent text-[#635E56] hover:text-[#141413]'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5 text-[#9E1B34]" />
            <span>{currentRole === 'student' ? 'My Official Transcript' : 'Official Transcripts'}</span>
          </button>
        )}
        <button
          onClick={() => setActiveTab('circulars')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'circulars'
              ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
              : 'border-transparent text-[#635E56] hover:text-[#141413]'
          }`}
        >
          <Megaphone className="w-3.5 h-3.5 text-[#9E1B34]" />
          <span>Principal Broadcast Circulars ({filteredCirculars.length})</span>
        </button>
      </div>

      {activeTab === 'grading' && !isFeatureEnabled('feature.exams.marks_entry') && (
        <FeatureUnavailableBanner compact featureId="feature.exams.marks_entry" />
      )}
      {activeTab === 'transcripts' && !isFeatureEnabled('feature.exams.transcripts_cgpa') && (
        <FeatureUnavailableBanner compact featureId="feature.exams.transcripts_cgpa" />
      )}

      {/* Courses Tab */}
      {activeTab === 'courses' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-2 flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search course code, title, or instructor..."
                className="w-full text-xs bg-transparent border-0 outline-hidden text-slate-800 placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              {['All', 'School of Computing', 'School of Engineering', 'School of Life Sciences', 'School of Management'].map((dept) => (
                <button
                  key={dept}
                  onClick={() => setDeptFilter(dept)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors truncate max-w-[160px] ${
                    deptFilter === dept ? 'bg-indigo-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {dept.replace('School of ', '')}
                </button>
              ))}
            </div>
          </div>

          {/* Courses List */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCourses.map((course) => {
              const enrolledRoster = getStudentsEnrolledInCentralCourse({
                targetId: course.id,
                entityType: 'course',
                students,
                courses,
                programs,
              });
              const effectiveEnrolledCount = Math.max(course.enrolled_count || 0, enrolledRoster.length);
              const occupancy = calculateCourseOccupancy(effectiveEnrolledCount, course.max_capacity);
              const isFull = effectiveEnrolledCount >= course.max_capacity;
              const courseStatus = course.status || 'Active';

              return (
                <div
                  key={course.id}
                  className={`bg-white rounded-xl border p-5 shadow-2xs space-y-3 flex flex-col justify-between transition-all ${
                    courseStatus !== 'Active' ? 'border-amber-200 bg-amber-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                          {course.course_code}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          ID: {course.id}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            courseStatus === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                          }`}
                        >
                          {courseStatus}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                        {course.credits} Credits
                      </span>
                    </div>

                    <h3 className="font-bold text-sm text-slate-900 leading-snug">{course.course_name}</h3>
                    <div className="text-[11px] text-slate-500 flex items-center justify-between">
                      <span>{course.department}</span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {course.duration_years ?? 1} Yr • {course.academic_structure || 'Semester'} ({course.total_semesters ?? 2} Sem)
                      </span>
                    </div>

                    {course.syllabus_summary && (
                      <p className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded leading-relaxed">
                        {course.syllabus_summary}
                      </p>
                    )}

                    <div className="text-xs space-y-1 text-slate-600 pt-1">
                      <div className="flex items-center gap-1.5 font-medium text-slate-800">
                        <Users className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Instructor: {course.instructor}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{course.schedule}</span>
                      </div>
                      <div className="flex items-center gap-1.5 justify-between">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          <span>{course.room}</span>
                        </div>
                        <span className="font-mono text-[10px] text-slate-500">
                          AY {course.academic_year || '2026-2027'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Enrollment Progress & Actions */}
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">
                        Enrollment: <strong className="text-slate-900 font-mono tabular-nums">{effectiveEnrolledCount}</strong> / {course.max_capacity}
                      </span>
                      <span className={`font-bold font-mono tabular-nums ${isFull ? 'text-rose-600' : 'text-indigo-600'}`}>
                        {occupancy}% Full
                      </span>
                    </div>

                    <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isFull ? 'bg-rose-600' : 'bg-indigo-600'
                        }`}
                        style={{ width: `${occupancy}%` }}
                      ></div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => openCourseEditor({ kind: 'course', record: course }, 'students')}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-600" />
                        <span>Students ({enrolledRoster.length})</span>
                      </button>

                      {canEditCourses ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openCourseEditor({ kind: 'course', record: course }, 'edit')}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Course</span>
                          </button>
                          <button
                            type="button"
                            title={
                              effectiveEnrolledCount > 0
                                ? 'Courses with enrolled students cannot be deleted; click to view Archive guard'
                                : 'Archive or delete course'
                            }
                            onClick={() => void deleteOrArchiveCourse(course.id)}
                            className="inline-flex items-center justify-center p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 transition-colors cursor-pointer shrink-0"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 px-2 py-1">
                          <Lock className="w-3 h-3" />
                          <span>Official Registry</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Programs Tab */}
      {activeTab === 'programs' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">Centralized Degree Programmes Registry</h2>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Single Source of Truth
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                All student admissions, bulk uploads, attendance sheets, examinations, and fee ledgers synchronize via immutable Programme IDs.
              </p>
            </div>
            {!canEditCourses && (
              <div className="flex items-center gap-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
                <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Read-Only: Only Super Admin, Principal &amp; Authorised Administration can edit courses</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {programs.map((prog) => {
              const enrolledStudentsInProg = getStudentsEnrolledInCentralCourse({
                targetId: prog.id,
                entityType: 'program',
                students,
                courses,
                programs,
              });
              const progStatus = prog.status || 'Active';

              return (
                <div
                  key={prog.id}
                  className={`bg-white rounded-xl border p-6 shadow-2xs space-y-4 flex flex-col justify-between ${
                    progStatus !== 'Active' ? 'border-amber-200 bg-amber-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                            {prog.code}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            ID: {prog.id}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              progStatus === 'Active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-100 text-amber-800 border border-amber-300'
                            }`}
                          >
                            {progStatus}
                          </span>
                        </div>
                        <h3 className="font-bold text-base text-slate-900 mt-2 leading-snug">{prog.name}</h3>
                        <div className="text-xs text-slate-500 mt-0.5">{prog.department}</div>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded bg-slate-100 text-slate-800 shrink-0">
                        {prog.degree_type}
                      </span>
                    </div>

                    <div className="text-xs space-y-2 text-slate-600 bg-slate-50 p-3 rounded-lg">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Course Duration &amp; Structure:</span>
                        <span className="font-mono font-bold text-slate-800">
                          {prog.duration_years ?? 4} Years • {prog.academic_structure || 'Semester'} ({prog.total_semesters ?? 8} Sem)
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Academic Year:</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {prog.academic_year || '2026-2027'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Total Degree Credits:</span>
                        <span className="font-mono font-bold text-slate-800">{prog.total_credits} Credits</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Tuition Rate:</span>
                        <span className="font-mono font-semibold text-emerald-700">
                          {formatCurrency(prog.tuition_per_credit, university.currency)} / Credit
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Department Chair:</span>
                        <span className="font-medium text-slate-800">{prog.head_of_department}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Enrolled Students (Linked by ID):</span>
                      <span className="font-bold text-slate-900 font-mono tabular-nums">
                        {enrolledStudentsInProg.length} Enrolled
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => openCourseEditor({ kind: 'program', record: prog }, 'students')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>View Enrolled ({enrolledStudentsInProg.length})</span>
                      </button>

                      {canEditCourses && (
                        <>
                          <button
                            type="button"
                            onClick={() => openCourseEditor({ kind: 'program', record: prog }, 'edit')}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Course</span>
                          </button>
                          <button
                            type="button"
                            title={
                              enrolledStudentsInProg.length > 0
                                ? 'Cannot delete course with enrolled students; click to trigger Archive protection'
                                : 'Archive or delete degree programme'
                            }
                            onClick={() => void deleteOrArchiveDegreeProgram(prog.id)}
                            className="inline-flex items-center justify-center p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 transition-colors cursor-pointer shrink-0"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Grading & Examinations Sub-Module Tab */}
      {activeTab === 'grading' && (
        <div className="space-y-6">
          {/* Module Selector & Controls */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-slate-100">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-indigo-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Grading & Examinations Control Panel
                  </h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200">
                    UGC CBCS Evaluation
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Input student continuous evaluation, mid-term examinations, and final semester grades
                </p>
              </div>

              {/* Course Selector Dropdown */}
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                    Select Course:
                  </label>
                  <select
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-hidden cursor-pointer"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.course_code} - {c.course_name} ({c.instructor})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                    Semester:
                  </label>
                  <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1.5 rounded-lg border border-indigo-100">
                    {university.current_term}
                  </span>
                </div>
              </div>
            </div>

            {/* Course Summary Banner */}
            {selectedCourse && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 bg-slate-50 p-3.5 rounded-lg border border-slate-100 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
                    Course Code & Title
                  </span>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {selectedCourse.course_code}: {selectedCourse.course_name}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
                    Assigned Faculty Instructor
                  </span>
                  <div className="font-semibold text-slate-800 mt-0.5 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{selectedCourse.instructor}</span>
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
                    Academic Credits & Department
                  </span>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {selectedCourse.credits} Credits • {selectedCourse.department}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
                    Evaluation Weightage
                  </span>
                  <div className="font-semibold text-indigo-700 mt-0.5">
                    Internal (25) + Midterm (25) + End-Sem (50) = 100
                  </div>
                </div>
              </div>
            )}

            {/* RBAC Notification Banner */}
            {!canGrade ? (
              <div className="flex items-center gap-2.5 bg-amber-50 border border-amber-200 text-amber-900 px-4 py-2.5 rounded-lg text-xs">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                <div className="flex-1">
                  <span className="font-bold">Student / View-Only Access: </span>
                  Grade inputs are read-only. Per institutional regulations, marks can only be recorded and submitted by faculty members or the Principal.
                </div>
                <span className="text-[10px] bg-amber-200/70 text-amber-900 font-bold px-2 py-0.5 rounded">
                  Locked
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-lg text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <div className="flex-1">
                  <span className="font-bold">Faculty Grading Mode Active: </span>
                  Enter marks for continuous internal evaluation, mid-semester assessment, and end-semester examinations. Totals, UGC letter grades (A+, A, B+), and grade points calculate automatically.
                </div>
                <span className="text-[10px] bg-emerald-200 text-emerald-900 font-bold px-2 py-0.5 rounded">
                  Authorized
                </span>
              </div>
            )}
          </div>

          {/* Student Grade Entry Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700">
                  Student Examination Roster ({students.length} Candidates)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Course: {selectedCourse?.course_code} - {selectedCourse?.course_name}
                </p>
              </div>

              {canGrade && (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => {
                      // Bulk save all drafts
                      const gradesToSave: ExamGrade[] = students.map((stu) => {
                        const draft = gradingDrafts[stu.student_id];
                        const existing = examGrades.find(
                          (g) =>
                            (g.student_id === stu.student_id || g.student_name === stu.name) &&
                            g.course_id === selectedCourse?.id
                        );
                        const internal = draft?.internal !== undefined ? draft.internal : (existing?.internal_marks ?? 22);
                        const midterm = draft?.midterm !== undefined ? draft.midterm : (existing?.midterm_marks ?? 21);
                        const finalExam = draft?.final !== undefined ? draft.final : (existing?.final_marks ?? 45);
                        const total = internal + midterm + finalExam;
                        const calc = calculateGradeAndPoints(total);

                        return {
                          id: existing?.id || 'grd-' + Date.now() + '-' + stu.id,
                          student_id: stu.student_id,
                          student_name: stu.name,
                          course_id: selectedCourse?.id || 'crs-1',
                          course_code: selectedCourse?.course_code || 'CS-301',
                          course_name: selectedCourse?.course_name || 'Operating Systems',
                          semester: stu.semester,
                          internal_marks: internal,
                          midterm_marks: midterm,
                          final_marks: finalExam,
                          total_marks: total,
                          letter_grade: calc.letter_grade,
                          grade_point: calc.grade_point,
                          credits: selectedCourse?.credits || 4,
                          status: calc.status,
                          evaluation_date: new Date().toISOString().split('T')[0],
                          graded_by: selectedCourse?.instructor || 'Faculty',
                          remarks: draft?.remarks || existing?.remarks || 'Evaluated per UGC norms',
                        };
                      });
                      bulkUpdateGrades(gradesToSave);
                    }}
                    className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xs cursor-pointer transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Marks as Draft</span>
                  </button>
                  {canEditOverall && (
                    <button
                      type="button"
                      onClick={() => publishExamResults(selectedCourse?.id, university.current_term)}
                      className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-xs cursor-pointer transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Publish Official Results &amp; Recalculate CGPA</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px]">
                  <tr>
                    <th className="py-3 px-3">Roll No & Student</th>
                    <th className="py-3 px-2 text-center w-28">Internal (Max 25)</th>
                    <th className="py-3 px-2 text-center w-28">Midterm (Max 25)</th>
                    <th className="py-3 px-2 text-center w-28">End-Sem (Max 50)</th>
                    <th className="py-3 px-2 text-center w-24">Total (100)</th>
                    <th className="py-3 px-2 text-center w-24">Grade & GP</th>
                    <th className="py-3 px-2 text-center w-24">Status</th>
                    <th className="py-3 px-3">Remarks</th>
                    {canGrade && <th className="py-3 px-3 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((stu) => {
                    const existingGrade = examGrades.find(
                      (g) =>
                        (g.student_id === stu.student_id || g.student_name === stu.name) &&
                        (g.course_id === selectedCourse?.id || g.course_code === selectedCourse?.course_code)
                    );

                    const draft = gradingDrafts[stu.student_id];
                    const internalVal = draft?.internal !== undefined ? draft.internal : (existingGrade?.internal_marks ?? 22);
                    const midtermVal = draft?.midterm !== undefined ? draft.midterm : (existingGrade?.midterm_marks ?? 21);
                    const finalVal = draft?.final !== undefined ? draft.final : (existingGrade?.final_marks ?? 44);
                    const totalVal = Math.min(100, Math.max(0, internalVal + midtermVal + finalVal));
                    const gradeCalc = calculateGradeAndPoints(totalVal);
                    const remarksVal = draft?.remarks !== undefined ? draft.remarks : (existingGrade?.remarks || '');

                    const isStudentUser = currentRole === 'student' && (activeStudentId === stu.id || activeStudentId === stu.student_id);

                    return (
                      <tr
                        key={stu.id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          isStudentUser ? 'bg-indigo-50/40 font-medium' : ''
                        }`}
                      >
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            {stu.photo_url ? (
                              <img
                                src={stu.photo_url}
                                alt={stu.name}
                                className="w-7 h-7 rounded-full object-cover border border-slate-200"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center font-bold text-[10px] text-slate-600">
                                {String(stu.name || stu.student_id || 'ST').slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                <span>{stu.name}</span>
                                {isStudentUser && (
                                  <span className="text-[9px] bg-indigo-100 text-indigo-700 px-1.5 py-0.2 rounded font-bold">
                                    You
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                {stu.student_id} • {stu.program}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Internal Marks (0 - 25) */}
                        <td className="py-2.5 px-2 text-center">
                          <input
                            type="number"
                            min="0"
                            max="25"
                            disabled={!canGrade}
                            value={internalVal}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(25, parseFloat(e.target.value) || 0));
                              setGradingDrafts((prev) => ({
                                ...prev,
                                [stu.student_id]: {
                                  internal: val,
                                  midterm: midtermVal,
                                  final: finalVal,
                                  remarks: remarksVal,
                                },
                              }));
                            }}
                            className={`w-16 h-8 text-center font-mono font-semibold rounded border ${
                              canGrade
                                ? 'border-slate-300 bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600'
                                : 'border-slate-200 bg-slate-50 text-slate-600 cursor-not-allowed'
                            }`}
                          />
                        </td>

                        {/* Midterm Marks (0 - 25) */}
                        <td className="py-2.5 px-2 text-center">
                          <input
                            type="number"
                            min="0"
                            max="25"
                            disabled={!canGrade}
                            value={midtermVal}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(25, parseFloat(e.target.value) || 0));
                              setGradingDrafts((prev) => ({
                                ...prev,
                                [stu.student_id]: {
                                  internal: internalVal,
                                  midterm: val,
                                  final: finalVal,
                                  remarks: remarksVal,
                                },
                              }));
                            }}
                            className={`w-16 h-8 text-center font-mono font-semibold rounded border ${
                              canGrade
                                ? 'border-slate-300 bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600'
                                : 'border-slate-200 bg-slate-50 text-slate-600 cursor-not-allowed'
                            }`}
                          />
                        </td>

                        {/* End-Semester Final (0 - 50) */}
                        <td className="py-2.5 px-2 text-center">
                          <input
                            type="number"
                            min="0"
                            max="50"
                            disabled={!canGrade}
                            value={finalVal}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(50, parseFloat(e.target.value) || 0));
                              setGradingDrafts((prev) => ({
                                ...prev,
                                [stu.student_id]: {
                                  internal: internalVal,
                                  midterm: midtermVal,
                                  final: val,
                                  remarks: remarksVal,
                                },
                              }));
                            }}
                            className={`w-16 h-8 text-center font-mono font-semibold rounded border ${
                              canGrade
                                ? 'border-slate-300 bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600'
                                : 'border-slate-200 bg-slate-50 text-slate-600 cursor-not-allowed'
                            }`}
                          />
                        </td>

                        {/* Total Marks */}
                        <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-900 text-sm">
                          {totalVal} <span className="text-[10px] text-slate-400 font-normal">/100</span>
                        </td>

                        {/* Letter Grade & Grade Point */}
                        <td className="py-2.5 px-2 text-center">
                          <span
                            className={`inline-block font-mono font-bold text-xs px-2 py-0.5 rounded ${
                              gradeCalc.letter_grade === 'A+' || gradeCalc.letter_grade === 'A'
                                ? 'bg-emerald-100 text-emerald-800'
                                : gradeCalc.letter_grade === 'B+' || gradeCalc.letter_grade === 'B'
                                ? 'bg-blue-100 text-blue-800'
                                : gradeCalc.letter_grade === 'C' || gradeCalc.letter_grade === 'P'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {gradeCalc.letter_grade} ({gradeCalc.grade_point.toFixed(1)})
                          </span>
                        </td>

                        {/* Status */}
                        <td className="py-2.5 px-2 text-center">
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                              gradeCalc.status === 'Passed'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {gradeCalc.status}
                          </span>
                        </td>

                        {/* Remarks */}
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            disabled={!canGrade}
                            value={remarksVal}
                            placeholder={canGrade ? 'Faculty appraisal notes...' : 'No remarks'}
                            onChange={(e) => {
                              setGradingDrafts((prev) => ({
                                ...prev,
                                [stu.student_id]: {
                                  internal: internalVal,
                                  midterm: midtermVal,
                                  final: finalVal,
                                  remarks: e.target.value,
                                },
                              }));
                            }}
                            className={`w-full h-8 text-xs px-2 rounded border ${
                              canGrade
                                ? 'border-slate-200 bg-white'
                                : 'border-transparent bg-transparent text-slate-500'
                            }`}
                          />
                        </td>

                        {/* Action Save Single Row */}
                        {canGrade && (
                          <td className="py-2.5 px-3 text-right">
                            <button
                              onClick={() => {
                                if (!selectedCourse) return;
                                recordExamGrade({
                                  student_id: stu.student_id,
                                  student_name: stu.name,
                                  course_id: selectedCourse.id,
                                  course_code: selectedCourse.course_code,
                                  course_name: selectedCourse.course_name,
                                  semester: stu.semester,
                                  internal_marks: internalVal,
                                  midterm_marks: midtermVal,
                                  final_marks: finalVal,
                                  total_marks: totalVal,
                                  letter_grade: gradeCalc.letter_grade,
                                  grade_point: gradeCalc.grade_point,
                                  credits: selectedCourse.credits,
                                  status: gradeCalc.status,
                                  graded_by: selectedCourse.instructor,
                                  remarks: remarksVal,
                                });
                              }}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-indigo-600 hover:text-white text-slate-700 rounded text-xs font-semibold cursor-pointer transition-colors shadow-2xs"
                              title="Save individual student grade"
                            >
                              Save
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Official Academic Transcripts Sub-Module Tab */}
      {activeTab === 'transcripts' && (
        <div className="space-y-6">
          {/* Transcript Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Official Academic Transcript Generator
                </h2>
                <p className="text-xs text-slate-500">
                  Certified University of Delhi academic transcript with SGPA, CGPA & Examination Seal
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Student selector */}
              {currentRole === 'student' ? (
                <div className="flex items-center gap-2 bg-indigo-50 px-3 py-1.5 rounded-lg border border-indigo-200 text-xs">
                  <span className="font-semibold text-slate-600">Student:</span>
                  <span className="font-bold text-indigo-900">{transcriptStudent?.name}</span>
                  <span className="text-[10px] text-indigo-700 font-mono">({transcriptStudent?.student_id})</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-600">Select Student:</label>
                  <select
                    value={selectedStudentForTranscript}
                    onChange={(e) => setSelectedStudentForTranscript(e.target.value)}
                    className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 cursor-pointer focus:outline-hidden"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.student_id}) - {s.program}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                onClick={() => {
                  window.print();
                }}
                className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg shadow-xs cursor-pointer transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Official Transcript</span>
              </button>
            </div>
          </div>

          {/* Printable Official Transcript Document */}
          {transcriptStudent && (
            <div className="bg-white border-2 border-slate-300 rounded-xl shadow-lg p-8 max-w-4xl mx-auto space-y-6 text-slate-900 print:shadow-none print:border-none print:p-0">
              {/* Header Letterhead */}
              <div className="text-center pb-6 border-b-2 border-indigo-950 space-y-1">
                <div className="flex items-center justify-center gap-2 text-indigo-900 font-black text-sm tracking-widest uppercase">
                  <School className="w-5 h-5 text-indigo-700" />
                  <span>University of Delhi</span>
                </div>
                <h1 className="text-2xl font-black tracking-tight text-slate-950 uppercase font-serif">
                  Shivaji College
                </h1>
                <p className="text-xs text-slate-600 font-medium">
                  (Accredited with Grade 'A' by NAAC • Founded 1961)
                </p>
                <p className="text-[11px] text-slate-500">
                  Ring Road, Raja Garden, New Delhi - 110027, India • Website: shivaji.du.ac.in
                </p>
                <div className="pt-2">
                  <span className="inline-block bg-indigo-900 text-white font-bold text-xs uppercase tracking-widest px-4 py-1 rounded-sm shadow-2xs">
                    Official Academic Transcript & Cumulative Grade Card
                  </span>
                </div>
              </div>

              {/* Student Metadata Card */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider block">
                    Student Full Name
                  </span>
                  <div className="font-bold text-slate-900 text-sm mt-0.5">{transcriptStudent.name}</div>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider block">
                    College Roll / Student ID
                  </span>
                  <div className="font-mono font-bold text-indigo-900 text-sm mt-0.5">
                    {transcriptStudent.student_id}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider block">
                    Academic Program
                  </span>
                  <div className="font-semibold text-slate-800 mt-0.5">{transcriptStudent.program}</div>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider block">
                    Department / Faculty
                  </span>
                  <div className="font-semibold text-slate-800 mt-0.5">{transcriptStudent.department}</div>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider block">
                    Semester & Standing
                  </span>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {transcriptStudent.semester} • <span className="text-emerald-700">{transcriptStudent.standing}</span>
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider block">
                    Date of Issue
                  </span>
                  <div className="font-mono text-slate-700 mt-0.5">
                    {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </div>
                </div>
              </div>

              {/* Courses & Examination Results Table */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between">
                  <span>Course-Wise Academic Performance (CBCS Scale)</span>
                  <span className="text-indigo-600 font-normal">Term: {university.current_term}</span>
                </h3>

                <div className="border border-slate-300 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">Code</th>
                        <th className="py-2.5 px-3">Course Title</th>
                        <th className="py-2.5 px-2 text-center">Credits</th>
                        <th className="py-2.5 px-2 text-center">Internal (25)</th>
                        <th className="py-2.5 px-2 text-center">Midterm (25)</th>
                        <th className="py-2.5 px-2 text-center">End-Sem (50)</th>
                        <th className="py-2.5 px-2 text-center">Total (100)</th>
                        <th className="py-2.5 px-2 text-center">Letter Grade</th>
                        <th className="py-2.5 px-2 text-center">Grade Point</th>
                        <th className="py-2.5 px-3 text-right">Credit Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {studentTranscriptGrades.length > 0 ? (
                        studentTranscriptGrades.map((g) => {
                          const creditPts = (g.credits || 4) * (g.grade_point || 0);
                          return (
                            <tr key={g.id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                                {g.course_code}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-900">
                                {g.course_name}
                              </td>
                              <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-800">
                                {g.credits}
                              </td>
                              <td className="py-2.5 px-2 text-center font-mono text-slate-700">
                                {g.internal_marks}
                              </td>
                              <td className="py-2.5 px-2 text-center font-mono text-slate-700">
                                {g.midterm_marks}
                              </td>
                              <td className="py-2.5 px-2 text-center font-mono text-slate-700">
                                {g.final_marks}
                              </td>
                              <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-900">
                                {g.total_marks}
                              </td>
                              <td className="py-2.5 px-2 text-center">
                                <span className="font-bold text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-900">
                                  {g.letter_grade}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 text-center font-mono font-bold text-indigo-700">
                                {g.grade_point.toFixed(1)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                                {creditPts.toFixed(1)}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={10} className="py-6 text-center text-slate-400">
                            No graded courses found for this student. Use the Grading & Examinations tab to enter marks.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* GPA & Classification Summary Card */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-indigo-50/50 p-4 rounded-xl border border-indigo-100 text-xs">
                <div>
                  <span className="text-slate-500 font-bold uppercase text-[10px] tracking-wider block">
                    Semester SGPA
                  </span>
                  <div className="text-2xl font-black text-indigo-900 font-mono mt-0.5">
                    {transcriptSGPA > 0 ? transcriptSGPA.toFixed(2) : transcriptStudent.gpa.toFixed(2)}
                    <span className="text-xs font-normal text-slate-500 ml-1">/ 10.00</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">UGC 10-Point CBCS Scale</div>
                </div>

                <div>
                  <span className="text-slate-500 font-bold uppercase text-[10px] tracking-wider block">
                    Cumulative Credits & CGPA
                  </span>
                  <div className="text-2xl font-black text-emerald-800 font-mono mt-0.5">
                    {transcriptStudent.gpa.toFixed(2)}
                    <span className="text-xs font-normal text-slate-500 ml-1">/ 10.00</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Total Credits Earned: <strong className="text-slate-800">{transcriptStudent.credits_completed} Credits</strong>
                  </div>
                </div>

                <div>
                  <span className="text-slate-500 font-bold uppercase text-[10px] tracking-wider block">
                    Final Result & Division
                  </span>
                  <div className="text-base font-bold text-emerald-700 mt-1 flex items-center gap-1.5">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>PASSED - First Division</span>
                  </div>
                  <div className="text-[10px] text-slate-600 mt-0.5">Eligible for Degree Conferral</div>
                </div>
              </div>

              {/* Grading Legend */}
              <div className="pt-2 border-t border-slate-200 text-[10px] text-slate-500 space-y-1">
                <span className="font-bold text-slate-700 uppercase tracking-wider block">
                  University of Delhi Grading System (CBCS):
                </span>
                <p>
                  O / A+ (Outstanding: 10 GP, 90-100%) • A (Excellent: 9 GP, 80-89%) • B+ (Very Good: 8 GP, 70-79%) • B (Good: 7 GP, 60-69%) • C (Above Average: 6 GP, 50-59%) • P (Pass: 5 GP, 40-49%) • F (Fail: 0 GP, &lt;40%)
                </p>
              </div>

              {/* Signatures & Seal Block */}
              <div className="pt-8 flex items-end justify-between border-t-2 border-slate-200 text-xs">
                <div className="text-center w-48 space-y-1">
                  <div className="h-10 flex items-center justify-center font-serif italic text-indigo-950 font-bold text-sm">
                    Julian Martinez
                  </div>
                  <div className="border-t border-slate-400 pt-1 font-bold text-slate-800">
                    Controller of Examinations
                  </div>
                  <div className="text-[10px] text-slate-400">Examination Cell, Shivaji College</div>
                </div>

                {/* College Seal */}
                <div className="text-center space-y-1">
                  <div className="w-20 h-20 rounded-full border-2 border-dashed border-indigo-300 bg-indigo-50/60 flex items-center justify-center mx-auto text-indigo-800">
                    <div className="text-center font-serif text-[9px] font-bold uppercase leading-tight">
                      Shivaji College<br />★ SEAL ★<br />Univ of Delhi
                    </div>
                  </div>
                  <div className="text-[9px] text-slate-400 uppercase tracking-widest font-bold">
                    Official Embossed Seal
                  </div>
                </div>

                <div className="text-center w-48 space-y-1">
                  <div className="h-10 flex items-center justify-center font-serif italic text-indigo-950 font-bold text-sm">
                    Prof. Shiv Kumar Sahdev
                  </div>
                  <div className="border-t border-slate-400 pt-1 font-bold text-slate-800">
                    Principal & Head of Institution
                  </div>
                  <div className="text-[10px] text-slate-400">Shivaji College, New Delhi</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Principal Broadcast Circulars Tab */}
      {activeTab === 'circulars' && (
        <div className="space-y-6">
          {/* Top Telemetry Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
            <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Total Gazette Circulars
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {principalCirculars.length} Official Notices
              </div>
              <div className="text-[11px] text-indigo-700 font-medium mt-0.5">
                Synced with Navbar Alert Bell
              </div>
            </div>

            <div className="bg-white rounded-xl p-3.5 border border-rose-200 bg-rose-50/20 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-rose-800">
                Critical / Urgent Directives
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-rose-800 mt-1">
                {principalCirculars.filter((c) => c.priority === 'critical').length} Critical
              </div>
              <div className="text-[11px] text-rose-700 font-medium mt-0.5">
                Mandatory DU Compliance
              </div>
            </div>

            <div className="bg-white rounded-xl p-3.5 border border-emerald-200 bg-emerald-50/20 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                Fee &amp; Scholarship Circulars
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-emerald-800 mt-1">
                {principalCirculars.filter((c) => c.requires_fee_payment || c.category === 'Fee & Scholarship').length} Linked
              </div>
              <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                256-Bit Encrypted Fee Gateway
              </div>
            </div>

            <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Your Read Status
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {principalCirculars.filter((c) => c.acknowledged_by.includes(currentUserAckKey)).length} /{' '}
                {principalCirculars.length} Acknowledged
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                Role: <strong className="text-slate-800 uppercase">{currentRole}</strong>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (5 Cols): Rendered ONLY for Staff (Principal Creation Studio) — Hidden from Students */}
            {currentRole !== 'student' && (
              <div className="lg:col-span-5 bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
                <div className="px-5 py-4 bg-[#181114] text-white flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-[#9E1B34] text-white">
                      <Megaphone className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-serif font-bold">
                        Principal Broadcast Circular Studio
                      </h2>
                      <p className="text-[11px] text-[#C7BFC2]">
                        Office of the Principal · Shivaji College (University of Delhi)
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono uppercase font-bold text-[#E5B869]">
                    {canEditOverall ? 'Unlocked' : 'Principal Only'}
                  </span>
                </div>

                {canEditOverall ? (
                  <form onSubmit={handleCreateCircularSubmit} className="p-5 space-y-3.5 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Official Reference No. *
                        </label>
                        <input
                          type="text"
                          required
                          value={cirRefNo}
                          onChange={(e) => setCirRefNo(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs text-slate-900 bg-slate-50"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Effective / Cutoff Date *
                        </label>
                        <input
                          type="date"
                          required
                          value={cirEffectiveDate}
                          onChange={(e) => setCirEffectiveDate(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs text-slate-900 bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Circular Subject / Headline *
                      </label>
                      <input
                        type="text"
                        required
                        value={cirTitle}
                        onChange={(e) => setCirTitle(e.target.value)}
                        placeholder="e.g., Schedule for Semester V Practical Viva-Voce & Fee Clearance"
                        className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white focus:outline-hidden focus:border-[#9E1B34]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Circular Category
                        </label>
                        <select
                          value={cirCategory}
                          onChange={(e) => setCirCategory(e.target.value as CircularCategory)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-800 bg-white"
                        >
                          <option value="Academic Gazette">Academic Gazette</option>
                          <option value="Examination & Grading">Examination &amp; Grading</option>
                          <option value="Fee & Scholarship">Fee &amp; Scholarship</option>
                          <option value="Campus Governance">Campus Governance</option>
                          <option value="Holiday & Schedule">Holiday &amp; Schedule</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Target Department
                        </label>
                        <select
                          value={cirDepartment}
                          onChange={(e) => setCirDepartment(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-800 bg-white"
                        >
                          <option value="All Departments">All Departments</option>
                          <option value="School of Computing">School of Computing</option>
                          <option value="School of Engineering">School of Engineering</option>
                          <option value="School of Life Sciences">School of Life Sciences</option>
                          <option value="School of Management">School of Management</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Target Audience
                        </label>
                        <select
                          value={cirAudience}
                          onChange={(e) =>
                            setCirAudience(
                              e.target.value as 'All Campus' | 'Students Only' | 'Faculty & Staff'
                            )
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-800 bg-white"
                        >
                          <option value="All Campus">All Campus (Students &amp; Faculty)</option>
                          <option value="Students Only">Students Only</option>
                          <option value="Faculty & Staff">Faculty &amp; Administration Only</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Urgency Priority
                        </label>
                        <select
                          value={cirPriority}
                          onChange={(e) =>
                            setCirPriority(e.target.value as 'critical' | 'high' | 'normal')
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-800 bg-white"
                        >
                          <option value="critical">Critical (Red Alert Badge)</option>
                          <option value="high">High Priority</option>
                          <option value="normal">Standard Notice</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Official Circular Text &amp; Directives *
                      </label>
                      <textarea
                        rows={4}
                        required
                        value={cirBody}
                        onChange={(e) => setCirBody(e.target.value)}
                        placeholder="Write the complete official circular directive for students and faculty..."
                        className="w-full p-3 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white focus:outline-hidden focus:border-[#9E1B34]"
                      />
                    </div>

                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cirRequiresFeePayment}
                        onChange={(e) => setCirRequiresFeePayment(e.target.checked)}
                        className="rounded border-emerald-400 text-emerald-700"
                      />
                      <div className="text-[11px] text-emerald-950">
                        <span className="font-bold block">
                          Attach Secure 256-Bit Fee Payment Action Button
                        </span>
                        <span className="text-[10px] text-emerald-700">
                          Adds a direct &ldquo;Pay Fee Securely&rdquo; button on this circular for students
                        </span>
                      </div>
                    </label>

                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 rounded-xl bg-[#9E1B34] hover:bg-[#821429] text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish Official Circular to Campus &amp; Bell</span>
                    </button>
                  </form>
                ) : (
                  <div className="p-5 space-y-4 text-xs">
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2">
                      <div className="flex items-center gap-2 font-bold text-amber-900">
                        <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>Principal Authority Required to Publish Circulars</span>
                      </div>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        You are currently signed in as <strong className="uppercase">{currentRole}</strong>. Only the <strong>Principal</strong> can issue new broadcast circulars.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Right Column: Circulars List View (Full width for Students, 7 Cols for Staff) */}
            <div className={currentRole === 'student' ? 'lg:col-span-12 space-y-4' : 'lg:col-span-7 space-y-4'}>
              {/* Filter & Search Bar */}
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={circularSearch}
                      onChange={(e) => setCircularSearch(e.target.value)}
                      placeholder="Search circular reference code, subject, or department..."
                      className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:border-indigo-600"
                    />
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 font-semibold">
                    Showing {filteredCirculars.length} of {principalCirculars.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(
                    [
                      'All',
                      'Academic Gazette',
                      'Examination & Grading',
                      'Fee & Scholarship',
                      'Campus Governance',
                      'Holiday & Schedule',
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setCircularCategoryFilter(cat)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        circularCategoryFilter === cat
                          ? 'bg-indigo-700 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Circulars Feed */}
              <div className="space-y-3.5">
                {filteredCirculars.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                    No Principal Broadcast Circulars match the selected filter.
                  </div>
                ) : (
                  filteredCirculars.map((cir) => {
                    const isAck = cir.acknowledged_by.includes(currentUserAckKey);
                    const isCritical = cir.priority === 'critical';

                    return (
                      <div
                        key={cir.id}
                        className={`bg-white rounded-xl border p-5 shadow-2xs space-y-3 transition-all ${
                          isCritical ? 'border-rose-200' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[11px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                              {cir.reference_no}
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                                isCritical
                                  ? 'bg-rose-100 text-rose-800'
                                  : cir.priority === 'high'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {cir.priority} Priority
                            </span>
                            <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                              {cir.category}
                            </span>
                            <span className="text-[10px] text-slate-500 font-medium">
                              • {cir.department} ({cir.target_audience})
                            </span>
                          </div>

                          <div className="text-[11px] font-mono tabular-nums text-slate-500">
                            Effective: <strong className="text-slate-800">{cir.effective_date}</strong>
                          </div>
                        </div>

                        <div>
                          <h3 className="text-sm font-bold text-slate-900 leading-snug">
                            {cir.title}
                          </h3>
                          <p className="text-xs text-slate-700 mt-1.5 leading-relaxed whitespace-pre-line">
                            {cir.body}
                          </p>
                        </div>

                        {/* Signatory & Actions Footer */}
                        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="text-[11px] text-slate-500">
                            Issued by:{' '}
                            <strong className="text-slate-800 font-serif">{cir.issued_by}</strong> •{' '}
                            <span>{cir.signatory_designation}</span>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            {cir.requires_fee_payment && (
                              <button
                                onClick={() => setActiveWorkspace('fees')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-2xs cursor-pointer transition-colors"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                <span>Pay Fee Securely</span>
                              </button>
                            )}

                            <button
                              onClick={() => acknowledgePrincipalCircular(cir.id)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                isAck
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {isAck ? 'Acknowledged' : 'Acknowledge Receipt'} (
                                {cir.acknowledged_by.length})
                              </span>
                            </button>

                            <button
                              onClick={() => setSelectedCircularToPrint(cir)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                              title="View & Print Official Gazette Circular"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Print</span>
                            </button>

                            {canEditOverall && (
                              <button
                                onClick={() => deletePrincipalCircular(cir.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Delete Circular"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Official Circular Gazette Modal */}
      {selectedCircularToPrint && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl p-6 sm:p-8 space-y-6 text-xs">
            <div className="flex items-start justify-between border-b-2 border-indigo-900 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-indigo-900 text-amber-300 flex items-center justify-center font-bold">
                  <GraduationCap className="w-7 h-7" />
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-indigo-700 font-bold">
                    University of Delhi • NAAC Accredited Grade A+
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 font-serif">
                    SHIVAJI COLLEGE (OFFICE OF THE PRINCIPAL)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Ring Road, Raja Garden, New Delhi - 110027 • Official Gazette Circular
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedCircularToPrint(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between font-mono text-[11px] text-slate-600 bg-slate-50 px-3.5 py-2 rounded-lg border border-slate-200">
              <span>Ref No: <strong>{selectedCircularToPrint.reference_no}</strong></span>
              <span>Published: <strong>{selectedCircularToPrint.published_date}</strong></span>
              <span>Effective Date: <strong>{selectedCircularToPrint.effective_date}</strong></span>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-800">
                Subject: {selectedCircularToPrint.title}
              </div>
              <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line border-l-2 border-indigo-700 pl-4 py-1">
                {selectedCircularToPrint.body}
              </p>
            </div>

            <div className="pt-6 border-t border-slate-200 flex items-end justify-between">
              <div className="text-[11px] text-slate-500 space-y-0.5">
                <div>Target Audience: <strong>{selectedCircularToPrint.target_audience}</strong></div>
                <div>Department: <strong>{selectedCircularToPrint.department}</strong></div>
                <div>Verified Acknowledgements: <strong>{selectedCircularToPrint.acknowledged_by.length}</strong></div>
              </div>

              <div className="text-right">
                <div className="font-serif italic font-bold text-sm text-indigo-950">
                  {selectedCircularToPrint.issued_by}
                </div>
                <div className="text-[11px] font-bold text-slate-800">
                  {selectedCircularToPrint.signatory_designation}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setSelectedCircularToPrint(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Official Circular</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Course Modal */}
      {showNewCourseModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg p-6 space-y-4 text-xs">
            <h2 className="text-sm font-bold text-slate-900">Register New Academic Course</h2>
            <form onSubmit={handleCreateCourse} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Course Code</label>
                  <input
                    type="text"
                    required
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                    placeholder="e.g. CS-450"
                    className="w-full h-8 border border-slate-300 rounded px-2 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Department</label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                  >
                    <option value="School of Computing">School of Computing</option>
                    <option value="School of Engineering">School of Engineering</option>
                    <option value="School of Life Sciences">School of Life Sciences</option>
                    <option value="School of Management">School of Management</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Course Title</label>
                <input
                  type="text"
                  required
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="e.g. Distributed Database Systems & Paxos"
                  className="w-full h-8 border border-slate-300 rounded px-2"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Credits</label>
                  <input
                    type="number"
                    min="1"
                    max="6"
                    value={credits}
                    onChange={(e) => setCredits(parseInt(e.target.value) || 3)}
                    className="w-full h-8 border border-slate-300 rounded px-2 font-mono text-right"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max Capacity</label>
                  <input
                    type="number"
                    min="5"
                    max="200"
                    value={maxCapacity}
                    onChange={(e) => setMaxCapacity(parseInt(e.target.value) || 40)}
                    className="w-full h-8 border border-slate-300 rounded px-2 font-mono text-right"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lead Instructor</label>
                  <select
                    value={instructor}
                    onChange={(e) => setInstructor(e.target.value)}
                    className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                  >
                    {faculty.map((f) => (
                      <option key={f.id} value={f.name}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Weekly Schedule</label>
                  <input
                    type="text"
                    value={schedule}
                    onChange={(e) => setSchedule(e.target.value)}
                    placeholder="e.g. Mon / Wed 10:00 - 11:30 AM"
                    className="w-full h-8 border border-slate-300 rounded px-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Hall / Lab Location</label>
                  <input
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="e.g. Turing Hall 204"
                    className="w-full h-8 border border-slate-300 rounded px-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Syllabus Overview</label>
                <textarea
                  rows={2}
                  value={syllabusSummary}
                  onChange={(e) => setSyllabusSummary(e.target.value)}
                  placeholder="Key topics, core prerequisites, laboratory projects..."
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewCourseModal(false)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded cursor-pointer"
                >
                  Save Course
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Centralized Course & Programme Editor + Confirmation Preview + Enrolled Students Modal */}
      {editorTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden text-xs">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                    Immutable ID: {editorTarget.record.id}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    Central Course Registry
                  </span>
                </div>
                <h2 className="text-sm font-bold mt-1">
                  {editorTarget.kind === 'course'
                    ? `Course Management: ${editorTarget.record.course_code} — ${editorTarget.record.course_name}`
                    : `Degree Programme Management: ${editorTarget.record.code} — ${editorTarget.record.name}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditorTarget(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sub-Navigation Tabs inside Modal */}
            <div className="px-6 pt-2 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
              {canEditCourses && (
                <button
                  type="button"
                  onClick={() => setEditorStep('edit')}
                  className={`px-3.5 py-2 font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                    editorStep === 'edit'
                      ? 'border-[#9E1B34] text-[#9E1B34]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>1. Edit Course Details</span>
                </button>
              )}
              {canEditCourses && (
                <button
                  type="button"
                  onClick={() => setEditorStep('confirm')}
                  className={`px-3.5 py-2 font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                    editorStep === 'confirm'
                      ? 'border-[#9E1B34] text-[#9E1B34]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>2. Confirmation Preview &amp; Impact ({editorImpactSummary?.fieldDiffs.length || 0})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditorStep('students')}
                className={`px-3.5 py-2 font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  editorStep === 'students'
                    ? 'border-[#9E1B34] text-[#9E1B34]'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Enrolled Students ({editorEnrolledStudents.length})</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {editorStep === 'edit' && canEditCourses && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Course Code</label>
                      <input
                        type="text"
                        value={editCode}
                        onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                        className="w-full h-9 border border-slate-300 rounded-lg px-2.5 font-mono uppercase"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">Official Course / Programme Name</label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full h-9 border border-slate-300 rounded-lg px-2.5"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Department</label>
                      <select
                        value={editDepartment}
                        onChange={(e) => setEditDepartment(e.target.value)}
                        className="w-full h-9 border border-slate-300 rounded-lg px-2.5 bg-white"
                      >
                        <option value="School of Computing">School of Computing</option>
                        <option value="School of Engineering">School of Engineering</option>
                        <option value="School of Life Sciences">School of Life Sciences</option>
                        <option value="School of Management">School of Management</option>
                        <option value="Department of Humanities">Department of Humanities</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Course Duration</label>
                      <select
                        value={editDurationYears}
                        onChange={(e) => setEditDurationYears(e.target.value)}
                        className="w-full h-9 border border-slate-300 rounded-lg px-2.5 bg-white font-mono"
                      >
                        <option value="1 Year">1 Year (Certificate / Diploma)</option>
                        <option value="2 Years">2 Years (Postgraduate / Masters)</option>
                        <option value="3 Years">3 Years (Undergraduate Degree)</option>
                        <option value="4 Years (NEP Honours)">4 Years (NEP Honours)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Course Status</label>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as 'Active' | 'Inactive' | 'Archived')}
                        className="w-full h-9 border border-slate-300 rounded-lg px-2.5 bg-white font-semibold"
                      >
                        <option value="Active">Active (Open for Enrollment &amp; Uploads)</option>
                        <option value="Inactive">Inactive (Closed for New Uploads)</option>
                        <option value="Archived">Archived (Historical Record)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Academic Year</label>
                      <input
                        type="text"
                        value={editAcademicYear}
                        onChange={(e) => setEditAcademicYear(e.target.value)}
                        placeholder="2026-2027"
                        className="w-full h-9 border border-slate-300 rounded-lg px-2.5 font-mono bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Academic &amp; Semester Structure</label>
                      <select
                        value={editAcademicStructure}
                        onChange={(e) => setEditAcademicStructure(e.target.value as 'semester' | 'annual')}
                        className="w-full h-9 border border-slate-300 rounded-lg px-2.5 bg-white"
                      >
                        <option value="semester">Semester System (CBCS / NEP)</option>
                        <option value="annual">Annual Examination System</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Total Semesters / Terms</label>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={editTotalSemesters}
                        onChange={(e) => setEditTotalSemesters(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                        className="w-full h-9 border border-slate-300 rounded-lg px-2.5 font-mono bg-white"
                      />
                    </div>
                  </div>

                  {editorTarget.kind === 'course' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Academic Credits</label>
                        <input
                          type="number"
                          min={1}
                          max={8}
                          value={editCredits}
                          onChange={(e) => setEditCredits(Number(e.target.value) || 4)}
                          className="w-full h-9 border border-slate-300 rounded-lg px-2.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Lead Instructor</label>
                        <input
                          type="text"
                          value={editInstructor}
                          onChange={(e) => setEditInstructor(e.target.value)}
                          className="w-full h-9 border border-slate-300 rounded-lg px-2.5"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Max Capacity</label>
                        <input
                          type="number"
                          min={5}
                          max={300}
                          value={editMaxCapacity}
                          onChange={(e) => setEditMaxCapacity(Number(e.target.value) || 50)}
                          className="w-full h-9 border border-slate-300 rounded-lg px-2.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Timetable Schedule</label>
                        <input
                          type="text"
                          value={editSchedule}
                          onChange={(e) => setEditSchedule(e.target.value)}
                          className="w-full h-9 border border-slate-300 rounded-lg px-2.5"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">Lecture Hall / Lab</label>
                        <input
                          type="text"
                          value={editRoom}
                          onChange={(e) => setEditRoom(e.target.value)}
                          className="w-full h-9 border border-slate-300 rounded-lg px-2.5"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Degree Type</label>
                        <select
                          value={editDegreeType}
                          onChange={(e) => setEditDegreeType(e.target.value as any)}
                          className="w-full h-9 border border-slate-300 rounded-lg px-2.5 bg-white"
                        >
                          <option value="B.S.">B.S.</option>
                          <option value="B.A.">B.A.</option>
                          <option value="B.Com">B.Com</option>
                          <option value="B.Eng">B.Eng</option>
                          <option value="M.S.">M.S.</option>
                          <option value="MBA">MBA</option>
                          <option value="Ph.D.">Ph.D.</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Total Degree Credits</label>
                        <input
                          type="number"
                          min={30}
                          max={240}
                          value={editTotalCredits}
                          onChange={(e) => setEditTotalCredits(Number(e.target.value) || 120)}
                          className="w-full h-9 border border-slate-300 rounded-lg px-2.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Head of Department</label>
                        <input
                          type="text"
                          value={editHod}
                          onChange={(e) => setEditHod(e.target.value)}
                          className="w-full h-9 border border-slate-300 rounded-lg px-2.5"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {editorStep === 'confirm' && canEditCourses && editorImpactSummary && (
                <div className="space-y-4">
                  <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-950 text-xs flex items-center gap-1.5">
                        <RefreshCw className="w-3.5 h-3.5 text-indigo-700" />
                        <span>Automatic Cross-ERP Course Synchronization Preview</span>
                      </span>
                      <span className="font-mono text-[11px] text-indigo-800">
                        Editor: {activeStaffProfile.name} ({currentRole})
                      </span>
                    </div>
                    <p className="text-[11px] text-indigo-900">
                      Confirming this update will automatically synchronize the official course record and update all linked modules via immutable ID <code className="font-mono font-bold">{editorTarget.record.id}</code> without creating duplicate course or student records.
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                      <div className="bg-white rounded p-2.5 border border-indigo-100">
                        <div className="text-[10px] text-slate-500 uppercase font-bold">Linked Students</div>
                        <div className="text-base font-bold font-mono text-slate-900 tabular-nums">
                          {editorImpactSummary.enrolledStudentsCount}
                        </div>
                      </div>
                      <div className="bg-white rounded p-2.5 border border-indigo-100">
                        <div className="text-[10px] text-slate-500 uppercase font-bold">Attendance &amp; Timetable</div>
                        <div className="text-base font-bold font-mono text-slate-900 tabular-nums">
                          {editorImpactSummary.affectedAllocationsCount}
                        </div>
                      </div>
                      <div className="bg-white rounded p-2.5 border border-indigo-100">
                        <div className="text-[10px] text-slate-500 uppercase font-bold">Exam &amp; Result Records</div>
                        <div className="text-base font-bold font-mono text-slate-900 tabular-nums">
                          {editorImpactSummary.affectedExamGradesCount}
                        </div>
                      </div>
                      <div className="bg-white rounded p-2.5 border border-indigo-100">
                        <div className="text-[10px] text-slate-500 uppercase font-bold">Fee Ledger Invoices</div>
                        <div className="text-base font-bold font-mono text-slate-900 tabular-nums">
                          {editorImpactSummary.affectedFeeInvoicesCount}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Field-Level Diffs Table */}
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className="bg-slate-100 px-4 py-2 font-bold text-slate-800 border-b border-slate-200 flex items-center justify-between">
                      <span>Audit Trail Diff Preview (Old Values → New Values)</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {editorImpactSummary.fieldDiffs.length} Field(s) Modified
                      </span>
                    </div>
                    {editorImpactSummary.fieldDiffs.length === 0 ? (
                      <div className="p-6 text-center text-slate-500">
                        No field changes detected yet. Modify one or more fields in Step 1 to preview diffs.
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                            <th className="py-2 px-4">Field</th>
                            <th className="py-2 px-4">Old Value</th>
                            <th className="py-2 px-4">New Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                          {editorImpactSummary.fieldDiffs.map((d) => (
                            <tr key={d.field}>
                              <td className="py-2 px-4 font-bold text-slate-700">{d.field}</td>
                              <td className="py-2 px-4 text-rose-700 bg-rose-50/40">{String(d.old_value ?? '—')}</td>
                              <td className="py-2 px-4 text-emerald-700 bg-emerald-50/40 font-semibold">
                                {String(d.new_value ?? '—')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {editorStep === 'students' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-slate-900">
                        Students Enrolled in {editorTarget.kind === 'course' ? editorTarget.record.course_name : editorTarget.record.name}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Linked via immutable Course/Programme ID <code className="font-mono">{editorTarget.record.id}</code>
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-slate-100 text-slate-800">
                      {editorEnrolledStudents.length} Student(s)
                    </span>
                  </div>

                  {editorEnrolledStudents.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 rounded-lg border border-slate-200 text-slate-500">
                      No students are currently enrolled in this course record.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                            <th className="py-2 px-3">Student ID</th>
                            <th className="py-2 px-3">Name</th>
                            <th className="py-2 px-3">Department</th>
                            <th className="py-2 px-3">Semester</th>
                            <th className="py-2 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-xs">
                          {editorEnrolledStudents.map((stu) => (
                            <tr key={stu.id} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-mono font-bold text-indigo-700">{stu.student_id}</td>
                              <td className="py-2 px-3 font-medium text-slate-900">{stu.name}</td>
                              <td className="py-2 px-3 text-slate-600">{stu.department}</td>
                              <td className="py-2 px-3 font-mono text-slate-600">{stu.semester || stu.year_level}</td>
                              <td className="py-2 px-3">
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                                  {stu.enrollment_status || stu.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setEditorTarget(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
              >
                Close
              </button>

              {canEditCourses && editorStep === 'edit' && (
                <button
                  type="button"
                  onClick={() => setEditorStep('confirm')}
                  className="px-4 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white font-semibold cursor-pointer flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Review Confirmation Preview &amp; Impact</span>
                </button>
              )}

              {canEditCourses && editorStep === 'confirm' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditorStep('edit')}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                  >
                    Back to Edit
                  </button>
                  <button
                    type="button"
                    disabled={!editorImpactSummary || editorImpactSummary.fieldDiffs.length === 0}
                    onClick={() => void handleConfirmCourseOrProgramSave()}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold cursor-pointer flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm &amp; Synchronize Across ERP</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
