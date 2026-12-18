/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { UserRole } from '../../types/erp';
import { BugAuditDomainId } from '../../services/bugAudit100Service';
import {
  SecurityAuditTimelineIncident,
  computeSecurityTimelineSummary,
  createSimulatedSecurityIncident,
  getRoleDisplayLabel,
  resolveOrUpdateSecurityIncident,
} from '../../services/securityAuditTimelineService';
import { exportReportToCSV, exportReportToPDF } from '../../utils/reportExport';
import {
  ShieldCheck,
  Clock,
  UserCheck,
  FileText,
  FileSpreadsheet,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  PlusCircle,
  Edit3,
  X,
  ArrowRight,
  Bug,
} from 'lucide-react';

interface SecurityAuditTimelineProps {
  incidents: SecurityAuditTimelineIncident[];
  onUpdateIncidents: React.Dispatch<React.SetStateAction<SecurityAuditTimelineIncident[]>>;
  currentRole: UserRole;
  activeActorId: string;
  activeActorName: string;
  activeActorDepartment?: string;
  onJumpToBugCheck: (checkId: string) => void;
  onJumpToAuditLog: (searchQuery: string) => void;
  onLogAuditAction: (
    action: string,
    module: string,
    targetId: string,
    details: string,
    severity?: 'info' | 'warning' | 'critical',
    extra?: { reason?: string; old_value?: string; new_value?: string }
  ) => void;
}

