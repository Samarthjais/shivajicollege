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

/**
 * Domain V (#101-#125): Admissions, CUET Score Normalization & Reservation Quota Validator
 */
export interface CUETAdmissionCheckInput {
  cuetRawScore: number;
  maxScore?: number;
  category: string;
  cutoffPercentile: number;
  categorySeatsFilled: number;
  categorySeatsCapacity: number;
  documentsVerified?: boolean;
}

export function validateCUETApplicationScore(input: CUETAdmissionCheckInput): {
  valid: boolean;
  normalizedPercentile: number;
  eligibleForSeat: boolean;
  reasonCode:
    | 'ELIGIBLE_VERIFIED'
    | 'INVALID_CUET_SCORE'
    | 'INVALID_CATEGORY'
    | 'BELOW_CUTOFF'
    | 'QUOTA_CAPACITY_FULL'
    | 'DOCUMENTS_PENDING';
} {
  const allowedCategories = new Set(['UR', 'OBC-NCL', 'SC', 'ST', 'EWS', 'CW', 'PWBD', 'KM']);
  const cat = String(input?.category || '').trim().toUpperCase();
  if (!allowedCategories.has(cat)) {
    return {
      valid: false,
      normalizedPercentile: 0,
      eligibleForSeat: false,
      reasonCode: 'INVALID_CATEGORY',
    };
  }

  const max =
    input?.maxScore !== undefined && Number.isFinite(Number(input.maxScore)) && Number(input.maxScore) > 0
      ? Number(input.maxScore)
      : 800;
  const raw = Number(input?.cuetRawScore);
  if (
    input?.cuetRawScore === null ||
    input?.cuetRawScore === undefined ||
    !Number.isFinite(raw) ||
    raw < 0 ||
    raw > max
  ) {
    return {
      valid: false,
      normalizedPercentile: 0,
      eligibleForSeat: false,
      reasonCode: 'INVALID_CUET_SCORE',
    };
  }

  const normalizedPercentile = Math.round((raw / max) * 10000) / 100;
  const safeCutoff =
    Number.isFinite(Number(input?.cutoffPercentile)) && Number(input.cutoffPercentile) >= 0
      ? Math.min(100, Number(input.cutoffPercentile))
      : 0;

  if (normalizedPercentile < safeCutoff) {
    return {
      valid: true,
      normalizedPercentile,
      eligibleForSeat: false,
      reasonCode: 'BELOW_CUTOFF',
    };
  }

  const filled = Number(input?.categorySeatsFilled);
  const cap = Number(input?.categorySeatsCapacity);
  if (!Number.isFinite(cap) || cap <= 0 || !Number.isFinite(filled) || filled < 0 || filled >= cap) {
    return {
      valid: true,
      normalizedPercentile,
      eligibleForSeat: false,
      reasonCode: 'QUOTA_CAPACITY_FULL',
    };
  }

  if (input?.documentsVerified === false) {
    return {
      valid: true,
      normalizedPercentile,
      eligibleForSeat: false,
      reasonCode: 'DOCUMENTS_PENDING',
    };
  }

  return {
    valid: true,
    normalizedPercentile,
    eligibleForSeat: true,
    reasonCode: 'ELIGIBLE_VERIFIED',
  };
}

/**
 * Domain V (#126-#150): Hostel Room Occupancy, Wing Gender Segregation & Mess Rebate Calculator
 */
