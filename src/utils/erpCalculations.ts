/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface LineItemInput {
  qty: number;
  rate: number;
}

export interface DocumentTotals {
  net_total: number;
  tax_amount: number;
  grand_total: number;
}

/**
 * Calculates line item total amount rounded to 2 decimal places.
 * Hardened against null, undefined, NaN, Infinity, and negative values.
 */
export function calculateLineItemAmount(qty: number, rate: number): number {
  const safeQty = Number(qty);
  const safeRate = Number(rate);
  if (
    qty === null ||
    qty === undefined ||
    rate === null ||
    rate === undefined ||
    !Number.isFinite(safeQty) ||
    !Number.isFinite(safeRate) ||
    safeQty < 0 ||
    safeRate < 0
  ) {
    return 0;
  }
  return Math.round(safeQty * safeRate * 100) / 100;
}

/**
 * Computes net total, taxes and grand total given items and tax percentage rate.
 * Hardened against null/undefined item arrays and non-finite or negative tax rates.
 */
export function calculateDocumentTotals(
  items: LineItemInput[] | null | undefined,
  taxRatePercent: number = 0
): DocumentTotals {
  const safeItems = Array.isArray(items) ? items : [];
  const net_total = Math.round(
    safeItems.reduce((sum, item) => {
      if (!item || typeof item !== 'object') return sum;
      return sum + calculateLineItemAmount(item.qty, item.rate);
    }, 0) * 100
  ) / 100;

  const safeTaxRate =
    taxRatePercent !== null &&
    taxRatePercent !== undefined &&
    Number.isFinite(Number(taxRatePercent)) &&
    Number(taxRatePercent) >= 0
      ? Number(taxRatePercent)
      : 0;

  const tax_amount = Math.round(net_total * (safeTaxRate / 100) * 100) / 100;
  const grand_total = Math.round((net_total + tax_amount) * 100) / 100;

  return {
    net_total,
    tax_amount,
    grand_total,
  };
}

/**
 * Computes academic tuition total for semester given credits and mandatory fee items.
 * Hardened against null, undefined, NaN, Infinity, and negative values.
 */
export function calculateTuitionSemesterTotal(
  enrolledCredits: number,
  costPerCredit: number,
  mandatoryFees: number = 0
): number {
  const safeCredits = Number(enrolledCredits);
  const safeCost = Number(costPerCredit);
  const safeMandatory =
    mandatoryFees !== null &&
    mandatoryFees !== undefined &&
    Number.isFinite(Number(mandatoryFees)) &&
    Number(mandatoryFees) >= 0
      ? Number(mandatoryFees)
      : 0;

  if (
    enrolledCredits === null ||
    enrolledCredits === undefined ||
    costPerCredit === null ||
    costPerCredit === undefined ||
    !Number.isFinite(safeCredits) ||
    !Number.isFinite(safeCost) ||
    safeCredits < 0 ||
    safeCost < 0
  ) {
    return 0;
  }
  return Math.round((safeCredits * safeCost + safeMandatory) * 100) / 100;
}

/**
 * Computes weighted Grade Point Average (GPA) across courses.
 * Hardened against null/empty arrays, non-finite credits/gradePoints, and negative values.
 */
export function calculateWeightedGPA(
  grades: { credits: number; gradePoint: number }[] | null | undefined
): number {
  if (!Array.isArray(grades) || grades.length === 0) return 0;

  let totalCredits = 0;
  let totalPoints = 0;

  for (const g of grades) {
    if (!g || typeof g !== 'object') continue;
    const credits = Number(g.credits);
    const gp = Number(g.gradePoint);
    if (!Number.isFinite(credits) || credits <= 0 || !Number.isFinite(gp) || gp < 0) {
      continue;
    }
    const clampedGp = Math.min(10, Math.max(0, gp));
    totalCredits += credits;
    totalPoints += credits * clampedGp;
  }

  if (totalCredits <= 0) return 0;
  return Math.round((totalPoints / totalCredits) * 100) / 100;
}

/**
 * Computes classroom/course seat occupancy percentage.
 * Hardened against null, undefined, NaN, Infinity, and <= 0 capacity/enrolled counts.
 */
export function calculateCourseOccupancy(enrolled: number, capacity: number): number {
  const safeEnrolled = Number(enrolled);
  const safeCapacity = Number(capacity);
  if (
    enrolled === null ||
    enrolled === undefined ||
    capacity === null ||
    capacity === undefined ||
    !Number.isFinite(safeEnrolled) ||
    !Number.isFinite(safeCapacity) ||
    safeCapacity <= 0 ||
    safeEnrolled <= 0
  ) {
    return 0;
  }
  return Math.min(100, Math.round((safeEnrolled / safeCapacity) * 100));
}

