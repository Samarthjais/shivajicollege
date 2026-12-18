/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useERP, ERPNotification } from '../../context/ERPContext';
import {
  Search,
  Bell,
  Plus,
  GraduationCap,
  FileText,
  Users,
  RotateCcw,
  Menu,
  School,
  Trash2,
  Shield,
  Wallet,
  UserCheck,
  User,
  ChevronDown,
  Check,
  CreditCard,
  Award,
  Calendar,
  AlertTriangle,
  Megaphone,
  ArrowUpRight,
  CheckCheck,
  Clock,
  Send,
  X,
  Sparkles,
  Moon,
  Sun,
  Monitor,
  Globe,
  Copy,
} from 'lucide-react';
import { UserRole, DeadlineCategory, ERPWorkspace } from '../../types/erp';

type NotifTab = 'all' | 'deadline' | 'fee' | 'circular';

export const Navbar: React.FC = () => {
  const {
    university,
    notifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    clearAllNotifications,
    createAcademicDeadline,
    setIsAwesomebarOpen,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,
    setActiveWorkspace,
    setActiveDocType,
    setActiveDocId,
    resetAllData,
    currentRole,
    setCurrentRole,
    students,
    activeStudentId,
    setActiveStudentId,
    currentStudent,
    setIsLoginPortalOpen,
    activeStaffProfile,
    canEditAccounts,
    canEditOverall,
    canGrade,
    appearanceMode,
    setAppearanceMode,
    themeMode,
    toggleThemeMode,
    activeModuleTheme,
    setIsAIAssistantOpen,
    logout,
  } = useERP();

  const [showNotifications, setShowNotifications] = useState(false);
  const [activeNotifTab, setActiveNotifTab] = useState<NotifTab>('all');
  const [showQuickPublish, setShowQuickPublish] = useState(false);
  const [publishTitle, setPublishTitle] = useState('');
  const [publishDesc, setPublishDesc] = useState('');
  const [publishDate, setPublishDate] = useState('2026-11-05');
  const [publishCategory, setPublishCategory] = useState<DeadlineCategory>('academic');
  const [publishPriority, setPublishPriority] = useState<'critical' | 'high' | 'normal'>('high');

  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showLiveShareModal, setShowLiveShareModal] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [liveStatusInfo, setLiveStatusInfo] = useState<{
    status: string;
    runtime: string;
    firestoreDatabaseId: string;
    sharedAppUrl: string;
  } | null>(null);

  const notifRef = useRef<HTMLDivElement>(null);
  const quickRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const roleRef = useRef<HTMLDivElement>(null);

  const publicSharedUrl =
    'https://ais-pre-d5nsjlpjhx53muoafemnlg-427088604231.asia-east1.run.app';
  const activeOriginUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : publicSharedUrl;

  const handleCopyText = (text: string, key: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  useEffect(() => {
    if (!showLiveShareModal) return;
    fetch('/api/live-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.status) setLiveStatusInfo(data);
      })
      .catch(() => {
        // Fallback if offline
      });
  }, [showLiveShareModal]);

  const roleScopedNotifications = useMemo(() => {
    if (currentRole === 'accounts') {
      return notifications.filter(
        (n) =>
          n.category === 'fee' ||
          n.action_workspace === 'fees' ||
          n.action_workspace === 'accounting' ||
          (n.category === 'circular' && n.action_workspace === 'desk')
      );
    }
    return notifications;
  }, [notifications, currentRole]);

  const unreadCount = roleScopedNotifications.filter((n) => !n.read).length;
  const criticalUnreadCount = roleScopedNotifications.filter(
    (n) => !n.read && (n.priority === 'critical' || n.type === 'alert')
  ).length;

  // Categorized counts & filtered list
  const notifStats = useMemo(() => {
    const feeAlerts = roleScopedNotifications.filter((n) => n.category === 'fee');
    const deadlineAlerts = roleScopedNotifications.filter((n) => n.category === 'deadline');
    const circularAndAttAlerts = roleScopedNotifications.filter(
      (n) => n.category === 'circular' || n.category === 'attendance' || n.category === 'system'
    );
    const totalFeeAmount = feeAlerts.reduce((sum, n) => sum + (n.amount || 0), 0);
    const attendanceShortageCount = roleScopedNotifications.filter((n) => n.category === 'attendance').length;

    return {
      all: roleScopedNotifications.length,
      deadline: deadlineAlerts.length,
      fee: feeAlerts.length,
      circular: circularAndAttAlerts.length,
      totalFeeAmount,
      attendanceShortageCount,
    };
  }, [roleScopedNotifications]);

  const filteredNotifications = useMemo(() => {
    if (activeNotifTab === 'all') return roleScopedNotifications;
    if (activeNotifTab === 'deadline') {
      return roleScopedNotifications.filter((n) => n.category === 'deadline');
    }
    if (activeNotifTab === 'fee') {
      return roleScopedNotifications.filter((n) => n.category === 'fee');
    }
    return roleScopedNotifications.filter(
      (n) => n.category === 'circular' || n.category === 'attendance' || n.category === 'system'
    );
  }, [roleScopedNotifications, activeNotifTab]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (quickRef.current && !quickRef.current.contains(e.target as Node)) {
        setShowQuickCreate(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) {
        setShowRoleMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotificationAction = (notif: ERPNotification) => {
    markNotificationAsRead(notif.id);
    setShowNotifications(false);
    if (notif.action_workspace) {
      setActiveWorkspace(notif.action_workspace);
      setActiveDocType(notif.action_doc_type || null);
      setActiveDocId(notif.action_doc_id || null);
    }
  };

  const handleQuickPublishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!publishTitle.trim()) return;

    const workspaceMap: Record<DeadlineCategory, ERPWorkspace> = {
      exam: 'academics',
      academic: 'academics',
      fee: 'fees',
      circular: 'desk',
      holiday: 'desk',
    };

    createAcademicDeadline({
      reference_code: `DU/${publishCategory.toUpperCase()}/2026/${Math.floor(100 + Math.random() * 899)}`,
      title: publishTitle.trim(),
      description:
        publishDesc.trim() ||
        `Official ${publishCategory} schedule notification issued via Shivaji College ERP Command Center.`,
      due_date: publishDate,
      category: publishCategory,
      department: 'All Departments',
      priority: publishPriority,
      target_roles: ['principal', 'accounts', 'faculty', 'student'],
      venue_or_portal: 'Shivaji College Portal (University of Delhi)',
      issued_by: currentRole === 'principal' ? 'Principal, Shivaji College' : 'Academic Administration',
      action_workspace: workspaceMap[publishCategory],
      action_label:
        publishCategory === 'fee'
          ? 'Open Fee Gateway'
          : publishCategory === 'exam' || publishCategory === 'academic'
          ? 'Open Academics'
          : 'View Campus Notice',
    });

    setPublishTitle('');
    setPublishDesc('');
    setShowQuickPublish(false);
  };

  const ROLES: { id: UserRole; title: string; subtitle: string; icon: any; color: string; bg: string }[] = [
    {
      id: 'super_admin',
      title: 'Super Admin',
      subtitle: 'Multi-College System & Security Governance',
      icon: Shield,
      color: 'text-rose-700',
      bg: 'bg-rose-50 border-rose-200',
    },
    {
      id: 'college_admin',
      title: 'College Admin',
      subtitle: 'Campus Operations & Admissions Registrar',
      icon: Shield,
      color: 'text-amber-700',
      bg: 'bg-amber-50 border-amber-200',
    },
    {
      id: 'principal',
      title: 'Principal',
      subtitle: 'Overall Authority & Full Institutional Control',
      icon: Shield,
      color: 'text-amber-700',
      bg: 'bg-amber-50 border-amber-200',
    },
    {
      id: 'hod',
      title: 'Head of Department',
      subtitle: 'Departmental Academics, Courses & Faculty',
      icon: UserCheck,
      color: 'text-violet-700',
      bg: 'bg-violet-50 border-violet-200',
    },
    {
      id: 'faculty',
      title: 'Faculty / Professor',
      subtitle: 'Grading, Examinations & Attendance Marking',
      icon: UserCheck,
      color: 'text-blue-700',
      bg: 'bg-blue-50 border-blue-200',
    },
    {
      id: 'staff',
      title: 'Non-Teaching Staff',
      subtitle: 'Assigned Operational & Administrative Tasks',
      icon: User,
      color: 'text-slate-700',
      bg: 'bg-slate-50 border-slate-200',
    },
    {
      id: 'accounts',
      title: 'Accounts Officer',
      subtitle: 'Exclusive Access to Fees, Invoices & Ledger',
      icon: Wallet,
      color: 'text-emerald-700',
      bg: 'bg-emerald-50 border-emerald-200',
    },
    {
      id: 'exam_controller',
      title: 'Exam Controller',
      subtitle: 'Examination Schedules, Grading & Transcripts',
      icon: Award,
      color: 'text-purple-700',
      bg: 'bg-purple-50 border-purple-200',
    },
    {
      id: 'librarian',
      title: 'Librarian',
      subtitle: 'Library Catalog, Book Issues & Returns',
      icon: FileText,
      color: 'text-teal-700',
      bg: 'bg-teal-50 border-teal-200',
    },
    {
      id: 'student',
      title: 'Student',
      subtitle: 'Personal Profile, Transcripts & Fee Payment',
      icon: User,
      color: 'text-indigo-700',
      bg: 'bg-indigo-50 border-indigo-200',
    },
    {
      id: 'parent',
      title: 'Parent / Guardian',
      subtitle: 'Ward Attendance, Results & Fee Payment',
      icon: Users,
      color: 'text-amber-800',
      bg: 'bg-amber-50 border-amber-200',
    },
    {
      id: 'auditor',
      title: 'Read-Only Auditor',
      subtitle: 'Compliance & Financial Audit Inspection',
      icon: Shield,
      color: 'text-slate-700',
      bg: 'bg-slate-50 border-slate-200',
    },
  ];

  const activeRoleConfig = ROLES.find((r) => r.id === currentRole) || ROLES[0];
  const RoleIcon = activeRoleConfig.icon;
  const hasQuickCreateActions = canEditOverall || canGrade || canEditAccounts;

  return (
    <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#E6E1DA] px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
      {/* Zone 1: Brand & Portal Context */}
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 shrink">
        <button
          type="button"
          onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
          className="md:hidden min-w-[44px] min-h-[44px] -ml-1 rounded-lg text-[#5C574F] hover:text-[#141413] hover:bg-[#F3EFEA] flex items-center justify-center cursor-pointer shrink-0"
          aria-label="Toggle Navigation Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveWorkspace('desk');
            setActiveDocType(null);
            setActiveDocId(null);
          }}
          className="flex items-center gap-2 sm:gap-2.5 text-left cursor-pointer focus:outline-hidden min-w-0"
          aria-label="Go to Desk"
        >
          <div className="w-8 h-8 rounded-md bg-[#9E1B34] flex items-center justify-center text-white font-serif font-bold text-base shrink-0">
            S
          </div>
          <div className="min-w-0">
            <div className="font-serif font-bold text-[#141413] text-sm sm:text-base tracking-tight truncate">
              <span className="sm:hidden">Shivaji ERP</span>
              <span className="hidden sm:inline">Shivaji College ERP</span>
            </div>
            <div className="lg:hidden text-[10px] text-[#635E56] truncate">
              <span className="font-semibold text-[#9E1B34]">{activeModuleTheme.label}</span>
              <span aria-hidden="true"> · </span>
              <span>
                {currentRole === 'student'
                  ? 'Student'
                  : currentRole === 'parent'
                  ? 'Parent'
                  : currentRole === 'accounts'
                  ? 'Accounts'
                  : activeRoleConfig.title}
              </span>
            </div>
          </div>
        </button>

        <div className="hidden lg:flex items-center gap-2 pl-3 border-l border-[#E6E1DA] text-xs text-[#635E56] whitespace-nowrap">
          <span className="font-semibold text-[#9E1B34]">{activeModuleTheme.label}</span>
          <span aria-hidden="true">·</span>
          <span>
            {currentRole === 'student'
              ? 'Student Portal'
              : currentRole === 'parent'
              ? 'Parent Portal'
              : currentRole === 'accounts'
              ? 'Accounts Portal'
              : 'Staff Command Center'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[#141413]">{university.current_term}</span>
        </div>
      </div>

      {/* Zone 2: Role-Scoped Search Bar (Desktop) */}
      <div className="flex-1 max-w-md hidden md:block">
        <button
          type="button"
          onClick={() => setIsAwesomebarOpen(true)}
          className="w-full h-9 bg-[#FAF8F5] hover:bg-[#F3EFEA] border border-[#E6E1DA] rounded-lg px-3 flex items-center justify-between text-xs text-[#635E56] transition-colors cursor-pointer group"
          aria-label="Search or jump to (Ctrl+K)"
        >
          <div className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 text-[#8C857B] group-hover:text-[#141413] transition-colors" />
            <span className="text-[#635E56] font-normal truncate">
              {currentRole === 'student' || currentRole === 'parent'
                ? 'Search my courses, circulars, or fee statements...'
                : currentRole === 'accounts'
                ? 'Search fee invoices, receipts, or general ledger...'
                : 'Search students, courses, fee invoices, or ledger...'}
            </span>
          </div>
          <kbd className="hidden lg:inline-flex items-center gap-0.5 bg-white border border-[#E6E1DA] text-[10px] text-[#635E56] font-mono px-1.5 py-0.5 rounded">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Zone 3: Mobile & Desktop Action Controls */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {/* Mobile 44x44px Global Search Button */}
        <button
          type="button"
          onClick={() => setIsAwesomebarOpen(true)}
          className="md:hidden min-w-[44px] min-h-[44px] rounded-lg text-[#5C574F] hover:text-[#141413] hover:bg-[#F3EFEA] flex items-center justify-center cursor-pointer"
          aria-label="Open Global Search"
          title="Search ERP (⌘K)"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Active Session Identity Badge (Desktop) */}
        <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] text-xs whitespace-nowrap">
          <RoleIcon className="w-3.5 h-3.5 text-[#9E1B34]" />
          <span className="text-[#635E56] uppercase font-mono text-[10px]">
            {activeRoleConfig.title}:
          </span>
          <span className="font-bold text-[#141413]">
            {currentRole === 'student' ? currentStudent?.name : activeStaffProfile.name}
          </span>
          <span className="text-[11px] font-mono text-[#9E1B34]">
            {currentRole === 'student' ? currentStudent?.student_id : activeStaffProfile.staffId}
          </span>
        </div>

        {/* AI Assistant Quick Button (Hidden on small mobile; accessible in mobile menu drawer) */}
        <button
          type="button"
          onClick={() => setIsAIAssistantOpen(true)}
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFEA] border border-[#E6E1DA] text-[#141413] text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
          title="Ask University Academic & Policy AI Assistant"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#9E1B34]" />
          <span className="hidden xl:inline">AI Assistant</span>
        </button>

        {/* Live App Access & Share URL Trigger (Hidden on small mobile; accessible in mobile menu drawer) */}
        <button
          type="button"
          onClick={() => setShowLiveShareModal(true)}
          className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
          title="Share Live App URL & Role Deep Links"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-600" />
          <Globe className="w-3.5 h-3.5 text-emerald-700" />
          <span className="hidden lg:inline">Live URL</span>
        </button>

        {/* Light / Dark / System Appearance Segmented Control (Desktop only; available inside Profile Menu on mobile) */}
        <div
          className="hidden lg:flex items-center gap-0.5 p-0.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA]"
          role="group"
          aria-label="Appearance Mode"
        >
          <button
            type="button"
            onClick={() => setAppearanceMode('light')}
            className={`p-1.5 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
              appearanceMode === 'light'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-[#635E56] hover:text-[#141413]'
            }`}
            title="Light Mode"
            aria-label="Light Mode"
          >
            <Sun className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline text-[11px]">Light</span>
          </button>
          <button
            type="button"
            onClick={() => setAppearanceMode('dark')}
            className={`p-1.5 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
              appearanceMode === 'dark'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-[#635E56] hover:text-[#141413]'
            }`}
            title="Dark Mode"
            aria-label="Dark Mode"
          >
            <Moon className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline text-[11px]">Dark</span>
          </button>
          <button
            type="button"
            onClick={() => setAppearanceMode('system')}
            className={`p-1.5 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
              appearanceMode === 'system'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-[#635E56] hover:text-[#141413]'
            }`}
            title="System Appearance"
            aria-label="System Appearance"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline text-[11px]">System</span>
          </button>
        </div>

        {/* Quick Action Dropdown based on Role */}
        <div className="relative" ref={quickRef}>
          {currentRole === 'student' || currentRole === 'parent' ? (
            <button
              type="button"
              onClick={() => {
                setActiveWorkspace('fees');
                setActiveDocType('Fee Invoice');
                setActiveDocId(null);
              }}
              className="min-h-[38px] sm:min-h-0 flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-2.5 py-1.5 rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              title="Pay College Fees"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Pay College Fees</span>
            </button>
          ) : hasQuickCreateActions ? (
            <button
              type="button"
              onClick={() => setShowQuickCreate(!showQuickCreate)}
              className="min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 flex items-center justify-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              aria-label="Quick Action"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>
          ) : null}

          {showQuickCreate && currentRole !== 'student' && currentRole !== 'parent' && hasQuickCreateActions && (
            <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-lg shadow-xl py-1.5 z-40 text-xs">
              <div className="px-3 py-1 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                {currentRole === 'principal' || currentRole === 'super_admin'
                  ? 'Full University Actions'
                  : `${activeRoleConfig.title} Actions`}
              </div>
              {(canEditOverall || canGrade) && (
                <button
                  onClick={() => {
                    setShowQuickCreate(false);
                    setActiveWorkspace('academics');
                    setActiveDocType('Course');
                    setActiveDocId('new');
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5 text-violet-600" />
                  <span>Grade Examinations</span>
                </button>
              )}
              {canEditAccounts && (
                <>
                  <button
                    onClick={() => {
                      setShowQuickCreate(false);
                      setActiveWorkspace('fees');
                      setActiveDocType('Fee Invoice');
                      setActiveDocId('new');
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Generate Fee Statement</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowQuickCreate(false);
                      setActiveWorkspace('accounting');
                      setActiveDocType('General Ledger');
                      setActiveDocId(null);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5 text-blue-600" />
                    <span>Open General Ledger &amp; P&amp;L</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowQuickCreate(false);
                      setActiveWorkspace('faculty');
                      setActiveDocType(null);
                      setActiveDocId(null);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-amber-600" />
                    <span>7th CPC Payroll Disbursements</span>
                  </button>
                </>
              )}
              {canEditOverall && (
                <>
                  <button
                    onClick={() => {
                      setShowQuickCreate(false);
                      setActiveWorkspace('students');
                      setActiveDocType('Student');
                      setActiveDocId('new');
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Enroll New Student</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowQuickCreate(false);
                      setActiveWorkspace('bulk_student_edit');
                      setActiveDocType(null);
                      setActiveDocId(null);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <GraduationCap className="w-3.5 h-3.5 text-[#9E1B34]" />
                    <span>Bulk Edit Student Dataset</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowQuickCreate(false);
                      setActiveWorkspace('notifications');
                      setActiveDocType(null);
                      setActiveDocId(null);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 text-amber-600" />
                    <span>Send Targeted Cohort Alert</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Smart Notification Bell & Dropdown Panel */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setShowNotifications(!showNotifications)}
            className={`relative min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer ${
              showNotifications
                ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                : unreadCount > 0
                ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs'
                : 'bg-white hover:bg-slate-50 border-transparent text-slate-600'
            }`}
            aria-label="Academic Deadlines & Fee Alerts"
            title="Academic Deadlines, Fee Alerts & Principal Circulars"
          >
            <div className="relative">
              <Bell className={`w-4 h-4 ${criticalUnreadCount > 0 ? 'text-rose-600' : 'text-slate-700'}`} />
              {criticalUnreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-600 animate-ping" />
              )}
            </div>
            {unreadCount > 0 && (
              <span
                className={`text-[11px] font-mono font-bold tabular-nums px-1.5 py-0.2 rounded ${
                  criticalUnreadCount > 0
                    ? 'bg-rose-600 text-white'
                    : 'bg-indigo-600 text-white'
                }`}
              >
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[450px] bg-white border border-slate-200 rounded-xl shadow-2xl z-50 text-xs overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              {/* Top Command Header */}
              <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Bell className="w-3.5 h-3.5 text-amber-400" />
                    <span className="font-bold text-xs tracking-tight">
                      Shivaji College Alert & Deadline Center
                    </span>
                    <span className="text-[10px] font-mono tabular-nums bg-white/10 text-amber-300 px-1.5 py-0.5 rounded border border-white/15">
                      {unreadCount} Unread
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {currentRole === 'student'
                      ? `Personal Feed • ${currentStudent?.name} (${currentStudent?.student_id})`
                      : `Live ERP Radar • ${activeRoleConfig.title} View (University of Delhi)`}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {(canEditOverall || canGrade) && (
                    <button
                      onClick={() => setShowQuickPublish(!showQuickPublish)}
                      className="text-[10px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white px-2 py-1 rounded flex items-center gap-1 cursor-pointer transition-colors"
                      title="Publish Custom Deadline or Principal Circular"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{showQuickPublish ? 'Close' : 'Add Alert'}</span>
                    </button>
                  )}
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllNotificationsAsRead}
                      className="p-1.5 rounded hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer transition-colors"
                      title="Mark all alerts as read"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      onClick={clearAllNotifications}
                      className="p-1.5 rounded hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 cursor-pointer transition-colors"
                      title="Dismiss all notifications"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* 3-Column Live Summary Telemetry Bar (Tabular Numerals) */}
              <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/80">
                <button
                  onClick={() => setActiveNotifTab('fee')}
                  className="px-3 py-2 text-left hover:bg-slate-100/80 transition-colors cursor-pointer"
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                    <span>Fee Alerts</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                  </div>
                  <div className="text-xs font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {notifStats.fee} Active • ₹{notifStats.totalFeeAmount.toLocaleString('en-IN')}
                  </div>
                </button>

                <button
                  onClick={() => setActiveNotifTab('deadline')}
                  className="px-3 py-2 text-left hover:bg-slate-100/80 transition-colors cursor-pointer"
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                    <span>DU Deadlines</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  </div>
                  <div className="text-xs font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {notifStats.deadline} Upcoming
                  </div>
                </button>

                <button
                  onClick={() => setActiveNotifTab('circular')}
                  className="px-3 py-2 text-left hover:bg-slate-100/80 transition-colors cursor-pointer"
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                    <span>Circulars & Att.</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
                  </div>
                  <div className="text-xs font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {notifStats.circular} Notices ({notifStats.attendanceShortageCount} &lt;75%)
                  </div>
                </button>
              </div>

              {/* Inline Quick Deadline / Circular Creator for Principal & Faculty */}
              {showQuickPublish && (
                <form
                  onSubmit={handleQuickPublishSubmit}
                  className="p-3.5 bg-indigo-50/70 border-b border-indigo-200 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-indigo-950 flex items-center gap-1.5">
                      <Megaphone className="w-3.5 h-3.5 text-indigo-700" />
                      <span>Broadcast Official Circular or Academic Deadline</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuickPublish(false)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={publishCategory}
                      onChange={(e) => setPublishCategory(e.target.value as DeadlineCategory)}
                      className="bg-white border border-slate-300 rounded-md px-2 py-1 text-[11px] font-medium text-slate-800"
                    >
                      <option value="academic">Academic Cutoff</option>
                      <option value="exam">DU Exam Schedule</option>
                      <option value="fee">Fee Payment Alert</option>
                      <option value="circular">Principal Circular</option>
                    </select>
                    <input
                      type="date"
                      value={publishDate}
                      onChange={(e) => setPublishDate(e.target.value)}
                      className="bg-white border border-slate-300 rounded-md px-2 py-1 text-[11px] font-mono text-slate-800"
                      required
                    />
                    <select
                      value={publishPriority}
                      onChange={(e) => setPublishPriority(e.target.value as 'critical' | 'high' | 'normal')}
                      className="bg-white border border-slate-300 rounded-md px-2 py-1 text-[11px] font-medium text-slate-800"
                    >
                      <option value="critical">Critical Urgency</option>
                      <option value="high">High Priority</option>
                      <option value="normal">Standard Notice</option>
                    </select>
                  </div>

                  <input
                    type="text"
                    value={publishTitle}
                    onChange={(e) => setPublishTitle(e.target.value)}
                    placeholder="Title (e.g., Semester 5 Practical Exam Schedule / Fee Extension)"
                    className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
                    required
                  />

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={publishDesc}
                      onChange={(e) => setPublishDesc(e.target.value)}
                      placeholder="Brief instructions or venue details..."
                      className="flex-1 bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
                    />
                    <button
                      type="submit"
                      className="bg-indigo-700 hover:bg-indigo-800 text-white font-bold px-3 py-1.5 rounded-md flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Send className="w-3 h-3" />
                      <span>Publish</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Segmented Filter Tabs */}
              <div className="px-3 pt-2 pb-1.5 border-b border-slate-200 bg-white flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'All Alerts', count: notifStats.all },
                    { id: 'deadline', label: 'Academic Deadlines', count: notifStats.deadline },
                    { id: 'fee', label: 'Fee Alerts', count: notifStats.fee },
                    { id: 'circular', label: 'Circulars & Attendance', count: notifStats.circular },
                  ] as const
                ).map((tab) => {
                  const isActive = activeNotifTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveNotifTab(tab.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`font-mono text-[10px] tabular-nums px-1 rounded ${
                          isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Notification Stream */}
              <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
                {filteredNotifications.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                      <Bell className="w-4 h-4" />
                    </div>
                    <div className="font-semibold text-slate-700 text-xs">
                      No active alerts in this category
                    </div>
                    <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                      All upcoming University of Delhi deadlines and student fee obligations are up to date.
                    </p>
                  </div>
                ) : (
                  filteredNotifications.map((notif) => {
                    const isCritical = notif.priority === 'critical' || notif.type === 'alert';
                    const isWarning = notif.priority === 'high' || notif.type === 'warning';
                    const dotColor = isCritical
                      ? 'bg-rose-600'
                      : isWarning
                      ? 'bg-amber-500'
                      : notif.type === 'success'
                      ? 'bg-emerald-600'
                      : 'bg-indigo-600';

                    const categoryIcon =
                      notif.category === 'fee' ? (
                        <CreditCard className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      ) : notif.category === 'deadline' ? (
                        <Calendar className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      ) : notif.category === 'attendance' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      ) : (
                        <Megaphone className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      );

                    return (
                      <div
                        key={notif.id}
                        onClick={() => markNotificationAsRead(notif.id)}
                        className={`p-3.5 hover:bg-slate-50/90 transition-colors cursor-pointer ${
                          !notif.read ? 'bg-indigo-50/30' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5 p-1.5 rounded-lg bg-slate-100 border border-slate-200/80">
                            {categoryIcon}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {!notif.read && (
                                  <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                                )}
                                <span className="font-bold text-slate-900 truncate text-xs">
                                  {notif.title}
                                </span>
                              </div>
                              <span
                                className={`text-[10px] font-mono tabular-nums whitespace-nowrap shrink-0 font-semibold ${
                                  isCritical
                                    ? 'text-rose-600'
                                    : isWarning
                                    ? 'text-amber-700'
                                    : 'text-slate-500'
                                }`}
                              >
                                {notif.timestamp}
                              </span>
                            </div>

                            <p className="text-slate-600 text-[11px] mt-1 leading-relaxed">
                              {notif.message}
                            </p>

                            {/* Metadata & Direct Action Footer */}
                            <div className="mt-2 flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                              <div className="flex items-center gap-2 text-[10px] font-mono tabular-nums text-slate-500">
                                {notif.reference_code && (
                                  <span className="text-slate-600 font-semibold">
                                    {notif.reference_code}
                                  </span>
                                )}
                                {notif.due_date && (
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-2.5 h-2.5 text-slate-400" />
                                    Due: {notif.due_date}
                                  </span>
                                )}
                              </div>

                              {notif.action_workspace && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleNotificationAction(notif);
                                  }}
                                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded border transition-colors cursor-pointer ${
                                    notif.category === 'fee'
                                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                                      : isCritical
                                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200'
                                      : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                                  }`}
                                >
                                  <span>{notif.action_label || 'Open Module'}</span>
                                  <ArrowUpRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Dropdown Footer */}
              <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px]">
                <span className="text-slate-500 font-medium">
                  Synced with DU Exam Cell &amp; Cohort Dispatch Engine
                </span>
                <button
                  onClick={() => {
                    setShowNotifications(false);
                    setActiveWorkspace(currentRole === 'accounts' ? 'desk' : 'notifications');
                  }}
                  className="font-bold text-indigo-700 hover:text-indigo-900 flex items-center gap-1 cursor-pointer"
                >
                  <span>
                    {currentRole === 'accounts'
                      ? 'Full Academic Calendar'
                      : 'Open Targeted Alert & Email Center'}
                  </span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Profile & Session Switch Menu (Responsive Mobile Overflow + Session Drawer) */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#181114] hover:bg-[#2E1D23] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            aria-label="Session & Portal Menu"
          >
            <RoleIcon className="w-3.5 h-3.5 text-[#E5B869] sm:hidden" />
            <span className="hidden sm:inline">
              {currentRole === 'student' ? 'Student Account' : 'Staff Session'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#E5B869]" />
          </button>

          {showProfileMenu && (
            <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72 bg-white border border-[#E6E1DA] rounded-xl shadow-2xl py-1.5 z-50 text-xs overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[#E6E1DA] bg-[#FAF8F5]">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-[#141413] truncate">
                    {currentRole === 'student' ? currentStudent?.name : activeStaffProfile.name}
                  </div>
                  <span className="font-mono text-[10px] uppercase text-[#635E56]">
                    {activeRoleConfig.title}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#9E1B34] mt-0.5">
                  {currentRole === 'student'
                    ? `${currentStudent?.student_id} · Student Portal`
                    : `${activeStaffProfile.staffId} · ${activeStaffProfile.designation}`}
                </div>
                <div className="mt-2 pt-2 border-t border-[#E6E1DA] flex items-center justify-between text-[10px]">
                  <span className="text-[#635E56]">Active Workspace:</span>
                  <span className="font-mono font-bold text-[#9E1B34]">
                    {activeModuleTheme.label} ({university.current_term})
                  </span>
                </div>
              </div>

              {/* Mobile-Quick Tools Strip (Search, AI Assistant, Live URL Share) */}
              <div className="px-3.5 py-2.5 border-b border-[#E6E1DA] space-y-1.5 md:hidden">
                <div className="text-[10px] font-semibold text-[#635E56]">
                  Mobile Quick Tools
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      setIsAIAssistantOpen(true);
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFEA] border border-[#E6E1DA] text-[#141413] font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#9E1B34] shrink-0" />
                    <span className="truncate">AI Assistant</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      setShowLiveShareModal(true);
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="truncate">Live App URL</span>
                  </button>
                </div>
              </div>

              {/* Appearance Mode Selector inside Profile Menu */}
              <div className="px-3.5 py-2 border-b border-[#E6E1DA]">
                <div className="text-[10px] font-semibold text-[#635E56] mb-1.5">Appearance Preference</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'light', label: 'Light', icon: Sun },
                      { id: 'dark', label: 'Dark', icon: Moon },
                      { id: 'system', label: 'System', icon: Monitor },
                    ] as const
                  ).map((opt) => {
                    const OptIcon = opt.icon;
                    const active = appearanceMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAppearanceMode(opt.id)}
                        className={`min-h-[36px] px-2 py-1 rounded text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'bg-[#FAF8F5] text-[#635E56] hover:text-[#141413] border border-[#E6E1DA]'
                        }`}
                      >
                        <OptIcon className="w-3 h-3" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {currentRole === 'student' && (
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    setActiveWorkspace('students');
                  }}
                  className="w-full min-h-[40px] px-3.5 py-2 text-left hover:bg-[#FAF8F5] text-[#141413] font-medium flex items-center gap-2 cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-[#9E1B34]" />
                  <span>My 360° Profile &amp; ID Card</span>
                </button>
              )}

              {currentRole === 'principal' && (
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    setActiveWorkspace('settings');
                  }}
                  className="w-full min-h-[40px] px-3.5 py-2 text-left hover:bg-[#FAF8F5] text-[#141413] font-medium flex items-center gap-2 cursor-pointer"
                >
                  <School className="w-3.5 h-3.5 text-[#635E56]" />
                  <span>Institutional Configuration</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu(false);
                  setIsLoginPortalOpen(true);
                }}
                className="w-full min-h-[40px] px-3.5 py-2 text-left hover:bg-[#FAF8F5] text-[#141413] font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-[#9E1B34]" />
                <span>Quick Switch Portal (Modal)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu(false);
                  logout();
                }}
                className="w-full min-h-[40px] px-3.5 py-2 text-left hover:bg-[#FDF2F4] text-[#9E1B34] font-bold flex items-center gap-2 border-t border-[#E6E1DA] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Sign Out to Login Gateway</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Live App Access & Share Modal */}
      {showLiveShareModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-xl border border-[#E6E1DA] shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-4 bg-[#181114] text-white flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-sm font-serif font-bold">
                    Shivaji College ERP Pro — Live Public Access &amp; Role Share Links
                  </h2>
                </div>
                <p className="text-[11px] text-[#E6E1DA]/80 mt-0.5">
                  Share the live production URL or role-specific portal links with students, faculty, and administrators.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLiveShareModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Live Telemetry Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA]">
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Live Status</div>
                  <div className="font-bold text-emerald-700 flex items-center gap-1.5 mt-0.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-600" />
                    <span>ONLINE · PRODUCTION READY</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Cloud Firestore DB</div>
                  <div className="font-mono font-bold text-[#141413] truncate mt-0.5">
                    {liveStatusInfo?.firestoreDatabaseId || 'ai-studio-shivajicollegeer-2f1060ed'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#635E56]">Active Runtime</div>
                  <div className="font-mono font-bold text-[#9E1B34] mt-0.5">
                    {liveStatusInfo?.runtime || 'Cloud Run + Cloudflare Edge'}
                  </div>
                </div>
              </div>

              {/* Primary Public Shared URL */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#635E56]">
                  Public Shared Live App URL (Cloud Run Production)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={publicSharedUrl}
                    className="flex-1 h-9 px-3 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] font-mono text-xs text-[#141413]"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyText(publicSharedUrl, 'public-url')}
                    className="h-9 px-3.5 rounded-lg bg-[#9E1B34] hover:bg-[#7D1529] text-white font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedKey === 'public-url' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Live URL</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Role-Specific Deep Links */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#635E56]">
                  Role-Preselected Direct Invite Links (`?role=...`)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      { role: 'student', label: 'Student Portal Link', sub: 'Pre-selects Student Login' },
                      { role: 'faculty', label: 'Professor / Faculty Link', sub: 'Pre-selects Faculty Roll-Call & Grading' },
                      { role: 'principal', label: 'Principal Command Link', sub: 'Pre-selects Principal Governance' },
                      { role: 'super_admin', label: 'Super Admin Link', sub: 'Pre-selects Feature Control & Scanner' },
                      { role: 'accounts', label: 'Accounts & Bursar Link', sub: 'Pre-selects Fee Verification & GL' },
                      { role: 'parent', label: 'Parent / Guardian Link', sub: 'Pre-selects Ward Attendance & Fee View' },
                    ] as const
                  ).map((item) => {
                    const roleUrl = `${activeOriginUrl}/?role=${item.role}`;
                    const isCopied = copiedKey === `role-${item.role}`;
                    return (
                      <div
                        key={item.role}
                        className="p-2.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#141413] truncate">{item.label}</div>
                          <div className="text-[10px] text-[#635E56] truncate">{item.sub}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(roleUrl, `role-${item.role}`)}
                          className="px-2.5 py-1.5 rounded bg-white hover:bg-[#F3EFEA] border border-[#E6E1DA] text-[#141413] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-700" />
                              <span className="text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-[#9E1B34]" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Cloudflare Pages Edge Deployment Quick Command */}
              <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-[#141413]">
                    Cloudflare Pages Edge Deployment (`shivaji-college-erp-pro`)
                  </div>
                  <div className="text-[11px] text-[#635E56] font-mono mt-0.5">
                    npm run cf:deploy
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowLiveShareModal(false);
                    setActiveWorkspace('governance');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#181114] hover:bg-[#2E1D23] text-white font-semibold cursor-pointer shrink-0"
                >
                  Open Cloudflare Readiness Panel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