export function calculateHostelOccupancyAndRebate(params: {
  roomOccupants: number;
  roomCapacity: number;
  wingGender: 'M' | 'F';
  applicantGender: 'M' | 'F';
  monthlyMessFee: number;
  approvedLeaveDays: number;
  securityDeposit?: number;
  damageDeduction?: number;
}): {
  canAllocate: boolean;
  occupancyRate: number;
  messRebateAmount: number;
  netMessPayable: number;
  refundableDeposit: number;
  blockReason?: string;
} {
  const occ = Number(params?.roomOccupants);
  const cap = Number(params?.roomCapacity);
  const safeOcc = Number.isFinite(occ) && occ >= 0 ? Math.floor(occ) : 0;
  const safeCap = Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : 0;

  const wingMatch =
    params?.wingGender &&
    params?.applicantGender &&
    params.wingGender === params.applicantGender;
  const hasBed = safeCap > 0 && safeOcc < safeCap;
  const canAllocate = Boolean(wingMatch && hasBed);

  let blockReason: string | undefined;
  if (!wingMatch) blockReason = 'WING_GENDER_MISMATCH';
  else if (!hasBed) blockReason = 'ROOM_CAPACITY_EXCEEDED';

  const occupancyRate = safeCap > 0 ? Math.min(100, Math.round((safeOcc / safeCap) * 100)) : 0;

  const safeMessFee =
    Number.isFinite(Number(params?.monthlyMessFee)) && Number(params.monthlyMessFee) > 0
      ? Number(params.monthlyMessFee)
      : 0;
  const safeLeaveDays =
    Number.isFinite(Number(params?.approvedLeaveDays)) && Number(params.approvedLeaveDays) > 0
      ? Math.min(30, Math.floor(Number(params.approvedLeaveDays)))
      : 0;

  // Mess rebate applies only if continuous approved absence >= 7 days (up to 60% of pro-rata daily mess charge)
  const dailyRate = safeMessFee / 30;
  const messRebateAmount =
    safeLeaveDays >= 7 ? Math.round(dailyRate * safeLeaveDays * 0.6 * 100) / 100 : 0;
  const netMessPayable = Math.max(0, Math.round((safeMessFee - messRebateAmount) * 100) / 100);

  const safeDeposit =
    Number.isFinite(Number(params?.securityDeposit)) && Number(params.securityDeposit) > 0
      ? Number(params.securityDeposit)
      : 0;
  const safeDamage =
    Number.isFinite(Number(params?.damageDeduction)) && Number(params.damageDeduction) > 0
      ? Number(params.damageDeduction)
      : 0;
  const refundableDeposit = Math.max(0, Math.round((safeDeposit - safeDamage) * 100) / 100);

  return {
    canAllocate,
    occupancyRate,
    messRebateAmount,
    netMessPayable,
    refundableDeposit,
    blockReason,
  };
}

/**
 * Domain V (#151-#175): Transport Fleet Route Pass Fee & Compliance Validator
 */
export function calculateTransportPassFeeAndSafety(params: {
  distanceKm: number;
  monthsCount: number;
  seatsOccupied: number;
  busCapacity: number;
  fitnessExpiryDate: string;
  referenceDate: string;
  isStudentConcession?: boolean;
}): {
  validPass: boolean;
  zoneLabel: string;
  monthlyRate: number;
  totalPassFee: number;
  seatsRemaining: number;
  fitnessValid: boolean;
} {
  const dist = Number(params?.distanceKm);
  const months = Number(params?.monthsCount);
  const occ = Number(params?.seatsOccupied);
  const cap = Number(params?.busCapacity);

  const safeDist = Number.isFinite(dist) && dist >= 0 ? dist : 0;
  const safeMonths = Number.isFinite(months) && months > 0 ? Math.min(12, Math.floor(months)) : 0;
  const safeCap = Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : 0;
  const safeOcc = Number.isFinite(occ) && occ >= 0 ? Math.floor(occ) : 0;

  let zoneLabel = 'Zone A (0-10 km)';
  let baseMonthly = 1200;
  if (safeDist > 25) {
    zoneLabel = 'Zone C (>25 km NCR)';
    baseMonthly = 2400;
  } else if (safeDist > 10) {
    zoneLabel = 'Zone B (10-25 km)';
    baseMonthly = 1800;
  }

  const discountFactor = params?.isStudentConcession ? 0.75 : 1.0;
  const monthlyRate = Math.round(baseMonthly * discountFactor);
  const totalPassFee = safeDist > 0 && safeMonths > 0 ? monthlyRate * safeMonths : 0;

  const fitNorm = normalizeSpreadsheetDateStrict(params?.fitnessExpiryDate);
  const refNorm = normalizeSpreadsheetDateStrict(params?.referenceDate);
  const fitnessValid =
    fitNorm.valid && refNorm.valid && fitNorm.normalized >= refNorm.normalized;
  const seatsRemaining = Math.max(0, safeCap - safeOcc);
  const validPass =
    safeDist > 0 && safeMonths > 0 && seatsRemaining > 0 && fitnessValid;

  return {
    validPass,
    zoneLabel,
    monthlyRate,
    totalPassFee,
    seatsRemaining,
    fitnessValid,
  };
}

