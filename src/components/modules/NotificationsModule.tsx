/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Bell,
  Mail,
  Send,
  Users,
  Filter,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Download,
  FileSpreadsheet,
  Search,
  Sparkles,
  Plus,
  Building2,
  GraduationCap,
  Calendar,
  BookOpen,
  ShieldCheck,
  Eye,
  CheckCheck,
  X,
  ArrowUpRight,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  NotificationCategory,
  NotificationCampaign,
  NotificationTemplate,
  ERPWorkspace,
} from '../../types/erp';
import { exportReportToCSV, exportReportToPDF } from '../../utils/reportExport';

const DEPARTMENTS = [
  'All Departments',
  'School of Computing',
  'School of Engineering',
  'School of Life Sciences',
  'School of Management',
];

const ACADEMIC_YEARS = ['All Academic Years', '2026-2027', '2025-2026', '2024-2025'];

const SEMESTERS = [
  'All Semesters',
  'Semester 1',
  'Semester 2',
  'Semester 3',
  'Semester 5',
  'Semester 7',
];

const CATEGORIES: NotificationCategory[] = [
  'Examination Alert',
  'Fee & Scholarship',
  'Attendance Warning',
  'Campus Event',
  'Academic Circular',
  'Placement & Career',
  'Faculty Directive',
];

