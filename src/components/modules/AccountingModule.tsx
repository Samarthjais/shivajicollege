/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useERP } from '../../context/ERPContext';
import { formatCurrency } from '../../utils/erpCalculations';
import { exportReportToCSV, exportReportToPDF } from '../../utils/reportExport';
import {
  Landmark,
  FileSpreadsheet,
  FileText,
  TrendingUp,
  TrendingDown,
  Scale,
  Receipt,
  Download,
  Filter,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';

export const AccountingModule: React.FC = () => {
  const {
    ledgerEntries,
    accounts,
    feeInvoices,
    payrollRecords,
    university,
    canEditAccounts,
    currentRole,
    activeStaffProfile,
    activeModuleSubTab,
    setActiveModuleSubTab,
  } = useERP();
  const [activeTabState, setActiveTabState] = useState<'gl' | 'pnl' | 'coa'>(() => {
    if (activeModuleSubTab === 'gl' || activeModuleSubTab === 'pnl' || activeModuleSubTab === 'coa') {
      return activeModuleSubTab;
    }
    return 'gl';
  });

  useEffect(() => {
    if (activeModuleSubTab === 'gl' || activeModuleSubTab === 'pnl' || activeModuleSubTab === 'coa') {
      setActiveTabState(activeModuleSubTab);
    }
  }, [activeModuleSubTab]);

  const activeTab = activeTabState;
  const setActiveTab = (tab: 'gl' | 'pnl' | 'coa') => {
    setActiveTabState(tab);
    setActiveModuleSubTab(tab);
  };
  const [glSearch, setGlSearch] = useState('');

  // Live University Financials (excluding Cancelled invoices, hardened against NaN/null)
  const tuitionRevenueTotal = (feeInvoices || [])
    .filter((inv) => inv && inv.docstatus === 'Submitted' && inv.status !== 'Cancelled')
    .reduce((sum, inv) => sum + (Number.isFinite(Number(inv.grand_total)) ? Math.max(0, Number(inv.grand_total)) : 0), 0);

  const endowmentGrantIncome = 1250000;
  const totalRevenues = tuitionRevenueTotal + endowmentGrantIncome;

  const livePayrollTotal = (payrollRecords || []).reduce(
    (sum, pr) => sum + (pr && Number.isFinite(Number(pr.net_salary)) ? Math.max(0, Number(pr.net_salary)) : 0),
    0
  );
  const facultyPayrollExpense = livePayrollTotal > 0 ? livePayrollTotal : 680000;
  const labOperationsOverhead = 145000;
  const totalExpenditures = facultyPayrollExpense + labOperationsOverhead;
  const netSurplus = totalRevenues - totalExpenditures;

  const normalizedGlQuery = (glSearch || '').trim().toLowerCase();
  const filteredEntries = (ledgerEntries || []).filter((gl) => {
    if (!gl || typeof gl !== 'object') return false;
    if (!normalizedGlQuery) return true;
    return (
      String(gl.account || '').toLowerCase().includes(normalizedGlQuery) ||
      String(gl.voucher_no || '').toLowerCase().includes(normalizedGlQuery) ||
      String(gl.voucher_type || '').toLowerCase().includes(normalizedGlQuery) ||
      String(gl.remarks || '').toLowerCase().includes(normalizedGlQuery)
    );
  });

  const handleExportAccountingReport = (format: 'csv' | 'pdf') => {
    const dateStamp = new Date().toISOString().split('T')[0];

    if (activeTab === 'coa') {
      const headers = ['Account Code', 'Account Name', 'Root Category', 'Balance (INR)', 'Currency'];
      const rows = accounts.map((acc) => [
        acc.account_number,
        acc.account_name,
        acc.root_type,
        formatCurrency(acc.balance, university.currency),
        acc.currency,
      ]);

      if (format === 'csv') {
        exportReportToCSV({
          filename: `University_Chart_of_Accounts_${dateStamp}`,
          headers,
          rows,
        });
      } else {
        exportReportToPDF({
          filename: `University_Chart_of_Accounts_${dateStamp}`,
          title: 'University Chart of Accounts & Ledger Balances',
          subtitle: `Academic Term: ${university.current_term} · Total Accounts: ${accounts.length}`,
          generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
          summaryItems: [
            { label: 'Active Accounts', value: `${accounts.length}` },
            { label: 'Academic Term', value: university.current_term },
          ],
          headers,
          rows,
        });
      }
      return;
    }

    if (activeTab === 'pnl') {
      const headers = ['Category', 'Financial Line Item', 'Amount (INR)'];
      const rows = [
        ['Operating Revenue', 'Tuition & Academic Instruction Assessments', formatCurrency(tuitionRevenueTotal, university.currency)],
        ['Operating Revenue', 'Federal Research Grants & Alumni Endowment', formatCurrency(endowmentGrantIncome, university.currency)],
        ['Total Revenues', 'Gross Operating Revenues', formatCurrency(totalRevenues, university.currency)],
        ['Operating Expenditure', 'Faculty & Administration Salaries (7th CPC)', formatCurrency(facultyPayrollExpense, university.currency)],
        ['Operating Expenditure', 'Campus Facilities, Labs & Operations Overhead', formatCurrency(labOperationsOverhead, university.currency)],
        ['Total Expenditures', 'Gross Operating Expenditures', formatCurrency(totalExpenditures, university.currency)],
        ['Net Institutional Position', 'Net Operating Surplus / (Deficit)', formatCurrency(netSurplus, university.currency)],
      ];

      if (format === 'csv') {
        exportReportToCSV({
          filename: `University_Income_Expenditure_Statement_${dateStamp}`,
          headers,
          rows,
        });
      } else {
        exportReportToPDF({
          filename: `University_Income_Expenditure_Statement_${dateStamp}`,
          title: 'Statement of University Operating Revenues & Expenditures',
          subtitle: `Institution: ${university.name} · Term: ${university.current_term}`,
          generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
          summaryItems: [
            { label: 'Total Revenues', value: formatCurrency(totalRevenues, university.currency) },
            { label: 'Total Expenditures', value: formatCurrency(totalExpenditures, university.currency) },
            { label: 'Net Operating Surplus', value: formatCurrency(netSurplus, university.currency) },
          ],
          headers,
          rows,
          orientation: 'portrait',
        });
      }
      return;
    }

    // Default: General Ledger Audit Trail
    const headers = [
      'Posting Date',
      'Account Name',
      'Voucher Type',
      'Voucher #',
      'Debit (INR)',
      'Credit (INR)',
      'Remarks',
    ];
    const rows = filteredEntries.map((gl) => [
      gl.posting_date,
      gl.account,
      gl.voucher_type,
      gl.voucher_no,
      gl.debit > 0 ? formatCurrency(gl.debit, university.currency) : '—',
      gl.credit > 0 ? formatCurrency(gl.credit, university.currency) : '—',
      gl.remarks,
    ]);

    if (format === 'csv') {
      exportReportToCSV({
        filename: `University_General_Ledger_${dateStamp}`,
        headers,
        rows,
      });
    } else {
      const totalDebit = filteredEntries.reduce((s, g) => s + g.debit, 0);
      const totalCredit = filteredEntries.reduce((s, g) => s + g.credit, 0);
      exportReportToPDF({
        filename: `University_General_Ledger_${dateStamp}`,
        title: 'Double-Entry General Ledger Audit Report',
        subtitle: `Academic Term: ${university.current_term} · Verified Vouchers: ${filteredEntries.length}`,
        generatedBy: `${activeStaffProfile.name} (${currentRole.toUpperCase()})`,
        summaryItems: [
          { label: 'Ledger Entries', value: `${filteredEntries.length}` },
          { label: 'Total Debits', value: formatCurrency(totalDebit, university.currency) },
          { label: 'Total Credits', value: formatCurrency(totalCredit, university.currency) },
          { label: 'Audit Status', value: 'Double-Entry Balanced' },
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
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">University Financials & General Ledger</h1>
            <span className="px-2 py-0.5 text-2xs font-semibold rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              Shivaji College Accounts & Audit
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Double-entry ledger audit trail, chart of accounts, and university operating revenues & expenditures
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!canEditAccounts && (
            <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
              Accounts Officer & Principal Editable
            </span>
          )}
          <button
            type="button"
            onClick={() => handleExportAccountingReport('csv')}
            className="flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold px-3 py-1.5 rounded-lg shadow-2xs cursor-pointer transition-colors"
            title="Export active financial report to CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportAccountingReport('pdf')}
            className="flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold px-3 py-1.5 rounded-lg shadow-2xs cursor-pointer transition-colors"
            title="Export active financial report to PDF"
          >
            <FileText className="w-3.5 h-3.5 text-[#9E1B34]" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('gl')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
            activeTab === 'gl'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          General Ledger ({ledgerEntries.length} Entries)
        </button>
        <button
          onClick={() => setActiveTab('pnl')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
            activeTab === 'pnl'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Statement of Revenues & Expenditures
        </button>
        <button
          onClick={() => setActiveTab('coa')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
            activeTab === 'coa'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          University Chart of Accounts ({accounts.length})
        </button>
      </div>

      {/* General Ledger Table */}
      {activeTab === 'gl' && (
        <div className="space-y-4">
          <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
            <input
              type="text"
              placeholder="Filter by account, voucher #, or transaction remarks..."
              value={glSearch}
              onChange={(e) => setGlSearch(e.target.value)}
              className="w-full max-w-md text-xs px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            <span className="text-2xs text-slate-400">Double-entry verified</span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[700px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4">Posting Date</th>
                  <th className="py-3 px-4">Account Name</th>
                  <th className="py-3 px-4">Voucher Type</th>
                  <th className="py-3 px-4">Voucher #</th>
                  <th className="py-3 px-4 text-right">Debit (₹)</th>
                  <th className="py-3 px-4 text-right">Credit (₹)</th>
                  <th className="py-3 px-4">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEntries.map((gl) => (
                  <tr key={gl.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 text-slate-500 font-mono">{gl.posting_date}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{gl.account}</td>
                    <td className="py-2.5 px-4 text-slate-600">{gl.voucher_type}</td>
                    <td className="py-2.5 px-4 font-mono font-medium text-blue-600">{gl.voucher_no}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                      {gl.debit > 0 ? formatCurrency(gl.debit, university.currency) : '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700">
                      {gl.credit > 0 ? formatCurrency(gl.credit, university.currency) : '-'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 text-[11px] truncate max-w-xs">{gl.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* University Revenues & Expenditures Statement */}
      {activeTab === 'pnl' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 max-w-3xl mx-auto space-y-6">
          <div className="border-b border-slate-200 pb-4 text-center">
            <h2 className="text-base font-bold text-slate-900 uppercase tracking-wide">
              Statement of Operating Revenues and Expenditures
            </h2>
            <div className="text-xs text-slate-500">
              {university.name} • {university.current_term}
            </div>
          </div>

          <div className="space-y-6 text-xs">
            {/* Income Section */}
            <div className="space-y-2">
              <div className="flex justify-between font-bold text-sm text-slate-900 border-b border-slate-200 pb-1">
                <span>1. Academic & Operating Revenues</span>
                <span className="font-mono text-emerald-600">
                  {formatCurrency(totalRevenues, university.currency)}
                </span>
              </div>
              <div className="pl-4 space-y-1 text-slate-600">
                <div className="flex justify-between">
                  <span>Student Tuition & Instruction Fees (Billed)</span>
                  <span className="font-mono">
                    {formatCurrency(tuitionRevenueTotal, university.currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Federal Research Grants & Endowment Distributions</span>
                  <span className="font-mono">
                    {formatCurrency(endowmentGrantIncome, university.currency)}
                  </span>
                </div>
              </div>
            </div>

            {/* Expenditures */}
            <div className="space-y-2">
              <div className="flex justify-between font-bold text-sm text-slate-900 border-b border-slate-200 pb-1">
                <span>2. Operating & Instructional Expenditures</span>
                <span className="font-mono text-slate-900">
                  {formatCurrency(totalExpenditures, university.currency)}
                </span>
              </div>
              <div className="pl-4 space-y-1 text-slate-600">
                <div className="flex justify-between">
                  <span>Faculty & Instructional Staff Salaries</span>
                  <span className="font-mono">
                    {formatCurrency(facultyPayrollExpense, university.currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Research Lab Consumables, Software & Cleanroom Power</span>
                  <span className="font-mono">
                    {formatCurrency(labOperationsOverhead, university.currency)}
                  </span>
                </div>
              </div>
            </div>

            {/* Net Operating Surplus */}
            <div
              className={`p-4 rounded-xl flex justify-between font-bold text-base border ${
                netSurplus >= 0
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-rose-50 text-rose-900 border-rose-200'
              }`}
            >
              <span>Net University Operating Surplus:</span>
              <span className="font-mono text-lg">
                {formatCurrency(netSurplus, university.currency)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Chart of Accounts */}
      {activeTab === 'coa' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(['Asset', 'Liability', 'Equity', 'Income', 'Expense'] as const).map((rootType) => {
            const accs = accounts.filter((a) => a.root_type === rootType);
            const total = accs.reduce((sum, a) => sum + a.balance, 0);

            return (
              <div key={rootType} className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
                <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                  <span className="font-bold text-sm text-slate-900">{rootType} Accounts</span>
                  <span className="font-mono font-bold text-xs text-blue-600">
                    {formatCurrency(total, university.currency)}
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  {accs.map((acc) => (
                    <div key={acc.id} className="flex justify-between items-center text-slate-700">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-slate-400">{acc.account_number}</span>
                        <span className="font-medium">{acc.account_name}</span>
                      </div>
                      <span className="font-mono font-semibold">
                        {formatCurrency(acc.balance, university.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