/**
 * Domain V (#176-#200): Library ISBN-10/13 Checksum Validator & Overdue Fine Calculator
 */
export function validateISBNAndCalculateLibraryFine(params: {
  isbn: string;
  borrowerRole: 'student' | 'faculty' | 'staff';
  currentlyIssuedCount: number;
  daysBorrowed: number;
  bookReplacementCost: number;
  finePerDay?: number;
}): {
  isbnValid: boolean;
  isbnFormat: 'ISBN-13' | 'ISBN-10' | 'INVALID';
  canBorrowMore: boolean;
  maxQuota: number;
  overdueDays: number;
  fineAmount: number;
} {
  const cleaned = String(params?.isbn || '').replace(/[-\s]/g, '').toUpperCase();
  let isbnValid = false;
  let isbnFormat: 'ISBN-13' | 'ISBN-10' | 'INVALID' = 'INVALID';

  if (/^\d{13}$/.test(cleaned) && (cleaned.startsWith('978') || cleaned.startsWith('979'))) {
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      sum += Number(cleaned[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const checkDigit = (10 - (sum % 10)) % 10;
    if (checkDigit === Number(cleaned[12])) {
      isbnValid = true;
      isbnFormat = 'ISBN-13';
    }
  } else if (/^\d{9}[\dX]$/.test(cleaned)) {
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      sum += Number(cleaned[i]) * (10 - i);
    }
    sum += cleaned[9] === 'X' ? 10 : Number(cleaned[9]);
    if (sum % 11 === 0) {
      isbnValid = true;
      isbnFormat = 'ISBN-10';
    }
  }

  const maxQuota = params?.borrowerRole === 'faculty' ? 10 : params?.borrowerRole === 'staff' ? 6 : 4;
  const safeIssued =
    Number.isFinite(Number(params?.currentlyIssuedCount)) && Number(params.currentlyIssuedCount) >= 0
      ? Math.floor(Number(params.currentlyIssuedCount))
      : 0;
  const canBorrowMore = isbnValid && safeIssued < maxQuota;

  const graceWindowDays = params?.borrowerRole === 'faculty' ? 30 : 14;
  const safeDays =
    Number.isFinite(Number(params?.daysBorrowed)) && Number(params.daysBorrowed) > 0
      ? Math.floor(Number(params.daysBorrowed))
      : 0;
  const overdueDays = Math.max(0, safeDays - graceWindowDays);

  const rate =
    params?.finePerDay !== undefined && Number.isFinite(Number(params.finePerDay)) && Number(params.finePerDay) >= 0
      ? Number(params.finePerDay)
      : 5;
  const capCost =
    Number.isFinite(Number(params?.bookReplacementCost)) && Number(params.bookReplacementCost) > 0
      ? Number(params.bookReplacementCost)
      : 500;
  const rawFine = overdueDays * rate;
  const fineAmount = Math.min(capCost, Math.max(0, Math.round(rawFine * 100) / 100));

  return {
    isbnValid,
    isbnFormat,
    canBorrowMore,
    maxQuota,
    overdueDays,
    fineAmount,
  };
}

/**
 * Domain VI (#201-#225): 7th CPC Faculty/Staff Payroll & Statutory Deduction Calculator
 */
export function calculate7thCPCPayrollNetSalary(params: {
  basicPay: number;
  academicLevel: number;
  daRatePercent?: number;
  hraRatePercent?: number;
  transportAllowance?: number;
  pfRatePercent?: number;
  tdsDeduction?: number;
  leaveEncashmentDays?: number;
}): {
  validPayband: boolean;
  daAmount: number;
  hraAmount: number;
  grossSalary: number;
  pfDeduction: number;
  totalDeductions: number;
  netPay: number;
  clampedLeaveEncashmentDays: number;
} {
  const basic = Number(params?.basicPay);
  const level = Number(params?.academicLevel);
  const validPayband =
    Number.isFinite(basic) &&
    basic >= 18000 &&
    basic <= 250000 &&
    Number.isInteger(level) &&
    level >= 1 &&
    level <= 18;

  if (!validPayband) {
    return {
      validPayband: false,
      daAmount: 0,
      hraAmount: 0,
      grossSalary: 0,
      pfDeduction: 0,
      totalDeductions: 0,
      netPay: 0,
      clampedLeaveEncashmentDays: 0,
    };
  }

  const daRate =
    params?.daRatePercent !== undefined && Number.isFinite(Number(params.daRatePercent)) && Number(params.daRatePercent) >= 0
      ? Math.min(100, Number(params.daRatePercent))
      : 50; // 7th CPC 50% DA
  const hraRate =
    params?.hraRatePercent !== undefined && Number.isFinite(Number(params.hraRatePercent)) && Number(params.hraRatePercent) >= 0
      ? Math.min(40, Number(params.hraRatePercent))
      : 27; // Delhi X-Class City 27% HRA
  const ta =
    params?.transportAllowance !== undefined && Number.isFinite(Number(params.transportAllowance)) && Number(params.transportAllowance) >= 0
      ? Number(params.transportAllowance)
      : 7200;

  const daAmount = Math.round(basic * (daRate / 100));
  const hraAmount = Math.round(basic * (hraRate / 100));
  const grossSalary = basic + daAmount + hraAmount + ta;

  const pfRate =
    params?.pfRatePercent !== undefined && Number.isFinite(Number(params.pfRatePercent)) && Number(params.pfRatePercent) >= 0
      ? Math.min(20, Number(params.pfRatePercent))
      : 12;
  const pfDeduction = Math.round((basic + daAmount) * (pfRate / 100));
  const safeTds =
    params?.tdsDeduction !== undefined && Number.isFinite(Number(params.tdsDeduction)) && Number(params.tdsDeduction) >= 0
      ? Math.round(Number(params.tdsDeduction))
      : 0;

  const totalDeductions = Math.min(grossSalary, pfDeduction + safeTds);
  const netPay = Math.max(0, grossSalary - totalDeductions);

  const rawLeaveDays = Number(params?.leaveEncashmentDays);
  const clampedLeaveEncashmentDays =
    Number.isFinite(rawLeaveDays) && rawLeaveDays > 0
      ? Math.min(300, Math.floor(rawLeaveDays))
      : 0;

  return {
    validPayband: true,
    daAmount,
    hraAmount,
    grossSalary,
    pfDeduction,
    totalDeductions,
    netPay,
    clampedLeaveEncashmentDays,
  };
}

/**
 * Domain VI (#226-#250): Placement Cell Eligibility & CTC Offer Validator
 */
export function validatePlacementOfferAndEligibility(params: {
  studentCgpa: number;
  minRequiredCgpa: number;
  activeBacklogs: number;
  maxAllowedBacklogs: number;
  offeredCtcLpa: number;
  alreadyHasDreamOffer?: boolean;
  isSuperDreamTier?: boolean;
}): {
  eligible: boolean;
  ctcValid: boolean;
  reasonCode:
    | 'ELIGIBLE'
    | 'CGPA_BELOW_CUTOFF'
    | 'ACTIVE_BACKLOGS_EXCEEDED'
    | 'INVALID_CTC_AMOUNT'
    | 'DREAM_OFFER_LOCK_ACTIVE';
} {
  const cgpa = Number(params?.studentCgpa);
  const minCgpa = Number(params?.minRequiredCgpa);
  const backlogs = Number(params?.activeBacklogs);
  const maxBacklogs = Number(params?.maxAllowedBacklogs);
  const ctc = Number(params?.offeredCtcLpa);

  const ctcValid = Number.isFinite(ctc) && ctc >= 1.8 && ctc <= 250;
  if (!ctcValid) {
    return { eligible: false, ctcValid: false, reasonCode: 'INVALID_CTC_AMOUNT' };
  }

  if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 10 || !Number.isFinite(minCgpa) || cgpa < minCgpa) {
    return { eligible: false, ctcValid: true, reasonCode: 'CGPA_BELOW_CUTOFF' };
  }

  if (!Number.isFinite(backlogs) || backlogs < 0 || !Number.isFinite(maxBacklogs) || backlogs > maxBacklogs) {
    return { eligible: false, ctcValid: true, reasonCode: 'ACTIVE_BACKLOGS_EXCEEDED' };
  }

  if (params?.alreadyHasDreamOffer && !params?.isSuperDreamTier) {
    return { eligible: false, ctcValid: true, reasonCode: 'DREAM_OFFER_LOCK_ACTIVE' };
  }

  return { eligible: true, ctcValid: true, reasonCode: 'ELIGIBLE' };
}