export const NotificationsModule: React.FC = () => {
  const {
    students,
    faculty,
    currentRole,
    currentStudent,
    activeStaffProfile,
    canSendTargetedNotifications,
    notificationTemplates,
    notificationCampaigns,
    sendTargetedNotificationCampaign,
    acknowledgeNotificationCampaign,
    saveNotificationTemplate,
    setActiveWorkspace,
  } = useERP();

  const [activeTab, setActiveTab] = useState<'compose' | 'campaigns' | 'templates'>(
    canSendTargetedNotifications ? 'compose' : 'campaigns'
  );

  // Composer State
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<NotificationCategory>('Examination Alert');
  const [priority, setPriority] = useState<'critical' | 'high' | 'normal'>('high');
  const [targetAudience, setTargetAudience] = useState<'students' | 'faculty' | 'both'>('students');
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>(['All Departments']);
  const [selectedAcademicYears, setSelectedAcademicYears] = useState<string[]>(['All Academic Years']);
  const [selectedSemesters, setSelectedSemesters] = useState<string[]>(['All Semesters']);
  const [channels, setChannels] = useState<('in_app' | 'email')[]>(['in_app', 'email']);
  const [actionWorkspace, setActionWorkspace] = useState<ERPWorkspace>('academics');
  const [actionLabel, setActionLabel] = useState('Open Portal');
  const [individualSearch, setIndividualSearch] = useState('');
  const [selectedIndividualIds, setSelectedIndividualIds] = useState<string[]>([]);
  const [isSending, setIsSending] = useState(false);

  // Campaign History Filter State
  const [historySearch, setHistorySearch] = useState('');
  const [historyCategoryFilter, setHistoryCategoryFilter] = useState<string>('ALL');
  const [historyPriorityFilter, setHistoryPriorityFilter] = useState<string>('ALL');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(
    notificationCampaigns[0]?.id || null
  );

  // New Template Modal State
  const [isNewTemplateOpen, setIsNewTemplateOpen] = useState(false);
  const [newTplName, setNewTplName] = useState('');

  const toggleMultiChoice = (
    item: string,
    allLabel: string,
    current: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    if (item === allLabel) {
      setter([allLabel]);
      return;
    }
    const withoutAll = current.filter((x) => x !== allLabel);
    if (withoutAll.includes(item)) {
      const next = withoutAll.filter((x) => x !== item);
      setter(next.length === 0 ? [allLabel] : next);
    } else {
      setter([...withoutAll, item]);
    }
  };

  const toggleChannel = (ch: 'in_app' | 'email') => {
    setChannels((prev) => {
      if (prev.includes(ch)) {
        return prev.length > 1 ? prev.filter((c) => c !== ch) : prev;
      }
      return [...prev, ch];
    });
  };

  const applyTemplate = (tpl: NotificationTemplate) => {
    setTitle(tpl.subject_template);
    setMessage(tpl.body_template);
    setCategory(tpl.category);
    setPriority(tpl.default_priority);
    setTargetAudience(tpl.target_audience);
    if (tpl.default_workspace) setActionWorkspace(tpl.default_workspace);
    if (tpl.action_label) setActionLabel(tpl.action_label);
    setActiveTab('compose');
  };

  // Compute live preview of matched recipients based on active filters
  const matchedRecipients = useMemo(() => {
    const allDepts = selectedDepartments.includes('All Departments') || selectedDepartments.length === 0;
    const allYears = selectedAcademicYears.includes('All Academic Years') || selectedAcademicYears.length === 0;
    const allSems = selectedSemesters.includes('All Semesters') || selectedSemesters.length === 0;
    const specificSet = new Set(selectedIndividualIds);

    const list: {
      id: string;
      code: string;
      name: string;
      email: string;
      role: 'student' | 'faculty';
      department: string;
      academicYear?: string;
      semester?: string;
    }[] = [];

    if (targetAudience === 'students' || targetAudience === 'both') {
      students.forEach((stu) => {
        const stuYear = stu.academic_year || '2026-2027';
        const matchesSpecific = specificSet.size > 0 && (specificSet.has(stu.id) || specificSet.has(stu.student_id));
        const matchesDept = allDepts || selectedDepartments.includes(stu.department);
        const matchesYear = allYears || selectedAcademicYears.includes(stuYear);
        const matchesSem =
          allSems ||
          selectedSemesters.some(
            (sem) =>
              stu.semester.toLowerCase().includes(sem.toLowerCase()) ||
              sem.toLowerCase().includes(stu.semester.toLowerCase())
          );

        if (specificSet.size > 0 ? matchesSpecific : matchesDept && matchesYear && matchesSem) {
          list.push({
            id: stu.id,
            code: stu.student_id,
            name: stu.name,
            email: stu.email,
            role: 'student',
            department: stu.department,
            academicYear: stuYear,
            semester: stu.semester,
          });
        }
      });
    }

    if (targetAudience === 'faculty' || targetAudience === 'both') {
      faculty.forEach((fac) => {
        const matchesSpecific = specificSet.size > 0 && (specificSet.has(fac.id) || specificSet.has(fac.faculty_id));
        const matchesDept = allDepts || selectedDepartments.includes(fac.department);

        if (specificSet.size > 0 ? matchesSpecific : matchesDept) {
          list.push({
            id: fac.id,
            code: fac.faculty_id,
            name: fac.name,
            email: fac.email,
            role: 'faculty',
            department: fac.department,
          });
        }
      });
    }

    return list;
  }, [
    students,
    faculty,
    targetAudience,
    selectedDepartments,
    selectedAcademicYears,
    selectedSemesters,
    selectedIndividualIds,
  ]);

  const searchableIndividuals = useMemo(() => {
    const q = individualSearch.trim().toLowerCase();
    if (!q) return [];
    const results: { id: string; code: string; name: string; email: string; role: 'student' | 'faculty'; department: string }[] = [];
    if (targetAudience === 'students' || targetAudience === 'both') {
      students.forEach((s) => {
        if (
          s.name.toLowerCase().includes(q) ||
          s.student_id.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.department.toLowerCase().includes(q)
        ) {
          results.push({
            id: s.id,
            code: s.student_id,
            name: s.name,
            email: s.email,
            role: 'student',
            department: s.department,
          });
        }
      });
    }
    if (targetAudience === 'faculty' || targetAudience === 'both') {
      faculty.forEach((f) => {
        if (
          f.name.toLowerCase().includes(q) ||
          f.faculty_id.toLowerCase().includes(q) ||
          f.email.toLowerCase().includes(q) ||
          f.department.toLowerCase().includes(q)
        ) {
          results.push({
            id: f.id,
            code: f.faculty_id,
            name: f.name,
            email: f.email,
            role: 'faculty',
            department: f.department,
          });
        }
      });
    }
    return results.slice(0, 10);
  }, [individualSearch, students, faculty, targetAudience]);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim() || matchedRecipients.length === 0) return;

    setIsSending(true);
    try {
      const created = await sendTargetedNotificationCampaign({
        title: title.trim(),
        message: message.trim(),
        category,
        priority,
        channels,
        target_audience: targetAudience,
        target_departments: selectedDepartments,
        target_academic_years: selectedAcademicYears,
        target_semesters: selectedSemesters,
        individual_recipient_ids: selectedIndividualIds,
        action_workspace: actionWorkspace,
        action_label: actionLabel || 'Open Portal',
      });
      if (created) {
        setSelectedCampaignId(created.id);
        setTitle('');
        setMessage('');
        setSelectedIndividualIds([]);
        setActiveTab('campaigns');
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleSaveCurrentAsTemplate = () => {
    if (!title.trim() || !message.trim()) return;
    saveNotificationTemplate({
      code: `TPL-DU-CUSTOM-${Math.floor(10 + Math.random() * 89)}`,
      name: newTplName.trim() || title.trim().slice(0, 48),
      category,
      target_audience: targetAudience,
      default_priority: priority,
      subject_template: title.trim(),
      body_template: message.trim(),
      default_workspace: actionWorkspace,
      action_label: actionLabel || 'Open Portal',
    });
    setNewTplName('');
    setIsNewTemplateOpen(false);
  };

  const filteredCampaigns = useMemo(() => {
    return (notificationCampaigns || []).filter((cmp) => {
      if (!cmp || typeof cmp !== 'object') return false;
      if (historyCategoryFilter !== 'ALL' && cmp.category !== historyCategoryFilter) return false;
      if (historyPriorityFilter !== 'ALL' && cmp.priority !== historyPriorityFilter) return false;
      if ((historySearch || '').trim()) {
        const q = historySearch.trim().toLowerCase();
        const matches =
          String(cmp.title ?? '').toLowerCase().includes(q) ||
          String(cmp.campaign_code ?? '').toLowerCase().includes(q) ||
          String(cmp.message ?? '').toLowerCase().includes(q) ||
          String(cmp.sender_name ?? '').toLowerCase().includes(q) ||
          (Array.isArray(cmp.target_departments) &&
            cmp.target_departments.some((d) => String(d ?? '').toLowerCase().includes(q)));
        if (!matches) return false;
      }
      return true;
    });
  }, [notificationCampaigns, historyCategoryFilter, historyPriorityFilter, historySearch]);

  const activeCampaign: NotificationCampaign | undefined = useMemo(() => {
    return (
      filteredCampaigns.find((c) => c.id === selectedCampaignId) ||
      filteredCampaigns[0] ||
      notificationCampaigns[0]
    );
  }, [filteredCampaigns, notificationCampaigns, selectedCampaignId]);

  const summaryStats = useMemo(() => {
    const totalCampaigns = notificationCampaigns.length;
    const totalEmails = notificationCampaigns.reduce((s, c) => s + c.email_delivered_count, 0);
    const totalInApp = notificationCampaigns.reduce((s, c) => s + c.in_app_delivered_count, 0);
    const totalRecipients = notificationCampaigns.reduce((s, c) => s + c.total_recipients, 0);
    const totalAck = notificationCampaigns.reduce((s, c) => s + c.acknowledged_count, 0);
    const ackPct = totalRecipients > 0 ? Math.round((totalAck / totalRecipients) * 100) : 100;
    return { totalCampaigns, totalEmails, totalInApp, totalAck, totalRecipients, ackPct };
  }, [notificationCampaigns]);

  const exportCampaignLogCSV = (cmp: NotificationCampaign) => {
    exportReportToCSV({
      filename: `${cmp.campaign_code}_Dispatch_Receipt_Log.csv`,
      headers: [
        'Campaign Code',
        'Recipient ID',
        'Recipient Name',
        'Role',
        'Email',
        'Department',
        'Academic Year',
        'Semester',
        'Email Dispatch Status',
        'SMTP Message ID',
        'In-App Alert Status',
        'Read Receipt Status',
        'Acknowledged Timestamp',
      ],
      rows: cmp.deliveries.map((d) => [
        cmp.campaign_code,
        d.recipient_code,
        d.recipient_name,
        d.recipient_role.toUpperCase(),
        d.recipient_email,
        d.department,
        d.academic_year || 'N/A',
        d.semester || 'N/A',
        d.email_status,
        d.smtp_message_id || 'N/A',
        d.in_app_status,
        d.read_status,
        d.acknowledged_at || 'Pending',
      ]),
    });
  };

  const exportCampaignLogPDF = (cmp: NotificationCampaign) => {
    exportReportToPDF({
      filename: `${cmp.campaign_code}_Dispatch_Receipt_Report.pdf`,
      title: `Targeted Notification & Email Dispatch Report (${cmp.campaign_code})`,
      subtitle: `${cmp.title} · Category: ${cmp.category} · Priority: ${cmp.priority.toUpperCase()}`,
      generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
      summaryItems: [
        { label: 'Campaign Code', value: cmp.campaign_code },
        { label: 'Total Recipients', value: String(cmp.total_recipients) },
        { label: 'Emails Delivered', value: String(cmp.email_delivered_count) },
        { label: 'Read Acknowledgements', value: `${cmp.acknowledged_count} / ${cmp.total_recipients}` },
      ],
      headers: [
        'ID',
        'Recipient Name',
        'Role',
        'Email Address',
        'Department',
        'Cohort / Sem',
        'Email Status',
        'In-App',
        'Read Receipt',
      ],
      rows: cmp.deliveries.map((d) => [
        d.recipient_code,
        d.recipient_name,
        d.recipient_role.toUpperCase(),
        d.recipient_email,
        d.department,
        d.semester ? `${d.academic_year || '2026-2027'} · ${d.semester}` : 'Faculty',
        d.email_status,
        d.in_app_status,
        d.read_status === 'Acknowledged' ? `Ack (${d.acknowledged_at || ''})` : 'Unread',
      ]),
    });
  };

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9E1B34]">
            <Bell className="w-3.5 h-3.5" />
            <span>Shivaji College · Targeted Alert & Email Dispatch Engine</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#141413] mt-1 tracking-tight">
            Department & Cohort Notification Center
          </h1>
          <p className="text-xs sm:text-sm text-[#635E56] mt-1">
            Dispatch targeted institutional emails and real-time in-app alerts to student or faculty cohorts by Department, Academic Year, and Semester with read-receipt tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSendTargetedNotifications && (
            <button
              onClick={() => setActiveTab('compose')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
                activeTab === 'compose'
                  ? 'bg-[#9E1B34] text-white shadow-xs'
                  : 'bg-[#FAF8F5] text-[#141413] border border-[#E6E1DA] hover:bg-[#F3EFEA]'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Compose Targeted Alert</span>
            </button>
          )}
          <button
            onClick={() => setActiveTab('campaigns')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
              activeTab === 'campaigns'
                ? 'bg-[#9E1B34] text-white shadow-xs'
                : 'bg-[#FAF8F5] text-[#141413] border border-[#E6E1DA] hover:bg-[#F3EFEA]'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Dispatch Logs & Read Receipts ({notificationCampaigns.length})</span>
          </button>
          {canSendTargetedNotifications && (
            <button
              onClick={() => setActiveTab('templates')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
                activeTab === 'templates'
                  ? 'bg-[#9E1B34] text-white shadow-xs'
                  : 'bg-[#FAF8F5] text-[#141413] border border-[#E6E1DA] hover:bg-[#F3EFEA]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Reusable Templates ({notificationTemplates.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E1DA] rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#635E56]">
            <span>CAMPUS CAMPAIGNS SENT</span>
            <Send className="w-4 h-4 text-[#9E1B34]" />
          </div>
          <div className="text-2xl font-bold text-[#141413] mt-2 font-mono tabular-nums">
            {summaryStats.totalCampaigns}
          </div>
          <div className="text-[11px] text-[#635E56] mt-1">
            Scoped by Department, Academic Year & Semester
          </div>
        </div>

        <div className="bg-white border border-[#E6E1DA] rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#635E56]">
            <span>INSTITUTIONAL EMAILS DELIVERED</span>
            <Mail className="w-4 h-4 text-blue-700" />
          </div>
          <div className="text-2xl font-bold text-[#141413] mt-2 font-mono tabular-nums">
            {summaryStats.totalEmails}
          </div>
          <div className="text-[11px] text-emerald-700 font-medium mt-1">
            100% SMTP Relay Verification Active
          </div>
        </div>

        <div className="bg-white border border-[#E6E1DA] rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#635E56]">
            <span>IN-APP ALERTS DISPATCHED</span>
            <Bell className="w-4 h-4 text-amber-700" />
          </div>
          <div className="text-2xl font-bold text-[#141413] mt-2 font-mono tabular-nums">
            {summaryStats.totalInApp}
          </div>
          <div className="text-[11px] text-[#635E56] mt-1">
            Real-time Navbar Bell & Workspace Deep-Links
          </div>
        </div>

        <div className="bg-white border border-[#E6E1DA] rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#635E56]">
            <span>READ ACKNOWLEDGEMENT RATE</span>
            <CheckCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold text-[#141413] mt-2 font-mono tabular-nums">
            {summaryStats.ackPct}%{' '}
            <span className="text-xs font-normal text-[#635E56]">
              ({summaryStats.totalAck}/{summaryStats.totalRecipients})
            </span>
          </div>
          <div className="text-[11px] text-[#635E56] mt-1">
            Audited student & faculty receipt timestamps
          </div>
        </div>
      </div>

      {/* TAB 1: COMPOSE TARGETED CAMPAIGN */}
      {activeTab === 'compose' && canSendTargetedNotifications && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleDispatch} className="lg:col-span-7 bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#141413]">
                  1. Audience Targeting & Cohort Filters
                </h2>
                <p className="text-xs text-[#635E56]">
                  Target specific Student or Faculty groups by Department, Academic Year, and Semester.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  onChange={(e) => {
                    const tpl = notificationTemplates.find((t) => t.id === e.target.value);
                    if (tpl) applyTemplate(tpl);
                  }}
                  defaultValue=""
                  className="text-xs border border-[#E6E1DA] rounded-lg px-2.5 py-1.5 bg-[#FAF8F5] text-[#141413] font-medium"
                >
                  <option value="" disabled>
                    Load Reusable Template...
                  </option>
                  {notificationTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.category}] {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Target Audience Group */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'students', label: 'Students Cohort', icon: GraduationCap, desc: 'Filter by Dept, Year & Sem' },
                  { id: 'faculty', label: 'Faculty & Professors', icon: Users, desc: 'Filter by Department' },
                  { id: 'both', label: 'Both Students & Faculty', icon: Building2, desc: 'Joint Department Broadcast' },
                ] as const
              ).map((aud) => {
                const Icon = aud.icon;
                const active = targetAudience === aud.id;
                return (
                  <button
                    type="button"
                    key={aud.id}
                    onClick={() => {
                      setTargetAudience(aud.id);
                      setSelectedIndividualIds([]);
                    }}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      active
                        ? 'border-[#9E1B34] bg-[#9E1B34]/5 text-[#9E1B34]'
                        : 'border-[#E6E1DA] bg-[#FAF8F5] text-[#141413] hover:bg-[#F3EFEA]'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold text-xs">
                      <Icon className="w-4 h-4" />
                      <span>{aud.label}</span>
                    </div>
                    <div className="text-[11px] text-[#635E56] mt-0.5">{aud.desc}</div>
                  </button>
                );
              })}
            </div>

            {/* Department Filter */}
            <div>
              <label className="block text-xs font-semibold text-[#141413] mb-1.5">
                Target Department(s)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {DEPARTMENTS.map((dept) => {
                  const active = selectedDepartments.includes(dept);
                  return (
                    <button
                      type="button"
                      key={dept}
                      onClick={() =>
                        toggleMultiChoice(dept, 'All Departments', selectedDepartments, setSelectedDepartments)
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-[#181114] text-white border-[#181114]'
                          : 'bg-[#FAF8F5] text-[#635E56] border-[#E6E1DA] hover:text-[#141413]'
                      }`}
                    >
                      {dept}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Student-specific Academic Year & Semester Filters */}
            {(targetAudience === 'students' || targetAudience === 'both') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#9E1B34]" />
                    <span>Academic Year Cohort</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ACADEMIC_YEARS.map((yr) => {
                      const active = selectedAcademicYears.includes(yr);
                      return (
                        <button
                          type="button"
                          key={yr}
                          onClick={() =>
                            toggleMultiChoice(
                              yr,
                              'All Academic Years',
                              selectedAcademicYears,
                              setSelectedAcademicYears
                            )
                          }
                          className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium border transition-colors ${
                            active
                              ? 'bg-[#9E1B34] text-white border-[#9E1B34]'
                              : 'bg-[#FAF8F5] text-[#635E56] border-[#E6E1DA] hover:text-[#141413]'
                          }`}
                        >
                          {yr}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1.5 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#9E1B34]" />
                    <span>Target Semester(s)</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {SEMESTERS.map((sem) => {
                      const active = selectedSemesters.includes(sem);
                      return (
                        <button
                          type="button"
                          key={sem}
                          onClick={() =>
                            toggleMultiChoice(sem, 'All Semesters', selectedSemesters, setSelectedSemesters)
                          }
                          className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-[#9E1B34] text-white border-[#9E1B34]'
                              : 'bg-[#FAF8F5] text-[#635E56] border-[#E6E1DA] hover:text-[#141413]'
                          }`}
                        >
                          {sem}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Optional Individual Student / Faculty Search Override */}
            <div className="bg-[#FAF8F5] border border-[#E6E1DA] rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#141413] flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-[#9E1B34]" />
                  <span>Individual Recipient Search (Optional Override)</span>
                </label>
                {selectedIndividualIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIndividualIds([])}
                    className="text-[11px] font-semibold text-[#9E1B34] hover:underline"
                  >
                    Clear {selectedIndividualIds.length} Specific Selection(s)
                  </button>
                )}
              </div>
              <input
                type="text"
                value={individualSearch}
                onChange={(e) => setIndividualSearch(e.target.value)}
                placeholder="Search specific student or faculty by Name, ID (e.g. STU-2026-0103, FAC-1001), or Email..."
                className="w-full text-xs border border-[#E6E1DA] bg-white rounded-lg px-3 py-2 focus:outline-none focus:border-[#9E1B34]"
              />
              {searchableIndividuals.length > 0 && (
                <div className="max-h-36 overflow-y-auto divide-y divide-[#E6E1DA] bg-white border border-[#E6E1DA] rounded-lg">
                  {searchableIndividuals.map((ind) => {
                    const isChecked = selectedIndividualIds.includes(ind.id);
                    return (
                      <label
                        key={ind.id}
                        className="flex items-center justify-between px-3 py-1.5 text-xs hover:bg-[#FAF8F5] cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              setSelectedIndividualIds((prev) =>
                                prev.includes(ind.id) ? prev.filter((x) => x !== ind.id) : [...prev, ind.id]
                              );
                            }}
                            className="rounded border-[#E6E1DA] text-[#9E1B34]"
                          />
                          <span className="font-mono font-semibold text-[#141413]">{ind.code}</span>
                          <span className="font-medium text-[#141413]">{ind.name}</span>
                          <span className="text-[#635E56]">({ind.department})</span>
                        </div>
                        <span className="text-[11px] font-mono text-[#635E56]">{ind.email}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Message Details & Channels */}
            <div className="border-t border-[#E6E1DA] pt-4 space-y-4">
              <h2 className="text-base font-bold text-[#141413]">
                2. Alert Content, Priority & Delivery Channels
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">Alert Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as NotificationCategory)}
                    className="w-full text-xs border border-[#E6E1DA] rounded-lg px-3 py-2 bg-white text-[#141413]"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">Priority Level</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as 'critical' | 'high' | 'normal')}
                    className="w-full text-xs border border-[#E6E1DA] rounded-lg px-3 py-2 bg-white text-[#141413]"
                  >
                    <option value="critical">Critical (Statutory / Immediate Action)</option>
                    <option value="high">High Priority</option>
                    <option value="normal">Normal Circular / Info</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">Deep-Link Action Target</label>
                  <select
                    value={actionWorkspace}
                    onChange={(e) => setActionWorkspace(e.target.value as ERPWorkspace)}
                    className="w-full text-xs border border-[#E6E1DA] rounded-lg px-3 py-2 bg-white text-[#141413]"
                  >
                    <option value="academics">Academics & Examinations</option>
                    <option value="fees">Tuition Fees & Bursar</option>
                    <option value="students">Student Directory & Attendance</option>
                    <option value="governance">Circulars & Governance</option>
                    <option value="operations">Library, Hostel & Placements</option>
                    <option value="desk">Campus Overview Desk</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Email Subject & Alert Headline *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Fall 2026 End-Semester Examination Hall Ticket & Attendance Notice"
                  className="w-full text-xs sm:text-sm border border-[#E6E1DA] rounded-lg px-3 py-2 focus:outline-none focus:border-[#9E1B34]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Official Notification Body (Sent via Email & In-App Feed) *
                </label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Enter complete announcement, statutory deadline, or instructions for the targeted department/academic year cohort..."
                  className="w-full text-xs sm:text-sm border border-[#E6E1DA] rounded-lg px-3 py-2 focus:outline-none focus:border-[#9E1B34]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-[#141413]">Delivery Channels:</span>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={channels.includes('in_app')}
                      onChange={() => toggleChannel('in_app')}
                      className="rounded border-[#E6E1DA] text-[#9E1B34]"
                    />
                    <span>In-App Bell Alert</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={channels.includes('email')}
                      onChange={() => toggleChannel('email')}
                      className="rounded border-[#E6E1DA] text-[#9E1B34]"
                    />
                    <span>Institutional Email Dispatch</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsNewTemplateOpen(true)}
                    disabled={!title.trim() || !message.trim()}
                    className="px-3 py-2 rounded-lg text-xs font-semibold border border-[#E6E1DA] bg-[#FAF8F5] text-[#141413] hover:bg-[#F3EFEA] disabled:opacity-50"
                  >
                    Save as Template
                  </button>
                  <button
                    type="submit"
                    disabled={isSending || !title.trim() || !message.trim() || matchedRecipients.length === 0}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#9E1B34] text-white hover:bg-[#82152A] disabled:opacity-50 flex items-center gap-2 shadow-xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {isSending
                        ? 'Dispatching...'
                        : `Dispatch to ${matchedRecipients.length} Recipient${matchedRecipients.length === 1 ? '' : 's'}`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Live Recipient Preview Panel */}
          <div className="lg:col-span-5 bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#141413]">
                    Live Matched Recipient Roster
                  </h3>
                  <p className="text-xs text-[#635E56]">
                    Verified recipients matching your Department, Academic Year & Semester criteria.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-[#9E1B34]/10 text-[#9E1B34] tabular-nums">
                  {matchedRecipients.length} Matched
                </span>
              </div>

              {/* Filter Summary Pills */}
              <div className="bg-[#FAF8F5] border border-[#E6E1DA] rounded-lg p-3 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#635E56]">Target Group:</span>
                  <span className="font-semibold text-[#141413] uppercase">{targetAudience}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#635E56]">Departments:</span>
                  <span className="font-medium text-[#141413] text-right">
                    {selectedDepartments.join(', ')}
                  </span>
                </div>
                {(targetAudience === 'students' || targetAudience === 'both') && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-[#635E56]">Academic Year(s):</span>
                      <span className="font-mono font-medium text-[#141413]">
                        {selectedAcademicYears.join(', ')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#635E56]">Semester(s):</span>
                      <span className="font-medium text-[#141413] text-right">
                        {selectedSemesters.join(', ')}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Matched Recipients Table */}
              <div className="border border-[#E6E1DA] rounded-lg overflow-hidden max-h-[380px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#181114] text-white text-[11px] uppercase sticky top-0">
                    <tr>
                      <th className="py-2 px-3 font-semibold">ID</th>
                      <th className="py-2 px-3 font-semibold">Recipient</th>
                      <th className="py-2 px-3 font-semibold">Department / Cohort</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E1DA] text-xs">
                    {matchedRecipients.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-8 text-center text-[#635E56]">
                          No students or faculty match the current filter combination.
                        </td>
                      </tr>
                    ) : (
                      matchedRecipients.map((r) => (
                        <tr key={`${r.role}-${r.id}`} className="hover:bg-[#FAF8F5]">
                          <td className="py-2 px-3 font-mono font-semibold text-[#141413] whitespace-nowrap">
                            {r.code}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-[#141413]">{r.name}</div>
                            <div className="text-[11px] font-mono text-[#635E56]">{r.email}</div>
                          </td>
                          <td className="py-2 px-3">
                            <div className="text-[#141413] font-medium">{r.department}</div>
                            <div className="text-[11px] text-[#635E56]">
                              {r.role === 'student'
                                ? `${r.academicYear} · ${r.semester}`
                                : 'Faculty Member'}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-900 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Dual-Channel Audit Guarantee:</span> Every dispatched campaign generates individual SMTP message IDs and real-time in-app alerts with recipient read-acknowledgement tracking.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DISPATCH LOGS & READ RECEIPT TRACKER */}
      {activeTab === 'campaigns' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Campaign List */}
          <div className="lg:col-span-5 bg-white border border-[#E6E1DA] rounded-xl p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#141413]">Dispatched Campaigns</h2>
              <span className="text-xs font-mono text-[#635E56]">
                {filteredCampaigns.length} record(s)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search code, title, department..."
                className="text-xs border border-[#E6E1DA] rounded-lg px-3 py-1.5 bg-[#FAF8F5]"
              />
              <select
                value={historyCategoryFilter}
                onChange={(e) => setHistoryCategoryFilter(e.target.value)}
                className="text-xs border border-[#E6E1DA] rounded-lg px-2.5 py-1.5 bg-[#FAF8F5]"
              >
                <option value="ALL">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {filteredCampaigns.map((cmp) => {
                const isSelected = activeCampaign?.id === cmp.id;
                const myDelivery = cmp.deliveries.find(
                  (d) =>
                    ((currentRole === 'student' || currentRole === 'parent') &&
                      currentStudent &&
                      (d.recipient_id === currentStudent.id || d.recipient_code === currentStudent.student_id)) ||
                    (currentRole === 'faculty' &&
                      (d.recipient_code === activeStaffProfile.staffId ||
                        d.recipient_name === activeStaffProfile.name))
                );

                return (
                  <div
                    key={cmp.id}
                    onClick={() => setSelectedCampaignId(cmp.id)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#9E1B34] bg-[#9E1B34]/5 shadow-xs'
                        : 'border-[#E6E1DA] bg-[#FAF8F5] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-bold text-[#9E1B34]">
                        {cmp.campaign_code}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            cmp.priority === 'critical'
                              ? 'bg-red-100 text-red-800'
                              : cmp.priority === 'high'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-200 text-slate-800'
                          }`}
                        >
                          {cmp.priority}
                        </span>
                        <span className="text-[11px] font-mono text-[#635E56]">{cmp.created_at}</span>
                      </div>
                    </div>

                    <h3 className="text-xs sm:text-sm font-bold text-[#141413] mt-1.5 line-clamp-2">
                      {cmp.title}
                    </h3>
                    <p className="text-xs text-[#635E56] mt-1 line-clamp-2">{cmp.message}</p>

                    <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2 border-t border-[#E6E1DA]/80 text-[11px]">
                      <span className="text-[#635E56]">
                        Targets: <strong className="text-[#141413]">{cmp.target_departments.join(', ')}</strong>
                      </span>
                      <span className="font-mono font-semibold text-[#141413] tabular-nums">
                        Ack: {cmp.acknowledged_count}/{cmp.total_recipients}
                      </span>
                    </div>

                    {myDelivery && (
                      <div className="mt-2 flex items-center justify-between bg-white border border-[#E6E1DA] rounded-lg px-2.5 py-1.5 text-[11px]">
                        <span className="font-medium text-[#141413]">
                          Your Status:{' '}
                          <strong
                            className={
                              myDelivery.read_status === 'Acknowledged'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }
                          >
                            {myDelivery.read_status}
                          </strong>
                        </span>
                        {myDelivery.read_status !== 'Acknowledged' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              acknowledgeNotificationCampaign(cmp.id);
                            }}
                            className="px-2 py-0.5 rounded bg-[#9E1B34] text-white font-semibold hover:bg-[#82152A]"
                          >
                            Acknowledge Receipt
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Campaign Detail & Recipient Delivery Ledger */}
          <div className="lg:col-span-7 bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs space-y-5">
            {activeCampaign ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#E6E1DA] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded bg-[#181114] text-white text-xs font-mono font-bold">
                        {activeCampaign.campaign_code}
                      </span>
                      <span className="px-2.5 py-0.5 rounded bg-[#FAF8F5] border border-[#E6E1DA] text-xs font-semibold text-[#141413]">
                        {activeCampaign.category}
                      </span>
                      <span className="text-xs font-mono text-[#635E56]">
                        Dispatched {activeCampaign.created_at} by {activeCampaign.sender_name}
                      </span>
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-[#141413] mt-2">
                      {activeCampaign.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#635E56] mt-1 leading-relaxed">
                      {activeCampaign.message}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeCampaign.action_workspace && (
                      <button
                        type="button"
                        onClick={() => setActiveWorkspace(activeCampaign.action_workspace!)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] hover:bg-[#F3EFEA] flex items-center gap-1.5"
                      >
                        <span>{activeCampaign.action_label || 'Open Linked Module'}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => exportCampaignLogCSV(activeCampaign)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] hover:bg-[#F3EFEA] flex items-center gap-1.5"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Export CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => exportCampaignLogPDF(activeCampaign)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#9E1B34] text-white hover:bg-[#82152A] flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export PDF</span>
                    </button>
                  </div>
                </div>

                {/* Cohort Scope Metadata */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#FAF8F5] border border-[#E6E1DA] rounded-xl p-3.5 text-xs">
                  <div>
                    <div className="text-[#635E56]">Target Audience</div>
                    <div className="font-bold text-[#141413] uppercase mt-0.5">
                      {activeCampaign.target_audience}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#635E56]">Departments</div>
                    <div className="font-semibold text-[#141413] mt-0.5">
                      {activeCampaign.target_departments.join(', ')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#635E56]">Academic Year / Sem</div>
                    <div className="font-mono font-semibold text-[#141413] mt-0.5">
                      {activeCampaign.target_academic_years.join(', ')} ·{' '}
                      {activeCampaign.target_semesters.join(', ')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#635E56]">Acknowledgement</div>
                    <div className="font-mono font-bold text-emerald-700 mt-0.5 tabular-nums">
                      {activeCampaign.acknowledged_count} / {activeCampaign.total_recipients} Confirmed
                    </div>
                  </div>
                </div>

                {/* Per-Recipient Delivery & Read Receipt Table */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#635E56]">
                      Recipient Email & In-App Delivery Log ({activeCampaign.deliveries.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => acknowledgeNotificationCampaign(activeCampaign.id)}
                      className="text-xs font-semibold text-[#9E1B34] hover:underline flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Record Read Acknowledgement</span>
                    </button>
                  </div>

                  <div className="border border-[#E6E1DA] rounded-xl overflow-hidden max-h-[380px] overflow-y-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-[#181114] text-white text-[11px] uppercase sticky top-0">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Recipient</th>
                          <th className="py-2.5 px-3 font-semibold">Department / Cohort</th>
                          <th className="py-2.5 px-3 font-semibold">Email Status</th>
                          <th className="py-2.5 px-3 font-semibold">In-App</th>
                          <th className="py-2.5 px-3 font-semibold">Read Receipt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6E1DA] text-xs">
                        {activeCampaign.deliveries.map((del) => (
                          <tr key={`${del.recipient_role}-${del.recipient_id}`} className="hover:bg-[#FAF8F5]">
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-[#141413]">{del.recipient_name}</div>
                              <div className="text-[11px] font-mono text-[#635E56]">
                                {del.recipient_code} · {del.recipient_email}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-[#141413]">{del.department}</div>
                              <div className="text-[11px] text-[#635E56]">
                                {del.recipient_role === 'student'
                                  ? `${del.academic_year || '2026-2027'} · ${del.semester || ''}`
                                  : 'Faculty Member'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  del.email_status === 'Delivered'
                                    ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                <Mail className="w-3 h-3" />
                                {del.email_status}
                              </span>
                              {del.smtp_message_id && (
                                <div className="text-[10px] font-mono text-[#635E56] mt-0.5 truncate max-w-[140px]">
                                  {del.smtp_message_id}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                <Bell className="w-3 h-3" />
                                {del.in_app_status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              {del.read_status === 'Acknowledged' ? (
                                <div>
                                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Acknowledged
                                  </span>
                                  {del.acknowledged_at && (
                                    <div className="text-[10px] font-mono text-[#635E56]">
                                      {del.acknowledged_at}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                  <Clock className="w-3.5 h-3.5" />
                                  Unread
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-[#635E56] text-sm">
                Select a dispatched campaign to view recipient delivery logs and read receipts.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: REUSABLE TEMPLATES */}
      {activeTab === 'templates' && canSendTargetedNotifications && (
        <div className="bg-white border border-[#E6E1DA] rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#141413]">
                Reusable Institutional Notification Templates
              </h2>
              <p className="text-xs text-[#635E56]">
                Pre-approved templates for Examinations, Fee Clearance, DU Ordinance VIII Attendance Shortage (&lt;75%), and Faculty Gradebooks.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {notificationTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="border border-[#E6E1DA] rounded-xl p-4 bg-[#FAF8F5] flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold text-[#9E1B34]">{tpl.code}</span>
                    <span className="px-2 py-0.5 rounded bg-white border border-[#E6E1DA] text-[11px] font-semibold text-[#141413]">
                      {tpl.category} · {tpl.target_audience.toUpperCase()}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#141413]">{tpl.name}</h3>
                  <div className="text-xs font-semibold text-[#141413] bg-white border border-[#E6E1DA] rounded p-2">
                    Subject: {tpl.subject_template}
                  </div>
                  <p className="text-xs text-[#635E56] leading-relaxed">{tpl.body_template}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#E6E1DA]">
                  <span className="text-[11px] text-[#635E56]">
                    Default Priority: <strong className="uppercase">{tpl.default_priority}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#9E1B34] text-white hover:bg-[#82152A]"
                  >
                    Use Template in Composer
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Save Template Modal */}
      {isNewTemplateOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E1DA] rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#141413]">Save as Reusable Template</h3>
              <button
                type="button"
                onClick={() => setIsNewTemplateOpen(false)}
                className="p-1 text-[#635E56] hover:text-[#141413]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#141413] mb-1">
                Template Name *
              </label>
              <input
                type="text"
                value={newTplName}
                onChange={(e) => setNewTplName(e.target.value)}
                placeholder="e.g., Fall 2026 Lab Practical Schedule Notice"
                className="w-full text-xs border border-[#E6E1DA] rounded-lg px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsNewTemplateOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E6E1DA] text-[#635E56]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCurrentAsTemplate}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#9E1B34] text-white"
              >
                Save Template
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
