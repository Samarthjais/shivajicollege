/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useERP } from '../../context/ERPContext';
import { ERPWorkspace } from '../../types/erp';
import {
  Search,
  Users,
  BookOpen,
  GraduationCap,
  Receipt,
  UserCheck,
  Microscope,
  Landmark,
  ArrowRight,
  X,
} from 'lucide-react';

export const AwesomebarModal: React.FC = () => {
  const {
    isAwesomebarOpen,
    setIsAwesomebarOpen,
    setActiveWorkspace,
    setActiveDocType,
    setActiveDocId,
    currentRole,
    students,
    courses,
    programs,
    faculty,
    campusAssets,
    feeInvoices,
  } = useERP();

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsAwesomebarOpen(true);
      } else if (e.key === 'Escape' && isAwesomebarOpen) {
        setIsAwesomebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAwesomebarOpen, setIsAwesomebarOpen]);

  useEffect(() => {
    if (isAwesomebarOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
    }
  }, [isAwesomebarOpen]);

  const searchResults = useMemo(() => {
    const q = query.toLowerCase().trim();
    const isAdminOrStaff =
      currentRole !== 'student' && currentRole !== 'parent' && currentRole !== 'accounts';
    const allShortcuts = [
      {
        type: 'doctype',
        label: currentRole === 'student' ? 'My 360° ID & Attendance' : 'Student Directory',
        sub: 'Students Workspace',
        ws: 'students',
        doc: 'Student',
        icon: Users,
        roles: ['super_admin', 'college_admin', 'principal', 'hod', 'faculty', 'exam_controller', 'librarian', 'staff', 'student'],
      },
      {
        type: 'doctype',
        label: 'Student Management & Bulk Import',
        sub: 'Super Admin & Principal Provisioning',
        ws: 'student_management',
        doc: 'Student',
        icon: GraduationCap,
        roles: ['super_admin', 'principal'],
      },
      {
        type: 'doctype',
        label: currentRole === 'student' ? 'My Courses & Transcript' : 'Course Catalog & Schedules',
        sub: 'Academics Workspace',
        ws: 'academics',
        doc: 'Course',
        icon: BookOpen,
        roles: ['super_admin', 'college_admin', 'principal', 'hod', 'faculty', 'exam_controller', 'auditor', 'student', 'parent'],
      },
      {
        type: 'doctype',
        label: currentRole === 'student' || currentRole === 'parent' ? 'Fee Payment & Receipts' : 'Tuition Fee Invoices',
        sub: 'Tuition & Fees Workspace',
        ws: 'fees',
        doc: 'Fee Invoice',
        icon: Receipt,
        roles: ['super_admin', 'college_admin', 'principal', 'accounts', 'auditor', 'student', 'parent'],
      },
      {
        type: 'doctype',
        label: currentRole === 'accounts' ? '7th CPC Payroll & Salary Ledger' : 'Faculty & Staff Directory',
        sub: currentRole === 'accounts' ? 'Payroll Disbursement Workspace' : 'Faculty & HR Workspace',
        ws: 'faculty',
        doc: 'Faculty',
        icon: UserCheck,
        roles: ['super_admin', 'college_admin', 'principal', 'hod', 'faculty', 'accounts', 'librarian', 'staff'],
      },
      {
        type: 'doctype',
        label: 'Labs & Research Assets',
        sub: 'Campus Assets Workspace',
        ws: 'assets',
        doc: 'Campus Asset',
        icon: Microscope,
        roles: ['super_admin', 'college_admin', 'principal', 'hod', 'faculty', 'librarian', 'staff'],
      },
      {
        type: 'doctype',
        label: 'General Ledger Audit',
        sub: 'Accounting Workspace',
        ws: 'accounting',
        doc: 'General Ledger',
        icon: Landmark,
        roles: ['super_admin', 'college_admin', 'principal', 'accounts', 'auditor'],
      },
    ];
    if (!q) {
      return allShortcuts.filter((item) => item.roles.includes(currentRole));
    }

    const results: any[] = [];

    // Fee Invoices matching (always available to Accounts and authorized roles)
    feeInvoices.forEach((fi) => {
      if (fi.name.toLowerCase().includes(q) || fi.student_name.toLowerCase().includes(q)) {
        results.push({
          type: 'record',
          label: fi.name,
          sub: `Tuition Statement - ${fi.student_name} (₹${fi.grand_total.toLocaleString('en-IN')}) • ${fi.status}`,
          ws: 'fees',
          doc: 'Fee Invoice',
          id: fi.id,
          icon: Receipt,
        });
      }
    });

    if (currentRole !== 'accounts') {
      // Students matching (already role-scoped in ERPContext)
      students.forEach((s) => {
        if (s.name.toLowerCase().includes(q) || s.student_id.toLowerCase().includes(q) || s.program.toLowerCase().includes(q)) {
          results.push({
            type: 'record',
            label: s.name,
            sub: `${s.student_id} • ${s.program} (GPA: ${s.gpa})`,
            ws: currentRole === 'parent' ? 'parent_portal' : 'students',
            doc: 'Student',
            id: s.id,
            icon: Users,
          });
        }
      });

      // Courses matching (already role-scoped in ERPContext)
      courses.forEach((c) => {
        if (c.course_code.toLowerCase().includes(q) || c.course_name.toLowerCase().includes(q) || c.instructor.toLowerCase().includes(q)) {
          results.push({
            type: 'record',
            label: `${c.course_code}: ${c.course_name}`,
            sub: `${c.instructor} • ${c.room} (${c.enrolled_count}/${c.max_capacity} enrolled)`,
            ws: 'academics',
            doc: 'Course',
            id: c.id,
            icon: BookOpen,
          });
        }
      });
    }

    // Faculty & Campus Assets matching (restricted to authorized non-student/non-parent/non-accounts roles)
    if (isAdminOrStaff) {
      faculty.forEach((f) => {
        if (f.name.toLowerCase().includes(q) || f.department.toLowerCase().includes(q) || f.faculty_id.toLowerCase().includes(q)) {
          results.push({
            type: 'record',
            label: `${f.title} ${f.name}`,
            sub: `${f.department} • Office: ${f.office}`,
            ws: 'faculty',
            doc: 'Faculty',
            id: f.id,
            icon: UserCheck,
          });
        }
      });

      campusAssets.forEach((a) => {
        if (a.asset_code.toLowerCase().includes(q) || a.asset_name.toLowerCase().includes(q) || a.location.toLowerCase().includes(q)) {
          results.push({
            type: 'record',
            label: a.asset_name,
            sub: `${a.asset_code} • ${a.location} (₹${a.valuation.toLocaleString('en-IN')})`,
            ws: 'assets',
            doc: 'Campus Asset',
            id: a.id,
            icon: Microscope,
          });
        }
      });
    }

    return results.slice(0, 8);
  }, [query, currentRole, students, courses, feeInvoices, faculty, campusAssets]);

  if (!isAwesomebarOpen) return null;

  const handleSelect = (item: any) => {
    setActiveWorkspace(item.ws as ERPWorkspace);
    if (item.doc) setActiveDocType(item.doc);
    if (item.id) setActiveDocId(item.id);
    else setActiveDocId(null);
    setIsAwesomebarOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-start justify-center pt-20 px-4">
      <div className="w-full max-w-xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-3">
          <Search className="w-5 h-5 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search students, course codes, tuition statements, lab assets..."
            className="flex-1 bg-transparent border-0 outline-hidden text-sm text-slate-900 placeholder:text-slate-400 font-medium"
          />
          <button
            onClick={() => setIsAwesomebarOpen(false)}
            className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2 max-h-80 overflow-y-auto divide-y divide-slate-100">
          {searchResults.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No matching records found for &ldquo;{query}&rdquo;
            </div>
          ) : (
            searchResults.map((item, idx) => {
              const Icon = item.icon || Users;
              return (
                <button
                  key={idx}
                  onClick={() => handleSelect(item)}
                  className="w-full p-2.5 rounded-lg flex items-center justify-between text-left hover:bg-slate-50 transition-colors group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-md bg-slate-100 text-slate-600 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900 group-hover:text-indigo-600">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-500">{item.sub}</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-500 opacity-0 group-hover:opacity-100 transition-all" />
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            Navigate with <kbd className="font-mono bg-white px-1 border border-slate-200 rounded">Tab</kbd>
          </span>
          <span>
            Close with <kbd className="font-mono bg-white px-1 border border-slate-200 rounded">ESC</kbd>
          </span>
        </div>
      </div>
    </div>
  );
};
