import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLineItemAmount,
  calculateDocumentTotals,
  calculateTuitionSemesterTotal,
  calculateWeightedGPA,
  calculateCourseOccupancy,
  generateDocNumber,
  calculateAttendanceRate,
  summarizeAttendance,
  calculateGradeAndPoints,
  calculateTranscriptSGPA,
} from './erpCalculations';

test('calculateLineItemAmount accurately multiplies and handles edge inputs', () => {
  assert.equal(calculateLineItemAmount(10, 15.5), 155);
  assert.equal(calculateLineItemAmount(3, 19.99), 59.97);
  assert.equal(calculateLineItemAmount(0, 500), 0);
  assert.equal(calculateLineItemAmount(-5, 10), 0);
});

test('calculateDocumentTotals computes subtotal, taxes and grand total accurately', () => {
  const items = [
    { qty: 2, rate: 50 },
    { qty: 1, rate: 200 },
  ];
  const result = calculateDocumentTotals(items, 10);
  assert.equal(result.net_total, 300);
  assert.equal(result.tax_amount, 30);
  assert.equal(result.grand_total, 330);
});

test('calculateTuitionSemesterTotal computes total tuition with credits and mandatory fees', () => {
  // 15 credits @ $450/credit + $350 lab & health fee = $7,100
  const tuition = calculateTuitionSemesterTotal(15, 450, 350);
  assert.equal(tuition, 7100);
});

test('calculateWeightedGPA computes accurate academic standing', () => {
  const grades = [
    { credits: 4, gradePoint: 4.0 }, // 16 (A in Algorithms)
    { credits: 3, gradePoint: 3.0 }, // 9 (B in Database Systems)
    { credits: 3, gradePoint: 3.7 }, // 11.1 (A- in Discrete Math)
  ];
  // Total points = 36.1 / 10 credits = 3.61
  const gpa = calculateWeightedGPA(grades);
  assert.equal(gpa, 3.61);
});

test('calculateCourseOccupancy calculates seat fill ratio', () => {
  assert.equal(calculateCourseOccupancy(45, 50), 90);
  assert.equal(calculateCourseOccupancy(55, 50), 100); // capped at 100%
});

test('generateDocNumber formats ERPNext naming series', () => {
  const docNo = generateDocNumber('ACC-FEE', 42);
  const currentYear = new Date().getFullYear();
  assert.equal(docNo, `ACC-FEE-${currentYear}-0042`);
});

test('calculateAttendanceRate accurately calculates student attendance percentage', () => {
  const records = [
    { status: 'Present' as const },
    { status: 'Present' as const },
    { status: 'Late' as const }, // 0.5
    { status: 'Excused' as const }, // 1.0
  ];
  // (1 + 1 + 0.5 + 1) / 4 = 3.5 / 4 = 87.5%
  assert.equal(calculateAttendanceRate(records), 87.5);

  // Empty records should default to 100%
  assert.equal(calculateAttendanceRate([]), 100);
});

test('summarizeAttendance computes breakdown counts and overall rate', () => {
  const records = [
    { status: 'Present' as const },
    { status: 'Present' as const },
    { status: 'Absent' as const },
    { status: 'Late' as const },
    { status: 'Excused' as const },
  ];
  const summary = summarizeAttendance(records);
  assert.equal(summary.total, 5);
  assert.equal(summary.present, 2);
  assert.equal(summary.absent, 1);
  assert.equal(summary.late, 1);
  assert.equal(summary.excused, 1);
  // (2 + 1 + 0.5) / 5 = 3.5 / 5 = 70%
  assert.equal(summary.attendanceRate, 70);
});

test('calculateGradeAndPoints accurately maps score to letter grade and grade point', () => {
  assert.deepEqual(calculateGradeAndPoints(95), { letter_grade: 'A+', grade_point: 10.0, status: 'Passed' });
  assert.deepEqual(calculateGradeAndPoints(84), { letter_grade: 'A', grade_point: 9.0, status: 'Passed' });
  assert.deepEqual(calculateGradeAndPoints(72), { letter_grade: 'B+', grade_point: 8.0, status: 'Passed' });
  assert.deepEqual(calculateGradeAndPoints(65), { letter_grade: 'B', grade_point: 7.0, status: 'Passed' });
  assert.deepEqual(calculateGradeAndPoints(54), { letter_grade: 'C', grade_point: 6.0, status: 'Passed' });
  assert.deepEqual(calculateGradeAndPoints(42), { letter_grade: 'P', grade_point: 5.0, status: 'Passed' });
  assert.deepEqual(calculateGradeAndPoints(32), { letter_grade: 'F', grade_point: 0.0, status: 'Failed' });
});

test('calculateTranscriptSGPA computes credit-weighted semester GPA accurately', () => {
  const grades = [
    { credits: 4, grade_point: 10 }, // 40
    { credits: 4, grade_point: 9 },  // 36
    { credits: 2, grade_point: 8 },  // 16
  ];
  // (40 + 36 + 16) / 10 = 92 / 10 = 9.2
  assert.equal(calculateTranscriptSGPA(grades), 9.2);
});

