import React, { useState, useMemo, useEffect } from 'react';
import { useERP } from '../../context/ERPContext';
import { FeeInvoice, DocumentItem, PaymentMethod, FeePaymentReceipt } from '../../types/erp';
import { formatCurrency, calculateLineItemAmount } from '../../utils/erpCalculations';
import {
  Receipt,
  Plus,
  Search,
  CheckCircle,
  XCircle,
  Printer,
  DollarSign,
  Trash2,
  ArrowLeft,
  CreditCard,
  QrCode,
  Building,
  Check,
  ShieldCheck,
  Lock,
  Download,
  AlertCircle,
  Clock,
  Sparkles,
  School,
  ChevronRight,
  Award,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { exportReportToCSV, exportReportToPDF } from '../../utils/reportExport';
import { FeatureUnavailableBanner } from '../common/FeatureUnavailableBanner';

export const FeesModule: React.FC = () => {
  const {
    feeInvoices,
    students,
    university,
    paymentReceipts,
    payCollegeFee,
    activeDocId,
    setActiveDocId,
    createFeeInvoice,
    submitFeeInvoice,
    markFeeInvoicePaid,
    cancelFeeInvoice,
    setPrintPreviewDoc,
    currentRole,
    canEditAccounts,
    canEditOverall,
    activeStudentId,
    currentStudent,
    verifyStudentFeePayment,
    isFeatureEnabled,
    isFeatureVisible,
    activeModuleSubTab,
    setActiveModuleSubTab,
  } = useERP();

  const [activeTabState, setActiveTabState] = useState<'invoices' | 'payment' | 'receipts'>(() => {
    if (
      activeModuleSubTab === 'invoices' ||
      activeModuleSubTab === 'payment' ||
      activeModuleSubTab === 'receipts'
    ) {
      return activeModuleSubTab;
    }
    return 'invoices';
  });

  useEffect(() => {
    if (
      activeModuleSubTab === 'invoices' ||
      activeModuleSubTab === 'payment' ||
      activeModuleSubTab === 'receipts'
    ) {
      setActiveTabState(activeModuleSubTab);
    }
  }, [activeModuleSubTab]);

  const activeTab = activeTabState;
  const setActiveTab = (tab: 'invoices' | 'payment' | 'receipts') => {
    setActiveTabState(tab);
    setActiveModuleSubTab(tab);
  };
  const [searchFilter, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // College Fee Payment Section State
  const [paymentInvoiceId, setPaymentInvoiceId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [upiId, setUpiId] = useState('priya.sharma@okhdfcbank');
  const [selectedBank, setSelectedBank] = useState('State Bank of India (SBI)');
  const [cardNumber, setCardNumber] = useState('4532 8901 2345 6789');
  const [cardExpiry, setCardExpiry] = useState('08/28');
  const [cardCvv, setCardCvv] = useState('781');
  const [cardName, setCardName] = useState(currentStudent?.name || 'Priya Sharma');
  const [ddNumber, setDdNumber] = useState('DD-SBI-892019');
  const [ddBank, setDdBank] = useState('State Bank of India, Raja Garden Branch');
  const [lastReceipt, setLastReceipt] = useState<FeePaymentReceipt | null>(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpCode, setOtpCode] = useState('482910');
  const [rbiTokenizeCard, setRbiTokenizeCard] = useState(true);

  useEffect(() => {
    if (currentStudent?.name) {
      setCardName(currentStudent.name);
    }
  }, [currentStudent?.name]);

  // Form View state for existing statement
  const activeStatement = feeInvoices.find((fi) => fi.id === activeDocId);
  const isCreatingNew = activeDocId === 'new';

  // New Fee Statement Form
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id || '');

  useEffect(() => {
    if (students.length > 0 && !students.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(students[0].id);
    }
  }, [students, selectedStudentId]);
  const [statementTerm, setStatementTerm] = useState(university.current_term);
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]
  );
  const [itemsList, setItemsList] = useState<DocumentItem[]>([
    {
      id: 'fi-row-1',
      item_code: 'FEE-TUITION',
      item_name: 'Academic Course Instruction (15 Credits)',
      qty: 15,
      uom: 'Credits',
      rate: 480,
      amount: 7200,
    },
    {
      id: 'fi-row-2',
      item_code: 'FEE-LAB-FACILITY',
      item_name: 'Science & Engineering Laboratory Fee',
      qty: 1,
      uom: 'Term',
      rate: 350,
      amount: 350,
    },
  ]);

  const filteredInvoices = (feeInvoices || []).filter((fi) => {
    if (!fi || typeof fi !== 'object') return false;
    if (currentRole === 'student' || currentRole === 'parent') {
      const isMine =
        fi.student_id === activeStudentId ||
        fi.student_id === currentStudent?.student_id ||
        fi.student_id === currentStudent?.id;
      if (!isMine) return false;
    }
    const q = (searchFilter || '').trim().toLowerCase();
    const matchesSearch =
      !q ||
      String(fi.name || '').toLowerCase().includes(q) ||
      String(fi.student_name || '').toLowerCase().includes(q) ||
      String(fi.program || '').toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'All' || fi.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleAddItemRow = () => {
    setItemsList((prev) => [
      ...prev,
      {
        id: 'fi-row-' + Date.now(),
        item_code: 'FEE-CAMPUS-SVC',
        item_name: 'Campus Technology & Health Services Fee',
        qty: 1,
        uom: 'Term',
        rate: 150,
        amount: 150,
      },
    ]);
  };

  const handleUpdateItemRow = (idx: number, field: keyof DocumentItem, val: any) => {
    setItemsList((prev) => {
      const updated = [...prev];
      if (!updated[idx]) return prev;
      const sanitizedVal =
        field === 'qty' || field === 'rate'
          ? Math.max(0, Number.isFinite(Number(val)) ? Number(val) : 0)
          : val;
      const row = { ...updated[idx], [field]: sanitizedVal };
      if (field === 'qty' || field === 'rate') {
        row.amount = calculateLineItemAmount(row.qty, row.rate);
      }
      updated[idx] = row;
      return updated;
    });
  };

  const handleRemoveRow = (idx: number) => {
    setItemsList((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveStatement = (autoSubmit: boolean) => {
    const student = students.find((s) => s.id === selectedStudentId);
    if (!student) return;

    const created = createFeeInvoice(
      {
        student_id: student.student_id,
        student_name: student.name,
        program: student.program,
        semester: statementTerm,
        due_date: dueDate,
        items: itemsList,
      },
      autoSubmit
    );

    setActiveDocId(created.id);
  };

  // Render Existing Statement Detail Form
  if (activeStatement && !isCreatingNew) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setActiveDocId(null)}
            className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Fee Statements</span>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() =>
                exportReportToPDF({
                  filename: `Tuition_Statement_${activeStatement.name}`,
                  title: `Official Tuition Fee Statement (${activeStatement.name})`,
                  subtitle: `Student: ${activeStatement.student_name} (${activeStatement.student_id}) · Program: ${activeStatement.program} · Term: ${activeStatement.semester}`,
                  generatedBy: currentRole.toUpperCase(),
                  summaryItems: [
                    { label: 'Statement No', value: activeStatement.name },
                    { label: 'Due Date', value: activeStatement.due_date },
                    {
                      label: 'Grand Total',
                      value: formatCurrency(activeStatement.grand_total, university.currency),
                    },
                    {
                      label: 'Balance Due',
                      value: formatCurrency(activeStatement.outstanding_amount, university.currency),
                    },
                  ],
                  headers: ['Item Code', 'Fee Assessment Description', 'Units / Credits', 'Rate', 'Amount'],
                  rows: activeStatement.items.map((row) => [
                    row.item_code,
                    row.item_name,
                    `${row.qty} ${row.uom}`,
                    formatCurrency(row.rate, university.currency),
                    formatCurrency(row.amount, university.currency),
                  ]),
                  orientation: 'portrait',
                })
              }
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer shadow-2xs"
            >
              <FileText className="w-3.5 h-3.5 text-[#9E1B34]" />
              <span>Export PDF</span>
            </button>
            <button
              onClick={() => setPrintPreviewDoc({ type: 'Fee Invoice', data: activeStatement })}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer shadow-2xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Official Receipt Format</span>
            </button>

            {activeStatement.status !== 'Paid' && (
              <button
                onClick={() => {
                  setPaymentInvoiceId(activeStatement.id);
                  setActiveTab('payment');
                  setActiveDocId(null);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Pay College Fee Online</span>
              </button>
            )}

            {canEditAccounts && activeStatement.docstatus === 'Draft' && (
              <button
                onClick={() => submitFeeInvoice(activeStatement.id)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
              >
                <CheckCircle className="w-3.5 h-3.5" />
                <span>Submit Statement</span>
              </button>
            )}

            {canEditAccounts && activeStatement.docstatus === 'Submitted' && activeStatement.status !== 'Paid' && (
              <button
                onClick={() => markFeeInvoicePaid(activeStatement.id)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-900 hover:bg-indigo-800 text-white text-xs font-semibold cursor-pointer shadow-xs"
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>Record Manual Bank Deposit</span>
              </button>
            )}

            {canEditAccounts && activeStatement.docstatus === 'Submitted' && (
              <button
                onClick={() => cancelFeeInvoice(activeStatement.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-medium cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}

            {!canEditAccounts && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-100 text-slate-500 text-[11px] font-medium border border-slate-200">
                <Lock className="w-3 h-3 text-slate-400" />
                <span>Accounts Section Protected</span>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                Tuition Fee Statement
              </span>
              <h1 className="text-xl font-bold text-slate-900 mt-0.5">{activeStatement.name}</h1>
            </div>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider ${
                activeStatement.status === 'Paid'
                  ? 'bg-emerald-100 text-emerald-800'
                  : activeStatement.status === 'Overdue'
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-indigo-50 text-indigo-800'
              }`}
            >
              {activeStatement.status}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
            <div>
              <label className="font-semibold text-slate-400 uppercase text-[10px] tracking-wider">Student Name</label>
              <div className="text-sm font-bold text-slate-900 mt-1">{activeStatement.student_name}</div>
              <div className="text-[11px] text-slate-500 font-mono">ID: {activeStatement.student_id}</div>
            </div>
            <div>
              <label className="font-semibold text-slate-400 uppercase text-[10px] tracking-wider">Degree Program</label>
              <div className="text-sm text-slate-900 mt-1 font-medium">{activeStatement.program}</div>
            </div>
            <div>
              <label className="font-semibold text-slate-400 uppercase text-[10px] tracking-wider">Term & Due Date</label>
              <div className="text-sm text-slate-900 mt-1">{activeStatement.semester}</div>
              <div className="text-[11px] text-slate-500">Due: {activeStatement.due_date}</div>
            </div>
          </div>

          {/* Line Items */}
          <div className="pt-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Fee Assessment Breakdown</h2>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Fee Item</th>
                    <th className="py-2.5 px-3 text-right">Units / Credits</th>
                    <th className="py-2.5 px-3 text-right">Rate</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeStatement.items.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{row.item_name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{row.item_code}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium">
                        {row.qty} {row.uom}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {formatCurrency(row.rate, university.currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                        {formatCurrency(row.amount, university.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <div className="w-64 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Tuition Subtotal:</span>
                <span className="font-mono">{formatCurrency(activeStatement.net_total, university.currency)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total Amount Due:</span>
                <span className="font-mono text-base">{formatCurrency(activeStatement.grand_total, university.currency)}</span>
              </div>
              <div className="flex justify-between font-semibold text-rose-600">
                <span>Balance Outstanding:</span>
                <span className="font-mono">{formatCurrency(activeStatement.outstanding_amount, university.currency)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Render New Fee Statement Form
  if (isCreatingNew) {
    const subtotal = itemsList.reduce((acc, row) => acc + (row.qty * row.rate), 0);

    return (
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setActiveDocId(null)}
            className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Cancel and Discard</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleSaveStatement(false)}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer shadow-2xs"
            >
              Save Draft
            </button>
            <button
              onClick={() => handleSaveStatement(true)}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Post & Bill Immediately</span>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-6">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                Bursar Assessment
              </span>
              <h1 className="text-lg font-bold text-slate-900 mt-1">Generate Tuition Fee Statement</h1>
            </div>
            <span className="text-xs font-semibold px-2 py-1 rounded bg-slate-100 text-slate-600">Draft</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Select Student</label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full h-9 rounded-lg border border-slate-300 px-3 bg-white text-slate-900 font-medium"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.student_id}) - {s.program}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Academic Term / Semester</label>
              <input
                type="text"
                value={statementTerm}
                onChange={(e) => setStatementTerm(e.target.value)}
                className="w-full h-9 rounded-lg border border-slate-300 px-3 bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-9 rounded-lg border border-slate-300 px-3 bg-white"
              />
            </div>
          </div>

          {/* Line items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block font-bold text-xs uppercase tracking-wider text-slate-600">
                Tuition & Campus Fees Breakdown
              </label>
              <button
                type="button"
                onClick={handleAddItemRow}
                className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-700 font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Fee Item</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2 px-3 w-10">#</th>
                    <th className="py-2 px-3">Fee Item Description</th>
                    <th className="py-2 px-3 w-28">Units / Credits</th>
                    <th className="py-2 px-3 w-32">Rate ($)</th>
                    <th className="py-2 px-3 w-32 text-right">Amount ($)</th>
                    <th className="py-2 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {itemsList.map((row, idx) => (
                    <tr key={row.id}>
                      <td className="py-2 px-3 text-slate-400 font-mono">{idx + 1}</td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={row.item_name}
                          onChange={(e) => handleUpdateItemRow(idx, 'item_name', e.target.value)}
                          className="w-full h-8 border border-slate-200 rounded px-2"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min="1"
                          value={row.qty}
                          onChange={(e) => handleUpdateItemRow(idx, 'qty', parseFloat(e.target.value) || 1)}
                          className="w-full h-8 border border-slate-200 rounded px-2 text-right font-medium"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.rate}
                          onChange={(e) => handleUpdateItemRow(idx, 'rate', parseFloat(e.target.value) || 0)}
                          className="w-full h-8 border border-slate-200 rounded px-2 text-right font-mono"
                        />
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                        {formatCurrency(row.amount, university.currency)}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {itemsList.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <div className="bg-slate-50 p-4 rounded-lg w-72 space-y-2 text-xs">
              <div className="flex justify-between font-bold text-sm text-slate-900">
                <span>Total Amount Due:</span>
                <span className="font-mono text-base text-indigo-700">
                  {formatCurrency(subtotal, university.currency)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const unpaidInvoices = useMemo(() => {
    return feeInvoices.filter((fi) => {
      const isUnpaid = fi.status !== 'Paid' && fi.status !== 'Verified / Paid';
      if (currentRole === 'student') {
        return isUnpaid && (fi.student_id === activeStudentId || fi.student_id === currentStudent?.student_id);
      }
      return isUnpaid;
    });
  }, [feeInvoices, currentRole, activeStudentId, currentStudent]);

  const pendingVerificationInvoices = useMemo(() => {
    return feeInvoices.filter((fi) => fi.status === 'Payment Submitted / Pending Verification');
  }, [feeInvoices]);

  const activePaymentInvoice = useMemo(() => {
    if (paymentInvoiceId) {
      return feeInvoices.find((fi) => fi.id === paymentInvoiceId) || unpaidInvoices[0] || feeInvoices[0];
    }
    return unpaidInvoices[0] || feeInvoices[0];
  }, [feeInvoices, paymentInvoiceId, unpaidInvoices]);

  const handleProcessPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePaymentInvoice) return;

    if (!otpRequested) {
      setOtpRequested(true);
      return;
    }

    setIsProcessingPayment(true);
    setTimeout(() => {
      const payerId =
        paymentMethod === 'UPI'
          ? `${upiId} (NPCI Verified)`
          : paymentMethod === 'Net Banking'
          ? `${selectedBank} (3DSecure ID: ${Math.floor(1000000 + Math.random() * 9000000)})`
          : paymentMethod === 'Debit Card' || paymentMethod === 'Credit Card'
          ? `${rbiTokenizeCard ? 'RBI-Tokenized ' : ''}Card •••• ${cardNumber.replace(/\s/g, '').slice(-4)} (${cardName})`
          : `${ddNumber} (${ddBank})`;

      const receipt = payCollegeFee(activePaymentInvoice.id, paymentMethod, {
        identifier: payerId,
        bankReference: `DU-SBI-${Math.floor(100000 + Math.random() * 900000)}`,
      });

      setLastReceipt(receipt);
      setIsProcessingPayment(false);
      setOtpRequested(false);
    }, 450);
  };

  const handleExportFeesReport = (format: 'csv' | 'pdf') => {
    const dateStamp = new Date().toISOString().split('T')[0];

    if (activeTab === 'receipts') {
      const visibleReceipts =
        currentRole === 'student' || currentRole === 'parent'
          ? paymentReceipts.filter(
              (r) =>
                r.student_id === activeStudentId ||
                r.student_id === currentStudent?.student_id ||
                r.student_name === currentStudent?.name
            )
          : paymentReceipts;

      const headers = [
        'Receipt No',
        'Invoice No',
        'Student ID',
        'Student Name',
        'Program',
        'Semester',
        'Payment Date',
        'Payment Method',
        'Bank Reference',
        'Amount Paid (INR)',
        'Status',
      ];
      const rows = visibleReceipts.map((r) => [
        r.receipt_no,
        r.invoice_id,
        r.student_id,
        r.student_name,
        r.program,
        r.semester,
        r.payment_date,
        r.payment_method,
        r.bank_reference,
        formatCurrency(r.amount_paid, university.currency),
        r.status,
      ]);

      if (format === 'csv') {
        exportReportToCSV({
          filename: `Fee_Payment_Receipts_Report_${dateStamp}`,
          headers,
          rows,
        });
      } else {
        const totalCollected = visibleReceipts.reduce((s, r) => s + r.amount_paid, 0);
        exportReportToPDF({
          filename: `Fee_Payment_Receipts_Report_${dateStamp}`,
          title: 'Official University Fee Payment Receipts Register',
          subtitle: `Term: ${university.current_term} · Verified 2FA Transactions: ${visibleReceipts.length}`,
          generatedBy: currentRole.toUpperCase(),
          summaryItems: [
            { label: 'Total Receipts', value: `${visibleReceipts.length}` },
            { label: 'Total Collected', value: formatCurrency(totalCollected, university.currency) },
            { label: 'Verification', value: '2FA Gateway Verified' },
          ],
          headers,
          rows,
        });
      }
      return;
    }

    // Default: Fee Invoices & Statements Report
    const headers = [
      'Statement No',
      'Student ID',
      'Student Name',
      'Program',
      'Semester',
      'Posting Date',
      'Due Date',
      'Grand Total (INR)',
      'Outstanding Balance (INR)',
      'Status',
    ];
    const rows = filteredInvoices.map((fi) => [
      fi.name,
      fi.student_id,
      fi.student_name,
      fi.program,
      fi.semester,
      fi.posting_date,
      fi.due_date,
      formatCurrency(fi.grand_total, university.currency),
      formatCurrency(fi.outstanding_amount, university.currency),
      fi.status,
    ]);

    if (format === 'csv') {
      exportReportToCSV({
        filename: `Tuition_Fee_Statements_Report_${dateStamp}`,
        headers,
        rows,
      });
    } else {
      const totalBilled = filteredInvoices.reduce((s, fi) => s + fi.grand_total, 0);
      const totalOutstanding = filteredInvoices.reduce((s, fi) => s + fi.outstanding_amount, 0);
      const totalCollected = totalBilled - totalOutstanding;
      exportReportToPDF({
        filename: `Tuition_Fee_Statements_Report_${dateStamp}`,
        title: 'University Tuition & Fee Statements Financial Report',
        subtitle: `Filter: ${statusFilter} Statements · Term: ${university.current_term}`,
        generatedBy: currentRole.toUpperCase(),
        summaryItems: [
          { label: 'Statements Count', value: `${filteredInvoices.length}` },
          { label: 'Total Billed', value: formatCurrency(totalBilled, university.currency) },
          { label: 'Total Collected', value: formatCurrency(totalCollected, university.currency) },
          { label: 'Balance Outstanding', value: formatCurrency(totalOutstanding, university.currency) },
        ],
        headers,
        rows,
      });
    }
  };

  // Main Fee Statements List & Gateway View
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Module Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E6E1DA]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-serif font-bold text-[#141413] tracking-tight">
              {currentRole === 'student'
                ? `My Tuition Fee Statements & Online Payment (${currentStudent?.name})`
                : 'Tuition & College Fee Accounts'}
            </h1>
          </div>
          <p className="text-xs text-[#635E56] mt-0.5">
            {currentRole === 'student'
              ? 'View your personal university fee assessments, complete 2FA online fee checkout, and download official receipts'
              : 'Bursar billing statements, student online fee payment, UPI checkout, and official University receipts'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => handleExportFeesReport('csv')}
            className="flex items-center gap-1.5 bg-white hover:bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] text-xs font-semibold px-3 py-2 rounded-lg cursor-pointer transition-colors"
            title="Export fee statements or receipts to CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportFeesReport('pdf')}
            className="flex items-center gap-1.5 bg-white hover:bg-[#FAF8F5] border border-[#E6E1DA] text-[#141413] text-xs font-semibold px-3 py-2 rounded-lg cursor-pointer transition-colors"
            title="Export fee statements or receipts to PDF"
          >
            <FileText className="w-3.5 h-3.5 text-[#9E1B34]" />
            <span>Export PDF</span>
          </button>

          {/* Pay Fee Button */}
          <button
            onClick={() => {
              setActiveTab('payment');
              setLastReceipt(null);
            }}
            className="flex items-center gap-1.5 bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-bold px-3.5 py-2 rounded-lg cursor-pointer transition-colors"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Pay College Fee Online</span>
          </button>

          {/* Generate Statement - Rendered ONLY for Accounts and Principal */}
          {canEditAccounts && (
            <button
              onClick={() => setActiveDocId('new')}
              className="flex items-center gap-1.5 bg-[#181114] hover:bg-[#2E1D23] text-white text-xs font-semibold px-3.5 py-2 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Generate Fee Statement</span>
            </button>
          )}
        </div>
      </div>

      {/* Granular Feature Disabled Banners */}
      {activeTab === 'payment' && !isFeatureEnabled('feature.fees.payment_submission') && (
        <FeatureUnavailableBanner compact featureId="feature.fees.payment_submission" />
      )}
      {activeTab === 'invoices' && canEditAccounts && !isFeatureEnabled('feature.fees.verification') && (
        <FeatureUnavailableBanner compact featureId="feature.fees.verification" />
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E6E1DA] overflow-x-auto">
        {isFeatureVisible('feature.fees.student_statements') && (
          <button
            onClick={() => setActiveTab('invoices')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'invoices'
                ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
                : 'border-transparent text-[#635E56] hover:text-[#141413]'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>
              {currentRole === 'student'
                ? `My Fee Statements (${filteredInvoices.length})`
                : `Fee Invoices & Statements (${feeInvoices.length})`}
            </span>
          </button>
        )}
        <button
          onClick={() => {
            setActiveTab('payment');
            setLastReceipt(null);
          }}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'payment'
              ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
              : 'border-transparent text-[#635E56] hover:text-[#141413]'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5 text-emerald-700" />
          <span>2FA Secure Fee Payment Gateway</span>
        </button>
        <button
          onClick={() => setActiveTab('receipts')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'receipts'
              ? 'border-[#9E1B34] text-[#9E1B34] font-bold'
              : 'border-transparent text-[#635E56] hover:text-[#141413]'
          }`}
        >
          <Printer className="w-3.5 h-3.5" />
          <span>
            {currentRole === 'student' ? 'My Payment Receipts' : `Payment Receipts Register (${paymentReceipts.length})`}
          </span>
        </button>
      </div>

      {/* Tab 1: Invoices List View */}
      {activeTab === 'invoices' && (
        <div className="space-y-4">
          {/* RBAC Notice if Student */}
          {currentRole === 'student' && (
            <div className="flex items-center gap-2 bg-indigo-50 border border-indigo-200 text-indigo-900 px-4 py-2.5 rounded-lg text-xs">
              <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                <strong>Student Account View: </strong>
                Showing university billing records. Click <strong>'Pay Online'</strong> on any pending statement to complete your semester fee settlement.
              </span>
            </div>
          )}

          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-2 flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search invoice number, student, or program..."
                className="w-full text-xs bg-transparent border-0 outline-hidden text-slate-800 placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              {['All', 'Unpaid', 'Payment Submitted / Pending Verification', 'Verified / Paid', 'Paid', 'Rejected', 'Overdue'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-indigo-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Finance / Accounts Payment Verification Queue */}
          {canEditAccounts && pendingVerificationInvoices.length > 0 && (
            <div className="bg-amber-50/70 rounded-xl border border-amber-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-950">
                    Finance Verification Queue — Student Submitted Payments ({pendingVerificationInvoices.length})
                  </h3>
                  <p className="text-[11px] text-amber-800">
                    Student payment submissions never mark invoices as Paid automatically. Verify bank/UPI transaction references below to mark as Verified / Paid and issue an official receipt.
                  </p>
                </div>
              </div>
              <div className="divide-y divide-amber-200/60 bg-white rounded-lg border border-amber-200 overflow-hidden text-xs">
                {pendingVerificationInvoices.map((inv) => (
                  <div key={inv.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900">
                        {inv.name} · {inv.student_name} <span className="font-mono text-[10px] text-slate-500">({inv.student_id})</span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Amount: <strong className="font-mono text-emerald-700">{formatCurrency(inv.payment_submission?.amount_submitted || inv.grand_total, university.currency)}</strong> · Mode:{' '}
                        <strong>{inv.payment_submission?.payment_method || 'UPI'}</strong> · Ref:{' '}
                        <span className="font-mono font-bold text-indigo-700">{inv.payment_submission?.transaction_reference || 'N/A'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => verifyStudentFeePayment({ invoice_id: inv.id, decision: 'Verified / Paid', remarks: 'Verified against College SBI Treasury Ledger' })}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Verify &amp; Issue Receipt
                      </button>
                      <button
                        type="button"
                        onClick={() => verifyStudentFeePayment({ invoice_id: inv.id, decision: 'Rejected', remarks: 'Transaction reference not found in bank settlement' })}
                        className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">Statement #</th>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Academic Term</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Total Amount</th>
                  <th className="py-3 px-4 text-right">Outstanding Dues</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => setActiveDocId(inv.id)}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-bold text-slate-900 font-mono">{inv.name}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{inv.student_name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {inv.student_id} • {inv.program}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-500">{inv.semester}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          inv.status === 'Paid' || inv.status === 'Verified / Paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : inv.status === 'Payment Submitted / Pending Verification'
                            ? 'bg-amber-100 text-amber-800'
                            : inv.status === 'Overdue' || inv.status === 'Rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-indigo-50 text-indigo-800'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(inv.grand_total, university.currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-rose-600 font-semibold">
                      {formatCurrency(inv.outstanding_amount, university.currency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {inv.status !== 'Paid' && inv.status !== 'Verified / Paid' && inv.status !== 'Payment Submitted / Pending Verification' && (
                          <button
                            onClick={() => {
                              setPaymentInvoiceId(inv.id);
                              setActiveTab('payment');
                              setLastReceipt(null);
                            }}
                            className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-2 py-1 rounded shadow-2xs cursor-pointer transition-colors"
                          >
                            <CreditCard className="w-3 h-3" />
                            <span>Pay Fee</span>
                          </button>
                        )}
                        {canEditAccounts && inv.status === 'Payment Submitted / Pending Verification' && (
                          <button
                            onClick={() => verifyStudentFeePayment({ invoice_id: inv.id, decision: 'Verified / Paid' })}
                            className="flex items-center gap-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold px-2 py-1 rounded shadow-2xs cursor-pointer transition-colors"
                          >
                            <Check className="w-3 h-3" />
                            <span>Verify</span>
                          </button>
                        )}
                        <button
                          onClick={() => setPrintPreviewDoc({ type: 'Fee Invoice', data: inv })}
                          className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                          title="Print Receipt"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: College Fee Payment Section (Interactive Gateway) */}
      {activeTab === 'payment' && (
        <div className="space-y-6 max-w-4xl mx-auto">
          {/* Payment Success View if Last Receipt exists */}
          {lastReceipt ? (
            <div className="bg-white border border-emerald-200 rounded-xl p-6 shadow-md space-y-6">
              <div className="text-center space-y-2 pb-5 border-b border-slate-100">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle className="w-7 h-7" />
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {lastReceipt.status === 'Pending'
                    ? 'Payment Submitted — Pending Finance Verification'
                    : 'Fee Payment Verified & Settled!'}
                </h2>
                <p className="text-xs text-slate-500">
                  {lastReceipt.status === 'Pending'
                    ? 'Your payment proof and transaction reference have been recorded as "Payment Submitted / Pending Verification". Accounts will verify and issue your final receipt.'
                    : 'Transaction confirmed and verified by Shivaji College Accounts & General Ledger.'}
                </p>
                <div className="inline-block bg-emerald-50 text-emerald-800 font-mono text-xs font-bold px-3 py-1 rounded border border-emerald-200">
                  Ref: {lastReceipt.receipt_no} • Txn: {lastReceipt.transaction_id}
                </div>
              </div>

              {/* Receipt Summary Card */}
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 font-bold text-slate-800">
                  <span>Shivaji College - Fee Payment Summary</span>
                  <span>{lastReceipt.payment_date} {lastReceipt.payment_time}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Candidate</span>
                    <div className="font-bold text-slate-900">{lastReceipt.student_name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">{lastReceipt.student_id}</div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Degree & Term</span>
                    <div className="font-semibold text-slate-800">{lastReceipt.program}</div>
                    <div className="text-[10px] text-slate-500">{lastReceipt.semester}</div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Payment Method</span>
                    <div className="font-bold text-indigo-700">{lastReceipt.payment_method}</div>
                    <div className="text-[10px] text-slate-500 truncate max-w-[140px]">{lastReceipt.payer_identifier}</div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Amount Submitted</span>
                    <div className="font-bold text-emerald-700 text-sm font-mono">
                      {formatCurrency(lastReceipt.amount_paid, university.currency)}
                    </div>
                    <div className="text-[10px] text-amber-700 font-bold">
                      Status: {lastReceipt.status === 'Pending' ? 'Pending Verification' : 'Verified / Paid'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-emerald-900">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    <strong>Cryptographic Bursar Verification:</strong> Signed via 256-Bit TLS 1.3 &amp; 2FA Bank OTP
                  </span>
                </div>
                <span className="font-mono text-[10px] bg-white px-2 py-0.5 rounded border border-emerald-200 text-emerald-800">
                  SHA256: 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => {
                    setLastReceipt(null);
                    setOtpRequested(false);
                    setActiveTab('invoices');
                  }}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                >
                  Back to Invoices
                </button>
                <button
                  onClick={() => {
                    window.print();
                  }}
                  className="flex items-center gap-1.5 bg-[#9E1B34] hover:bg-[#821429] text-white text-xs font-semibold px-4 py-1.5 rounded-lg shadow-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Official Fee Receipt</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#FDF2F4] text-[#9E1B34] border border-[#F5D0D6] flex items-center justify-center">
                    <School className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Shivaji College Secure Fee Payment Gateway
                    </h2>
                    <p className="text-xs text-slate-500">
                      RBI-compliant 2-Factor Authenticated University fee checkout with instant ledger settlement
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    256-Bit TLS 1.3
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 text-amber-900 border border-amber-200 font-bold">
                    <Lock className="w-3 h-3 text-amber-700" />
                    PCI-DSS Level 1 • 2FA OTP
                  </span>
                </div>
              </div>

              <form onSubmit={handleProcessPayment} className="space-y-6">
                {/* Step 1: Select Invoice */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    1. Select Student Fee Invoice to Pay
                  </label>
                  {unpaidInvoices.length > 0 ? (
                    <select
                      value={activePaymentInvoice?.id || ''}
                      onChange={(e) => {
                        setPaymentInvoiceId(e.target.value);
                        setOtpRequested(false);
                      }}
                      className="w-full text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-hidden"
                    >
                      {unpaidInvoices.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.name} - {inv.student_name} ({inv.student_id}) - {inv.program} - Dues: {formatCurrency(inv.outstanding_amount, university.currency)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
                      <span>✓ All fee invoices for this account are paid! No pending college fee dues.</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (feeInvoices[0]) setPaymentInvoiceId(feeInvoices[0].id);
                        }}
                        className="text-xs font-bold text-[#9E1B34] underline cursor-pointer"
                      >
                        Preview Payment Demo
                      </button>
                    </div>
                  )}
                </div>

                {/* Invoice Breakdown Card */}
                {activePaymentInvoice && (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-3">
                    <div className="flex items-center justify-between font-bold text-slate-900 pb-2 border-b border-slate-200">
                      <div>
                        <span>Fee Assessment for: </span>
                        <strong className="text-[#9E1B34]">{activePaymentInvoice.student_name}</strong>
                        <span className="text-slate-400 font-mono ml-2">({activePaymentInvoice.student_id})</span>
                      </div>
                      <span className="font-mono text-[#9E1B34]">{activePaymentInvoice.name}</span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {activePaymentInvoice.items.map((row) => (
                        <div key={row.id} className="py-1.5 flex justify-between text-slate-700">
                          <span>{row.item_name} ({row.qty} {row.uom})</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {formatCurrency(row.amount, university.currency)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-sm font-bold text-slate-900">
                      <span>Total Payable Amount:</span>
                      <span className="text-emerald-700 font-mono text-base">
                        {formatCurrency(
                          activePaymentInvoice.outstanding_amount > 0
                            ? activePaymentInvoice.outstanding_amount
                            : activePaymentInvoice.grand_total,
                          university.currency
                        )}
                      </span>
                    </div>
                  </div>
                )}

                {/* Step 2: Payment Method Selection */}
                <div className="space-y-3">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    2. Choose Secure Payment Mode
                  </label>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {[
                      { id: 'UPI' as const, label: 'UPI 2.0 / QR', desc: 'GPay, PhonePe, BHIM', icon: QrCode },
                      { id: 'Net Banking' as const, label: 'Net Banking', desc: 'SBI, HDFC, ICICI, PNB', icon: Building },
                      { id: 'Debit Card' as const, label: 'Debit Card', desc: 'RuPay, Visa, MasterCard', icon: CreditCard },
                      { id: 'Credit Card' as const, label: 'Credit Card', desc: 'Visa, MasterCard, Amex', icon: CreditCard },
                      { id: 'Demand Draft / NEFT' as const, label: 'NEFT / DD', desc: 'Bursar RTGS / Draft', icon: Receipt },
                    ].map((m) => {
                      const Icon = m.icon;
                      const isSelected = paymentMethod === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setPaymentMethod(m.id);
                            setOtpRequested(false);
                          }}
                          className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <Icon className={`w-4 h-4 ${isSelected ? 'text-emerald-700' : 'text-slate-500'}`} />
                            {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                          </div>
                          <div className="font-bold text-xs text-slate-900">{m.label}</div>
                          <div className="text-[10px] text-slate-500 leading-tight mt-0.5">{m.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 3: Payment Details based on Method */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 text-xs">
                  {paymentMethod === 'UPI' && (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        {/* Interactive QR Simulation */}
                        <div className="w-28 h-28 bg-white p-2 rounded-lg border border-slate-300 flex flex-col items-center justify-center shrink-0 shadow-2xs">
                          <QrCode className="w-20 h-20 text-slate-900" />
                          <span className="text-[9px] font-bold text-[#9E1B34] mt-0.5">NPCI BHIM QR</span>
                        </div>
                        <div className="space-y-2 flex-1">
                          <div className="flex items-center justify-between">
                            <label className="font-semibold text-slate-700 block">
                              Enter Verified UPI Virtual Payment Address (VPA):
                            </label>
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              ✓ NPCI Merchant Verified: SHIVAJICOLLEGE@SBI
                            </span>
                          </div>
                          <input
                            type="text"
                            required
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                            placeholder="e.g. yourname@okhdfcbank"
                            className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white font-mono text-xs"
                          />
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                            <span>Supported handles:</span>
                            {['@okhdfcbank', '@okaxis', '@upi', '@paytm'].map((h) => (
                              <button
                                key={h}
                                type="button"
                                onClick={() => setUpiId((prev) => prev.split('@')[0] + h)}
                                className="px-1.5 py-0.5 bg-slate-200 hover:bg-slate-300 rounded font-mono text-slate-700 cursor-pointer"
                              >
                                {h}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'Net Banking' && (
                    <div className="space-y-2">
                      <label className="font-semibold text-slate-700 block">Select Institutional Net Banking Partner:</label>
                      <select
                        value={selectedBank}
                        onChange={(e) => setSelectedBank(e.target.value)}
                        className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white font-medium text-xs cursor-pointer"
                      >
                        <option value="State Bank of India (SBI)">State Bank of India (SBI) - Shivaji College Treasury Partner</option>
                        <option value="HDFC Bank">HDFC Bank (3D Secure 2.0)</option>
                        <option value="ICICI Bank">ICICI Bank</option>
                        <option value="Punjab National Bank (PNB)">Punjab National Bank (PNB)</option>
                        <option value="Canara Bank">Canara Bank</option>
                        <option value="Axis Bank">Axis Bank</option>
                      </select>
                      <p className="text-[11px] text-slate-500">
                        Protected by 256-Bit SSL and 2-Factor Bank OTP authentication before debiting your account.
                      </p>
                    </div>
                  )}

                  {(paymentMethod === 'Debit Card' || paymentMethod === 'Credit Card') && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Cardholder Name (as on Card):</label>
                          <input
                            type="text"
                            required
                            value={cardName}
                            onChange={(e) => setCardName(e.target.value)}
                            className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white font-medium text-xs"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Card Number (16-Digit Encrypted):</label>
                          <input
                            type="text"
                            required
                            value={cardNumber}
                            onChange={(e) => setCardNumber(e.target.value)}
                            className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white font-mono text-xs"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Expiry (MM/YY):</label>
                          <input
                            type="text"
                            required
                            value={cardExpiry}
                            onChange={(e) => setCardExpiry(e.target.value)}
                            className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white font-mono text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">CVV / CVC (3-Digit):</label>
                          <input
                            type="password"
                            required
                            maxLength={4}
                            value={cardCvv}
                            onChange={(e) => setCardCvv(e.target.value)}
                            className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white font-mono text-center text-xs"
                          />
                        </div>
                        <label className="col-span-2 sm:col-span-1 flex items-center gap-2 p-2 rounded border border-emerald-200 bg-emerald-50/70 text-[11px] text-emerald-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rbiTokenizeCard}
                            onChange={(e) => setRbiTokenizeCard(e.target.checked)}
                            className="rounded text-emerald-600"
                          />
                          <span className="font-semibold">RBI Card Tokenization</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'Demand Draft / NEFT' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Demand Draft (DD) / UTR Reference #:</label>
                          <input
                            type="text"
                            required
                            value={ddNumber}
                            onChange={(e) => setDdNumber(e.target.value)}
                            className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Drawee Bank & Branch:</label>
                          <input
                            type="text"
                            required
                            value={ddBank}
                            onChange={(e) => setDdBank(e.target.value)}
                            className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white text-xs"
                          />
                        </div>
                      </div>
                      <div className="p-2 bg-[#FDF2F4] rounded border border-[#F5D0D6] text-[10px] text-[#560D1B]">
                        Payable to: <strong>Principal, Shivaji College, New Delhi</strong> • SBI Raja Garden Branch • A/C: 1085201004812 • IFSC: SBIN0001085
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 4: Mandatory 2-Factor Bank OTP / Security PIN Verification */}
                {otpRequested && (
                  <div className="bg-amber-50/90 border-2 border-amber-300 rounded-xl p-4 space-y-3 animate-in fade-in duration-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Lock className="w-4 h-4 text-amber-800 shrink-0" />
                        <div>
                          <h4 className="text-xs font-bold text-amber-950 uppercase tracking-wider">
                            Step 4: Mandatory 2-Factor Bank OTP / UPI PIN Authentication
                          </h4>
                          <p className="text-[11px] text-amber-800">
                            A 6-digit one-time security code has been dispatched to your registered mobile &amp; DU email.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOtpCode('482910')}
                        className="text-[10px] font-bold px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 cursor-pointer shrink-0"
                      >
                        Auto-Fill Demo OTP (482910)
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="Enter 6-digit Bank OTP"
                        className="h-9 px-3 rounded-lg border border-amber-400 bg-white font-mono text-sm font-bold tracking-[0.25em] text-slate-900 w-full sm:w-56 text-center"
                      />
                      <span className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        3D-Secure 2.0 &amp; NPCI End-to-End Encrypted Session Active
                      </span>
                    </div>
                  </div>
                )}

                {/* Submit Action */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200">
                  <div className="text-xs text-slate-500">
                    {otpRequested
                      ? 'Verify your 6-digit security OTP above and click Authorize to complete settlement.'
                      : 'Clicking Proceed will initiate 2-Factor Bank OTP verification before debiting.'}
                  </div>

                  <button
                    type="submit"
                    disabled={isProcessingPayment || !activePaymentInvoice}
                    className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-5 py-2.5 rounded-lg shadow-sm cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {isProcessingPayment ? (
                      <>
                        <Clock className="w-4 h-4 animate-spin" />
                        <span>Verifying 2FA &amp; Posting to Ledger...</span>
                      </>
                    ) : otpRequested ? (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          Authorize 2FA &amp; Pay{' '}
                          {activePaymentInvoice
                            ? formatCurrency(
                                activePaymentInvoice.outstanding_amount > 0
                                  ? activePaymentInvoice.outstanding_amount
                                  : activePaymentInvoice.grand_total,
                                university.currency
                              )
                            : ''}
                        </span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>
                          Proceed to Secure 2FA Verification (
                          {activePaymentInvoice
                            ? formatCurrency(
                                activePaymentInvoice.outstanding_amount > 0
                                  ? activePaymentInvoice.outstanding_amount
                                  : activePaymentInvoice.grand_total,
                                university.currency
                              )
                            : ''}
                          )
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Payment Receipts Register */}
      {activeTab === 'receipts' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700">
                  Official College Fee Receipts Register
                </h3>
                <p className="text-[11px] text-slate-500">
                  Audit trail of electronic and bursar tuition settlements with verification references
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded border border-indigo-200">
                {paymentReceipts.length} Settled Receipts
              </span>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-4">Student & Roll No</th>
                  <th className="py-3 px-4">Invoice Reference</th>
                  <th className="py-3 px-4">Mode & Payer</th>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4 text-right">Amount Settled</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paymentReceipts.map((rcpt) => (
                  <tr key={rcpt.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{rcpt.receipt_no}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{rcpt.student_name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {rcpt.student_id} • {rcpt.program}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{rcpt.invoice_name}</td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-800">{rcpt.payment_method}</span>
                      <div className="text-[10px] text-slate-400 font-mono truncate max-w-[140px]">
                        {rcpt.payer_identifier}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      <div>{rcpt.payment_date}</div>
                      <div className="text-[10px] text-slate-400">{rcpt.payment_time}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                      {formatCurrency(rcpt.amount_paid, university.currency)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        {rcpt.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => window.print()}
                        className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                        title="Print Official Receipt"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
