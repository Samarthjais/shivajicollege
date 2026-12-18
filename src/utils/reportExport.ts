/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface CSVExportOptions {
  filename: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
}

export interface PDFExportOptions {
  filename: string;
  title: string;
  subtitle?: string;
  generatedBy?: string;
  summaryItems?: { label: string; value: string }[];
  headers: string[];
  rows: (string | number | null | undefined)[][];
  orientation?: 'portrait' | 'landscape';
}

function sanitizeCurrencyForPDF(text: string): string {
  return text.replace(/₹/g, 'Rs. ');
}

/**
 * Neutralizes CSV / Spreadsheet formula injection vectors (=, +, -, @, \t, \r)
 * while preserving valid negative numbers (e.g. "-42.50") and clamping NaN/Infinity/null.
 */
export function sanitizeCSVCellValue(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (typeof cell === 'number') {
    return Number.isFinite(cell) ? String(cell) : '0';
  }
  const str = String(cell);
  if (!str) return '';
  const trimmed = str.trimStart();
  const startsWithFormulaTrigger =
    trimmed.startsWith('=') ||
    trimmed.startsWith('+') ||
    trimmed.startsWith('@') ||
    str.startsWith('\t') ||
    str.startsWith('\r') ||
    (trimmed.startsWith('-') && !/^-\d+(\.\d+)?$/.test(trimmed));

  return startsWithFormulaTrigger ? `'${str}` : str;
}

export function exportReportToCSV({ filename, headers, rows }: CSVExportOptions): void {
  const escapeCSVCell = (cell: string | number | null | undefined): string => {
    const str = sanitizeCSVCellValue(cell);
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvLines = [
    headers.map(escapeCSVCell).join(','),
    ...rows.map((row) => (Array.isArray(row) ? row : []).map(escapeCSVCell).join(',')),
  ];

  // Include UTF-8 BOM so Microsoft Excel renders ₹ and Unicode characters cleanly
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportReportToPDF({
  filename,
  title,
  subtitle,
  generatedBy,
  summaryItems = [],
  headers,
  rows,
  orientation = 'landscape',
}: PDFExportOptions): void {
  const doc = new jsPDF({
    orientation,
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;

  // Institutional Top Crimson Header Banner
  doc.setFillColor(158, 27, 52); // #9E1B34
  doc.rect(0, 0, pageWidth, 64, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text('SHIVAJI COLLEGE · UNIVERSITY OF DELHI', margin, 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(245, 230, 232);
  doc.text(
    'NAAC Accredited Grade "A+" · Ring Road, Raja Garden, New Delhi - 110027 · Official ERP Report',
    margin,
    45
  );

  // Report Title & Metadata Block
  let currentY = 86;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(20, 20, 19);
  doc.text(sanitizeCurrencyForPDF(title), margin, currentY);

  const timestamp = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(99, 94, 86);
  doc.text(`Generated: ${timestamp}`, pageWidth - margin, currentY, { align: 'right' });

  if (subtitle || generatedBy) {
    currentY += 15;
    if (subtitle) {
      doc.text(sanitizeCurrencyForPDF(subtitle), margin, currentY);
    }
    if (generatedBy) {
      doc.text(sanitizeCurrencyForPDF(`Authorized By: ${generatedBy}`), pageWidth - margin, currentY, {
        align: 'right',
      });
    }
  }

  // Summary Strip if provided
  if (summaryItems.length > 0) {
    currentY += 14;
    const boxHeight = 36;
    doc.setFillColor(250, 248, 245); // #FAF8F5
    doc.setDrawColor(230, 225, 218); // #E6E1DA
    doc.roundedRect(margin, currentY, pageWidth - margin * 2, boxHeight, 4, 4, 'FD');

    const colWidth = (pageWidth - margin * 2) / summaryItems.length;
    summaryItems.forEach((item, idx) => {
      const colX = margin + idx * colWidth + 10;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(115, 110, 101);
      doc.text(sanitizeCurrencyForPDF(item.label.toUpperCase()), colX, currentY + 13);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(158, 27, 52);
      doc.text(sanitizeCurrencyForPDF(item.value), colX, currentY + 27);
    });

    currentY += boxHeight + 14;
  } else {
    currentY += 14;
  }

  // Sanitize table headers and cells for PDF rendering
  const sanitizedHeaders = headers.map((h) => sanitizeCurrencyForPDF(String(h)));
  const sanitizedRows = rows.map((r) =>
    r.map((cell) =>
      cell === null || cell === undefined ? '—' : sanitizeCurrencyForPDF(String(cell))
    )
  );

  autoTable(doc, {
    startY: currentY,
    head: [sanitizedHeaders],
    body: sanitizedRows,
    margin: { left: margin, right: margin, bottom: 40 },
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 5,
      textColor: [20, 20, 19],
      lineColor: [230, 225, 218],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [24, 17, 20], // #181114
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [250, 248, 245],
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(120, 115, 108);
      doc.text(
        `Shivaji College ERP Pro · Confidential Institutional Record · Page ${data.pageNumber} of ${pageCount}`,
        margin,
        pageHeight - 18
      );
    },
  });

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