/**
 * Formats numeric amounts to clean currency string. Defaults to INR for Shivaji College.
 * Hardened against NaN, Infinity, null, undefined, and invalid currency codes.
 */
export function formatCurrency(amount: number, currency: string = 'INR'): string {
  const num = Number(amount);
  const safeAmount =
    amount !== null && amount !== undefined && Number.isFinite(num) ? num : 0;
  const safeCurrency =
    typeof currency === 'string' && /^[A-Z]{3}$/i.test(currency.trim())
      ? currency.trim().toUpperCase()
      : 'INR';

  try {
    if (safeCurrency === 'INR') {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
      }).format(safeAmount);
    }
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `₹${Math.round(safeAmount)}`;
  }
}

/**
 * Generates Frappe/ERPNext style series document numbers, e.g. ACC-FEE-2026-0001
 */
export function generateDocNumber(prefix: string, count: number): string {
  const safePrefix =
    typeof prefix === 'string' && prefix.trim().length > 0
      ? prefix.trim().toUpperCase()
      : 'DOC';
  const safeCount =
    count !== null && count !== undefined && Number.isFinite(Number(count)) && Number(count) >= 0
      ? Math.floor(Number(count))
      : 0;
  const padded = String(safeCount).padStart(4, '0');
  const year = new Date().getFullYear();
  return `${safePrefix}-${year}-${padded}`;
}

export interface AttendanceSummary {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  attendanceRate: number;
}

/**
 * Computes attendance percentage rate (Present + Excused = full weight, Late = 0.5 weight)
 */
export function calculateAttendanceRate(
  records: { status: 'Present' | 'Absent' | 'Late' | 'Excused' }[] | null | undefined
): number {
  if (!Array.isArray(records) || records.length === 0) return 100;
  let score = 0;
  let validCount = 0;
  for (const r of records) {
    if (!r || typeof r !== 'object') continue;
    validCount += 1;
    if (r.status === 'Present') score += 1;
    else if (r.status === 'Excused') score += 1;
    else if (r.status === 'Late') score += 0.5;
  }
  if (validCount === 0) return 100;
  return Math.round((score / validCount) * 1000) / 10;
}

/**
 * Summarizes an array of attendance records into statistics counts and rate.
 */
export function summarizeAttendance(
  records: { status: 'Present' | 'Absent' | 'Late' | 'Excused' }[] | null | undefined
): AttendanceSummary {
  if (!Array.isArray(records) || records.length === 0) {
    return {
      total: 0,
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
      attendanceRate: 100,
    };
  }

  const counts = {
    total: 0,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
  };

  for (const r of records) {
    if (!r || typeof r !== 'object') continue;
    counts.total++;
    if (r.status === 'Present') counts.present++;
    else if (r.status === 'Absent') counts.absent++;
    else if (r.status === 'Late') counts.late++;
    else if (r.status === 'Excused') counts.excused++;
  }

  const rate = calculateAttendanceRate(records);

  return {
    ...counts,
    attendanceRate: rate,
  };
}

/**
 * Calculates Letter Grade, Grade Point (UGC 10-point scale), and Academic Status from total marks (0-100).
 * Hardened against null, undefined, NaN, and Infinity.
 */
export function calculateGradeAndPoints(totalMarks: number): {
  letter_grade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'P' | 'F';
  grade_point: number;
  status: 'Passed' | 'Failed';
} {
  const num = Number(totalMarks);
  if (totalMarks === null || totalMarks === undefined || !Number.isFinite(num)) {
    return { letter_grade: 'F', grade_point: 0.0, status: 'Failed' };
  }
  const marks = Math.max(0, Math.min(100, Math.round(num)));
  if (marks >= 90) return { letter_grade: 'A+', grade_point: 10.0, status: 'Passed' };
  if (marks >= 80) return { letter_grade: 'A', grade_point: 9.0, status: 'Passed' };
  if (marks >= 70) return { letter_grade: 'B+', grade_point: 8.0, status: 'Passed' };
  if (marks >= 60) return { letter_grade: 'B', grade_point: 7.0, status: 'Passed' };
  if (marks >= 50) return { letter_grade: 'C', grade_point: 6.0, status: 'Passed' };
  if (marks >= 40) return { letter_grade: 'P', grade_point: 5.0, status: 'Passed' };
  return { letter_grade: 'F', grade_point: 0.0, status: 'Failed' };
}

