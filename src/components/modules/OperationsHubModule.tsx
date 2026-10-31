/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useERP } from '../../context/ERPContext';
import {
  BookOpen,
  Building2,
  Bus,
  Briefcase,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  RotateCcw,
  UserCheck,
  Award,
  MapPin,
  Phone,
} from 'lucide-react';

type OpsTab = 'library' | 'hostel' | 'transport' | 'placements';

export const OperationsHubModule: React.FC = () => {
  const {
    currentRole,
    currentStudent,
    activeStaffProfile,
    students,
    libraryBooks,
    bookLoans,
    hostelRooms,
    transportRoutes,
    placementDrives,
    issueLibraryBook,
    returnLibraryBook,
    allocateHostelRoom,
    enrollTransportRoute,
    applyToPlacementDrive,
    updatePlacementStatus,
    canEditOverall,
    activeModuleSubTab,
    setActiveModuleSubTab,
  } = useERP();

  const [activeTabState, setActiveTabState] = useState<OpsTab>(() => {
    if (
      activeModuleSubTab === 'library' ||
      activeModuleSubTab === 'hostel' ||
      activeModuleSubTab === 'transport' ||
      activeModuleSubTab === 'placements'
    ) {
      return activeModuleSubTab;
    }
    return 'library';
  });

  useEffect(() => {
    if (
      activeModuleSubTab === 'library' ||
      activeModuleSubTab === 'hostel' ||
      activeModuleSubTab === 'transport' ||
      activeModuleSubTab === 'placements'
    ) {
      setActiveTabState(activeModuleSubTab);
    }
  }, [activeModuleSubTab]);

  const activeTab = activeTabState;
  const setActiveTab = (tab: OpsTab) => {
    setActiveTabState(tab);
    setActiveModuleSubTab(tab);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBorrowerId, setSelectedBorrowerId] = useState<string>(students[0]?.id || 'stu-3');
  const [selectedRoomStudentId, setSelectedRoomStudentId] = useState<string>(students[0]?.id || 'stu-3');

  useEffect(() => {
    if (students.length > 0 && !students.some((s) => s.id === selectedBorrowerId)) {
      setSelectedBorrowerId(students[0].id);
    }
    if (students.length > 0 && !students.some((s) => s.id === selectedRoomStudentId)) {
      setSelectedRoomStudentId(students[0].id);
    }
  }, [students, selectedBorrowerId, selectedRoomStudentId]);

  const canManageLibrary = canEditOverall || currentRole === 'librarian';
  const canManageHostelTransport = canEditOverall || currentRole === 'staff';
  const canManagePlacements = canEditOverall || currentRole === 'hod' || currentRole === 'faculty';

  const normalizedBookQuery = (searchQuery || '').trim().toLowerCase();
  const filteredBooks = (libraryBooks || []).filter((b) => {
    if (!b || typeof b !== 'object') return false;
    if (!normalizedBookQuery) return true;
    return (
      String(b.title || '').toLowerCase().includes(normalizedBookQuery) ||
      String(b.author || '').toLowerCase().includes(normalizedBookQuery) ||
      String(b.isbn || '').toLowerCase().includes(normalizedBookQuery) ||
      String(b.department || '').toLowerCase().includes(normalizedBookQuery)
    );
  });

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-[#E6E1DA] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-widest text-[#9E1B34] font-semibold">
            Modules H, I &amp; J · University Campus Operations Hub
          </div>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#141413] mt-0.5">
            Central Library, Hostels, Transport &amp; Career Placements
          </h1>
          <p className="text-xs text-[#635E56] mt-1">
            {currentRole === 'student'
              ? `Self-Service Campus Services for ${currentStudent?.name} (${currentStudent?.student_id})`
              : `Role-Scoped Operations Console · ${activeStaffProfile.name} (${currentRole.toUpperCase()})`}
          </p>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 bg-[#FAF8F5] p-1.5 rounded-xl border border-[#E6E1DA]">
          {(
            [
              { id: 'library', label: 'H. Central Library', icon: BookOpen },
              { id: 'hostel', label: 'I. Hostel Residence', icon: Building2 },
              { id: 'transport', label: 'I. Bus & Transport', icon: Bus },
              { id: 'placements', label: 'J. Placement Cell', icon: Briefcase },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#9E1B34] text-white shadow-xs'
                    : 'text-[#5C574F] hover:text-[#141413] hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: CENTRAL LIBRARY */}
      {activeTab === 'library' && (
        <div className="space-y-6">
          {/* Library KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">Total Volumes</div>
              <div className="text-2xl font-bold font-mono text-[#141413] mt-1">
                {libraryBooks.reduce((s, b) => s + b.total_copies, 0)}
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5">{libraryBooks.length} cataloged titles</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">Available on Shelf</div>
              <div className="text-2xl font-bold font-mono text-emerald-700 mt-1">
                {libraryBooks.reduce((s, b) => s + b.available_copies, 0)}
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5">Ready for immediate issue</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">Active Circulation Loans</div>
              <div className="text-2xl font-bold font-mono text-[#9E1B34] mt-1">
                {bookLoans.filter((l) => l.status !== 'Returned').length}
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5">Role-scoped loan visibility</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA]">
              <div className="text-[11px] font-semibold text-[#635E56] uppercase">Overdue Fines</div>
              <div className="text-2xl font-bold font-mono text-amber-700 mt-1">
                ₹{bookLoans.reduce((s, l) => s + l.fine_amount, 0).toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-[#635E56] mt-0.5">₹20/day after 14-day period</div>
            </div>
          </div>

          {/* Catalogue Search & Issue Bar */}
          <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
            <div className="p-4 border-b border-[#E6E1DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FAF8F5]">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#8C857B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search book title, author, ISBN, or department..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#E6E1DA] bg-white text-xs text-[#141413]"
                />
              </div>

              {canManageLibrary && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-[#635E56]">Issue To Student:</span>
                  <select
                    value={selectedBorrowerId}
                    onChange={(e) => setSelectedBorrowerId(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-[#E6E1DA] bg-white text-xs font-semibold text-[#141413]"
                  >
                    {students.map((stu) => (
                      <option key={stu.id} value={stu.id}>
                        {stu.name} ({stu.student_id})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E6E1DA] bg-[#FAF8F5] text-[11px] font-semibold text-[#635E56] uppercase">
                    <th className="py-3 px-4">ISBN &amp; Shelf</th>
                    <th className="py-3 px-4">Book Title &amp; Author</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4 text-right">Copies (Avail / Total)</th>
                    {canManageLibrary && <th className="py-3 px-4 text-right">Librarian Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA]">
                  {filteredBooks.map((book) => (
                    <tr key={book.id} className="hover:bg-[#FAF8F5]">
                      <td className="py-3 px-4 font-mono">
                        <div className="font-bold text-[#141413]">{book.isbn}</div>
                        <div className="text-[11px] text-[#635E56]">{book.shelf_location}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#141413]">{book.title}</div>
                        <div className="text-[11px] text-[#635E56]">
                          {book.author} · {book.publisher}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#635E56]">{book.department}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold">
                        <span className={book.available_copies > 0 ? 'text-emerald-700' : 'text-rose-700'}>
                          {book.available_copies}
                        </span>{' '}
                        / {book.total_copies}
                      </td>
                      {canManageLibrary && (
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => {
                              const stu = students.find((s) => s.id === selectedBorrowerId) || students[0];
                              if (stu) issueLibraryBook(book.id, stu.id, stu.name);
                            }}
                            disabled={book.available_copies <= 0}
                            className="px-3 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] disabled:opacity-40 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Issue Book</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Active & Historical Book Loans */}
          <div className="bg-white rounded-xl border border-[#E6E1DA] overflow-hidden">
            <div className="p-4 border-b border-[#E6E1DA] bg-[#FAF8F5] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#141413]">
                  {currentRole === 'student' ? 'My Library Loans & Due Dates' : 'Circulation & Book Loan Register'}
                </h2>
                <p className="text-[11px] text-[#635E56]">
                  {currentRole === 'student'
                    ? 'Showing only books issued to your student ID'
                    : 'Track issued books, due dates, and overdue returns'}
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E6E1DA] bg-[#FAF8F5] text-[11px] font-semibold text-[#635E56] uppercase">
                    <th className="py-3 px-4">Loan ID</th>
                    <th className="py-3 px-4">Book Title</th>
                    <th className="py-3 px-4">Borrower</th>
                    <th className="py-3 px-4">Issue / Due Date</th>
                    <th className="py-3 px-4">Status &amp; Fine</th>
                    {canManageLibrary && <th className="py-3 px-4 text-right">Return</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1DA]">
                  {bookLoans.map((loan) => (
                    <tr key={loan.id} className="hover:bg-[#FAF8F5]">
                      <td className="py-3 px-4 font-mono font-bold text-[#9E1B34]">{loan.loan_code}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#141413]">{loan.book_title}</div>
                        <div className="text-[11px] font-mono text-[#635E56]">{loan.isbn}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-[#141413]">{loan.borrower_name}</td>
                      <td className="py-3 px-4 font-mono text-[11px]">
                        <div>Issued: {loan.issue_date}</div>
                        <div className="text-[#635E56]">Due: {loan.due_date}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 font-bold text-[11px] ${
                            loan.status === 'Returned'
                              ? 'text-emerald-700'
                              : loan.status === 'Overdue'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {loan.status === 'Returned' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : loan.status === 'Overdue' ? (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {loan.status}
                            {loan.fine_amount > 0 ? ` · Fine ₹${loan.fine_amount}` : ''}
                          </span>
                        </span>
                      </td>
                      {canManageLibrary && (
                        <td className="py-3 px-4 text-right">
                          {loan.status !== 'Returned' && (
                            <button
                              onClick={() => returnLibraryBook(loan.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#181114] hover:bg-[#2E1D23] text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Mark Returned</span>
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

      {/* TAB 2: HOSTEL RESIDENCE */}
      {activeTab === 'hostel' && (
        <div className="space-y-4">
          {canManageHostelTransport && (
            <div className="bg-white p-4 rounded-xl border border-[#E6E1DA] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-bold text-[#141413]">
                Hostel Warden Allocation Control · Select Student to Assign Available Room:
              </div>
              <select
                value={selectedRoomStudentId}
                onChange={(e) => setSelectedRoomStudentId(e.target.value)}
                className="h-9 px-3 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs font-bold text-[#141413]"
              >
                {students.map((stu) => (
                  <option key={stu.id} value={stu.id}>
                    {stu.name} ({stu.student_id} · {stu.program})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {hostelRooms.map((room) => {
              const isMyRoom =
                currentRole === 'student' &&
                room.occupants.some(
                  (o) => o.student_id === currentStudent?.id || o.student_id === currentStudent?.student_id
                );

              return (
                <div
                  key={room.id}
                  className={`bg-white rounded-xl border p-5 space-y-4 ${
                    isMyRoom ? 'border-[#9E1B34] ring-1 ring-[#9E1B34]/30' : 'border-[#E6E1DA]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono font-bold text-[#9E1B34]">{room.room_no}</span>
                      <h3 className="text-sm font-bold text-[#141413] mt-0.5">{room.block_name}</h3>
                      <p className="text-[11px] text-[#635E56]">{room.type}</p>
                    </div>
                    <span
                      className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                        room.status === 'Available'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {room.occupied}/{room.capacity} Occupied
                    </span>
                  </div>

                  <div className="space-y-1.5 border-t border-[#E6E1DA] pt-3">
                    <div className="text-[11px] font-semibold text-[#635E56]">Assigned Residents:</div>
                    {room.occupants.map((occ) => (
                      <div
                        key={occ.student_id}
                        className="p-2 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] flex items-center justify-between text-xs"
                      >
                        <span className="font-bold text-[#141413]">{occ.student_name}</span>
                        <span className="text-[11px] font-mono text-[#635E56]">{occ.student_id}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#E6E1DA] text-xs">
                    <div>
                      <div className="text-[10px] text-[#635E56]">Semester Hostel Fee</div>
                      <div className="font-mono font-bold text-[#141413]">
                        ₹{room.semester_fee.toLocaleString('en-IN')}
                      </div>
                    </div>

                    {canManageHostelTransport && room.occupied < room.capacity && (
                      <button
                        onClick={() => allocateHostelRoom(room.id, selectedRoomStudentId)}
                        className="px-3 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] text-white font-bold text-[11px] cursor-pointer"
                      >
                        Allocate Selected Student
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: UNIVERSITY TRANSPORT */}
      {activeTab === 'transport' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {transportRoutes.map((route) => {
            const myId = currentRole === 'student' ? currentStudent?.id || '' : activeStaffProfile.staffId;
            const myName = currentRole === 'student' ? currentStudent?.name || '' : activeStaffProfile.name;
            const isEnrolled = route.enrolled_passengers.some(
              (p) => p.id === myId || (currentRole === 'student' && p.id === currentStudent?.student_id)
            );
            const isRouteFull = route.enrolled_passengers.length >= route.capacity;

            return (
              <div key={route.id} className="bg-white rounded-xl border border-[#E6E1DA] p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-[#9E1B34]">{route.route_code}</span>
                      <span className="text-xs font-mono bg-[#FAF8F5] border border-[#E6E1DA] px-2 py-0.5 rounded font-bold">
                        {route.bus_number}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#141413] mt-1">{route.route_name}</h3>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-xs font-bold text-[#141413]">
                      ₹{route.quarterly_pass_fee.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10px] text-[#635E56]">Quarterly Pass</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#635E56]">
                  {route.stops.map((stop, idx) => (
                    <span
                      key={stop}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] font-medium"
                    >
                      <MapPin className="w-3 h-3 text-[#9E1B34]" />
                      <span>
                        {idx + 1}. {stop}
                      </span>
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E6E1DA] text-xs">
                  <div>
                    <div className="text-[11px] text-[#635E56]">Driver &amp; Helpline</div>
                    <div className="font-bold text-[#141413] flex items-center gap-1.5 mt-0.5">
                      <Phone className="w-3 h-3 text-[#9E1B34]" />
                      <span>
                        {route.driver_name} ({route.driver_phone})
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#635E56]">Schedule &amp; Occupancy</div>
                    <div className="font-mono font-bold text-[#141413] mt-0.5">
                      {route.departure_time} · {route.enrolled_passengers.length}/{route.capacity} Seats
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E6E1DA] flex items-center justify-between">
                  <span className="text-[11px] text-[#635E56]">
                    {isEnrolled ? 'Active Bus Pass Holder on this route' : 'Available for instant pass enrollment'}
                  </span>
                  {isEnrolled ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Pass Active</span>
                    </span>
                  ) : (
                    <button
                      onClick={() => enrollTransportRoute(route.id, myId, myName, currentRole)}
                      disabled={isRouteFull}
                      className="px-3.5 py-1.5 rounded-lg bg-[#9E1B34] hover:bg-[#821429] disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                    >
                      {isRouteFull ? 'Route Full' : 'Register for Route Pass'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: PLACEMENT & CAREER SERVICES */}
      {activeTab === 'placements' && (
        <div className="space-y-4">
          {placementDrives.map((drive) => {
            const myApp =
              currentRole === 'student' && currentStudent
                ? drive.applicants.find(
                    (a) => a.student_id === currentStudent.id || a.student_id === currentStudent.student_id
                  )
                : undefined;
            const meetsGpa = currentStudent ? currentStudent.gpa >= drive.min_gpa : true;
            const meetsAttendance = currentStudent ? (currentStudent.attendance_rate ?? 95) >= drive.min_attendance : true;

            return (
              <div key={drive.id} className="bg-white rounded-xl border border-[#E6E1DA] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-[#9E1B34]">{drive.drive_code}</span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413]">
                        {drive.status}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#141413] mt-1">
                      {drive.company_name} — {drive.role_title}
                    </h3>
                    <p className="text-xs text-[#635E56] mt-0.5">
                      Eligible: {drive.eligible_departments.join(', ')} · Min GPA: {drive.min_gpa} · Min Attendance:{' '}
                      {drive.min_attendance}% · Drive Date: {drive.drive_date}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono">
                      <div className="text-lg font-bold text-emerald-700">₹{drive.package_lpa} LPA</div>
                      <div className="text-[10px] text-[#635E56]">CTC Package</div>
                    </div>

                    {currentRole === 'student' && currentStudent && (
                      <div>
                        {myApp ? (
                          <span className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs inline-flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Status: {myApp.status}</span>
                          </span>
                        ) : (
                          <button
                            onClick={() => applyToPlacementDrive(drive.id, currentStudent.id)}
                            disabled={!meetsGpa || !meetsAttendance}
                            className="px-4 py-2 rounded-lg bg-[#9E1B34] hover:bg-[#821429] disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
                          >
                            {meetsGpa && meetsAttendance ? 'Apply for Drive' : 'Eligibility Criteria Not Met'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Coordinator Applicant Table (Visible to Staff/Admin) */}
                {currentRole !== 'student' && (
                  <div className="pt-3 border-t border-[#E6E1DA]">
                    <div className="text-xs font-bold text-[#141413] mb-2">
                      Registered Student Candidates ({drive.applicants.length})
                    </div>
                    {drive.applicants.length === 0 ? (
                      <div className="text-xs text-[#635E56]">No applications submitted yet.</div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {drive.applicants.map((app) => (
                          <div
                            key={app.student_id}
                            className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E6E1DA] flex items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <div className="font-bold text-[#141413]">{app.student_name}</div>
                              <div className="text-[11px] font-mono text-[#635E56]">
                                GPA: {app.gpa} · <span className="text-[#9E1B34] font-bold">{app.status}</span>
                              </div>
                            </div>
                            {canManagePlacements && (
                              <select
                                value={app.status}
                                onChange={(e) =>
                                  updatePlacementStatus(
                                    drive.id,
                                    app.student_id,
                                    e.target.value as 'Shortlisted' | 'Selected' | 'Rejected'
                                  )
                                }
                                className="h-8 px-2 rounded border border-[#E6E1DA] bg-white text-[11px] font-bold"
                              >
                                <option value="Applied">Applied</option>
                                <option value="Shortlisted">Shortlisted</option>
                                <option value="Selected">Selected</option>
                                <option value="Rejected">Rejected</option>
                              </select>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