/**
 * Domain VI (#251-#275): Campus Asset Straight-Line / WDV Depreciation & Salvage Floor Calculator
 */
export function calculateAssetDepreciationSchedule(params: {
  purchaseCost: number;
  salvageValue: number;
  usefulLifeYears: number;
  elapsedYears: number;
  method?: 'SLM' | 'WDV';
  wdvRatePercent?: number;
}): {
  validAsset: boolean;
  annualDepreciation: number;
  accumulatedDepreciation: number;
  netBookValue: number;
} {
  const cost = Number(params?.purchaseCost);
  const salvage = Number(params?.salvageValue);
  const life = Number(params?.usefulLifeYears);
  const elapsed = Number(params?.elapsedYears);

  if (
    !Number.isFinite(cost) ||
    cost <= 0 ||
    !Number.isFinite(salvage) ||
    salvage < 0 ||
    salvage >= cost ||
    !Number.isFinite(life) ||
    life <= 0
  ) {
    return {
      validAsset: false,
      annualDepreciation: 0,
      accumulatedDepreciation: 0,
      netBookValue: 0,
    };
  }

  const safeElapsed = Number.isFinite(elapsed) && elapsed > 0 ? Math.min(50, elapsed) : 0;
  const depreciableBase = cost - salvage;

  if (params?.method === 'WDV') {
    const rate =
      params?.wdvRatePercent !== undefined &&
      Number.isFinite(Number(params.wdvRatePercent)) &&
      Number(params.wdvRatePercent) > 0 &&
      Number(params.wdvRatePercent) < 100
        ? Number(params.wdvRatePercent) / 100
        : 0.15;
    const rawBook = cost * Math.pow(1 - rate, safeElapsed);
    const netBookValue = Math.max(salvage, Math.round(rawBook * 100) / 100);
    const accumulatedDepreciation = Math.round((cost - netBookValue) * 100) / 100;
    const annualDepreciation = Math.round(cost * rate * 100) / 100;
    return {
      validAsset: true,
      annualDepreciation,
      accumulatedDepreciation,
      netBookValue,
    };
  }

  const annualDepreciation = Math.round((depreciableBase / life) * 100) / 100;
  const rawAccumulated = annualDepreciation * safeElapsed;
  const accumulatedDepreciation = Math.min(
    depreciableBase,
    Math.max(0, Math.round(rawAccumulated * 100) / 100)
  );
  const netBookValue = Math.max(salvage, Math.round((cost - accumulatedDepreciation) * 100) / 100);

  return {
    validAsset: true,
    annualDepreciation,
    accumulatedDepreciation,
    netBookValue,
  };
}

