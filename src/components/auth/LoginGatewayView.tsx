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
  Globe,
  Copy,
  Check,
  UserPlus,
  ShieldCheck,
  KeyRound,
  Mail,
  Smartphone,
  RefreshCw,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { UserRole } from '../../types/erp';

export const LoginGatewayView: React.FC = () => {
  const {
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

  const [portalMode, setPortalMode] = useState<'student' | 'staff' | 'parent'>('student');
  const [studentSubMode, setStudentSubMode] = useState<'signin' | 'activate' | 'otp_login' | 'forgot'>('signin');

  // Official Student & Parent Login State (No hardcoded demo student credentials)
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    loginStudentOptions[0]?.id || ''
  );
  const [studentIdentifierInput, setStudentIdentifierInput] = useState<string>('');
  const [studentPassword, setStudentPassword] = useState<string>('');
  const [contactIdentifierInput, setContactIdentifierInput] = useState<string>('');
  const [otpChannel, setOtpChannel] = useState<'email' | 'sms'>('email');
  const [otpOrTokenInput, setOtpOrTokenInput] = useState<string>('');
  const [verificationGrantToken, setVerificationGrantToken] = useState<string | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState<string>('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState<string>('');
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [loginErrorMsg, setLoginErrorMsg] = useState<string | null>(null);
  const [loginErrorCode, setLoginErrorCode] = useState<string | null>(null);
  const [loginSuccessMsg, setLoginSuccessMsg] = useState<string | null>(null);

  // OTP Countdown & Cooldown State
  const [otpCooldownRemaining, setOtpCooldownRemaining] = useState<number>(0);
  const [otpExpiryRemaining, setOtpExpiryRemaining] = useState<number>(0);
  const [maskedOtpDestination, setMaskedOtpDestination] = useState<string | null>(null);
  const [providerNotice, setProviderNotice] = useState<{
    providerConfigured: boolean;
    providerName: string;
    missingEnvVars: string[];
    setupNotice: string;
  } | null>(null);
  const [dispatchPreview, setDispatchPreview] = useState<{
    otpCode: string;
    activationCode?: string;
    activationLink?: string;
    expiresAtIso: string;
  } | null>(null);

  const [parentNameInput, setParentNameInput] = useState<string>('');
  const [parentPasscodeInput, setParentPasscodeInput] = useState<string>('');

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
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);
  const [showCustomOnboard, setShowCustomOnboard] = useState<boolean>(false);
  const [customUserName, setCustomUserName] = useState<string>('');
  const [customUserEmail, setCustomUserEmail] = useState<string>('');
  const [customUserRole, setCustomUserRole] = useState<UserRole>('faculty');
  const [customUserDept] = useState<string>('Department of Computer Science');
  const [copiedLiveUrl, setCopiedLiveUrl] = useState<boolean>(false);

  const activeStudentObj =
    loginStudentOptions.find((s) => s.id === selectedStudentId) || loginStudentOptions[0];

  // Live 1-second timer for OTP resend cooldown and 5-minute OTP expiry
  useEffect(() => {
    if (otpCooldownRemaining <= 0 && otpExpiryRemaining <= 0) return;
    const interval = setInterval(() => {
      setOtpCooldownRemaining((prev) => (prev > 0 ? prev - 1 : 0));
      setOtpExpiryRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [otpCooldownRemaining, otpExpiryRemaining]);

  // Automatically pre-select role portal or student activation link when visiting via query parameters
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const activateParam = params.get('student_activate');
    if (activateParam === '1') {
      setPortalMode('student');
      setStudentSubMode('activate');
      const stuId = params.get('student_id') || '';
      const email = params.get('email') || '';
      const code = params.get('code') || '';
      if (stuId) setStudentIdentifierInput(stuId);
      if (email) setContactIdentifierInput(email);
      if (code) setOtpOrTokenInput(code);
      setDeepLinkNotice('Student Account Activation link detected. Verify your token and set your personal password.');
      return;
    }

    const roleParam = params.get('role')?.trim().toLowerCase();
    if (!roleParam) return;

    if (roleParam === 'student') {
      setPortalMode('student');
      setDeepLinkNotice('Student Portal pre-selected from shared live invite link.');
    } else if (roleParam === 'parent') {
      setPortalMode('parent');
      setDeepLinkNotice('Parent / Guardian Portal pre-selected from shared live invite link.');
    } else {
      const idx = staffPersonas.findIndex((p) => p.role === roleParam);
      if (idx >= 0) {
        const preset = staffPersonas[idx];
        setPortalMode('staff');
        setSelectedStaffIdx(idx);
        setSelectedStaffRole(preset.role);
        setStaffNameInput(preset.name);
        setStaffIdInput(preset.staffId);
        setStaffDesignationInput(preset.designation);
        setStaffDeptInput(preset.department);
        setStaffPassword(preset.accessCode);
        setDeepLinkNotice(`${preset.label} (${preset.name}) pre-selected from shared live invite link.`);
      }
    }
  }, []);

  const switchStudentSubMode = (nextMode: 'signin' | 'activate' | 'otp_login' | 'forgot') => {
    setStudentSubMode(nextMode);
    setLoginErrorMsg(null);
    setLoginErrorCode(null);
    setLoginSuccessMsg(null);
    setVerificationGrantToken(null);
    setOtpOrTokenInput('');
    setDispatchPreview(null);
  };

  const handleCustomLiveLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customUserName.trim();
    if (!cleanName) {
      setLoginErrorMsg('Please enter your full name to launch a custom live session.');
      return;
    }
    if (customUserRole === 'parent') {
      if (!activeStudentObj) {
        setLoginErrorMsg('No enrolled ward record available. Please enroll a student first.');
        return;
      }
      loginAsParent(activeStudentObj.id, cleanName);
      return;
    }
    const matchedPersona = staffPersonas.find((p) => p.role === customUserRole) || staffPersonas[0];
    const generatedStaffId = `DU-LIVE-${customUserRole.toUpperCase().slice(0, 4)}-${Math.floor(100 + Math.random() * 899)}`;
    loginAsStaff(
      customUserRole,
      cleanName,
      generatedStaffId,
      matchedPersona.designation,
      customUserDept || matchedPersona.department
    );
  };

  const handleStudentIdentifierChange = (val: string) => {
    setStudentIdentifierInput(val);
    setLoginErrorMsg(null);
    setLoginErrorCode(null);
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

  const handleRequestOtp = async () => {
    setLoginErrorMsg(null);
    setLoginErrorCode(null);
    setLoginSuccessMsg(null);

    const cleanId = studentIdentifierInput.trim();
    if (!cleanId) {
      setLoginErrorMsg('Please enter your official Student ID or University Email first.');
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
      setLoginErrorMsg(res.error || 'Failed to generate One-Time Token (OTP).');
      setLoginErrorCode(res.errorCode || null);
      if (res.retryAfterSeconds) {
        setOtpCooldownRemaining(res.retryAfterSeconds);
      }
      return;
    }

    setVerificationGrantToken(null);
    setMaskedOtpDestination(res.maskedDestination || null);
    setOtpExpiryRemaining(res.expiresInSeconds || 300);
    setOtpCooldownRemaining(res.resendCooldownSeconds || 60);
    setProviderNotice(res.providerStatus || null);
    setDispatchPreview(res.dispatchPreview || null);
    setLoginSuccessMsg(
      `Generated 6-digit One-Time Token (OTP) for ${res.studentId || cleanId} (${res.maskedDestination || otpChannel}). Valid for 5 minutes.`
    );
  };

  const handleVerifyOtpStep = async () => {
    setLoginErrorMsg(null);
    setLoginErrorCode(null);
    const cleanId = studentIdentifierInput.trim();
    const cleanCode = otpOrTokenInput.trim();
    if (!cleanId || !cleanCode) {
      setLoginErrorMsg('Please enter both your Student ID and the 6-digit OTP or Activation Code.');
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
      setLoginErrorMsg(res.error || 'OTP verification failed.');
      setLoginErrorCode(res.errorCode || null);
      return;
    }

    setVerificationGrantToken(res.verificationGrantToken);
    setLoginSuccessMsg(
      studentSubMode === 'otp_login'
        ? 'OTP verified! Signing in to your Student Dashboard...'
        : 'One-Time Token verified! Please set your personal password below to finish.'
    );
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErrorMsg(null);
    setLoginErrorCode(null);
    setLoginSuccessMsg(null);

    const cleanIdentifier = studentIdentifierInput.trim();
    if (!cleanIdentifier) {
      setLoginErrorMsg('Please enter your officially assigned Student ID or University Email.');
      return;
    }

    // 1. STUDENT ID + PASSWORD SIGN IN
    if (studentSubMode === 'signin') {
      if (!studentPassword.trim()) {
        setLoginErrorMsg('Please enter your official student account password.');
        return;
      }
      setIsBusy(true);
      const authRes = await authenticateStudentWithBackend({
        identifier: cleanIdentifier,
        password: studentPassword,
      });
      setIsBusy(false);

      if (!authRes.success) {
        setLoginErrorMsg(authRes.error || 'Invalid Student ID or password.');
        setLoginErrorCode(authRes.errorCode || null);
      }
      return;
    }

    // 2. ONE-TIME TOKEN (OTP) LOGIN
    if (studentSubMode === 'otp_login') {
      if (!otpOrTokenInput.trim() && !verificationGrantToken) {
        setLoginErrorMsg('Please enter the 6-digit One-Time Token (OTP) to sign in.');
        return;
      }
      setIsBusy(true);
      const authRes = await authenticateStudentWithBackend({
        identifier: cleanIdentifier,
        otpGrantToken: verificationGrantToken || undefined,
        otpCode: verificationGrantToken ? undefined : otpOrTokenInput.trim(),
      });
      setIsBusy(false);

      if (!authRes.success) {
        setLoginErrorMsg(authRes.error || 'OTP Sign-In failed.');
        setLoginErrorCode(authRes.errorCode || null);
      }
      return;
    }

    // 3. FIRST-TIME STUDENT ACCOUNT ACTIVATION
    if (studentSubMode === 'activate') {
      if (!verificationGrantToken && !otpOrTokenInput.trim()) {
        setLoginErrorMsg(
          'Please request and enter your 6-digit OTP or Admin-issued Activation Code (ACT-...) to verify your account.'
        );
        return;
      }
      if (!newPasswordInput || newPasswordInput.length < 8) {
        setLoginErrorMsg('Please set a personal password of at least 8 characters (including a letter and a number).');
        return;
      }
      if (confirmPasswordInput && newPasswordInput !== confirmPasswordInput) {
        setLoginErrorMsg('Passwords do not match. Please confirm your new password.');
        return;
      }

      setIsBusy(true);
      const actRes = await completeStudentAccountActivationWithBackend({
        identifier: cleanIdentifier,
        contactIdentifier: contactIdentifierInput.trim() || undefined,
        verificationGrantToken: verificationGrantToken || undefined,
        otpOrActivationCode: verificationGrantToken ? undefined : otpOrTokenInput.trim(),
        newPassword: newPasswordInput,
      });
      setIsBusy(false);

      if (!actRes.success) {
        setLoginErrorMsg(actRes.error || 'Student account activation failed.');
        setLoginErrorCode(actRes.errorCode || null);
        return;
      }
      setLoginSuccessMsg('Student account activated and status set to Active! Redirecting to your Student Dashboard...');
      return;
    }

    // 4. FORGOT PASSWORD / SECURE PASSWORD RESET VIA OTP
    if (studentSubMode === 'forgot') {
      if (!verificationGrantToken && !otpOrTokenInput.trim()) {
        setLoginErrorMsg('Please request and enter your 6-digit Password Reset OTP first.');
        return;
      }
      if (!newPasswordInput || newPasswordInput.length < 8) {
        setLoginErrorMsg('Please enter a new password of at least 8 characters (including a letter and a number).');
        return;
      }
      if (confirmPasswordInput && newPasswordInput !== confirmPasswordInput) {
        setLoginErrorMsg('New password and confirmation do not match.');
        return;
      }

      setIsBusy(true);
      const resetRes = await resetStudentPasswordWithBackend({
        identifier: cleanIdentifier,
        contactIdentifier: contactIdentifierInput.trim() || undefined,
        verificationGrantToken: verificationGrantToken || undefined,
        otpCode: verificationGrantToken ? undefined : otpOrTokenInput.trim(),
        newPassword: newPasswordInput,
      });
      setIsBusy(false);

      if (!resetRes.success) {
        setLoginErrorMsg(resetRes.error || 'Password reset failed.');
        setLoginErrorCode(resetRes.errorCode || null);
        return;
      }

      setStudentPassword('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setOtpOrTokenInput('');
      setVerificationGrantToken(null);
      setStudentSubMode('signin');
      setLoginSuccessMsg(
        'Your password has been securely reset! Please sign in below using your Student ID and new password.'
      );
    }
  };

  const handleParentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudentObj) {
      setLoginErrorMsg('No enrolled student ward record found. Please contact the College Administration.');
      return;
    }
    loginAsParent(
      activeStudentObj.id,
      parentNameInput.trim() || `Parent of ${activeStudentObj.name}`
    );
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
            Authenticate with your officially issued Student, Parent/Guardian, or 10-Role Staff &amp; Governance credentials.
          </p>
          {deepLinkNotice && (
            <div className="mt-2 inline-block px-3 py-1.5 rounded-lg bg-[#FDF2F4] border border-[#9E1B34]/30 text-[11px] font-semibold text-[#9E1B34]">
              {deepLinkNotice}
            </div>
          )}
        </div>

        {/* Role Switcher: Student vs Parent/Guardian vs Staff/Admin */}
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

        {/* OFFICIAL STUDENT LOGIN & ACTIVATION SYSTEM */}
        {portalMode === 'student' && (
          <form onSubmit={handleStudentSubmit} className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] text-xs text-[#635E56]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#9E1B34] shrink-0" />
                <div>
                  <span className="font-bold text-[#141413]">Official Student Security Gateway: </span>
                  Authenticate with your unique <span className="font-mono font-semibold text-[#141413]">Student ID</span>, activate newly uploaded accounts, or verify via single-use <span className="font-semibold text-[#141413]">6-Digit OTP</span>.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => switchStudentSubMode('signin')}
                  className={`px-2.5 py-1.5 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                    studentSubMode === 'signin'
                      ? 'bg-[#181114] text-white'
                      : 'bg-white border border-[#E6E1DA] text-[#635E56] hover:text-[#141413]'
                  }`}
                >
                  ID &amp; Password
                </button>
                <button
                  type="button"
                  onClick={() => switchStudentSubMode('activate')}
                  className={`px-2.5 py-1.5 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                    studentSubMode === 'activate'
                      ? 'bg-[#9E1B34] text-white'
                      : 'bg-white border border-[#E6E1DA] text-[#635E56] hover:text-[#141413]'
                  }`}
                >
                  Account Activation
                </button>
                <button
                  type="button"
                  onClick={() => switchStudentSubMode('otp_login')}
                  className={`px-2.5 py-1.5 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                    studentSubMode === 'otp_login'
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-white border border-[#E6E1DA] text-[#635E56] hover:text-[#141413]'
                  }`}
                >
                  One-Time Token (OTP)
                </button>
                <button
                  type="button"
                  onClick={() => switchStudentSubMode('forgot')}
                  className={`px-2.5 py-1.5 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                    studentSubMode === 'forgot'
                      ? 'bg-amber-700 text-white'
                      : 'bg-white border border-[#E6E1DA] text-[#635E56] hover:text-[#141413]'
                  }`}
                >
                  Forgot Password
                </button>
              </div>
            </div>

            {loginErrorMsg && (
              <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{loginErrorMsg}</span>
                </div>
                {loginErrorCode === 'ACCOUNT_PENDING_ACTIVATION' && studentSubMode !== 'activate' && (
                  <button
                    type="button"
                    onClick={() => switchStudentSubMode('activate')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#9E1B34] text-white text-[11px] font-bold cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Open Student Account Activation Now</span>
                  </button>
                )}
              </div>
            )}

            {loginSuccessMsg && (
              <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{loginSuccessMsg}</span>
              </div>
            )}

            {/* SUB-MODE 1: STUDENT ID & PASSWORD SIGN IN */}
            {studentSubMode === 'signin' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Official Student ID or University Email
                  </label>
                  <input
                    type="text"
                    required
                    value={studentIdentifierInput}
                    onChange={(e) => handleStudentIdentifierChange(e.target.value)}
                    placeholder="e.g., STU-2026-1001 or email"
                    className="w-full h-10 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs font-bold text-[#141413]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-[#141413]">
                      Account Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchStudentSubMode('forgot')}
                      className="text-[11px] font-bold text-[#9E1B34] hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={studentPassword}
                    onChange={(e) => setStudentPassword(e.target.value)}
                    placeholder="Enter your student password"
                    className="w-full h-10 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs text-[#141413]"
                  />
                </div>
              </div>
            )}

            {/* SUB-MODES 2, 3, 4: ACCOUNT ACTIVATION, ONE-TIME TOKEN (OTP) LOGIN, & FORGOT PASSWORD */}
            {studentSubMode !== 'signin' && (
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E1DA] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E6E1DA] pb-3">
                  <div>
                    <div className="text-xs font-bold text-[#141413]">
                      {studentSubMode === 'activate'
                        ? 'Step 1: Verify Student Account via Email/Mobile OTP or Activation Code'
                        : studentSubMode === 'otp_login'
                        ? 'One-Time Token (OTP) Verification Sign-In'
                        : 'Secure Password Recovery via One-Time Token (OTP)'}
                    </div>
                    <p className="text-[11px] text-[#635E56]">
                      {studentSubMode === 'activate'
                        ? 'Accounts created by Admin or bulk upload start in Pending Activation status until verified.'
                        : 'Each 6-digit OTP expires in 5 minutes and works only once.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOtpChannel('email')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        otpChannel === 'email'
                          ? 'bg-[#181114] text-white'
                          : 'bg-white border border-[#E6E1DA] text-[#635E56]'
                      }`}
                    >
                      <Mail className="w-3 h-3" />
                      <span>Email OTP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOtpChannel('sms')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        otpChannel === 'sms'
                          ? 'bg-[#181114] text-white'
                          : 'bg-white border border-[#E6E1DA] text-[#635E56]'
                      }`}
                    >
                      <Smartphone className="w-3 h-3" />
                      <span>SMS OTP</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-semibold text-[#141413] mb-1">
                      Official Student ID
                    </label>
                    <input
                      type="text"
                      required
                      value={studentIdentifierInput}
                      onChange={(e) => handleStudentIdentifierChange(e.target.value)}
                      placeholder="e.g., STU-2026-1001"
                      className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs font-bold text-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141413] mb-1">
                      Registered {otpChannel === 'sms' ? 'Mobile Number' : 'Email Address'}
                    </label>
                    <input
                      type="text"
                      value={contactIdentifierInput}
                      onChange={(e) => setContactIdentifierInput(e.target.value)}
                      placeholder={
                        otpChannel === 'sms'
                          ? 'Registered mobile (e.g., +91 98100 00000)'
                          : 'Registered university email'
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs text-[#141413]"
                    />
                  </div>
                  <div>
                    <button
                      type="button"
                      disabled={isBusy || otpCooldownRemaining > 0}
                      onClick={handleRequestOtp}
                      className="w-full h-9 px-3 rounded-lg bg-[#181114] hover:bg-[#2E1D23] disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                      <span>
                        {otpCooldownRemaining > 0
                          ? `Resend OTP in ${otpCooldownRemaining}s`
                          : dispatchPreview
                          ? 'Resend 6-Digit OTP'
                          : 'Send 6-Digit OTP'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Transparent External Provider Status & Verification Dispatch Preview */}
                {providerNotice && (
                  <div className="p-3 rounded-lg bg-amber-50/90 border border-amber-200 text-[11px] text-amber-950 space-y-1.5">
                    <div className="font-bold flex items-center justify-between">
                      <span>Delivery Status: {providerNotice.providerName}</span>
                      {otpExpiryRemaining > 0 && (
                        <span className="font-mono text-amber-800">
                          OTP Expires in {Math.floor(otpExpiryRemaining / 60)}:
                          {String(otpExpiryRemaining % 60).padStart(2, '0')}
                        </span>
                      )}
                    </div>
                    <p>{providerNotice.setupNotice}</p>
                    {!providerNotice.providerConfigured && providerNotice.missingEnvVars.length > 0 && (
                      <div className="font-mono text-[10px] text-amber-900">
                        Required .env keys for live external relay: {providerNotice.missingEnvVars.join(', ')}
                      </div>
                    )}
                    {dispatchPreview && (
                      <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/80">
                        <div className="font-mono text-xs">
                          Single-Use 6-Digit OTP:{' '}
                          <strong className="px-2 py-0.5 rounded bg-white border border-amber-300 text-[#9E1B34]">
                            {dispatchPreview.otpCode}
                          </strong>
                          {dispatchPreview.activationCode && (
                            <span className="ml-2">
                              Activation Code:{' '}
                              <strong className="px-2 py-0.5 rounded bg-white border border-amber-300 text-[#181114]">
                                {dispatchPreview.activationCode}
                              </strong>
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setOtpOrTokenInput(dispatchPreview.otpCode)}
                          className="px-2.5 py-1 rounded bg-[#9E1B34] text-white font-bold text-[10px] cursor-pointer"
                        >
                          Use This OTP ({dispatchPreview.otpCode})
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#141413] mb-1">
                      {studentSubMode === 'activate'
                        ? 'Enter 6-Digit OTP or Admin Activation Code (ACT-...)'
                        : 'Enter 6-Digit One-Time Token (OTP)'}
                      {maskedOtpDestination && (
                        <span className="ml-1.5 text-[10px] font-mono text-[#635E56]">
                          (Sent to {maskedOtpDestination})
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      required
                      value={otpOrTokenInput}
                      onChange={(e) => {
                        setOtpOrTokenInput(e.target.value);
                        setVerificationGrantToken(null);
                      }}
                      placeholder={
                        studentSubMode === 'activate'
                          ? '6-digit OTP (e.g. 482910) or ACT-XXXXXXXX'
                          : 'Enter 6-digit OTP'
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs font-bold text-[#141413]"
                    />
                  </div>
                  <div>
                    <button
                      type="button"
                      disabled={isBusy || !otpOrTokenInput.trim() || Boolean(verificationGrantToken)}
                      onClick={handleVerifyOtpStep}
                      className={`w-full h-9 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        verificationGrantToken
                          ? 'bg-emerald-700 text-white'
                          : 'bg-[#0F766E] hover:bg-teal-800 text-white disabled:opacity-50'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{verificationGrantToken ? 'OTP Verified ✓' : 'Verify OTP Now'}</span>
                    </button>
                  </div>
                </div>

                {(studentSubMode === 'activate' || studentSubMode === 'forgot') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E6E1DA]">
                    <div>
                      <label className="block text-xs font-semibold text-[#141413] mb-1">
                        <Lock className="w-3 h-3 inline mr-1 text-[#9E1B34]" />
                        Set New Personal Password (Min 8 chars, letter + number)
                      </label>
                      <input
                        type="password"
                        required
                        value={newPasswordInput}
                        onChange={(e) => setNewPasswordInput(e.target.value)}
                        placeholder="Create strong password"
                        className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs text-[#141413]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#141413] mb-1">
                        Confirm Personal Password
                      </label>
                      <input
                        type="password"
                        required
                        value={confirmPasswordInput}
                        onChange={(e) => setConfirmPasswordInput(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs text-[#141413]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="submit"
                disabled={isBusy}
                className="flex-1 py-3 px-5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>
                  {studentSubMode === 'activate'
                    ? 'Complete Account Activation & Sign In'
                    : studentSubMode === 'otp_login'
                    ? 'Verify Single-Use OTP & Sign In'
                    : studentSubMode === 'forgot'
                    ? 'Reset Password with Verified OTP'
                    : 'Sign In to Student Portal'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => loginWithGoogle('student')}
                className="py-3 px-5 rounded-lg bg-[#181114] hover:bg-[#2E1D23] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#E5B869]" />
                <span>Sign In with Google (Firebase Auth)</span>
              </button>
            </div>
          </form>
        )}

        {/* PARENT / GUARDIAN LOGIN FORM */}
        {portalMode === 'parent' && (
          <form onSubmit={handleParentSubmit} className="space-y-5">
            <div className="p-3.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] text-xs text-[#635E56]">
              <span className="font-bold text-[#141413]">Parent &amp; Guardian Read-Only Ward Scope: </span>
              Monitor your ward&apos;s live lecture attendance, published semester results, and Principal circulars, or pay your ward&apos;s semester tuition fees online.
            </div>

            {loginErrorMsg && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                {loginErrorMsg}
              </div>
            )}

            {loginStudentOptions.length > 0 ? (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#141413]">
                  Select Linked Ward (Enrolled Student)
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
            ) : (
              <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-900">
                No enrolled student records are currently registered in this session. Once students are enrolled or imported by the University Administration, parents can access their linked ward portal here.
              </div>
            )}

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
                  placeholder="Enter Parent / Guardian Name"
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
                  value={parentPasscodeInput}
                  onChange={(e) => setParentPasscodeInput(e.target.value)}
                  placeholder="Enter Guardian Passcode"
                  className="w-full h-10 px-3 rounded-lg border border-[#E6E1DA] bg-white font-mono text-xs text-[#141413]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!activeStudentObj}
              className="w-full py-3 px-5 rounded-lg bg-[#B45309] hover:bg-amber-800 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>
                {activeStudentObj
                  ? `Open Parent Portal for Ward ${activeStudentObj.name} (${activeStudentObj.student_id})`
                  : 'Open Parent / Guardian Portal'}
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
              Every staff member sees and edits only their own assigned tasks, courses, or records. Select any of the 10 institutional staff/admin roles below:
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

        {/* Firebase Google Authentication & Staff Live Self-Onboarding */}
        <div className="pt-4 border-t border-[#E6E1DA] space-y-3">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="text-[#635E56] flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>
                Live Cloud Firestore (`ai-studio-shivajicollegeer`) &amp; Firebase Auth Active
              </span>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={() => setShowCustomOnboard(!showCustomOnboard)}
                className="px-3 py-2 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFEA] border border-[#E6E1DA] text-[#9E1B34] font-bold text-xs cursor-pointer transition-colors flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{showCustomOnboard ? 'Hide Staff Registration' : 'Staff / Faculty Registration'}</span>
              </button>
              <button
                type="button"
                onClick={() => loginWithGoogle(portalMode)}
                className="px-4 py-2 rounded-lg bg-[#181114] hover:bg-[#2E1D23] text-white font-bold text-xs cursor-pointer transition-colors"
              >
                Sign In with Google
              </button>
            </div>
          </div>

          {showCustomOnboard && (
            <form
              onSubmit={handleCustomLiveLaunch}
              className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E1DA] space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-[#141413]">
                  Live Staff &amp; Faculty Session Registration
                </div>
                <span className="text-[10px] font-mono text-[#635E56]">
                  Persists in Live Session &amp; Audit Logs
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  required
                  value={customUserName}
                  onChange={(e) => setCustomUserName(e.target.value)}
                  placeholder="Your Full Name (e.g., Dr. Rohan Gupta)"
                  className="h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white text-xs text-[#141413]"
                />
                <input
                  type="email"
                  value={customUserEmail}
                  onChange={(e) => setCustomUserEmail(e.target.value)}
                  placeholder="Official Email (optional)"
                  className="h-9 px-3 rounded-lg border border-[#E6E1DA] bg-white text-xs text-[#141413]"
                />
                <select
                  value={customUserRole}
                  onChange={(e) => setCustomUserRole(e.target.value as UserRole)}
                  className="h-9 px-2.5 rounded-lg border border-[#E6E1DA] bg-white text-xs font-semibold text-[#141413]"
                >
                  <option value="faculty">Professor / Faculty</option>
                  <option value="principal">Principal</option>
                  <option value="super_admin">Super Admin</option>
                  <option value="hod">Head of Department (HOD)</option>
                  <option value="accounts">Accounts / Bursar</option>
                  <option value="exam_controller">Controller of Examinations</option>
                  <option value="librarian">Chief Librarian</option>
                  <option value="college_admin">College Admin</option>
                  <option value="auditor">External NAAC Auditor</option>
                </select>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg bg-[#9E1B34] hover:bg-[#7D1529] text-white font-bold text-xs cursor-pointer transition-colors"
                >
                  Launch Staff Session
                </button>
              </div>
            </form>
          )}

          {/* Shareable Public Live URL Bar */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#635E56]">
            <div className="truncate font-mono">
              Public Live URL:{' '}
              <span className="text-[#141413] font-semibold">
                https://ais-pre-d5nsjlpjhx53muoafemnlg-427088604231.asia-east1.run.app
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const url =
                  typeof window !== 'undefined' && window.location.origin
                    ? window.location.origin
                    : 'https://ais-pre-d5nsjlpjhx53muoafemnlg-427088604231.asia-east1.run.app';
                navigator.clipboard?.writeText(url);
                setCopiedLiveUrl(true);
                setTimeout(() => setCopiedLiveUrl(false), 2000);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#E6E1DA] bg-[#FAF8F5] hover:bg-[#F3EFEA] text-[#141413] font-semibold cursor-pointer shrink-0"
            >
              {copiedLiveUrl ? (
                <>
                  <Check className="w-3 h-3 text-emerald-700" />
                  <span className="text-emerald-700">Copied Live URL</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-[#9E1B34]" />
                  <span>Copy Shareable Link</span>
                </>
              )}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
