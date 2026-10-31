/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useERP } from '../../context/ERPContext';
import { ROLE_PERSONAS } from '../../data/extendedSeedData';
import { CheckCircle2, ArrowRight, X } from 'lucide-react';
import { UserRole } from '../../types/erp';

export const LoginPortalModal: React.FC = () => {
  const {
    isLoginPortalOpen,
    setIsLoginPortalOpen,
    currentRole,
    activeStudentId,
    activeStaffProfile,
    loginStudentOptions,
    loginAsStaff,
    loginAsStudent,
    loginAsParent,
  } = useERP();

  const [portalTab, setPortalTab] = useState<'staff' | 'student' | 'parent'>(
    currentRole === 'student' ? 'student' : currentRole === 'parent' ? 'parent' : 'staff'
  );

  const staffPersonas = ROLE_PERSONAS.filter((p) => p.role !== 'student' && p.role !== 'parent');

  const [selectedStaffRole, setSelectedStaffRole] = useState<UserRole>(
    currentRole === 'student' || currentRole === 'parent' ? 'faculty' : currentRole
  );
  const [staffIdInput, setStaffIdInput] = useState(
    currentRole === 'student' || currentRole === 'parent' ? 'FAC-1001' : activeStaffProfile.staffId
  );
  const [staffNameInput, setStaffNameInput] = useState(
    currentRole === 'student' || currentRole === 'parent' ? 'Dr. Robert Vance' : activeStaffProfile.name
  );
  const [staffDesignationInput, setStaffDesignationInput] = useState(
    currentRole === 'student' || currentRole === 'parent'
      ? 'Professor, School of Computing'
      : activeStaffProfile.designation
  );
  const [staffDeptInput, setStaffDeptInput] = useState(
    activeStaffProfile.department || 'School of Computing'
  );
  const [staffPassword, setStaffPassword] = useState('••••••••••••');

  // Student & Parent Login Form State
  const [selectedStudentId, setSelectedStudentId] = useState(activeStudentId || 'stu-3');
  const [studentPassword, setStudentPassword] = useState('••••••••••');

  if (!isLoginPortalOpen) return null;

  const handleStaffPresetSelect = (preset: (typeof staffPersonas)[0]) => {
    setSelectedStaffRole(preset.role);
    setStaffNameInput(preset.name);
    setStaffIdInput(preset.staffId);
    setStaffDesignationInput(preset.designation);
    setStaffDeptInput(preset.department);
  };

  const handleStaffIdChange = (val: string) => {
    setStaffIdInput(val);
    const trimmedUpper = val.trim().toUpperCase();
    const matched = staffPersonas.find((p) => p.staffId.toUpperCase() === trimmedUpper);
    if (matched) {
      setSelectedStaffRole(matched.role);
      setStaffNameInput(matched.name);
      setStaffDesignationInput(matched.designation);
      setStaffDeptInput(matched.department);
    }
  };

  const handleStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUpper = staffIdInput.trim().toUpperCase();
    const matched = staffPersonas.find((p) => p.staffId.toUpperCase() === trimmedUpper);
    if (matched) {
      loginAsStaff(
        matched.role,
        matched.name,
        matched.staffId,
        matched.designation,
        matched.department
      );
    } else {
      loginAsStaff(
        selectedStaffRole,
        staffNameInput.trim() || 'Dr. Robert Vance',
        staffIdInput.trim() || 'FAC-1001',
        staffDesignationInput.trim() || 'College Staff',
        staffDeptInput
      );
    }
  };

  const handleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loginAsStudent(selectedStudentId);
  };

  const handleParentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loginAsParent(selectedStudentId);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#E6E1DA] rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden p-6 sm:p-8 space-y-5">
        {/* Clean Header without icon/logo container */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E6E1DA] pb-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#9E1B34] font-semibold">
              Shivaji College · 12-Role Access Switcher
            </div>
            <h2 className="text-lg font-serif font-bold text-[#141413]">
              Switch Active Account (Student / Parent / Staff &amp; Admin)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsLoginPortalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            title="Close Login Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Role Tabs */}
        <div className="grid grid-cols-3 gap-2 p-1.5 bg-[#F3EFEA] rounded-xl border border-[#E6E1DA]">
          <button
            type="button"
            onClick={() => setPortalTab('student')}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              portalTab === 'student'
                ? 'bg-[#9E1B34] text-white shadow-xs'
                : 'text-[#5C574F] hover:text-[#141413]'
            }`}
          >
            Student Account
          </button>
          <button
            type="button"
            onClick={() => setPortalTab('parent')}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              portalTab === 'parent'
                ? 'bg-[#B45309] text-white shadow-xs'
                : 'text-[#5C574F] hover:text-[#141413]'
            }`}
          >
            Parent / Guardian
          </button>
          <button
            type="button"
            onClick={() => setPortalTab('staff')}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              portalTab === 'staff'
                ? 'bg-[#181114] text-white shadow-xs'
                : 'text-[#5C574F] hover:text-[#141413]'
            }`}
          >
            Staff &amp; Admin (10 Roles)
          </button>
        </div>

        {portalTab === 'staff' && (
          <form onSubmit={handleStaffSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-[#141413] mb-2">
                Select Assigned Staff / Governance Persona
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {staffPersonas.map((preset) => {
                  const isSelected = staffIdInput === preset.staffId;
                  return (
                    <button
                      key={preset.staffId}
                      type="button"
                      onClick={() => handleStaffPresetSelect(preset)}
                      className={`p-3 rounded-lg border text-left transition-all cursor-pointer flex items-start justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#FAF8F5] border-[#181114]'
                          : 'bg-white border-[#E6E1DA] hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#F3EFEA] text-[#9E1B34] font-bold">
                            {preset.label}
                          </span>
                          <span className="font-mono text-[10px] font-bold">{preset.staffId}</span>
                        </div>
                        <div className="font-bold text-[#141413] mt-1 truncate">{preset.name}</div>
                        <p className="text-[10px] text-[#635E56] mt-0.5 line-clamp-2">{preset.assignedScope}</p>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#9E1B34] shrink-0 mt-1" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#141413] mb-1">Staff ID</label>
                <input
                  type="text"
                  required
                  value={staffIdInput}
                  onChange={(e) => handleStaffIdChange(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs text-[#141413] bg-[#FAF8F5]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#141413] mb-1">Staff Password</label>
                <input
                  type="password"
                  required
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] text-xs text-[#141413] bg-white"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <span className="text-[11px] text-[#635E56]">
                Signing in as <strong className="text-[#141413]">{staffNameInput} ({staffIdInput})</strong>
              </span>
              <button
                type="submit"
                className="flex items-center gap-2 bg-[#181114] hover:bg-[#2E1D23] text-white font-bold text-xs px-5 py-2.5 rounded-lg cursor-pointer transition-colors"
              >
                <span>Switch to {selectedStaffRole.toUpperCase()}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {portalTab === 'student' && (
          <form onSubmit={handleStudentSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-[#141413] mb-2">
                Select Student Account (Self-Only Record Visibility)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {loginStudentOptions.map((stu) => {
                  const isSelected = selectedStudentId === stu.id;
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => setSelectedStudentId(stu.id)}
                      className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#FDF2F4]/70 border-[#9E1B34]'
                          : 'bg-white border-[#E6E1DA] hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#141413] truncate">{stu.name}</div>
                        <div className="text-[10px] font-mono text-[#9E1B34] font-semibold">
                          {stu.student_id}
                        </div>
                        <div className="text-[10px] text-[#635E56] truncate">{stu.program}</div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#9E1B34] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <span className="text-[11px] text-[#635E56]">
                Signing in as{' '}
                <strong className="text-[#141413]">
                  {loginStudentOptions.find((s) => s.id === selectedStudentId)?.name}
                </strong>
              </span>
              <button
                type="submit"
                className="flex items-center gap-2 bg-[#9E1B34] hover:bg-[#821429] text-white font-bold text-xs px-5 py-2.5 rounded-lg cursor-pointer transition-colors"
              >
                <span>Switch to Student Portal</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {portalTab === 'parent' && (
          <form onSubmit={handleParentSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-[#141413] mb-2">
                Select Linked Ward for Read-Only Guardian Portal
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {loginStudentOptions.map((stu) => {
                  const isSelected = selectedStudentId === stu.id;
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => setSelectedStudentId(stu.id)}
                      className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-amber-50 border-[#B45309]'
                          : 'bg-white border-[#E6E1DA] hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#141413] truncate">Ward: {stu.name}</div>
                        <div className="text-[10px] font-mono text-[#B45309] font-semibold">
                          {stu.student_id}
                        </div>
                        <div className="text-[10px] text-[#635E56] truncate">{stu.program}</div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#B45309] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <span className="text-[11px] text-[#635E56]">
                Ward:{' '}
                <strong className="text-[#141413]">
                  {loginStudentOptions.find((s) => s.id === selectedStudentId)?.name}
                </strong>
              </span>
              <button
                type="submit"
                className="flex items-center gap-2 bg-[#B45309] hover:bg-amber-800 text-white font-bold text-xs px-5 py-2.5 rounded-lg cursor-pointer transition-colors"
              >
                <span>Open Parent / Guardian Portal</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