/**
 * Domain VI (#276-#300): Double-Entry Journal Voucher Balance & GST HSN Slab Validator
 */
export function validateDoubleEntryVoucherAndGST(params: {
  lines: { accountCode: string; debit: number; credit: number }[];
  gstSlabPercent?: number;
  isFiscalPeriodClosed?: boolean;
}): {
  balanced: boolean;
  totalDebit: number;
  totalCredit: number;
  imbalanceDiff: number;
  gstSlabValid: boolean;
  canPostVoucher: boolean;
  reasonCode:
    | 'VOUCHER_BALANCED_OK'
    | 'EMPTY_OR_MALFORMED_LINES'
    | 'DEBIT_CREDIT_MISMATCH'
    | 'INVALID_GST_SLAB'
    | 'FISCAL_PERIOD_LOCKED';
} {
  const allowedSlabs = new Set([0, 5, 12, 18, 28]);
  const slab = params?.gstSlabPercent ?? 0;
  const gstSlabValid = Number.isFinite(Number(slab)) && allowedSlabs.has(Number(slab));

  if (params?.isFiscalPeriodClosed) {
    return {
      balanced: false,
      totalDebit: 0,
      totalCredit: 0,
      imbalanceDiff: 0,
      gstSlabValid,
      canPostVoucher: false,
      reasonCode: 'FISCAL_PERIOD_LOCKED',
    };
  }

  if (!gstSlabValid) {
    return {
      balanced: false,
      totalDebit: 0,
      totalCredit: 0,
      imbalanceDiff: 0,
      gstSlabValid: false,
      canPostVoucher: false,
      reasonCode: 'INVALID_GST_SLAB',
    };
  }

  if (!Array.isArray(params?.lines) || params.lines.length < 2) {
    return {
      balanced: false,
      totalDebit: 0,
      totalCredit: 0,
      imbalanceDiff: 0,
      gstSlabValid: true,
      canPostVoucher: false,
      reasonCode: 'EMPTY_OR_MALFORMED_LINES',
    };
  }

  let totalDebit = 0;
  let totalCredit = 0;

  for (const line of params.lines) {
    if (!line || !String(line.accountCode || '').trim()) {
      return {
        balanced: false,
        totalDebit: 0,
        totalCredit: 0,
        imbalanceDiff: 0,
        gstSlabValid: true,
        canPostVoucher: false,
        reasonCode: 'EMPTY_OR_MALFORMED_LINES',
      };
    }
    const d = Number(line.debit);
    const c = Number(line.credit);
    if (!Number.isFinite(d) || d < 0 || !Number.isFinite(c) || c < 0 || (d > 0 && c > 0)) {
      return {
        balanced: false,
        totalDebit: 0,
        totalCredit: 0,
        imbalanceDiff: 0,
        gstSlabValid: true,
        canPostVoucher: false,
        reasonCode: 'EMPTY_OR_MALFORMED_LINES',
      };
    }
    totalDebit += d;
    totalCredit += c;
  }

  totalDebit = Math.round(totalDebit * 100) / 100;
  totalCredit = Math.round(totalCredit * 100) / 100;
  const imbalanceDiff = Math.round(Math.abs(totalDebit - totalCredit) * 100) / 100;
  const balanced = totalDebit > 0 && imbalanceDiff === 0;

  return {
    balanced,
    totalDebit,
    totalCredit,
    imbalanceDiff,
    gstSlabValid: true,
    canPostVoucher: balanced,
    reasonCode: balanced ? 'VOUCHER_BALANCED_OK' : 'DEBIT_CREDIT_MISMATCH',
  };
}

