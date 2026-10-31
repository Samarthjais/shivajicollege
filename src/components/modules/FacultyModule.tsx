/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useERP } from '../../context/ERPContext';
import { FacultyMember, AdminOfficer } from '../../types/erp';
import {
  UserCheck,
  Plus,
  Search,
  Mail,
  Phone,
  Building,
  Clock,
  BookOpen,
  Award,
  Landmark,
  Shield,
  Briefcase,
  Camera,
  Edit3,
  ExternalLink,
  ChevronRight,
  Sparkles,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { exportReportToCSV, exportReportToPDF } from '../../utils/reportExport';

const ADMIN_AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1580894732444-8ecded7900cd?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop&q=80',
];

export const FacultyModule: React.FC = () => {
  const {
    faculty,
    adminOfficers,
    leaveRequests,
    payrollRecords,
    activeStaffProfile,
    currentRole,
    createFacultyMember,
    createAdminOfficer,
    updateAdminOfficer,
    submitLeaveRequest,
    updateLeaveStatus,
    disbursePayroll,
    canEditOverall,
    canEditAccounts,
    activeModuleSubTab,
    setActiveModuleSubTab,
  } = useERP();

  const [activeTabState, setActiveTabState] = useState<'administration' | 'faculty' | 'hr_payroll'>(() => {
    if (currentRole === 'accounts') return 'hr_payroll';
    if (
      activeModuleSubTab === 'administration' ||
      activeModuleSubTab === 'faculty' ||
      activeModuleSubTab === 'hr_payroll'
    ) {
      return activeModuleSubTab;
    }
    return 'administration';
  });

  useEffect(() => {
    if (currentRole === 'accounts') {
      setActiveTabState('hr_payroll');
      return;
    }
    if (
      activeModuleSubTab === 'administration' ||
      activeModuleSubTab === 'faculty' ||
      activeModuleSubTab === 'hr_payroll'
    ) {
      setActiveTabState(activeModuleSubTab);
    }
  }, [activeModuleSubTab, currentRole]);

  const activeTab = activeTabState;
  const setActiveTab = (tab: 'administration' | 'faculty' | 'hr_payroll') => {
    setActiveTabState(tab);
    setActiveModuleSubTab(tab);
  };
  const effectiveTab = currentRole === 'accounts' ? 'hr_payroll' : activeTab;
  const [searchFilter, setSearchFilter] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');

  // Leave Request Form
  const [leaveType, setLeaveType] = useState<'Casual Leave' | 'Academic Duty Leave' | 'Medical Leave' | 'Sabbatical'>('Academic Duty Leave');
  const [leaveFrom, setLeaveFrom] = useState('2026-11-10');
  const [leaveTo, setLeaveTo] = useState('2026-11-12');
  const [leaveReason, setLeaveReason] = useState('');

  // New Faculty Modal
  const [showNewFacultyModal, setShowNewFacultyModal] = useState(false);
  const [facultyName, setFacultyName] = useState('');
  const [facultyTitle, setFacultyTitle] = useState<FacultyMember['title']>('Associate Professor');
  const [facultyDept, setFacultyDept] = useState('School of Computing');
  const [facultyEmail, setFacultyEmail] = useState('');
  const [facultyPhone, setFacultyPhone] = useState('');
  const [facultyOffice, setFacultyOffice] = useState('Turing Hall, Suite 210');
  const [facultyCourses, setFacultyCourses] = useState('');
  const [facultyHours, setFacultyHours] = useState('Tue / Thu 02:00 - 04:00 PM');

  // New Admin Officer Modal
  const [showNewAdminModal, setShowNewAdminModal] = useState(false);
  const [adminName, setAdminName] = useState('');
  const [adminTitle, setAdminTitle] = useState('');
  const [adminDivision, setAdminDivision] = useState<AdminOfficer['division']>('Academic Affairs & Provost');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminOffice, setAdminOffice] = useState('University Hall, Suite 300');
  const [adminPhotoUrl, setAdminPhotoUrl] = useState(ADMIN_AVATAR_PRESETS[0]);
  const [adminBio, setAdminBio] = useState('');
  const [adminResponsibilities, setAdminResponsibilities] = useState('');
  const [adminHours, setAdminHours] = useState('Mon - Fri 09:00 AM - 04:00 PM');

  // Edit Admin Officer Modal
  const [editingOfficer, setEditingOfficer] = useState<AdminOfficer | null>(null);
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editOffice, setEditOffice] = useState('');
  const [editHours, setEditHours] = useState('');

  // Filtered Administration Officers (hardened against null/undefined fields)
  const filteredAdmins = useMemo(() => {
    const q = (searchFilter || '').trim().toLowerCase();
    return (adminOfficers || []).filter((adm) => {
      if (!adm || typeof adm !== 'object') return false;
      const matchesSearch =
        !q ||
        String(adm.name || '').toLowerCase().includes(q) ||
        String(adm.title || '').toLowerCase().includes(q) ||
        String(adm.division || '').toLowerCase().includes(q) ||
        String(adm.office || '').toLowerCase().includes(q);
      const matchesDivision = divisionFilter === 'All' || adm.division === divisionFilter;
      return matchesSearch && matchesDivision;
    });
  }, [adminOfficers, searchFilter, divisionFilter]);

  // Filtered Faculty (hardened against null/undefined fields)
  const filteredFaculty = useMemo(() => {
    const q = (searchFilter || '').trim().toLowerCase();
    return (faculty || []).filter((f) => {
      if (!f || typeof f !== 'object') return false;
      const matchesSearch =
        !q ||
        String(f.name || '').toLowerCase().includes(q) ||
        String(f.department || '').toLowerCase().includes(q) ||
        String(f.email || '').toLowerCase().includes(q);
      const matchesDept = deptFilter === 'All' || f.department === deptFilter;
      return matchesSearch && matchesDept;
    });
  }, [faculty, searchFilter, deptFilter]);

  const handleCreateFaculty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!facultyName) return;

    createFacultyMember({
      faculty_id: `FAC-${String(faculty.length + 1001)}`,
      name: facultyName,
      title: facultyTitle,
      department: facultyDept,
      email: facultyEmail || `${facultyName.toLowerCase().replace(/\s+/g, '.')}@apexstate.edu`,
      phone: facultyPhone || '+1 (408) 555-8900',
      office: facultyOffice || 'Academic Quad, Room 100',
      courses_taught: facultyCourses ? [facultyCourses] : ['Undergraduate Seminar'],
      office_hours: facultyHours || 'By appointment',
    });

    setShowNewFacultyModal(false);
    setFacultyName('');
    setFacultyEmail('');
    setFacultyCourses('');
  };

  const handleCreateAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminName || !adminTitle) return;

    createAdminOfficer({
      employee_id: `ADM-EXEC-${String(adminOfficers.length + 1).padStart(2, '0')}`,
      name: adminName,
      title: adminTitle,
      division: adminDivision,
      email: adminEmail || `${adminName.toLowerCase().replace(/\s+/g, '.')}@apexstate.edu`,
      phone: adminPhone || '+1 (408) 555-8000',
      office: adminOffice || 'University Hall, Suite 100',
      photo_url: adminPhotoUrl || ADMIN_AVATAR_PRESETS[0],
      bio: adminBio || 'University executive officer stewarding campus operations and academic excellence.',
      responsibilities: adminResponsibilities
        ? adminResponsibilities.split(',').map((s) => s.trim())
        : ['Department Administration & Oversight'],
      office_hours: adminHours || 'By appointment',
      appointed_year: new Date().getFullYear(),
    });

    setShowNewAdminModal(false);
    setAdminName('');
    setAdminTitle('');
    setAdminBio('');
    setAdminResponsibilities('');
  };

  const handleOpenEditOfficer = (officer: AdminOfficer) => {
    setEditingOfficer(officer);
    setEditPhotoUrl(officer.photo_url);
    setEditBio(officer.bio);
    setEditTitle(officer.title);
    setEditOffice(officer.office);
    setEditHours(officer.office_hours);
  };

  const handleSaveOfficer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOfficer) return;

    updateAdminOfficer(editingOfficer.id, {
      photo_url: editPhotoUrl,
      bio: editBio,
      title: editTitle,
      office: editOffice,
      office_hours: editHours,
    });

    setEditingOfficer(null);
  };

  const handleLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveReason.trim()) return;
    const startMs = new Date(`${leaveFrom}T00:00:00`).getTime();
    const endMs = new Date(`${leaveTo}T00:00:00`).getTime();
    if (!isNaN(startMs) && !isNaN(endMs) && endMs < startMs) {
      return;
    }
    const computedDays =
      !isNaN(startMs) && !isNaN(endMs)
        ? Math.max(1, Math.round((endMs - startMs) / 86400000) + 1)
        : 1;
    submitLeaveRequest({
      staff_id: activeStaffProfile.staffId,
      staff_name: activeStaffProfile.name,
      designation: activeStaffProfile.designation,
      department: activeStaffProfile.department || 'School of Computing',
      leave_type: leaveType,
      from_date: leaveFrom,
      to_date: leaveTo,
      days: computedDays,
      reason: leaveReason.trim(),
    });
    setLeaveReason('');
  };

  const handleExportFacultyReport = (format: 'csv' | 'pdf') => {
    const dateStamp = new Date().toISOString().split('T')[0];

    if (effectiveTab === 'hr_payroll') {
      const headers = [
        'Payslip No',
        'Staff ID',
        'Employee Name',
        'Designation',
        'Month',
        'Basic + DA/HRA (INR)',
        'PF & Tax Deductions (INR)',
        'Net Salary (INR)',
        'Disbursement Status',
      ];
      const rows = payrollRecords.map((p) => [
        p.payslip_no,
        p.staff_id,
        p.staff_name,
        p.designation,
        p.month,
        `₹${(p.basic_pay + p.da_hra_allowances).toLocaleString('en-IN')}`,
        `₹${p.pf_tax_deductions.toLocaleString('en-IN')}`,
        `₹${p.net_salary.toLocaleString('en-IN')}`,
        p.status,
      ]);

      if (format === 'csv') {
        exportReportToCSV({
          filename: `Payroll_7thCPC_Report_${dateStamp}`,
          headers,
          rows,
        });
      } else {
        const totalNetSalary = payrollRecords.reduce((sum, p) => sum + p.net_salary, 0);
        const disbursedCount = payrollRecords.filter((p) => p.status === 'Disbursed').length;
        exportReportToPDF({
          filename: `Payroll_7thCPC_Report_${dateStamp}`,
          title: '7th CPC Monthly Payroll & Salary Disbursement Report',
          subtitle: `Bursar & Payroll Section · Total Payslips: ${payrollRecords.length}`,
          generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
          summaryItems: [
            { label: 'Total Payslips', value: `${payrollRecords.length}` },
            { label: 'Disbursed', value: `${disbursedCount} Records` },
            { label: 'Pending Disbursement', value: `${payrollRecords.length - disbursedCount} Records` },
            { label: 'Total Net Outlay', value: `₹${totalNetSalary.toLocaleString('en-IN')}` },
          ],
          headers,
          rows,
        });
      }
      return;
    }

    if (effectiveTab === 'administration') {
      const headers = [
        'Employee ID',
        'Officer Name',
        'Official Title',
        'Administrative Division',
        'Email',
        'Phone',
        'Office Location',
        'Appointed Year',
      ];
      const rows = filteredAdmins.map((a) => [
        a.employee_id,
        a.name,
        a.title,
        a.division,
        a.email,
        a.phone,
        a.office,
        a.appointed_year,
      ]);

      if (format === 'csv') {
        exportReportToCSV({
          filename: `University_Administration_Directory_${dateStamp}`,
          headers,
          rows,
        });
      } else {
        exportReportToPDF({
          filename: `University_Administration_Directory_${dateStamp}`,
          title: 'University Executive Administration & Leadership Directory',
          subtitle: `Division Filter: ${divisionFilter} · Total Officers: ${filteredAdmins.length}`,
          generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
          summaryItems: [
            { label: 'Total Officers', value: `${filteredAdmins.length}` },
            { label: 'Division Scope', value: divisionFilter },
          ],
          headers,
          rows,
        });
      }
      return;
    }

    // Default: Academic Faculty Directory
    const headers = [
      'Faculty ID',
      'Full Name',
      'Academic Title',
      'Department',
      'Email',
      'Phone',
      'Office Room',
      'Courses Taught',
      'Office Hours',
    ];
    const rows = filteredFaculty.map((f) => [
      f.faculty_id,
      f.name,
      f.title,
      f.department,
      f.email,
      f.phone,
      f.office,
      f.courses_taught.join('; '),
      f.office_hours,
    ]);

    if (format === 'csv') {
      exportReportToCSV({
        filename: `Academic_Faculty_Directory_${dateStamp}`,
        headers,
        rows,
      });
    } else {
      exportReportToPDF({
        filename: `Academic_Faculty_Directory_${dateStamp}`,
        title: 'Academic Faculty & Departmental Chairs Directory',
        subtitle: `Department Filter: ${deptFilter} · Total Faculty: ${filteredFaculty.length}`,
        generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
        summaryItems: [
          { label: 'Faculty Exported', value: `${filteredFaculty.length}` },
          { label: 'Department Filter', value: deptFilter },
        ],
        headers,
        rows,
      });
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            {currentRole === 'accounts'
              ? '7th CPC Payroll & Salary Disbursement Ledger'
              : 'Faculty, HR, Leave & Payroll Management'}
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              {currentRole === 'accounts' ? 'Bursar Payroll Section' : 'Module C · HR & Leadership'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {currentRole === 'accounts'
              ? 'Verify monthly 7th CPC salary calculations, PF & tax deductions, and authorize net salary disbursements'
              : 'Executive administration, academic faculty directory, leave approvals, and restricted 7th CPC payroll payslips'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => handleExportFacultyReport('csv')}
            className="flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-lg shadow-2xs cursor-pointer transition-colors"
            title="Export current report to CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportFacultyReport('pdf')}
            className="flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-lg shadow-2xs cursor-pointer transition-colors"
            title="Export current report to PDF"
          >
            <FileText className="w-3.5 h-3.5 text-[#9E1B34]" />
            <span>Export PDF</span>
          </button>

          {canEditOverall ? (
            effectiveTab === 'administration' ? (
              <button
                onClick={() => setShowNewAdminModal(true)}
                className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Appoint Administrative Officer</span>
              </button>
            ) : (
              <button
                onClick={() => setShowNewFacultyModal(true)}
                className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Appoint Faculty</span>
              </button>
            )
          ) : (
            <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
              {currentRole === 'accounts'
                ? `Bursar Payroll Scope (${activeStaffProfile.staffId})`
                : `Scoped Staff View (${activeStaffProfile.staffId})`}
            </span>
          )}
        </div>
      </div>

      {/* Tabs (Accountant sees only the 7th CPC Payroll Ledger tab) */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        {currentRole !== 'accounts' && (
          <>
            <button
              onClick={() => setActiveTab('administration')}
              className={`px-4 py-2 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 ${
                effectiveTab === 'administration'
                  ? 'border-indigo-600 text-indigo-600 bg-indigo-50/50'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Landmark className="w-3.5 h-3.5 text-indigo-600" />
              <span>University Administration &amp; Leadership ({adminOfficers.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('faculty')}
              className={`px-4 py-2 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 ${
                effectiveTab === 'faculty'
                  ? 'border-indigo-600 text-indigo-600 bg-indigo-50/50'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Academic Faculty &amp; Chairs ({faculty.length})</span>
            </button>
          </>
        )}

        <button
          onClick={() => setActiveTab('hr_payroll')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 ${
            effectiveTab === 'hr_payroll'
              ? 'border-indigo-600 text-indigo-600 bg-indigo-50/50'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5 text-emerald-700" />
          <span>
            {currentRole === 'accounts'
              ? `7th CPC Payroll & Monthly Payslip Ledger (${payrollRecords.length})`
              : `HR Leave & 7th CPC Payroll (${payrollRecords.length})`}
          </span>
        </button>
      </div>

      {/* =========================================================================
          TAB 1: UNIVERSITY ADMINISTRATION PHOTO PROFILES (NEW)
         ========================================================================= */}
      {effectiveTab === 'administration' && (
        <div className="space-y-5">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-2 flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search administrator name, title, or office..."
                className="w-full text-xs bg-transparent border-0 outline-hidden text-slate-800 placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              {[
                { id: 'All', label: 'All Divisions' },
                { id: 'Office of the President', label: 'Chancellor' },
                { id: 'Academic Affairs & Provost', label: 'Provost' },
                { id: 'Enrollment & Registrar', label: 'Registrar' },
                { id: 'Student Affairs & Campus Life', label: 'Student Affairs' },
                { id: 'Finance & Bursar', label: 'Finance' },
                { id: 'Campus Security & Facilities', label: 'IT & Facilities' },
              ].map((div) => (
                <button
                  key={div.id}
                  onClick={() => setDivisionFilter(div.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    divisionFilter === div.id
                      ? 'bg-indigo-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {div.label}
                </button>
              ))}
            </div>
          </div>

          {/* Administration Photo Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredAdmins.map((officer) => (
              <div
                key={officer.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs hover:shadow-xs transition-shadow flex flex-col justify-between"
              >
                <div>
                  {/* Decorative Banner */}
                  <div className="h-16 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-800 p-3 flex items-start justify-between">
                    <span className="font-mono text-[10px] font-bold text-white bg-white/20 backdrop-blur-xs px-2 py-0.5 rounded">
                      {officer.employee_id}
                    </span>
                    <span className="text-[10px] font-bold text-indigo-200 bg-indigo-900/60 px-2 py-0.5 rounded-full">
                      Appointed {officer.appointed_year}
                    </span>
                  </div>

                  {/* Photo & Identity Section */}
                  <div className="px-5 pb-3 -mt-9 flex items-end justify-between">
                    <div className="relative group">
                      <img
                        src={officer.photo_url || ADMIN_AVATAR_PRESETS[0]}
                        alt={officer.name}
                        className="w-20 h-20 rounded-2xl object-cover border-4 border-white shadow-md bg-white"
                      />
                      <button
                        onClick={() => handleOpenEditOfficer(officer)}
                        title="Update portrait photo"
                        className="absolute inset-0 bg-slate-900/60 rounded-2xl text-white opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-opacity cursor-pointer border-4 border-white"
                      >
                        <Camera className="w-4 h-4" />
                        <span className="text-[9px] font-bold mt-0.5">Edit</span>
                      </button>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                        {officer.division.split('&')[0]}
                      </span>
                    </div>
                  </div>

                  <div className="px-5 space-y-3">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">{officer.name}</h3>
                      <div className="text-xs font-semibold text-indigo-700 leading-tight mt-0.5">
                        {officer.title}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{officer.division}</div>
                    </div>

                    {/* Bio statement */}
                    <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg leading-relaxed italic">
                      "{officer.bio}"
                    </p>

                    {/* Key Responsibilities */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Institutional Governance & Oversight
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {officer.responsibilities.map((resp, i) => (
                          <span
                            key={i}
                            className="text-[10px] font-medium bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md"
                          >
                            {resp}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Office and Contact */}
                    <div className="text-xs space-y-1.5 text-slate-600 border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-2">
                        <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{officer.office}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{officer.email}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{officer.phone}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="text-[11px] text-slate-500">{officer.office_hours}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="p-4 bg-slate-50/80 border-t border-slate-100 mt-4 flex items-center justify-between gap-2">
                  {canEditOverall ? (
                    <button
                      onClick={() => handleOpenEditOfficer(officer)}
                      className="w-full py-1.5 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Edit Photo & Profile</span>
                    </button>
                  ) : (
                    <div className="w-full py-1.5 px-3 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg text-xs font-medium text-center">
                      Leadership Record (Principal Authority)
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: ACADEMIC FACULTY DIRECTORY
         ========================================================================= */}
      {effectiveTab === 'faculty' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-2 flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search professor name, office, or department..."
                className="w-full text-xs bg-transparent border-0 outline-hidden text-slate-800 placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              {['All', 'School of Computing', 'School of Engineering', 'School of Life Sciences', 'School of Management'].map((dept) => (
                <button
                  key={dept}
                  onClick={() => setDeptFilter(dept)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors truncate max-w-[160px] ${
                    deptFilter === dept ? 'bg-indigo-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {dept.replace('School of ', '')}
                </button>
              ))}
            </div>
          </div>

          {/* Faculty Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFaculty.map((member) => (
              <div
                key={member.id}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4 hover:shadow-xs transition-shadow"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                      {member.faculty_id}
                    </span>
                    <h3 className="font-bold text-sm text-slate-900 mt-1">{member.name}</h3>
                    <div className="text-xs font-semibold text-indigo-600">{member.title}</div>
                    <div className="text-[11px] text-slate-400">{member.department}</div>
                  </div>

                  <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                    {member.name.split(' ').slice(-1)[0][0]}
                  </div>
                </div>

                <div className="text-xs space-y-1.5 text-slate-600 bg-slate-50 p-3 rounded-lg">
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">{member.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Building className="w-3.5 h-3.5 text-slate-400" />
                    <span>{member.office}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-[11px]">{member.office_hours}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Instruction Courses
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {member.courses_taught.map((c, i) => (
                      <span
                        key={i}
                        className="text-[10px] font-medium bg-slate-100 text-slate-700 px-2 py-0.5 rounded"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 3: HR LEAVE APPLICATIONS & RESTRICTED 7TH CPC PAYROLL
         ========================================================================= */}
      {effectiveTab === 'hr_payroll' && (
        <div className="space-y-6">
          {currentRole !== 'accounts' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Submit Leave Application Form */}
              <form
                onSubmit={handleLeaveSubmit}
                className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs"
              >
                <div className="font-bold text-slate-900 text-sm">
                  Apply for Staff / Academic Duty Leave
                </div>
                <p className="text-[11px] text-slate-500">
                  Applicant: <strong>{activeStaffProfile.name}</strong> ({activeStaffProfile.staffId})
                </p>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Leave Category</label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as any)}
                    className="w-full h-9 border border-slate-300 rounded-lg px-2.5 bg-white"
                  >
                    <option value="Academic Duty Leave">Academic Duty Leave</option>
                    <option value="Casual Leave">Casual Leave</option>
                    <option value="Medical Leave">Medical Leave</option>
                    <option value="Sabbatical">Sabbatical</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">From Date</label>
                    <input
                      type="date"
                      value={leaveFrom}
                      onChange={(e) => setLeaveFrom(e.target.value)}
                      className="w-full h-9 border border-slate-300 rounded-lg px-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">To Date</label>
                    <input
                      type="date"
                      value={leaveTo}
                      onChange={(e) => setLeaveTo(e.target.value)}
                      className="w-full h-9 border border-slate-300 rounded-lg px-2 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reason / Conference Details</label>
                  <input
                    type="text"
                    required
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Enter reason for leave request..."
                    className="w-full h-9 border border-slate-300 rounded-lg px-2.5"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white font-bold cursor-pointer"
                >
                  Submit Leave Application
                </button>
              </form>

              {/* Leave Requests List */}
              <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Staff Leave Register &amp; HOD/Principal Approvals</h3>
                    <p className="text-[11px] text-slate-500">
                      Individual staff see only their own leave records; HODs &amp; Principal approve department leaves
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                        <th className="py-3 px-4">Code &amp; Staff</th>
                        <th className="py-3 px-4">Type &amp; Dates</th>
                        <th className="py-3 px-4">Reason</th>
                        <th className="py-3 px-4">Status</th>
                        {(canEditOverall || currentRole === 'hod') && <th className="py-3 px-4 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {leaveRequests.map((lv) => (
                        <tr key={lv.id}>
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-[#9E1B34]">{lv.leave_code}</div>
                            <div className="font-bold text-slate-900">{lv.staff_name}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">{lv.leave_type}</div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {lv.from_date} → {lv.to_date}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600">{lv.reason}</td>
                          <td className="py-3 px-4 font-bold">
                            <span
                              className={
                                lv.status === 'Approved'
                                  ? 'text-emerald-700'
                                  : lv.status === 'Rejected'
                                  ? 'text-rose-700'
                                  : 'text-amber-700'
                              }
                            >
                              {lv.status}
                            </span>
                          </td>
                          {(canEditOverall || currentRole === 'hod') && (
                            <td className="py-3 px-4 text-right">
                              {lv.status === 'Pending' && (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    onClick={() => updateLeaveStatus(lv.id, 'Approved')}
                                    className="px-2.5 py-1 rounded bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => updateLeaveStatus(lv.id, 'Rejected')}
                                    className="px-2.5 py-1 rounded bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 7th CPC Payroll & Payslips Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Restricted 7th CPC Payroll &amp; Monthly Payslip Ledger
                </h3>
                <p className="text-[11px] text-slate-500">
                  Protected by individual staff privacy: Faculty/Staff see only their own payslip; Accounts &amp; Admin manage disbursements
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                    <th className="py-3 px-4">Payslip No</th>
                    <th className="py-3 px-4">Employee &amp; Designation</th>
                    <th className="py-3 px-4 text-right">Basic + DA/HRA</th>
                    <th className="py-3 px-4 text-right">PF &amp; Tax</th>
                    <th className="py-3 px-4 text-right">Net Salary</th>
                    <th className="py-3 px-4">Status</th>
                    {canEditAccounts && <th className="py-3 px-4 text-right">Bursar Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {payrollRecords.map((pay) => (
                    <tr key={pay.id}>
                      <td className="py-3 px-4 font-mono font-bold text-[#9E1B34]">{pay.payslip_no}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">
                          {pay.staff_name} ({pay.staff_id})
                        </div>
                        <div className="text-[11px] text-slate-500">{pay.designation}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        ₹{(pay.basic_pay + pay.da_hra_allowances).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-rose-700">
                        -₹{pay.pf_tax_deductions.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                        ₹{pay.net_salary.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800">
                        {pay.status} ({pay.month})
                      </td>
                      {canEditAccounts && (
                        <td className="py-3 px-4 text-right">
                          {pay.status !== 'Disbursed' && (
                            <button
                              onClick={() => disbursePayroll(pay.id)}
                              className="px-3 py-1 rounded bg-[#181114] text-white font-bold text-[11px] cursor-pointer"
                            >
                              Disburse Salary
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: EDIT ADMINISTRATIVE OFFICER PHOTO & PROFILE
         ========================================================================= */}
      {editingOfficer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Update Executive Photo & Profile</h2>
                <p className="text-slate-500 text-[11px] mt-0.5">
                  Update portrait image URL, preset selection, title, and bio for {editingOfficer.name}
                </p>
              </div>
              <button
                onClick={() => setEditingOfficer(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveOfficer} className="space-y-4">
              {/* Photo Preview & URL */}
              <div className="space-y-2">
                <label className="block font-semibold text-slate-700">Executive Portrait Photograph</label>
                <div className="flex items-center gap-4">
                  <img
                    src={editPhotoUrl || ADMIN_AVATAR_PRESETS[0]}
                    alt="Preview"
                    className="w-16 h-16 rounded-xl object-cover border-2 border-indigo-200 shadow-sm"
                  />
                  <div className="flex-1 space-y-1">
                    <input
                      type="url"
                      value={editPhotoUrl}
                      onChange={(e) => setEditPhotoUrl(e.target.value)}
                      placeholder="Enter photo URL..."
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 focus:border-indigo-500 outline-hidden"
                    />
                    <div className="text-[10px] text-slate-400">Or pick from curated leadership portrait presets:</div>
                  </div>
                </div>

                {/* Presets */}
                <div className="flex items-center gap-2 pt-1 overflow-x-auto">
                  {ADMIN_AVATAR_PRESETS.map((url, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setEditPhotoUrl(url)}
                      className={`relative rounded-lg overflow-hidden border-2 cursor-pointer transition-transform shrink-0 ${
                        editPhotoUrl === url ? 'border-indigo-600 scale-105 shadow-xs' : 'border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <img src={url} alt={`Preset ${i}`} className="w-9 h-9 object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Official Executive Title</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 focus:border-indigo-500 outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Executive Leadership Bio</label>
                <textarea
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 focus:border-indigo-500 outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Office Location</label>
                  <input
                    type="text"
                    value={editOffice}
                    onChange={(e) => setEditOffice(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Office Hours</label>
                  <input
                    type="text"
                    value={editHours}
                    onChange={(e) => setEditHours(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingOfficer(null)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg cursor-pointer shadow-xs"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: APPOINT NEW ADMINISTRATIVE OFFICER
         ========================================================================= */}
      {showNewAdminModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg p-6 space-y-4 text-xs">
            <h2 className="text-sm font-bold text-slate-900">Appoint Administrative Officer</h2>
            <form onSubmit={handleCreateAdmin} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name & Credentials</label>
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="e.g. Dr. Arthur Pendelton, Ph.D."
                  className="w-full h-8 border border-slate-300 rounded px-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Administrative Title</label>
                  <input
                    type="text"
                    required
                    value={adminTitle}
                    onChange={(e) => setAdminTitle(e.target.value)}
                    placeholder="e.g. Dean of Graduate Studies"
                    className="w-full h-8 border border-slate-300 rounded px-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Executive Division</label>
                  <select
                    value={adminDivision}
                    onChange={(e) => setAdminDivision(e.target.value as AdminOfficer['division'])}
                    className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                  >
                    <option value="Office of the President">Office of the President</option>
                    <option value="Academic Affairs & Provost">Academic Affairs & Provost</option>
                    <option value="Enrollment & Registrar">Enrollment & Registrar</option>
                    <option value="Student Affairs & Campus Life">Student Affairs & Campus Life</option>
                    <option value="Finance & Bursar">Finance & Bursar</option>
                    <option value="Campus Security & Facilities">Campus Security & Facilities</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Photo URL</label>
                <input
                  type="url"
                  value={adminPhotoUrl}
                  onChange={(e) => setAdminPhotoUrl(e.target.value)}
                  placeholder="Enter portrait URL..."
                  className="w-full h-8 border border-slate-300 rounded px-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Office Location</label>
                  <input
                    type="text"
                    value={adminOffice}
                    onChange={(e) => setAdminOffice(e.target.value)}
                    className="w-full h-8 border border-slate-300 rounded px-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Direct Phone</label>
                  <input
                    type="text"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="+1 (408) 555-8000"
                    className="w-full h-8 border border-slate-300 rounded px-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Executive Responsibilities (comma separated)</label>
                <input
                  type="text"
                  value={adminResponsibilities}
                  onChange={(e) => setAdminResponsibilities(e.target.value)}
                  placeholder="e.g. Graduate Fellowship Funding, Doctoral Defense Audits"
                  className="w-full h-8 border border-slate-300 rounded px-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Leadership Statement & Bio</label>
                <textarea
                  rows={2}
                  value={adminBio}
                  onChange={(e) => setAdminBio(e.target.value)}
                  placeholder="Summary of responsibilities and institutional portfolio..."
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewAdminModal(false)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded cursor-pointer"
                >
                  Appoint Officer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: APPOINT NEW FACULTY
         ========================================================================= */}
      {showNewFacultyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4 text-xs">
            <h2 className="text-sm font-bold text-slate-900">Appoint Faculty Member</h2>
            <form onSubmit={handleCreateFaculty} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Professor Name</label>
                <input
                  type="text"
                  required
                  value={facultyName}
                  onChange={(e) => setFacultyName(e.target.value)}
                  placeholder="e.g. Dr. Alan Turing"
                  className="w-full h-8 border border-slate-300 rounded px-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Title</label>
                  <select
                    value={facultyTitle}
                    onChange={(e) => setFacultyTitle(e.target.value as FacultyMember['title'])}
                    className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                  >
                    <option value="Professor">Professor</option>
                    <option value="Associate Professor">Associate Professor</option>
                    <option value="Assistant Professor">Assistant Professor</option>
                    <option value="Lecturer">Lecturer</option>
                    <option value="Dean">Dean</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department</label>
                  <select
                    value={facultyDept}
                    onChange={(e) => setFacultyDept(e.target.value)}
                    className="w-full h-8 border border-slate-300 rounded px-2 bg-white"
                  >
                    <option value="School of Computing">School of Computing</option>
                    <option value="School of Engineering">School of Engineering</option>
                    <option value="School of Life Sciences">School of Life Sciences</option>
                    <option value="School of Management">School of Management</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Instruction Courses</label>
                <input
                  type="text"
                  value={facultyCourses}
                  onChange={(e) => setFacultyCourses(e.target.value)}
                  placeholder="e.g. CS-301 Operating Systems"
                  className="w-full h-8 border border-slate-300 rounded px-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Office Location</label>
                  <input
                    type="text"
                    value={facultyOffice}
                    onChange={(e) => setFacultyOffice(e.target.value)}
                    className="w-full h-8 border border-slate-300 rounded px-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Office Hours</label>
                  <input
                    type="text"
                    value={facultyHours}
                    onChange={(e) => setFacultyHours(e.target.value)}
                    className="w-full h-8 border border-slate-300 rounded px-2"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewFacultyModal(false)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded cursor-pointer"
                >
                  Appoint Faculty
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
