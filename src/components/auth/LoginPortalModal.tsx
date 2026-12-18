/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useERP } from '../../context/ERPContext';
import { ROLE_PERSONAS } from '../../data/extendedSeedData';
import {
  CheckCircle2,
  ArrowRight,
  X,
  Globe,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  KeyRound,
} from 'lucide-react';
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
    loginAsParent,
    loginWithGoogle,
    authenticateStudentWithBackend,
    requestStudentOtpFromBackend,
    verifyStudentOtpWithBackend,
    completeStudentAccountActivationWithBackend,
    resetStudentPasswordWithBackend,
  } = useERP();

  const [portalTab, setPortalTab] = useState<'staff' | 'student' | 'parent'>(
    currentRole === 'student' ? 'student' : currentRole === 'parent' ? 'parent' : 'staff'
  );
  const [studentSubMode, setStudentSubMode] = useState<'signin' | 'activate' | 'otp_login' | 'forgot'>('signin');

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

  // Official Student Credential Login Form State
  const [studentIdentifierInput, setStudentIdentifierInput] = useState('');
  const [studentPassword, setStudentPassword] = useState('');
  const [contactIdentifierInput, setContactIdentifierInput] = useState('');
  const [otpChannel, setOtpChannel] = useState<'email' | 'sms'>('email');
  const [otpOrTokenInput, setOtpOrTokenInput] = useState('');
  const [verificationGrantToken, setVerificationGrantToken] = useState<string | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [studentErrorMsg, setStudentErrorMsg] = useState<string | null>(null);
  const [studentErrorCode, setStudentErrorCode] = useState<string | null>(null);
  const [studentSuccessMsg, setStudentSuccessMsg] = useState<string | null>(null);
  const [otpCooldownRemaining, setOtpCooldownRemaining] = useState<number>(0);
  const [dispatchPreview, setDispatchPreview] = useState<{
    otpCode: string;
    activationCode?: string;
    expiresAtIso: string;
  } | null>(null);
  const [providerNotice, setProviderNotice] = useState<{
    providerConfigured: boolean;
    providerName: string;
    missingEnvVars: string[];
    setupNotice: string;
  } | null>(null);

  // Parent Ward Selector State
  const [selectedWardId, setSelectedWardId] = useState(activeStudentId || loginStudentOptions[0]?.id || '');

  useEffect(() => {
    if (otpCooldownRemaining <= 0) return;
    const t = setInterval(() => {
      setOtpCooldownRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [otpCooldownRemaining]);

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

  const handleRequestOtp = async () => {
    setStudentErrorMsg(null);
    setStudentErrorCode(null);
    setStudentSuccessMsg(null);
    const cleanId = studentIdentifierInput.trim();
    if (!cleanId) {
      setStudentErrorMsg('Please enter your official Student ID first.');
      return;
    }
    const purpose =
      studentSubMode === 'activate'
        ? 'activation'
        : studentSubMode === 'otp_login'
        ? 'login_otp'
        : 'password_reset';
    setIsBusy(true);
    const res = await requestStudentOtpFromBackend({
      identifier: cleanId,
      contactIdentifier: contactIdentifierInput.trim() || undefined,
      channel: otpChannel,
      purpose,
    });
    setIsBusy(false);
    if (!res.success) {
      setStudentErrorMsg(res.error || 'Could not generate OTP.');
      setStudentErrorCode(res.errorCode || null);
      if (res.retryAfterSeconds) setOtpCooldownRemaining(res.retryAfterSeconds);
      return;
    }
    setVerificationGrantToken(null);
    setOtpCooldownRemaining(res.resendCooldownSeconds || 60);
    setDispatchPreview(res.dispatchPreview || null);
    setProviderNotice(res.providerStatus || null);
    setStudentSuccessMsg(`Generated 6-digit OTP (${res.maskedDestination || otpChannel}). Expires in 5 minutes.`);
  };

  const handleVerifyOtp = async () => {
    setStudentErrorMsg(null);
    const cleanId = studentIdentifierInput.trim();
    const cleanCode = otpOrTokenInput.trim();
    if (!cleanId || !cleanCode) {
      setStudentErrorMsg('Enter your Student ID and 6-digit OTP.');
      return;
    }
    const purpose =
      studentSubMode === 'activate'
        ? 'activation'
        : studentSubMode === 'otp_login'
        ? 'login_otp'
        : 'password_reset';
    setIsBusy(true);
    const res = await verifyStudentOtpWithBackend({
      identifier: cleanId,
      otpOrCode: cleanCode,
      purpose,
    });
    setIsBusy(false);
    if (!res.success || !res.verificationGrantToken) {
      setStudentErrorMsg(res.error || 'OTP verification failed.');
      return;
    }
    setVerificationGrantToken(res.verificationGrantToken);
    setStudentSuccessMsg('OTP verified! Complete the action below.');
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudentErrorMsg(null);
    setStudentErrorCode(null);
    setStudentSuccessMsg(null);
    const cleanId = studentIdentifierInput.trim();
    if (!cleanId) {
      setStudentErrorMsg('Please enter your official Student ID or University Email.');
      return;
    }

    if (studentSubMode === 'signin') {
      if (!studentPassword.trim()) {
        setStudentErrorMsg('Please enter your official student password.');
        return;
      }
      setIsBusy(true);
      const res = await authenticateStudentWithBackend({
        identifier: cleanId,
        password: studentPassword,
      });
      setIsBusy(false);
      if (!res.success) {
        setStudentErrorMsg(res.error || 'Invalid credentials.');
        setStudentErrorCode(res.errorCode || null);
      }
      return;
    }

    if (studentSubMode === 'otp_login') {
      setIsBusy(true);
      const res = await authenticateStudentWithBackend({
        identifier: cleanId,
        otpGrantToken: verificationGrantToken || undefined,
        otpCode: verificationGrantToken ? undefined : otpOrTokenInput.trim(),
      });
      setIsBusy(false);
      if (!res.success) {
        setStudentErrorMsg(res.error || 'OTP login failed.');
      }
      return;
    }

    if (studentSubMode === 'activate') {
      if (!newPasswordInput || newPasswordInput.length < 8) {
        setStudentErrorMsg('Please set a personal password of at least 8 characters (letter + number).');
        return;
      }
      if (confirmPasswordInput && newPasswordInput !== confirmPasswordInput) {
        setStudentErrorMsg('Passwords do not match.');
        return;
      }
      setIsBusy(true);
      const res = await completeStudentAccountActivationWithBackend({
        identifier: cleanId,
        contactIdentifier: contactIdentifierInput.trim() || undefined,
        verificationGrantToken: verificationGrantToken || undefined,
        otpOrActivationCode: verificationGrantToken ? undefined : otpOrTokenInput.trim(),
        newPassword: newPasswordInput,
      });
      setIsBusy(false);
      if (!res.success) {
        setStudentErrorMsg(res.error || 'Activation failed.');
      }
      return;
    }

    if (studentSubMode === 'forgot') {
      if (!newPasswordInput || newPasswordInput.length < 8) {
        setStudentErrorMsg('Please enter a new password of at least 8 characters.');
        return;
      }
      if (confirmPasswordInput && newPasswordInput !== confirmPasswordInput) {
        setStudentErrorMsg('Passwords do not match.');
        return;
      }
      setIsBusy(true);
      const res = await resetStudentPasswordWithBackend({
        identifier: cleanId,
        contactIdentifier: contactIdentifierInput.trim() || undefined,
        verificationGrantToken: verificationGrantToken || undefined,
        otpCode: verificationGrantToken ? undefined : otpOrTokenInput.trim(),
        newPassword: newPasswordInput,
      });
      setIsBusy(false);
      if (!res.success) {
        setStudentErrorMsg(res.error || 'Password reset failed.');
        return;
      }
      setStudentSubMode('signin');
      setStudentSuccessMsg('Password reset complete! Sign in with your new password.');
    }
  };

  const handleParentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedWardId) {
      loginAsParent(selectedWardId);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#E6E1DA] rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden p-6 sm:p-8 space-y-5">
        {/* Clean Header without icon/logo container */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E6E1DA] pb-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#9E1B34] font-semibold">
              Shivaji College · Role-Based Access Portal
            </div>
            <h2 className="text-lg font-serif font-bold text-[#141413]">
              Authenticate Account (Student / Parent / Staff &amp; Admin)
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
            onClick={() => {
              setPortalTab('student');
              setStudentErrorMsg(null);
            }}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              portalTab === 'student'
                ? 'bg-[#9E1B34] text-white shadow-xs'
                : 'text-[#5C574F] hover:text-[#141413]'
            }`}
          >
            Student Login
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
            <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] flex flex-wrap items-center justify-between gap-2 text-[#635E56]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#9E1B34] shrink-0" />
                <span>Official Student Authentication &amp; OTP Activation</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setStudentSubMode('signin');
                    setStudentErrorMsg(null);
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                    studentSubMode === 'signin'
                      ? 'bg-[#181114] text-white'
                      : 'bg-white border border-[#E6E1DA]'
                  }`}
                >
                  ID &amp; Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudentSubMode('activate');
                    setStudentErrorMsg(null);
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                    studentSubMode === 'activate'
                      ? 'bg-[#9E1B34] text-white'
                      : 'bg-white border border-[#E6E1DA]'
                  }`}
                >
                  Activate Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudentSubMode('otp_login');
                    setStudentErrorMsg(null);
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                    studentSubMode === 'otp_login'
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-white border border-[#E6E1DA]'
                  }`}
                >
                  OTP Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudentSubMode('forgot');
                    setStudentErrorMsg(null);
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                    studentSubMode === 'forgot'
                      ? 'bg-amber-700 text-white'
                      : 'bg-white border border-[#E6E1DA]'
                  }`}
                >
                  Forgot Password
                </button>
              </div>
            </div>

            {studentErrorMsg && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold space-y-1.5">
                <div className="flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{studentErrorMsg}</span>
                </div>
                {studentErrorCode === 'ACCOUNT_PENDING_ACTIVATION' && studentSubMode !== 'activate' && (
                  <button
                    type="button"
                    onClick={() => setStudentSubMode('activate')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#9E1B34] text-white text-[10px] font-bold cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Activate Account Now</span>
                  </button>
                )}
              </div>
            )}

            {studentSuccessMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                {studentSuccessMsg}
              </div>
            )}

            {studentSubMode === 'signin' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#141413] mb-1">
                    Official Student ID or University Email
                  </label>
                  <input
                    type="text"
                    required
                    value={studentIdentifierInput}
                    onChange={(e) => {
                      setStudentIdentifierInput(e.target.value);
                      setStudentErrorMsg(null);
                    }}
                    placeholder="Enter official Student ID or email"
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs text-[#141413] bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#141413] mb-1">Student Password</label>
                  <input
                    type="password"
                    required
                    value={studentPassword}
                    onChange={(e) => {
                      setStudentPassword(e.target.value);
                      setStudentErrorMsg(null);
                    }}
                    placeholder="Enter your password"
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs text-[#141413] bg-white"
                  />
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                  <div>
                    <label className="block font-bold text-[#141413] mb-1">Student ID</label>
                    <input
                      type="text"
                      required
                      value={studentIdentifierInput}
                      onChange={(e) => setStudentIdentifierInput(e.target.value)}
                      placeholder="STU-2026-1001"
                      className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs bg-white"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-[#141413]">
                        {otpChannel === 'sms' ? 'Mobile Number' : 'Registered Email'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setOtpChannel(otpChannel === 'email' ? 'sms' : 'email')}
                        className="text-[10px] font-bold text-[#9E1B34] cursor-pointer"
                      >
                        Use {otpChannel === 'email' ? 'SMS' : 'Email'}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={contactIdentifierInput}
                      onChange={(e) => setContactIdentifierInput(e.target.value)}
                      placeholder={otpChannel === 'sms' ? '+91 98100 00000' : 'Registered email'}
                      className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isBusy || otpCooldownRemaining > 0}
                    onClick={handleRequestOtp}
                    className="h-9 px-3 rounded-lg bg-[#181114] text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                    <span>
                      {otpCooldownRemaining > 0 ? `Resend (${otpCooldownRemaining}s)` : 'Send 6-Digit OTP'}
                    </span>
                  </button>
                </div>

                {providerNotice && dispatchPreview && (
                  <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold">{providerNotice.providerName}</div>
                      <div className="font-mono">
                        OTP: <strong>{dispatchPreview.otpCode}</strong>
                        {dispatchPreview.activationCode ? ` · Code: ${dispatchPreview.activationCode}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOtpOrTokenInput(dispatchPreview.otpCode)}
                      className="px-2 py-1 rounded bg-[#9E1B34] text-white font-bold text-[10px] cursor-pointer"
                    >
                      Use OTP
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-[#141413] mb-1">
                      6-Digit OTP or Activation Code
                    </label>
                    <input
                      type="text"
                      required
                      value={otpOrTokenInput}
                      onChange={(e) => {
                        setOtpOrTokenInput(e.target.value);
                        setVerificationGrantToken(null);
                      }}
                      placeholder="Enter 6-digit OTP or ACT-..."
                      className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isBusy || !otpOrTokenInput.trim() || Boolean(verificationGrantToken)}
                    onClick={handleVerifyOtp}
                    className={`h-9 px-3 rounded-lg font-bold text-xs cursor-pointer ${
                      verificationGrantToken
                        ? 'bg-emerald-700 text-white'
                        : 'bg-[#0F766E] text-white disabled:opacity-50'
                    }`}
                  >
                    {verificationGrantToken ? 'Verified ✓' : 'Verify OTP'}
                  </button>
                </div>

                {(studentSubMode === 'activate' || studentSubMode === 'forgot') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold text-[#141413] mb-1">
                        New Password (Min 8 chars)
                      </label>
                      <input
                        type="password"
                        required
                        value={newPasswordInput}
                        onChange={(e) => setNewPasswordInput(e.target.value)}
                        placeholder="New password"
                        className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#141413] mb-1">
                        Confirm Password
                      </label>
                      <input
                        type="password"
                        required
                        value={confirmPasswordInput}
                        onChange={(e) => setConfirmPasswordInput(e.target.value)}
                        placeholder="Confirm password"
                        className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] font-mono text-xs bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => loginWithGoogle('student')}
                className="w-full sm:w-auto flex items-center justify-center gap-2 bg-[#181114] hover:bg-[#2E1D23] text-white font-bold text-xs px-4 py-2.5 rounded-lg cursor-pointer transition-colors"
              >
                <Globe className="w-3.5 h-3.5 text-[#E5B869]" />
                <span>Sign In with Google (Firebase Auth)</span>
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="w-full sm:w-auto flex items-center justify-center gap-2 bg-[#9E1B34] hover:bg-[#821429] disabled:opacity-50 text-white font-bold text-xs px-5 py-2.5 rounded-lg cursor-pointer transition-colors"
              >
                <span>
                  {studentSubMode === 'activate'
                    ? 'Activate Account & Sign In'
                    : studentSubMode === 'otp_login'
                    ? 'Verify OTP & Sign In'
                    : studentSubMode === 'forgot'
                    ? 'Reset Password'
                    : 'Sign In to Student Portal'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {portalTab === 'parent' && (
          <form onSubmit={handleParentSubmit} className="space-y-4 text-xs">
            {loginStudentOptions.length > 0 ? (
              <div>
                <label className="block font-bold text-[#141413] mb-2">
                  Select Linked Ward for Read-Only Guardian Portal
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {loginStudentOptions.map((stu) => {
                    const isSelected = selectedWardId === stu.id;
                    return (
                      <button
                        key={stu.id}
                        type="button"
                        onClick={() => setSelectedWardId(stu.id)}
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
            ) : (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                No enrolled student records are currently available to link to the Parent Portal.
              </div>
            )}

            <div className="pt-2 flex items-center justify-between gap-3">
              <span className="text-[11px] text-[#635E56]">
                Ward:{' '}
                <strong className="text-[#141413]">
                  {loginStudentOptions.find((s) => s.id === selectedWardId)?.name || 'None'}
                </strong>
              </span>
              <button
                type="submit"
                disabled={!selectedWardId}
                className="flex items-center gap-2 bg-[#B45309] hover:bg-amber-800 disabled:opacity-50 text-white font-bold text-xs px-5 py-2.5 rounded-lg cursor-pointer transition-colors"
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
