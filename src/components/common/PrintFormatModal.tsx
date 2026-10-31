/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useERP } from '../../context/ERPContext';
import { Printer, X, GraduationCap } from 'lucide-react';
import { formatCurrency } from '../../utils/erpCalculations';

export const PrintFormatModal: React.FC = () => {
  const { printPreviewDoc, setPrintPreviewDoc, university } = useERP();

  if (!printPreviewDoc) return null;

  const { type, data } = printPreviewDoc;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Toolbar */}
        <div className="px-6 py-3 bg-indigo-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-indigo-300" />
            <span className="font-semibold text-sm">Official University Statement Print Format</span>
            <span className="text-xs bg-indigo-800 text-indigo-200 px-2 py-0.5 rounded">
              Bursar Office Verified
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-1.5 rounded cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              onClick={() => setPrintPreviewDoc(null)}
              className="p-1 text-indigo-200 hover:text-white rounded cursor-pointer transition-colors"
              aria-label="Close Print Preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Paper Document */}
        <div className="p-8 overflow-y-auto bg-slate-100 flex justify-center">
          <div className="bg-white border border-slate-300 shadow-md p-8 w-full max-w-2xl rounded-sm text-slate-900 print:shadow-none print:border-none print:p-0">
            {/* University Letterhead */}
            <div className="flex items-start justify-between border-b-2 border-indigo-950 pb-5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-indigo-700">
                  Office of the Bursar & Student Accounts
                </div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 mt-0.5">{university.name}</h1>
                <p className="text-xs text-slate-600 mt-1 max-w-sm">{university.address}</p>
                <p className="text-xs text-slate-600">Tax ID: {university.tax_id} | Phone: {university.phone}</p>
                <p className="text-xs text-slate-600">Email: {university.email}</p>
              </div>
              <div className="text-right">
                <span className="inline-block text-xs font-black uppercase tracking-wider px-2.5 py-1 bg-indigo-900 text-white rounded-xs">
                  {type === 'Fee Invoice' ? 'Tuition Fee Statement' : type}
                </span>
                <div className="mt-2 text-sm font-bold font-mono text-slate-800">{data.name}</div>
                <div className="text-xs text-slate-500">
                  Term: <span className="font-semibold text-slate-800">{data.semester || university.current_term}</span>
                </div>
                <div className="text-xs mt-1">
                  Status:{' '}
                  <span
                    className={`font-bold uppercase px-2 py-0.5 rounded text-[10px] ${
                      data.status === 'Paid'
                        ? 'bg-emerald-100 text-emerald-800'
                        : data.status === 'Overdue'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-indigo-50 text-indigo-800'
                    }`}
                  >
                    {data.status || data.docstatus}
                  </span>
                </div>
              </div>
            </div>

            {/* Student Account Details */}
            <div className="grid grid-cols-2 gap-4 py-4 border-b border-slate-200 text-xs">
              <div>
                <div className="text-slate-400 font-semibold uppercase text-[10px] tracking-wider mb-1">
                  Student Account Information
                </div>
                <div className="font-bold text-sm text-slate-900">{data.student_name}</div>
                <div className="text-slate-600 font-mono text-[11px] mt-0.5">
                  ID: {data.student_id || 'STU-ENROLLED'}
                </div>
                {data.program && <div className="text-slate-700 font-medium mt-0.5">{data.program}</div>}
              </div>
              <div className="text-right space-y-1">
                <div>
                  <span className="text-slate-500">Billing Date: </span>
                  <span className="font-semibold text-slate-800">{data.posting_date || 'Current Term'}</span>
                </div>
                {data.due_date && (
                  <div>
                    <span className="text-slate-500">Due Date: </span>
                    <span className="font-semibold text-slate-800">{data.due_date}</span>
                  </div>
                )}
                <div>
                  <span className="text-slate-500">Currency: </span>
                  <span className="font-semibold text-slate-800">{university.currency}</span>
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="my-6">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b-2 border-slate-300 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Academic Fee Description</th>
                    <th className="py-2.5 px-3 text-right">Units / Qty</th>
                    <th className="py-2.5 px-3 text-right">Rate</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(data.items || []).map((item: any, idx: number) => (
                    <tr key={item.id || idx}>
                      <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{item.item_name || item.item_code}</div>
                        <div className="text-[10px] font-mono text-slate-500">{item.item_code}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-800">
                        {item.qty} {item.uom || 'Credits'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                        {formatCurrency(item.rate, university.currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">
                        {formatCurrency(item.amount, university.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Summary Totals */}
            <div className="flex justify-end pt-2 border-t border-slate-200 text-xs">
              <div className="w-64 space-y-1.5 text-right">
                <div className="flex justify-between text-slate-600">
                  <span>Tuition & Fees Subtotal:</span>
                  <span className="font-mono font-medium">{formatCurrency(data.net_total || data.grand_total, university.currency)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold border-t border-slate-300 pt-1.5 text-slate-900">
                  <span>Total Amount Due:</span>
                  <span className="font-mono text-base">{formatCurrency(data.grand_total, university.currency)}</span>
                </div>
                {data.outstanding_amount !== undefined && (
                  <div className="flex justify-between text-xs font-semibold text-rose-600 pt-1">
                    <span>Balance Outstanding:</span>
                    <span className="font-mono">{formatCurrency(data.outstanding_amount, university.currency)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* University Regulations & Signatures */}
            <div className="mt-12 pt-6 border-t border-slate-200 grid grid-cols-2 gap-8 text-[11px] text-slate-500">
              <div>
                <div className="font-semibold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                  Tuition Billing Policies
                </div>
                <p>1. Payments are due by the designated term settlement deadline.</p>
                <p>2. Course drop tuition refund schedule is managed by the Office of the Registrar.</p>
                <p>3. Electronic payments: Student Portal Direct ACH or Cashier Office in Student Union.</p>
              </div>
              <div className="text-right flex flex-col justify-end">
                <div className="border-b border-slate-300 w-44 ml-auto mb-1"></div>
                <div className="font-semibold text-slate-800">University Bursar</div>
                <div className="text-[10px] text-slate-400">Division of Student Financial Services</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
