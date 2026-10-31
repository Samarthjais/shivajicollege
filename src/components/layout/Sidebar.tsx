/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useERP } from '../../context/ERPContext';
import { ERPWorkspace, StudentManagementSubView, BulkEditSubView } from '../../types/erp';
import { MODULE_THEMES, resolveModuleThemeId } from '../../config/moduleThemes';
import {
  LayoutDashboard,
  Users,
  Receipt,
  UserCheck,
  Microscope,
  Landmark,
  Settings,
  ChevronRight,
  ChevronDown,
  X,
  BookOpen,
  IdCard,
  CreditCard,
  LogOut,
  ShieldCheck,
  Library,
  Sparkles,
  UserPlus,
  Upload,
  KeyRound,
  History,
  Bell,
  FileSpreadsheet,
  Edit3,
  Table,
  CalendarCheck,
  Award,
  Bus,
  Building2,
  Briefcase,
  BarChart3,
  Sliders,
} from 'lucide-react';

interface SidebarItem {
  key: string;
  id: ERPWorkspace;
  subTab?: string | null;
  label: string;
  icon: React.ElementType;
  meta?: string;
  featureId?: string;
}

export const Sidebar: React.FC = () => {
  const {
    activeWorkspace,
    activeModuleSubTab,
    navigateToModuleSubTab,
    activeModuleTheme,
    studentManagementSubView,
    setStudentManagementSubView,
    bulkEditSubView,
    setBulkEditSubView,
    canManageStudentsAdmin,
    canBulkEditStudents,
    notificationCampaigns,
    setActiveWorkspace,
    setActiveDocType,
    setActiveDocId,
    kpis,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,
    currentRole,
    currentStudent,
    activeStaffProfile,
    feeInvoices,
    libraryBooks,
    auditLogs,
    setIsAIAssistantOpen,
    logout,
    isFeatureVisible,
    isFeatureEnabled,
  } = useERP();

  const [studentMgmtExpanded, setStudentMgmtExpanded] = React.useState<boolean>(false);
  const [bulkEditExpanded, setBulkEditExpanded] = React.useState<boolean>(false);

  const myUnpaidFeeCount = feeInvoices.filter(
    (inv) =>
      inv.status !== 'Paid' &&
      (inv.student_id === currentStudent?.id || inv.student_id === currentStudent?.student_id)
  ).length;

  // Strictly role-scoped navigation across all 12 roles with sub-tab theme routing
  const navigation: SidebarItem[] =
    currentRole === 'student'
      ? [
          { key: 'desk', id: 'desk', subTab: null, label: 'Dashboard', icon: LayoutDashboard },
          {
            key: 'students-dir',
            id: 'students',
            subTab: 'directory',
            label: 'My Student Profile',
            icon: IdCard,
          },
          {
            key: 'students-att',
            id: 'students',
            subTab: 'attendance',
            label: 'Attendance',
            icon: CalendarCheck,
            meta: currentStudent ? `${currentStudent.attendance_rate ?? 95}%` : undefined,
          },
          {
            key: 'academics-courses',
            id: 'academics',
            subTab: 'courses',
            label: 'Academics & Timetable',
            icon: BookOpen,
          },
          {
            key: 'academics-exams',
            id: 'academics',
            subTab: 'transcripts',
            label: 'Examinations & Results',
            icon: Award,
          },
          {
            key: 'fees',
            id: 'fees',
            subTab: null,
            label: 'Fees & Finance',
            icon: CreditCard,
            meta: myUnpaidFeeCount > 0 ? `${myUnpaidFeeCount} Due` : 'Paid',
          },
          {
            key: 'ops-library',
            id: 'operations',
            subTab: 'library',
            label: 'Library',
            icon: Library,
          },
          {
            key: 'ops-hostel',
            id: 'operations',
            subTab: 'hostel',
            label: 'Hostel',
            icon: Building2,
          },
          {
            key: 'ops-transport',
            id: 'operations',
            subTab: 'transport',
            label: 'Transport',
            icon: Bus,
          },
          {
            key: 'ops-placements',
            id: 'operations',
            subTab: 'placements',
            label: 'Placements',
            icon: Briefcase,
          },
          {
            key: 'notifications',
            id: 'notifications',
            subTab: null,
            label: 'My Alerts & Notices',
            icon: Bell,
            meta: `${notificationCampaigns.length}`,
          },
        ]
      : currentRole === 'parent'
      ? [
          {
            key: 'parent_portal',
            id: 'parent_portal',
            subTab: null,
            label: 'Ward Dashboard',
            icon: ShieldCheck,
            meta: currentStudent?.student_id,
          },
          {
            key: 'fees',
            id: 'fees',
            subTab: null,
            label: 'Fees & Finance',
            icon: CreditCard,
            meta: myUnpaidFeeCount > 0 ? `${myUnpaidFeeCount} Due` : 'Cleared',
          },
          {
            key: 'academics-courses',
            id: 'academics',
            subTab: 'circulars',
            label: 'Academics & Circulars',
            icon: BookOpen,
          },
          {
            key: 'academics-exams',
            id: 'academics',
            subTab: 'transcripts',
            label: 'Examinations & Results',
            icon: Award,
          },
          {
            key: 'notifications',
            id: 'notifications',
            subTab: null,
            label: 'Ward Alerts & Notices',
            icon: Bell,
          },
        ]
      : currentRole === 'faculty' || currentRole === 'hod' || currentRole === 'exam_controller'
      ? [
          { key: 'desk', id: 'desk', subTab: null, label: 'Dashboard', icon: LayoutDashboard },
          {
            key: 'students-dir',
            id: 'students',
            subTab: 'directory',
            label: 'Students',
            icon: Users,
            meta: `${kpis.totalStudentsEnrolled}`,
          },
          ...(currentRole === 'hod'
            ? [
                {
                  key: 'students-adm',
                  id: 'students' as ERPWorkspace,
                  subTab: 'admissions',
                  label: 'Admissions',
                  icon: UserPlus,
                },
              ]
            : []),
          {
            key: 'students-att',
            id: 'students',
            subTab: 'attendance',
            label: 'Attendance',
            icon: CalendarCheck,
          },
          {
            key: 'academics-courses',
            id: 'academics',
            subTab: 'courses',
            label: 'Academics & Timetable',
            icon: BookOpen,
            meta: `${kpis.coursesCount}`,
          },
          {
            key: 'academics-exams',
            id: 'academics',
            subTab: 'grading',
            label: 'Examinations & Results',
            icon: Award,
          },
          { key: 'faculty', id: 'faculty', subTab: null, label: 'HR & Staff', icon: UserCheck },
          { key: 'ops-library', id: 'operations', subTab: 'library', label: 'Library', icon: Library },
          {
            key: 'ops-placements',
            id: 'operations',
            subTab: 'placements',
            label: 'Placements',
            icon: Briefcase,
          },
          { key: 'assets', id: 'assets', subTab: null, label: 'Inventory & Labs', icon: Microscope },
          {
            key: 'governance',
            id: 'governance',
            subTab: currentRole === 'exam_controller' ? 'exam_moderation' : 'accreditation',
            label: 'Reports & Analytics',
            icon: BarChart3,
          },
          {
            key: 'notifications',
            id: 'notifications',
            subTab: null,
            label: 'Targeted Alerts & Email',
            icon: Bell,
            meta: `${notificationCampaigns.length}`,
          },
        ]
      : currentRole === 'accounts'
      ? [
          // Accountant strictly restricted to account-related options only
          { key: 'desk', id: 'desk', subTab: null, label: 'Bursar Dashboard', icon: LayoutDashboard },
          {
            key: 'fees',
            id: 'fees',
            subTab: null,
            label: 'Fees & Finance',
            icon: Receipt,
            meta: kpis.outstandingTuitionDues > 0 ? 'Dues' : undefined,
          },
          {
            key: 'accounting',
            id: 'accounting',
            subTab: null,
            label: 'General Ledger & Accounts',
            icon: Landmark,
          },
          {
            key: 'faculty',
            id: 'faculty',
            subTab: 'hr_payroll',
            label: '7th CPC Payroll Ledger',
            icon: CreditCard,
          },
        ]
      : currentRole === 'librarian' || currentRole === 'staff'
      ? [
          { key: 'desk', id: 'desk', subTab: null, label: 'Dashboard', icon: LayoutDashboard },
          {
            key: 'ops-library',
            id: 'operations',
            subTab: 'library',
            label: 'Library',
            icon: Library,
            meta: `${libraryBooks.length} Books`,
          },
          {
            key: 'ops-hostel',
            id: 'operations',
            subTab: 'hostel',
            label: 'Hostel',
            icon: Building2,
          },
          {
            key: 'ops-transport',
            id: 'operations',
            subTab: 'transport',
            label: 'Transport',
            icon: Bus,
          },
          { key: 'assets', id: 'assets', subTab: null, label: 'Inventory & Assets', icon: Microscope },
          { key: 'faculty', id: 'faculty', subTab: null, label: 'HR & Staff', icon: UserCheck },
          {
            key: 'students-dir',
            id: 'students',
            subTab: 'directory',
            label: 'Students',
            icon: Users,
          },
          { key: 'notifications', id: 'notifications', subTab: null, label: 'Campus Alerts', icon: Bell },
        ]
      : currentRole === 'auditor'
      ? [
          {
            key: 'governance',
            id: 'governance',
            subTab: 'audit_logs',
            label: 'Reports & Analytics (Audit)',
            icon: BarChart3,
            meta: `${auditLogs.length} Logs`,
          },
          {
            key: 'desk',
            id: 'desk',
            subTab: null,
            label: 'Dashboard (Read-Only)',
            icon: LayoutDashboard,
          },
          {
            key: 'fees',
            id: 'fees',
            subTab: null,
            label: 'Fees & Finance (Read-Only)',
            icon: Receipt,
          },
          {
            key: 'accounting',
            id: 'accounting',
            subTab: null,
            label: 'General Ledger (Read-Only)',
            icon: Landmark,
          },
          {
            key: 'academics-courses',
            id: 'academics',
            subTab: 'courses',
            label: 'Academics (Read-Only)',
            icon: BookOpen,
          },
          {
            key: 'notifications',
            id: 'notifications',
            subTab: null,
            label: 'Dispatch Logs (Read-Only)',
            icon: Bell,
          },
        ]
      : [
          // Super Admin, College Admin, Principal (Full Institutional Visibility across all 15 module themes)
          { key: 'desk', id: 'desk', subTab: null, label: 'Dashboard', icon: LayoutDashboard },
          {
            key: 'students-dir',
            id: 'students',
            subTab: 'directory',
            label: 'Students',
            icon: Users,
            meta: `${kpis.totalStudentsEnrolled}`,
          },
          {
            key: 'students-adm',
            id: 'students',
            subTab: 'admissions',
            label: 'Admissions',
            icon: UserPlus,
            meta: kpis.openApplicationsCount > 0 ? `${kpis.openApplicationsCount} apps` : undefined,
          },
          {
            key: 'students-att',
            id: 'students',
            subTab: 'attendance',
            label: 'Attendance',
            icon: CalendarCheck,
          },
          {
            key: 'academics-courses',
            id: 'academics',
            subTab: 'courses',
            label: 'Academics & Timetable',
            icon: BookOpen,
            meta: `${kpis.coursesCount}`,
          },
          {
            key: 'academics-exams',
            id: 'academics',
            subTab: 'grading',
            label: 'Examinations & Results',
            icon: Award,
          },
          {
            key: 'fees',
            id: 'fees',
            subTab: null,
            label: 'Fees & Finance',
            icon: Receipt,
            meta: kpis.outstandingTuitionDues > 0 ? 'Dues' : undefined,
          },
          {
            key: 'ops-library',
            id: 'operations',
            subTab: 'library',
            label: 'Library',
            icon: Library,
          },
          { key: 'faculty', id: 'faculty', subTab: null, label: 'HR & Staff', icon: UserCheck },
          {
            key: 'ops-transport',
            id: 'operations',
            subTab: 'transport',
            label: 'Transport',
            icon: Bus,
          },
          {
            key: 'ops-hostel',
            id: 'operations',
            subTab: 'hostel',
            label: 'Hostel',
            icon: Building2,
          },
          {
            key: 'ops-placements',
            id: 'operations',
            subTab: 'placements',
            label: 'Placements',
            icon: Briefcase,
          },
          { key: 'assets', id: 'assets', subTab: null, label: 'Inventory', icon: Microscope },
          {
            key: 'governance',
            id: 'governance',
            subTab: 'accreditation',
            label: 'Reports & Analytics',
            icon: BarChart3,
            meta: 'NAAC A+',
          },
          {
            key: 'accounting',
            id: 'accounting',
            subTab: null,
            label: 'University Ledger (GL)',
            icon: Landmark,
          },
          {
            key: 'notifications',
            id: 'notifications',
            subTab: null,
            label: 'Targeted Alerts & Email',
            icon: Bell,
            meta: `${notificationCampaigns.length}`,
          },
          ...(currentRole === 'super_admin'
            ? [
                {
                  key: 'feature_control',
                  id: 'feature_control' as ERPWorkspace,
                  subTab: null,
                  label: 'Feature Control Center',
                  icon: Sliders,
                  meta: 'Super Admin',
                  featureId: 'feature.settings.feature_control_center',
                },
              ]
            : []),
          { key: 'settings', id: 'settings', subTab: null, label: 'Settings', icon: Settings, featureId: 'module.settings' },
        ];

  const resolveSidebarItemFeatureId = (item: SidebarItem): string | null => {
    if (item.featureId) return item.featureId;
    if (item.key === 'students-dir') {
      return currentRole === 'student' ? 'module.student_portal' : 'feature.student_management.directory';
    }
    if (item.key === 'students-adm') return 'module.admissions';
    if (item.key === 'students-att') return 'module.attendance';
    if (item.key === 'academics-courses') return 'module.timetable';
    if (item.key === 'academics-exams') return 'module.examinations';
    if (item.key === 'fees') return 'module.fees';
    if (item.key === 'ops-library') return 'module.library';
    if (item.key === 'ops-hostel') return 'module.hostel';
    if (item.key === 'ops-transport') return 'module.transport';
    if (item.key === 'ops-placements') return 'module.placements';
    if (item.key === 'faculty') return 'module.hr_staff';
    if (item.key === 'assets') return 'module.inventory';
    if (item.key === 'accounting') return 'module.finance_accounting';
    if (item.key === 'governance') return 'module.reports_analytics';
    if (item.key === 'notifications') return 'module.notifications';
    if (item.key === 'settings') return 'module.settings';
    return null;
  };

  const visibleNavigation = navigation.filter((item) => {
    const fid = resolveSidebarItemFeatureId(item);
    if (!fid) return true;
    return isFeatureVisible(fid, currentRole);
  });

  const allStudentManagementSubItems: {
    id: StudentManagementSubView;
    label: string;
    icon: React.ElementType;
    featureId: string;
  }[] = [
    { id: 'add_student', label: 'Add Student', icon: UserPlus, featureId: 'feature.admissions.single_provision' },
    { id: 'bulk_import', label: 'Bulk Import Students', icon: Upload, featureId: 'feature.admissions.bulk_upload' },
    { id: 'all_students', label: 'All Students', icon: Users, featureId: 'feature.student_management.directory' },
    { id: 'login_management', label: 'Student Login Management', icon: KeyRound, featureId: 'feature.student_management.login_accounts' },
    { id: 'import_history', label: 'Import History', icon: History, featureId: 'feature.admissions.import_history' },
  ];
  const studentManagementSubItems = allStudentManagementSubItems.filter((sub) =>
    isFeatureVisible(sub.featureId, currentRole)
  );

  const allBulkEditSubItems: {
    id: BulkEditSubView;
    label: string;
    icon: React.ElementType;
    featureId: string;
  }[] = [
    { id: 'inline_grid', label: 'Inline Editable Table', icon: Table, featureId: 'feature.student_management.bulk_edit' },
    { id: 'mass_update', label: 'Mass Column Update', icon: Edit3, featureId: 'feature.student_management.bulk_edit' },
    { id: 'excel_workflow', label: 'Excel / CSV Correction', icon: FileSpreadsheet, featureId: 'feature.student_management.bulk_edit' },
    { id: 'privileged_id_change', label: 'Protected ID / Email', icon: KeyRound, featureId: 'feature.student_management.protected_identifiers' },
    { id: 'audit_rollback', label: 'Audit Logs & Rollback', icon: History, featureId: 'feature.student_management.bulk_edit' },
  ];
  const bulkEditSubItems = allBulkEditSubItems.filter((sub) => isFeatureVisible(sub.featureId, currentRole));

  const isNavItemActive = (item: SidebarItem): boolean => {
    if (activeWorkspace !== item.id) return false;
    if (!item.subTab) return true;

    if (item.id === 'students') {
      const currentSub = activeModuleSubTab || 'directory';
      if (item.subTab === 'directory') {
        return currentSub === 'directory' || currentSub === 'photos';
      }
      return currentSub === item.subTab;
    }

    if (item.id === 'academics') {
      const currentSub = activeModuleSubTab || 'courses';
      if (item.subTab === 'courses') {
        return currentSub === 'courses' || currentSub === 'programs' || currentSub === 'circulars';
      }
      if (item.subTab === 'grading' || item.subTab === 'transcripts') {
        return currentSub === 'grading' || currentSub === 'transcripts';
      }
      return currentSub === item.subTab;
    }

    if (item.id === 'operations') {
      const currentSub = activeModuleSubTab || 'library';
      return currentSub === item.subTab;
    }

    return true;
  };

  const handleSelectNavItem = (item: SidebarItem) => {
    navigateToModuleSubTab(item.id, item.subTab ?? null);
  };

  const handleSelectStudentManagementSub = (sub: StudentManagementSubView) => {
    setActiveWorkspace('student_management');
    setStudentManagementSubView(sub);
    setActiveDocType(null);
    setActiveDocId(null);
    setIsMobileSidebarOpen(false);
  };

  const handleSelectBulkEditSub = (sub: BulkEditSubView) => {
    setActiveWorkspace('bulk_student_edit');
    setBulkEditSubView(sub);
    setActiveDocType(null);
    setActiveDocId(null);
    setIsMobileSidebarOpen(false);
  };

  const renderSidebarContent = (isDrawer = false) => (
    <div className="flex flex-col justify-between h-full py-4 px-3.5 select-none bg-[#0F172A] text-[#E2E8F0]">
      <div className="space-y-4 overflow-y-auto pr-1">
        {/* Active Session Identity & Active Theme Card */}
        <div
          className="p-3 rounded-lg bg-[#1E293B]/90 border transition-colors duration-250"
          style={{ borderColor: `${activeModuleTheme.scale[500]}45` }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[10px] font-mono font-semibold transition-colors duration-250"
              style={{ color: activeModuleTheme.scale[400] }}
            >
              {currentRole === 'student'
                ? 'STUDENT PORTAL'
                : currentRole === 'parent'
                ? 'PARENT / GUARDIAN'
                : `ROLE · ${currentRole.toUpperCase()}`}
            </span>
            {isDrawer && (
              <button
                onClick={() => setIsMobileSidebarOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
                aria-label="Close sidebar"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {currentRole === 'student' ? (
            <div className="mt-1">
              <div className="text-xs font-bold text-white truncate">{currentStudent?.name}</div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                {currentStudent?.student_id} · {currentStudent?.year_level}
              </div>
            </div>
          ) : (
            <div className="mt-1">
              <div className="text-xs font-bold text-white truncate">{activeStaffProfile.name}</div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {activeStaffProfile.designation}
              </div>
            </div>
          )}

          {/* Active Module Theme Pill Indicator */}
          <div className="mt-2.5 pt-2 border-t border-slate-700/70 flex items-center justify-between text-[10px] font-mono">
            <span className="text-slate-400 truncate">{activeModuleTheme.label}</span>
            <span
              className="font-bold shrink-0"
              style={{ color: activeModuleTheme.scale[400] }}
            >
              {activeModuleTheme.colorName} Theme
            </span>
          </div>
        </div>

        {/* Dedicated "Feature Control Center" Menu Item (Super Admin Exclusive) */}
        {currentRole === 'super_admin' && (
          <div className="rounded-lg bg-[#1E293B]/80 border border-amber-500/40 p-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveWorkspace('feature_control');
                setActiveDocType(null);
                setActiveDocId(null);
                setIsMobileSidebarOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                activeWorkspace === 'feature_control'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-amber-300 hover:bg-slate-800'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sliders className="w-4 h-4 shrink-0" />
                <span className="truncate">Feature Control Center</span>
              </div>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                  activeWorkspace === 'feature_control'
                    ? 'bg-slate-950/20 text-slate-950 font-bold'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                21 Modules
              </span>
            </button>
          </div>
        )}

        {/* Dedicated "Student Management" Menu (Accessible ONLY to Super Admin & Principal) */}
        {canManageStudentsAdmin && isFeatureVisible('module.admissions', currentRole) && studentManagementSubItems.length > 0 && (
          <div className="rounded-lg bg-[#1E293B]/60 border border-slate-800 p-1.5 space-y-1">
            <button
              type="button"
              onClick={() => {
                setStudentMgmtExpanded((prev) => !prev);
                if (activeWorkspace !== 'student_management') {
                  handleSelectStudentManagementSub('bulk_import');
                }
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                activeWorkspace === 'student_management'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 shrink-0" />
                <span className="truncate">Student Management</span>
              </div>
              {studentMgmtExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>

            {studentMgmtExpanded && (
              <div className="pl-2 space-y-0.5 pt-0.5">
                {studentManagementSubItems.map((sub) => {
                  const SubIcon = sub.icon;
                  const isSubActive =
                    activeWorkspace === 'student_management' && studentManagementSubView === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => handleSelectStudentManagementSub(sub.id)}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        isSubActive
                          ? 'bg-indigo-600/25 text-white font-bold'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      <SubIcon
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: isSubActive ? activeModuleTheme.scale[400] : '#94A3B8' }}
                      />
                      <span className="truncate">{sub.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Dedicated "Bulk Student Data Management" Menu (Super Admin, Principal & Authorized Admin Staff) */}
        {canBulkEditStudents && isFeatureVisible('feature.student_management.bulk_edit', currentRole) && bulkEditSubItems.length > 0 && (
          <div className="rounded-lg bg-[#1E293B]/60 border border-slate-800 p-1.5 space-y-1">
            <button
              type="button"
              onClick={() => {
                setBulkEditExpanded((prev) => !prev);
                if (activeWorkspace !== 'bulk_student_edit') {
                  handleSelectBulkEditSub('inline_grid');
                }
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                activeWorkspace === 'bulk_student_edit'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span className="truncate">Bulk Student Data Management</span>
              </div>
              {bulkEditExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>

            {bulkEditExpanded && (
              <div className="pl-2 space-y-0.5 pt-0.5">
                {bulkEditSubItems.map((sub) => {
                  const SubIcon = sub.icon;
                  const isSubActive =
                    activeWorkspace === 'bulk_student_edit' && bulkEditSubView === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => handleSelectBulkEditSub(sub.id)}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        isSubActive
                          ? 'bg-indigo-600/25 text-white font-bold'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      <SubIcon
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: isSubActive ? activeModuleTheme.scale[400] : '#94A3B8' }}
                      />
                      <span className="truncate">{sub.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Role-Scoped Navigation with Dynamic Module Theme Accents */}
        <div>
          <div className="px-2.5 mb-2 text-[11px] font-semibold text-slate-400">
            {currentRole === 'student'
              ? 'My Student Modules'
              : currentRole === 'parent'
              ? 'Ward Tracking Modules'
              : 'University ERP Modules'}
          </div>
          <nav className="space-y-0.5">
            {visibleNavigation.map((item) => {
              const Icon = item.icon;
              const isActive = isNavItemActive(item);
              const itemTheme = MODULE_THEMES[resolveModuleThemeId(item.id, item.subTab)];
              return (
                <button
                  key={item.key}
                  onClick={() => handleSelectNavItem(item)}
                  style={
                    isActive
                      ? {
                          backgroundColor: itemTheme.scale[600],
                          color: '#FFFFFF',
                        }
                      : undefined
                  }
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all duration-250 cursor-pointer whitespace-nowrap group ${
                    isActive
                      ? 'font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                  aria-label={item.label}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className="w-4 h-4 shrink-0 transition-colors duration-250"
                      style={{
                        color: isActive ? '#FFFFFF' : itemTheme.scale[400],
                      }}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.meta !== undefined && (
                    <span
                      className={`text-[11px] font-mono ml-2 shrink-0 ${
                        isActive ? 'text-white/95' : 'text-slate-400'
                      }`}
                    >
                      {item.meta}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Backend Gemini AI Assistant Trigger */}
        {isFeatureVisible('feature.help.ai_assistant', currentRole) && (
          <div className="pt-3 border-t border-slate-800">
            <button
              onClick={() => {
                if (!isFeatureEnabled('feature.help.ai_assistant')) return;
                setIsAIAssistantOpen(true);
                setIsMobileSidebarOpen(false);
              }}
              className="w-full p-2.5 rounded-lg bg-[#1E293B]/80 hover:bg-[#1E293B] border border-slate-700/80 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles
                  className="w-4 h-4 shrink-0"
                  style={{ color: activeModuleTheme.scale[400] }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">University AI Assistant</div>
                  <div className="text-[10px] text-slate-400 truncate">Academic &amp; Policy Queries</div>
                </div>
              </div>
              <ChevronRight
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: activeModuleTheme.scale[400] }}
              />
            </button>
          </div>
        )}
      </div>

      {/* Footer & Sign Out / Switch Portal */}
      <div className="pt-3 border-t border-slate-800 space-y-2.5">
        <button
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-800/90 hover:bg-indigo-600 text-white text-xs font-semibold border border-slate-700 transition-colors duration-250 cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out / Switch Portal</span>
        </button>

        <div className="px-1 flex items-center justify-between text-[11px] text-slate-400">
          <span>Shivaji College · DU</span>
          <span
            className="font-mono font-semibold"
            style={{ color: activeModuleTheme.scale[400] }}
          >
            NAAC A+
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:flex w-64 shrink-0 bg-[#0F172A] border-r border-slate-800 flex-col justify-between">
        {renderSidebarContent(false)}
      </aside>

      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 md:hidden bg-black/60 backdrop-blur-xs flex"
          onClick={() => setIsMobileSidebarOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-64 h-full bg-[#0F172A] shadow-2xl animate-in slide-in-from-left duration-200"
          >
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