/**
 * Domain VII (#301-#325): Academic Timetable Slot Clash Detector (Room, Faculty & Cohort Section)
 */
export interface TimetableSlotItem {
  slotId: string;
  dayOfWeek: string;
  timeSlot: string;
  room: string;
  facultyId: string;
  programCode: string;
  semester: string;
  section: string;
}

export function detectTimetableSlotClashes(slots: TimetableSlotItem[] | null | undefined): {
  clashFree: boolean;
  roomClashCount: number;
  facultyClashCount: number;
  sectionClashCount: number;
  clashDetails: string[];
} {
  if (!Array.isArray(slots) || slots.length === 0) {
    return {
      clashFree: true,
      roomClashCount: 0,
      facultyClashCount: 0,
      sectionClashCount: 0,
      clashDetails: [],
    };
  }

  let roomClashCount = 0;
  let facultyClashCount = 0;
  let sectionClashCount = 0;
  const clashDetails: string[] = [];

  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      if (!a || !b) continue;
      const sameDayAndTime =
        String(a.dayOfWeek || '').trim().toUpperCase() ===
          String(b.dayOfWeek || '').trim().toUpperCase() &&
        String(a.timeSlot || '').trim().toUpperCase() ===
          String(b.timeSlot || '').trim().toUpperCase();
      if (!sameDayAndTime) continue;

      if (
        String(a.room || '').trim().toUpperCase() === String(b.room || '').trim().toUpperCase()
      ) {
        roomClashCount++;
        clashDetails.push(`ROOM_CLASH:${a.room}@${a.dayOfWeek}-${a.timeSlot}`);
      }
      if (
        String(a.facultyId || '').trim().toUpperCase() ===
        String(b.facultyId || '').trim().toUpperCase()
      ) {
        facultyClashCount++;
        clashDetails.push(`FACULTY_CLASH:${a.facultyId}@${a.dayOfWeek}-${a.timeSlot}`);
      }
      if (
        String(a.programCode || '').trim().toUpperCase() ===
          String(b.programCode || '').trim().toUpperCase() &&
        String(a.semester || '').trim().toUpperCase() ===
          String(b.semester || '').trim().toUpperCase() &&
        String(a.section || '').trim().toUpperCase() ===
          String(b.section || '').trim().toUpperCase()
      ) {
        sectionClashCount++;
        clashDetails.push(`SECTION_CLASH:${a.programCode}-${a.section}@${a.dayOfWeek}-${a.timeSlot}`);
      }
    }
  }

  return {
    clashFree: roomClashCount === 0 && facultyClashCount === 0 && sectionClashCount === 0,
    roomClashCount,
    facultyClashCount,
    sectionClashCount,
    clashDetails,
  };
}

