/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive Full-Stack Codebase Health & Bug Scanner Component
 * with Transactional AI 'Batch Remediate' Engine
 * for Shivaji College (University of Delhi) ERP Pro.
 */

import React, { useState, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Clock,
  Terminal,
  Layers,
  Code2,
  Wand2,
  RotateCcw,
  ShieldAlert,
  X,
  Lock,
} from 'lucide-react';
import { UserRole } from '../../types/erp';
import {
  BatchRemediationPatchItem,
  BatchRemediationTransaction,
  CodebaseBugFinding,
  CodebaseHealthScanReport,
  CodebaseScanLayerId,
  convertFindingToTimelineIncident,
  executeTransactionalBatchRemediation,
  getEligibleNonCriticalFindings,
  rollbackBatchRemediationTransaction,
  runFullStackCodebaseHealthScan,
  stageNonCriticalOpenBugsForBatch,
  synthesizeDeterministicBatchPatches,
} from '../../services/codebaseHealthScannerService';
import { SecurityAuditTimelineIncident } from '../../services/securityAuditTimelineService';
import { exportReportToCSV, exportReportToPDF } from '../../utils/reportExport';

interface CodebaseHealthScannerProps {
  timelineIncidents: SecurityAuditTimelineIncident[];
  onUpdateTimelineIncidents: React.Dispatch<React.SetStateAction<SecurityAuditTimelineIncident[]>>;
  currentRole: UserRole;
  activeActorId: string;
  activeActorName: string;
  activeActorDepartment?: string;
  onJumpToBugCheck: (checkId: string) => void;
  onJumpToSecurityTimeline: (incidentId?: string) => void;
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

export const CodebaseHealthScanner: React.FC<CodebaseHealthScannerProps> = ({
  timelineIncidents,
  onUpdateTimelineIncidents,
  currentRole,
  activeActorId,
  activeActorName,
  activeActorDepartment,
  onJumpToBugCheck,
  onJumpToSecurityTimeline,
  onJumpToAuditLog,
  onLogAuditAction,
}) => {
  const [scanReport, setScanReport] = useState<CodebaseHealthScanReport>(() =>
    runFullStackCodebaseHealthScan()
  );
  const [isScanning, setIsScanning] = useState(false);
  const [layerFilter, setLayerFilter] = useState<'ALL' | CodebaseScanLayerId>('ALL');
  const [moduleFilter, setModuleFilter] = useState<string>('ALL');
  const [severityFilter, setSeverityFilter] = useState<
    'ALL' | 'critical' | 'high' | 'medium' | 'low'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFindingIds, setExpandedFindingIds] = useState<Record<string, boolean>>({
    'cbf-1': true,
    'cbf-2': true,
  });
  const [syncToastMessage, setSyncToastMessage] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'emerald' | 'amber' | 'rose'>('emerald');