/**
 * Calculates Semester Grade Point Average (SGPA) from exam grade records.
 * Hardened against null/undefined arrays, non-finite credits/grade_points, and negative values.
 */
export function calculateTranscriptSGPA(
  grades: { credits: number; grade_point: number }[] | null | undefined
): number {
  if (!Array.isArray(grades) || grades.length === 0) return 0;
  let totalCredits = 0;
  let totalWeightedPoints = 0;
  for (const g of grades) {
    if (!g || typeof g !== 'object') continue;
    const credits = Number(g.credits);
    const gp = Number(g.grade_point);
    if (!Number.isFinite(credits) || credits <= 0 || !Number.isFinite(gp) || gp < 0) {
      continue;
    }
    totalCredits += credits;
    totalWeightedPoints += credits * Math.min(10, Math.max(0, gp));
  }
  if (totalCredits <= 0) return 0;
  return Math.round((totalWeightedPoints / totalCredits) * 100) / 100;
}

/**
 * Strict calendar date validator & multi-format spreadsheet date normalizer.
 * Supports:
 * - ISO YYYY-MM-DD
 * - DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY
 * - MM/DD/YYYY (when 2nd token > 12)
 * - Excel serial date numbers (e.g., 38492 -> 2005-05-20)
 * Enforces exact days-in-month and Gregorian leap-year rules (e.g., rejects 2025-02-29 and 31-02-2005).
 */
export function normalizeSpreadsheetDateStrict(val: unknown): {
  normalized: string;
  valid: boolean;
  reason?: string;
} {
  if (val === null || val === undefined) {
    return { normalized: '', valid: false, reason: 'Date is empty or null.' };
  }

  const raw = String(val).trim();
  if (!raw) {
    return { normalized: '', valid: false, reason: 'Date string is blank.' };
  }

  const isValidCalendarYMD = (year: number, month: number, day: number): boolean => {
    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      !Number.isInteger(day) ||
      year < 1900 ||
      year > 2100 ||
      month < 1 ||
      month > 12 ||
      day < 1
    ) {
      return false;
    }
    const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const daysInMonths = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return day <= daysInMonths[month - 1];
  };

  const formatYMD = (year: number, month: number, day: number): string =>
    `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  // 1. Excel serial date number (e.g., "38492" or 38492)
  if (/^\d{5}$/.test(raw)) {
    const serial = Number(raw);
    if (Number.isFinite(serial) && serial > 10000 && serial < 80000) {
      const utcDays = Math.floor(serial - 25569);
      const d = new Date(utcDays * 86400 * 1000);
      if (!isNaN(d.getTime())) {
        const y = d.getUTCFullYear();
        const m = d.getUTCMonth() + 1;
        const day = d.getUTCDate();
        if (isValidCalendarYMD(y, m, day)) {
          return { normalized: formatYMD(y, m, day), valid: true };
        }
      }
    }
  }

  // 2. YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymdMatch) {
    const y = Number(ymdMatch[1]);
    const m = Number(ymdMatch[2]);
    const d = Number(ymdMatch[3]);
    if (!isValidCalendarYMD(y, m, d)) {
      return {
        normalized: raw,
        valid: false,
        reason: `Invalid calendar date '${raw}' (check month/day range or leap year).`,
      };
    }
    return { normalized: formatYMD(y, m, d), valid: true };
  }

  // 3. DD-MM-YYYY, DD/MM/YYYY, or MM/DD/YYYY
  const dmyMatch = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const part1 = Number(dmyMatch[1]);
    const part2 = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);

    // If part1 <= 12 and part2 > 12, interpret as MM/DD/YYYY
    if (part1 >= 1 && part1 <= 12 && part2 > 12 && part2 <= 31) {
      if (isValidCalendarYMD(year, part1, part2)) {
        return { normalized: formatYMD(year, part1, part2), valid: true };
      }
      return {
        normalized: raw,
        valid: false,
        reason: `Invalid MM/DD/YYYY calendar date '${raw}'.`,
      };
    }

    // Standard DD-MM-YYYY / DD/MM/YYYY
    if (isValidCalendarYMD(year, part2, part1)) {
      return { normalized: formatYMD(year, part2, part1), valid: true };
    }

    return {
      normalized: raw,
      valid: false,
      reason: `Invalid DD-MM-YYYY calendar date '${raw}' (check day/month range or leap year).`,
    };
  }

  return {
    normalized: raw,
    valid: false,
    reason: `Unrecognized date format '${raw}'. Expected YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, or Excel serial.`,
  };
}



