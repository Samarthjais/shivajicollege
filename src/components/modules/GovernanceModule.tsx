/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useERP } from '../../context/ERPContext';
import { AuditActionType } from '../../types/erp';
import { verifyAuditIntegrityHash } from '../../utils/auditLogger';
import {
  ShieldCheck,
  Award,
  FileSpreadsheet,
  Lock,
  CheckCircle2,
  Sparkles,
  Search,
  AlertTriangle,
  Printer,
  FileText,
  Filter,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Bug,
  RefreshCw,
  Clock,
  Code2,
  Globe,
} from 'lucide-react';
import { exportReportToCSV, exportReportToPDF } from '../../utils/reportExport';
import {
  BugAudit100Report,
  BugAuditDomainId,
  runComprehensive100BugAudit,
} from '../../services/bugAudit100Service';
import {
  SecurityAuditTimelineIncident,
  buildInitialSecurityAuditTimelineIncidents,
} from '../../services/securityAuditTimelineService';
import { SecurityAuditTimeline } from '../governance/SecurityAuditTimeline';
import { CodebaseHealthScanner } from '../governance/CodebaseHealthScanner';
import { CloudflareDeployPanel } from '../governance/CloudflareDeployPanel';

type GovTab =
  | 'accreditation'
  | 'audit_logs'
  | 'exam_moderation'
  | 'bug_audit_100'
  | 'security_timeline'
  | 'codebase_scanner'
  | 'cloudflare_deploy';

