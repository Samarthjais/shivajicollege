/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useERP } from '../../context/ERPContext';
import { MODULE_THEMES } from '../../config/moduleThemes';
import { ERPWorkspace } from '../../types/erp';
import {
  GraduationCap,
  Save,
  RotateCcw,
  Database,
  Check,
  Sun,
  Moon,
  Monitor,
  Palette,
  ArrowUpRight,
  Download,
  Upload,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';

export const SettingsModule: React.FC = () => {
  const {
    university,
    updateUniversity,
    exportInstitutionalBackup,
    restoreInstitutionalBackup,
    resetAllData,
    canEditOverall,
    currentRole,
    appearanceMode,
    setAppearanceMode,
    themeMode,
    activeModuleTheme,
    navigateToModuleSubTab,
  } = useERP();
  const [name, setName] = useState(university.name);
  const [campus, setCampus] = useState(university.campus);
  const [currentTerm, setCurrentTerm] = useState(university.current_term);
  const [taxId, setTaxId] = useState(university.tax_id);
  const [currency, setCurrency] = useState(university.currency);
  const [email, setEmail] = useState(university.email);
  const [phone, setPhone] = useState(university.phone);
  const [address, setAddress] = useState(university.address);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setName(university.name);
    setCampus(university.campus);
    setCurrentTerm(university.current_term);
    setTaxId(university.tax_id);
    setCurrency(university.currency);
    setEmail(university.email);
    setPhone(university.phone);
    setAddress(university.address);
  }, [university]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditOverall) return;
    setSaveError(null);
    const res = await updateUniversity({
      name,
      campus,
      current_term: currentTerm,
      tax_id: taxId,
      currency,
      email,
      phone,
      address,
    });
    if (!res.ok) {
      setSaveError(res.error || 'Failed to update university settings.');
      return;
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleDownloadBackup = () => {
    const json = exportInstitutionalBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Shivaji_College_ERP_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage({
      ok: true,
      text: 'Institutional JSON backup snapshot exported and audit-logged.',
    });
  };

  const handleRestoreBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const res = await restoreInstitutionalBackup(content);
      setBackupMessage({ ok: res.ok, text: res.message });
    } catch {
      setBackupMessage({ ok: false, text: 'Could not read the selected backup file.' });
    } finally {
      e.target.value = '';
    }
  };

  const moduleJumpMap: {
    themeId: keyof typeof MODULE_THEMES;
    workspace: ERPWorkspace;
    subTab: string | null;
  }[] = [
    { themeId: 'dashboard', workspace: 'desk', subTab: null },
    { themeId: 'students', workspace: 'students', subTab: 'directory' },
    { themeId: 'admissions', workspace: 'students', subTab: 'admissions' },
    { themeId: 'attendance', workspace: 'students', subTab: 'attendance' },
    { themeId: 'academics', workspace: 'academics', subTab: 'courses' },
    { themeId: 'examinations', workspace: 'academics', subTab: 'grading' },
    { themeId: 'fees_finance', workspace: 'fees', subTab: null },
    { themeId: 'library', workspace: 'operations', subTab: 'library' },
    { themeId: 'hr_staff', workspace: 'faculty', subTab: null },
    { themeId: 'transport', workspace: 'operations', subTab: 'transport' },
    { themeId: 'hostel', workspace: 'operations', subTab: 'hostel' },
    { themeId: 'placements', workspace: 'operations', subTab: 'placements' },
    { themeId: 'inventory', workspace: 'assets', subTab: null },
    { themeId: 'reports_analytics', workspace: 'governance', subTab: 'accreditation' },
    { themeId: 'settings', workspace: 'settings', subTab: null },
  ];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="pb-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <div className="text-[11px] font-mono text-indigo-600 font-semibold">
            SYSTEM CONFIGURATION · {activeModuleTheme.colorName.toUpperCase()} THEME ACTIVE
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight mt-0.5">
            University &amp; System Settings
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure university master record, appearance mode (Light / Dark / System), and dynamic module theme palette
          </p>
        </div>
      </div>

      {/* Appearance & Dynamic Tab-Based Theme Configuration */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-indigo-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Appearance &amp; Dynamic Tab-Based Module Themes
              </h2>
              <p className="text-xs text-slate-500">
                Each module automatically applies its dedicated accent identity while preserving your Light, Dark, or System preference.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 shrink-0">
            {(
              [
                { id: 'light', label: 'Light Mode', icon: Sun },
                { id: 'dark', label: 'Dark Mode', icon: Moon },
                { id: 'system', label: `System (${themeMode === 'dark' ? 'Dark' : 'Light'})`, icon: Monitor },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const isSelected = appearanceMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAppearanceMode(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 15 Module Theme Colour Identities */}
        <div>
          <div className="text-xs font-semibold text-slate-700 mb-2.5">
            Module Accent Colour Identities (Click any module to preview &amp; navigate)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {moduleJumpMap.map((item) => {
              const cfg = MODULE_THEMES[item.themeId];
              const isCurrent = activeModuleTheme.id === cfg.id;
              return (
                <button
                  key={cfg.id}
                  type="button"
                  onClick={() => navigateToModuleSubTab(item.workspace, item.subTab)}
                  className={`p-3 rounded-lg border text-left flex items-center justify-between gap-3 cursor-pointer transition-all ${
                    isCurrent
                      ? 'border-indigo-600 bg-indigo-50/40'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-4 h-4 rounded-md shrink-0 shadow-2xs"
                      style={{ backgroundColor: cfg.scale[600] }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{cfg.label}</div>
                      <div className="text-[11px] font-mono text-slate-500 truncate">
                        {cfg.colorName} · {cfg.scale[600]}
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* University Form */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-6">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <GraduationCap className="w-5 h-5 text-indigo-600" />
          <h2 className="text-sm font-bold text-slate-900">University Master Information</h2>
        </div>

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">University Official Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-8 border border-slate-300 rounded px-2 text-slate-900 font-medium focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Campus Location</label>
              <input
                type="text"
                value={campus}
                onChange={(e) => setCampus(e.target.value)}
                className="w-full h-8 border border-slate-300 rounded px-2 text-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Current Academic Term</label>
              <input
                type="text"
                value={currentTerm}
                onChange={(e) => setCurrentTerm(e.target.value)}
                className="w-full h-8 border border-slate-300 rounded px-2 font-medium text-indigo-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tuition &amp; Accounting Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full h-8 border border-slate-300 rounded px-2 bg-white focus:outline-none"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="CAD">CAD ($)</option>
                <option value="AUD">AUD ($)</option>
                <option value="INR">INR (₹)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Accreditation / Federal EIN</label>
              <input
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                className="w-full h-8 border border-slate-300 rounded px-2 font-mono focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Registrar &amp; Bursar Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-8 border border-slate-300 rounded px-2 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Main Switchboard Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-8 border border-slate-300 rounded px-2 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Official University Address</label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full border border-slate-300 rounded p-2 text-slate-900 focus:outline-none"
            />
          </div>

          {saveError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}

          <div className="flex justify-end pt-3 border-t border-slate-100">
            {canEditOverall ? (
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer shadow-xs transition-colors"
              >
                {saved ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Saved!</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Save Changes</span>
                  </>
                )}
              </button>
            ) : (
              <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
                Institutional Settings: Principal Only
              </span>
            )}
          </div>
        </form>
      </div>

      {/* Institutional Backup, Restore & Demo Data Reset */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-amber-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Institutional Backup, Restore &amp; Campus Fixtures State
            </h2>
          </div>
          <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded font-semibold flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Deduplicated Schema v3</span>
          </span>
        </div>

        <p className="text-xs text-slate-600">
          Export a complete verified JSON snapshot of all institutional collections (students, courses, class
          allocations, attendance records, fee invoices, and exam grades) or restore a verified backup with automatic
          duplicate student ID protection.
        </p>

        {backupMessage && (
          <div
            className={`p-3 rounded-lg border text-xs font-medium flex items-center gap-2 ${
              backupMessage.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {backupMessage.ok ? <Check className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{backupMessage.text}</span>
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center gap-3">
          {(currentRole === 'super_admin' || currentRole === 'principal') && (
            <>
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Export Institutional Backup (JSON)</span>
              </button>

              <label className="flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer transition-colors">
                <Upload className="w-4 h-4" />
                <span>Restore Verified Backup (JSON)</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleRestoreBackupFile}
                  className="hidden"
                />
              </label>
            </>
          )}

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex items-center gap-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset Database to Initial University Fixtures</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  resetAllData();
                  setConfirmReset(false);
                }}
                className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-4 py-2 rounded-lg cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Confirm Full Database Reset</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