export const SecurityAuditTimeline: React.FC<SecurityAuditTimelineProps> = ({
  incidents,
  onUpdateIncidents,
  currentRole,
  activeActorId,
  activeActorName,
  activeActorDepartment = 'University Governance & Security Cell',
  onJumpToBugCheck,
  onJumpToAuditLog,
  onLogAuditAction,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<'ALL' | BugAuditDomainId>('ALL');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | 'critical' | 'high' | 'medium'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'RESOLVED_VERIFIED' | 'DETECTED_OPEN'>('ALL');
  const [resolverRoleFilter, setResolverRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [simulationDomain, setSimulationDomain] = useState<BugAuditDomainId>('STUDENT_PORTAL_RBAC');

  // Active Diagnostic Incident Report Dossier Modal State
  const [selectedDossierIncident, setSelectedDossierIncident] =
    useState<SecurityAuditTimelineIncident | null>(null);

  // Resolution / Actor Assignment Modal State
  const [editingIncident, setEditingIncident] =
    useState<SecurityAuditTimelineIncident | null>(null);
  const [formActorName, setFormActorName] = useState('');
  const [formActorId, setFormActorId] = useState('');
  const [formActorRole, setFormActorRole] = useState<UserRole>(currentRole);
  const [formActorDept, setFormActorDept] = useState('');
  const [formResolutionNote, setFormResolutionNote] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const summary = useMemo(() => computeSecurityTimelineSummary(incidents), [incidents]);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (domainFilter !== 'ALL' && inc.domain !== domainFilter) return false;
      if (severityFilter !== 'ALL' && inc.severity !== severityFilter) return false;
      if (statusFilter !== 'ALL' && inc.status !== statusFilter) return false;
      if (resolverRoleFilter !== 'ALL' && inc.resolvedBy.role !== resolverRoleFilter) return false;

      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        inc.incidentId.toLowerCase().includes(q) ||
        inc.checkId.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.category.toLowerCase().includes(q) ||
        inc.resolvedBy.name.toLowerCase().includes(q) ||
        inc.resolvedBy.id.toLowerCase().includes(q) ||
        inc.resolutionNote.toLowerCase().includes(q) ||
        inc.diagnosticReport.reportCode.toLowerCase().includes(q) ||
        inc.diagnosticReport.affectedModule.toLowerCase().includes(q) ||
        inc.diagnosticReport.rootCauseAnalysis.toLowerCase().includes(q)
      );
    });
  }, [incidents, domainFilter, severityFilter, statusFilter, resolverRoleFilter, searchQuery]);

  const handleSimulateIncident = () => {
    const simulated = createSimulatedSecurityIncident(incidents, simulationDomain);
    onUpdateIncidents((prev) => [simulated, ...prev]);
    onLogAuditAction(
      `SECURITY_INCIDENT_DETECTED: ${simulated.incidentId} (${simulated.checkId})`,
      'Security Audit Timeline',
      simulated.incidentId,
      `Simulated security/bug incident ${simulated.incidentId} injected for triage (${simulated.title}) [Report: ${simulated.diagnosticReport.reportCode}]`,
      simulated.severity === 'critical' ? 'critical' : 'warning',
      {
        old_value: 'status: NONE',
        new_value: 'status: DETECTED_OPEN',
      }
    );
    setFeedbackBanner(
      `Simulated incident ${simulated.incidentId} (${simulated.checkId}) added in DETECTED / OPEN state. Click "Resolve & Verify Fix" to test resolution.`
    );
  };

  const openResolutionModal = (inc: SecurityAuditTimelineIncident) => {
    setEditingIncident(inc);
    if (inc.status === 'DETECTED_OPEN') {
      setFormActorName(activeActorName || 'Samarth Jaiswal');
      setFormActorId(activeActorId || 'SUPER-ADMIN-01');
      setFormActorRole(currentRole);
      setFormActorDept(activeActorDepartment);
      setFormResolutionNote(
        `Applied hardened validation guard in ${inc.diagnosticReport.affectedFileOrService} and verified ${inc.checkId} passes with 0 regressions.`
      );
    } else {
      setFormActorName(inc.resolvedBy.name);
      setFormActorId(inc.resolvedBy.id);
      setFormActorRole(inc.resolvedBy.role);
      setFormActorDept(inc.resolvedBy.department);
      setFormResolutionNote(inc.resolutionNote);
    }
  };

  const handleConfirmResolution = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingIncident) return;

    const { updatedIncident } = resolveOrUpdateSecurityIncident({
      incident: editingIncident,
      actorId: formActorId.trim() || activeActorId || 'SUPER-ADMIN-01',
      actorName: formActorName.trim() || activeActorName || 'Samarth Jaiswal',
      actorRole: formActorRole,
      actorDepartment: formActorDept.trim() || activeActorDepartment,
      resolutionNote: formResolutionNote,
      markResolved: true,
    });

    onUpdateIncidents((prev) =>
      prev.map((item) =>
        item.incidentId === updatedIncident.incidentId ? updatedIncident : item
      )
    );

    onLogAuditAction(
      `SECURITY_INCIDENT_RESOLVED: ${updatedIncident.incidentId} (${updatedIncident.checkId})`,
      'Security Audit Timeline',
      updatedIncident.incidentId,
      `${updatedIncident.resolutionNote} [Resolved by ${updatedIncident.resolvedBy.name} (${updatedIncident.resolvedBy.roleLabel}) · Diagnostic Report: ${updatedIncident.diagnosticReport.reportCode}]`,
      updatedIncident.severity === 'critical' ? 'critical' : 'info',
      {
        reason: updatedIncident.resolutionNote,
        old_value: `status: ${editingIncident.status} (${editingIncident.resolvedBy.name})`,
        new_value: `status: RESOLVED_VERIFIED (${updatedIncident.resolvedBy.name})`,
      }
    );

    if (
      selectedDossierIncident &&
      selectedDossierIncident.incidentId === updatedIncident.incidentId
    ) {
      setSelectedDossierIncident(updatedIncident);
    }

    setFeedbackBanner(
      `Incident ${updatedIncident.incidentId} (${updatedIncident.checkId}) marked RESOLVED & VERIFIED by ${updatedIncident.resolvedBy.name} (${updatedIncident.resolvedBy.roleLabel}). Signed SHA-256 audit log recorded.`
    );
    setEditingIncident(null);
  };

  const handleExportAllTimeline = (format: 'csv' | 'pdf') => {
    const headers = [
      'Incident ID',
      'Diagnostic Report Code',
      'Check ID',
      'Domain',
      'Severity',
      'Status',
      'Detected Timestamp',
      'Resolved Timestamp',
      'MTTR (Min)',
      'Responsible User & Role',
      'Resolution Summary',
      'SHA-256 Integrity Hash',
    ];
    const rows = filteredIncidents.map((inc) => [
      inc.incidentId,
      inc.diagnosticReport.reportCode,
      inc.checkId,
      inc.domainLabel.split(':')[0],
      inc.severity.toUpperCase(),
      inc.status,
      inc.detectedAt,
      inc.resolvedAt || 'OPEN / PENDING',
      inc.resolutionDurationMinutes !== null ? `${inc.resolutionDurationMinutes}m` : '—',
      `${inc.resolvedBy.name} (${inc.resolvedBy.roleLabel} · ${inc.resolvedBy.id})`,
      inc.resolutionNote,
      inc.diagnosticReport.integrityHash.slice(0, 24) + '...',
    ]);

    if (format === 'csv') {
      exportReportToCSV({
        filename: `Shivaji_College_Security_Audit_Timeline_${new Date().toISOString().slice(0, 10)}`,
        headers,
        rows,
      });
    } else {
      exportReportToPDF({
        filename: `Shivaji_College_Security_Audit_Timeline_${new Date().toISOString().slice(0, 10)}`,
        title: 'Shivaji College (DU) Security Audit Timeline & Bug Resolution Dossier',
        subtitle: `Filter: ${domainFilter} · Severity: ${severityFilter} · Total Incidents Shown: ${filteredIncidents.length}`,
        generatedBy: `${activeActorName} (${currentRole.toUpperCase()})`,
        summaryItems: [
          { label: 'Total Incidents', value: String(summary.totalIncidents) },
          { label: 'Resolved & Verified', value: String(summary.resolvedCount) },
          { label: 'Open / Triage', value: String(summary.openCount) },
          { label: 'Mean Resolution Time', value: `${summary.meanResolutionMinutes} mins` },
        ],
        headers,
        rows,
      });
    }
  };

  const handleExportSingleIncidentReport = (
    inc: SecurityAuditTimelineIncident,
    format: 'csv' | 'pdf'
  ) => {
    const headers = ['Field', 'Diagnostic Specification Value'];
    const rows: string[][] = [
      ['Incident ID', inc.incidentId],
      ['Diagnostic Report Code', inc.diagnosticReport.reportCode],
      ['Linked 100-Bug Audit Check', inc.checkId],
      ['ERP Governance Domain', inc.domainLabel],
      ['Category & Title', `${inc.category} — ${inc.title}`],
      ['Severity', inc.severity.toUpperCase()],
      ['Current Status', inc.status],
      ['Detected Timestamp', inc.detectedAt],
      ['Resolved Timestamp', inc.resolvedAt || 'OPEN / PENDING TRIAGE'],
      [
        'Resolution Duration (MTTR)',
        inc.resolutionDurationMinutes !== null ? `${inc.resolutionDurationMinutes} minutes` : 'Pending',
      ],
      [
        'User Responsible for Resolution',
        `${inc.resolvedBy.name} (${inc.resolvedBy.roleLabel} · ID: ${inc.resolvedBy.id} · ${inc.resolvedBy.department})`,
      ],
      ['Affected Module & Service', `${inc.diagnosticReport.affectedModule} (${inc.diagnosticReport.affectedFileOrService})`],
      ['Failing Trigger Payload', inc.diagnosticReport.triggerPayload],
      ['Root-Cause Analysis', inc.diagnosticReport.rootCauseAnalysis],
      ['Vulnerable State (Before Fix)', inc.diagnosticReport.vulnerableBeforeSnippet],
      ['Hardened Guard (After Fix)', inc.diagnosticReport.hardenedAfterSnippet],
      ['Resolution Note', inc.resolutionNote],
      ['Runtime Verification Assertion', inc.diagnosticReport.verificationAssertion],
      ['SHA-256 Audit Integrity Hash', inc.diagnosticReport.integrityHash],
    ];

    if (format === 'csv') {
      exportReportToCSV({
        filename: `${inc.diagnosticReport.reportCode}_${inc.incidentId}`,
        headers,
        rows,
      });
    } else {
      exportReportToPDF({
        filename: `${inc.diagnosticReport.reportCode}_${inc.incidentId}`,
        title: `Diagnostic Incident Report: ${inc.diagnosticReport.reportCode} (${inc.incidentId})`,
        subtitle: `${inc.title} · Linked Check: ${inc.checkId}`,
        generatedBy: `${activeActorName} (${currentRole.toUpperCase()})`,
        summaryItems: [
          { label: 'Incident ID', value: inc.incidentId },
          { label: 'Check Reference', value: inc.checkId },
          { label: 'Resolved By', value: `${inc.resolvedBy.name} (${inc.resolvedBy.roleLabel})` },
          { label: 'Resolution Status', value: inc.status },
        ],
        headers,
        rows,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Top 4-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56]">
            Total Detected &amp; Audited Incidents
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#141413] mt-1">
            {summary.totalIncidents}
          </div>
          <div className="text-[11px] text-[#635E56] mt-0.5 font-mono">
            {summary.criticalCount} Critical · Cross-linked to #001–#100
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56]">
            Resolved &amp; Verified Fixes
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {summary.resolvedCount} / {summary.totalIncidents}
          </div>
          <div className="text-[11px] text-emerald-800 mt-0.5 font-semibold">
            100% Signed with SHA-256 Integrity Hash
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56]">
            Active / Simulated Triage Queue
          </div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              summary.openCount === 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {summary.openCount}
          </div>
          <div className="text-[11px] text-[#635E56] mt-0.5">
            {summary.openCount === 0
              ? 'All Logged Bugs Remediated'
              : `${summary.openCount} Incident(s) Awaiting Resolution`}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56]">
            Mean Time to Resolution (MTTR)
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#9E1B34] mt-1">
            {summary.meanResolutionMinutes} mins
          </div>
          <div className="text-[11px] text-[#635E56] mt-0.5">
            Detection Timestamp → Verified Fix
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{feedbackBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="px-2 py-1 rounded border border-emerald-300 bg-white hover:bg-emerald-100 text-[11px] font-mono font-bold text-emerald-900 shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Timeline Container */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
        {/* Header & Action Bar */}
        <div className="p-4 sm:p-5 border-b border-[#E6E1DA] bg-[#FAF8F5] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-serif font-bold text-[#141413]">
                Chronological Security Audit &amp; Bug Resolution Timeline
              </h2>
              <span className="text-xs font-mono text-[#635E56]">
                · Showing {filteredIncidents.length} of {incidents.length} Incidents
              </span>
            </div>
            <p className="text-xs text-[#635E56] mt-0.5">
              Visualizes every detected and fixed bug with detection-to-resolution timestamps, the user responsible for the resolution, and a clickable link to the original diagnostic incident report.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Simulate Incident Selector + Button */}
            <div className="flex items-center gap-1.5 bg-white p-1 rounded-lg border border-[#E6E1DA]">
              <select
                aria-label="Select domain to simulate incident"
                value={simulationDomain}
                onChange={(e) => setSimulationDomain(e.target.value as BugAuditDomainId)}
                className="px-2 py-1 text-xs font-medium text-[#141413] bg-transparent focus:outline-none"
              >
                <option value="STUDENT_PORTAL_RBAC">Sim: Domain II (Student Portal / RBAC)</option>
                <option value="COURSE_REGISTRY_IMPORT">Sim: Domain I (Course Registry / Import)</option>
                <option value="ATTENDANCE_EXAMS_FEES">Sim: Domain III (Attendance / Exams / Fees)</option>
                <option value="AUDIT_HASH_EDGE_CASES">Sim: Domain IV (Audit Hash / Edge-Case)</option>
                <option value="CAMPUS_OPERATIONS_MODULES">Sim: Domain V (Admissions / Hostel / Library)</option>
                <option value="ENTERPRISE_FINANCE_HR_ASSETS">Sim: Domain VI (Payroll / Placements / GL)</option>
                <option value="ACADEMIC_WORKFLOWS_UI_SAFETY">Sim: Domain VII (Timetable / CSV / UI Safety)</option>
                <option value="FIRESTORE_API_SECURITY_HARDENING">Sim: Domain VIII (Firestore / API / Edge)</option>
              </select>
              <button
                type="button"
                onClick={handleSimulateIncident}
                className="px-2.5 py-1 rounded-md bg-[#141413] hover:bg-[#2C2A28] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5 text-[#E5B869]" />
                <span>Simulate Bug Incident</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleExportAllTimeline('csv')}
              className="px-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#F3EFEA] text-xs font-bold text-[#141413] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Export Timeline CSV</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportAllTimeline('pdf')}
              className="px-3 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#82152A] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export Timeline PDF</span>
            </button>
          </div>
        </div>

        {/* 5-Column Filter Bar */}
        <div className="p-4 border-b border-[#E6E1DA] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-white">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#635E56] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search INC-2026, BUG-CHK, resolver, root cause..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs focus:outline-none focus:border-[#9E1B34]"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-[#635E56] shrink-0" />
            <select
              aria-label="Filter timeline by ERP domain"
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as 'ALL' | BugAuditDomainId)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-semibold text-[#141413] focus:outline-none focus:border-[#9E1B34]"
            >
              <option value="ALL">All 8 ERP Domains (#001–#500)</option>
              <option value="COURSE_REGISTRY_IMPORT">Domain I: Course Registry &amp; Import (#001–#025)</option>
              <option value="STUDENT_PORTAL_RBAC">Domain II: Student Portal &amp; RBAC (#026–#050)</option>
              <option value="ATTENDANCE_EXAMS_FEES">Domain III: Attendance, Exams &amp; Fees (#051–#075)</option>
              <option value="AUDIT_HASH_EDGE_CASES">Domain IV: Audit Hash &amp; Edge-Case (#076–#100)</option>
              <option value="CAMPUS_OPERATIONS_MODULES">Domain V: Admissions, Hostel &amp; Library (#101–#200)</option>
              <option value="ENTERPRISE_FINANCE_HR_ASSETS">Domain VI: Payroll, Placements &amp; GL (#201–#300)</option>
              <option value="ACADEMIC_WORKFLOWS_UI_SAFETY">Domain VII: Timetable, Parent &amp; UI Safety (#301–#400)</option>
              <option value="FIRESTORE_API_SECURITY_HARDENING">Domain VIII: Firestore, API &amp; Edge (#401–#500)</option>
            </select>
          </div>

          <div>
            <select
              aria-label="Filter timeline by severity"
              value={severityFilter}
              onChange={(e) =>
                setSeverityFilter(e.target.value as 'ALL' | 'critical' | 'high' | 'medium')
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-semibold text-[#141413] focus:outline-none focus:border-[#9E1B34]"
            >
              <option value="ALL">All Severities (Critical / High / Medium)</option>
              <option value="critical">Critical Severity Only</option>
              <option value="high">High Severity Only</option>
              <option value="medium">Medium Severity Only</option>
            </select>
          </div>

          <div>
            <select
              aria-label="Filter timeline by resolution status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as 'ALL' | 'RESOLVED_VERIFIED' | 'DETECTED_OPEN'
                )
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-semibold text-[#141413] focus:outline-none focus:border-[#9E1B34]"
            >
              <option value="ALL">All Statuses (Resolved &amp; Open)</option>
              <option value="RESOLVED_VERIFIED">
                Resolved &amp; Verified ({summary.resolvedCount})
              </option>
              <option value="DETECTED_OPEN">
                Detected / Open ({summary.openCount})
              </option>
            </select>
          </div>

          <div>
            <select
              aria-label="Filter timeline by resolver role"
              value={resolverRoleFilter}
              onChange={(e) => setResolverRoleFilter(e.target.value as 'ALL' | UserRole)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-semibold text-[#141413] focus:outline-none focus:border-[#9E1B34]"
            >
              <option value="ALL">All Resolver Roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="principal">Principal</option>
              <option value="college_admin">College Admin</option>
              <option value="exam_controller">Controller of Examinations</option>
              <option value="accounts">Accounts / Bursar</option>
            </select>
          </div>
        </div>

        {/* Chronological Vertical Timeline Feed */}
        <div className="p-5 sm:p-6">
          {filteredIncidents.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <div className="text-sm font-semibold text-[#141413]">
                No security audit timeline incidents match your current filters.
              </div>
              <p className="text-xs text-[#635E56]">
                Reset the search/domain filters or simulate a live bug incident to test the resolution workflow.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDomainFilter('ALL');
                  setSeverityFilter('ALL');
                  setStatusFilter('ALL');
                  setResolverRoleFilter('ALL');
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#9E1B34] text-white text-xs font-bold cursor-pointer"
              >
                Reset Timeline Filters
              </button>
            </div>
          ) : (
            <div className="relative pl-6 sm:pl-8 border-l border-[#E6E1DA] space-y-6">
              {filteredIncidents.map((inc) => {
                const isResolved = inc.status === 'RESOLVED_VERIFIED';
                return (
                  <div key={inc.incidentId} className="relative">
                    {/* Timeline Node Indicator */}
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center absolute -left-[37px] sm:-left-[45px] top-1 border ${
                        isResolved
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-700'
                          : 'bg-rose-50 border-rose-600 text-rose-700'
                      }`}
                      title={isResolved ? 'Resolved & Verified' : 'Detected / Open'}
                    >
                      {isResolved ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                    </div>

                    {/* Timeline Event Card */}
                    <div className="rounded-xl border border-[#E6E1DA] bg-white p-4 sm:p-5 transition-colors hover:border-[#9E1B34]/60">
                      {/* Row 1: Timestamps, Incident ID, Status & Severity */}
                      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 pb-3 border-b border-[#E6E1DA]">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#9E1B34] tabular-nums">
                            {inc.incidentId}
                          </span>
                          <span aria-hidden="true" className="text-[#635E56]">
                            ·
                          </span>
                          <span className="font-semibold text-[#141413]">{inc.category}</span>
                          <span aria-hidden="true" className="text-[#635E56]">
                            ·
                          </span>
                          <span className="text-[#635E56] font-mono text-[11px]">
                            {inc.domainLabel.split(':')[0]}
                          </span>
                          <span aria-hidden="true" className="text-[#635E56]">
                            ·
                          </span>
                          <span
                            className={`font-mono text-[11px] font-bold uppercase ${
                              inc.severity === 'critical'
                                ? 'text-rose-700'
                                : inc.severity === 'high'
                                ? 'text-amber-700'
                                : 'text-stone-700'
                            }`}
                          >
                            {inc.severity} Severity
                          </span>
                        </div>

                        {/* Detection -> Resolution Timestamps */}
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-[#635E56]">
                          <Clock className="w-3.5 h-3.5 text-[#9E1B34] shrink-0" />
                          <span>Detected: {inc.detectedAt}</span>
                          <ArrowRight className="w-3 h-3 text-[#635E56] shrink-0" />
                          {isResolved && inc.resolvedAt ? (
                            <span className="text-emerald-800 font-bold">
                              Resolved: {inc.resolvedAt} ({inc.resolutionDurationMinutes}m MTTR)
                            </span>
                          ) : (
                            <span className="text-rose-700 font-bold">
                              OPEN · Awaiting Resolution
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Row 2: Incident Title & Resolution Note */}
                      <div className="mt-3">
                        <h3 className="text-sm sm:text-base font-bold text-[#141413]">
                          {inc.title}
                        </h3>
                        <p className="text-xs text-[#635E56] mt-1 leading-relaxed">
                          {inc.resolutionNote}
                        </p>
                      </div>

                      {/* Row 3: Responsible User Attribution + Diagnostic Incident Report Link */}
                      <div className="mt-4 pt-3 border-t border-[#E6E1DA] grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                        {/* Responsible Resolver Attribution */}
                        <div className="lg:col-span-5 flex items-start gap-2.5">
                          <UserCheck className="w-4 h-4 text-[#9E1B34] shrink-0 mt-0.5" />
                          <div className="text-xs">
                            <div className="text-[11px] text-[#635E56]">
                              User Responsible for Resolution
                            </div>
                            <div className="font-bold text-[#141413] mt-0.5">
                              {inc.resolvedBy.name}{' '}
                              <span className="font-normal text-[#635E56]">
                                ({inc.resolvedBy.roleLabel} · {inc.resolvedBy.id})
                              </span>
                            </div>
                            <div className="text-[11px] text-[#635E56]">
                              {inc.resolvedBy.department}
                            </div>
                          </div>
                        </div>

                        {/* Clickable Diagnostic Incident Report & Cross-Links */}
                        <div className="lg:col-span-7 flex flex-wrap items-center lg:justify-end gap-2">
                          {/* Primary Link: Open Original Diagnostic Incident Report Dossier */}
                          <button
                            type="button"
                            onClick={() => setSelectedDossierIncident(inc)}
                            className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFEA] border border-[#E6E1DA] text-xs font-bold text-[#9E1B34] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Diagnostic Report ({inc.diagnosticReport.reportCode})
                            </span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </button>

                          {/* Link 2: Jump to Matching Check in 100-Bug Audit View */}
                          <button
                            type="button"
                            onClick={() => onJumpToBugCheck(inc.checkId)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-xs font-mono font-bold text-[#141413] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                            title="Jump to matching runtime check in 100-Bug Diagnostic Audit"
                          >
                            <Bug className="w-3.5 h-3.5 text-[#9E1B34] shrink-0" />
                            <span>{inc.checkId}</span>
                          </button>

                          {/* Link 3: Jump to SHA-256 Audit Trail */}
                          <button
                            type="button"
                            onClick={() =>
                              onJumpToAuditLog(
                                inc.incidentId.startsWith('INC-2026-013') ||
                                  inc.status === 'DETECTED_OPEN'
                                  ? inc.incidentId
                                  : inc.diagnosticReport.targetReference.split('/')[0]
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-xs font-mono font-semibold text-emerald-800 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                            title={`Verify SHA-256 Audit Signature: ${inc.diagnosticReport.integrityHash}`}
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>
                              SHA-256: {inc.diagnosticReport.integrityHash.slice(0, 8)}…
                            </span>
                          </button>

                          {/* Action: Resolve Open Incident or Edit Resolution Note / Actor */}
                          <button
                            type="button"
                            onClick={() => openResolutionModal(inc)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                              isResolved
                                ? 'border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-[#141413]'
                                : 'bg-[#9E1B34] hover:bg-[#82152A] text-white'
                            }`}
                          >
                            <Edit3 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isResolved ? 'Log Note / Actor' : 'Resolve & Verify Fix'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: ORIGINAL DIAGNOSTIC INCIDENT REPORT DOSSIER MODAL */}
      {selectedDossierIncident && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="diagnostic-dossier-modal-title"
        >
          <div className="bg-white rounded-xl border border-[#E6E1DA] max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            {/* Modal Header */}
            <div className="p-5 border-b border-[#E6E1DA] bg-[#FAF8F5] flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#9E1B34] font-bold">
                  <span>{selectedDossierIncident.diagnosticReport.reportCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>Incident {selectedDossierIncident.incidentId}</span>
                  <span aria-hidden="true">·</span>
                  <span>Check {selectedDossierIncident.checkId}</span>
                  <span aria-hidden="true">·</span>
                  <span className="uppercase">{selectedDossierIncident.severity} Severity</span>
                </div>
                <h2
                  id="diagnostic-dossier-modal-title"
                  className="text-lg font-serif font-bold text-[#141413] mt-1"
                >
                  {selectedDossierIncident.title}
                </h2>
                <p className="text-xs text-[#635E56] mt-0.5">
                  Affected Module: {selectedDossierIncident.diagnosticReport.affectedModule} (
                  <span className="font-mono">
                    {selectedDossierIncident.diagnosticReport.affectedFileOrService}
                  </span>
                  )
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDossierIncident(null)}
                aria-label="Close diagnostic incident report modal"
                className="p-1.5 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#F3EFEA] text-[#141413] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-5 text-xs">
              {/* Top Attribution & Timestamp Summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5]">
                  <div className="text-[11px] text-[#635E56]">
                    Detection &amp; Resolution Timestamps
                  </div>
                  <div className="font-mono tabular-nums text-[#141413] font-semibold mt-1">
                    Detected: {selectedDossierIncident.detectedAt}
                  </div>
                  <div className="font-mono tabular-nums text-emerald-800 font-bold mt-0.5">
                    Resolved: {selectedDossierIncident.resolvedAt || 'OPEN / PENDING'}
                  </div>
                  {selectedDossierIncident.resolutionDurationMinutes !== null && (
                    <div className="text-[11px] font-mono text-[#635E56] mt-0.5">
                      Resolution Duration (MTTR): {selectedDossierIncident.resolutionDurationMinutes} minutes
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5]">
                  <div className="text-[11px] text-[#635E56]">
                    User Responsible for Resolution
                  </div>
                  <div className="font-bold text-[#141413] mt-1">
                    {selectedDossierIncident.resolvedBy.name}
                  </div>
                  <div className="text-[#9E1B34] font-semibold mt-0.5">
                    {selectedDossierIncident.resolvedBy.roleLabel} ({selectedDossierIncident.resolvedBy.id})
                  </div>
                  <div className="text-[11px] text-[#635E56] mt-0.5">
                    {selectedDossierIncident.resolvedBy.department}
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5]">
                  <div className="text-[11px] text-[#635E56]">
                    Cryptographic Audit &amp; Verification
                  </div>
                  <div className="font-mono text-emerald-800 font-bold mt-1">
                    Status: {selectedDossierIncident.status}
                  </div>
                  <div className="font-mono text-[11px] text-[#141413] mt-0.5 truncate">
                    Target: {selectedDossierIncident.diagnosticReport.targetReference}
                  </div>
                  <div
                    className="font-mono text-[10px] text-[#635E56] mt-0.5 truncate"
                    title={selectedDossierIncident.diagnosticReport.integrityHash}
                  >
                    SHA-256: {selectedDossierIncident.diagnosticReport.integrityHash}
                  </div>
                </div>
              </div>

              {/* Trigger Payload & Root Cause */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg border border-[#E6E1DA]">
                  <div className="text-[11px] font-bold text-[#141413]">
                    1. Failing Trigger Input / Diagnostic Payload
                  </div>
                  <pre className="mt-2 p-2.5 rounded bg-[#FAF8F5] border border-[#E6E1DA] font-mono text-[11px] text-[#141413] whitespace-pre-wrap break-words">
                    {selectedDossierIncident.diagnosticReport.triggerPayload}
                  </pre>
                </div>

                <div className="p-4 rounded-lg border border-[#E6E1DA]">
                  <div className="text-[11px] font-bold text-[#141413]">
                    2. Root-Cause Vulnerability Analysis
                  </div>
                  <p className="mt-2 text-xs text-[#635E56] leading-relaxed">
                    {selectedDossierIncident.diagnosticReport.rootCauseAnalysis}
                  </p>
                </div>
              </div>

              {/* Side-by-Side Vulnerable Before vs Hardened After Diff */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg border border-rose-200 bg-rose-50/40">
                  <div className="text-[11px] font-bold text-rose-900">
                    3. Vulnerable Behavior (Before Fix)
                  </div>
                  <pre className="mt-2 p-2.5 rounded bg-white border border-rose-200 font-mono text-[11px] text-rose-900 whitespace-pre-wrap break-words">
                    {selectedDossierIncident.diagnosticReport.vulnerableBeforeSnippet}
                  </pre>
                </div>

                <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50/40">
                  <div className="text-[11px] font-bold text-emerald-900">
                    4. Hardened Guard &amp; Remediation (After Fix)
                  </div>
                  <pre className="mt-2 p-2.5 rounded bg-white border border-emerald-200 font-mono text-[11px] text-emerald-900 whitespace-pre-wrap break-words">
                    {selectedDossierIncident.diagnosticReport.hardenedAfterSnippet}
                  </pre>
                </div>
              </div>

              {/* Resolution Summary & Verification Assertion */}
              <div className="p-4 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] space-y-2">
                <div>
                  <span className="font-bold text-[#141413]">Official Resolution Note: </span>
                  <span className="text-[#635E56]">{selectedDossierIncident.resolutionNote}</span>
                </div>
                <div>
                  <span className="font-bold text-[#141413]">
                    Automated Verification Assertion:{' '}
                  </span>
                  <span className="font-mono text-emerald-800 font-semibold">
                    {selectedDossierIncident.diagnosticReport.verificationAssertion}
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="p-4 border-t border-[#E6E1DA] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const targetCheck = selectedDossierIncident.checkId;
                    setSelectedDossierIncident(null);
                    onJumpToBugCheck(targetCheck);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#141413] hover:bg-[#2C2A28] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Bug className="w-3.5 h-3.5 text-[#E5B869]" />
                  <span>Jump to {selectedDossierIncident.checkId} in 100-Bug Matrix</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const targetRef =
                      selectedDossierIncident.diagnosticReport.targetReference.split('/')[0];
                    setSelectedDossierIncident(null);
                    onJumpToAuditLog(targetRef);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#F3EFEA] text-xs font-bold text-[#141413] flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Inspect SHA-256 Audit Trail</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleExportSingleIncidentReport(selectedDossierIncident, 'csv')
                  }
                  className="px-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#F3EFEA] text-xs font-bold text-[#141413] flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Export Incident CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleExportSingleIncidentReport(selectedDossierIncident, 'pdf')
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#82152A] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Export Incident PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ASSIGN / LOG CUSTOM RESOLUTION NOTE & RESPONSIBLE ACTOR */}
      {editingIncident && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resolve-incident-modal-title"
        >
          <form
            onSubmit={handleConfirmResolution}
            className="bg-white rounded-xl border border-[#E6E1DA] max-w-lg w-full overflow-hidden shadow-xl"
          >
            <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono font-bold text-[#9E1B34]">
                  {editingIncident.incidentId} · {editingIncident.checkId}
                </div>
                <h3
                  id="resolve-incident-modal-title"
                  className="text-base font-serif font-bold text-[#141413]"
                >
                  {editingIncident.status === 'DETECTED_OPEN'
                    ? 'Resolve & Verify Security Incident'
                    : 'Update Resolution Note & Responsible User'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingIncident(null)}
                className="p-1.5 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#F3EFEA] text-[#141413] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#141413] mb-1">
                    Responsible User Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formActorName}
                    onChange={(e) => setFormActorName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs focus:outline-none focus:border-[#9E1B34]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#141413] mb-1">
                    Official Staff / Actor ID
                  </label>
                  <input
                    type="text"
                    required
                    value={formActorId}
                    onChange={(e) => setFormActorId(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-mono focus:outline-none focus:border-[#9E1B34]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#141413] mb-1">
                    Responsible Role
                  </label>
                  <select
                    value={formActorRole}
                    onChange={(e) => setFormActorRole(e.target.value as UserRole)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-semibold focus:outline-none focus:border-[#9E1B34]"
                  >
                    <option value="super_admin">Super Admin</option>
                    <option value="principal">Principal</option>
                    <option value="college_admin">College Admin</option>
                    <option value="exam_controller">Controller of Examinations</option>
                    <option value="accounts">Accounts / Bursar</option>
                    <option value="hod">Head of Department</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#141413] mb-1">
                    Department / Unit
                  </label>
                  <input
                    type="text"
                    required
                    value={formActorDept}
                    onChange={(e) => setFormActorDept(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs focus:outline-none focus:border-[#9E1B34]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#141413] mb-1">
                  Resolution Summary &amp; Root-Cause Fix Note
                </label>
                <textarea
                  rows={3}
                  required
                  value={formResolutionNote}
                  onChange={(e) => setFormResolutionNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs focus:outline-none focus:border-[#9E1B34]"
                />
              </div>
            </div>

            <div className="p-4 border-t border-[#E6E1DA] bg-[#FAF8F5] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingIncident(null)}
                className="px-3.5 py-1.5 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#F3EFEA] text-xs font-bold text-[#141413] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#82152A] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Confirm Resolution &amp; Sign SHA-256 Log</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
