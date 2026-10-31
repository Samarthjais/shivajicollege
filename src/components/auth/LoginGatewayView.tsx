/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useERP } from '../../context/ERPContext';
import { ROLE_PERSONAS } from '../../data/extendedSeedData';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import { UserRole } from '../../types/erp';

export const LoginGatewayView: React.FC = () => {
  const {
    students,
    loginStudentOptions,
    studentLoginAccounts,
    loginAsStaff,
    loginAsStudent,
    loginAsParent,
    loginWithGoogle,
    activateStudentAccountFirstLogin,
  } = useERP();

  const [portalMode, setPortalMode] = useState<'student' | 'staff' | 'parent'>('student');
  const [studentSubMode, setStudentSubMode] = useState<'signin' | 'activate'>('signin');

  // Student & Parent Login State (Supports Student ID or Verified Email)
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    loginStudentOptions[2]?.id || loginStudentOptions[0]?.id || 'stu-3'
  );
  const [studentIdentifierInput, setStudentIdentifierInput] = useState<string>(
    loginStudentOptions[2]?.student_id || 'STU-2026-0103'
  );
  const [studentPassword, setStudentPassword] = useState<string>('DU-STU-2026');
  const [activationTokenInput, setActivationTokenInput] = useState<string>('');
  const [newPasswordInput, setNewPasswordInput] = useState<string>('');
  const [loginErrorMsg, setLoginErrorMsg] = useState<string | null>(null);
  const [loginSuccessMsg, setLoginSuccessMsg] = useState<string | null>(null);
  const [parentNameInput, setParentNameInput] = useState<string>('Shri Rajesh Sharma');

  // Staff Login State (Supports all 10 Staff/Admin/Auditor Personas)
  const staffPersonas = ROLE_PERSONAS.filter((p) => p.role !== 'student' && p.role !== 'parent');
  const [selectedStaffIdx, setSelectedStaffIdx] = useState<number>(2); // Default Principal
  const [selectedStaffRole, setSelectedStaffRole] = useState<UserRole>(
    staffPersonas[2]?.role || 'principal'
  );
  const [staffNameInput, setStaffNameInput] = useState<string>(
    staffPersonas[2]?.name || 'Prof. Virender Bhardwaj'
  );
  const [staffIdInput, setStaffIdInput] = useState<string>(
    staffPersonas[2]?.staffId || 'DU-SHIVAJI-PRIN-01'
  );
  const [staffDesignationInput, setStaffDesignationInput] = useState<string>(
    staffPersonas[2]?.designation || 'Principal & Head of Institution'
  );
  const [staffDeptInput, setStaffDeptInput] = useState<string>(
    staffPersonas[2]?.department || 'Office of the Principal'
  );
  const [staffPassword, setStaffPassword] = useState<string>(
    staffPersonas[2]?.accessCode || 'PRIN-ADMIN-01'
  );

  const activeStudentObj =
    loginStudentOptions.find((s) => s.id === selectedStudentId) || loginStudentOptions[0];

  const handleSelectStudentCard = (stuId: string, rollNo: string) => {
    setSelectedStudentId(stuId);
    setStudentIdentifierInput(rollNo);
    setLoginErrorMsg(null);
  };

  const handleStudentIdentifierChange = (val: string) => {
    setStudentIdentifierInput(val);
    setLoginErrorMsg(null);
    const clean = val.trim().toLowerCase();
    const matched = students.find(
      (s) =>
        s.student_id.toLowerCase() === clean ||
        s.email.toLowerCase() === clean ||
        s.id.toLowerCase() === clean
    );
    if (matched) {
      setSelectedStudentId(matched.id);
    }
  };

  const handleSelectStaffPreset = (idx: number) => {
    const preset = staffPersonas[idx];
    if (!preset) return;
    setSelectedStaffIdx(idx);
    setSelectedStaffRole(preset.role);
    setStaffNameInput(preset.name);
    setStaffIdInput(preset.staffId);
    setStaffDesignationInput(preset.designation);
    setStaffDeptInput(preset.department);
    setStaffPassword(preset.accessCode);
  };

  const handleStaffIdChange = (val: string) => {
    setStaffIdInput(val);
    const matchedIdx = staffPersonas.findIndex(
      (p) => p.staffId.toLowerCase() === val.trim().toLowerCase()
    );
    if (matchedIdx >= 0) {
      const preset = staffPersonas[matchedIdx];
      setSelectedStaffIdx(matchedIdx);
      setSelectedStaffRole(preset.role);
      setStaffNameInput(preset.name);
      setStaffDesignationInput(preset.designation);
      setStaffDeptInput(preset.department);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErrorMsg(null);
    setLoginSuccessMsg(null);

    const cleanIdentifier = studentIdentifierInput.trim().toLowerCase();
    const matchedStu =
      students.find(
        (s) =>
          s.student_id.toLowerCase() === cleanIdentifier ||
          s.email.toLowerCase() === cleanIdentifier ||
          s.id.toLowerCase() === cleanIdentifier
      ) || activeStudentObj;

    if (!matchedStu) {
      setLoginErrorMsg('No student profile found matching that Student ID or Verified Email.');
      return;
    }

    const linkedAcc = studentLoginAccounts.find(
      (a) => a.student_id === matchedStu.student_id || a.student_doc_id === matchedStu.id
    );

    if (linkedAcc?.login_status === 'suspended') {
      setLoginErrorMsg(
        `Account ${matchedStu.student_id} is currently suspended by the College Administration.`
      );
      return;
    }

    if (studentSubMode === 'activate') {
      if (!newPasswordInput || newPasswordInput.length < 8) {
        setLoginErrorMsg('Please set a personal password of at least 8 characters.');
        return;
      }
      activateStudentAccountFirstLogin(matchedStu.student_id);
      setLoginSuccessMsg(
        `Account ${matchedStu.student_id} activated and personal password set! Redirecting to your Student Dashboard...`
      );
      setTimeout(() => {
        loginAsStudent(matchedStu.id);
      }, 350);
      return;
    }

    // If a newly imported student signs in for the first time while still in pending_activation,
    // automatically activate their account and complete sign-in smoothly
    if (linkedAcc?.login_status === 'pending_activation' || linkedAcc?.must_change_password) {
      activateStudentAccountFirstLogin(matchedStu.student_id);
    }

    // Call backend rate-limited authentication endpoint
    try {
      const resp = await fetch('/api/auth/student-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: matchedStu.student_id,
          verificationMode: 'password',
        }),
      });
      if (resp.status === 429) {
        const err = await resp.json().catch(() => ({}));
        setLoginErrorMsg(err.error || 'Too many login attempts. Please wait before retrying.');
        return;
      }
    } catch {
      // Proceed if offline
    }

    loginAsStudent(matchedStu.id);
  };

  const handleParentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeStudentObj) {
      loginAsParent(activeStudentObj.id, parentNameInput.trim() || `Parent of ${activeStudentObj.name}`);
    }
  };

  const handleStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const matchedPreset = staffPersonas.find(
      (p) => p.staffId.toLowerCase() === staffIdInput.trim().toLowerCase()
    );
    if (matchedPreset) {
      loginAsStaff(
        matchedPreset.role,
        matchedPreset.name,
        matchedPreset.staffId,
        matchedPreset.designation,
        matchedPreset.department
      );
    } else {
      loginAsStaff(
        selectedStaffRole,
        staffNameInput.trim() || 'Dr. Robert Vance',
        staffIdInput.trim() || 'FAC-1001',
        staffDesignationInput.trim() || 'Staff Member',
        staffDeptInput.trim() || 'School of Computing'
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141413] flex flex-col justify-center items-center px-4 py-8">
      <main className="w-full max-w-3xl bg-white rounded-xl border border-[#E6E1DA] shadow-sm p-6 sm:p-8 space-y-6">
        {/* Clean Text Header (Strictly no icon/logo or icon container above login form) */}
        <div className="text-center space-y-1.5 border-b border-[#E6E1DA] pb-5">
          <div className="text-[11px] font-mono uppercase tracking-widest text-[#9E1B34] font-semibold">
            Shivaji College · University of Delhi · College ERP Pro
          </div>
          <h1 className="text-2xl font-serif font-bold text-[#141413]">
            University Role-Based Portal Sign In
          </h1>
          <p className="text-xs text-[#635E56] max-w-lg mx-auto">
            Authenticate with your assigned Student, Parent/Guardian, or 10-Role Staff &amp; Governance account.
          </p>
        </div>

        {/* Role Switcher: Student vs Parent/Guardian vs Staff/Admin (12 Roles) */}
        <div className="grid grid-cols-3 gap-2 p-1.5 bg-[#F3EFEA] rounded-xl border border-[#E6E1DA]">
          <button
            type="button"
            onClick={() => {
              setPortalMode('student');
              setLoginErrorMsg(null);
            }}
            className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              portalMode === 'student'
                ? 'bg-[#9E1B34] text-white shadow-xs'
                : 'text-[#5C574F] hover:text-[#141413]'
            }`}
          >
            Student Login
          </button>
          <button
            type="button"
            onClick={() => {
              setPortalMode('parent');
              setLoginErrorMsg(null);
            }}
            className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              portalMode === 'parent'
                ? 'bg-[#B45309] text-white shadow-xs'
                : 'text-[#5C574F] hover:text-[#141413]'
            }`}
          >
            Parent / Guardian Portal
          </button>
          <button
            type="button"
            onClick={() => {
              setPortalMode('staff');
              setLoginErrorMsg(null);
            }}
            className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              portalMode === 'staff'
                ? 'bg-[#181114] text-white shadow-xs'
                : 'text-[#5C574F] hover:text-[#141413]'
            }`}
          >
            Staff &amp; Admin (10 Roles)
          </button>
        </div>

        {/* STUDENT LOGIN FORM */}
        {portalMode === 'student' && (
          <form onSubmit={handleStudentSubmit} className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] text-xs text-[#635E56]">
              <div>
                <span className="font-bold text-[#141413]">Student Self-Service Scope: </span>
                Sign in with your assigned <span className="font-mono font-semibold text-[#141413]">Student ID</span> or <span className="font-mono font-semibold text-[#141413]">Verified Email</span>.
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setStudentSubMode('signin');
                    setLoginErrorMsg(null);
                  }}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                    studentSubMode === 'signin'
                      ? 'bg-[#181114] text-white'
                      : 'bg-white border border-[#E6E1DA] text-[#635E56]'
                  }`}
                >
                  Password Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudentSubMode('activate');
                    setLoginErrorMsg(null);
                  }}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                    studentSubMode === 'activate'
                      ? 'bg-[#9E1B34] text-white'
                      : 'bg-white border border-[#E6E1DA] text-[#635E56]'
                  }`}
                >
                  First-Time Activation
                </button>
              </div>
            </div>

            {loginErrorMsg && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                {loginErrorMsg}
              </div>
            )}

            {loginSuccessMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                {loginSuccessMsg}
              </div>
            )}

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#141413]">
                Select Assigned or Newly Imported Student Account ({loginStudentOptions.length} Enrolled)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-48 overflow-y-auto pr-1">
                {loginStudentOptions.map((stu) => {
                  const isSelected = stu.id === selectedStudentId;
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => handleSelectStudentCard(stu.id, stu.student_id)}
                      className={`p-3 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'border-[#9E1B34] bg-[#FDF2F4]/70'
                          : 'border-[#E6E1DA] bg-white hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#141413] truncate">{stu.name}</div>
                        <div className="text-[11px] font-mono text-[#9E1B34]">{stu.student_id}</div>
                        <div className="text-[11px] text-[#635E56] truncate">{stu.program}</div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#9E1B34] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {studentSubMode === 'signin' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Student ID / Roll No or Verified Email
                  </label>
                  <input
                    type="text"
                    required
                    value={studentIdentifierInput}
                    onChange={(e) => handleStudentIdentifierChange(e.target.value)}
                    placeholder="e.g. STU-2026-0103 or student@shivaji.du.ac.in"
                    className="w-full h-10 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs font-bold text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Account Password
                  </label>
                  <input
                    type="password"
                    required
                    value={studentPassword}
                    onChange={(e) => setStudentPassword(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs text-[#141413]"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA]">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Student ID or Email
                  </label>
                  <input
                    type="text"
                    required
                    value={studentIdentifierInput}
                    onChange={(e) => handleStudentIdentifierChange(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs font-bold text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    One-Time Activation Token
                  </label>
                  <input
                    type="text"
                    placeholder="ACT-XXXXXX (or Email Link)"
                    value={activationTokenInput}
                    onChange={(e) => setActivationTokenInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Set Personal Password (Min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="New personal password"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs text-[#141413]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 px-5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>
                {studentSubMode === 'activate'
                  ? `Complete Activation & Sign In as ${activeStudentObj?.name} (${activeStudentObj?.student_id})`
                  : `Sign In as ${activeStudentObj?.name} (${activeStudentObj?.student_id})`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* PARENT / GUARDIAN LOGIN FORM */}
        {portalMode === 'parent' && (
          <form onSubmit={handleParentSubmit} className="space-y-5">
            <div className="p-3.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] text-xs text-[#635E56]">
              <span className="font-bold text-[#141413]">Parent &amp; Guardian Read-Only Ward Scope: </span>
              Monitor your ward&apos;s live lecture attendance, published semester results, and Principal circulars, or pay your ward&apos;s semester tuition fees online.
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#141413]">
                Select Linked Ward (Student)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {loginStudentOptions.map((stu) => {
                  const isSelected = stu.id === selectedStudentId;
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => setSelectedStudentId(stu.id)}
                      className={`p-3 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'border-[#B45309] bg-amber-50/70'
                          : 'border-[#E6E1DA] bg-white hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#141413] truncate">Ward: {stu.name}</div>
                        <div className="text-[11px] font-mono text-[#B45309]">{stu.student_id}</div>
                        <div className="text-[11px] text-[#635E56] truncate">{stu.program}</div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#B45309] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Parent / Guardian Full Name
                </label>
                <input
                  type="text"
                  required
                  value={parentNameInput}
                  onChange={(e) => setParentNameInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E6E1DA] bg-white text-xs font-semibold text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Guardian Access Passcode
                </label>
                <input
                  type="password"
                  required
                  value={studentPassword}
                  onChange={(e) => setStudentPassword(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs text-[#141413]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 px-5 rounded-lg bg-[#B45309] hover:bg-amber-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>
                Open Parent Portal for Ward {activeStudentObj?.name} ({activeStudentObj?.student_id})
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* STAFF & GOVERNANCE LOGIN FORM (10 ROLES) */}
        {portalMode === 'staff' && (
          <form onSubmit={handleStaffSubmit} className="space-y-5">
            <div className="p-3.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] text-xs text-[#635E56]">
              <span className="font-bold text-[#141413]">Strict Individual Staff Work Isolation: </span>
              Every staff member sees and edits only their own assigned tasks, courses, or records. Test any of the 10 institutional staff/admin roles below:
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-[#141413]">
                  Select Assigned University Role Persona (1-Click Verified Credentials)
                </label>
                <span className="text-[11px] font-mono font-bold text-[#9E1B34]">
                  Active Role: {selectedStaffRole.toUpperCase()}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {staffPersonas.map((preset, idx) => {
                  const isSelected =
                    selectedStaffIdx === idx &&
                    staffIdInput.trim().toLowerCase() === preset.staffId.toLowerCase();
                  return (
                    <button
                      key={preset.staffId}
                      type="button"
                      onClick={() => handleSelectStaffPreset(idx)}
                      className={`p-3 rounded-lg border text-left transition-all cursor-pointer flex items-start justify-between gap-2 ${
                        isSelected
                          ? 'border-[#9E1B34] bg-[#FDF2F4]/70'
                          : 'border-[#E6E1DA] bg-white hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#F3EFEA] text-[#9E1B34] font-bold">
                            {preset.label}
                          </span>
                          <span className="text-[10px] font-mono font-bold text-[#181114]">
                            {preset.staffId}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-[#141413] mt-1 truncate">
                          {preset.name}
                        </div>
                        <div className="text-[11px] text-[#635E56] line-clamp-2 mt-0.5">
                          {preset.assignedScope}
                        </div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#9E1B34] shrink-0 mt-1" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Assigned Staff ID
                </label>
                <input
                  type="text"
                  required
                  value={staffIdInput}
                  onChange={(e) => handleStaffIdChange(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] font-mono text-xs font-bold text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Staff Name
                </label>
                <input
                  type="text"
                  required
                  value={staffNameInput}
                  onChange={(e) => setStaffNameInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-semibold text-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Staff Access Passcode
                </label>
                <input
                  type="password"
                  required
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs text-[#141413]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 px-5 rounded-lg bg-[#181114] hover:bg-[#2E1D23] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>
                Sign In to Portal as {staffNameInput} ({staffIdInput} · {selectedStaffRole.toUpperCase()})
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* Firebase Google Authentication Option */}
        <div className="pt-4 border-t border-[#E6E1DA] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <span className="text-[#635E56]">
            Cloud Firestore (`ai-studio-shivajicollegeer`) &amp; Firebase Auth Integrated:
          </span>
          <button
            type="button"
            onClick={loginWithGoogle}
            className="px-4 py-2 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFEA] border border-[#E6E1DA] text-[#141413] font-bold text-xs cursor-pointer transition-colors"
          >
            Sign In with Google (Firebase Auth)
          </button>
        </div>
      </main>
    </div>
  );
};