/**
 * Domain VII (#351-#375): Parent Portal Read-Only Ward Isolation Validator
 */
export function validateParentPortalWardAccess(params: {
  actorRole: string;
  linkedWardStudentId: string;
  requestedStudentId: string;
  operation: 'READ_DASHBOARD' | 'READ_ATTENDANCE' | 'READ_FEES' | 'MUTATE_RECORD';
}): {
  authorized: boolean;
  status: number;
  reasonCode: 'WARD_READ_ALLOWED' | 'CROSS_WARD_BLOCKED' | 'PARENT_MUTATION_FORBIDDEN' | 'INVALID_ROLE';
} {
  if (params?.actorRole !== 'parent') {
    return { authorized: false, status: 403, reasonCode: 'INVALID_ROLE' };
  }
  if (params?.operation === 'MUTATE_RECORD') {
    return { authorized: false, status: 403, reasonCode: 'PARENT_MUTATION_FORBIDDEN' };
  }
  const ward = String(params?.linkedWardStudentId || '').trim().toUpperCase();
  const reqId = String(params?.requestedStudentId || '').trim().toUpperCase();
  if (!ward || !reqId || ward !== reqId) {
    return { authorized: false, status: 403, reasonCode: 'CROSS_WARD_BLOCKED' };
  }
  return { authorized: true, status: 200, reasonCode: 'WARD_READ_ALLOWED' };
}

/**
 * Domain VIII (#401-#500): Zero-Trust Firestore Rules & API Security Invariant Verifier
 */
export function verifyFirestoreAndApiSecurityInvariants(params: {
  pathIdCandidate: string;
  collectionName: string;
  actorRole: string;
  operation: 'read' | 'create' | 'update' | 'delete';
  isImmutableAuditCollection?: boolean;
}): {
  validPathId: boolean;
  collectionRecognized: boolean;
  allowed: boolean;
  securityRulePillar: string;
} {
  const idStr = String(params?.pathIdCandidate || '');
  const validPathId =
    idStr.length >= 1 && idStr.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(idStr);

  const knownCollections = new Set([
    'users',
    'students',
    'courses',
    'degree_programs',
    'class_allocations',
    'attendance_records',
    'attendance_corrections',
    'fee_invoices',
    'fee_payments',
    'exam_grades',
    'audit_logs',
    'feature_controls',
    'photo_requests',
    'library_books',
    'hostel_allocations',
    'transport_routes',
    'placement_offers',
    'campus_assets',
    'payroll_records',
    'gl_entries',
    'test',
  ]);
  const col = String(params?.collectionName || '').trim();
  const collectionRecognized = knownCollections.has(col);

  if (!validPathId || !collectionRecognized) {
    return {
      validPathId,
      collectionRecognized,
      allowed: false,
      securityRulePillar: 'Pillar 1 & 2: Default-Deny Catch-All + isValidId() Path Guard',
    };
  }

  if (col === 'audit_logs' || params?.isImmutableAuditCollection) {
    if (params.operation === 'update' || params.operation === 'delete') {
      return {
        validPathId: true,
        collectionRecognized: true,
        allowed: false,
        securityRulePillar: 'Pillar 6: Immutable Audit Log Append-Only Enforcement (update/delete: false)',
      };
    }
  }

  const adminRoles = new Set(['super_admin', 'principal', 'college_admin']);
  const role = String(params?.actorRole || '').trim();

  if (params.operation === 'delete' && !adminRoles.has(role)) {
    return {
      validPathId: true,
      collectionRecognized: true,
      allowed: false,
      securityRulePillar: 'Pillar 4: Least-Privilege RBAC Delete Restriction',
    };
  }

  return {
    validPathId: true,
    collectionRecognized: true,
    allowed: true,
    securityRulePillar: 'Pillar 8: Verified Role & Schema-Bounded Operation',
  };
}



