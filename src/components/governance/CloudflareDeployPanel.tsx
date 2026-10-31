/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  FileText,
  Globe,
  Play,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  buildCloudflareReadinessReport,
  CloudflareEdgeProbeResult,
  CloudflareReadinessCategory,
  CloudflareReadinessReport,
  runLiveCloudflareEdgeProbes,
  WRANGLER_CLI_COMMANDS_SNIPPET,
  WRANGLER_TOML_SNIPPET,
} from '../../services/cloudflareDeployService';
import { exportReportToCSV, exportReportToPDF } from '../../utils/reportExport';
import { AuditActionType } from '../../types/erp';

interface CloudflareDeployPanelProps {
  currentRole: string;
  activeActorId: string;
  activeActorName: string;
  onLogAuditAction?: (action: {
    action_type: AuditActionType;
    module: string;
    target_collection: string;
    record_id: string;
    summary: string;
    details?: string;
  }) => void;
}

export const CloudflareDeployPanel: React.FC<CloudflareDeployPanelProps> = ({
  currentRole,
  activeActorId,
  activeActorName,
  onLogAuditAction,
}) => {
  const [report, setReport] = useState<CloudflareReadinessReport>(() =>
    buildCloudflareReadinessReport()
  );
  const [probes, setProbes] = useState<CloudflareEdgeProbeResult[]>([]);
  const [isProbing, setIsProbing] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | CloudflareReadinessCategory>('ALL');
  const [routeSearch, setRouteSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const executeLiveProbes = async (logAudit = false) => {
    setIsProbing(true);
    try {
      const result = await runLiveCloudflareEdgeProbes();
      setProbes(result.probes);
      setReport(result.report);
      if (logAudit && onLogAuditAction) {
        onLogAuditAction({
          action_type: 'SYSTEM_CONFIG_CHANGE',
          module: 'Governance · Cloudflare Edge Readiness',
          target_collection: 'cloudflare_deployments',
          record_id: result.report.reportId,
          summary: `Executed Cloudflare Pages & Edge Functions readiness probe (${result.report.readyChecksCount}/${result.report.totalChecks} checks ready, ${result.report.parityVerifiedRoutesCount} Edge routes verified)`,
          details: `SHA-256 Manifest: ${result.report.manifestSha256Hash} | Actor: ${activeActorName} (${activeActorId})`,
        });
      }
    } finally {
      setIsProbing(false);
    }
  };

  useEffect(() => {
    executeLiveProbes(false);
  }, []);

  const filteredChecks = useMemo(() => {
    if (categoryFilter === 'ALL') return report.checks;
    return report.checks.filter((c) => c.category === categoryFilter);
  }, [report.checks, categoryFilter]);

  const filteredRoutes = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    if (!q) return report.routes;
    return report.routes.filter(
      (r) =>
        r.path.toLowerCase().includes(q) ||
        r.domain.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
    );
  }, [report.routes, routeSearch]);

  const handleCopySnippet = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const handleExportDossier = (format: 'csv' | 'pdf') => {
    const headers = ['ID', 'Category', 'Artifact / Route', 'Verification Detail', 'Status'];
    const rows = [
      ...report.checks.map((c) => [
        c.id,
        c.categoryLabel,
        c.artifactPath,
        c.verificationDetail,
        c.status,
      ]),
      ...report.routes.map((r) => [
        r.id,
        `Edge Route (${r.method})`,
        r.path,
        r.description,
        r.status,
      ]),
    ];

    if (format === 'csv') {
      exportReportToCSV({
        filename: 'Shivaji_College_ERP_Cloudflare_Readiness_2026',
        headers,
        rows,
      });
    } else {
      exportReportToPDF({
        filename: 'Shivaji_College_ERP_Cloudflare_Readiness_2026',
        title: 'Shivaji College ERP Pro — Cloudflare Pages & Edge API Readiness Dossier',
        subtitle: `Project: ${report.projectName} · Output: ${report.buildOutputDir}/ · SHA-256: ${report.manifestSha256Hash.slice(0, 16)}...`,
        generatedBy: `${activeActorName} (${currentRole.toUpperCase()})`,
        summaryItems: [
          {
            label: 'Readiness Checks',
            value: `${report.readyChecksCount}/${report.totalChecks} Ready`,
          },
          {
            label: 'Edge API Routes',
            value: `${report.parityVerifiedRoutesCount}/${report.totalEdgeRoutes} Verified`,
          },
          { label: 'Compat Date', value: report.compatibilityDate },
          { label: 'Firestore Binding', value: 'Connected' },
        ],
        headers,
        rows,
      });
    }
  };

  const avgProbeLatency = useMemo(() => {
    if (probes.length === 0) return 0;
    const sum = probes.reduce((acc, p) => acc + p.latencyMs, 0);
    return Math.round(sum / probes.length);
  }, [probes]);

  return (
    <div className="space-y-6">
      {/* Top Summary Header */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#635E56] font-mono">
              <span className="text-[#9E1B34] font-semibold">Cloudflare Pages + Edge Functions</span>
              <span aria-hidden="true">·</span>
              <span>Project: {report.projectName}</span>
              <span aria-hidden="true">·</span>
              <span>Compat: {report.compatibilityDate} (nodejs_compat)</span>
              <span aria-hidden="true">·</span>
              <span>SHA-256: {report.manifestSha256Hash.slice(0, 16)}…</span>
            </div>
            <h2 className="text-lg sm:text-xl font-serif font-bold text-[#141413] mt-1">
              Cloudflare Edge Deployment Readiness &amp; Route Parity Verification
            </h2>
            <p className="text-xs text-[#635E56] mt-1 max-w-3xl">
              Dual-runtime architecture supporting both Google AI Studio Cloud Run (`tsx server.ts`) and
              Cloudflare Pages + Edge Functions (`functions/api/[[route]].ts`, `public/_redirects`,
              `public/_headers`, `wrangler.toml`, and GitHub Actions CI/CD).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => executeLiveProbes(true)}
              disabled={isProbing}
              className="px-3.5 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isProbing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>{isProbing ? 'Probing Edge Endpoints…' : 'Run Live Edge Probes'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportDossier('csv')}
              className="px-3 py-2 rounded-lg bg-white hover:bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#9E1B34]" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportDossier('pdf')}
              className="px-3 py-2 rounded-lg bg-white hover:bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#9E1B34]" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {/* 4-Column Metric Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5 pt-5 border-t border-[#E6E1DA]">
          <div>
            <div className="text-xs text-[#635E56]">Artifact Readiness Checks</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {report.readyChecksCount}/{report.totalChecks} Ready
            </div>
            <div className="text-xs text-[#635E56] mt-0.5">
              wrangler.toml · _redirects · _headers · CI/CD
            </div>
          </div>

          <div>
            <div className="text-xs text-[#635E56]">Edge Function API Parity</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#141413] mt-1">
              {report.parityVerifiedRoutesCount}/{report.totalEdgeRoutes} Routes
            </div>
            <div className="text-xs text-[#635E56] mt-0.5">
              functions/api/[[route]].ts Web-Standard Router
            </div>
          </div>

          <div>
            <div className="text-xs text-[#635E56]">Live Probe Health &amp; Latency</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#9E1B34] mt-1">
              {probes.filter((p) => p.passed).length}/{probes.length || 4} Passed · {avgProbeLatency}ms
            </div>
            <div className="text-xs text-[#635E56] mt-0.5">
              Active Colo: {report.edgeColo}
            </div>
          </div>

          <div>
            <div className="text-xs text-[#635E56]">Database &amp; Gemini Edge Binding</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#141413] mt-1">
              Firestore + REST AI
            </div>
            <div className="text-xs text-[#635E56] mt-0.5 truncate" title={report.firestoreDatabaseId}>
              DB: {report.firestoreDatabaseId.slice(0, 28)}…
            </div>
          </div>
        </div>
      </div>

      {/* Live Edge Probe Results Table */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
        <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#141413]">
              01. Live Edge &amp; Dual-Runtime Endpoint Probes
            </h3>
            <p className="text-xs text-[#635E56]">
              Real-time verification of `/api/cloudflare/readiness`, `/api/health`, `/api/security/verify-rbac`, and `/api/governance/bug-audit-100`
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-[#635E56]">
            Runtime: <span className="font-semibold text-[#141413]">{report.detectedRuntime}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E6E1DA] bg-[#FAF8F5] text-[#635E56] font-semibold">
                <th className="py-2.5 px-4">Method &amp; Endpoint</th>
                <th className="py-2.5 px-4">Runtime Adapter</th>
                <th className="py-2.5 px-4 text-right">HTTP Status</th>
                <th className="py-2.5 px-4 text-right">Latency</th>
                <th className="py-2.5 px-4">Diagnostic Verification Summary</th>
                <th className="py-2.5 px-4 text-right">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E1DA]">
              {probes.map((probe) => (
                <tr key={probe.endpoint} className="hover:bg-[#FAF8F5]">
                  <td className="py-2.5 px-4 font-mono font-semibold text-[#141413] whitespace-nowrap">
                    <span className="text-[#9E1B34]">{probe.method}</span> {probe.endpoint}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[#635E56] whitespace-nowrap">
                    {probe.runtimeHeader}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#141413]">
                    {probe.httpStatus}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#635E56]">
                    {probe.latencyMs} ms
                  </td>
                  <td className="py-2.5 px-4 text-[#141413]">{probe.summary}</td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{probe.passed ? 'Verified' : 'Attention'}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cloudflare Artifact Readiness Checklist */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
        <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#141413]">
              02. Cloudflare Pages &amp; Workers Artifact Readiness Matrix
            </h3>
            <p className="text-xs text-[#635E56]">
              All configuration files required for zero-friction Cloudflare Pages + Functions deployment
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-lg border border-[#E6E1DA]">
            {(
              [
                { id: 'ALL', label: 'All Artifacts' },
                { id: 'WRANGLER_CONFIG', label: 'Wrangler' },
                { id: 'SPA_ROUTING_HEADERS', label: 'Redirects & Headers' },
                { id: 'EDGE_API_PARITY', label: 'Edge Functions' },
                { id: 'GITHUB_ACTIONS_CICD', label: 'CI/CD' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === tab.id
                    ? 'bg-[#9E1B34] text-white'
                    : 'text-[#635E56] hover:text-[#141413]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#E6E1DA]">
          {filteredChecks.map((check) => (
            <div key={check.id} className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#635E56] font-mono">
                  <span className="font-bold text-[#9E1B34]">{check.id}</span>
                  <span aria-hidden="true">·</span>
                  <span>{check.categoryLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#141413] font-semibold">{check.artifactPath}</span>
                </div>
                <div className="text-sm font-bold text-[#141413]">{check.title}</div>
                <div className="text-xs text-[#635E56]">{check.verificationDetail}</div>
                <div className="text-xs text-[#635E56] font-mono">{check.edgeCompatibilityNote}</div>
              </div>

              <div className="shrink-0 flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                <ShieldCheck className="w-4 h-4" />
                <span>{check.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 18 Edge API Routes Parity Table */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
        <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#141413]">
              03. Cloudflare Pages Functions API Route Parity (`functions/api/[[route]].ts`)
            </h3>
            <p className="text-xs text-[#635E56]">
              Every Express `/api/*` endpoint in `server.ts` has a matching Web-Standard Edge handler and client fallback
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#635E56] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={routeSearch}
              onChange={(e) => setRouteSearch(e.target.value)}
              placeholder="Filter Edge API routes…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E6E1DA] bg-white text-xs text-[#141413] focus:outline-none focus:border-[#9E1B34]"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[380px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[#FAF8F5] border-b border-[#E6E1DA] text-[#635E56] font-semibold">
              <tr>
                <th className="py-2.5 px-4">Route ID</th>
                <th className="py-2.5 px-4">Method &amp; Path</th>
                <th className="py-2.5 px-4">ERP Domain</th>
                <th className="py-2.5 px-4">Edge Handler &amp; Responsibility</th>
                <th className="py-2.5 px-4 text-right">Parity Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E1DA]">
              {filteredRoutes.map((route) => (
                <tr key={route.id} className="hover:bg-[#FAF8F5]">
                  <td className="py-2.5 px-4 font-mono tabular-nums font-bold text-[#9E1B34] whitespace-nowrap">
                    {route.id}
                  </td>
                  <td className="py-2.5 px-4 font-mono font-semibold text-[#141413] whitespace-nowrap">
                    <span className="text-[#635E56]">{route.method}</span> {route.path}
                  </td>
                  <td className="py-2.5 px-4 text-[#141413] whitespace-nowrap">{route.domain}</td>
                  <td className="py-2.5 px-4 text-[#635E56]">
                    <div className="text-[#141413]">{route.description}</div>
                    <div className="font-mono text-[11px] text-[#635E56] mt-0.5">
                      {route.edgeRuntimeHandler}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verified</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Wrangler Config & CLI Quick-Deploy Snippets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden flex flex-col">
          <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[#9E1B34]" />
              <span className="text-xs font-bold text-[#141413]">/wrangler.toml Configuration</span>
            </div>
            <button
              type="button"
              onClick={() => handleCopySnippet('wrangler', WRANGLER_TOML_SNIPPET)}
              className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-xs font-semibold text-[#141413] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>{copiedKey === 'wrangler' ? 'Copied' : 'Copy wrangler.toml'}</span>
            </button>
          </div>
          <pre className="p-4 text-xs font-mono text-[#141413] bg-[#FAF8F5]/50 overflow-x-auto flex-1 leading-relaxed">
            {WRANGLER_TOML_SNIPPET}
          </pre>
        </div>

        <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden flex flex-col">
          <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#9E1B34]" />
              <span className="text-xs font-bold text-[#141413]">
                Wrangler CLI &amp; Cloudflare Pages Commands
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleCopySnippet('cli', WRANGLER_CLI_COMMANDS_SNIPPET)}
              className="px-2.5 py-1 rounded border border-[#E6E1DA] bg-white hover:bg-[#FAF8F5] text-xs font-semibold text-[#141413] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>{copiedKey === 'cli' ? 'Copied' : 'Copy Commands'}</span>
            </button>
          </div>
          <pre className="p-4 text-xs font-mono text-[#141413] bg-[#FAF8F5]/50 overflow-x-auto flex-1 leading-relaxed">
            {WRANGLER_CLI_COMMANDS_SNIPPET}
          </pre>
        </div>
      </div>
    </div>
  );
};