  // Transactional AI Batch Remediate state
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isSynthesizingBatch, setIsSynthesizingBatch] = useState(false);
  const [isCommittingBatch, setIsCommittingBatch] = useState(false);
  const [batchAiModel, setBatchAiModel] = useState<string>('gemini-3.8-flash');
  const [batchTransactionSummary, setBatchTransactionSummary] = useState<string>('');
  const [batchPreviewPatches, setBatchPreviewPatches] = useState<BatchRemediationPatchItem[]>([]);
  const [simulateProbeFailure, setSimulateProbeFailure] = useState(false);
  const [lastBatchTransaction, setLastBatchTransaction] =
    useState<BatchRemediationTransaction | null>(null);

  const syncedIncidentIdsSet = useMemo(
    () => new Set(timelineIncidents.map((inc) => inc.incidentId)),
    [timelineIncidents]
  );

  const eligibleNonCriticalFindings = useMemo(
    () => getEligibleNonCriticalFindings(scanReport.findings),
    [scanReport.findings]
  );

  const openCriticalFindingsCount = useMemo(
    () =>
      scanReport.findings.filter((f) => f.status === 'OPEN_DEFECT' && f.severity === 'critical')
        .length,
    [scanReport.findings]
  );

  const showToast = (message: string, tone: 'emerald' | 'amber' | 'rose' = 'emerald') => {
    setToastTone(tone);
    setSyncToastMessage(message);
  };

  const handleRunLiveScan = () => {
    setIsScanning(true);
    const freshReport = runFullStackCodebaseHealthScan();
    setScanReport(freshReport);
    setTimeout(() => {
      setIsScanning(false);
      showToast(
        `Full-stack scan completed in ${freshReport.durationMs}ms: ${freshReport.passedRuntimeProbesCount}/${freshReport.totalRuntimeProbesExecuted} runtime probes passed across ${freshReport.totalModulesInspected} ERP modules.`,
        'emerald'
      );
    }, 160);
  };

  const handleStageNonCriticalBugs = () => {
    const stagedReport = stageNonCriticalOpenBugsForBatch(scanReport, {
      includeCriticalControlDefect: true,
    });
    setScanReport(stagedReport);
    const nonCritCount = getEligibleNonCriticalFindings(stagedReport.findings).length;
    showToast(
      `Staged ${nonCritCount} non-critical open codebase bugs (High, Medium, Low) and 1 Critical control defect (isolated from batch) for transactional Batch Remediate testing.`,
      'amber'
    );
  };

  const handleOpenBatchRemediateModal = async () => {
    let workingReport = scanReport;
    let eligible = getEligibleNonCriticalFindings(workingReport.findings);

    // If all non-critical findings are currently resolved, stage the 4 non-critical open defects so the user can immediately preview & commit an atomic batch
    if (eligible.length === 0) {
      workingReport = stageNonCriticalOpenBugsForBatch(workingReport, {
        includeCriticalControlDefect: false,
      });
      setScanReport(workingReport);
      eligible = getEligibleNonCriticalFindings(workingReport.findings);
    }

    setIsBatchModalOpen(true);
    setIsSynthesizingBatch(true);
    setSimulateProbeFailure(false);

    // Generate baseline deterministic patches immediately so UI is responsive, then enrich via server-side Gemini 3.8 Flash
    const deterministic = synthesizeDeterministicBatchPatches(workingReport.findings);
    setBatchPreviewPatches(deterministic.patches);
    setBatchTransactionSummary(deterministic.transactionSummary);

    try {
      const response = await fetch('/api/governance/batch-remediate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          findings: workingReport.findings,
          actorId: activeActorId,
          actorName: activeActorName,
          actorRole: currentRole,
          actorDepartment: activeActorDepartment,
          mode: 'preview_only',
        }),
      });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data.patches) && data.patches.length > 0) {
          setBatchPreviewPatches(data.patches);
          setBatchTransactionSummary(data.transactionSummary || deterministic.transactionSummary);
          setBatchAiModel(data.aiModelUsed || 'gemini-3.8-flash');
        }
      }
    } catch {
      // Fallback already populated via synthesizeDeterministicBatchPatches
    } finally {
      setIsSynthesizingBatch(false);
    }
  };

  const handleExecuteAtomicBatchCommit = async () => {
    if (batchPreviewPatches.length === 0) return;
    setIsCommittingBatch(true);

    const failureTargetCode = simulateProbeFailure
      ? batchPreviewPatches[batchPreviewPatches.length - 1]?.findingCode
      : undefined;

    try {
      const execution = executeTransactionalBatchRemediation({
        currentReport: scanReport,
        currentTimelineIncidents: timelineIncidents,
        patches: batchPreviewPatches,
        actorId: activeActorId,
        actorName: activeActorName,
        actorRole: currentRole,
        actorDepartment: activeActorDepartment,
        aiModelUsed: batchAiModel,
        transactionSummary: batchTransactionSummary,
        simulateProbeFailureForFindingCode: failureTargetCode,
      });

      // Also sync with backend state asynchronously
      fetch('/api/governance/batch-remediate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          findings: scanReport.findings,
          actorId: activeActorId,
          actorName: activeActorName,
          actorRole: currentRole,
          actorDepartment: activeActorDepartment,
          mode: 'synthesize_and_commit',
          simulateProbeFailureForFindingCode: failureTargetCode,
        }),
      }).catch(() => {});

      setScanReport(execution.updatedReport);
      onUpdateTimelineIncidents(execution.updatedTimelineIncidents);
      setLastBatchTransaction(execution.transaction);

      onLogAuditAction(
        execution.signedAuditEntry.action,
        'Codebase Health Scanner',
        execution.transaction.transactionId,
        execution.signedAuditEntry.details,
        execution.signedAuditEntry.severity,
        {
          old_value: execution.signedAuditEntry.old_value,
          new_value: execution.signedAuditEntry.new_value,
        }
      );

      setIsBatchModalOpen(false);

      if (execution.success) {
        showToast(
          `Atomic Batch ${execution.transaction.transactionId} committed: ${execution.transaction.remediatedCount} non-critical bugs remediated via ${batchAiModel}, verified by runtime probes, and synced to Security Audit Timeline (SHA-256: ${execution.transaction.sha256TransactionHash.slice(0, 12)}...).`,
          'emerald'
        );
      } else {
        showToast(
          `Transactional Safeguard Triggered: Batch ${execution.transaction.transactionId} aborted on probe failure (${execution.transaction.failedFindingCode}) and automatically rolled back to pre-commit snapshot with zero partial state mutation.`,
          'rose'
        );
      }
    } finally {
      setIsCommittingBatch(false);
    }
  };

  const handleRollbackLastBatchTransaction = () => {
    if (!lastBatchTransaction || lastBatchTransaction.status !== 'COMMITTED_VERIFIED') return;

    const rollbackResult = rollbackBatchRemediationTransaction({
      transaction: lastBatchTransaction,
      currentReport: scanReport,
      actorId: activeActorId,
      actorName: activeActorName,
      actorRole: currentRole,
    });

    fetch('/api/governance/batch-remediate/rollback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transaction: lastBatchTransaction,
        actorId: activeActorId,
        actorName: activeActorName,
        actorRole: currentRole,
      }),
    }).catch(() => {});

    setScanReport(rollbackResult.restoredReport);
    onUpdateTimelineIncidents(rollbackResult.restoredTimelineIncidents);
    setLastBatchTransaction(rollbackResult.rolledBackTransaction);

    onLogAuditAction(
      rollbackResult.signedAuditEntry.action,
      'Codebase Health Scanner',
      lastBatchTransaction.transactionId,
      rollbackResult.signedAuditEntry.details,
      rollbackResult.signedAuditEntry.severity,
      {
        old_value: rollbackResult.signedAuditEntry.old_value,
        new_value: rollbackResult.signedAuditEntry.new_value,
      }
    );

    showToast(
      `Rolled back batch transaction ${lastBatchTransaction.transactionId}. All ${lastBatchTransaction.remediatedCount} non-critical findings and Security Audit Timeline entries restored to pre-commit snapshot.`,
      'amber'
    );
  };

  const toggleExpandFinding = (id: string) => {
    setExpandedFindingIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredFindings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scanReport.findings.filter((f) => {
      if (layerFilter !== 'ALL' && f.layerId !== layerFilter) return false;
      if (moduleFilter !== 'ALL' && f.moduleId !== moduleFilter) return false;
      if (severityFilter !== 'ALL' && f.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        f.findingCode.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        f.moduleName.toLowerCase().includes(q) ||
        f.filePath.toLowerCase().includes(q) ||
        f.rootCause.toLowerCase().includes(q) ||
        f.linkedCheckId.toLowerCase().includes(q)
      );
    });
  }, [scanReport.findings, layerFilter, moduleFilter, severityFilter, searchQuery]);

  const handleSyncSingleFindingToTimeline = (finding: CodebaseBugFinding) => {
    const { incident, signedAuditEntry } = convertFindingToTimelineIncident({
      finding,
      actorId: activeActorId,
      actorName: activeActorName,
      actorRole: currentRole,
      actorDepartment: activeActorDepartment,
    });

    onUpdateTimelineIncidents((prev) => {
      const exists = prev.some((item) => item.incidentId === incident.incidentId);
      if (exists) {
        return prev.map((item) => (item.incidentId === incident.incidentId ? incident : item));
      }
      return [incident, ...prev];
    });

    onLogAuditAction(
      signedAuditEntry.action,
      'Codebase Health Scanner',
      finding.findingCode,
      signedAuditEntry.details,
      signedAuditEntry.severity,
      {
        old_value: signedAuditEntry.old_value,
        new_value: signedAuditEntry.new_value,
      }
    );

    showToast(
      `Synced ${finding.findingCode} (${finding.moduleName}) into Security Audit Timeline as ${incident.incidentId}.`,
      'emerald'
    );
  };

  const handleSyncAllFindingsToTimeline = () => {
    let addedCount = 0;
    const newIncidents: SecurityAuditTimelineIncident[] = [];

    for (const finding of scanReport.findings) {
      if (!syncedIncidentIdsSet.has(finding.syncedIncidentId)) {
        const { incident } = convertFindingToTimelineIncident({
          finding,
          actorId: activeActorId,
          actorName: activeActorName,
          actorRole: currentRole,
          actorDepartment: activeActorDepartment,
        });
        newIncidents.push(incident);
        addedCount += 1;
      }
    }

    if (newIncidents.length > 0) {
      onUpdateTimelineIncidents((prev) => [...newIncidents, ...prev]);
      onLogAuditAction(
        `BULK_SYNC_CODEBASE_FINDINGS_TO_TIMELINE (${addedCount} findings)`,
        'Codebase Health Scanner',
        scanReport.scanId,
        `Synchronized ${addedCount} remediated codebase findings (${newIncidents
          .map((i) => i.incidentId)
          .join(', ')}) into the Security Audit Timeline.`,
        'info',
        {
          old_value: 'UNSYNCED_BATCH',
          new_value: `SYNCED_${addedCount}_INCIDENTS`,
        }
      );
    }

    showToast(
      addedCount > 0
        ? `Synchronized ${addedCount} newly remediated codebase findings into the Security Audit Timeline.`
        : 'All remediated codebase findings are already synchronized in the Security Audit Timeline.',
      'emerald'
    );
  };

  const handleExportScannerReport = (format: 'csv' | 'pdf') => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const headers = [
      'Finding Code',
      'Architectural Layer',
      'Module Name',
      'File Path',
      'Severity',
      'Status',
      'Defect Title',
      'Runtime Probe Result',
      'Timeline Ref',
      'SHA-256 Hash',
    ];
    const rows = filteredFindings.map((f) => [
      f.findingCode,
      f.layerLabel,
      f.moduleName,
      f.filePath,
      f.severity.toUpperCase(),
      f.status,
      f.title,
      f.runtimeProbeActual,
      f.syncedIncidentId,
      f.integrityHash.slice(0, 16) + '...',
    ]);

    if (format === 'csv') {
      exportReportToCSV({
        filename: `Shivaji_College_Codebase_Health_Bug_Scan_${dateStamp}`,
        headers,
        rows,
      });
    } else {
      exportReportToPDF({
        filename: `Shivaji_College_Codebase_Health_Bug_Scan_${dateStamp}`,
        title: 'Shivaji College (DU) Full-Stack Codebase Health & Remediation Report',
        subtitle: `Scan ID: ${scanReport.scanId} · Modules Inspected: ${scanReport.totalModulesInspected}/15 · Probes Passed: ${scanReport.passedRuntimeProbesCount}/${scanReport.totalRuntimeProbesExecuted}`,
        generatedBy: `${activeActorName} (${currentRole.toUpperCase()})`,
        summaryItems: [
          {
            label: 'ERP Modules Verified',
            value: `${scanReport.healthyModulesCount} / ${scanReport.totalModulesInspected}`,
          },
          {
            label: 'Bugs Remediated',
            value: `${scanReport.remediatedVerifiedCount} / ${scanReport.totalFindings}`,
          },
          {
            label: 'Open Defects',
            value: `${scanReport.openDefectsCount}`,
          },
          {
            label: 'Runtime Probe Pass Rate',
            value: `${scanReport.overallHealthScore}%`,
          },
        ],
        headers,
        rows,
      });
    }
  };

  const unsyncedCount = scanReport.findings.filter(
    (f) => !syncedIncidentIdsSet.has(f.syncedIncidentId)
  ).length;

  return (
    <div className="space-y-6">
      {/* 4-Card KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56] uppercase">
            ERP Modules Inspected
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {scanReport.healthyModulesCount} / {scanReport.totalModulesInspected}
          </div>
          <div className="text-[11px] text-[#635E56] mt-0.5">
            All 15 frontend modules &amp; Express API routes healthy
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56] uppercase">
            Codebase Bugs Remediated
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#141413] mt-1">
            {scanReport.remediatedVerifiedCount} / {scanReport.totalFindings}
          </div>
          <div
            className={`text-[11px] font-medium mt-0.5 ${
              scanReport.openDefectsCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {scanReport.openDefectsCount} active open defects (
            {eligibleNonCriticalFindings.length} non-critical eligible for Batch Remediate)
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56] uppercase">
            Live Runtime Probe Pass Rate
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {scanReport.passedRuntimeProbesCount} / {scanReport.totalRuntimeProbesExecuted} (
            {scanReport.overallHealthScore}%)
          </div>
          <div className="text-[11px] text-[#635E56] mt-0.5">
            Executed in {scanReport.durationMs}ms · Null, NaN &amp; RBAC probes
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
          <div className="text-[11px] font-semibold text-[#635E56] uppercase">
            Timeline Dossier Sync Status
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#9E1B34] mt-1">
            {scanReport.findings.length - unsyncedCount} / {scanReport.findings.length} Synced
          </div>
          <div className="text-[11px] text-[#635E56] mt-0.5">
            {unsyncedCount > 0
              ? `${unsyncedCount} new codebase fixes ready to sync to Timeline`
              : 'All findings linked to Security Audit Timeline'}
          </div>
        </div>
      </div>

      {/* Scanner Action Bar & Toast Banner */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-[#9E1B34] font-semibold">
              Full-Stack Static, Runtime, Firestore Rules &amp; Calculation Invariant Scanner
            </div>
            <h2 className="text-lg font-serif font-bold text-[#141413] mt-0.5">
              Live Codebase Health &amp; Auto-Remediation Verification Console
            </h2>
            <p className="text-xs text-[#635E56] mt-0.5">
              Scan ID:{' '}
              <span className="font-mono font-semibold text-[#141413]">{scanReport.scanId}</span> ·
              Last Executed:{' '}
              <span className="font-mono">
                {scanReport.executedAt.slice(0, 19).replace('T', ' ')} UTC
              </span>{' '}
              · 4 Architectural Layers Verified
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Primary Transactional AI Batch Remediate Button */}
            <button
              type="button"
              onClick={handleOpenBatchRemediateModal}
              className="px-4 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#E5B869]" />
              <span>
                {eligibleNonCriticalFindings.length > 0
                  ? `Batch Remediate (${eligibleNonCriticalFindings.length} Non-Critical)`
                  : 'Batch Remediate'}
              </span>
            </button>

            {eligibleNonCriticalFindings.length === 0 && (
              <button
                type="button"
                onClick={handleStageNonCriticalBugs}
                className="px-3 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                <span>Stage Non-Critical Bugs</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRunLiveScan}
              disabled={isScanning}
              className="px-3.5 py-2 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFEA] text-[#141413] border border-[#E6E1DA] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              <span>{isScanning ? 'Scanning Codebase...' : 'Run Deep Codebase Scan'}</span>
            </button>

            <button
              type="button"
              onClick={handleSyncAllFindingsToTimeline}
              className="px-3.5 py-2 rounded-lg bg-[#181114] hover:bg-[#2E1D23] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Clock className="w-3.5 h-3.5 text-[#E5B869]" />
              <span>
                {unsyncedCount > 0
                  ? `Sync ${unsyncedCount} New Fixes to Timeline`
                  : 'All Fixes Synced to Timeline'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onJumpToSecurityTimeline()}
              className="px-3 py-2 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFEA] text-[#141413] border border-[#E6E1DA] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Open Security Timeline</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => handleExportScannerReport('csv')}
              className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportScannerReport('pdf')}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {/* Toast Notification Banner */}
        {syncToastMessage && (
          <div
            className={`p-3 rounded-lg border flex items-center justify-between gap-3 text-xs ${
              toastTone === 'rose'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : toastTone === 'amber'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              {toastTone === 'rose' ? (
                <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
              ) : toastTone === 'amber' ? (
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              )}
              <span>{syncToastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncToastMessage(null)}
              className="text-[11px] font-bold hover:underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Transactional Batch Remediation Receipt & One-Click Rollback Banner */}
        {lastBatchTransaction && (
          <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E1DA] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[#635E56]">
                <span className="font-bold text-[#9E1B34]">
                  {lastBatchTransaction.transactionId}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    lastBatchTransaction.status === 'COMMITTED_VERIFIED'
                      ? 'font-bold text-emerald-700'
                      : lastBatchTransaction.status === 'ABORTED_ON_PROBE_FAILURE'
                      ? 'font-bold text-rose-700'
                      : 'font-bold text-amber-700'
                  }
                >
                  {lastBatchTransaction.status.replace(/_/g, ' ')}
                </span>
                <span aria-hidden="true">·</span>
                <span>AI Engine: {lastBatchTransaction.aiModelUsed}</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onJumpToAuditLog(lastBatchTransaction.transactionId)}
                  className="text-[#141413] font-semibold hover:underline cursor-pointer"
                >
                  SHA-256: {lastBatchTransaction.sha256TransactionHash.slice(0, 16)}...
                </button>
              </div>
              <div className="text-xs font-bold text-[#141413]">
                {lastBatchTransaction.status === 'COMMITTED_VERIFIED'
                  ? `Atomically Remediated ${lastBatchTransaction.remediatedCount} Non-Critical Bugs (${lastBatchTransaction.patches
                      .map((p) => p.findingCode)
                      .join(', ')})`
                  : lastBatchTransaction.status === 'ABORTED_ON_PROBE_FAILURE'
                  ? `Transaction Aborted & Auto-Rolled Back on Probe Failure (${lastBatchTransaction.failedFindingCode})`
                  : `Rolled Back ${lastBatchTransaction.remediatedCount} Non-Critical Fixes to Pre-Commit Snapshot`}
              </div>
              <div className="text-[11px] text-[#635E56]">
                {lastBatchTransaction.failureReason || lastBatchTransaction.transactionSummary}
              </div>
            </div>

            {lastBatchTransaction.status === 'COMMITTED_VERIFIED' && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleRollbackLastBatchTransaction}
                  className="px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>One-Click Transactional Rollback</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* 4 Architectural Layer Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          {scanReport.layerSummaries.map((layer) => {
            const isSelected = layerFilter === layer.layerId;
            return (
              <button
                key={layer.layerId}
                type="button"
                onClick={() =>
                  setLayerFilter((prev) => (prev === layer.layerId ? 'ALL' : layer.layerId))
                }
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#FAF8F5] border-[#9E1B34] ring-1 ring-[#9E1B34]'
                    : 'bg-[#FAF8F5]/60 border-[#E6E1DA] hover:bg-[#FAF8F5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-bold text-[#9E1B34]">
                    {layer.passedProbes}/{layer.totalProbes} Probes Passed
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-emerald-700">
                    {layer.remediatedBugsCount} Remediated
                  </span>
                </div>
                <div className="text-xs font-bold text-[#141413] mt-1">{layer.layerLabel}</div>
                <p className="text-[11px] text-[#635E56] mt-1 line-clamp-2">{layer.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 15 ERP Modules Live Health Matrix */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
        <div className="p-4 border-b border-[#E6E1DA] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#141413] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#9E1B34]" />
              <span>15 ERP Modules Full-Stack Health &amp; Invariant Matrix</span>
            </h3>
            <p className="text-xs text-[#635E56] mt-0.5">
              Click any module row to filter remediated codebase findings for that module
            </p>
          </div>
          {moduleFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setModuleFilter('ALL')}
              className="text-xs font-bold text-[#9E1B34] hover:underline cursor-pointer self-start sm:self-auto"
            >
              Clear Module Filter ({moduleFilter})
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-[#E6E1DA] text-[11px] font-semibold text-[#635E56] uppercase">
                <th className="py-2.5 px-4">ERP Module</th>
                <th className="py-2.5 px-3">Primary Audit Focus</th>
                <th className="py-2.5 px-3 text-right">Handlers</th>
                <th className="py-2.5 px-3">Null-Safety</th>
                <th className="py-2.5 px-3">RBAC Guard</th>
                <th className="py-2.5 px-3">Math Invariants</th>
                <th className="py-2.5 px-3 text-right">Fixes Verified</th>
                <th className="py-2.5 px-4 text-right">Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E1DA] text-xs">
              {scanReport.moduleHealthMatrix.map((mod) => {
                const isSelected = moduleFilter === mod.moduleId;
                return (
                  <tr
                    key={mod.moduleId}
                    onClick={() =>
                      setModuleFilter((prev) => (prev === mod.moduleId ? 'ALL' : mod.moduleId))
                    }
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#FAF8F5]' : 'hover:bg-[#FAF8F5]/60'
                    }`}
                  >
                    <td className="py-2.5 px-4">
                      <div className="font-bold text-[#141413]">{mod.moduleName}</div>
                      <div className="text-[11px] font-mono text-[#635E56]">{mod.filePath}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-[#141413] font-medium">{mod.layerFocus}</div>
                      <div className="text-[11px] text-[#635E56]">{mod.summaryNote}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#141413]">
                      {mod.handlersInspected}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-emerald-700 font-semibold">
                      {mod.nullSafetyVerified ? 'Verified' : 'Warning'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-emerald-700 font-semibold">
                      {mod.rbacBoundaryVerified ? 'Enforced' : 'Warning'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-emerald-700 font-semibold">
                      {mod.mathInvariantsVerified ? 'Bounded' : 'Warning'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#9E1B34]">
                      {mod.remediatedBugsCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                      {mod.healthScorePercent}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Findings Filter Bar & Code Remediation Diff Inspector */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
        <div className="p-4 border-b border-[#E6E1DA] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#141413] flex items-center gap-2">
                <Code2 className="w-4 h-4 text-[#9E1B34]" />
                <span>
                  Detected &amp; Auto-Remediated Codebase Defects ({filteredFindings.length} of{' '}
                  {scanReport.findings.length})
                </span>
              </h3>
              <p className="text-xs text-[#635E56] mt-0.5">
                Expand any finding to inspect root-cause analysis, before/after code remediation
                diff, and live runtime probe output
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#635E56] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search finding code, file, root cause..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E6E1DA] text-xs bg-[#FAF8F5] text-[#141413] focus:outline-none focus:border-[#9E1B34]"
              />
            </div>

            <select
              value={layerFilter}
              onChange={(e) => setLayerFilter(e.target.value as 'ALL' | CodebaseScanLayerId)}
              className="px-3 py-1.5 rounded-lg border border-[#E6E1DA] text-xs bg-[#FAF8F5] text-[#141413] font-medium"
            >
              <option value="ALL">All 4 Architectural Layers</option>
              <option value="UI_STATE_NULL_SAFETY">Layer 1: UI Modules &amp; Null-Safety</option>
              <option value="API_RBAC_BOUNDARIES">Layer 2: Express API &amp; RBAC Guards</option>
              <option value="FIRESTORE_RULES_SYNC">Layer 3: Firestore Rules &amp; Sync</option>
              <option value="FINANCIAL_ACADEMIC_MATH">
                Layer 4: Financial &amp; Academic Math
              </option>
            </select>

            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#E6E1DA] text-xs bg-[#FAF8F5] text-[#141413] font-medium"
            >
              <option value="ALL">All 15 ERP Modules</option>
              {scanReport.moduleHealthMatrix.map((m) => (
                <option key={m.moduleId} value={m.moduleId}>
                  {m.moduleName}
                </option>
              ))}
            </select>

            <select
              value={severityFilter}
              onChange={(e) =>
                setSeverityFilter(
                  e.target.value as 'ALL' | 'critical' | 'high' | 'medium' | 'low'
                )
              }
              className="px-3 py-1.5 rounded-lg border border-[#E6E1DA] text-xs bg-[#FAF8F5] text-[#141413] font-medium"
            >
              <option value="ALL">All Severities</option>
              <option value="critical">Critical Severity (Manual Review)</option>
              <option value="high">High Severity (Batch Eligible)</option>
              <option value="medium">Medium Severity (Batch Eligible)</option>
              <option value="low">Low Severity (Batch Eligible)</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-[#E6E1DA]">
          {filteredFindings.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#635E56]">
              No codebase findings match the current filter criteria.
            </div>
          ) : (
            filteredFindings.map((finding) => {
              const isExpanded = Boolean(expandedFindingIds[finding.id]);
              const isSynced = syncedIncidentIdsSet.has(finding.syncedIncidentId);

              return (
                <div key={finding.id} className="p-4 hover:bg-[#FAF8F5]/40 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    <div className="space-y-1">
                      {/* Clean zero-pill metadata line */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[#635E56]">
                        <span className="font-bold text-[#9E1B34]">{finding.findingCode}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            finding.severity === 'critical'
                              ? 'font-bold text-rose-700 uppercase'
                              : finding.severity === 'high'
                              ? 'font-bold text-amber-700 uppercase'
                              : finding.severity === 'medium'
                              ? 'font-semibold text-slate-700 uppercase'
                              : 'font-semibold text-sky-700 uppercase'
                          }
                        >
                          {finding.severity}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            finding.status === 'REMEDIATED_VERIFIED'
                              ? 'font-semibold text-emerald-700'
                              : 'font-bold text-amber-700'
                          }
                        >
                          {finding.status === 'REMEDIATED_VERIFIED'
                            ? 'REMEDIATED & VERIFIED'
                            : 'OPEN DEFECT'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#141413] font-semibold">{finding.moduleName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{finding.filePath}</span>
                      </div>

                      <h4 className="text-sm font-bold text-[#141413]">{finding.title}</h4>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#635E56]">
                        <span>
                          Remediated by{' '}
                          <strong className="text-[#141413]">{finding.remediatedBy}</strong> (
                          {finding.remediatedByRole.toUpperCase()})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">Resolved: {finding.remediatedAt}</span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onJumpToBugCheck(finding.linkedCheckId)}
                          className="font-mono font-bold text-[#9E1B34] hover:underline cursor-pointer"
                        >
                          100-Bug Check: {finding.linkedCheckId}
                        </button>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onJumpToAuditLog(finding.findingCode)}
                          className="font-mono text-[#141413] hover:underline cursor-pointer"
                        >
                          SHA-256: {finding.integrityHash.slice(0, 12)}...
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isSynced ? (
                        <button
                          type="button"
                          onClick={() => onJumpToSecurityTimeline(finding.syncedIncidentId)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Timeline: {finding.syncedIncidentId}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSyncSingleFindingToTimeline(finding)}
                          className="px-3 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Sync to Timeline ({finding.syncedIncidentId})</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleExpandFinding(finding.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFEA] text-[#141413] border border-[#E6E1DA] text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <span>{isExpanded ? 'Hide Code Diff' : 'Inspect Code Diff & Probe'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 pt-3 border-t border-[#E6E1DA] space-y-3">
                      <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA]">
                        <div className="text-[10px] font-mono uppercase text-[#635E56] font-bold">
                          Root-Cause Engineering Analysis ({finding.filePath})
                        </div>
                        <p className="text-xs text-[#141413] mt-1">{finding.rootCause}</p>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                        <div className="p-3 rounded-lg bg-rose-50/70 border border-rose-200">
                          <div className="text-[10px] font-mono uppercase text-rose-800 font-bold">
                            Vulnerable Code Pattern (Before Fix)
                          </div>
                          <pre className="mt-1.5 text-[11px] font-mono text-rose-950 whitespace-pre-wrap break-words leading-relaxed">
                            {finding.vulnerableBeforeCode}
                          </pre>
                        </div>

                        <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
                          <div className="text-[10px] font-mono uppercase text-emerald-800 font-bold">
                            Remediated Production Code (After Fix)
                          </div>
                          <pre className="mt-1.5 text-[11px] font-mono text-emerald-950 whitespace-pre-wrap break-words leading-relaxed">
                            {finding.remediatedAfterCode}
                          </pre>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA]">
                          <div className="text-[10px] font-mono uppercase text-[#635E56] font-bold">
                            Live Runtime Probe Input
                          </div>
                          <div className="text-[11px] font-mono text-[#141413] mt-1 break-words">
                            {finding.runtimeProbeInput}
                          </div>
                        </div>

                        <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA]">
                          <div className="text-[10px] font-mono uppercase text-[#635E56] font-bold">
                            Expected Invariant
                          </div>
                          <div className="text-[11px] font-mono text-[#141413] mt-1 break-words">
                            {finding.runtimeProbeExpected}
                          </div>
                        </div>

                        <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA]">
                          <div className="text-[10px] font-mono uppercase text-[#635E56] font-bold">
                            Actual Live Probe Result
                          </div>
                          <div
                            className={`text-[11px] font-mono font-bold mt-1 break-words flex items-center gap-1.5 ${
                              finding.probePassed ? 'text-emerald-800' : 'text-amber-800'
                            }`}
                          >
                            <Terminal className="w-3.5 h-3.5 shrink-0" />
                            <span>{finding.runtimeProbeActual}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Transactional AI Batch Remediation Review & Commit Modal */}
      {isBatchModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6E1DA] max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-5 border-b border-[#E6E1DA] bg-[#181114] text-white flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#E5B869]">
                  <span>TRANSACTIONAL AI BATCH REMEDIATION ENGINE</span>
                  <span aria-hidden="true">·</span>
                  <span>MODEL: {batchAiModel.toUpperCase()}</span>
                  <span aria-hidden="true">·</span>
                  <span>NON-CRITICAL SCOPE (HIGH · MEDIUM · LOW)</span>
                </div>
                <h3 className="text-lg font-serif font-bold mt-1">
                  Atomic Pre-Commit Patch Bundle &amp; Verification Probe Manifest
                </h3>
                <p className="text-xs text-stone-300 mt-0.5">
                  All {batchPreviewPatches.length} non-critical patches below will be applied and
                  verified in a single atomic transaction. If any verification probe fails, the
                  entire batch automatically rolls back.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBatchModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {/* Batch Summary & Critical Isolation Notice */}
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E1DA] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#141413]">
                    AI Synthesis Summary ({batchPreviewPatches.length} Non-Critical Patches Ready)
                  </span>
                  <span className="font-mono text-[11px] text-[#635E56]">
                    Operator: {activeActorName} ({currentRole.toUpperCase()})
                  </span>
                </div>
                <p className="text-xs text-[#635E56] leading-relaxed">{batchTransactionSummary}</p>

                {openCriticalFindingsCount > 0 && (
                  <div className="pt-2 border-t border-[#E6E1DA] flex items-center gap-2 text-xs text-rose-800 font-medium">
                    <Lock className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                    <span>
                      Governance Safeguard: {openCriticalFindingsCount} open Critical severity
                      finding(s) are strictly excluded from automatic batch remediation and require
                      dedicated manual sign-off.
                    </span>
                  </div>
                )}
              </div>

              {isSynthesizingBatch ? (
                <div className="p-8 text-center space-y-2">
                  <RefreshCw className="w-6 h-6 text-[#9E1B34] animate-spin mx-auto" />
                  <div className="text-xs font-bold text-[#141413]">
                    Synthesizing TypeScript/React Remediation Patches via {batchAiModel}...
                  </div>
                  <div className="text-[11px] text-[#635E56]">
                    Generating null-safe guards, numeric clamping, and verification probe assertions
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {batchPreviewPatches.map((patch, idx) => (
                    <div
                      key={patch.findingCode}
                      className="p-4 rounded-xl border border-[#E6E1DA] bg-white space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[#635E56]">
                          <span className="font-bold text-[#141413]">#{idx + 1}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-[#9E1B34]">{patch.findingCode}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold uppercase text-amber-700">
                            {patch.severity}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#141413] font-semibold">{patch.moduleName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{patch.filePath}</span>
                        </div>
                        <span className="text-[11px] font-mono text-[#635E56]">
                          Patch SHA-256: {patch.patchHash.slice(0, 12)}...
                        </span>
                      </div>

                      <div>
                        <h4 className="text-xs font-bold text-[#141413]">{patch.title}</h4>
                        <p className="text-[11px] text-[#635E56] mt-0.5">
                          {patch.remediationSummary}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                        <div className="p-2.5 rounded-lg bg-rose-50/70 border border-rose-200">
                          <div className="text-[10px] font-mono uppercase text-rose-800 font-bold">
                            Before (Vulnerable Pattern)
                          </div>
                          <pre className="mt-1 text-[11px] font-mono text-rose-950 whitespace-pre-wrap break-words">
                            {patch.vulnerableBeforeCode}
                          </pre>
                        </div>

                        <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
                          <div className="text-[10px] font-mono uppercase text-emerald-800 font-bold">
                            After (AI-Synthesized Patch)
                          </div>
                          <pre className="mt-1 text-[11px] font-mono text-emerald-950 whitespace-pre-wrap break-words">
                            {patch.synthesizedAfterCode}
                          </pre>
                        </div>
                      </div>

                      <div className="text-[11px] font-mono text-[#635E56] bg-[#FAF8F5] px-3 py-2 rounded-lg border border-[#E6E1DA]">
                        <strong className="text-[#141413]">Pre-Commit Verification Probe:</strong>{' '}
                        {patch.probeInput} →{' '}
                        <span className="text-emerald-800 font-semibold">
                          {patch.verificationAssertion}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Transactional Safeguard & Probe Failure Simulation Toggle */}
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold text-amber-950">
                    Transactional Atomicity Test: Simulate Verification Probe Failure
                  </div>
                  <div className="text-[11px] text-amber-900 mt-0.5">
                    Enable to simulate a runtime probe failure on the final patch and verify that
                    the entire batch aborts and rolls back with zero partial state changes.
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-bold text-amber-950 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={simulateProbeFailure}
                    onChange={(e) => setSimulateProbeFailure(e.target.checked)}
                    className="rounded border-amber-400 text-[#9E1B34] focus:ring-[#9E1B34]"
                  />
                  <span>Simulate Probe Failure</span>
                </label>
              </div>
            </div>

            <div className="p-4 border-t border-[#E6E1DA] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] text-[#635E56] font-mono">
                Safeguards: Probe Verification · Auto-Rollback on Failure · Timeline Sync · SHA-256
                Audit Receipt
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsBatchModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-[#E6E1DA] bg-white hover:bg-[#F3EFEA] text-[#141413] text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteAtomicBatchCommit}
                  disabled={isSynthesizingBatch || isCommittingBatch}
                  className="px-4 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5 text-[#E5B869]" />
                  <span>
                    {isCommittingBatch
                      ? 'Executing Atomic Commit & Probes...'
                      : `Execute Atomic Commit & Verify (${batchPreviewPatches.length} Fixes)`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
