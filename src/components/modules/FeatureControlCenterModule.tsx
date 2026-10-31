/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Sliders,
  ShieldCheck,
  Search,
  Filter,
  Eye,
  EyeOff,
  Power,
  Lock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Download,
  History,
  ChevronDown,
  ChevronRight,
  Clock,
  Activity,
  Settings2,
  FileSpreadsheet,
  Printer,
  Save,
  X,
  Layers,
  Users,
  Sparkles,
  Check,
  ShieldAlert,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  FEATURE_CATEGORIES,
  FEATURE_ROLE_GROUPS,
  FeatureCategoryName,
  FeatureControlItem,
  FeatureRoleGroup,
  getChildFeatures,
  getDependentFeatures,
  isFeatureOperational,
  isFeatureVisibleForRole,
} from '../../services/featureControlRegistry';

interface StagedPatch {
  enabled?: boolean;
  visible?: boolean;
  roleVisibility?: Record<FeatureRoleGroup, boolean>;
  maintenanceUntil?: string | null;
}

export const FeatureControlCenterModule: React.FC = () => {
  const {
    currentRole,
    featureFlags,
    featureSnapshots,
    featureAuditLogs,
    moduleDiagnostics,
    configLoadFailed,
    setSimulateConfigLoadFailure,
    updateFeatureControls,
    resetModuleFeatures,
    restoreFeatureSnapshot,
    setPrintPreviewDoc,
  } = useERP();

  // Active sub-view tabs inside Feature Control Center
  const [activeTab, setActiveTab] = useState<'matrix' | 'role_preview' | 'diagnostics' | 'snapshots' | 'audit_logs'>('matrix');

  // Search, Filters & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FeatureCategoryName | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ENABLED' | 'DISABLED' | 'HIDDEN' | 'PROTECTED'>('ALL');
  const [roleFilter, setRoleFilter] = useState<FeatureRoleGroup | 'ALL'>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 18;

  // Expandable module categories (expanded by default)
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    FEATURE_CATEGORIES.forEach((cat) => {
      initial[cat] = true;
    });
    return initial;
  });

  // Staged multi-setting edit buffer (Save / Cancel workflow)
  const [stagedPatches, setStagedPatches] = useState<Record<string, StagedPatch>>({});

  // Confirmation Modal State
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [auditReason, setAuditReason] = useState('');
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Per-feature Configure Modal State
  const [configuringFeatureId, setConfiguringFeatureId] = useState<string | null>(null);
  const [maintenanceInput, setMaintenanceInput] = useState<string>('');

  // Role Preview Switcher State
  const [previewRoleGroup, setPreviewRoleGroup] = useState<FeatureRoleGroup>('student');

  // Bulk Role Selector for "Show All / Hide All for a Role"
  const [bulkTargetRole, setBulkTargetRole] = useState<FeatureRoleGroup>('student');

  // Compute effective merged flags (live featureFlags + stagedPatches)
  const effectiveFlags = useMemo(() => {
    const next: Record<string, FeatureControlItem> = {};
    Object.values(featureFlags).forEach((item) => {
      const patch = stagedPatches[item.id];
      if (!patch) {
        next[item.id] = item;
      } else {
        next[item.id] = {
          ...item,
          enabled: patch.enabled !== undefined ? patch.enabled : item.enabled,
          visible: patch.visible !== undefined ? patch.visible : item.visible,
          roleVisibility: patch.roleVisibility ? { ...patch.roleVisibility } : { ...item.roleVisibility },
          maintenanceUntil: patch.maintenanceUntil !== undefined ? patch.maintenanceUntil : item.maintenanceUntil,
        };
      }
    });
    return next;
  }, [featureFlags, stagedPatches]);

  const stagedFeatureIds = Object.keys(stagedPatches);
  const hasStagedChanges = stagedFeatureIds.length > 0;

  // Calculate live dependency & child cascade warnings for staged changes
  const stagedImpactSummary = useMemo(() => {
    const disabledParents: FeatureControlItem[] = [];
    const cascadedChildren: FeatureControlItem[] = [];
    const criticalDisables: FeatureControlItem[] = [];

    stagedFeatureIds.forEach((fid) => {
      const orig = featureFlags[fid];
      const eff = effectiveFlags[fid];
      if (!orig || !eff) return;

      if (orig.enabled && !eff.enabled) {
        if (eff.isModuleParent) {
          disabledParents.push(eff);
          const children = getChildFeatures(fid, effectiveFlags);
          children.forEach((ch) => {
            if (!cascadedChildren.some((c) => c.id === ch.id)) {
              cascadedChildren.push(ch);
            }
          });
        }
        if (eff.isCritical || eff.isModuleParent) {
          criticalDisables.push(eff);
        }
        const deps = getDependentFeatures(fid, effectiveFlags);
        deps.forEach((dep) => {
          if (!cascadedChildren.some((c) => c.id === dep.id)) {
            cascadedChildren.push(dep);
          }
        });
      }
    });

    return {
      disabledParents,
      cascadedChildren,
      criticalDisables,
      requiresMandatoryReason: criticalDisables.length > 0 || disabledParents.length > 0,
    };
  }, [stagedFeatureIds, featureFlags, effectiveFlags]);

  // Stage a change for a feature (including parent -> child cascade preview)
  const stageFeatureChange = (featureId: string, patch: Partial<StagedPatch>) => {
    const currentItem = effectiveFlags[featureId];
    if (!currentItem || currentItem.isProtectedCore) return;

    // Prevent enabling a child feature while its parent module is disabled
    if (patch.enabled === true && currentItem.parentId) {
      const parentItem = effectiveFlags[currentItem.parentId];
      if (parentItem && !parentItem.enabled) {
        // Automatically stage enabling the parent module as well so it's never orphaned
        setStagedPatches((prev) => ({
          ...prev,
          [currentItem.parentId!]: {
            ...prev[currentItem.parentId!],
            enabled: true,
          },
          [featureId]: {
            ...prev[featureId],
            ...patch,
          },
        }));
        return;
      }
    }

    setStagedPatches((prev) => {
      const next = { ...prev };
      const mergedPatch: StagedPatch = {
        ...next[featureId],
        ...patch,
      };
      next[featureId] = mergedPatch;

      // If disabling a parent module, cascade disable to its non-protected child features in staged preview
      if (patch.enabled === false && currentItem.isModuleParent) {
        const children = getChildFeatures(featureId, effectiveFlags);
        children.forEach((ch) => {
          if (!ch.isProtectedCore) {
            next[ch.id] = {
              ...next[ch.id],
              enabled: false,
            };
          }
        });
      }

      return next;
    });
  };

  const toggleRoleVisibilityStaged = (featureId: string, roleGroup: FeatureRoleGroup) => {
    const item = effectiveFlags[featureId];
    if (!item || item.isProtectedCore) return;
    // Never grant visibility to a role outside allowedRoles
    if (!item.allowedRoles.includes(roleGroup)) return;

    const nextRoleVis: Record<FeatureRoleGroup, boolean> = {
      ...item.roleVisibility,
      [roleGroup]: !item.roleVisibility[roleGroup],
    };
    stageFeatureChange(featureId, { roleVisibility: nextRoleVis });
  };

  const cancelStagedChanges = () => {
    setStagedPatches({});
    setAuditReason('');
    setSnapshotLabel('');
    setModalError(null);
  };

  const handleOpenSaveConfirmation = () => {
    setModalError(null);
    setIsConfirmModalOpen(true);
  };

  const handleCommitStagedChanges = async () => {
    if (stagedImpactSummary.requiresMandatoryReason && auditReason.trim().length < 5) {
      setModalError(
        'A mandatory governance audit reason (at least 5 characters) is required when disabling a parent module or critical workflow.'
      );
      return;
    }

    setIsSaving(true);
    setModalError(null);

    const updates = Object.entries(stagedPatches).map(([featureId, patch]) => ({
      featureId,
      enabled: patch.enabled,
      visible: patch.visible,
      roleVisibility: patch.roleVisibility,
      maintenanceUntil: patch.maintenanceUntil,
    }));

    const result = await updateFeatureControls({
      updates,
      reason: auditReason.trim() || `Super Admin updated ${updates.length} feature setting(s)`,
      createSnapshotLabel: snapshotLabel.trim() || undefined,
    });

    setIsSaving(false);
    if (result.success) {
      setStagedPatches({});
      setAuditReason('');
      setSnapshotLabel('');
      setIsConfirmModalOpen(false);
    } else {
      setModalError(result.message);
    }
  };

  // Direct quick toggle with confirmation for critical/parent disables
  const handleQuickActionToggle = (item: FeatureControlItem, mode: 'enable' | 'disable') => {
    if (item.isProtectedCore) return;
    const targetEnabled = mode === 'enable';
    stageFeatureChange(item.id, { enabled: targetEnabled });
  };

  // Bulk Module Actions
  const handleBulkModuleEnableDisable = (category: FeatureCategoryName | 'ALL', enable: boolean) => {
    const targets = Object.values(effectiveFlags).filter(
      (f) => !f.isProtectedCore && (category === 'ALL' || f.category === category)
    );
    setStagedPatches((prev) => {
      const next = { ...prev };
      targets.forEach((t) => {
        next[t.id] = {
          ...next[t.id],
          enabled: enable,
        };
      });
      return next;
    });
  };

  const handleBulkRoleShowHide = (roleGroup: FeatureRoleGroup, show: boolean) => {
    const targets = Object.values(effectiveFlags).filter(
      (f) =>
        !f.isProtectedCore &&
        (selectedCategory === 'ALL' || f.category === selectedCategory) &&
        f.allowedRoles.includes(roleGroup)
    );
    setStagedPatches((prev) => {
      const next = { ...prev };
      targets.forEach((t) => {
        const currentRoleVis = next[t.id]?.roleVisibility || t.roleVisibility;
        next[t.id] = {
          ...next[t.id],
          roleVisibility: {
            ...currentRoleVis,
            [roleGroup]: show,
          },
        };
      });
      return next;
    });
  };

  // Filtered and sorted features
  const allFeaturesList = useMemo(() => {
    return Object.values(effectiveFlags).sort((a, b) => {
      const catDiff = FEATURE_CATEGORIES.indexOf(a.category) - FEATURE_CATEGORIES.indexOf(b.category);
      if (catDiff !== 0) return catDiff;
      if (a.isModuleParent && !b.isModuleParent) return -1;
      if (!a.isModuleParent && b.isModuleParent) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [effectiveFlags]);

  const filteredFeatures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allFeaturesList.filter((item) => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (q) {
        const matchesText =
          item.name.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q);
        if (!matchesText) return false;
      }
      const operational = isFeatureOperational(item.id, effectiveFlags);
      if (statusFilter === 'ENABLED' && !operational) return false;
      if (statusFilter === 'DISABLED' && operational) return false;
      if (statusFilter === 'HIDDEN' && item.visible && Object.entries(item.roleVisibility).every(([r, v]) => !item.allowedRoles.includes(r as FeatureRoleGroup) || v)) {
        return false;
      }
      if (statusFilter === 'PROTECTED' && !item.isProtectedCore) return false;
      if (roleFilter !== 'ALL' && !item.allowedRoles.includes(roleFilter)) return false;
      return true;
    });
  }, [allFeaturesList, searchQuery, selectedCategory, statusFilter, roleFilter, effectiveFlags]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredFeatures.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedFeatures = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredFeatures.slice(start, start + pageSize);
  }, [filteredFeatures, safePage]);

  // Group paginated features by category
  const groupedByCategory = useMemo(() => {
    const map = new Map<FeatureCategoryName, FeatureControlItem[]>();
    paginatedFeatures.forEach((item) => {
      const existing = map.get(item.category) || [];
      existing.push(item);
      map.set(item.category, existing);
    });
    return Array.from(map.entries());
  }, [paginatedFeatures]);

  // Summary KPIs
  const summaryStats = useMemo(() => {
    const total = allFeaturesList.length;
    const modulesCount = allFeaturesList.filter((f) => f.isModuleParent).length;
    const enabledCount = allFeaturesList.filter((f) => isFeatureOperational(f.id, effectiveFlags)).length;
    const disabledCount = total - enabledCount;
    const hiddenCount = allFeaturesList.filter(
      (f) =>
        !f.visible ||
        f.allowedRoles.some((r) => f.roleVisibility[r] === false)
    ).length;
    const healthyDiagnostics = moduleDiagnostics.filter((d) => d.status === 'Healthy').length;
    return { total, modulesCount, enabledCount, disabledCount, hiddenCount, healthyDiagnostics };
  }, [allFeaturesList, effectiveFlags, moduleDiagnostics]);

  // Export Feature Configuration Matrix as CSV
  const handleExportMatrixCSV = () => {
    const headers = [
      'Feature ID',
      'Category',
      'Feature Name',
      'Hierarchy',
      'Operational Status',
      'Global Visibility',
      'Student Visible',
      'Professor Visible',
      'Admin Visible',
      'Principal Visible',
      'Super Admin Visible',
      'Protected Core',
      'Last Updated By',
      'Last Updated At',
    ];
    const rows = allFeaturesList.map((f) => [
      f.id,
      `"${f.category}"`,
      `"${f.name.replace(/"/g, '""')}"`,
      f.isModuleParent ? 'Parent Module' : `Option (Parent: ${f.parentId || 'None'})`,
      isFeatureOperational(f.id, effectiveFlags) ? 'Enabled' : 'Disabled',
      f.visible ? 'Visible' : 'Hidden',
      f.allowedRoles.includes('student') ? (f.roleVisibility.student ? 'Yes' : 'Hidden') : 'N/A (RBAC)',
      f.allowedRoles.includes('professor') ? (f.roleVisibility.professor ? 'Yes' : 'Hidden') : 'N/A (RBAC)',
      f.allowedRoles.includes('admin') ? (f.roleVisibility.admin ? 'Yes' : 'Hidden') : 'N/A (RBAC)',
      f.allowedRoles.includes('principal') ? (f.roleVisibility.principal ? 'Yes' : 'Hidden') : 'N/A (RBAC)',
      f.allowedRoles.includes('super_admin') ? (f.roleVisibility.super_admin ? 'Yes' : 'Hidden') : 'N/A (RBAC)',
      f.isProtectedCore ? 'Yes (Locked)' : 'No',
      `"${f.lastUpdatedBy}"`,
      f.lastUpdatedAt,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shivaji_erp_feature_control_matrix_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export Audit Logs as CSV
  const handleExportAuditCSV = () => {
    const headers = ['Audit ID', 'Timestamp', 'Actor', 'Email', 'Action Type', 'Reason', 'Summary'];
    const rows = featureAuditLogs.map((log) => [
      log.id,
      log.timestamp,
      `"${log.actorName} (${log.actorId})"`,
      log.actorEmail,
      log.actionType,
      `"${(log.reason || '').replace(/"/g, '""')}"`,
      `"${(log.summary || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shivaji_erp_feature_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Print / PDF Export via PrintPreviewModal
  const handleExportMatrixPDF = () => {
    setPrintPreviewDoc({
      type: 'Official Circular',
      data: {
        reference_no: `SHIVAJI/SUPER-ADMIN/FCC/${new Date().getFullYear()}`,
        title: 'Super Admin Feature Control Center — Authoritative Governance Matrix',
        department: 'Office of the Super Administrator • Shivaji College (University of Delhi)',
        published_date: new Date().toISOString().slice(0, 10),
        effective_date: new Date().toISOString().slice(0, 10),
        priority: 'critical',
        issued_by: 'Samarthjais07@gmail.com (DU-SUPER-ADMIN-01)',
        signatory_designation: 'Chief University ERP Super Administrator',
        body: `Summary: ${summaryStats.enabledCount}/${summaryStats.total} Features Operational across ${summaryStats.modulesCount} ERP Modules (${summaryStats.disabledCount} Disabled, ${summaryStats.hiddenCount} Role-Scoped/Hidden).\n\n${allFeaturesList
          .map(
            (f) =>
              `• [${f.category}] ${f.name} (${f.id}): Status=${
                isFeatureOperational(f.id, effectiveFlags) ? 'ENABLED' : 'DISABLED'
              } | GlobalVisibility=${f.visible ? 'VISIBLE' : 'HIDDEN'} | UpdatedBy=${f.lastUpdatedBy}`
          )
          .join('\n')}`,
      },
    });
  };

  if (currentRole !== 'super_admin') {
    return (
      <div className="p-8 max-w-3xl mx-auto">
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/90 dark:bg-rose-950/40 p-6 flex items-start gap-4">
          <ShieldAlert className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Super Admin Exclusive Governance Workspace
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              Only the authenticated Super Administrator can view or modify global ERP feature flags and role visibility matrices.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const configuringItem = configuringFeatureId ? effectiveFlags[configuringFeatureId] : null;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* Executive Header */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl module-accent-bg flex items-center justify-center text-white shadow-sm shrink-0">
              <Sliders className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-slate-900 text-white dark:bg-amber-500/20 dark:text-amber-300">
                  Super Admin Governance
                </span>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                  Real-Time Firestore & Backend Enforced
                </span>
                {configLoadFailed && (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300">
                    FAIL-CLOSED DRILL ACTIVE (503)
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1">
                Super Admin Feature Control Center
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                Dynamically enable, disable, show, or hide all 21 ERP module categories and granular sub-features across Student, Professor, Admin, Principal, and Super Admin roles without code changes or redeployment.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportMatrixCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Export Matrix CSV
            </button>
            <button
              type="button"
              onClick={handleExportMatrixPDF}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-indigo-600" />
              Export PDF Report
            </button>
            <button
              type="button"
              onClick={() => resetModuleFeatures(selectedCategory, `Super Admin reset ${selectedCategory} to defaults`)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100/80 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset {selectedCategory === 'ALL' ? 'All Modules' : 'Selected Module'}
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
          <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/50 p-3.5 border border-slate-200/60 dark:border-slate-700/60">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Registered Controls
              </span>
              <Layers className="w-4 h-4 text-slate-500" />
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
              {summaryStats.total}{' '}
              <span className="text-xs font-normal text-slate-500">({summaryStats.modulesCount} modules)</span>
            </div>
          </div>

          <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5 border border-emerald-200/60 dark:border-emerald-900/50">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Operational (Enabled)
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-xl font-bold text-emerald-800 dark:text-emerald-300 mt-1 tabular-nums">
              {summaryStats.enabledCount}{' '}
              <span className="text-xs font-normal text-emerald-600/80">
                ({summaryStats.disabledCount} disabled)
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50/60 dark:bg-amber-950/20 p-3.5 border border-amber-200/60 dark:border-amber-900/50">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Role-Scoped / Hidden
              </span>
              <EyeOff className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-xl font-bold text-amber-800 dark:text-amber-300 mt-1 tabular-nums">
              {summaryStats.hiddenCount}{' '}
              <span className="text-xs font-normal text-amber-700/80">visibility rules</span>
            </div>
          </div>

          <div className="rounded-xl bg-indigo-50/60 dark:bg-indigo-950/20 p-3.5 border border-indigo-200/60 dark:border-indigo-900/50">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                Runtime Diagnostics
              </span>
              <Activity className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-xl font-bold text-indigo-800 dark:text-indigo-300 mt-1 tabular-nums">
              {summaryStats.healthyDiagnostics}/{moduleDiagnostics.length}{' '}
              <span className="text-xs font-normal text-indigo-600/80">Modules Healthy</span>
            </div>
          </div>
        </div>

        {/* Navigation Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
          {[
            { id: 'matrix', label: 'Feature Control Matrix (21 Modules)', icon: Sliders },
            { id: 'role_preview', label: 'Role Visibility Matrix Preview', icon: Users },
            { id: 'diagnostics', label: 'Exhaustive Module Runtime Diagnostics', icon: Activity },
            { id: 'snapshots', label: `Version Snapshots & Rollback (${featureSnapshots.length})`, icon: RotateCcw },
            { id: 'audit_logs', label: `Feature Change Audit Trail (${featureAuditLogs.length})`, icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? 'module-accent-bg text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Staged Changes Sticky Bar (Save & Cancel Controls) */}
      {hasStagedChanges && (
        <div className="sticky top-2 z-30 rounded-2xl border-2 border-amber-400 dark:border-amber-500/80 bg-amber-50/95 dark:bg-slate-900/95 backdrop-blur-md p-4 shadow-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  {stagedFeatureIds.length} Unsaved Feature Configuration Change(s) Staged
                </span>
                {stagedImpactSummary.cascadedChildren.length > 0 && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
                    Impacts {stagedImpactSummary.cascadedChildren.length} Dependent Child Option(s)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Review your staged Enabled/Disabled and Role Visibility changes below. Click <strong>Save & Apply</strong> to enforce across backend APIs and active sessions, or <strong>Cancel</strong> to discard.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={cancelStagedChanges}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
            <button
              type="button"
              onClick={handleOpenSaveConfirmation}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white dark:bg-amber-500 dark:hover:bg-amber-400 dark:text-slate-950 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              Save & Apply ({stagedFeatureIds.length})
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: FEATURE CONTROL MATRIX */}
      {activeTab === 'matrix' && (
        <div className="space-y-4">
          {/* Search, Filter & Bulk Controls Bar */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 shadow-sm">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search module, feature name, ID, or description..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-amber-500"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value as any);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">All 21 ERP Module Categories</option>
                  {FEATURE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as any);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">All Feature Statuses</option>
                  <option value="ENABLED">Operational (Enabled Only)</option>
                  <option value="DISABLED">Disabled (Globally or by Parent)</option>
                  <option value="HIDDEN">Hidden (Global or Role-Scoped)</option>
                  <option value="PROTECTED">Protected Core Guardrails</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value as any);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">All Roles</option>
                  {FEATURE_ROLE_GROUPS.map((rg) => (
                    <option key={rg.id} value={rg.id}>
                      Available for: {rg.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Bulk Module & Role Operations Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
                  Bulk Module Controls ({selectedCategory === 'ALL' ? 'All Modules' : selectedCategory}):
                </span>
                <button
                  type="button"
                  onClick={() => handleBulkModuleEnableDisable(selectedCategory, true)}
                  className="px-2.5 py-1 rounded-lg font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100"
                >
                  Enable All in Scope
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkModuleEnableDisable(selectedCategory, false)}
                  className="px-2.5 py-1 rounded-lg font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 hover:bg-rose-100"
                >
                  Disable All in Scope
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
                  Bulk Role Visibility:
                </span>
                <select
                  value={bulkTargetRole}
                  onChange={(e) => setBulkTargetRole(e.target.value as FeatureRoleGroup)}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {FEATURE_ROLE_GROUPS.map((rg) => (
                    <option key={rg.id} value={rg.id}>
                      {rg.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleBulkRoleShowHide(bulkTargetRole, true)}
                  className="px-2.5 py-1 rounded-lg font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100"
                >
                  Show All for {FEATURE_ROLE_GROUPS.find((r) => r.id === bulkTargetRole)?.shortLabel}
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkRoleShowHide(bulkTargetRole, false)}
                  className="px-2.5 py-1 rounded-lg font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200"
                >
                  Hide All for {FEATURE_ROLE_GROUPS.find((r) => r.id === bulkTargetRole)?.shortLabel}
                </button>
              </div>
            </div>
          </div>

          {/* Searchable Organised Feature Control Table */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4 min-w-[260px]">Module / Feature Name</th>
                    <th className="py-3.5 px-3 min-w-[220px]">Description</th>
                    <th className="py-3.5 px-3 min-w-[175px]">Feature Status</th>
                    <th className="py-3.5 px-3 min-w-[155px]">Visibility</th>
                    <th className="py-3.5 px-3 min-w-[250px]">
                      Available For (Student / Prof / Admin / Prin / Super)
                    </th>
                    <th className="py-3.5 px-3 min-w-[140px]">Last Updated By</th>
                    <th className="py-3.5 px-3 min-w-[130px]">Last Updated At</th>
                    <th className="py-3.5 px-4 text-right min-w-[180px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {groupedByCategory.map(([category, items]) => {
                    const isExpanded = expandedCategories[category] ?? true;
                    const parentItem = items.find((i) => i.isModuleParent) || Object.values(effectiveFlags).find((i) => i.category === category && i.isModuleParent);
                    const parentOperational = parentItem ? isFeatureOperational(parentItem.id, effectiveFlags) : true;

                    return (
                      <React.Fragment key={category}>
                        {/* Expandable Module Category Header Row */}
                        <tr className="bg-slate-100/80 dark:bg-slate-800/90 border-y border-slate-200/80 dark:border-slate-700/80">
                          <td colSpan={8} className="py-2.5 px-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedCategories((prev) => ({
                                    ...prev,
                                    [category]: !isExpanded,
                                  }))
                                }
                                className="inline-flex items-center gap-2 font-bold text-slate-900 dark:text-white text-xs hover:opacity-80"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4 text-slate-500" />
                                ) : (
                                  <ChevronRight className="w-4 h-4 text-slate-500" />
                                )}
                                <span>{category}</span>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                  {items.length} control(s)
                                </span>
                                {!parentOperational && (
                                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
                                    Entire Module Globally Disabled
                                  </span>
                                )}
                              </button>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleBulkModuleEnableDisable(category, true)}
                                  className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                                >
                                  Enable Category
                                </button>
                                <span className="text-slate-300 dark:text-slate-700">•</span>
                                <button
                                  type="button"
                                  onClick={() => handleBulkModuleEnableDisable(category, false)}
                                  className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 hover:underline"
                                >
                                  Disable Category
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>

                        {/* Feature Rows within Category */}
                        {isExpanded &&
                          items.map((item) => {
                            const isStaged = Boolean(stagedPatches[item.id]);
                            const operational = isFeatureOperational(item.id, effectiveFlags);
                            const parentDisabled =
                              item.parentId && effectiveFlags[item.parentId] && !effectiveFlags[item.parentId].enabled;
                            const hiddenFromSomeRoles = item.allowedRoles.some(
                              (r) => item.roleVisibility[r] === false
                            );

                            return (
                              <tr
                                key={item.id}
                                className={`transition-colors ${
                                  isStaged
                                    ? 'bg-amber-50/60 dark:bg-amber-950/20'
                                    : item.isModuleParent
                                    ? 'bg-slate-50/40 dark:bg-slate-900/40'
                                    : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                                }`}
                              >
                                {/* 1. Module / Feature Name */}
                                <td className="py-3.5 px-4 align-top">
                                  <div className={item.isModuleParent ? '' : 'pl-5 border-l-2 border-slate-200 dark:border-slate-700'}>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={`font-bold ${
                                          item.isModuleParent
                                            ? 'text-slate-900 dark:text-white text-xs'
                                            : 'text-slate-800 dark:text-slate-200 text-xs'
                                        }`}
                                      >
                                        {item.name}
                                      </span>
                                      {item.isModuleParent && (
                                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                                          Parent Module
                                        </span>
                                      )}
                                      {item.isProtectedCore && (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-900 text-white dark:bg-amber-500/20 dark:text-amber-300">
                                          <Lock className="w-2.5 h-2.5" />
                                          Protected Core
                                        </span>
                                      )}
                                      {isStaged && (
                                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 dark:bg-amber-500/30 dark:text-amber-200">
                                          Unsaved Edit
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
                                      {item.id}
                                    </div>
                                    {item.dependsOn && item.dependsOn.length > 0 && (
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                                        Depends on: <span className="font-mono">{item.dependsOn.join(', ')}</span>
                                      </div>
                                    )}
                                  </div>
                                </td>

                                {/* 2. Description */}
                                <td className="py-3.5 px-3 align-top text-slate-600 dark:text-slate-300 leading-relaxed">
                                  {item.description}
                                </td>

                                {/* 3. Feature Status: Enabled / Disabled + Clear Distinction Badge */}
                                <td className="py-3.5 px-3 align-top">
                                  <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={item.isProtectedCore}
                                        onClick={() => stageFeatureChange(item.id, { enabled: !item.enabled })}
                                        aria-label={`Toggle ${item.name} operational status`}
                                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                          operational
                                            ? 'bg-emerald-600'
                                            : 'bg-slate-300 dark:bg-slate-700'
                                        } ${item.isProtectedCore ? 'opacity-60 cursor-not-allowed' : ''}`}
                                      >
                                        <span
                                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                            operational ? 'translate-x-4' : 'translate-x-0'
                                          }`}
                                        />
                                      </button>
                                      <span
                                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md ${
                                          operational
                                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60'
                                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60'
                                        }`}
                                      >
                                        <Power className="w-3 h-3" />
                                        {operational ? 'Enabled' : 'Disabled'}
                                      </span>
                                    </div>

                                    {/* Clear distinction between Globally Disabled vs Parent Disabled vs Merely Hidden */}
                                    {!operational ? (
                                      <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                                        {parentDisabled
                                          ? 'Blocked by Disabled Parent Module'
                                          : 'Globally Disabled (API & Rules Blocked)'}
                                      </span>
                                    ) : !item.visible || hiddenFromSomeRoles ? (
                                      <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                        Operational, but Hidden from UI/Roles
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                        Operational & Active
                                      </span>
                                    )}

                                    {item.maintenanceUntil && (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-1.5 py-0.5 rounded">
                                        <Clock className="w-2.5 h-2.5" />
                                        Auto-reenable: {new Date(item.maintenanceUntil).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                {/* 4. Visibility: Visible / Hidden */}
                                <td className="py-3.5 px-3 align-top">
                                  <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={item.isProtectedCore}
                                        onClick={() => stageFeatureChange(item.id, { visible: !item.visible })}
                                        aria-label={`Toggle ${item.name} global visibility`}
                                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                          item.visible
                                            ? 'bg-indigo-600'
                                            : 'bg-slate-300 dark:bg-slate-700'
                                        } ${item.isProtectedCore ? 'opacity-60 cursor-not-allowed' : ''}`}
                                      >
                                        <span
                                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                            item.visible ? 'translate-x-4' : 'translate-x-0'
                                          }`}
                                        />
                                      </button>
                                      <span
                                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md ${
                                          item.visible
                                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60'
                                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                                        }`}
                                      >
                                        {item.visible ? (
                                          <>
                                            <Eye className="w-3 h-3" /> Visible
                                          </>
                                        ) : (
                                          <>
                                            <EyeOff className="w-3 h-3" /> Hidden
                                          </>
                                        )}
                                      </span>
                                    </div>
                                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                      {!item.visible
                                        ? 'Hidden from all menus'
                                        : hiddenFromSomeRoles
                                        ? 'Role-filtered visibility'
                                        : 'Visible to permitted roles'}
                                    </span>
                                  </div>
                                </td>

                                {/* 5. Available For: Student / Professor / Admin / Principal / Super Admin */}
                                <td className="py-3.5 px-3 align-top">
                                  <div className="flex flex-wrap gap-1">
                                    {FEATURE_ROLE_GROUPS.map((rg) => {
                                      const allowedByRBAC = item.allowedRoles.includes(rg.id);
                                      const visibleForRole = allowedByRBAC && item.visible && item.roleVisibility[rg.id];
                                      return (
                                        <button
                                          key={rg.id}
                                          type="button"
                                          disabled={!allowedByRBAC || item.isProtectedCore}
                                          onClick={() => toggleRoleVisibilityStaged(item.id, rg.id)}
                                          title={
                                            !allowedByRBAC
                                              ? `${rg.label} is not authorized by RBAC for this feature (visibility cannot grant permissions)`
                                              : `Click to ${
                                                  item.roleVisibility[rg.id] ? 'hide from' : 'show to'
                                                } ${rg.label}`
                                          }
                                          className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all border ${
                                            !allowedByRBAC
                                              ? 'bg-slate-100/60 dark:bg-slate-800/30 text-slate-300 dark:text-slate-600 border-slate-200/50 dark:border-slate-800 cursor-not-allowed line-through'
                                              : visibleForRole
                                              ? 'bg-slate-900 text-white dark:bg-amber-500/20 dark:text-amber-300 border-slate-900 dark:border-amber-500/40'
                                              : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                                          }`}
                                        >
                                          {rg.shortLabel}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </td>

                                {/* 6. Last Updated By */}
                                <td className="py-3.5 px-3 align-top text-slate-700 dark:text-slate-300 font-medium">
                                  <div className="truncate max-w-[140px]" title={item.lastUpdatedBy}>
                                    {item.lastUpdatedBy}
                                  </div>
                                </td>

                                {/* 7. Last Updated At */}
                                <td className="py-3.5 px-3 align-top text-slate-500 dark:text-slate-400 tabular-nums">
                                  {new Date(item.lastUpdatedAt).toLocaleString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </td>

                                {/* 8. Actions: Configure / Enable / Disable */}
                                <td className="py-3.5 px-4 align-top text-right">
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfiguringFeatureId(item.id);
                                        setMaintenanceInput(
                                          item.maintenanceUntil ? item.maintenanceUntil.slice(0, 16) : ''
                                        );
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                                    >
                                      <Settings2 className="w-3 h-3" />
                                      Configure
                                    </button>
                                    {!item.isProtectedCore && (
                                      <>
                                        {!operational ? (
                                          <button
                                            type="button"
                                            onClick={() => handleQuickActionToggle(item, 'enable')}
                                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white"
                                          >
                                            Enable
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => handleQuickActionToggle(item, 'disable')}
                                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white"
                                          >
                                            Disable
                                          </button>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-slate-600 dark:text-slate-400">
                Showing <strong>{paginatedFeatures.length}</strong> of <strong>{filteredFeatures.length}</strong> matching feature controls
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="px-2.5 font-semibold text-slate-700 dark:text-slate-300">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ROLE VISIBILITY MATRIX PREVIEW SWITCHER */}
      {activeTab === 'role_preview' && (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Role Visibility & Operational Access Inspector
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Simulate what each institutional role sees in their navigation and which actions are operational vs. hidden vs. RBAC-restricted.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FEATURE_ROLE_GROUPS.map((rg) => (
                <button
                  key={rg.id}
                  type="button"
                  onClick={() => setPreviewRoleGroup(rg.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    previewRoleGroup === rg.id
                      ? 'module-accent-bg text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Inspect: {rg.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURE_CATEGORIES.map((cat) => {
              const catItems = allFeaturesList.filter((f) => f.category === cat);
              return (
                <div
                  key={cat}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-slate-800/30 space-y-2.5"
                >
                  <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center justify-between">
                    <span>{cat}</span>
                    <span className="text-[10px] text-slate-400">{catItems.length} items</span>
                  </div>
                  <div className="space-y-1.5">
                    {catItems.map((item) => {
                      const allowedByRBAC = item.allowedRoles.includes(previewRoleGroup);
                      const visible = isFeatureVisibleForRole(item.id, previewRoleGroup, effectiveFlags);
                      const operational = isFeatureOperational(item.id, effectiveFlags);

                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800"
                        >
                          <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                            {item.name}
                          </span>
                          {!allowedByRBAC ? (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 shrink-0">
                              No RBAC Access
                            </span>
                          ) : !operational ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 shrink-0">
                              Disabled (503)
                            </span>
                          ) : visible ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 shrink-0">
                              Visible & Active
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 shrink-0">
                              Hidden from UI
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: EXHAUSTIVE MODULE RUNTIME DIAGNOSTICS */}
      {activeTab === 'diagnostics' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Exhaustive ERP Module Diagnostic & State Sync Pass
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Real-time inspection of authoritative Student records, Attendance sessions, Examination CBCS transcripts, Fee verification ledgers, and Fail-Closed resilience.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimulateConfigLoadFailure(!configLoadFailed)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                  configLoadFailed
                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                }`}
              >
                {configLoadFailed
                  ? 'Restore Normal Configuration Load'
                  : 'Run Fail-Closed Config Failure Drill (503)'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              {moduleDiagnostics.map((diag) => (
                <div
                  key={diag.moduleId}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-800/40 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">
                      {diag.moduleName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        diag.status === 'Healthy'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {diag.status} ({diag.checksPassed}/{diag.totalChecks} checks)
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{diag.details}</p>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                    <span>Null-Safety & State Sync: {diag.nullSafetyVerified ? 'Verified' : 'Attention'}</span>
                    <span>Checked: {new Date(diag.lastCheckedAt).toLocaleTimeString('en-IN')}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: VERSION SNAPSHOTS & ONE-CLICK ROLLBACK */}
      {activeTab === 'snapshots' && (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-sm">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Versioned Configuration Snapshots & One-Click Rollback
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Restore any historical feature control matrix checkpoint in one click with full audit logging.
            </p>
          </div>

          <div className="space-y-3">
            {featureSnapshots.map((snap) => {
              const snapEnabledCount = Object.values(snap.flags || {}).filter((f) => f.enabled).length;
              return (
                <div
                  key={snap.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/50 dark:bg-slate-800/30"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-white dark:bg-amber-500/20 dark:text-amber-300">
                        {snap.snapshotCode}
                      </span>
                      <span className="font-bold text-sm text-slate-900 dark:text-white">{snap.label}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Reason: {snap.reason} • Created by {snap.createdBy} on{' '}
                      {new Date(snap.createdAt).toLocaleString('en-IN')} ({snapEnabledCount} enabled features)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      restoreFeatureSnapshot(
                        snap.id,
                        `Super Admin rolled back feature matrix to ${snap.snapshotCode}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white dark:bg-amber-500 dark:text-slate-950 shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Snapshot
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: FEATURE CHANGE AUDIT TRAIL */}
      {activeTab === 'audit_logs' && (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Immutable Feature Control Audit Log
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Every toggle, visibility change, module reset, and snapshot restoration is recorded with before/after diffs.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportAuditCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              Export Audit Trail CSV
            </button>
          </div>

          {featureAuditLogs.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No feature control changes have been recorded in this session yet. Toggle any feature and click Save to log an entry.
            </div>
          ) : (
            <div className="space-y-3">
              {featureAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-slate-800/30 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300">
                        {log.actionType}
                      </span>
                      <span className="font-bold text-xs text-slate-900 dark:text-white">{log.summary}</span>
                    </div>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {new Date(log.timestamp).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <strong>Actor:</strong> {log.actorName} ({log.actorEmail}) • <strong>Reason:</strong> {log.reason}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: Per-Feature Configure Modal (Scheduled Maintenance & Role Matrix) */}
      {configuringItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {configuringItem.category}
                </span>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                  Configure: {configuringItem.name}
                </h3>
                <p className="text-xs font-mono text-slate-400">{configuringItem.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setConfiguringFeatureId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">{configuringItem.description}</p>

            {/* Scheduled Maintenance Window */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Scheduled Maintenance Window (Auto Re-Enable Timestamp)
              </label>
              <p className="text-[11px] text-slate-500">
                If disabled for temporary maintenance, set an optional timestamp when this feature should automatically become operational again.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="datetime-local"
                  value={maintenanceInput}
                  onChange={(e) => setMaintenanceInput(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    stageFeatureChange(configuringItem.id, {
                      maintenanceUntil: maintenanceInput ? new Date(maintenanceInput).toISOString() : null,
                    });
                    setConfiguringFeatureId(null);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950"
                >
                  Stage Schedule
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setConfiguringFeatureId(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Save & Apply Confirmation Dialog with Dependency Warnings & Mandatory Audit Reason */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Confirm Feature Control Matrix Update
                  </h3>
                  <p className="text-xs text-slate-500">
                    Applying {stagedFeatureIds.length} staged modification(s) to production governance state
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {stagedImpactSummary.cascadedChildren.length > 0 && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/40 p-3.5 text-xs space-y-1">
                <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  Dependency Cascade Warning ({stagedImpactSummary.cascadedChildren.length} child sub-features affected)
                </div>
                <p className="text-amber-800 dark:text-amber-300">
                  Disabling the selected parent module(s) automatically disables:
                </p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {stagedImpactSummary.cascadedChildren.map((ch) => (
                    <span
                      key={ch.id}
                      className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 text-[10px] font-semibold border border-amber-200 dark:border-amber-800"
                    >
                      {ch.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Governance Audit Reason{' '}
                  {stagedImpactSummary.requiresMandatoryReason && (
                    <span className="text-rose-600">* (Required when disabling modules/critical workflows)</span>
                  )}
                </label>
                <textarea
                  rows={2}
                  value={auditReason}
                  onChange={(e) => setAuditReason(e.target.value)}
                  placeholder="Enter official administrative reason for this feature control update..."
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Optional Version Snapshot Label
                </label>
                <input
                  type="text"
                  value={snapshotLabel}
                  onChange={(e) => setSnapshotLabel(e.target.value)}
                  placeholder="e.g., Pre-Semester Exam Window Configuration"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {modalError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                {modalError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700"
              >
                Back
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleCommitStagedChanges}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white dark:bg-amber-500 dark:text-slate-950"
              >
                <Check className="w-3.5 h-3.5" />
                {isSaving ? 'Applying...' : 'Confirm & Enforce'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