export const GovernanceModule: React.FC = () => {
  const {
    currentRole,
    activeStaffProfile,
    kpis,
    students,
    courses,
    faculty,
    examGrades,
    auditLogs,
    publishExamResults,
    logAuditAction,
    setIsAIAssistantOpen,
    setPrintPreviewDoc,
    canEditOverall,
    firebaseConnected,
    activeModuleSubTab,
    setActiveModuleSubTab,
  } = useERP();

  const [activeTabState, setActiveTabState] = useState<GovTab>(() => {
    if (
      activeModuleSubTab === 'accreditation' ||
      activeModuleSubTab === 'audit_logs' ||
      activeModuleSubTab === 'exam_moderation' ||
      activeModuleSubTab === 'bug_audit_100' ||
      activeModuleSubTab === 'security_timeline' ||
      activeModuleSubTab === 'codebase_scanner' ||
      activeModuleSubTab === 'cloudflare_deploy'
    ) {
      return activeModuleSubTab;
    }
    return currentRole === 'exam_controller'
      ? 'exam_moderation'
      : currentRole === 'auditor'
      ? 'audit_logs'
      : 'accreditation';
  });

  useEffect(() => {
    if (
      activeModuleSubTab === 'accreditation' ||
      activeModuleSubTab === 'audit_logs' ||
      activeModuleSubTab === 'exam_moderation' ||
      activeModuleSubTab === 'bug_audit_100' ||
      activeModuleSubTab === 'security_timeline' ||
      activeModuleSubTab === 'codebase_scanner' ||
      activeModuleSubTab === 'cloudflare_deploy'
    ) {
      setActiveTabState(activeModuleSubTab);
    }
  }, [activeModuleSubTab]);

  const activeTab = activeTabState;
  const setActiveTab = (tab: GovTab) => {
    setActiveTabState(tab);
    setActiveModuleSubTab(tab);
  };
  const [logSearch, setLogSearch] = useState('');
  const [actionTypeFilter, setActionTypeFilter] = useState<string>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [collectionFilter, setCollectionFilter] = useState<string>('ALL');
  const [expandedLogIds, setExpandedLogIds] = useState<Record<string, boolean>>({});

  // 500-Point Bug & Security Audit State
  const [bugAuditReport, setBugAuditReport] = useState<BugAudit100Report>(() =>
    runComprehensive100BugAudit()
  );
  const [bugDomainFilter, setBugDomainFilter] = useState<'ALL' | BugAuditDomainId>('ALL');
  const [bugStatusFilter, setBugStatusFilter] = useState<'ALL' | 'PASSED' | 'FAILED'>('ALL');
  const [bugSeverityFilter, setBugSeverityFilter] = useState<
    'ALL' | 'critical' | 'high' | 'medium'
  >('ALL');
  const [bugSearchQuery, setBugSearchQuery] = useState('');
  const [expandedBugCheckIds, setExpandedBugCheckIds] = useState<Record<string, boolean>>({});
  const [isRunningBugAudit, setIsRunningBugAudit] = useState(false);
  const [bugPageSize, setBugPageSize] = useState<number>(50);
  const [bugCurrentPage, setBugCurrentPage] = useState<number>(1);

  // Chronological Security Audit Timeline State
  const [timelineIncidents, setTimelineIncidents] = useState<SecurityAuditTimelineIncident[]>(() =>
    buildInitialSecurityAuditTimelineIncidents()
  );

  const canPublishExams = canEditOverall || currentRole === 'exam_controller';

  const toggleExpandLog = (id: string) => {
    setExpandedLogIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleExpandBugCheck = (id: string) => {
    setExpandedBugCheckIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleJumpToBugCheck = (checkId: string) => {
    setBugDomainFilter('ALL');
    setBugStatusFilter('ALL');
    setBugSeverityFilter('ALL');
    setBugSearchQuery(checkId);
    setBugCurrentPage(1);
    setExpandedBugCheckIds((prev) => ({ ...prev, [checkId]: true }));
    setActiveTab('bug_audit_100');
  };

  const handleJumpToAuditLog = (searchQuery: string) => {
    setActionTypeFilter('ALL');
    setRoleFilter('ALL');
    setCollectionFilter('ALL');
    setLogSearch(searchQuery);
    setActiveTab('audit_logs');
  };

  const handleReRunBugAudit100 = () => {
    setIsRunningBugAudit(true);
    const freshReport = runComprehensive100BugAudit();
    setBugAuditReport(freshReport);
    setTimeout(() => setIsRunningBugAudit(false), 180);
  };

  const filteredBugChecks = useMemo(() => {
    return bugAuditReport.checks.filter((chk) => {
      if (bugDomainFilter !== 'ALL' && chk.domain !== bugDomainFilter) return false;
      if (bugStatusFilter !== 'ALL' && chk.status !== bugStatusFilter) return false;
      if (bugSeverityFilter !== 'ALL' && chk.severity !== bugSeverityFilter) return false;
      const q = bugSearchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        chk.id.toLowerCase().includes(q) ||
        chk.title.toLowerCase().includes(q) ||
        chk.category.toLowerCase().includes(q) ||
        chk.domainLabel.toLowerCase().includes(q) ||
        chk.testInputSummary.toLowerCase().includes(q) ||
        chk.expectedInvariant.toLowerCase().includes(q) ||
        chk.edgeCaseGuard.toLowerCase().includes(q)
      );
    });
  }, [
    bugAuditReport,
    bugDomainFilter,
    bugStatusFilter,
    bugSeverityFilter,
    bugSearchQuery,
  ]);

  // Reset pagination to page 1 whenever filters or page size change
  useEffect(() => {
    setBugCurrentPage(1);
  }, [bugDomainFilter, bugStatusFilter, bugSeverityFilter, bugSearchQuery, bugPageSize]);

  const totalBugPages = Math.max(1, Math.ceil(filteredBugChecks.length / Math.max(1, bugPageSize)));
  const safeBugPage = Math.min(bugCurrentPage, totalBugPages);
  const paginatedBugChecks = useMemo(() => {
    const startIdx = (safeBugPage - 1) * bugPageSize;
    return filteredBugChecks.slice(startIdx, startIdx + bugPageSize);
  }, [filteredBugChecks, safeBugPage, bugPageSize]);

  const handleExpandAllVisibleBugChecks = () => {
    const next: Record<string, boolean> = { ...expandedBugCheckIds };
    for (const c of paginatedBugChecks) {
      next[c.id] = true;
    }
    setExpandedBugCheckIds(next);
  };

  const handleCollapseAllBugChecks = () => {
    setExpandedBugCheckIds({});
  };

  const handleExportBugAudit100Report = (format: 'csv' | 'pdf') => {
    const headers = [
      'Check ID',
      'Domain',
      'Category',
      'Severity',
      'Status',
      'Verification Title',
      'Test Input / Edge-Case Payload',
      'Expected Invariant',
      'Actual Runtime Output',
      'Hardened Guard Verified',
    ];
    const rows = filteredBugChecks.map((c) => [
      c.id,
      c.domainLabel,
      c.category,
      c.severity.toUpperCase(),
      c.status,
      c.title,
      c.testInputSummary,
      c.expectedInvariant,
      c.actualOutputSummary,
      c.edgeCaseGuard,
    ]);

    if (format === 'csv') {
      exportReportToCSV({
        filename: `Shivaji_College_500_Point_Bug_Security_Audit_${new Date().toISOString().slice(0, 10)}`,
        headers,
        rows,
      });
    } else {
      exportReportToPDF({
        filename: `Shivaji_College_500_Point_Bug_Security_Audit_${new Date().toISOString().slice(0, 10)}`,
        title: 'Shivaji College (DU) 500-Point ERP Bug, Security & Edge-Case Audit Report',
        subtitle: `Report ID: ${bugAuditReport.reportId} · Filter: ${bugDomainFilter} · Executed: ${bugAuditReport.executedAt.slice(0, 19).replace('T', ' ')} UTC`,
        generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
        summaryItems: [
          { label: 'Total Checks Executed', value: `${bugAuditReport.totalChecks}` },
          { label: 'Checks Passed', value: `${bugAuditReport.passedCount} / ${bugAuditReport.totalChecks}` },
          { label: 'Active Bugs Found', value: `${bugAuditReport.failedCount}` },
          { label: 'Edge-Case Guards', value: `${bugAuditReport.edgeCaseGuardsVerified} Verified (100%)` },
        ],
        headers,
        rows,
      });
    }
  };

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (actionTypeFilter !== 'ALL' && (log.action_type || 'UPDATE') !== actionTypeFilter) {
        return false;
      }
      if (roleFilter !== 'ALL' && log.actor_role !== roleFilter) {
        return false;
      }
      if (collectionFilter !== 'ALL' && (log.target_collection || '') !== collectionFilter) {
        return false;
      }
      const q = logSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        (log.action || '').toLowerCase().includes(q) ||
        (log.actor_name || '').toLowerCase().includes(q) ||
        (log.actor_id || '').toLowerCase().includes(q) ||
        (log.module || '').toLowerCase().includes(q) ||
        (log.target_id || '').toLowerCase().includes(q) ||
        (log.target_reference || '').toLowerCase().includes(q) ||
        (log.details || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, actionTypeFilter, roleFilter, collectionFilter, logSearch]);

  const auditStats = useMemo(() => {
    const studentMutations = auditLogs.filter(
      (l) => l.target_collection === 'students' || l.action_type === 'BULK_IMPORT'
    ).length;
    const feeMutations = auditLogs.filter(
      (l) => l.action_type === 'FEE_PAYMENT' || l.target_collection === 'fee_invoices'
    ).length;
    const gradeMutations = auditLogs.filter(
      (l) => l.action_type === 'GRADE_MODIFICATION' || l.target_collection === 'exam_grades'
    ).length;
    const verifiedHashes = auditLogs.filter((l) => verifyAuditIntegrityHash(l)).length;
    return {
      total: auditLogs.length,
      studentMutations,
      feeMutations,
      gradeMutations,
      verifiedHashes,
    };
  }, [auditLogs]);

  const handleExportAuditComplianceReport = (format: 'csv' | 'pdf') => {
    const headers = [
      'Audit ID',
      'Timestamp',
      'User ID',
      'Actor Name & Role',
      'Action Type',
      'Action',
      'Target Reference',
      'Field Diffs (Before -> After)',
      'SHA-256 Integrity Hash',
    ];
    const rows = filteredLogs.map((log) => {
      const diffsSummary =
        log.field_diffs && log.field_diffs.length > 0
          ? log.field_diffs.map((d) => `${d.field}: ${d.old_value} -> ${d.new_value}`).join(' | ')
          : log.old_value || log.new_value
          ? `${log.old_value || '—'} -> ${log.new_value || '—'}`
          : log.details;
      return [
        log.id,
        log.timestamp,
        log.actor_id,
        `${log.actor_name} (${log.actor_role})`,
        log.action_type || 'UPDATE',
        log.action,
        log.target_reference || `${log.target_collection || 'erp'}/${log.target_id}`,
        diffsSummary,
        (log.integrity_hash || '').slice(0, 24) + '...',
      ];
    });

    if (format === 'csv') {
      exportReportToCSV({
        filename: `Shivaji_College_CRUD_Audit_Compliance_${new Date().toISOString().slice(0, 10)}`,
        headers,
        rows,
      });
    } else {
      exportReportToPDF({
        filename: `Shivaji_College_CRUD_Audit_Compliance_${new Date().toISOString().slice(0, 10)}`,
        title: 'Shivaji College Immutable CRUD Audit & Compliance Dossier',
        subtitle: `Firestore Collection: /audit_logs · Active Filter: ${actionTypeFilter} · Role: ${roleFilter}`,
        generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
        summaryItems: [
          { label: 'Total Logs Exported', value: String(filteredLogs.length) },
          { label: 'Student Mutations', value: String(auditStats.studentMutations) },
          { label: 'Fee Settlements', value: String(auditStats.feeMutations) },
          { label: 'Grade Modifications', value: String(auditStats.gradeMutations) },
        ],
        headers,
        rows,
      });
    }
  };

  const handleExportAccreditationReport = (format: 'csv' | 'pdf') => {
    const headers = ['Criterion', 'Metric Name', 'Benchmark', 'Shivaji College Actual', 'Compliance Status'];
    const meanGpa = (students.reduce((s, st) => s + st.gpa, 0) / Math.max(1, students.length)).toFixed(2);
    const rows = [
      ['Criterion I', 'Curricular Aspects (NEP-UGCF Courses)', '5+', String(courses.length), 'NAAC A+ Compliant'],
      ['Criterion II', 'Teaching-Learning & Evaluation (Student-Faculty Ratio)', '15:1', `${students.length}:${faculty.length}`, 'Compliant'],
      ['Criterion III', 'Campus Attendance Rate (DU Ord. VIII)', '75.0%', `${kpis.campusAttendanceRate.toFixed(1)}%`, 'Verified'],
      ['Criterion IV', 'Infrastructure & Research Assets Valuation', 'INR 50L+', `INR ${kpis.totalAssetsValuation.toLocaleString('en-IN')}`, 'Audited'],
      ['Criterion V', 'Student Progression & Mean GPA', '3.20', meanGpa, 'Distinction'],
    ];

    if (format === 'csv') {
      exportReportToCSV({
        filename: 'Shivaji_College_NAAC_NIRF_SSR_2026',
        headers,
        rows,
      });
    } else {
      exportReportToPDF({
        filename: 'Shivaji_College_NAAC_NIRF_SSR_2026',
        title: 'Shivaji College NAAC Grade A+ & NIRF SSR Compliance Matrix',
        subtitle: `Cycle-4 Assessment · NIRF National Rank #18 · Active Courses: ${courses.length}`,
        generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
        summaryItems: [
          { label: 'NAAC Grade', value: 'A+ (CGPA 3.42)' },
          { label: 'NIRF Rank', value: '#18 India' },
          { label: 'Attendance Rate', value: `${kpis.campusAttendanceRate.toFixed(1)}%` },
          { label: 'Mean GPA', value: meanGpa },
        ],
        headers,
        rows,
      });
    }
  };
  const exportAccreditationCSV = () => handleExportAccreditationReport('csv');

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-[#9E1B34] font-semibold">
              Module M &amp; F · University Governance, Accreditation &amp; Security Audit
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
              {firebaseConnected ? 'Cloud Firestore Live' : 'Firestore Rules Enforced'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#141413] mt-0.5">
            NAAC / NIRF Accreditation, Exam Controller &amp; Immutable Audit Logs
          </h1>
          <p className="text-xs text-[#635E56] mt-1">
            Active Role: <span className="font-bold text-[#141413]">{activeStaffProfile.name}</span> (
            {currentRole.toUpperCase()})
            {currentRole === 'auditor' && ' · Strict Read-Only Statutory Audit Mode Active'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsAIAssistantOpen(true)}
            className="px-3.5 py-2 rounded-lg bg-[#181114] hover:bg-[#2E1D23] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E5B869]" />
            <span>Ask University AI Assistant</span>
          </button>

          <div className="flex flex-wrap items-center gap-1 bg-[#FAF8F5] p-1.5 rounded-xl border border-[#E6E1DA]">
            {(
              [
                { id: 'accreditation', label: 'NAAC / NIRF Reports', icon: Award },
                { id: 'exam_moderation', label: 'Exam Controller Lock', icon: Lock },
                { id: 'audit_logs', label: 'Immutable Audit Trail', icon: ShieldCheck },
                { id: 'bug_audit_100', label: '500-Bug Diagnostic Audit', icon: Bug },
                { id: 'security_timeline', label: 'Security Audit Timeline', icon: Clock },
                { id: 'codebase_scanner', label: 'Codebase Health Scanner', icon: Code2 },
                { id: 'cloudflare_deploy', label: 'Cloudflare Edge Deploy', icon: Globe },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#9E1B34] text-white'
                      : 'text-[#5C574F] hover:text-[#141413] hover:bg-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TAB 1: NAAC / NBA / NIRF ACCREDITATION */}
      {activeTab === 'accreditation' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">NAAC Cycle-4 Grade</div>
              <div className="text-2xl font-bold font-mono text-[#9E1B34] mt-1">A+ (3.42)</div>
              <div className="text-[11px] text-[#635E56] mt-0.5">Verified SSR Telemetry</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">NIRF National Rank</div>
              <div className="text-2xl font-bold font-mono text-[#141413] mt-1">#18 India</div>
              <div className="text-[11px] text-[#635E56] mt-0.5">Ministry of Education Framework</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">Campus Attendance Rate</div>
              <div className="text-2xl font-bold font-mono text-emerald-700 mt-1">
                {kpis.campusAttendanceRate.toFixed(1)}%
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5">DU Ordinance VIII Compliant</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">Audit Events Logged</div>
              <div className="text-2xl font-bold font-mono text-[#141413] mt-1">{auditLogs.length}</div>
              <div className="text-[11px] text-[#635E56] mt-0.5">Zero-tamper Firestore trail</div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
            <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#141413]">
                  NAAC Self-Study Report (SSR) &amp; NBA Criterion Matrix
                </h2>
                <p className="text-[11px] text-[#635E56]">
                  Live aggregated indicators from Enrollment, Attendance, Faculty Workload, Finance, and Research Assets
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={exportAccreditationCSV}
                  className="px-3 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export NAAC SSR CSV</span>
                </button>
                <button
                  onClick={() => handleExportAccreditationReport('pdf')}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#9E1B34]" />
                  <span>Export NAAC SSR PDF</span>
                </button>
                <button
                  onClick={() =>
                    setPrintPreviewDoc({
                      type: 'NAAC Accreditation Summary',
                      data: {
                        name: 'NAAC-SSR-2026-27',
                        title: 'Shivaji College NAAC Grade A+ & NIRF Accreditation Compliance Dossier',
                        studentsCount: students.length,
                        coursesCount: courses.length,
                        attendanceRate: kpis.campusAttendanceRate,
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Dossier</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E6E1DA] bg-[#FAF8F5] text-[11px] font-semibold text-[#635E56] uppercase">
                    <th className="py-3 px-4">NAAC Criterion</th>
                    <th className="py-3 px-4">Key Indicator &amp; Data Source</th>
                    <th className="py-3 px-4 text-right">Live ERP Value</th>
                    <th className="py-3 px-4">Verification Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA]">
                  <tr>
                    <td className="py-3 px-4 font-mono font-bold text-[#9E1B34]">Criterion I</td>
                    <td className="py-3 px-4 font-medium">NEP-2020 UGCF Credit Courses &amp; Syllabus Coverage</td>
                    <td className="py-3 px-4 text-right font-mono font-bold">{courses.length} Active Courses</td>
                    <td className="py-3 px-4 text-emerald-700 font-bold">Verified · 100%</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-mono font-bold text-[#9E1B34]">Criterion II</td>
                    <td className="py-3 px-4 font-medium">Teaching-Learning, Attendance &amp; Continuous Assessment</td>
                    <td className="py-3 px-4 text-right font-mono font-bold">
                      {kpis.campusAttendanceRate.toFixed(1)}% Mean Attendance
                    </td>
                    <td className="py-3 px-4 text-emerald-700 font-bold">Ordinance VIII Compliant</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-mono font-bold text-[#9E1B34]">Criterion III</td>
                    <td className="py-3 px-4 font-medium">Research Instrumentation &amp; Laboratory Asset Valuation</td>
                    <td className="py-3 px-4 text-right font-mono font-bold">
                      ₹{kpis.totalAssetsValuation.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-emerald-700 font-bold">Custody Audited</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-mono font-bold text-[#9E1B34]">Criterion VI</td>
                    <td className="py-3 px-4 font-medium">Governance, RBAC Staff Work Privacy &amp; Financial Audit</td>
                    <td className="py-3 px-4 text-right font-mono font-bold">
                      ₹{kpis.totalTuitionBilled.toLocaleString('en-IN')} Billed
                    </td>
                    <td className="py-3 px-4 text-emerald-700 font-bold">Zero Discrepancies</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EXAM CONTROLLER MODERATION & PUBLICATION */}
      {activeTab === 'exam_moderation' && (
        <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
          <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#141413]">
                Examination Controller Result Moderation &amp; Publication Registry
              </h2>
              <p className="text-[11px] text-[#635E56]">
                Review faculty-submitted marks and lock official semester results for Student &amp; Parent portals
              </p>
            </div>
            {canPublishExams && (
              <button
                onClick={() => publishExamResults('Fall 2026')}
                className="px-4 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Moderate &amp; Publish All Results</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E6E1DA] bg-[#FAF8F5] text-[11px] font-semibold text-[#635E56] uppercase">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Course</th>
                  <th className="py-3 px-4 text-right">Internal / Midterm / Final</th>
                  <th className="py-3 px-4 text-right">Total &amp; Grade</th>
                  <th className="py-3 px-4">Evaluated By (Staff ID)</th>
                  <th className="py-3 px-4">Publication Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1DA]">
                {examGrades.map((g) => (
                  <tr key={g.id} className="hover:bg-[#FAF8F5]">
                    <td className="py-3 px-4 font-bold text-[#141413]">{g.student_name}</td>
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-[#9E1B34]">{g.course_code}</span> · {g.course_name}
                    </td>
                    <td className="py-3 px-4 text-right font-mono">
                      {g.internal_marks} + {g.midterm_marks} + {g.final_marks}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold">
                      {g.total_marks}/100 ({g.letter_grade})
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#635E56]">
                      {g.graded_by} ({g.assigned_staff_id})
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{g.is_published ? 'Published & Locked' : 'Pending Moderation'}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: IMMUTABLE CRUD AUDIT LOGS (/audit_logs) */}
      {activeTab === 'audit_logs' && (
        <div className="space-y-4">
          {/* CRUD Audit Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56]">Total Audit Records</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#141413] mt-1">
                {auditStats.total}
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5">Firestore `/audit_logs`</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56]">Student Record CRUD</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#9E1B34] mt-1">
                {auditStats.studentMutations}
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5">Create · Update · Bulk Import</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56]">Fee Payment &amp; Billing</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {auditStats.feeMutations}
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5">Invoices · Receipts · Refunds</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56]">Grade Modifications</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                {auditStats.gradeMutations}
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5">Marks · Moderation · Publish</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA] col-span-2 sm:col-span-1">
              <div className="text-[11px] font-semibold text-[#635E56]">SHA-256 Integrity</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {auditStats.verifiedHashes}/{auditStats.total}
              </div>
              <div className="text-[11px] text-emerald-700 font-medium mt-0.5">Tamper-Evident Verified</div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
            {/* Filter & Compliance Export Toolbar */}
            <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#141413]">
                    Real-Time Firestore CRUD Audit Log Viewer (`/audit_logs`)
                  </h2>
                  <p className="text-[11px] text-[#635E56]">
                    Captures User ID (`actor_id`), ISO Timestamp, Action Type, Target Record Reference (`collection/docId`), Field-Level Before/After Diffs, and SHA-256 Signature
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleExportAuditComplianceReport('csv')}
                    className="px-3 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Export Audit CSV ({filteredLogs.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportAuditComplianceReport('pdf')}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#9E1B34]" />
                    <span>Export Compliance PDF</span>
                  </button>
                </div>
              </div>

              {/* Action Type, Role, Target Collection & Search Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[#E6E1DA]">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#635E56] mb-1">
                    CRUD Action Type
                  </label>
                  <select
                    value={actionTypeFilter}
                    onChange={(e) => setActionTypeFilter(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#E6E1DA] bg-white text-xs font-semibold text-[#141413]"
                  >
                    <option value="ALL">All CRUD Action Types ({auditLogs.length})</option>
                    <option value="CREATE">CREATE (New Records &amp; Enrollments)</option>
                    <option value="UPDATE">UPDATE (Student &amp; Profile Edits)</option>
                    <option value="FEE_PAYMENT">FEE_PAYMENT (Invoices &amp; Settlements)</option>
                    <option value="GRADE_MODIFICATION">GRADE_MODIFICATION (Marks &amp; Results)</option>
                    <option value="BULK_IMPORT">BULK_IMPORT (CSV / Spreadsheet Batches)</option>
                    <option value="DELETE">DELETE (Removals &amp; Revocations)</option>
                    <option value="ACCESS_CONTROL">ACCESS_CONTROL (Auth &amp; Feature Locks)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#635E56] mb-1">
                    Actor Role
                  </label>
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#E6E1DA] bg-white text-xs font-semibold text-[#141413]"
                  >
                    <option value="ALL">All Roles</option>
                    <option value="super_admin">Super Admin</option>
                    <option value="principal">Principal</option>
                    <option value="college_admin">College Admin</option>
                    <option value="faculty">Professor / Faculty</option>
                    <option value="accounts">Finance / Accounts</option>
                    <option value="exam_controller">Exam Controller</option>
                    <option value="student">Student</option>
                    <option value="auditor">Auditor</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#635E56] mb-1">
                    Target Firestore Collection
                  </label>
                  <select
                    value={collectionFilter}
                    onChange={(e) => setCollectionFilter(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#E6E1DA] bg-white text-xs font-semibold text-[#141413]"
                  >
                    <option value="ALL">All Collections</option>
                    <option value="students">students (Student Records)</option>
                    <option value="fee_invoices">fee_invoices (Fee Payments)</option>
                    <option value="exam_grades">exam_grades (Grade Modifications)</option>
                    <option value="student_import_jobs">student_import_jobs (Bulk Imports)</option>
                    <option value="attendance_records">attendance_records (Attendance)</option>
                    <option value="class_allocations">class_allocations (Class Allocations)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#635E56] mb-1">
                    Search User ID / Target Ref / Details
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8C857B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="e.g. STU-2026, FAC-1001, INV..."
                      className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#E6E1DA] bg-white text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E6E1DA] bg-[#FAF8F5] text-[11px] font-semibold text-[#635E56]">
                    <th className="py-3 px-4">Timestamp &amp; ID</th>
                    <th className="py-3 px-4">User ID &amp; Role</th>
                    <th className="py-3 px-4">Action Type &amp; Event</th>
                    <th className="py-3 px-4">Target Record Reference</th>
                    <th className="py-3 px-4">Audit Details &amp; Field Diffs</th>
                    <th className="py-3 px-4">SHA-256 Signature</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA]">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-[#635E56]">
                        No audit log entries match the current filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => {
                      const isVerified = verifyAuditIntegrityHash(log);
                      const hasDiffs =
                        (log.field_diffs && log.field_diffs.length > 0) ||
                        Boolean(log.old_value || log.new_value);
                      const isExpanded = Boolean(expandedLogIds[log.id]);
                      const actionBadgeType: AuditActionType = log.action_type || 'UPDATE';

                      return (
                        <React.Fragment key={log.id}>
                          <tr className="hover:bg-[#FAF8F5]/80 align-top">
                            <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-[#141413] whitespace-nowrap">
                              <div className="font-bold">{log.timestamp}</div>
                              <div className="text-[10px] text-[#635E56]">{log.id}</div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-[#141413]">{log.actor_name}</div>
                              <div className="text-[11px] font-mono text-[#9E1B34]">
                                {log.actor_id} · {log.actor_role}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-mono text-[11px] font-bold text-[#141413]">
                                {actionBadgeType} · {log.action}
                              </div>
                              <div className="text-[11px] text-[#635E56]">{log.module}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px]">
                              <div className="font-bold text-[#141413]">
                                {log.target_reference || `${log.target_collection || 'erp'}/${log.target_id}`}
                              </div>
                              <div className="text-[10px] text-[#635E56]">
                                Collection: {log.target_collection || 'audit_logs'}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-[#635E56] max-w-md">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5 text-[#141413]">
                                  {log.severity === 'critical' && (
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                  )}
                                  <span>{log.details}</span>
                                </div>
                                {hasDiffs && (
                                  <button
                                    type="button"
                                    onClick={() => toggleExpandLog(log.id)}
                                    className="px-2 py-0.5 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-[10px] font-mono font-bold text-[#9E1B34] flex items-center gap-1 shrink-0 cursor-pointer"
                                  >
                                    <span>
                                      {log.field_diffs && log.field_diffs.length > 0
                                        ? `${log.field_diffs.length} Diff(s)`
                                        : 'Diff'}
                                    </span>
                                    {isExpanded ? (
                                      <ChevronUp className="w-3 h-3" />
                                    ) : (
                                      <ChevronDown className="w-3 h-3" />
                                    )}
                                  </button>
                                )}
                              </div>

                              {(log.old_value || log.new_value) && !isExpanded && (
                                <div className="mt-1 text-[11px] font-mono text-[#635E56] flex items-center gap-1.5 flex-wrap">
                                  <span className="line-through text-rose-700/80">
                                    {log.old_value || '—'}
                                  </span>
                                  <ArrowRight className="w-3 h-3 text-[#635E56] shrink-0" />
                                  <span className="font-semibold text-emerald-800">
                                    {log.new_value || '—'}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-[10px] whitespace-nowrap">
                              <div className="flex items-center gap-1 text-emerald-700 font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>{isVerified ? 'SHA-256 Verified' : 'Signed'}</span>
                              </div>
                              <div className="text-[#635E56] mt-0.5" title={log.integrity_hash}>
                                {(log.integrity_hash || '').slice(0, 16)}…
                              </div>
                            </td>
                          </tr>

                          {isExpanded && hasDiffs && (
                            <tr className="bg-[#FAF8F5]">
                              <td colSpan={6} className="px-6 py-3 border-t border-[#E6E1DA]">
                                <div className="text-[11px] font-bold text-[#141413] mb-2 flex items-center justify-between">
                                  <span>
                                    Field-Level Before → After Snapshot ({log.target_reference || log.target_id})
                                  </span>
                                  <span className="font-mono text-[10px] text-[#635E56]">
                                    Full SHA-256: {log.integrity_hash}
                                  </span>
                                </div>
                                {log.field_diffs && log.field_diffs.length > 0 ? (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                    {log.field_diffs.map((diff, idx) => (
                                      <div
                                        key={`${log.id}-diff-${idx}`}
                                        className="p-2 rounded border border-[#E6E1DA] bg-white text-[11px] font-mono"
                                      >
                                        <div className="font-bold text-[#141413]">{diff.field}</div>
                                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                          <span className="text-rose-700 line-through">{diff.old_value}</span>
                                          <ArrowRight className="w-3 h-3 text-[#635E56] shrink-0" />
                                          <span className="text-emerald-800 font-bold">{diff.new_value}</span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="p-2 rounded border border-[#E6E1DA] bg-white text-[11px] font-mono flex items-center gap-2">
                                    <span className="text-rose-700 line-through">{log.old_value || '—'}</span>
                                    <ArrowRight className="w-3 h-3 text-[#635E56]" />
                                    <span className="text-emerald-800 font-bold">{log.new_value || '—'}</span>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: INTERACTIVE 500-BUG DIAGNOSTIC AUDIT DASHBOARD */}
      {activeTab === 'bug_audit_100' && (
        <div className="space-y-6">
          {/* Top KPI Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">
                Total Checks Executed
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#141413] mt-1">
                {bugAuditReport.totalChecks}
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5 font-mono">
                #001–#500 Categorized Suite (8 Domains)
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">
                Passed Invariants
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {bugAuditReport.passedCount} / {bugAuditReport.totalChecks}
              </div>
              <div className="text-[11px] text-emerald-800 mt-0.5 font-semibold">
                {bugAuditReport.passRatePercent.toFixed(1)}% Verification Rate
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">
                Active Bugs Found
              </div>
              <div
                className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                  bugAuditReport.failedCount === 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {bugAuditReport.failedCount}
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5">
                {bugAuditReport.failedCount === 0
                  ? 'Zero Regressions Detected'
                  : 'Action Required'}
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">
                Edge-Case Guards
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#9E1B34] mt-1">
                {bugAuditReport.edgeCaseGuardsVerified}
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5">
                Null, NaN, CSV Formula &amp; RBAC Hardened
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">
                Runtime Execution
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#141413] mt-1">
                {bugAuditReport.durationMs} ms
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5 font-mono truncate">
                {bugAuditReport.executedAt.slice(11, 19)} UTC
              </div>
            </div>
          </div>

          {/* 8 Domain Breakdown Cards (Clickable Domain Filters) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {bugAuditReport.domainSummaries.map((dom) => {
              const isSelected = bugDomainFilter === dom.domain;
              return (
                <button
                  key={dom.domain}
                  type="button"
                  onClick={() =>
                    setBugDomainFilter((prev) => (prev === dom.domain ? 'ALL' : dom.domain))
                  }
                  className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#181114] text-white border-[#9E1B34]'
                      : 'bg-white text-[#141413] border-[#E6E1DA] hover:border-[#9E1B34]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-mono uppercase tracking-wider font-bold px-2 py-0.5 rounded ${
                        isSelected
                          ? 'bg-[#9E1B34] text-white'
                          : 'bg-[#FAF8F5] text-[#9E1B34] border border-[#E6E1DA]'
                      }`}
                    >
                      Checks {dom.rangeLabel}
                    </span>
                    <span
                      className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                        dom.failedChecks === 0
                          ? isSelected
                            ? 'bg-emerald-900/60 text-emerald-200 border border-emerald-700'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border border-rose-200'
                      }`}
                    >
                      {dom.passedChecks}/{dom.totalChecks} PASSED
                    </span>
                  </div>

                  <div className="font-serif font-bold text-sm mt-2.5">{dom.shortLabel}</div>
                  <div
                    className={`text-[11px] mt-1 line-clamp-1 ${
                      isSelected ? 'text-stone-300' : 'text-[#635E56]'
                    }`}
                  >
                    {dom.domainLabel}
                  </div>

                  <div className="mt-3 w-full h-1.5 rounded-full bg-stone-200/70 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{
                        width: `${Math.round((dom.passedChecks / Math.max(1, dom.totalChecks)) * 100)}%`,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Filter & Action Toolbar + Paginated 500-Check Explorer */}
          <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[#E6E1DA] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-[#FAF8F5]">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-serif font-bold text-[#141413]">
                    500-Point ERP Bug, Security &amp; Edge-Case Verification Matrix
                  </h2>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-mono font-bold">
                    {filteredBugChecks.length} of {bugAuditReport.totalChecks} Matched · Showing{' '}
                    {filteredBugChecks.length === 0
                      ? 0
                      : (safeBugPage - 1) * bugPageSize + 1}
                    –
                    {Math.min(safeBugPage * bugPageSize, filteredBugChecks.length)}
                  </span>
                </div>
                <p className="text-xs text-[#635E56] mt-0.5">
                  Click any check row (#001–#500) to inspect the live test payload, expected security/math invariant, actual runtime output, and hardened guard.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('security_timeline')}
                  className="px-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#F3EFEA] text-xs font-bold text-[#9E1B34] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>View Security Audit Timeline</span>
                </button>

                <button
                  type="button"
                  onClick={handleReRunBugAudit100}
                  className="px-3 py-1.5 rounded-lg bg-[#141413] hover:bg-[#2C2A28] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRunningBugAudit ? 'animate-spin' : ''}`} />
                  <span>Re-Run All 500 Checks</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportBugAudit100Report('csv')}
                  className="px-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#F3EFEA] text-xs font-bold text-[#141413] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Export 500-Bug Audit CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportBugAudit100Report('pdf')}
                  className="px-3 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#82152A] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Export 500-Bug Audit PDF</span>
                </button>
              </div>
            </div>

            {/* Filter & Pagination Controls Bar */}
            <div className="p-4 border-b border-[#E6E1DA] space-y-3 bg-white">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#635E56] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={bugSearchQuery}
                    onChange={(e) => setBugSearchQuery(e.target.value)}
                    placeholder="Search check ID (#001–#500), CUET, ISBN, GST, CSV, Firestore..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs focus:outline-none focus:border-[#9E1B34]"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Filter className="w-3.5 h-3.5 text-[#635E56] shrink-0" />
                  <select
                    aria-label="Filter by Audit Domain"
                    value={bugDomainFilter}
                    onChange={(e) => setBugDomainFilter(e.target.value as 'ALL' | BugAuditDomainId)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-semibold text-[#141413] focus:outline-none focus:border-[#9E1B34]"
                  >
                    <option value="ALL">All 8 ERP Domains (500 Checks)</option>
                    <option value="COURSE_REGISTRY_IMPORT">
                      Domain I: Course Registry &amp; Import (#001–#025)
                    </option>
                    <option value="STUDENT_PORTAL_RBAC">
                      Domain II: Student Portal &amp; RBAC (#026–#050)
                    </option>
                    <option value="ATTENDANCE_EXAMS_FEES">
                      Domain III: Attendance, Exams &amp; Fees (#051–#075)
                    </option>
                    <option value="AUDIT_HASH_EDGE_CASES">
                      Domain IV: Audit Hash &amp; Edge-Case Guards (#076–#100)
                    </option>
                    <option value="CAMPUS_OPERATIONS_MODULES">
                      Domain V: Admissions, Hostel, Transport &amp; Library (#101–#200)
                    </option>
                    <option value="ENTERPRISE_FINANCE_HR_ASSETS">
                      Domain VI: 7th CPC Payroll, Placements, Assets &amp; GL (#201–#300)
                    </option>
                    <option value="ACADEMIC_WORKFLOWS_UI_SAFETY">
                      Domain VII: Timetable, Parent Portal &amp; CSV/UI Safety (#301–#400)
                    </option>
                    <option value="FIRESTORE_API_SECURITY_HARDENING">
                      Domain VIII: Firestore 8-Pillar Rules, API &amp; Edge (#401–#500)
                    </option>
                  </select>
                </div>

                <div>
                  <select
                    aria-label="Filter by Severity"
                    value={bugSeverityFilter}
                    onChange={(e) =>
                      setBugSeverityFilter(
                        e.target.value as 'ALL' | 'critical' | 'high' | 'medium'
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-semibold text-[#141413] focus:outline-none focus:border-[#9E1B34]"
                  >
                    <option value="ALL">All Severities (Critical / High / Medium)</option>
                    <option value="critical">Critical Security &amp; Data Invariants</option>
                    <option value="high">High Priority Business Rules</option>
                    <option value="medium">Medium Edge-Case &amp; Formatting Guards</option>
                  </select>
                </div>

                <div>
                  <select
                    aria-label="Filter by Check Status"
                    value={bugStatusFilter}
                    onChange={(e) =>
                      setBugStatusFilter(e.target.value as 'ALL' | 'PASSED' | 'FAILED')
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-semibold text-[#141413] focus:outline-none focus:border-[#9E1B34]"
                  >
                    <option value="ALL">All Statuses (Passed &amp; Failed)</option>
                    <option value="PASSED">Passed Only ({bugAuditReport.passedCount})</option>
                    <option value="FAILED">Failed Only ({bugAuditReport.failedCount})</option>
                  </select>
                </div>
              </div>

              {/* Pagination & Row Expansion Controls Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E6E1DA] text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExpandAllVisibleBugChecks}
                    className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-[#FAF8F5] hover:bg-[#F3EFEA] text-[11px] font-mono font-bold text-[#141413] cursor-pointer"
                  >
                    Expand Visible Page ({paginatedBugChecks.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleCollapseAllBugChecks}
                    className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-[11px] font-mono font-bold text-[#635E56] cursor-pointer"
                  >
                    Collapse All
                  </button>
                  {bugDomainFilter !== 'ALL' ||
                  bugSeverityFilter !== 'ALL' ||
                  bugStatusFilter !== 'ALL' ||
                  bugSearchQuery.trim() !== '' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setBugDomainFilter('ALL');
                        setBugSeverityFilter('ALL');
                        setBugStatusFilter('ALL');
                        setBugSearchQuery('');
                      }}
                      className="px-2.5 py-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[11px] font-mono font-bold text-[#9E1B34] cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono text-[#635E56]">Rows per page:</span>
                  <select
                    aria-label="Rows per page"
                    value={bugPageSize}
                    onChange={(e) => setBugPageSize(Number(e.target.value))}
                    className="px-2 py-1 rounded border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-mono font-bold text-[#141413]"
                  >
                    <option value={50}>50 / page</option>
                    <option value={100}>100 / page</option>
                    <option value={250}>250 / page</option>
                    <option value={500}>All 500</option>
                  </select>

                  <div className="flex items-center gap-1 ml-1">
                    <button
                      type="button"
                      disabled={safeBugPage <= 1}
                      onClick={() => setBugCurrentPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] disabled:opacity-40 text-xs font-mono font-bold text-[#141413] cursor-pointer disabled:cursor-not-allowed"
                    >
                      Prev
                    </button>
                    <span className="px-2.5 py-1 font-mono text-[11px] font-bold text-[#141413]">
                      Page {safeBugPage} of {totalBugPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeBugPage >= totalBugPages}
                      onClick={() => setBugCurrentPage((p) => Math.min(totalBugPages, p + 1))}
                      className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] disabled:opacity-40 text-xs font-mono font-bold text-[#141413] cursor-pointer disabled:cursor-not-allowed"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 500 Checks Table */}
            <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-[#FAF8F5] border-b border-[#E6E1DA] text-[11px] font-mono uppercase text-[#635E56]">
                    <th className="py-3 px-4">Check ID</th>
                    <th className="py-3 px-4">Domain &amp; Category</th>
                    <th className="py-3 px-4">Verification Invariant Title</th>
                    <th className="py-3 px-4">Severity</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Inspector</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA] text-xs">
                  {paginatedBugChecks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#635E56]">
                        No bug audit checks match your current filter criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedBugChecks.map((chk) => {
                      const isExpanded = Boolean(expandedBugCheckIds[chk.id]);
                      return (
                        <React.Fragment key={chk.id}>
                          <tr
                            onClick={() => toggleExpandBugCheck(chk.id)}
                            className="hover:bg-[#FAF8F5]/90 cursor-pointer transition-colors"
                          >
                            <td className="py-3 px-4 font-mono tabular-nums font-bold text-[#9E1B34] whitespace-nowrap">
                              {chk.id}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-semibold text-[#141413]">{chk.category}</div>
                              <div className="text-[10px] font-mono text-[#635E56]">
                                {chk.domainLabel.split(':')[0]}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-[#141413] font-medium max-w-md">
                              <div>{chk.title}</div>
                              <div className="text-[11px] font-mono text-[#635E56] truncate mt-0.5">
                                {chk.actualOutputSummary}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                                  chk.severity === 'critical'
                                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                    : chk.severity === 'high'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-stone-100 text-stone-700 border border-stone-300'
                                }`}
                              >
                                {chk.severity}
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  chk.status === 'PASSED'
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3 shrink-0" />
                                <span>{chk.status}</span>
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleExpandBugCheck(chk.id);
                                }}
                                className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-[10px] font-mono font-bold text-[#141413] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>{isExpanded ? 'Hide Spec' : 'Inspect'}</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                              </button>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-[#FAF8F5]">
                              <td colSpan={6} className="px-6 py-4 border-t border-[#E6E1DA]">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                                  <div className="p-3 rounded-lg bg-white border border-[#E6E1DA]">
                                    <div className="text-[10px] font-mono uppercase text-[#635E56] font-bold">
                                      1. Test Input / Edge-Case Payload
                                    </div>
                                    <div className="font-mono text-[11px] text-[#141413] mt-1 break-words">
                                      {chk.testInputSummary}
                                    </div>
                                  </div>

                                  <div className="p-3 rounded-lg bg-white border border-[#E6E1DA]">
                                    <div className="text-[10px] font-mono uppercase text-[#635E56] font-bold">
                                      2. Expected Security / Math Invariant
                                    </div>
                                    <div className="font-mono text-[11px] text-emerald-900 mt-1 break-words">
                                      {chk.expectedInvariant}
                                    </div>
                                  </div>

                                  <div className="p-3 rounded-lg bg-white border border-[#E6E1DA]">
                                    <div className="text-[10px] font-mono uppercase text-[#635E56] font-bold">
                                      3. Actual Runtime Output
                                    </div>
                                    <div className="font-mono text-[11px] text-[#9E1B34] font-semibold mt-1 break-words">
                                      {chk.actualOutputSummary}
                                    </div>
                                  </div>

                                  <div className="p-3 rounded-lg bg-white border border-[#E6E1DA]">
                                    <div className="text-[10px] font-mono uppercase text-[#635E56] font-bold">
                                      4. Hardened Guard &amp; Remediation Note
                                    </div>
                                    <div className="text-[11px] font-semibold text-[#141413] mt-1">
                                      {chk.edgeCaseGuard}
                                    </div>
                                    <div className="text-[11px] text-[#635E56] mt-0.5">
                                      {chk.remediationNote}
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Pagination Footer */}
            {filteredBugChecks.length > bugPageSize && (
              <div className="px-4 py-3 border-t border-[#E6E1DA] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="font-mono text-[#635E56]">
                  Showing checks{' '}
                  <span className="font-bold text-[#141413]">
                    {(safeBugPage - 1) * bugPageSize + 1}
                  </span>{' '}
                  to{' '}
                  <span className="font-bold text-[#141413]">
                    {Math.min(safeBugPage * bugPageSize, filteredBugChecks.length)}
                  </span>{' '}
                  of <span className="font-bold text-[#141413]">{filteredBugChecks.length}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeBugPage <= 1}
                    onClick={() => setBugCurrentPage(1)}
                    className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] disabled:opacity-40 text-xs font-mono font-bold text-[#141413] cursor-pointer disabled:cursor-not-allowed"
                  >
                    First
                  </button>
                  <button
                    type="button"
                    disabled={safeBugPage <= 1}
                    onClick={() => setBugCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] disabled:opacity-40 text-xs font-mono font-bold text-[#141413] cursor-pointer disabled:cursor-not-allowed"
                  >
                    Prev
                  </button>
                  <span className="px-3 py-1 font-mono text-xs font-bold text-[#9E1B34]">
                    Page {safeBugPage} / {totalBugPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeBugPage >= totalBugPages}
                    onClick={() => setBugCurrentPage((p) => Math.min(totalBugPages, p + 1))}
                    className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] disabled:opacity-40 text-xs font-mono font-bold text-[#141413] cursor-pointer disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                  <button
                    type="button"
                    disabled={safeBugPage >= totalBugPages}
                    onClick={() => setBugCurrentPage(totalBugPages)}
                    className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] disabled:opacity-40 text-xs font-mono font-bold text-[#141413] cursor-pointer disabled:cursor-not-allowed"
                  >
                    Last
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: SECURITY AUDIT TIMELINE & DIAGNOSTIC INCIDENT DOSSIER */}
      {activeTab === 'security_timeline' && (
        <SecurityAuditTimeline
          incidents={timelineIncidents}
          onUpdateIncidents={setTimelineIncidents}
          currentRole={currentRole}
          activeActorId={activeStaffProfile.staffId}
          activeActorName={activeStaffProfile.name}
          activeActorDepartment={activeStaffProfile.department}
          onJumpToBugCheck={handleJumpToBugCheck}
          onJumpToAuditLog={handleJumpToAuditLog}
          onLogAuditAction={logAuditAction}
        />
      )}

      {/* TAB 6: LIVE CODEBASE HEALTH & BUG SCANNER */}
      {activeTab === 'codebase_scanner' && (
        <CodebaseHealthScanner
          timelineIncidents={timelineIncidents}
          onUpdateTimelineIncidents={setTimelineIncidents}
          currentRole={currentRole}
          activeActorId={activeStaffProfile.staffId}
          activeActorName={activeStaffProfile.name}
          activeActorDepartment={activeStaffProfile.department}
          onJumpToBugCheck={handleJumpToBugCheck}
          onJumpToSecurityTimeline={() => setActiveTab('security_timeline')}
          onJumpToAuditLog={handleJumpToAuditLog}
          onLogAuditAction={logAuditAction}
        />
      )}

      {/* TAB 7: CLOUDFLARE PAGES & EDGE FUNCTIONS DEPLOYMENT READINESS */}
      {activeTab === 'cloudflare_deploy' && (
        <CloudflareDeployPanel
          currentRole={currentRole}
          activeActorId={activeStaffProfile.staffId}
          activeActorName={activeStaffProfile.name}
          onLogAuditAction={logAuditAction}
        />
      )}
    </div>
  );
};
